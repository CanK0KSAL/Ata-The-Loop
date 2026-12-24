import { buildWingVisibility } from '../world/lighting/WingVisibility'
import { isQuality, presets, readQuality, renderScale, saveQuality, type Quality } from './Quality'
import { localLighting } from '../world/lighting/LocalLighting'
import { FrameWindow } from './FrameWindow'
import {
  ACESFilmicToneMapping,
  Color,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Timer,
  WebGLRenderer,
} from 'three'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
  type UniversityFloorBuild,
} from '../world/UniversityFloorBuilder'
import { StartScreen } from '../ui/StartScreen'
import { PauseOverlay } from '../ui/PauseOverlay'
import { InteractionPrompt } from '../ui/InteractionPrompt'
import { SubtitleOverlay } from '../ui/SubtitleOverlay'
import { EndingScreen } from '../ui/EndingScreen'
import { AudioSettings } from '../ui/AudioSettings'
import { DevTestingHud } from '../ui/DevTestingHud'
import { PlayerController } from '../player/PlayerController'
import { DEFAULT_PLAYER_SETTINGS } from '../player/PlayerSettings'
import { CollisionWorld } from '../physics/CollisionWorld'
import { CollisionDebug } from '../physics/CollisionDebug'
import { DoorController } from '../world/interaction/DoorController'
import { DoorInteraction } from '../world/interaction/DoorInteraction'
import { nextLightingProfile } from '../world/lighting/LightingProfiles'
import { GameSession } from '../gameplay/session/GameSession'
import type { LoopController } from '../gameplay/loop/LoopController'
import {
  getAnomalyInspectionMeta,
  listAnomalyInspectionMeta,
} from '../gameplay/dev/anomalyInspectionMeta'
import { ANOMALY_CATALOGUE } from '../gameplay/anomalies/anomalyCatalogue'
import {
  getSharedTextureLibrary,
  type MaterialVariantId,
} from '../world/WorldMaterials'

/**
 * Owns the Three.js lifecycle and high-level flow.
 * Gameplay systems live in GameSession.
 */
export class Game {
  private quality = readQuality()
  private readonly qualityMenu = document.querySelector<HTMLSelectElement>('#render-quality')
  private lighting?: ReturnType<typeof localLighting>
  private hudElapsed = 1
  private lastIdleRender = -Infinity
  private readonly frames = import.meta.env.DEV ? new FrameWindow() : null
  private readonly canvas: HTMLCanvasElement
  private readonly renderer: WebGLRenderer
  private readonly scene: Scene
  private readonly camera: PerspectiveCamera
  private readonly timer: Timer
  private readonly startScreen: StartScreen
  private readonly pauseOverlay: PauseOverlay
  private readonly interactionPrompt: InteractionPrompt
  private readonly subtitleOverlay: SubtitleOverlay
  private readonly endingScreen: EndingScreen
  private readonly audioSettings: AudioSettings
  private readonly collisionWorld: CollisionWorld
  private readonly player: PlayerController
  private readonly collisionDebug: CollisionDebug | null
  private readonly testingHud: DevTestingHud | null
  private floor: UniversityFloorBuild | null = null
  private doorControllers: DoorController[] = []
  private doorInteraction: DoorInteraction | null = null
  private session: GameSession | null = null

  private animationFrameId: number | null = null
  private running = false
  private readonly handleDebugToggle: ((event: KeyboardEvent) => void) | null
  private readonly handleInteractKey: (event: KeyboardEvent) => void

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.timer = new Timer()
    this.timer.connect(document)

    this.renderer = new WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    if (this.qualityMenu) {
      this.qualityMenu.value = this.quality
      this.qualityMenu.addEventListener('change', this.onQuality)
    }
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.9
    this.renderer.setClearColor(new Color(0x0a0c10))
    this.renderer.shadowMap.enabled = false

    this.scene = new Scene()
    this.scene.background = new Color(0x0a0c10)

    this.camera = new PerspectiveCamera(DEFAULT_PLAYER_SETTINGS.fov, 1, 0.1, 120)

    this.collisionWorld = new CollisionWorld()
    this.player = new PlayerController(
      this.camera,
      this.canvas,
      this.collisionWorld,
    )
    this.startScreen = new StartScreen()
    this.pauseOverlay = new PauseOverlay()
    this.interactionPrompt = new InteractionPrompt()
    this.subtitleOverlay = new SubtitleOverlay()
    this.endingScreen = new EndingScreen()
    this.audioSettings = new AudioSettings()

    this.collisionDebug = import.meta.env.DEV
      ? new CollisionDebug(this.scene, this.collisionWorld)
      : null
    this.testingHud = import.meta.env.DEV ? new DevTestingHud() : null

    this.handleDebugToggle = import.meta.env.DEV
      ? (event: KeyboardEvent) => {
          if (event.code === 'F3') {
            event.preventDefault()
            this.collisionDebug?.toggle()
            if (this.collisionDebug?.isVisible()) {
              this.collisionDebug.rebuild()
            }
            return
          }
          if (event.code === 'F4') {
            event.preventDefault()
            this.cycleLightingProfile()
            return
          }
          if (event.code === 'F5') {
            event.preventDefault()
            this.toggleStairAccess()
            return
          }
          if (event.code === 'F6') {
            event.preventDefault()
            this.devTeleportToStair('arrival')
            return
          }
          if (event.code === 'F7') {
            event.preventDefault()
            this.devTeleportToStair('descent')
            return
          }
          if (event.code === 'F8') {
            event.preventDefault()
            const visible = this.testingHud?.toggle()
            // eslint-disable-next-line no-console
            console.info(`[DEV] Testing HUD → ${visible ? 'shown' : 'hidden'}`)
          }
        }
      : null

    this.handleInteractKey = (event: KeyboardEvent) => {
      if (event.code !== 'KeyE' || event.repeat) {
        return
      }
      if (!this.player.isLocked() || this.session?.getUiState() !== 'PLAYING' || !this.doorInteraction) {
        return
      }
      event.preventDefault()
      this.doorInteraction.tryInteract(this.player.getCollider())
    }

    this.startScreen.onStart(() => {
      this.pauseOverlay.hide()
      this.endingScreen.hide()
      void this.ensureMaterialsLoaded().then(() => {
        void this.session?.beginPlay()
        this.player.requestLock()
      })
    })

    this.pauseOverlay.onResume(() => {
      this.session?.resume()
      this.player.requestLock()
    })

    this.endingScreen.onPlayAgainClick(() => {
      this.endingScreen.hide()
      this.restartGameplay()
      void this.session?.beginPlay()
      this.player.requestLock()
    })

    this.endingScreen.onMenuClick(() => {
      this.endingScreen.hide()
      this.restartGameplay(true)
      this.startScreen.show()
    })

    this.audioSettings.onChange(() => {
      if (!this.session) {
        return
      }
      this.session.audio.setMaster(this.audioSettings.getMaster())
      this.session.audio.setSfx(this.audioSettings.getSfx())
      this.session.audio.setAmbience(this.audioSettings.getAmbience())
      this.session.thoughts.setEnabled(this.audioSettings.subtitlesEnabled())
    })

    this.player.onLock(() => {
      this.timer.reset()
      this.pauseOverlay.hide()
    })

    this.player.onUnlock(() => {
      this.interactionPrompt.hide()
      if (
        this.player.hasStarted() &&
        !this.startScreen.isVisible() &&
        !this.endingScreen.isVisible()
      ) {
        this.session?.pause()
        this.pauseOverlay.show()
      }
    })

    this.player.onLockError(() => {
      this.interactionPrompt.hide()
      if (
        this.player.hasStarted() &&
        !this.startScreen.isVisible() &&
        !this.endingScreen.isVisible()
      ) {
        this.session?.pause()
        this.pauseOverlay.show()
      }
    })

    this.buildScene()
    this.handleResize = this.handleResize.bind(this)
  }

  start(): void {
    if (this.running) {
      return
    }

    this.running = true
    this.handleResize()
    if (this.frames) document.addEventListener('visibilitychange', this.resetFrameClock)
    window.addEventListener('resize', this.handleResize)
    if (this.handleDebugToggle) {
      window.addEventListener('keydown', this.handleDebugToggle)
    }
    window.addEventListener('keydown', this.handleInteractKey)
    this.tick()
  }

  stop(): void {
    if (!this.running) {
      return
    }

    this.running = false
    document.removeEventListener('visibilitychange', this.resetFrameClock)
    window.removeEventListener('resize', this.handleResize)
    if (this.handleDebugToggle) {
      window.removeEventListener('keydown', this.handleDebugToggle)
    }
    window.removeEventListener('keydown', this.handleInteractKey)

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId)
      this.animationFrameId = null
    }
  }

  dispose(): void {
    this.stop()
    this.session?.dispose()
    this.player.dispose()
    this.startScreen.dispose()
    this.qualityMenu?.removeEventListener('change', this.onQuality)
    this.lighting?.dispose()
    this.pauseOverlay.dispose()
    this.interactionPrompt.dispose()
    this.subtitleOverlay.dispose()
    this.endingScreen.dispose()
    this.audioSettings.dispose()
    this.collisionDebug?.dispose()
    this.scene.onBeforeRender = () => {}
    this.floor?.dispose()
    this.floor = null
    this.doorControllers = []
    this.doorInteraction = null
    this.session = null
    this.collisionWorld.clear()
    this.timer.dispose()
    this.renderer.dispose()
  }

  getLoopController(): LoopController | null {
    return this.session?.loop ?? null
  }

  getSession(): GameSession | null {
    return this.session
  }

  /**
   * Full gameplay restart (Start again / explicit reset).
   * Pause/resume must not call this — loop state survives pause.
   */
  restartGameplay(toMenu = false): void {
    if (!this.floor || !this.session) {
      return
    }
    this.endingScreen.hide()
    this.interactionPrompt.hide()
    this.session.restart(toMenu)
    this.applyLightingPresentation()
  }

  /** Development helper for manual verification — not used by gameplay. */
  getDebugInfo(): Record<string, unknown> {
    const feet = this.player.getCollider().getFeetPosition()
    const toPlain = (v: { x: number; y: number; z: number } | null | undefined) =>
      v ? { x: v.x, y: v.y, z: v.z } : null
    const vel = this.player.getVelocity()
    return {
      running: this.running,
      world: 'university-floor',
      floorLabel: this.floor?.config.floorLabel ?? '?',
      lightingProfile: this.floor?.lights.getProfile().id ?? 'NORMAL',
      sceneObjects: this.scene.children.length,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      canvasSize: {
        width: this.canvas.width,
        height: this.canvas.height,
      },
      playerLocked: this.player.isLocked(),
      grounded: this.player.getCollider().grounded,
      feet: { x: feet.x, y: feet.y, z: feet.z },
      activeWalkSurface: this.collisionWorld.getActiveWalkSurfaceId(),
      recoveryCount: this.collisionWorld.getRecoveryCount(),
      lastRecovery: this.collisionWorld.getLastRecoveryDiagnostic(),
      worldMinY: this.floor?.worldMinY ?? null,
      lowestValidY: this.floor?.lowestValidY ?? null,
      stairAccessMode: this.floor?.config.stairAccessMode ?? null,
      stairEndpoints: this.floor
        ? {
            arrival: {
              corridor: toPlain(this.floor.staircases.arrival.corridorSafe)!,
              far: toPlain(this.floor.staircases.arrival.farSafe)!,
              turn: toPlain(this.floor.staircases.arrival.turnSafe),
            },
            descent: {
              corridor: toPlain(this.floor.staircases.descent.corridorSafe)!,
              far: toPlain(this.floor.staircases.descent.farSafe)!,
              turn: toPlain(this.floor.staircases.descent.turnSafe),
            },
          }
        : null,
      colliderCount: this.collisionWorld.getColliderIds().length,
      entityCount: this.floor?.entities.size() ?? 0,
      doorCount: this.doorControllers.length,
      collisionDebugVisible: this.collisionDebug?.isVisible() ?? false,
      doorState: this.doorControllers[0]?.getState() ?? null,
      session: this.session?.getDebugSnapshot() ?? null,
      loop: this.session?.loop.getDebugSnapshot() ?? null,
      velocity: { x: vel.x, y: vel.y, z: vel.z },
    }
  }

  /** DEV controls — never advance the journey. */
  getDevApi(): Record<string, unknown> {
    return {
      quality: { current: () => this.quality, set: (value: string) => this.setQuality(value) },
      performance: () => {
        const { render, memory } = this.renderer.info
        return { ...this.frames?.snapshot(),
          quality: this.quality, scale: this.renderer.getPixelRatio(), dpr: window.devicePixelRatio,
          css: [this.canvas.clientWidth, this.canvas.clientHeight],
          buffer: [this.canvas.width, this.canvas.height],
          antialias: this.renderer.getContext().getContextAttributes()?.antialias,
          pointLightSlots: this.lighting?.slots, emittingPoints: this.lighting?.emitting,
          programs: this.renderer.info.programs?.length,
          calls: render.calls, triangles: render.triangles, ...memory,
          models: { ...this.floor?.corridor.serviceBay.status, ...this.floor?.corridor.details.cameraModel.status },
          architecture: this.floor?.corridor.serviceBay.state }
      },
      setSeed: (seed: number) => this.session?.setSeed(seed),
      forceNormal: () => this.session?.forceNormalAttempt(),
      forceAnomaly: (id: string) => this.session?.forceAnomaly(id),
      setFloor: (floor: number) => {
        if (!this.session) {
          return
        }
        this.session.atmosphere.previewFloor(floor)
        this.applyLightingPresentation()
      },
      previewThought: (id: string) => this.session?.thoughts.tryTrigger(id, 100),
      previewAtmosphere: (id: Parameters<
        NonNullable<GameSession['atmosphere']>['preview']
      >[0]) => {
        this.session?.atmosphere.preview(id)
        this.applyLightingPresentation()
      },
      environment: this.getEnvironmentDevApi(),
      materials: this.getMaterialsDevApi(),
      anomaly: this.getAnomalyDevApi(),
      hud: {
        toggle: () => this.testingHud?.toggle() ?? false,
        show: () => this.testingHud?.setVisible(true),
        hide: () => this.testingHud?.setVisible(false),
        visible: () => this.testingHud?.isVisible() ?? false,
        snapshot: () => this.session?.getDevInspectionSnapshot() ?? null,
      },
      /**
       * Deterministic inspection setup: seed + queue ordinary visits + optional restart.
       * Does not advance the journey.
       */
      preparePlaythrough: (options?: {
        seed?: number
        restart?: boolean
        forceNormal?: boolean
      }) => {
        const seed = options?.seed ?? 0xa7a17
        this.session?.setSeed(seed)
        if (options?.forceNormal !== false) {
          this.session?.forceNormalAttempt()
        }
        if (options?.restart !== false) {
          this.restartGameplay()
          this.session?.setSeed(seed)
          if (options?.forceNormal !== false) {
            this.session?.forceNormalAttempt()
          }
        }
        return {
          seed,
          inspection: this.session?.getDevInspectionSnapshot() ?? null,
        }
      },
      restart: () => this.restartGameplay(),
      snapshot: () => this.getDebugInfo(),
      help: () => this.getDevHelp(),
    }
  }

  private getAnomalyDevApi(): Record<string, unknown> {
    return {
      /** Catalogue available without audio requirements. */
      list: () =>
        ANOMALY_CATALOGUE.filter((a) => !a.requiresAudio).map((a) => ({
          id: a.id,
          category: a.category,
          difficulty: a.difficulty,
          ...getAnomalyInspectionMeta(a.id),
        })),
      meta: () => listAnomalyInspectionMeta(),
      /** Live active anomaly on the current visit. */
      active: () => {
        const id = this.session?.anomalies.getActiveId() ?? null
        return { id, present: id !== null, meta: getAnomalyInspectionMeta(id) }
      },
      /**
       * Replace the current visit anomaly without advancing the journey.
       * Pass null for a normal baseline visit.
       * Optional second arg: { target: 'classroom.start' | 'classroom.second' }
       * for the_missing_room (rejects if that room is occupied — no silent swap).
       */
      apply: (
        id: string | null,
        options?: { target?: 'classroom.start' | 'classroom.second' },
      ) => {
        const result = this.session?.overrideCurrentAnomaly(id, options)
        return {
          ...(this.session?.getDevInspectionSnapshot() ?? {}),
          applyResult: result ?? null,
        }
      },
      /** Queue for the next beginAttempt (does not change current world immediately). */
      forceNext: (id: string) => this.session?.forceAnomaly(id),
      forceNormalNext: () => this.session?.forceNormalAttempt(),
    }
  }

  private getDevHelp(): string[] {
    return [
      'F3 collision debug | F4 lighting | F5 stair access | F6/F7 teleport | F8 testing HUD',
      '__ATA_DEV__.anomaly.list() / .active() / .apply("time_is_wrong") / .apply(null)',
      '__ATA_DEV__.anomaly.apply("the_missing_room", { target: "classroom.start" })',
      '__ATA_DEV__.anomaly.apply("the_missing_room", { target: "classroom.second" })',
      '__ATA_DEV__.forceNormal() / forceAnomaly(id) — queue next visit',
      '__ATA_DEV__.environment.previewFloor(1) / .restore() / .state() / .peakDecay()',
      '__ATA_DEV__.hud.toggle() / .snapshot()',
      '__ATA_DEV__.preparePlaythrough({ seed: 1 }) / .restart()',
    ]
  }

  private getEnvironmentDevApi(): Record<string, unknown> {
    return {
      /**
       * Preview production environmental look for a floor stage.
       * Does not advance the journey or change peakDecay.
       */
      previewFloor: (floor: number) => {
        const presentation = this.session?.atmosphere.previewFloor(floor)
        this.applyLightingPresentation()
        return presentation ?? null
      },
      /** Clear DEV preview and restore the session's persistent production decay. */
      restore: () => {
        const presentation = this.session?.atmosphere.restoreProduction()
        this.applyLightingPresentation()
        return presentation ?? null
      },
      state: () => this.session?.atmosphere.getDebug() ?? null,
      peakDecay: () => this.session?.atmosphere.getPeakDecay() ?? 0,
    }
  }

  private getMaterialsDevApi(): Record<string, unknown> {
    return {
      list: () => this.floor?.materials.getDebug() ?? null,
      textures: () => getSharedTextureLibrary().getDebug(),
      variant: () => this.floor?.materials.getVariant() ?? null,
      decay: () => this.floor?.materials.getDecay() ?? null,
      /**
       * Material-only band preview under current lighting.
       * Prefer __ATA_DEV__.environment.previewFloor for full production look.
       */
      preview: (variant: MaterialVariantId) => {
        this.floor?.materials.setVariant(variant)
        return this.floor?.materials.getVariant() ?? null
      },
      pristine: () => this.floor?.materials.setVariant('PRISTINE'),
      neglected: () => this.floor?.materials.setVariant('NEGLECTED'),
      abandoned: () => this.floor?.materials.setVariant('ABANDONED'),
      deteriorated: () => this.floor?.materials.setVariant('DETERIORATED'),
      /** Restore production environmental materials (not always pristine). */
      restore: () => {
        this.session?.atmosphere.restoreProduction()
        this.applyLightingPresentation()
        return this.floor?.materials.getVariant() ?? null
      },
    }
  }

  private async ensureMaterialsLoaded(): Promise<void> {
    const lib = getSharedTextureLibrary()
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy()
    lib.setMaxAnisotropy(Math.min(presets[this.quality].anisotropy, maxAniso || 1))
    await Promise.all([lib.preloadAvailable(), this.floor?.corridor.serviceBay.ready, this.floor?.corridor.details.cameraModel.ready])
    // Refresh maps on already-built materials after first successful preload.
    const decay = this.floor?.materials.getDecay() ?? 0
    this.floor?.materials.setDecay(decay)
    this.floor?.corridor.details.setDecay(decay)
  }

  private buildScene(): void {
    // Install each shared fallback once, before the builders request it.
    void getSharedTextureLibrary().preloadAvailable()
    const floor = buildUniversityFloor()
    this.floor = floor
    this.scene.add(floor.group)
    const wings = buildWingVisibility(floor)
    this.lighting = localLighting(floor.group, floor.corridor.plan)
    this.scene.onBeforeRender = (_renderer, _scene, camera) => {
      wings(camera.position.x, camera.position.z)
      this.lighting?.select(camera.position.x, camera.position.z, -camera.matrixWorld.elements[10])
      floor.updateClassroomVisibility(camera.position.z, camera)
    }
    // Start the local GLBs and texture uploads on the menu. Warm the material
    // variants without blocking the Enter button or forcing a GPU finish.
    void this.ensureMaterialsLoaded().then(() => {
      if (!this.floor || this.session?.getUiState() !== 'START_SCREEN') return
      this.lighting?.select(this.camera.position.x, this.camera.position.z, 1)
      void this.renderer.compileAsync(this.scene, this.camera).catch(error => {
        if (import.meta.env.DEV) console.warn('Shader warm-up unavailable', error)
      })
    })
    this.applyLightingPresentation()

    this.scene.updateMatrixWorld(true)
    registerUniversityFloorColliders(this.collisionWorld, floor)

    this.doorControllers = floor.doors.map(
      (spec) =>
        new DoorController(spec.build, this.collisionWorld, {
          colliderId: `collision:${spec.build.entityId}`,
          access: spec.access,
          locked: spec.locked,
          openAngle: spec.openAngle,
        }),
    )
    this.doorInteraction = new DoorInteraction(this.doorControllers, {
      interactDistance: floor.config.doorInteractDistance,
    })

    this.session = new GameSession(
      floor,
      this.collisionWorld,
      this.player,
      this.doorControllers,
      this.subtitleOverlay,
      () => {
        this.applyLightingPresentation()
        if (this.collisionDebug?.isVisible()) this.collisionDebug.rebuild()
      },
    )
    this.session.encounters.bindCamera(this.camera)

    this.player.resetToSpawn(floor.spawnFeet)
    this.player.setLookOrientation(floor.spawnYawRadians)
    this.session.notifyExternalReposition()

    if (import.meta.env.DEV) {
      const w = window as Window & {
        __ATA_GAME__?: Game
        __ATA_DEV__?: Record<string, unknown>
      }
      w.__ATA_DEV__ = this.getDevApi()
    }
  }

  private cycleLightingProfile(): void {
    if (!this.floor) {
      return
    }
    const next = nextLightingProfile(this.floor.lights.getProfile().id)
    this.floor.lights.setProfile(next)
    this.applyLightingPresentation()
    // eslint-disable-next-line no-console
    console.info(`[DEV] Lighting profile → ${next}`)
  }

  private toggleStairAccess(): void {
    if (!this.floor) {
      return
    }
    this.session?.loop.setDevAccess(this.floor.config.stairAccessMode !== 'dev')
  }

  private devTeleportToStair(which: 'arrival' | 'descent'): void {
    if (!this.floor) {
      return
    }
    const stair = this.floor.staircases[which]
    this.player.teleportTo(stair.corridorSafe)
    if (which === 'arrival') {
      this.session?.loop.setDevAccess(true)
      const fireDoor = this.doorControllers.find(
        (d) => d.build.entityId === 'staircase.arrival.firedoor',
      )
      fireDoor?.open(true)
    }
    this.player.setLookOrientation(stair.entranceYaw)
    this.session?.notifyExternalReposition()
    const feet = this.player.getCollider().getFeetPosition()
    // eslint-disable-next-line no-console
    console.info(
      `[DEV] Teleported to staircase ${which} feet=(${feet.x.toFixed(2)}, ${feet.y.toFixed(2)}, ${feet.z.toFixed(2)}) ` +
        `grounded=${this.player.getCollider().grounded} recoveries=${this.collisionWorld.getRecoveryCount()} ` +
        `worldMinY=${this.floor.worldMinY} lowestValid=${this.floor.lowestValidY}`,
    )
  }

  private applyLightingPresentation(): void {
    if (!this.floor) {
      return
    }
    const profile = this.floor.lights.getProfile()
    this.scene.background = new Color(profile.clearColor)
    this.renderer.setClearColor(profile.clearColor)
    this.renderer.toneMappingExposure = profile.exposure
  }

  private onQuality = () => this.setQuality(this.qualityMenu?.value)

  private setQuality(value: unknown): Quality {
    if (!isQuality(value) || this.quality === value) return this.quality
    this.quality = value
    if (this.qualityMenu) this.qualityMenu.value = value
    saveQuality(value)
    this.handleResize()
    getSharedTextureLibrary().setMaxAnisotropy(Math.min(presets[value].anisotropy,
      this.renderer.capabilities.getMaxAnisotropy() || 1))
    return value
  }

  private handleResize(): void {
    const width = Math.max(window.innerWidth, 1)
    const height = Math.max(window.innerHeight, 1)

    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setDrawingBufferSize(width, height, renderScale(this.quality, width, height, window.devicePixelRatio))
    this.frames?.reset()
  }

  private resetFrameClock = () => this.frames?.sample(0, false)

  private tick = (timestamp?: number): void => {
    if (!this.running) {
      return
    }

    this.timer.update(timestamp)
    const deltaSeconds = Math.max(0, this.timer.getDelta())
    this.update(deltaSeconds)
    const now = timestamp ?? performance.now()
    // HTML menus and subtitles remain responsive over a mostly static scene.
    if (this.player.isLocked() || now - this.lastIdleRender >= 180) {
      this.renderer.render(this.scene, this.camera)
      this.lastIdleRender = now
    }
    this.animationFrameId = requestAnimationFrame(this.tick)
  }

  private update(deltaSeconds: number): void {
    const playing = this.session?.getUiState() === 'PLAYING' && this.player.isLocked()
    this.frames?.sample(performance.now(), playing && !document.hidden)
    const playerBody = this.player.getCollider()
    if (playing) {
      this.player.update(deltaSeconds)
      const vel = this.player.getVelocity()
      this.session?.update(deltaSeconds, playerBody, Math.hypot(vel.x, vel.z), this.player.isSprinting())
    } else if (this.session?.getUiState() === 'VICTORY') {
      this.session.thoughts.update(deltaSeconds)
    }

    // A crossing can end the session during the current update.
    const victory = this.session?.getUiState() === 'VICTORY'
    if (victory && !this.endingScreen.isVisible()) {
      this.interactionPrompt.hide()
      this.endingScreen.show()
      if (this.player.isLocked()) {
        document.exitPointerLock?.()
      }
    }

    if (playing && this.doorInteraction && !victory) {
      const prompt = this.doorInteraction.update(this.camera, playerBody)
      if (prompt) {
        this.interactionPrompt.show(prompt)
      } else {
        this.interactionPrompt.hide()
      }
    }

    this.collisionDebug?.updatePlayerHelper(playerBody)

    this.hudElapsed += deltaSeconds
    if (this.testingHud?.isVisible() && this.session && this.hudElapsed >= 0.15) {
      this.hudElapsed = 0
      this.testingHud.render(this.session.getDevInspectionSnapshot())
    }
  }
}

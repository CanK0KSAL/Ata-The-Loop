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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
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
            this.cycleStairAccessMode()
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
      if (!this.player.isLocked() || !this.doorInteraction) {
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
      this.restartGameplay()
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
    this.pauseOverlay.dispose()
    this.interactionPrompt.dispose()
    this.subtitleOverlay.dispose()
    this.endingScreen.dispose()
    this.audioSettings.dispose()
    this.collisionDebug?.dispose()
    this.floor?.dispose()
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
  restartGameplay(): void {
    if (!this.floor || !this.session) {
      return
    }
    this.endingScreen.hide()
    this.session.restart()
    // Atmosphere.reset already restores PRISTINE materials + clears DEV preview.
    this.syncArrivalFireDoorFromAccessMode()
    this.player.resetToSpawn(this.floor.spawnFeet)
    this.player.setLookOrientation(this.floor.spawnYawRadians)
    this.session.notifyExternalReposition()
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

  /** DEV controls — never score legitimate decisions. */
  getDevApi(): Record<string, unknown> {
    return {
      setSeed: (seed: number) => this.session?.setSeed(seed),
      forceNormal: () => this.session?.forceNormalAttempt(),
      forceAnomaly: (id: string) => this.session?.forceAnomaly(id),
      setFloor: (floor: number) => {
        if (!this.session) {
          return
        }
        this.session.narrative.syncFromFloor(floor, false)
        this.session.applyEnvironmentalBaseline({
          logicalFloor: floor,
          ending: floor <= 0,
        })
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
       * Deterministic inspection setup: seed + queue normal attempts + optional restart.
       * Does not score routes by itself.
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
      /** Live active anomaly on the current attempt. */
      active: () => {
        const id = this.session?.anomalies.getActiveId() ?? null
        const prog = this.session?.progression.getSnapshot()
        return {
          id: prog?.anomalyId ?? id,
          present: prog?.anomalyPresent ?? false,
          meta: getAnomalyInspectionMeta(prog?.anomalyId ?? id),
        }
      },
      /**
       * Replace the current attempt anomaly without scoring or progressing.
       * Pass null for a normal baseline attempt.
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
      '__ATA_DEV__.forceNormal() / forceAnomaly(id) — queue next attempt',
      '__ATA_DEV__.environment.previewFloor(1) / .restore() / .state() / .peakDecay()',
      '__ATA_DEV__.hud.toggle() / .snapshot()',
      '__ATA_DEV__.preparePlaythrough({ seed: 1 }) / .restart()',
    ]
  }

  private getEnvironmentDevApi(): Record<string, unknown> {
    return {
      /**
       * Preview production environmental look for a floor stage.
       * Does not score routes, unlock narrative, or change peakDecay.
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
    lib.setMaxAnisotropy(Math.min(8, maxAniso || 4))
    await lib.preloadAvailable()
    // Refresh maps on already-built materials after first successful preload.
    const decay = this.floor?.materials.getDecay() ?? 0
    this.floor?.materials.setDecay(decay)
  }

  private buildScene(): void {
    // Kick off texture preload early; Start waits for completion.
    void this.ensureMaterialsLoaded()

    const floor = buildUniversityFloor()
    this.floor = floor
    this.scene.add(floor.group)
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
    this.syncArrivalFireDoorFromAccessMode()

    this.session = new GameSession(
      floor,
      this.collisionWorld,
      this.player,
      this.doorControllers,
      this.subtitleOverlay,
      () => this.applyLightingPresentation(),
    )
    this.session.encounters.bindCamera(this.camera)
    this.session.narrative.applyNoticeboards()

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

  private cycleStairAccessMode(): void {
    if (!this.floor) {
      return
    }
    const order = ['prologue', 'loop', 'dev'] as const
    const current = this.floor.config.stairAccessMode
    const next = order[(order.indexOf(current) + 1) % order.length]
    this.floor.applyStairAccessMode(next)
    this.syncArrivalFireDoorFromAccessMode()
    // eslint-disable-next-line no-console
    console.info(`[DEV] Stair access → ${next}`)
  }

  private syncArrivalFireDoorFromAccessMode(): void {
    if (!this.floor) {
      return
    }
    const mode = this.floor.config.stairAccessMode
    const fireDoor = this.doorControllers.find(
      (d) => d.build.entityId === 'staircase.arrival.firedoor',
    )
    if (!fireDoor) {
      return
    }
    if (mode === 'prologue') {
      fireDoor.setAccessMode('locked')
      fireDoor.lock()
      if (!fireDoor.isClosed()) {
        fireDoor.slamClosed(this.player.getCollider())
      }
    } else {
      fireDoor.setAccessMode('interactive')
      fireDoor.unlock()
    }
  }

  private devTeleportToStair(which: 'arrival' | 'descent'): void {
    if (!this.floor) {
      return
    }
    const stair = this.floor.staircases[which]
    if (which === 'arrival') {
      this.floor.applyStairAccessMode('dev')
      this.syncArrivalFireDoorFromAccessMode()
      const fireDoor = this.doorControllers.find(
        (d) => d.build.entityId === 'staircase.arrival.firedoor',
      )
      fireDoor?.open(true)
    }
    this.player.teleportTo(stair.corridorSafe)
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

  private handleResize(): void {
    const width = window.innerWidth
    const height = Math.max(window.innerHeight, 1)

    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
  }

  private tick = (timestamp?: number): void => {
    if (!this.running) {
      return
    }

    this.timer.update(timestamp)
    const deltaSeconds = this.timer.getDelta()
    this.update(deltaSeconds)
    this.renderer.render(this.scene, this.camera)
    this.animationFrameId = requestAnimationFrame(this.tick)
  }

  private update(deltaSeconds: number): void {
    const paused = this.session?.getUiState() === 'PAUSED'
    const victory = this.session?.getUiState() === 'VICTORY'

    if (!paused && !victory) {
      this.player.update(deltaSeconds)
    }

    const playerBody = this.player.getCollider()
    const vel = this.player.getVelocity()
    const horizontalSpeed = Math.hypot(vel.x, vel.z)

    if (this.player.isLocked() && !paused && !victory) {
      this.session?.update(deltaSeconds, playerBody, horizontalSpeed, false)
    } else if (this.session && !paused) {
      this.session.thoughts.update(deltaSeconds)
    }

    if (victory && !this.endingScreen.isVisible()) {
      this.endingScreen.show()
      if (this.player.isLocked()) {
        document.exitPointerLock?.()
      }
    }

    for (const door of this.doorControllers) {
      door.update(deltaSeconds, playerBody)
    }

    if (this.player.isLocked() && this.doorInteraction && !paused && !victory) {
      const prompt = this.doorInteraction.update(this.camera, playerBody)
      if (prompt) {
        this.interactionPrompt.show(prompt)
      } else {
        this.interactionPrompt.hide()
      }
    }

    this.collisionDebug?.updatePlayerHelper(playerBody)

    if (this.testingHud?.isVisible() && this.session) {
      this.testingHud.render(this.session.getDevInspectionSnapshot())
    }
  }
}

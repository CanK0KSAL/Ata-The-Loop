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
import { PlayerController } from '../player/PlayerController'
import { DEFAULT_PLAYER_SETTINGS } from '../player/PlayerSettings'
import { CollisionWorld } from '../physics/CollisionWorld'
import { CollisionDebug } from '../physics/CollisionDebug'
import { DoorController } from '../world/interaction/DoorController'
import { DoorInteraction } from '../world/interaction/DoorInteraction'
import { nextLightingProfile } from '../world/lighting/LightingProfiles'
import { LoopController } from '../gameplay/loop/LoopController'

/**
 * Owns the Three.js lifecycle:
 * renderer, scene, camera, resize handling, render loop, and high-level flow.
 *
 * Default playable world is the Phase 1.6 university floor prototype.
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
  private readonly collisionWorld: CollisionWorld
  private readonly player: PlayerController
  private readonly collisionDebug: CollisionDebug | null
  private floor: UniversityFloorBuild | null = null
  private doorControllers: DoorController[] = []
  private doorInteraction: DoorInteraction | null = null
  private loopController: LoopController | null = null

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
    // ACES + controlled exposure: primary fix for blown-out near-white walls
    // under overlapping untonemapped point lights.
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

    this.collisionDebug = import.meta.env.DEV
      ? new CollisionDebug(this.scene, this.collisionWorld)
      : null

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
          // Cycle NORMAL → UNEASY → NIGHTMARE for lighting verification.
          if (event.code === 'F4') {
            event.preventDefault()
            this.cycleLightingProfile()
            return
          }
          // Cycle prologue → loop → dev staircase access.
          if (event.code === 'F5') {
            event.preventDefault()
            this.cycleStairAccessMode()
            return
          }
          // Teleport to Staircase A (arrival) vestibule.
          if (event.code === 'F6') {
            event.preventDefault()
            this.devTeleportToStair('arrival')
            return
          }
          // Teleport to Staircase B (descent) vestibule.
          if (event.code === 'F7') {
            event.preventDefault()
            this.devTeleportToStair('descent')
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
      this.player.requestLock()
    })

    this.pauseOverlay.onResume(() => {
      this.player.requestLock()
    })

    this.player.onLock(() => {
      this.pauseOverlay.hide()
    })

    this.player.onUnlock(() => {
      this.interactionPrompt.hide()
      if (this.player.hasStarted() && !this.startScreen.isVisible()) {
        this.pauseOverlay.show()
      }
    })

    this.player.onLockError(() => {
      this.interactionPrompt.hide()
      if (this.player.hasStarted() && !this.startScreen.isVisible()) {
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
    this.player.dispose()
    this.startScreen.dispose()
    this.pauseOverlay.dispose()
    this.interactionPrompt.dispose()
    this.collisionDebug?.dispose()
    this.floor?.dispose()
    this.doorControllers = []
    this.doorInteraction = null
    this.loopController = null
    this.collisionWorld.clear()
    this.timer.dispose()
    this.renderer.dispose()
  }

  getLoopController(): LoopController | null {
    return this.loopController
  }

  /**
   * Full gameplay restart (Start again / explicit reset).
   * Pause/resume must not call this — loop state survives pause.
   */
  restartGameplay(): void {
    if (!this.floor || !this.loopController) {
      return
    }
    this.loopController.resetToPrologue()
    this.syncArrivalFireDoorFromAccessMode()
    this.player.resetToSpawn(this.floor.spawnFeet)
    this.player.setLookOrientation(this.floor.spawnYawRadians)
    this.loopController.notifyExternalReposition()
    this.applyLightingPresentation()
  }

  /** Development helper for manual verification — not used by gameplay. */
  getDebugInfo(): {
    running: boolean
    world: string
    floorLabel: string
    lightingProfile: string
    sceneObjects: number
    drawCalls: number
    triangles: number
    geometries: number
    textures: number
    canvasSize: { width: number; height: number }
    playerLocked: boolean
    grounded: boolean
    feet: { x: number; y: number; z: number }
    activeWalkSurface: string | null
    recoveryCount: number
    lastRecovery: ReturnType<CollisionWorld['getLastRecoveryDiagnostic']>
    worldMinY: number | null
    lowestValidY: number | null
    stairAccessMode: string | null
    stairEndpoints: {
      arrival: {
        corridor: { x: number; y: number; z: number }
        far: { x: number; y: number; z: number }
        turn: { x: number; y: number; z: number } | null
      }
      descent: {
        corridor: { x: number; y: number; z: number }
        far: { x: number; y: number; z: number }
        turn: { x: number; y: number; z: number } | null
      }
    } | null
    colliderCount: number
    entityCount: number
    doorCount: number
    collisionDebugVisible: boolean
    doorState: string | null
    loop: Record<string, unknown> | null
  } {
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
      loop: this.loopController
        ? {
            ...this.loopController.getDebugSnapshot(),
            velocity: { x: vel.x, y: vel.y, z: vel.z },
          }
        : null,
    }
  }

  private buildScene(): void {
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

    this.loopController = new LoopController({
      floor,
      world: this.collisionWorld,
      player: this.player,
      getArrivalFireDoor: () =>
        this.doorControllers.find(
          (d) => d.build.entityId === 'staircase.arrival.firedoor',
        ),
    })

    this.player.resetToSpawn(floor.spawnFeet)
    this.player.setLookOrientation(floor.spawnYawRadians)
    this.loopController.notifyExternalReposition()
  }

  /** DEV-only: cycle lighting profiles (F4). */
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

  /** DEV-only: cycle staircase access modes (F5). */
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

  /** DEV-only: F6 / F7 inspect stair vestibules on valid walking surfaces. */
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
    this.loopController?.notifyExternalReposition()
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
    this.player.update(deltaSeconds)

    // Intentional loop after locomotion — before render (no invalid intermediate frame).
    if (this.player.isLocked()) {
      this.loopController?.update(deltaSeconds)
    }

    const playerBody = this.player.getCollider()
    for (const door of this.doorControllers) {
      door.update(deltaSeconds, playerBody)
    }

    if (this.player.isLocked() && this.doorInteraction) {
      const prompt = this.doorInteraction.update(this.camera, playerBody)
      if (prompt) {
        this.interactionPrompt.show(prompt)
      } else {
        this.interactionPrompt.hide()
      }
    }

    this.collisionDebug?.updatePlayerHelper(playerBody)
  }
}

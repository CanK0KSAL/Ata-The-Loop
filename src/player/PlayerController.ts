import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js'
import {
  DEFAULT_PLAYER_SETTINGS,
  type PlayerSettings,
} from './PlayerSettings'
import {
  approachVelocity,
  clearKeyState,
  createEmptyKeyState,
  normalizePlanarInput,
  planarInputFromKeys,
  selectLocomotionSpeed,
  shouldSprint,
  type MovementKeyState,
} from './movementMath'
import type { CollisionWorld } from '../physics/CollisionWorld'
import { PlayerCollider } from '../physics/PlayerCollider'

/**
 * First-person look + locomotion controller.
 * Physical body lives in PlayerCollider; camera bob is cosmetic only.
 */
export class PlayerController {
  private readonly camera: PerspectiveCamera
  private readonly controls: PointerLockControls
  private readonly settings: PlayerSettings
  private readonly world: CollisionWorld
  private readonly keys: MovementKeyState = createEmptyKeyState()
  private readonly body: PlayerCollider

  private readonly onLockHandlers: Array<() => void> = []
  private readonly onUnlockHandlers: Array<() => void> = []
  private readonly onLockErrorHandlers: Array<() => void> = []

  private readonly velocity = new Vector3()
  private readonly wishHorizontal = new Vector3()
  private readonly forwardDir = new Vector3()
  private readonly rightDir = new Vector3()
  private readonly lookScratch = new Vector3()

  private horizontalSpeed = 0
  private bobPhase = 0
  private bobWeight = 0
  private inputEnabled = false
  private started = false

  private readonly handleKeyDown: (event: KeyboardEvent) => void
  private readonly handleKeyUp: (event: KeyboardEvent) => void
  private readonly handleBlur: () => void
  private readonly handleVisibilityChange: () => void
  private readonly handlePointerLockError: () => void
  private readonly handleControlsLock: () => void
  private readonly handleControlsUnlock: () => void

  constructor(
    camera: PerspectiveCamera,
    domElement: HTMLElement,
    world: CollisionWorld,
    settings: PlayerSettings = { ...DEFAULT_PLAYER_SETTINGS },
  ) {
    this.camera = camera
    this.settings = settings
    this.world = world

    this.body = new PlayerCollider({
      height: this.settings.capsuleHeight,
      radius: this.settings.capsuleRadius,
      eyeHeight: this.settings.eyeHeight,
    })

    this.camera.fov = this.settings.fov
    this.camera.updateProjectionMatrix()
    this.camera.rotation.set(0, 0, 0)

    this.controls = new PointerLockControls(this.camera, domElement)
    this.controls.pointerSpeed = this.settings.mouseSensitivity

    const maxPitch = this.settings.maxPitchRadians
    this.controls.minPolarAngle = Math.PI / 2 - maxPitch
    this.controls.maxPolarAngle = Math.PI / 2 + maxPitch

    this.handleKeyDown = (event: KeyboardEvent) => {
      if (!this.inputEnabled) {
        return
      }

      this.applyKeyCode(event.code, true)

      if (
        event.code === 'KeyW' ||
        event.code === 'KeyA' ||
        event.code === 'KeyS' ||
        event.code === 'KeyD' ||
        event.code === 'ShiftLeft' ||
        event.code === 'ShiftRight'
      ) {
        event.preventDefault()
      }
    }

    this.handleKeyUp = (event: KeyboardEvent) => {
      this.applyKeyCode(event.code, false)
    }

    this.handleBlur = () => {
      this.resetInput()
    }

    this.handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        this.resetInput()
      }
    }

    this.handlePointerLockError = () => {
      this.resetInput()
      for (const handler of this.onLockErrorHandlers) {
        handler()
      }
    }

    this.handleControlsLock = () => {
      this.inputEnabled = true
      for (const handler of this.onLockHandlers) {
        handler()
      }
    }

    this.handleControlsUnlock = () => {
      this.inputEnabled = false
      this.resetInput()
      this.velocity.x = 0
      this.velocity.z = 0
      this.horizontalSpeed = 0

      for (const handler of this.onUnlockHandlers) {
        handler()
      }
    }

    this.controls.addEventListener('lock', this.handleControlsLock)
    this.controls.addEventListener('unlock', this.handleControlsUnlock)
    domElement.ownerDocument.addEventListener(
      'pointerlockerror',
      this.handlePointerLockError,
    )
    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('keyup', this.handleKeyUp)
    window.addEventListener('blur', this.handleBlur)
    document.addEventListener('visibilitychange', this.handleVisibilityChange)
  }

  getCollider(): PlayerCollider {
    return this.body
  }

  getVelocity(): Vector3 {
    return this.velocity
  }

  onLock(handler: () => void): void {
    this.onLockHandlers.push(handler)
  }

  onUnlock(handler: () => void): void {
    this.onUnlockHandlers.push(handler)
  }

  onLockError(handler: () => void): void {
    this.onLockErrorHandlers.push(handler)
  }

  isLocked(): boolean {
    return this.controls.isLocked
  }

  isSprinting(): boolean {
    return this.inputEnabled && shouldSprint(this.keys)
  }

  hasStarted(): boolean {
    return this.started
  }

  /**
   * Request pointer lock from a trusted user gesture (Start / Resume click).
   */
  requestLock(): void {
    this.started = true

    try {
      this.controls.lock()
    } catch {
      this.handlePointerLockError()
    }
  }

  /**
   * Spawn / loop-ready reposition. Preserves camera look; optionally clears velocity.
   */
  teleportTo(
    feetPosition: Vector3,
    options: { resetVelocity?: boolean; settle?: boolean } = {},
  ): void {
    this.world.teleportPlayer(this.body, feetPosition, this.velocity, options)
    this.syncCameraFromBody()
  }

  resetToSpawn(feetPosition: Vector3): void {
    this.resetInput()
    this.horizontalSpeed = this.bobPhase = this.bobWeight = 0
    this.world.resetPlayerToSpawn(this.body, feetPosition, this.velocity)
    this.syncCameraFromBody()
  }

  /**
   * Intentional spatial-loop relocation.
   * Applies mapped look + velocity; settles onto walk surfaces without zeroing speed.
   */
  relocateForLoop(
    feetPosition: Vector3,
    options: {
      yawRadians: number
      pitchRadians: number
      velocity: Vector3
    },
  ): void {
    this.world.teleportPlayer(this.body, feetPosition, this.velocity, {
      resetVelocity: false,
      settle: true,
    })
    this.velocity.copy(options.velocity)
    this.setLookOrientation(options.yawRadians, options.pitchRadians)
    this.syncCameraFromBody()
  }

  /**
   * Set camera look (YXZ). Yaw `0` faces −Z; pitch is clamped to settings.
   */
  setLookOrientation(yawRadians: number, pitchRadians = 0): void {
    const maxPitch = this.settings.maxPitchRadians
    const pitch = MathUtils.clamp(pitchRadians, -maxPitch, maxPitch)
    this.camera.rotation.order = 'YXZ'
    this.camera.rotation.set(pitch, yawRadians, 0)
  }

  getLookYaw(): number {
    return this.camera.rotation.y
  }

  getLookPitch(): number {
    return this.camera.rotation.x
  }

  update(deltaSeconds: number): void {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1)

    if (!this.controls.isLocked) {
      // Still apply gravity/settling lightly while paused? Keep body stable.
      this.settleHeadBob(dt)
      this.syncCameraFromBody()
      return
    }

    const sprinting = this.isSprinting()
    const speed = selectLocomotionSpeed(
      sprinting,
      this.settings.walkSpeed,
      this.settings.sprintSpeed,
    )

    this.computeMoveBasis()
    const planar = normalizePlanarInput(planarInputFromKeys(this.keys))

    this.wishHorizontal
      .set(0, 0, 0)
      .addScaledVector(this.forwardDir, planar.forward * speed)
      .addScaledVector(this.rightDir, planar.right * speed)

    const targetSpeed = this.wishHorizontal.length()
    const targetYawX =
      targetSpeed > 1e-6 ? this.wishHorizontal.x : 0
    const targetYawZ =
      targetSpeed > 1e-6 ? this.wishHorizontal.z : 0

    // Accelerate each horizontal axis toward the wish velocity.
    this.velocity.x = approachVelocity(
      this.velocity.x,
      targetYawX,
      this.settings.acceleration,
      this.settings.deceleration,
      dt,
    )
    this.velocity.z = approachVelocity(
      this.velocity.z,
      targetYawZ,
      this.settings.acceleration,
      this.settings.deceleration,
      dt,
    )

    if (!this.body.grounded) {
      this.velocity.y -= this.settings.gravity * dt
    } else if (this.velocity.y < 0) {
      this.velocity.y = 0
    }

    // Keep a tiny downward bias so ground contact remains stable on flats.
    if (this.body.grounded) {
      this.velocity.y = Math.min(this.velocity.y, -0.1)
    }

    this.world.movePlayer(this.body, this.velocity, dt)

    this.horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z)
    this.updateHeadBob(dt, sprinting, this.horizontalSpeed)
    this.syncCameraFromBody()
  }

  dispose(): void {
    this.controls.removeEventListener('lock', this.handleControlsLock)
    this.controls.removeEventListener('unlock', this.handleControlsUnlock)
    this.controls.domElement?.ownerDocument.removeEventListener(
      'pointerlockerror',
      this.handlePointerLockError,
    )
    window.removeEventListener('keydown', this.handleKeyDown)
    window.removeEventListener('keyup', this.handleKeyUp)
    window.removeEventListener('blur', this.handleBlur)
    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange,
    )

    if (this.controls.isLocked) {
      this.controls.unlock()
    }

    this.controls.dispose()
    this.onLockHandlers.length = 0
    this.onUnlockHandlers.length = 0
    this.onLockErrorHandlers.length = 0
  }

  private computeMoveBasis(): void {
    // Right vector from camera basis, flattened.
    this.rightDir.setFromMatrixColumn(this.camera.matrix, 0)
    this.rightDir.y = 0
    if (this.rightDir.lengthSq() < 1e-8) {
      this.rightDir.set(1, 0, 0)
    } else {
      this.rightDir.normalize()
    }

    // Forward on XZ: up × right (same as PointerLockControls.moveForward).
    this.forwardDir.crossVectors(this.camera.up, this.rightDir).normalize()
  }

  private syncCameraFromBody(): void {
    const eye = this.body.getEyePosition(this.lookScratch)
    let bobOffset = 0

    if (this.settings.headBobEnabled && this.bobWeight > 0.001) {
      const sprinting =
        shouldSprint(this.keys) ||
        this.horizontalSpeed > this.settings.walkSpeed + 0.2
      const amplitude = sprinting
        ? this.settings.headBobSprintAmplitude
        : this.settings.headBobWalkAmplitude
      bobOffset = Math.sin(this.bobPhase) * amplitude * this.bobWeight
    }

    // Camera follows collider; bob never feeds back into physics.
    this.camera.position.set(eye.x, eye.y + bobOffset, eye.z)
  }

  private applyKeyCode(code: string, pressed: boolean): void {
    switch (code) {
      case 'KeyW':
        this.keys.forward = pressed
        break
      case 'KeyS':
        this.keys.backward = pressed
        break
      case 'KeyA':
        this.keys.left = pressed
        break
      case 'KeyD':
        this.keys.right = pressed
        break
      case 'ShiftLeft':
      case 'ShiftRight':
        this.keys.sprint = pressed
        break
      default:
        break
    }
  }

  private resetInput(): void {
    clearKeyState(this.keys)
  }

  private updateHeadBob(
    deltaSeconds: number,
    sprinting: boolean,
    speedMagnitude: number,
  ): void {
    if (!this.settings.headBobEnabled) {
      this.bobWeight = 0
      this.bobPhase = 0
      return
    }

    const moving = speedMagnitude > 0.05 && this.body.grounded
    const targetWeight = moving ? 1 : 0
    this.bobWeight = MathUtils.damp(
      this.bobWeight,
      targetWeight,
      this.settings.headBobReturnSpeed,
      deltaSeconds,
    )

    if (moving) {
      const frequency = sprinting
        ? this.settings.headBobSprintFrequency
        : this.settings.headBobWalkFrequency
      const referenceSpeed = sprinting
        ? this.settings.sprintSpeed
        : this.settings.walkSpeed
      const speedFactor = Math.min(speedMagnitude / referenceSpeed, 1.25)
      this.bobPhase += deltaSeconds * frequency * Math.PI * 2 * speedFactor
    }
  }

  private settleHeadBob(deltaSeconds: number): void {
    if (!this.settings.headBobEnabled) {
      this.bobWeight = 0
      return
    }

    this.bobWeight = MathUtils.damp(
      this.bobWeight,
      0,
      this.settings.headBobReturnSpeed,
      deltaSeconds,
    )
  }
}

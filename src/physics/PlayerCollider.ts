import { Vector3 } from 'three'
import { Capsule } from 'three/addons/math/Capsule.js'

export interface PlayerColliderDimensions {
  /** Total capsule height in metres (including hemispheres). */
  height: number
  /** Capsule radius in metres. */
  radius: number
  /** Camera eye height above the feet. */
  eyeHeight: number
}

export const DEFAULT_PLAYER_COLLIDER: Readonly<PlayerColliderDimensions> = {
  height: 1.8,
  radius: 0.3,
  eyeHeight: 1.7,
}

export interface TeleportOptions {
  /** When true, callers should also zero gameplay velocity. */
  resetVelocity?: boolean
}

/**
 * Physical player body. Independent from cosmetic camera head bob.
 * Capsule endpoints are sphere centers; feet sit at start.y - radius.
 */
export class PlayerCollider {
  readonly capsule: Capsule
  readonly height: number
  readonly radius: number
  readonly eyeHeight: number

  grounded = false
  /** Changes only on explicit relocations, never on collision or ordinary travel. */
  private teleportRevision = 0

  get relocationId(): number {
    return this.teleportRevision
  }

  private readonly feet = new Vector3()
  private readonly eye = new Vector3()

  constructor(dimensions: PlayerColliderDimensions = DEFAULT_PLAYER_COLLIDER) {
    this.height = dimensions.height
    this.radius = dimensions.radius
    this.eyeHeight = dimensions.eyeHeight

    this.capsule = new Capsule(
      new Vector3(0, this.radius, 0),
      new Vector3(0, this.height - this.radius, 0),
      this.radius,
    )
  }

  getFeetPosition(target: Vector3 = this.feet): Vector3 {
    return target.set(
      this.capsule.start.x,
      this.capsule.start.y - this.radius,
      this.capsule.start.z,
    )
  }

  getEyePosition(target: Vector3 = this.eye): Vector3 {
    const feet = this.getFeetPosition(this.feet)
    return target.set(feet.x, feet.y + this.eyeHeight, feet.z)
  }

  setFeetPosition(x: number, y: number, z: number): void {
    this.capsule.start.set(x, y + this.radius, z)
    this.capsule.end.set(x, y + this.height - this.radius, z)
  }

  setFeetPositionFromVector(position: Vector3): void {
    this.setFeetPosition(position.x, position.y, position.z)
  }

  /**
   * Reposition for spawns / future loop teleports.
   * Does not touch camera look rotation — caller decides orientation.
   */
  teleportTo(feetPosition: Vector3, _options: TeleportOptions = {}): void {
    this.teleportRevision += 1
    this.setFeetPositionFromVector(feetPosition)
    this.grounded = false
  }

  translate(offset: Vector3): void {
    this.capsule.translate(offset)
  }

  copyCapsuleTo(target: Capsule): Capsule {
    return target.copy(this.capsule)
  }
}

/**
 * Lightweight LoopPlayerHandle for vitest — no PointerLock / DOM.
 */
import { Vector3 } from 'three'
import type { CollisionWorld } from '../../physics/CollisionWorld'
import { PlayerCollider } from '../../physics/PlayerCollider'
import type { LoopPlayerHandle } from './LoopController'

export class TestLoopPlayer implements LoopPlayerHandle {
  readonly body = new PlayerCollider()
  readonly velocity = new Vector3()
  private yaw = 0
  private pitch = 0
  private readonly world: CollisionWorld

  constructor(world: CollisionWorld) {
    this.world = world
  }

  getCollider(): PlayerCollider {
    return this.body
  }

  getVelocity(): Vector3 {
    return this.velocity
  }

  getLookYaw(): number {
    return this.yaw
  }

  getLookPitch(): number {
    return this.pitch
  }

  setLookOrientation(yawRadians: number, pitchRadians = 0): void {
    this.yaw = yawRadians
    this.pitch = pitchRadians
  }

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
  }

  resetToSpawn(feet: Vector3): void {
    this.world.resetPlayerToSpawn(this.body, feet, this.velocity)
  }

  spawn(feet: Vector3, yaw = 0): void {
    this.world.teleportPlayer(this.body, feet, this.velocity)
    this.setLookOrientation(yaw, 0)
  }
}

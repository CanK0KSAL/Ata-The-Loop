import { Vector3 } from 'three'
import type { PlayerCollider } from '../../physics/PlayerCollider'
import type { AudioManager } from './AudioManager'

/**
 * Distance-based footstep cadence. Silent until footstep assets are available.
 */
export class FootstepSystem {
  private accum = 0
  private readonly last = new Vector3()
  private hasLast = false
  private readonly strideWalk = 0.85
  private readonly strideSprint = 0.65
  private enabled = true

  private readonly audio: AudioManager

  constructor(audio: AudioManager) {
    this.audio = audio
  }

  reset(): void {
    this.accum = 0
    this.hasLast = false
  }

  /** Start measuring from the destination, including the very next real step. */
  rebase(player: PlayerCollider): void {
    this.accum = 0
    player.getFeetPosition(this.last)
    this.hasLast = true
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
  }

  update(
    player: PlayerCollider,
    horizontalSpeed: number,
    sprinting: boolean,
  ): void {
    if (!this.enabled || !player.grounded || horizontalSpeed < 0.15) {
      this.hasLast = false
      return
    }
    const feet = player.getFeetPosition()
    if (!this.hasLast) {
      this.last.copy(feet)
      this.hasLast = true
      return
    }
    const dist = Math.hypot(feet.x - this.last.x, feet.z - this.last.z)
    this.last.copy(feet)
    if (dist === 0) return
    this.accum += dist
    const stride = sprinting ? this.strideSprint : this.strideWalk
    while (this.accum >= stride) {
      this.accum -= stride
      this.audio.play('footstep.concrete', 'SFX')
    }
  }
}

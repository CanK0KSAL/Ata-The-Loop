import type { DoorController, DoorMotionState } from '../../world/interaction/DoorController'
import type { AudioManager } from './AudioManager'

/**
 * Event-driven door SFX. Silent when assets are unavailable.
 */
export class DoorAudioBinding {
  private readonly lastState = new Map<string, DoorMotionState>()

  private readonly doors: DoorController[]
  private readonly audio: AudioManager

  constructor(doors: DoorController[], audio: AudioManager) {
    this.doors = doors
    this.audio = audio
    for (const door of doors) {
      this.lastState.set(door.build.entityId, door.getState())
    }
  }

  update(): void {
    for (const door of this.doors) {
      const id = door.build.entityId
      const state = door.getState()
      const prev = this.lastState.get(id)
      if (prev === state) {
        continue
      }
      this.lastState.set(id, state)
      // Directed motion has its own positional cues. Still track its state so
      // the next manual interaction starts from the right pose.
      if (door.isDirected() || door.hasPendingRestore()) continue
      if (state === 'opening' && prev === 'closed') {
        this.audio.play('door.open', 'SFX')
      } else if (state === 'closing' && (prev === 'open' || prev === 'opening')) {
        this.audio.play('door.close', 'SFX')
      } else if (state === 'closed' && prev === 'closing') {
        this.audio.play('door.close', 'SFX')
      }
    }
  }

  reset(): void {
    this.lastState.clear()
    for (const door of this.doors) {
      this.lastState.set(door.build.entityId, door.getState())
    }
  }
}

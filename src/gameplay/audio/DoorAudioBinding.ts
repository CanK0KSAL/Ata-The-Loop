import type { DoorController } from '../../world/interaction/DoorController'
import type { AudioManager } from './AudioManager'

/** Consume manual motion events after simulation, independent of final pose or ownership. */
export class DoorAudioBinding {
  private readonly doors: DoorController[]
  private readonly audio: AudioManager

  constructor(doors: DoorController[], audio: AudioManager) {
    this.doors = doors
    this.audio = audio
  }

  update(): void {
    for (const door of this.doors) {
      const event = door.takeMotionEvent()
      if (event === 'opened') this.audio.play('door.open', 'SFX')
      if (event === 'closed') this.audio.play('door.close', 'SFX')
    }
  }

  reset(): void {
    for (const door of this.doors) door.takeMotionEvent()
  }
}

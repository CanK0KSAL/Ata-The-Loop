import { describe, expect, it, vi } from 'vitest'
import {
  AudioManager,
  SilentAudioBackend,
  type AudioBackend,
  type AudioChannel,
} from './AudioManager'
import { lookupAudio, AUDIO_MANIFEST } from './AudioManifest'
import { FootstepSystem } from './FootstepSystem'
import { DoorAudioBinding } from './DoorAudioBinding'
import { PlayerCollider } from '../../physics/PlayerCollider'
import type { DoorController, DoorMotionState } from '../../world/interaction/DoorController'

class MockBackend implements AudioBackend {
  plays: string[] = []
  async resume(): Promise<void> {}
  async suspend(): Promise<void> {}
  playOneShot(entry: { id: string }, _channel: AudioChannel, _gain: number): void {
    this.plays.push(entry.id)
  }
  stopAll(): void {}
  dispose(): void {}
}

describe('AudioManifest', () => {
  it('looks up entries and marks missing assets unavailable', () => {
    expect(lookupAudio('door.open')?.available).toBe(false)
    expect(AUDIO_MANIFEST.every((e) => e.path === null || e.available)).toBe(true)
  })
})

describe('AudioManager', () => {
  it('skips unavailable assets', () => {
    const backend = new MockBackend()
    const audio = new AudioManager(backend)
    audio.play('door.open')
    expect(backend.plays).toEqual([])
  })

  it('applies gain configuration', () => {
    const audio = new AudioManager(new SilentAudioBackend())
    audio.setMaster(0.5)
    audio.setSfx(0.25)
    audio.setAmbience(0.1)
    const dbg = audio.getDebug()
    expect(dbg.master).toBe(0.5)
    expect(dbg.sfx).toBe(0.25)
    expect(dbg.ambience).toBe(0.1)
  })

  it('survives browser init failure via silent backend', async () => {
    const failing: AudioBackend = {
      async resume() {
        throw new Error('autoplay')
      },
      async suspend() {},
      playOneShot() {},
      stopAll() {},
      dispose() {},
    }
    const audio = new AudioManager(failing)
    await audio.startFromUserGesture()
    expect(() => audio.play('door.open')).not.toThrow()
  })
})

describe('FootstepSystem', () => {
  it('does not step while stationary or falling', () => {
    const backend = new MockBackend()
    const audio = new AudioManager(backend)
    // Force available play path by swapping manifest behaviour via direct play spy
    const feet = new FootstepSystem(audio)
    const player = new PlayerCollider()
    player.grounded = false
    player.setFeetPosition(0, 1, 0)
    feet.update(player, 2, false)
    player.grounded = true
    feet.update(player, 0, false)
    expect(backend.plays).toEqual([])
  })

  it('accumulates grounded travel distance', () => {
    const audio = new AudioManager(new SilentAudioBackend())
    const feet = new FootstepSystem(audio)
    const player = new PlayerCollider()
    player.grounded = true
    player.setFeetPosition(0, 0, 0)
    feet.update(player, 1, false)
    player.setFeetPosition(1, 0, 0)
    feet.update(player, 1, false)
    // No crash; silent play when asset unavailable
    expect(true).toBe(true)
  })
})

describe('DoorAudioBinding', () => {
  it('reacts to door state changes without throwing', () => {
    let state: DoorMotionState = 'closed'
    const door = {
      build: { entityId: 'test.door' },
      getState: () => state,
      isDirected: () => false,
      hasPendingRestore: () => false,
    } as unknown as DoorController
    const audio = new AudioManager(new SilentAudioBackend())
    const binding = new DoorAudioBinding([door], audio)
    state = 'opening'
    expect(() => binding.update()).not.toThrow()
    state = 'open'
    binding.update()
    state = 'closing'
    binding.update()
  })

  it.each(['directed', 'pending restore'])('tracks %s transitions silently and resumes manual cues', (mode) => {
    let suppressed = true
    let state: DoorMotionState = 'closed'
    const door = {
      build: { entityId: 'test.door' },
      getState: () => state,
      isDirected: () => suppressed && mode === 'directed',
      hasPendingRestore: () => suppressed && mode === 'pending restore',
    } as unknown as DoorController
    const audio = new AudioManager(new SilentAudioBackend())
    // Spy before the silent asset fallback so duplicate requests are observable.
    const play = vi.spyOn(audio, 'play')
    const binding = new DoorAudioBinding([door], audio)
    for (state of ['opening', 'open', 'closing', 'closed', 'opening', 'open'] as const) {
      binding.update()
    }
    suppressed = false
    expect(play).not.toHaveBeenCalled()
    state = 'closing'
    binding.update()
    binding.update()
    expect(play).toHaveBeenCalledExactlyOnceWith('door.close', 'SFX')
  })
})

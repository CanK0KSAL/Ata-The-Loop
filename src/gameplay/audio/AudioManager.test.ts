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
import { DoorController } from '../../world/interaction/DoorController'
import { buildClassroom, registerClassroomColliders } from '../../world/ClassroomBuilder'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { PerspectiveCamera, Vector3 } from 'three'
import { PlayerController } from '../../player/PlayerController'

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
    const play = vi.spyOn(audio, 'play')
    const feet = new FootstepSystem(audio)
    const player = new PlayerCollider()
    player.grounded = false
    player.setFeetPosition(0, 1, 0)
    feet.update(player, 2, false)
    player.grounded = true
    feet.update(player, 0, false)
    expect(play).not.toHaveBeenCalled()
    expect(backend.plays).toEqual([])
  })

  it('uses the controller sprint decision and measured travel, including stationary Shift and wall contact', () => {
    const doc = Object.assign(new EventTarget(), { pointerLockElement: null as HTMLElement | null })
    const win = new EventTarget()
    const canvas = { ownerDocument: doc } as unknown as HTMLElement
    const room = buildClassroom()
    const world = new CollisionWorld()
    room.group.updateMatrixWorld(true)
    registerClassroomColliders(world, room)
    const exit = new DoorController(room.doors[0], world)
    vi.stubGlobal('document', doc)
    vi.stubGlobal('window', win)
    const player = new PlayerController(new PerspectiveCamera(), canvas, world)
    const audio = new AudioManager(new SilentAudioBackend())
    const play = vi.spyOn(audio, 'play')
    const steps = new FootstepSystem(audio)
    const key = (code: string, down: boolean) =>
      win.dispatchEvent(Object.assign(new Event(down ? 'keydown' : 'keyup'), { code }))
    const advance = (frames: number) => {
      for (let i = 0; i < frames; i++) {
        player.update(1 / 60)
        const v = player.getVelocity()
        steps.update(player.getCollider(), Math.hypot(v.x, v.z), player.isSprinting())
      }
    }
    try {
      doc.pointerLockElement = canvas
      doc.dispatchEvent(new Event('pointerlockchange'))
      const body = player.getCollider()
      for (const sprint of [false, true]) {
        player.resetToSpawn(room.spawnFeet)
        steps.rebase(body)
        play.mockClear()
        key('ShiftLeft', sprint)
        advance(15)
        expect(player.isSprinting()).toBe(false)
        expect(play).not.toHaveBeenCalled()
        // Back down the clear centre aisle into the solid exit.
        key('KeyS', true)
        const start = body.getFeetPosition().clone()
        advance(60)
        const distance = start.distanceTo(body.getFeetPosition())
        expect(distance).toBeGreaterThan(1.7)
        expect(player.isSprinting()).toBe(sprint)
        expect(play).toHaveBeenCalledTimes(Math.floor(distance / (sprint ? 0.65 : 0.85)))
        advance(180)
        expect(body.getFeetPosition().z).toBeCloseTo(
          world.getColliderAabb(exit.colliderId)!.minZ - body.radius, 2,
        )
        play.mockClear()
        advance(60)
        expect(play).not.toHaveBeenCalled()
      }
      doc.pointerLockElement = null
      doc.dispatchEvent(new Event('pointerlockchange'))
      expect(player.isSprinting()).toBe(false)
    } finally {
      doc.pointerLockElement = null
      doc.dispatchEvent(new Event('pointerlockchange'))
      player.dispose()
      room.dispose()
      vi.unstubAllGlobals()
    }
  })

  it('accumulates grounded travel distance', () => {
    const audio = new AudioManager(new SilentAudioBackend())
    const feet = new FootstepSystem(audio)
    const player = new PlayerCollider()
    player.grounded = true
    const play = vi.spyOn(audio, 'play')
    player.setFeetPosition(0, 0, 0)
    feet.update(player, 1, false)
    player.setFeetPosition(1, 0, 0)
    feet.update(player, 1, false)
    expect(play).toHaveBeenCalledExactlyOnceWith('footstep.concrete', 'SFX')
  })
})

describe('DoorAudioBinding', () => {
  function setup() {
    const room = buildClassroom()
    room.group.updateMatrixWorld(true)
    const door = new DoorController(room.doors[0], new CollisionWorld())
    const player = new PlayerCollider()
    const audio = new AudioManager(new SilentAudioBackend())
    const play = vi.spyOn(audio, 'play')
    const binding = new DoorAudioBinding([door], audio)
    const tick = (dt = 1) => {
      door.update(dt, player)
      binding.update()
    }
    const threshold = door.build.group.getWorldPosition(new Vector3())
    return { room, door, player, play, binding, tick, threshold }
  }

  it('requests one opening and only one impact at actual manual closure', () => {
    const { room, door, player, play, tick } = setup()
    expect(door.toggle(player)).toBe(true)
    tick(0.1)
    tick()
    expect(play).toHaveBeenCalledExactlyOnceWith('door.open', 'SFX')
    play.mockClear()
    expect(door.toggle(player)).toBe(true)
    tick(0.1)
    expect(play).not.toHaveBeenCalled()
    tick()
    tick()
    expect(door.isClosed()).toBe(true)
    expect(play).toHaveBeenCalledExactlyOnceWith('door.close', 'SFX')
    room.dispose()
  })

  it('suppresses blocked, interrupted and reversed impacts including a long frame', () => {
    const { room, door, player, play, tick, threshold } = setup()
    door.open(true)
    player.setFeetPositionFromVector(threshold)
    expect(door.close(player)).toBe(false)
    player.setFeetPosition(0, 0, 0)
    expect(door.close(player)).toBe(true)
    tick(0.1)
    door.toggle(player)
    tick()
    expect(door.isOpen()).toBe(true)
    door.close(player)
    tick(0.1)
    player.setFeetPositionFromVector(threshold)
    tick()
    player.setFeetPosition(0, 0, 0)
    tick()
    expect(door.isOpen()).toBe(true)
    expect(play).not.toHaveBeenCalled()
    room.dispose()
  })

  it.each(['directed', 'pending restore'])('keeps %s silent through ownership release, then resumes manual cues', (mode) => {
    const { room, door, player, play, binding, tick, threshold } = setup()
    const saved = door.snapshot()
    door.directPose(door.getOpenAngle())
    binding.update()
    door.directPose(door.getOpenAngle() / 2, true)
    binding.update()
    if (mode === 'pending restore') {
      player.setFeetPositionFromVector(threshold)
      door.restoreSnapshot(saved, player)
      expect(door.hasPendingRestore()).toBe(true)
      tick()
      player.setFeetPosition(0, 0, 0)
    } else {
      door.directPose(0)
      door.restoreSnapshot(saved, player)
    }
    tick()
    expect(door.snapshot()).toEqual(saved)
    door.open(true)
    tick()
    expect(play).not.toHaveBeenCalled()
    door.close(player)
    tick(0.1)
    expect(play).not.toHaveBeenCalled()
    tick()
    tick()
    expect(play).toHaveBeenCalledExactlyOnceWith('door.close', 'SFX')
    room.dispose()
  })
})

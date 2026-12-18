import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import {
  CollisionWorld,
  createInvisibleBoxMesh,
} from '../../physics/CollisionWorld'
import { DoorController } from '../../world/interaction/DoorController'
import { LoopController } from './LoopController'
import { TestLoopPlayer } from './testLoopPlayer'
import { detectForwardCrossing } from './LoopTransition'

function setup() {
  const floor = buildUniversityFloor({ stairAccessMode: 'prologue' })
  floor.group.updateMatrixWorld(true)
  const world = new CollisionWorld()
  registerUniversityFloorColliders(world, floor)
  world.resetRecoveryCount()
  const player = new TestLoopPlayer(world)
  const doors = floor.doors.map(
    (spec) =>
      new DoorController(spec.build, world, {
        access: spec.access,
        locked: spec.locked,
        openAngle: spec.openAngle,
      }),
  )
  const loop = new LoopController({
    floor,
    world,
    player,
    getArrivalFireDoor: () =>
      doors.find((d) => d.build.entityId === 'staircase.arrival.firedoor'),
    cooldownSeconds: 0.05,
  })
  return { floor, world, player, doors, loop }
}

describe('LoopController', () => {
  it('starts in PROLOGUE with armed forward trigger', () => {
    const { floor, loop, player } = setup()
    expect(loop.getState().stage).toBe('PROLOGUE')
    expect(loop.getState().forwardTriggerArmed).toBe(true)
    expect(loop.getState().intentionalTransitionCount).toBe(0)
    player.spawn(floor.spawnFeet, floor.spawnYawRadians)
    loop.notifyExternalReposition()
    floor.dispose()
  })

  it('rejects invalid destination without advancing counters', () => {
    const { floor, world, player, loop, doors } = setup()
    const beforeDoors = doors.map((door) => door.snapshot())
    const frames = loop.getFrames()
    const blocker = createInvisibleBoxMesh(2, 2.5, 2, 0, 1.2, 0)
    // Place blocker at destination origin.
    blocker.position.set(
      frames.forwardDestination.origin.x,
      frames.forwardDestination.groundY + 1.2,
      frames.forwardDestination.origin.z,
    )
    blocker.updateMatrixWorld(true)
    world.registerCollider(blocker, 'test.dest.blocker')
    world.rebuild()

    // Stand just before source plane and force try.
    const src = frames.forwardSource
    player.spawn(
      new Vector3(src.origin.x - 0.4, src.groundY, src.origin.z),
      0,
    )
    loop.notifyExternalReposition()

    const before = loop.getState()
    const event = loop.tryForwardTransition()
    expect(event).toBeNull()
    expect(floor.config.stairAccessMode).toBe('prologue')
    expect(doors.map((door) => door.snapshot())).toEqual(beforeDoors)
    expect(loop.getState().intentionalTransitionCount).toBe(
      before.intentionalTransitionCount,
    )
    expect(loop.getState().prologueComplete).toBe(false)
    expect(loop.getState().lastRejectedReason).toMatch(/destination/)
    expect(world.getRecoveryCount()).toBe(0)

    floor.dispose()
  })

  it('disarms after success and rearms only after leaving the source region', () => {
    const { floor, player, loop, world } = setup()
    const src = loop.getFrames().forwardSource

    player.spawn(
      new Vector3(src.origin.x - 0.35, src.groundY, src.origin.z),
      0,
    )
    loop.notifyExternalReposition()
    // Ensure approach sample then cross via update.
    player.body.setFeetPosition(src.origin.x - 0.25, src.groundY, src.origin.z)
    loop.update(1 / 60)
    player.body.setFeetPosition(src.origin.x + 0.2, src.groundY, src.origin.z)
    const event = loop.update(1 / 60)

    expect(event).not.toBeNull()
    expect(loop.getState().stage).toBe('LOOP_ACTIVE')
    expect(loop.getState().forwardTriggerArmed).toBe(false)
    expect(world.getRecoveryCount()).toBe(0)

    // Stay put — no second transition.
    for (let i = 0; i < 30; i += 1) {
      expect(loop.update(1 / 60)).toBeNull()
    }
    expect(loop.getState().forwardTransitionCount).toBe(1)

    // Leave source (we are at destination) — already outside; rearm.
    loop.update(1 / 60)
    expect(loop.getState().forwardTriggerArmed).toBe(true)

    floor.dispose()
  })

  it('resetToPrologue restores counters and classroom recovery', () => {
    const { floor, player, loop, world } = setup()
    const src = loop.getFrames().forwardSource
    player.spawn(
      new Vector3(src.origin.x - 0.3, src.groundY, src.origin.z),
      0,
    )
    loop.notifyExternalReposition()
    player.body.setFeetPosition(src.origin.x - 0.2, src.groundY, src.origin.z)
    loop.update(1 / 60)
    player.body.setFeetPosition(src.origin.x + 0.25, src.groundY, src.origin.z)
    loop.update(1 / 60)
    expect(loop.getState().forwardTransitionCount).toBe(1)

    loop.resetToPrologue()
    player.spawn(floor.spawnFeet, floor.spawnYawRadians)
    loop.notifyExternalReposition()
    expect(loop.getState().stage).toBe('PROLOGUE')
    expect(loop.getState().forwardTransitionCount).toBe(0)
    expect(loop.getState().prologueComplete).toBe(false)
    expect(world.getRecoveryPosition()?.y).toBeCloseTo(floor.spawnFeet.y, 5)

    floor.dispose()
  })

  it('source frame plane is directionally gated', () => {
    const { floor, loop } = setup()
    const src = loop.getFrames().forwardSource
    expect(
      detectForwardCrossing(src, {
        previous: {
          x: src.origin.x - 0.3,
          y: src.groundY,
          z: src.origin.z,
        },
        current: {
          x: src.origin.x + 0.2,
          y: src.groundY,
          z: src.origin.z,
        },
      }),
    ).toBe(true)
    floor.dispose()
  })
})

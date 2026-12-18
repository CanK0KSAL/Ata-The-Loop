import { describe, expect, it } from 'vitest'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { DoorController } from '../../world/interaction/DoorController'
import { PlayerCollider } from '../../physics/PlayerCollider'
import { EncounterDirector } from './EncounterDirector'

describe('EncounterDirector', () => {
  it('fires proximity closing-door encounter once per attempt', () => {
    const floor = buildUniversityFloor()
    floor.group.updateMatrixWorld(true)
    const world = new CollisionWorld()
    registerUniversityFloorColliders(world, floor)
    const doors = floor.doors.map(
      (spec) =>
        new DoorController(spec.build, world, {
          access: spec.access,
          locked: spec.locked,
          openAngle: spec.openAngle,
        }),
    )
    const door = doors.find((d) => d.build.entityId === 'classroom.second.door.main')!
    door.open(true)
    floor.group.userData._closingDoorAnomaly = true

    const encounters = new EncounterDirector(floor, () => doors)
    encounters.setAttemptId(1)
    const player = new PlayerCollider()
    const opening = floor.corridor.openings.secondClassroomDoor
    player.setFeetPosition(opening.x, 0, opening.z + 0.5)

    const angle = door.getAngle()
    encounters.update(0.016, player)
    encounters.update(0.1, player)
    expect(door.isClosed() || door.getState() === 'closing').toBe(true)
    // Both endpoints are clear here, but the swing would cross the player.
    expect(door.hasPendingRestore()).toBe(true)
    door.update(1, player)
    expect(door.getAngle()).toBe(angle)
    player.setFeetPosition(opening.x, 0, opening.z - 1.5)
    door.update(1 / 60, player)
    expect(door.isClosed()).toBe(true)
    expect(door.hasPendingRestore()).toBe(false)
    expect(door.takeMotionEvent()).toBeNull()

    door.open(true)
    encounters.update(0.016, player)
    encounters.update(0.1, player)
    expect(door.isOpen()).toBe(true)
    const debug = encounters.getDebug()
    expect((debug.fired as string[]).some((k) => k.startsWith('closing_door_'))).toBe(
      true,
    )
    floor.dispose()
  })

  it('cancels delayed actions and supports pause', () => {
    const floor = buildUniversityFloor()
    const doors: DoorController[] = []
    const encounters = new EncounterDirector(floor, () => doors)
    encounters.setAttemptId(3)
    let ran = false
    encounters.schedule('later', 1, () => {
      ran = true
    })
    encounters.pause()
    encounters.update(2, new PlayerCollider())
    expect(ran).toBe(false)
    encounters.resume()
    encounters.cancelAttempt()
    encounters.update(2, new PlayerCollider())
    expect(ran).toBe(false)
  })

  it('reset clears scheduler', () => {
    const floor = buildUniversityFloor()
    const encounters = new EncounterDirector(floor, () => [])
    encounters.setAttemptId(1)
    encounters.schedule('x', 5, () => {})
    encounters.reset()
    expect((encounters.getDebug().queued as string[]).length).toBe(0)
  })
})

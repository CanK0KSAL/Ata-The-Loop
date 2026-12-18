import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { DoorController } from '../../world/interaction/DoorController'
import { TestLoopPlayer } from '../loop/testLoopPlayer'
import { GameSession } from './GameSession'
import { countActiveStillWorkingScreens } from '../anomalies/stillWorking'

function mockThoughts() {
  return { show() {}, hide() {}, setEnabled() {} }
}

function setup() {
  const floor = buildUniversityFloor({ stairAccessMode: 'prologue' })
  floor.group.updateMatrixWorld(true)
  const world = new CollisionWorld()
  registerUniversityFloorColliders(world, floor)
  const player = new TestLoopPlayer(world)
  const doors = floor.doors.map(
    (spec) =>
      new DoorController(spec.build, world, {
        access: spec.access,
        locked: spec.locked,
        openAngle: spec.openAngle,
      }),
  )
  const session = new GameSession(floor, world, player, doors, mockThoughts())
  void session.beginPlay()
  return { floor, world, player, doors, session }
}

function expectAllSigns(floor: ReturnType<typeof buildUniversityFloor>, label: string) {
  expect(floor.propApis.floorSigns.length).toBeGreaterThanOrEqual(4)
  const ids = floor.propApis.floorSigns.map((s) => s.id).sort()
  expect(ids).toEqual(
    [
      'floor.sign.descent',
      'floor.sign.main',
      'staircase.arrival.sign',
      'staircase.descent.sign',
    ].sort(),
  )
  for (const sign of floor.propApis.floorSigns) {
    expect(sign.getFloorLabel()).toBe(label)
    expect(sign.getDisplayText()).toBe(`FLOOR\n${label}`)
  }
}

function descend(player: TestLoopPlayer, session: GameSession): void {
  const src = session.loop.getFrames().forwardSource
  player.spawn(new Vector3(src.origin.x - 0.25, src.groundY, src.origin.z), 0)
  session.notifyExternalReposition()
  player.body.setFeetPosition(src.origin.x + 0.1, src.groundY, src.origin.z)
  const before = session.progression.getSnapshot().visitId
  session.update(1 / 30, player.body, 4.2, true)
  expect(session.progression.getSnapshot().visitId).toBe(before + 1)
}

describe('Floor signage and first repetition', () => {
  it('starts synchronized at Floor 8 with presentation text', () => {
    const { floor } = setup()
    expectAllSigns(floor, '8')
    floor.dispose()
  })

  it('updates all signs on logical floor changes and restores on restart', () => {
    const { floor, session } = setup()
    floor.setLogicalFloorLabel(7)
    expectAllSigns(floor, '7')
    floor.setLogicalFloorLabel(0)
    expectAllSigns(floor, '0')
    session.restart()
    expectAllSigns(floor, '8')
    floor.dispose()
  })

  it('updates all four signs even when an encounter is missed', () => {
    const { floor, session, player } = setup()
    for (const logicalFloor of [8, 7, 6, 5, 4, 3, 2, 1, 0]) {
      descend(player, session)
      expectAllSigns(floor, String(logicalFloor))
      expect(session.narrative.getHighestStage()).toBe(Math.max(1, logicalFloor))
    }
    expect(session.getUiState()).toBe('VICTORY')
    expectAllSigns(floor, '0')
    floor.dispose()
  })

  it('onboarding thoughts queue in intended order and do not repeat', () => {
    const shown: string[] = []
    const floor = buildUniversityFloor()
    const world = new CollisionWorld()
    registerUniversityFloorColliders(world, floor)
    const player = new TestLoopPlayer(world)
    const doors = floor.doors.map(
      (spec) =>
        new DoorController(spec.build, world, {
          access: spec.access,
          locked: spec.locked,
          openAngle: spec.openAngle,
        }),
    )
    const session = new GameSession(floor, world, player, doors, {
      show(text) {
        shown.push(text)
      },
      hide() {},
      setEnabled() {},
    })
    session.narrative.onPrologueStart()
    session.thoughts.update(0.016)
    expect(shown[0]).toMatch(/fell asleep/i)
    for (let i = 0; i < 40; i += 1) {
      session.thoughts.update(0.5)
    }
    session.narrative.onFirstLoop()
    const pending = session.thoughts.getPendingIds()
    expect(pending[0]).toBe('loop.first')
    expect(pending).toContain('loop.still_eight')
    expect(session.thoughts.tryTrigger('loop.first')).toBe(false)
    floor.dispose()
  })

  it('reacts to Still Working only on activation and clears monitors on descent', () => {
    const { session, player, floor } = setup()
    descend(player, session)
    expect(session.anomalies.getActiveId()).toBeNull()
    descend(player, session)
    expect(session.anomalies.getActiveId()).toBe('still_working')
    expect(session.thoughts.getPendingIds()).toEqual([])
    const opening = floor.corridor.openings.secondClassroomDoor
    player.body.setFeetPosition(opening.x, 0, opening.z - 0.8)
    session.notifyExternalReposition()
    for (let i = 0; i < 36; i++) session.update(1 / 60, player.body, 0, false)
    expect(countActiveStillWorkingScreens(session.anomalies.getContext())).toBeGreaterThan(0)
    expect(session.thoughts.getPendingIds()).toEqual(['still_working.who'])
    expect(session.progression.getSnapshot().floor).toBe(7)
    session.queueNormalNextAttempt()
    descend(player, session)
    expect(countActiveStillWorkingScreens(session.anomalies.getContext())).toBe(0)
    expect(session.encounters.getDebug().queued).toEqual([])
    expect(session.thoughts.getPendingIds()).not.toContain('still_working.who')
    floor.dispose()
  })

  it('DEV reposition does not advance and leaves signs unchanged', () => {
    const { floor, session, player, world } = setup()
    player.spawn(floor.spawnFeet.clone(), floor.spawnYawRadians)
    session.notifyExternalReposition()
    const before = session.progression.getSnapshot()
    player.spawn(
      floor.staircases.descent.corridorSafe.clone(),
      floor.staircases.descent.entranceYaw,
    )
    session.notifyExternalReposition()
    expect(session.progression.getSnapshot()).toEqual(before)
    expectAllSigns(floor, '8')
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  })
})

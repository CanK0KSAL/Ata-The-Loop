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
import { ANOMALY_CATALOGUE } from '../anomalies/anomalyCatalogue'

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

function placeAtForwardSource(player: TestLoopPlayer, session: GameSession): void {
  const src = session.loop.getFrames().forwardSource
  player.spawn(new Vector3(src.origin.x - 0.25, src.groundY, src.origin.z), 0)
  session.notifyExternalReposition()
}

function placeAtReturnSource(player: TestLoopPlayer, session: GameSession): void {
  const src = session.loop.getFrames().returnSource
  player.spawn(
    new Vector3(
      src.origin.x - src.forward.x * 0.25,
      src.groundY,
      src.origin.z - src.forward.z * 0.25,
    ),
    0,
  )
  session.notifyExternalReposition()
}

describe('Floor signage + onboarding clarity (1.8.1)', () => {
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

  it('prologue unscored transition keeps Floor 8 on signs', () => {
    const { floor, session, player } = setup()
    placeAtForwardSource(player, session)
    const event = session.loop.tryForwardTransition()
    expect(event).not.toBeNull()
    expect(session.progression.getSnapshot().floor).toBe(8)
    expect(session.progression.getSnapshot().lastResult).toBe('unscored')
    expectAllSigns(floor, '8')
    floor.dispose()
  })

  it('correct decision updates signs; incorrect restores 8; narrative persists', () => {
    const { floor, session, player } = setup()
    placeAtForwardSource(player, session)
    expect(session.loop.tryForwardTransition()).not.toBeNull() // onboarding
    session.overrideCurrentAnomaly(null)
    placeAtForwardSource(player, session)
    expect(session.loop.tryForwardTransition()).not.toBeNull() // correct → 7
    expect(session.progression.getSnapshot().floor).toBe(7)
    expectAllSigns(floor, '7')

    session.narrative.unlockStage(5)
    session.overrideCurrentAnomaly('time_is_wrong')
    placeAtForwardSource(player, session)
    expect(session.loop.tryForwardTransition()).not.toBeNull() // incorrect → 8
    expect(session.progression.getSnapshot().floor).toBe(8)
    expectAllSigns(floor, '8')
    expect(session.narrative.getHighestStage()).toBe(5)
    expect(session.atmosphere.getProfile()).not.toBeUndefined()
    floor.dispose()
  })

  it('Floor 0 completion updates signage', () => {
    const { floor, session, player } = setup()
    placeAtForwardSource(player, session)
    expect(session.loop.tryForwardTransition()).not.toBeNull()

    for (let i = 0; i < 8; i += 1) {
      session.overrideCurrentAnomaly(null)
      session.queueNormalNextAttempt()
      const entry = session.progression.getSnapshot().entrySide
      if (entry === 'A') {
        placeAtForwardSource(player, session)
        expect(session.loop.tryForwardTransition()).not.toBeNull()
      } else {
        placeAtReturnSource(player, session)
        expect(session.loop.tryReturnTransition()).not.toBeNull()
      }
      expect(session.progression.getSnapshot().lastResult).toBe('correct')
    }

    expect(session.progression.getSnapshot().floor).toBe(0)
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

  it('teaching anomaly is Still Working (empty classrooms activate)', () => {
    expect(ANOMALY_CATALOGUE.find((a) => a.difficulty === 'teaching')?.id).toBe(
      'still_working',
    )
    const { session } = setup()
    session.anomalies.beginAttempt()
    const teaching = session.anomalies.beginAttempt()
    expect(teaching.id).toBe('still_working')
    expect(teaching.teaching).toBe(true)
    session.narrative.onTeachingAnomaly()
    expect(session.thoughts.getPendingIds()).toContain('teach.anomaly')
  })

  it('DEV reposition does not score and leaves signs unchanged', () => {
    const { floor, session, player, world } = setup()
    player.spawn(floor.spawnFeet.clone(), floor.spawnYawRadians)
    session.notifyExternalReposition()
    const before = session.progression.getSnapshot()
    player.spawn(
      floor.staircases.descent.corridorSafe.clone(),
      floor.staircases.descent.entranceYaw,
    )
    session.notifyExternalReposition()
    expect(session.progression.getSnapshot().attemptId).toBe(before.attemptId)
    expect(session.progression.getSnapshot().correctCount).toBe(before.correctCount)
    expectAllSigns(floor, '8')
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  })
})

/**
 * Continuous gameplay integration (Phase 1.8).
 * After spawn, only intentional loop transitions may relocate the player.
 */
import { describe, expect, it, vi } from 'vitest'
import { Vector3 } from 'three'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { DoorController } from '../../world/interaction/DoorController'
import {
  stepLocomotion,
  type LocomotionSettings,
} from '../../physics/locomotionHarness'
import { createInvisibleBoxMesh } from '../../physics/CollisionWorld'
import { TestLoopPlayer } from '../loop/testLoopPlayer'
import { GameSession } from './GameSession'
import { BEHIND_YOU_ID, getBehindYouRuntime } from '../anomalies/behindYou'
import { ALL_OPEN_ID, getAllOpen } from '../anomalies/theyreAllOpen'

const LOCO: LocomotionSettings = {
  walkSpeed: 2.4,
  sprintSpeed: 4.2,
  acceleration: 14,
  deceleration: 22,
  gravity: 18,
}

function mockThoughts() {
  return {
    show() {},
    hide() {},
    setEnabled() {},
  }
}

function setupSession() {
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
  const classroomDoor = doors.find((d) => d.build.entityId === 'classroom.door.main')!
  const session = new GameSession(floor, world, player, doors, mockThoughts())
  void session.beginPlay()
  const counts = {
    colliders: world.getColliderIds().length,
    walkSurfaces: world.getWalkSurfaceIds().length,
    entities: floor.entities.size(),
  }
  return { floor, world, player, doors, classroomDoor, session, counts }
}

function walk(
  player: TestLoopPlayer,
  world: CollisionWorld,
  session: GameSession,
  target: Vector3,
  options: { routeName: string; maxSeconds?: number },
): { transitioned: boolean } {
  const dt = 1 / 60
  const maxFrames = Math.ceil((options.maxSeconds ?? 16) / dt)
  let transitioned = false
  const before = session.loop.getState().intentionalTransitionCount

  for (let i = 0; i < maxFrames; i += 1) {
    const feet = player.body.getFeetPosition()
    const dx = target.x - feet.x
    const dz = target.z - feet.z
    const horiz = Math.hypot(dx, dz)
    const vert = Math.abs(target.y - feet.y)
    if (horiz <= 0.25 && vert <= 0.22) {
      return { transitioned }
    }
    stepLocomotion(player.body, world, player.velocity, dx, dz, LOCO.walkSpeed, dt, LOCO)
    session.update(dt, player.body, LOCO.walkSpeed, false)
    if (session.loop.getState().intentionalTransitionCount > before) {
      transitioned = true
      return { transitioned }
    }
  }
  const feet = player.body.getFeetPosition()
  throw new Error(
    `[${options.routeName}] not reached target=(${target.x.toFixed(2)},${target.y.toFixed(2)},${target.z.toFixed(2)}) ` +
      `actual=(${feet.x.toFixed(2)},${feet.y.toFixed(2)},${feet.z.toFixed(2)}) ` +
      `recoveries=${world.getRecoveryCount()} floor=${session.progression.getSnapshot().floor}`,
  )
}

function approachForwardPast(session: GameSession): Vector3 {
  const frames = session.loop.getFrames()
  return new Vector3(
    frames.forwardSource.origin.x + 0.55,
    frames.forwardSource.groundY,
    frames.forwardSource.origin.z,
  )
}

function approachForward(session: GameSession): Vector3 {
  const frames = session.loop.getFrames()
  return new Vector3(
    frames.forwardSource.origin.x - 0.4,
    frames.forwardSource.groundY,
    frames.forwardSource.origin.z,
  )
}

function approachReturnPast(session: GameSession): Vector3 {
  const frames = session.loop.getFrames()
  return new Vector3(
    frames.returnSource.origin.x + frames.returnSource.forward.x * 0.55,
    frames.returnSource.groundY,
    frames.returnSource.origin.z + frames.returnSource.forward.z * 0.55,
  )
}

function corridorExitA(floor: ReturnType<typeof buildUniversityFloor>): Vector3 {
  return new Vector3(
    floor.staircases.arrival.corridorSafe.x + 1.2,
    0,
    floor.staircases.arrival.corridorSafe.z,
  )
}

function prologueToFirstLoop(
  floor: ReturnType<typeof buildUniversityFloor>,
  world: CollisionWorld,
  player: TestLoopPlayer,
  classroomDoor: DoorController,
  session: GameSession,
): void {
  player.spawn(floor.spawnFeet.clone(), floor.spawnYawRadians)
  session.notifyExternalReposition()
  classroomDoor.open(true)
  const descent = floor.staircases.descent
  for (const wp of [
    ...floor.routeSamples.toCorridor.slice(1),
    descent.corridorSafe.clone(),
    descent.farSafe.clone(),
    approachForward(session),
  ]) {
    walk(player, world, session, wp, { routeName: 'prologue', maxSeconds: 22 })
  }
  expect(
    walk(player, world, session, approachForwardPast(session), {
      routeName: 'prologue-cross',
      maxSeconds: 10,
    }).transitioned,
  ).toBe(true)
}

describe('GameplayIntegration Phase 1.8', () => {
  it("scores consecutive They're All Open returns through A and B and restores on restart", () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    walk(player, world, session, corridorExitA(floor), { routeName: 'archive exit A' })
    expect(session.overrideCurrentAnomaly(ALL_OPEN_ID).present).toBe(true)
    const first = getAllOpen(floor)!
    expect(first.entry).toBe('A')
    const baseline = first.leaves.map((leaf) => leaf.saved)
    const colliders = world.getColliderIds().length

    session.queueAnomalyNextAttempt(ALL_OPEN_ID)
    expect(walk(player, world, session, approachReturnPast(session), {
      routeName: 'archive return A',
    }).transitioned).toBe(true)
    expect(session.progression.getSnapshot()).toMatchObject({
      entrySide: 'B', lastDecision: 'RETURN', lastResult: 'correct',
      anomalyId: ALL_OPEN_ID, correctCount: 1, floor: 7,
    })
    const second = getAllOpen(floor)!
    expect(second).not.toBe(first)
    expect(second.entry).toBe('B')
    expect(second.leaves.map((leaf) => leaf.saved)).toEqual(baseline)
    expect(second.leaves.every((leaf) => leaf.door.isOpen())).toBe(true)

    const descent = floor.staircases.descent
    walk(player, world, session, descent.corridorSafe.clone(), { routeName: 'archive exit B' })
    session.queueAnomalyNextAttempt(ALL_OPEN_ID)
    walk(player, world, session, descent.farSafe.clone(), { routeName: 'archive enter B' })
    walk(player, world, session, approachForward(session), { routeName: 'archive approach B' })
    expect(walk(player, world, session, approachForwardPast(session), {
      routeName: 'archive return B',
    }).transitioned).toBe(true)
    expect(session.progression.getSnapshot()).toMatchObject({
      entrySide: 'A', lastDecision: 'RETURN', lastResult: 'correct',
      anomalyId: ALL_OPEN_ID, correctCount: 2, floor: 6,
    })
    const third = getAllOpen(floor)!
    expect(third).not.toBe(second)
    expect(third.entry).toBe('A')
    expect(third.leaves.every((leaf) => leaf.door.isOpen())).toBe(true)
    expect(world.getColliderIds()).toHaveLength(colliders)
    session.restart()
    expect(getAllOpen(floor)).toBeUndefined()
    expect(third.leaves.map((leaf) => leaf.door.snapshot())).toEqual(baseline)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  }, 60_000)

  it('selects the initial Behind You fixture from the new stair on consecutive returns', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    walk(player, world, session, corridorExitA(floor), { routeName: 'exit A' })
    session.overrideCurrentAnomaly(BEHIND_YOU_ID)
    session.queueAnomalyNextAttempt(BEHIND_YOU_ID)
    expect(walk(player, world, session, approachReturnPast(session), {
      routeName: 'return through A',
    }).transitioned).toBe(true)
    expect(session.progression.getSnapshot()).toMatchObject({
      entrySide: 'B', lastDecision: 'RETURN', lastResult: 'correct', floor: 7,
    })
    expect(getBehindYouRuntime(floor)!.initialEvidenceIds).toEqual(['corridor.light.04'])

    const descent = floor.staircases.descent
    walk(player, world, session, descent.corridorSafe.clone(), { routeName: 'exit B' })
    session.queueAnomalyNextAttempt(BEHIND_YOU_ID)
    walk(player, world, session, descent.farSafe.clone(), { routeName: 'enter B' })
    walk(player, world, session, approachForward(session), { routeName: 'approach B' })
    expect(walk(player, world, session, approachForwardPast(session), {
      routeName: 'return through B',
    }).transitioned).toBe(true)
    expect(session.progression.getSnapshot()).toMatchObject({
      entrySide: 'A', lastDecision: 'RETURN', lastResult: 'correct', floor: 6,
    })
    expect(getBehindYouRuntime(floor)!.initialEvidenceIds).toEqual(['corridor.light.05'])
    session.overrideCurrentAnomaly(null)
    expect(floor.lights.getFixtureOverrideCount()).toBe(0)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  }, 60_000)

  it('A: prologue + onboarding keeps floor 8', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    const recoveries0 = world.getRecoveryCount()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    expect(session.progression.getSnapshot().floor).toBe(8)
    expect(session.progression.getSnapshot().onboardingComplete).toBe(true)
    expect(session.progression.getSnapshot().lastResult).toBe('unscored')
    expect(world.getRecoveryCount() - recoveries0).toBe(0)
    walk(player, world, session, corridorExitA(floor), { routeName: 'A-exit' })
    floor.dispose()
  }, 60_000)

  it('B: normal correct forward decrements floor', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    walk(player, world, session, corridorExitA(floor), { routeName: 'B-exit' })
    session.overrideCurrentAnomaly(null)

    const descent = floor.staircases.descent
    walk(player, world, session, descent.corridorSafe.clone(), {
      routeName: 'B-enter',
      maxSeconds: 28,
    })
    walk(player, world, session, descent.farSafe.clone(), {
      routeName: 'B-far',
      maxSeconds: 20,
    })
    walk(player, world, session, approachForward(session), { routeName: 'B-ap' })
    expect(
      walk(player, world, session, approachForwardPast(session), {
        routeName: 'B-cross',
      }).transitioned,
    ).toBe(true)
    expect(session.progression.getSnapshot().floor).toBe(7)
    expect(session.progression.getSnapshot().lastResult).toBe('correct')
    expect(session.progression.getSnapshot().correctCount).toBe(1)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  }, 90_000)

  it('C: anomaly correct return decrements floor', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    walk(player, world, session, corridorExitA(floor), { routeName: 'C-exit' })
    session.overrideCurrentAnomaly('time_is_wrong')

    // Entered from A → RETURN is A_TO_B (return transition)
    expect(
      walk(player, world, session, approachReturnPast(session), {
        routeName: 'C-return',
        maxSeconds: 14,
      }).transitioned,
    ).toBe(true)
    expect(session.progression.getSnapshot().lastDecision).toBe('RETURN')
    expect(session.progression.getSnapshot().lastResult).toBe('correct')
    expect(session.progression.getSnapshot().floor).toBe(7)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  }, 90_000)

  it('D: incorrect forward on anomaly resets to 8, keeps narrative', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    walk(player, world, session, corridorExitA(floor), { routeName: 'D-exit' })
    session.narrative.unlockStage(5)
    expect(session.narrative.getHighestStage()).toBe(5)
    session.overrideCurrentAnomaly('impossible_change')

    const descent = floor.staircases.descent
    walk(player, world, session, descent.corridorSafe.clone(), {
      routeName: 'D-enter',
      maxSeconds: 28,
    })
    walk(player, world, session, descent.farSafe.clone(), { routeName: 'D-far' })
    walk(player, world, session, approachForward(session), { routeName: 'D-ap' })
    expect(
      walk(player, world, session, approachForwardPast(session), {
        routeName: 'D-cross',
      }).transitioned,
    ).toBe(true)
    expect(session.progression.getSnapshot().floor).toBe(8)
    expect(session.progression.getSnapshot().lastResult).toBe('incorrect')
    expect(session.narrative.getHighestStage()).toBe(5)
    floor.dispose()
  }, 90_000)

  it('E: incorrect return on normal resets to 8', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    walk(player, world, session, corridorExitA(floor), { routeName: 'E-exit' })
    session.overrideCurrentAnomaly(null)

    expect(
      walk(player, world, session, approachReturnPast(session), {
        routeName: 'E-return',
        maxSeconds: 14,
      }).transitioned,
    ).toBe(true)
    expect(session.progression.getSnapshot().floor).toBe(8)
    expect(session.progression.getSnapshot().lastResult).toBe('incorrect')
    floor.dispose()
  }, 90_000)

  it('G: full victory — eight correct scored decisions to Floor 0', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    session.setSeed(7)
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    walk(player, world, session, corridorExitA(floor), { routeName: 'G-exit0' })

    const decisions: string[] = []
    for (let i = 0; i < 8; i += 1) {
      session.overrideCurrentAnomaly(null)
      session.queueNormalNextAttempt()

      const entry = session.progression.getSnapshot().entrySide
      if (entry === 'A') {
        const descent = floor.staircases.descent
        walk(player, world, session, descent.corridorSafe.clone(), {
          routeName: `G-${i}-enter`,
          maxSeconds: 28,
        })
        walk(player, world, session, descent.farSafe.clone(), {
          routeName: `G-${i}-far`,
          maxSeconds: 20,
        })
        walk(player, world, session, approachForward(session), {
          routeName: `G-${i}-ap`,
        })
        expect(
          walk(player, world, session, approachForwardPast(session), {
            routeName: `G-${i}-cross`,
          }).transitioned,
        ).toBe(true)
        decisions.push('FORWARD@A')
        if (session.getUiState() !== 'VICTORY') {
          walk(player, world, session, corridorExitA(floor), {
            routeName: `G-${i}-out`,
          })
        }
      } else {
        expect(
          walk(player, world, session, approachReturnPast(session), {
            routeName: `G-${i}-fwd-from-B`,
            maxSeconds: 14,
          }).transitioned,
        ).toBe(true)
        decisions.push('FORWARD@B')
        if (session.getUiState() !== 'VICTORY') {
          walk(player, world, session, floor.staircases.descent.corridorSafe.clone(), {
            routeName: `G-${i}-reorient`,
            maxSeconds: 20,
          })
        }
      }
      expect(session.progression.getSnapshot().lastResult).toBe('correct')
    }

    expect(session.progression.getSnapshot().floor).toBe(0)
    expect(session.getUiState()).toBe('VICTORY')
    expect(world.getRecoveryCount()).toBe(0)
    expect(decisions.length).toBe(8)
    floor.dispose()
  }, 180_000)

  it('H: restart restores systems including pristine decay', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    session.narrative.unlockStage(4)
    session.applyEnvironmentalBaseline({ logicalFloor: 4 })
    expect(session.atmosphere.getPeakDecay()).toBeGreaterThan(0)
    session.overrideCurrentAnomaly('time_is_wrong')
    expect(session.getDevInspectionSnapshot().anomalyId).toBe('time_is_wrong')
    session.restart()
    player.spawn(floor.spawnFeet.clone(), floor.spawnYawRadians)
    session.notifyExternalReposition()
    expect(session.progression.getSnapshot().floor).toBe(8)
    expect(session.progression.getSnapshot().onboardingComplete).toBe(false)
    expect(session.narrative.getHighestStage()).toBe(8)
    expect(session.atmosphere.getProfile()).toBe('PRISTINE')
    expect(session.atmosphere.getPeakDecay()).toBe(0)
    expect(floor.materials.getVariant()).toBe('PRISTINE')
    expect(floor.materials.getDecay()).toBeCloseTo(0, 5)
    expect(session.anomalies.getActiveId()).toBeNull()
    const insp = session.getDevInspectionSnapshot()
    expect(insp.anomalyPresent).toBe(false)
    expect(insp.prologueHint).toMatch(/PROLOGUE/i)
    expect(insp.correctRoute).toBeNull()
    expect(insp.environmentPreviewActive).toBe(false)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  }, 60_000)

  it('H0: DEV inspection tracks attempt anomaly and entry-relative answer', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    const before = session.getDevInspectionSnapshot()
    expect(before.prologueHint).toMatch(/PROLOGUE/i)
    expect(before.correctRoute).toBeNull()

    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    const after = session.getDevInspectionSnapshot()
    expect(after.prologueHint).toBeNull()
    expect(after.entrySide).toBe('A')
    expect(after.attemptId).toBeGreaterThan(0)
    expect(after.correctRoute?.summary).toMatch(/FORWARD — STAIRWELL B|RETURN — STAIRWELL A/)

    session.overrideCurrentAnomaly('time_is_wrong')
    const anomalous = session.getDevInspectionSnapshot()
    expect(anomalous.anomalyPresent).toBe(true)
    expect(anomalous.anomalyId).toBe('time_is_wrong')
    expect(anomalous.anomalyClue).toMatch(/03:17/)
    expect(anomalous.correctRoute?.summary).toBe('RETURN — STAIRWELL A')

    session.overrideCurrentAnomaly(null)
    const normal = session.getDevInspectionSnapshot()
    expect(normal.anomalyPresent).toBe(false)
    expect(normal.correctRoute?.summary).toBe('FORWARD — STAIRWELL B')
    expect(session.progression.getSnapshot().floor).toBe(8)
    expect(session.progression.getSnapshot().correctCount).toBe(0)

    session.atmosphere.previewFloor(1)
    expect(session.getDevInspectionSnapshot().environmentPreviewActive).toBe(true)
    session.atmosphere.restoreProduction()
    expect(session.getDevInspectionSnapshot().environmentPreviewActive).toBe(false)
    void world
    void classroomDoor
    floor.dispose()
  }, 60_000)

  it('H2: incorrect decision keeps persistent decay and narrative', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    expect(floor.materials.getVariant()).toBe('PRISTINE')
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    session.narrative.unlockStage(3)
    session.applyEnvironmentalBaseline({ logicalFloor: 3 })
    const peak = session.atmosphere.getPeakDecay()
    expect(peak).toBeGreaterThan(0.5)
    expect(session.narrative.getHighestStage()).toBe(3)

    // Simulate wrong-route floor reset while narrative stage stays advanced.
    session.applyEnvironmentalBaseline({ logicalFloor: 8 })
    expect(session.narrative.getHighestStage()).toBe(3)
    expect(session.atmosphere.getPeakDecay()).toBeCloseTo(peak, 5)
    expect(floor.materials.getDecay()).toBeCloseTo(peak, 5)
    expect(floor.materials.getVariant()).not.toBe('PRISTINE')
    void world
    void classroomDoor
    floor.dispose()
  }, 60_000)

  it('H3: anomaly restore preserves advanced environmental decay', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    session.narrative.unlockStage(2)
    session.applyEnvironmentalBaseline({ logicalFloor: 2 })
    const peak = session.atmosphere.getPeakDecay()
    const variant = floor.materials.getVariant()
    session.overrideCurrentAnomaly('time_is_wrong')
    expect(session.anomalies.getActiveId()).toBe('time_is_wrong')
    session.overrideCurrentAnomaly(null)
    expect(session.anomalies.getActiveId()).toBeNull()
    expect(session.atmosphere.getPeakDecay()).toBeCloseTo(peak, 5)
    expect(floor.materials.getVariant()).toBe(variant)
    expect(floor.materials.getDecay()).toBeCloseTo(peak, 5)
    void world
    void classroomDoor
    floor.dispose()
  }, 60_000)

  it('H4: progressive floors change material decay presentation', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    const samples: number[] = []
    for (const stage of [8, 6, 4, 2, 1] as const) {
      session.narrative.unlockStage(stage)
      session.applyEnvironmentalBaseline({ logicalFloor: stage })
      samples.push(floor.materials.getDecay())
    }
    for (let i = 1; i < samples.length; i += 1) {
      expect(samples[i]!).toBeGreaterThan(samples[i - 1]!)
    }
    expect(samples[0]).toBeCloseTo(0, 5)
    expect(samples[samples.length - 1]).toBeCloseTo(1, 5)
    void world
    void player
    void classroomDoor
    floor.dispose()
  }, 60_000)

  it('I: unsafe destination rejects without scoring', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    const floorBefore = session.progression.getSnapshot().floor
    const attemptBefore = session.progression.getSnapshot().attemptId
    const correctBefore = session.progression.getSnapshot().correctCount

    const dest = session.loop.getFrames().forwardDestination
    const blocker = createInvisibleBoxMesh(
      2.2,
      2.4,
      2.2,
      dest.origin.x,
      dest.groundY + 1.2,
      dest.origin.z,
    )
    world.registerCollider(blocker, 'test.block.dest')
    world.rebuild()

    const rejected = session.loop.tryForwardTransition()
    expect(rejected).toBeNull()
    expect(session.progression.getSnapshot().floor).toBe(floorBefore)
    expect(session.progression.getSnapshot().attemptId).toBe(attemptBefore)
    expect(session.progression.getSnapshot().correctCount).toBe(correctBefore)
    expect(['destination-unsafe', 'destination-no-support']).toContain(
      session.loop.getState().lastRejectedReason,
    )
    expect(world.getRecoveryCount()).toBe(0)

    world.removeCollider('test.block.dest')
    void player
    void classroomDoor
    floor.dispose()
  }, 60_000)

  it('resource stability after mixed attempts', () => {
    const { floor, world, player, classroomDoor, session, counts } = setupSession()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    walk(player, world, session, corridorExitA(floor), { routeName: 'R-exit' })

    for (let i = 0; i < 3; i += 1) {
      session.overrideCurrentAnomaly(null)
      session.queueNormalNextAttempt()
      const descent = floor.staircases.descent
      walk(player, world, session, descent.corridorSafe.clone(), {
        routeName: `R-${i}`,
        maxSeconds: 28,
      })
      walk(player, world, session, descent.farSafe.clone(), { routeName: `R-${i}f` })
      walk(player, world, session, approachForward(session), { routeName: `R-${i}a` })
      walk(player, world, session, approachForwardPast(session), {
        routeName: `R-${i}c`,
      })
      walk(player, world, session, corridorExitA(floor), { routeName: `R-${i}o` })
    }

    expect(world.getColliderIds().length).toBe(counts.colliders)
    expect(world.getWalkSurfaceIds().length).toBe(counts.walkSurfaces)
    expect(floor.entities.size()).toBe(counts.entities)
    floor.dispose()
  }, 120_000)
})

// Exercise the production detectors and session order, including audio sampling on the
// crossing frame. Only the approach is shortened here. The route tests above walk it.
function prepareCrossing({ player, session, world }: ReturnType<typeof setupSession>, from: 'A' | 'B') {
  const frames = session.loop.getFrames()
  const src = from === 'B' ? frames.forwardSource : frames.returnSource
  const { x, z } = src.forward
  const dt = 1 / 60
  const speed = LOCO.walkSpeed
  player.spawn(new Vector3(src.origin.x - x * 0.06, src.groundY, src.origin.z - z * 0.06))
  player.velocity.set(x * speed, 0, z * speed)
  session.notifyExternalReposition()
  const before = session.loop.getState().intentionalTransitionCount
  const step = () => {
    stepLocomotion(player.body, world, player.velocity, x, z, speed, dt, LOCO)
    session.update(dt, player.body, speed, false)
  }
  step()
  expect(session.loop.getState().intentionalTransitionCount).toBe(before)
  return () => {
    step()
    expect(session.loop.getState().intentionalTransitionCount).toBe(before + 1)
  }
}

function reliabilitySession() {
  const setup = setupSession()
  const { player, session, doors, floor } = setup
  const second = doors.find((d) => d.build.entityId === 'classroom.second.door.main')!
  const fire = doors.find((d) => d.build.entityId === 'staircase.arrival.firedoor')!
  const archives = doors.filter((d) => d.build.entityId.startsWith('room.locked.'))
  const play = vi.spyOn(session.audio, 'play')
  const tick = (dt = 1 / 60) => session.update(dt, player.body, 0, false)
  const cross = (from: 'A' | 'B') => prepareCrossing(setup, from)()
  const expectBaseline = () => {
    expect(archives).toHaveLength(3)
    for (const door of [setup.classroomDoor, second, ...archives]) {
      const locked = archives.includes(door)
      expect(door.snapshot()).toMatchObject({
        angle: 0, target: 0, state: 'closed', locked, access: locked ? 'locked' : 'interactive',
      })
      expect(door.isDirected() || door.hasPendingRestore()).toBe(false)
      expect(door.build.hinge.rotation.y).toBe(0)
      expect(setup.world.getColliderObject(door.colliderId)).toBe(door.build.doorCollider)
    }
  }
  player.spawn(floor.spawnFeet)
  session.notifyExternalReposition()
  return { ...setup, second, fire, archives, play, tick, cross, expectBaseline }
}

describe('Observation integrity and session reliability', () => {
  it('normalizes manual changes before snapshots and preserves access, signs, narrative and decay', () => {
    const { floor, session, second, fire, archives, tick, play, cross, expectBaseline } = reliabilitySession()
    const body = session.anomalies.getContext().player
    expect(second.toggle(body)).toBe(true)
    tick(1)
    tick(1)
    expect(second.isOpen()).toBe(true)
    archives[0].unlock()
    archives[0].setAccessMode('interactive')
    archives[0].open(true)
    play.mockClear()
    cross('B')
    expectBaseline()
    expect(fire.snapshot()).toMatchObject({ state: 'open', access: 'interactive', locked: false })
    expect(session.progression.getSnapshot()).toMatchObject({ floor: 8, anomalyPresent: false })
    expect(second.toggle(body)).toBe(true)
    tick(1)
    session.queueAnomalyNextAttempt(ALL_OPEN_ID)
    play.mockClear()
    cross('B')
    expect(getAllOpen(floor)!.leaves.every((l) => l.saved.state === 'closed')).toBe(true)
    session.queueNormalNextAttempt()
    cross('A')
    expectBaseline()
    expect(play).not.toHaveBeenCalled()
    expect(session.narrative.getHighestStage()).toBe(6)
    expect(floor.materials.getDecay()).toBeCloseTo(0.25)
    expect(floor.propApis.floorSigns.every((s) => s.getFloorLabel() === '6')).toBe(true)
    expect(session.progression.getSnapshot()).toMatchObject({ entrySide: 'B', anomalyId: null })
    expect(fire.isOpen()).toBe(true)
    floor.dispose()
  })

  it('restores both manual classroom doors on restart and keeps preferences', () => {
    const { floor, classroomDoor, player, second, fire, session, tick, play, expectBaseline, cross } = reliabilitySession()
    cross('B')
    session.audio.setMaster(0.27)
    session.thoughts.setEnabled(false)
    for (const door of [classroomDoor, second]) expect(door.toggle(player.body)).toBe(true)
    tick(1)
    expect(classroomDoor.isOpen() && second.isOpen()).toBe(true)
    play.mockClear()
    session.restart()
    tick()
    expectBaseline()
    expect(fire.snapshot()).toMatchObject({ state: 'closed', access: 'locked', locked: true })
    expect(session.loop.getDebugSnapshot().returnEnabled).toBe(false)
    expect(player.body.getFeetPosition().distanceTo(floor.spawnFeet)).toBeLessThan(0.01)
    expect(session.progression.getSnapshot()).toMatchObject({ floor: 8, attemptId: 0, entrySide: null })
    expect(session.audio.getDebug().master).toBe(0.27)
    expect(session.thoughts.getDeliveredIds()).toEqual([])
    expect(play).not.toHaveBeenCalled()
    floor.dispose()
  })

  it.each(['A', 'B'] as const)('does not count the relocation from stair %s as travelled distance', (from) => {
    const setup = reliabilitySession()
    const { player, session, cross, play, floor } = setup
    if (from === 'A') cross('B')
    session.queueNormalNextAttempt()
    const finish = prepareCrossing(setup, from)
    play.mockClear()
    finish()
    expect(play).not.toHaveBeenCalled()
    expect(player.velocity.length()).toBeGreaterThan(2)
    expect(player.body.grounded).toBe(true)
    const feet = player.body.getFeetPosition().clone()
    // First genuine post-arrival movement counts immediately, even in a long frame.
    player.body.setFeetPosition(feet.x + 0.86, feet.y, feet.z)
    session.update(0.36, player.body, LOCO.walkSpeed, false)
    expect(play).toHaveBeenCalledExactlyOnceWith('footstep.concrete', 'SFX')
    floor.dispose()
  })

  it('rebases external moves, recovery and restart without muting subsequent travel', () => {
    const { floor, world, session, player, play } = reliabilitySession()
    const sample = () => session.update(1 / 60, player.body, 2.4, false)
    sample()
    player.body.setFeetPositionFromVector(floor.staircases.descent.corridorSafe)
    session.notifyExternalReposition()
    sample()
    world.teleportPlayer(player.body, floor.staircases.arrival.corridorSafe)
    sample()
    player.body.setFeetPosition(-14, floor.worldMinY - 2, 0)
    world.movePlayer(player.body, player.velocity, 1 / 60)
    expect(world.getRecoveryCount()).toBe(1)
    sample()
    session.restart()
    sample()
    expect(play).not.toHaveBeenCalled()
    expect(session.loop.getState().intentionalTransitionCount).toBe(0)
    floor.dispose()
  })

  it('freezes manual motion, timers and pending cleanup until resume', () => {
    const { floor, player, second, classroomDoor, session, tick, play } = reliabilitySession()
    const callback = vi.fn()
    session.encounters.schedule('timeout', 0.5, callback)
    classroomDoor.toggle(player.body)
    tick(0.1)
    const saved = classroomDoor.snapshot()
    second.open(true)
    player.body.setFeetPositionFromVector(second.build.group.getWorldPosition(new Vector3()))
    second.restoreDefaultState(player.body)
    player.body.setFeetPositionFromVector(floor.spawnFeet)
    play.mockClear()
    session.pause()
    tick(20)
    expect(classroomDoor.snapshot()).toEqual(saved)
    expect(second.hasPendingRestore()).toBe(true)
    session.resume()
    tick()
    expect(classroomDoor.getState()).toBe('opening')
    expect(Math.abs(classroomDoor.getAngle() - saved.angle)).toBeCloseTo(2.6 / 60)
    expect(second.isClosed()).toBe(true)
    expect(callback).not.toHaveBeenCalled()
    tick(0.5)
    expect(callback).toHaveBeenCalledTimes(1)
    expect(play).not.toHaveBeenCalled()
    floor.dispose()
  })

  it('pauses mid-directed swing and clears the running encounter on restart', () => {
    const { floor, session, player, tick, cross, expectBaseline, play } = reliabilitySession()
    cross('B')
    const z = floor.entities.require('corridor.light.02').position.z
    player.body.setFeetPosition(-12, 0, z)
    session.notifyExternalReposition()
    session.overrideCurrentAnomaly(ALL_OPEN_ID)
    const run = getAllOpen(floor)!
    for (let i = 1; i < 250 && !run.first.door.isAnimating(); i++) {
      player.body.setFeetPosition(-12 + i * 0.06, 0, z)
      tick()
    }
    const door = run.first.door
    expect(door.isAnimating()).toBe(true)
    const before = door.snapshot()
    session.pause()
    tick(20)
    expect(door.snapshot()).toEqual(before)
    session.resume()
    tick()
    expect(door.getAngle()).not.toBe(before.angle)
    expect(door.isAnimating()).toBe(true)
    session.restart()
    expectBaseline()
    expect(getAllOpen(floor)).toBeUndefined()
    expect(session.encounters.getDebug()).toMatchObject({ attemptId: 0, queued: [], fired: [] })
    expect(session.anomalies.getActiveId()).toBeNull()
    expect(floor.materials.getDecay()).toBe(0)
    expect(play).not.toHaveBeenCalled()
    floor.dispose()
  })

  it('clears live evidence and stops simulation on the victory frame itself', () => {
    const setup = reliabilitySession()
    const { floor, session, second, cross, play, tick, expectBaseline } = setup
    for (let i = 0; i < 7; i++) {
      session.queueNormalNextAttempt()
      cross('B')
    }
    session.queueAnomalyNextAttempt(ALL_OPEN_ID)
    cross('B')
    expect(session.progression.getSnapshot()).toMatchObject({ floor: 1, anomalyId: ALL_OPEN_ID })
    session.narrative.onTeachingAnomaly()
    expect(session.thoughts.getPendingIds()).toContain('teach.anomaly')
    const finish = prepareCrossing(setup, 'A')
    const updateDoor = vi.spyOn(second, 'update')
    const encounters = vi.spyOn(session.encounters, 'update')
    play.mockClear()
    finish()
    tick(10)
    session.resume()
    expect(session.getUiState()).toBe('VICTORY')
    expect(session.progression.getSnapshot()).toMatchObject({
      floor: 0, phase: 'VICTORY', anomalyPresent: false, anomalyId: null,
      lastDecision: 'RETURN', lastResult: 'correct', correctCount: 8,
    })
    expect(session.getDevInspectionSnapshot().anomalyPresent).toBe(false)
    expect(session.thoughts.getPendingIds()).toEqual(['final.heard_you'])
    expect(session.anomalies.getActiveId()).toBeNull()
    expect(session.overrideCurrentAnomaly(ALL_OPEN_ID).present).toBe(false)
    expect(getAllOpen(floor)).toBeUndefined()
    expect(session.encounters.getDebug().queued).toEqual([])
    expect(updateDoor).not.toHaveBeenCalled()
    expect(encounters).not.toHaveBeenCalled()
    expect(play).not.toHaveBeenCalled()
    expectBaseline()
    floor.dispose()
  })

  it.each([ALL_OPEN_ID, 'still_working', 'the_audience', 'you_heard_it',
    'the_missing_room', 'the_uninvited', 'closing_door'])(
    'defers %s cleanup in the doorway and rejects unsafe replacement snapshots', (id) => {
      const { world, floor, session, second, player, tick, play } = reliabilitySession()
      const saved = second.snapshot()
      const threshold = second.build.group.getWorldPosition(new Vector3())
      expect(session.overrideCurrentAnomaly(id, { target: 'classroom.second' }).present).toBe(true)
      player.body.setFeetPositionFromVector(threshold)
      const open = second.getAngle()
      expect(open).not.toBe(0)
      session.overrideCurrentAnomaly(null)
      tick()
      expect(second.hasPendingRestore()).toBe(true)
      expect(second.isDirected()).toBe(false)
      expect(second.getAngle()).toBe(open)
      expect(second.build.hinge.rotation.y).toBe(open)
      expect(world.isPositionSafe(player.body, threshold)).toBe(true)
      expect(session.overrideCurrentAnomaly('still_working').present).toBe(false)
      expect(session.overrideCurrentAnomaly(ALL_OPEN_ID).present).toBe(false)
      expect(player.body.getFeetPosition()).toEqual(threshold)
      player.body.setFeetPositionFromVector(floor.spawnFeet)
      tick()
      expect(second.snapshot()).toEqual(saved)
      expect(second.hasPendingRestore()).toBe(false)
      expect(world.isPositionSafe(player.body, threshold)).toBe(false)
      expect(play).not.toHaveBeenCalled()
      expect(session.overrideCurrentAnomaly(ALL_OPEN_ID).present).toBe(true)
      tick()
      expect(second.isDirected() && second.isOpen()).toBe(true)
      session.overrideCurrentAnomaly(null)
      expect(second.snapshot()).toEqual(saved)
      floor.dispose()
    })

  it('protects the full arc and cancels an older deferred target on takeover', () => {
    const { floor, session, player, classroomDoor: door, tick, play } = reliabilitySession()
    const hinge = door.build.hinge.getWorldPosition(new Vector3())
    door.open(true)
    player.body.setFeetPosition(hinge.x + 0.62, 0, hinge.z + 0.62)
    door.restoreDefaultState(player.body)
    expect(door.hasPendingRestore()).toBe(true)
    expect(door.getAngle()).toBe(door.getOpenAngle())
    player.body.setFeetPositionFromVector(floor.spawnFeet)
    door.directPose(-0.88)
    tick()
    expect(door.hasPendingRestore()).toBe(false)
    expect(door.getAngle()).toBe(-0.88)
    door.restoreDefaultState(player.body)
    tick()
    expect(door.isClosed()).toBe(true)
    expect(play).not.toHaveBeenCalled()
    session.dispose()
    floor.dispose()
  })

  it('keeps a cupboard exit clear, then restores locks once or clears pending work on restart', () => {
    const { floor, session, archives, player, tick, expectBaseline } = reliabilitySession()
    const door = archives[0]
    const face = door.build.group.getWorldPosition(new Vector3())
    for (const restart of [false, true]) {
      expect(session.overrideCurrentAnomaly(ALL_OPEN_ID).present).toBe(true)
      player.body.setFeetPosition(face.x, 0, face.z - 0.12)
      session.overrideCurrentAnomaly(null)
      tick()
      expect(door.hasPendingRestore()).toBe(true)
      expect(door.isLocked()).toBe(true)
      expect(door.isOpen()).toBe(true)
      if (restart) session.restart()
      else player.body.setFeetPositionFromVector(floor.spawnFeet)
      const restore = vi.spyOn(door, 'restoreSnapshot')
      tick()
      tick()
      expect(restore).toHaveBeenCalledTimes(restart ? 0 : 1)
      restore.mockRestore()
      expectBaseline()
    }
    floor.dispose()
  })

  it('keeps resources and door ownership stable across repeated mixed attempts', () => {
    const { floor, session, world, counts, expectBaseline, cross } = reliabilitySession()
    for (let i = 0; i < 4; i++) {
      for (const id of [BEHIND_YOU_ID, ALL_OPEN_ID, null]) {
        if (id) session.queueAnomalyNextAttempt(id)
        else session.queueNormalNextAttempt()
        cross('B')
        expect(session.anomalies.getActiveId()).toBe(id)
        expect(world.getColliderIds()).toHaveLength(counts.colliders)
        expect(floor.entities.size()).toBe(counts.entities)
      }
      expectBaseline()
      expect(floor.lights.getFixtureOverrideCount()).toBe(0)
      expect(getAllOpen(floor)).toBeUndefined()
      expect(getBehindYouRuntime(floor)).toBeNull()
    }
    floor.dispose()
  })
})

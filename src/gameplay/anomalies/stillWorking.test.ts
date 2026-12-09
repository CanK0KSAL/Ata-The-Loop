import { describe, expect, it } from 'vitest'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { DoorController } from '../../world/interaction/DoorController'
import { PlayerCollider } from '../../physics/PlayerCollider'
import { AnomalyDirector } from './AnomalyDirector'
import { ANOMALY_CATALOGUE } from './anomalyCatalogue'
import { EncounterDirector } from '../encounters/EncounterDirector'
import { evaluateDecision } from '../progression/RouteDecision'
import { THE_AUDIENCE_CHAIR_IDS, THE_AUDIENCE_ID } from './theAudience'
import {
  applyStillWorking,
  canApplyStillWorking,
  countActiveStillWorkingScreens,
  countActiveStillWorkingScreensInRoom,
  evaluateStillWorkingApproach,
  forceActivateStillWorkingRoom,
  getStillWorkingDiagnostics,
  getStillWorkingState,
  isStillWorkingEligible,
  peekStillWorkingScreenMaterial,
  restoreStillWorking,
  STILL_WORKING_ACTIVATION_TIMES,
  STILL_WORKING_ACTIVE_AT,
  STILL_WORKING_APPROACH_RADIUS,
  STILL_WORKING_DOOR_IDS,
  STILL_WORKING_ID,
  STILL_WORKING_MONITOR_IDS,
  STILL_WORKING_ROOMS,
  updateStillWorkingEncounter,
} from './stillWorking'
import { getAnomalyInspectionMeta } from '../dev/anomalyInspectionMeta'

function setup() {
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
  const player = new PlayerCollider()
  // Start in corridor, away from both classroom doors.
  player.setFeetPosition(0, 0, 8)
  const ctx = { floor, world, doors, player }
  const director = new AnomalyDirector(ctx, 42)
  const encounters = new EncounterDirector(floor, () => doors)
  encounters.bindWorld(world)
  encounters.setAttemptId(1)
  return { ...ctx, director, encounters }
}

function hostOf(encounters: EncounterDirector) {
  return {
    schedule: (
      id: string,
      delay: number,
      run: () => void,
      once?: string,
    ) => encounters.schedule(id, delay, run, once),
    attemptId: encounters.getAttemptId(),
  }
}

function advance(
  encounters: EncounterDirector,
  player: PlayerCollider,
  seconds: number,
  step = 0.05,
): void {
  let left = seconds
  while (left > 1e-6) {
    const dt = Math.min(step, left)
    encounters.update(dt, player)
    left -= dt
  }
}

describe('Still Working choreography fix (2.3.2.1)', () => {
  it('is the teaching catalogue entry with 24 monitors', () => {
    expect(
      ANOMALY_CATALOGUE.find((a) => a.difficulty === 'teaching')?.id,
    ).toBe(STILL_WORKING_ID)
    expect(STILL_WORKING_MONITOR_IDS).toHaveLength(24)
    expect(STILL_WORKING_ACTIVATION_TIMES).toHaveLength(12)
  })

  it('starts with all screens inactive and WAITING (open doors only)', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    expect(applyStillWorking(ctx)).toBe(true)
    expect(countActiveStillWorkingScreens(ctx)).toBe(0)
    const state = getStillWorkingState(floor)!
    expect(state.rooms.every((r) => r.phase === 'WAITING')).toBe(true)
    expect(state.lights.every((l) => l.intensity === 0 && !l.visible)).toBe(true)
    for (const doorId of STILL_WORKING_DOOR_IDS) {
      expect(doors.find((d) => d.build.entityId === doorId)!.isOpen()).toBe(true)
    }
    for (const id of STILL_WORKING_MONITOR_IDS) {
      const mat = peekStillWorkingScreenMaterial(ctx, id)!
      expect(mat.emissiveIntensity).toBeLessThan(0.3)
    }
    floor.dispose()
  })

  it('does not activate from a distant / through-wall position', () => {
    const { floor, world, doors, player, encounters } = setup()
    const ctx = { floor, world, doors, player }
    applyStillWorking(ctx)
    player.setFeetPosition(-18, 0, -18)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    expect(countActiveStillWorkingScreens(ctx)).toBe(0)
    expect(
      getStillWorkingState(floor)!.rooms.every((r) => r.phase === 'WAITING'),
    ).toBe(true)
    // Lateral offset past ATA-206 door (close in Z, wrong X / through wall).
    const opening = floor.corridor.openings.secondClassroomDoor
    player.setFeetPosition(opening.x + 4.5, 0, opening.z)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    expect(
      getStillWorkingState(floor)!.rooms.find((r) => r.roomKey === 'classroom.second')!
        .phase,
    ).toBe('WAITING')
    floor.dispose()
  })

  it('activates ATA-206 independently without starting ATA-204', () => {
    const { floor, world, doors, player, encounters } = setup()
    const ctx = { floor, world, doors, player }
    applyStillWorking(ctx)
    const opening = floor.corridor.openings.secondClassroomDoor
    player.setFeetPosition(opening.x, 0, opening.z - 0.8)

    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    const state = getStillWorkingState(floor)!
    expect(state.rooms.find((r) => r.roomKey === 'classroom.second')!.phase).toBe(
      'TRIGGERED',
    )
    expect(state.rooms.find((r) => r.roomKey === 'classroom.start')!.phase).toBe(
      'WAITING',
    )
    expect(countActiveStillWorkingScreens(ctx)).toBe(0)

    advance(encounters, player, 0.45)
    expect(countActiveStillWorkingScreensInRoom(ctx, 'classroom.second')).toBe(1)
    expect(countActiveStillWorkingScreensInRoom(ctx, 'classroom.start')).toBe(0)

    advance(encounters, player, 1.2)
    expect(countActiveStillWorkingScreensInRoom(ctx, 'classroom.second')).toBe(4)
    expect(countActiveStillWorkingScreensInRoom(ctx, 'classroom.start')).toBe(0)

    advance(encounters, player, 1.2)
    expect(countActiveStillWorkingScreensInRoom(ctx, 'classroom.second')).toBe(8)

    advance(encounters, player, 1.5)
    expect(countActiveStillWorkingScreensInRoom(ctx, 'classroom.second')).toBe(12)
    expect(
      getStillWorkingState(floor)!.rooms.find((r) => r.roomKey === 'classroom.second')!
        .phase,
    ).toBe('ACTIVE')
    expect(
      getStillWorkingState(floor)!.rooms.find((r) => r.roomKey === 'classroom.start')!
        .phase,
    ).toBe('WAITING')
    floor.dispose()
  })

  it('activates ATA-204 independently after leaving ATA-206', () => {
    const { floor, world, doors, player, encounters } = setup()
    const ctx = { floor, world, doors, player }
    applyStillWorking(ctx)
    const opening = floor.corridor.openings.secondClassroomDoor
    player.setFeetPosition(opening.x, 0, opening.z - 0.8)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    advance(encounters, player, STILL_WORKING_ACTIVE_AT + 0.2)
    expect(countActiveStillWorkingScreensInRoom(ctx, 'classroom.second')).toBe(12)

    // Leave 206, approach 204 doorway from corridor (+Z).
    const door204 = getStillWorkingState(floor)!.rooms.find(
      (r) => r.roomKey === 'classroom.start',
    )!
    player.setFeetPosition(
      door204.approachAnchor.x,
      0,
      door204.approachAnchor.z + 0.9,
    )
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    expect(door204.phase).toBe('TRIGGERED')
    advance(encounters, player, 0.45)
    expect(countActiveStillWorkingScreensInRoom(ctx, 'classroom.start')).toBe(1)
    advance(encounters, player, STILL_WORKING_ACTIVE_AT)
    expect(countActiveStillWorkingScreensInRoom(ctx, 'classroom.start')).toBe(12)
    floor.dispose()
  })

  it('does not activate all monitors in a single frame', () => {
    const { floor, world, doors, player, encounters } = setup()
    const ctx = { floor, world, doors, player }
    applyStillWorking(ctx)
    const opening = floor.corridor.openings.secondClassroomDoor
    player.setFeetPosition(opening.x, 0, opening.z - 0.7)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)

    const counts: number[] = []
    for (let i = 0; i < 80; i += 1) {
      encounters.update(0.05, player)
      counts.push(countActiveStillWorkingScreensInRoom(ctx, 'classroom.second'))
    }
    // Distinct stage plateaus present.
    expect(counts).toContain(0)
    expect(counts).toContain(1)
    expect(counts).toContain(4)
    expect(counts).toContain(8)
    expect(counts).toContain(12)
    // Never jumps 0 → 12 in one step.
    for (let i = 1; i < counts.length; i += 1) {
      expect(counts[i]! - counts[i - 1]!).toBeLessThanOrEqual(1)
    }
    floor.dispose()
  })

  it('uses independent screen materials (no shared emissive coupling)', () => {
    const { floor, world, doors, player, encounters } = setup()
    const ctx = { floor, world, doors, player }
    applyStillWorking(ctx)
    const opening = floor.corridor.openings.secondClassroomDoor
    player.setFeetPosition(opening.x, 0, opening.z - 0.7)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    advance(encounters, player, 0.45)
    const a = peekStillWorkingScreenMaterial(ctx, 'classroom.second.monitor.09')!
    const b = peekStillWorkingScreenMaterial(ctx, 'classroom.second.monitor.10')!
    expect(a).not.toBe(b)
    expect(a.emissiveIntensity).toBeGreaterThan(0.5)
    expect(b.emissiveIntensity).toBeLessThan(0.3)
    floor.dispose()
  })

  it('ramps fill light with activation progress', () => {
    const { floor, world, doors, player, encounters } = setup()
    const ctx = { floor, world, doors, player }
    applyStillWorking(ctx)
    const light = getStillWorkingState(floor)!.lights.find(
      (l) => l.userData.roomKey === 'classroom.second',
    )!
    expect(light.intensity).toBe(0)
    const opening = floor.corridor.openings.secondClassroomDoor
    player.setFeetPosition(opening.x, 0, opening.z - 0.7)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    advance(encounters, player, 0.45)
    const afterFirst = light.intensity
    expect(afterFirst).toBeGreaterThan(0)
    advance(encounters, player, STILL_WORKING_ACTIVE_AT)
    expect(light.intensity).toBeGreaterThan(afterFirst)
    floor.dispose()
  })

  it('supports sprint approach within the calibrated doorway radius', () => {
    const { floor, world, doors, player, encounters } = setup()
    const ctx = { floor, world, doors, player }
    applyStillWorking(ctx)
    const opening = floor.corridor.openings.secondClassroomDoor
    player.setFeetPosition(
      opening.x,
      0,
      opening.z - (STILL_WORKING_APPROACH_RADIUS - 0.15),
    )
    const lane = evaluateStillWorkingApproach(
      player.getFeetPosition().x,
      player.getFeetPosition().z,
      getStillWorkingState(floor)!.rooms.find((r) => r.roomKey === 'classroom.second')!,
    )
    expect(lane.lane).toBe(true)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    expect(
      getStillWorkingState(floor)!.rooms.find((r) => r.roomKey === 'classroom.second')!
        .phase,
    ).toBe('TRIGGERED')
    floor.dispose()
  })

  it('keeps completed activation persistent and does not replay', () => {
    const { floor, world, doors, player, encounters } = setup()
    const ctx = { floor, world, doors, player }
    applyStillWorking(ctx)
    const opening = floor.corridor.openings.secondClassroomDoor
    player.setFeetPosition(opening.x, 0, opening.z - 0.7)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    advance(encounters, player, STILL_WORKING_ACTIVE_AT + 0.2)
    expect(
      getStillWorkingState(floor)!.rooms.find((r) => r.roomKey === 'classroom.second')!
        .phase,
    ).toBe('ACTIVE')
    const queuedBefore = (encounters.getDebug().queued as string[]).length
    player.setFeetPosition(0, 0, 10)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    player.setFeetPosition(opening.x, 0, opening.z - 0.7)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    expect(
      getStillWorkingState(floor)!.rooms.find((r) => r.roomKey === 'classroom.second')!
        .phase,
    ).toBe('ACTIVE')
    expect(countActiveStillWorkingScreensInRoom(ctx, 'classroom.second')).toBe(12)
    expect((encounters.getDebug().queued as string[]).length).toBe(queuedBefore)
    floor.dispose()
  })

  it('pause freezes timing; cancel prevents delayed activation', () => {
    const { floor, world, doors, player, encounters } = setup()
    const ctx = { floor, world, doors, player }
    applyStillWorking(ctx)
    const opening = floor.corridor.openings.secondClassroomDoor
    player.setFeetPosition(opening.x, 0, opening.z - 0.7)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    encounters.pause()
    encounters.update(2, player)
    expect(countActiveStillWorkingScreens(ctx)).toBe(0)
    encounters.resume()
    encounters.cancelAttempt()
    encounters.update(5, player)
    expect(countActiveStillWorkingScreens(ctx)).toBe(0)
    floor.dispose()
  })

  it('restores screens, captured door baselines, and clears lights', () => {
    const { floor, world, doors, player, encounters } = setup()
    const ctx = { floor, world, doors, player }
    const baseline = peekStillWorkingScreenMaterial(ctx, 'classroom.monitor.01')!
      .emissiveIntensity
    applyStillWorking(ctx)
    forceActivateStillWorkingRoom(ctx, 'classroom.start')
    restoreStillWorking(ctx)
    expect(getStillWorkingState(floor)).toBeUndefined()
    expect(
      peekStillWorkingScreenMaterial(ctx, 'classroom.monitor.01')!.emissiveIntensity,
    ).toBeCloseTo(baseline, 5)
    for (const doorId of STILL_WORKING_DOOR_IDS) {
      expect(doors.find((d) => d.build.entityId === doorId)!.isClosed()).toBe(true)
    }
    expect(floor.group.children.some((c) => c.userData.stillWorkingTemp)).toBe(false)
    void encounters
    floor.dispose()
  })

  it('preserves decay and The Audience chair transforms', () => {
    const { floor, world, doors, player, director } = setup()
    const ctx = { floor, world, doors, player }
    floor.materials.setDecay(0.35)
    director.applySpecific(THE_AUDIENCE_ID)
    const audienceYaw = floor.entities.require('classroom.second.chair.01').rotation.y
    director.applySpecific(STILL_WORKING_ID)
    expect(countActiveStillWorkingScreens(ctx)).toBe(0)
    expect(
      Math.abs(
        floor.entities.require('classroom.second.chair.01').rotation.y - Math.PI,
      ),
    ).toBeLessThan(0.05)
    expect(audienceYaw).not.toBeCloseTo(Math.PI, 1)
    director.applySpecific(null)
    expect(floor.materials.getDecay()).toBeCloseTo(0.35, 5)
    expect(THE_AUDIENCE_CHAIR_IDS.length).toBe(24)
    floor.dispose()
  })

  it('eligibility, scoring, and DEV meta remain intact', () => {
    const { floor, world, doors, player, director } = setup()
    const ctx = { floor, world, doors, player }
    expect(canApplyStillWorking(ctx)).toBe(true)
    floor.materials.setDecay(0)
    expect(isStillWorkingEligible(ctx)).toBe(false)
    floor.materials.setDecay(0.3)
    expect(isStillWorkingEligible(ctx)).toBe(true)
    const r = director.applySpecific(STILL_WORKING_ID)
    expect(r.present).toBe(true)
    expect(evaluateDecision('RETURN', true)).toBe('correct')
    expect(evaluateDecision('FORWARD', true)).toBe('incorrect')
    const meta = getAnomalyInspectionMeta(STILL_WORKING_ID)
    expect(meta?.displayName).toBe('Still Working')
    expect(meta?.clue).toMatch(/monitors activate/i)
    const diag = getStillWorkingDiagnostics(floor)
    expect(diag.rooms[0]?.phase).toBe('WAITING')
    expect(diag.triggerRadius).toBe(STILL_WORKING_APPROACH_RADIUS)
    floor.dispose()
  })

  it('DEV apply while inside a room uses observe grace before trigger', () => {
    const { floor, world, doors, player, encounters } = setup()
    const ctx = { floor, world, doors, player }
    const opening = floor.corridor.openings.secondClassroomDoor
    player.setFeetPosition(opening.x, 0, opening.z + 0.6) // inside ATA-206
    applyStillWorking(ctx)
    const room = getStillWorkingState(floor)!.rooms.find(
      (r) => r.roomKey === 'classroom.second',
    )!
    expect(room.phase).toBe('WAITING')
    expect(room.graceRemaining).toBeGreaterThan(0)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    expect(room.phase).toBe('WAITING')
    advance(encounters, player, 0.8)
    updateStillWorkingEncounter(ctx, player, hostOf(encounters), undefined, 0.016)
    expect(
      getStillWorkingState(floor)!.rooms.find((r) => r.roomKey === 'classroom.second')!
        .phase,
    ).toMatch(/TRIGGERED|ACTIVATING|ACTIVE/)
    floor.dispose()
  })
})

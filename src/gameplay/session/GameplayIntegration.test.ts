/**
 * Continuous descent through the shared university.
 * After spawn, only intentional loop transitions may relocate the player.
 */
import { describe, expect, it, vi } from 'vitest'
import { Mesh, Vector3 } from 'three'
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
    floor.corridor.plan.route[3],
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

describe('The descent through the university', () => {
  it('walks out of ATA-204 and completes all eight real transfers without inspecting encounters', () => {
    const { floor, world, player, classroomDoor, session, doors } = setupSession()
    const fire = doors.find((door) => door.build.entityId === 'staircase.arrival.firedoor')!
    const floors = [session.progression.getSnapshot().floor]
    const decay = [floor.materials.getDecay()]
    const bay = floor.corridor.serviceBay
    expect(bay.state).toBe('occupied')
    const encounters: (string | null)[] = []
    expect(fire.isLocked()).toBe(true)
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    for (let visit = 1; visit <= 8; visit++) {
      const current = session.progression.getSnapshot()
      floors.push(current.floor)
      if (current.floor === 4) expect(bay.state).toBe('neglected')
      expect(floor.entities.require('decay.stripped').visible).toBe(current.floor <= 2)
      if (current.floor === 1) {
        expect(bay.state).toBe('service')
        expect(floor.entities.require('waiting.locker.3').rotation.y).toBeLessThan(-1)
        expect(floor.entities.require('security.cord').visible).toBe(true)
      }
      decay.push(floor.materials.getDecay())
      encounters.push(session.anomalies.getActiveId())
      expect(current.visitId).toBe(visit)
      expect(floor.propApis.floorSigns.every((s) => s.getFloorLabel() === String(current.floor))).toBe(true)
      if (visit === 8) break
      expect(fire.isOpen()).toBe(true)
      walk(player, world, session, corridorExitA(floor), { routeName: 'leave A' })
      const b = floor.staircases.descent
      // Follow the dogleg, keeping clear of open classroom leaves.
      const [, first, second, bend] = floor.corridor.plan.route
      walk(player, world, session, first, { routeName: 'waiting' })
      walk(player, world, session, second, { routeName: 'link' })
      // Leave space for the freestanding chair in the middle of the long hall.
      walk(player, world, session, new Vector3(floor.corridor.plan.watcher[0].x, 0, bend.z + 0.95), { routeName: 'pass desks' })
      walk(player, world, session, bend, { routeName: 'long hall', maxSeconds: 30 })
      walk(player, world, session, b.corridorSafe, { routeName: 'corridor to B' })
      expect(fire.isLocked() && fire.isClosed()).toBe(true)
      walk(player, world, session, b.farSafe, { routeName: 'down B' })
      walk(player, world, session, approachForward(session), { routeName: 'turn' })
      expect(walk(player, world, session, approachForwardPast(session), { routeName: 'cross' }).transitioned).toBe(true)
    }
    expect(floors).toEqual([8, 7, 6, 5, 4, 3, 2, 1, 0])
    expect(decay.slice(0, -1)).toEqual([0, 0.15, 0.25, 0.35, 0.5, 0.65, 0.8, 1])
    expect(encounters[0]).toBe('still_working')
    expect(encounters.at(-1)).toBeNull()
    expect(session.atmosphere.getProfile()).toBe('FINAL_SILENCE')
    expect(session.getUiState()).toBe('VICTORY')
    expect(world.getRecoveryCount()).toBe(0)
    expect(session.loop.getState().intentionalTransitionCount).toBe(8)
    session.restart(true)
    expect(session.getUiState()).toBe('START_SCREEN')
    expect(session.progression.getSnapshot()).toMatchObject({ floor: 8, visitId: 0 })
    expect(fire.isLocked()).toBe(true)
    expect(floor.materials.getDecay()).toBe(0)
    expect(bay.state).toBe('occupied')
    expect(floor.entities.require('waiting.locker.3').rotation.y).toBe(0)
    expect(floor.entities.require('security.cord').visible).toBe(false)
    expect(floor.entities.require('decay.stripped').visible).toBe(false)
    floor.dispose()
  }, 180_000)

  it('restores consecutive archive visits and always starts Behind You from A', () => {
    const { session, cross, floor, world, counts, expectBaseline } = reliabilitySession()
    cross()
    session.overrideCurrentAnomaly(ALL_OPEN_ID)
    const first = getAllOpen(floor)!
    expect(first.entry).toBe('A')
    session.queueAnomalyNextAttempt(ALL_OPEN_ID)
    cross()
    const second = getAllOpen(floor)!
    expect(second).not.toBe(first)
    expect(second.entry).toBe('A')
    expect(second.leaves.map((l) => l.saved)).toEqual(first.leaves.map((l) => l.saved))
    expect(second.leaves.every((l) => l.door.isOpen())).toBe(true)
    for (const logicalFloor of [5, 4]) {
      session.queueAnomalyNextAttempt(BEHIND_YOU_ID)
      cross()
      expectBaseline()
      expect(session.progression.getSnapshot().floor).toBe(logicalFloor)
      expect(getBehindYouRuntime(floor)!.initialEvidenceIds).toEqual(['corridor.light.05'])
      expect(world.getColliderIds()).toHaveLength(counts.colliders)
    }
    session.restart()
    expect(getAllOpen(floor)).toBeUndefined()
    expect(floor.lights.getFixtureOverrideCount()).toBe(0)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  })

  it('allows an aborted descent and a walk back up without changing the visit', () => {
    const { session, cross, floor, world, player } = reliabilitySession()
    cross()
    const before = session.progression.getSnapshot()
    const b = floor.staircases.descent
    walk(player, world, session, corridorExitA(floor), { routeName: 'leave A' })
    for (const target of [...floor.corridor.plan.route.slice(1, -1), b.corridorSafe, b.farSafe, b.corridorSafe]) {
      expect(walk(player, world, session, target, { routeName: 'abort', maxSeconds: 30 }).transitioned).toBe(false)
    }
    expect(session.progression.getSnapshot()).toEqual(before)
    expect(floor.materials.getDecay()).toBe(0.15)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  }, 60_000)

  it('keeps A passable during retreat, pauses and safely interrupts a close, then locks', () => {
    const { session, cross, floor, world, player, fire, tick, play } = reliabilitySession()
    cross()
    const visit = session.progression.getSnapshot()
    const plane = fire.build.group.getWorldPosition(new Vector3())
    const move = (offset: number, dt = 1 / 60) => {
      player.body.setFeetPosition(plane.x + offset, 0, plane.z)
      tick(dt)
    }
    expect(fire.isOpen()).toBe(true)
    expect(fire.getInteractionPrompt()).toBeNull()
    expect(fire.toggle(player.body)).toBe(false)
    // Cross the old reverse plane and stand well behind the swing.
    for (const x of [-0.8, -1.5, -0.5, 0, 0.2]) {
      move(x, 2)
      expect(fire.isOpen() && !fire.isLocked()).toBe(true)
      expect(session.progression.getSnapshot()).toEqual(visit)
    }
    move(0.7, 0.15)
    expect(fire.getState()).toBe('closing')
    const angle = fire.getAngle()
    expect(Math.abs(angle)).toBeLessThan(Math.PI / 2)
    session.pause()
    tick(10)
    expect(fire.getAngle()).toBe(angle)
    session.resume()
    move(0.24, 0.1)
    expect(fire.getState()).toBe('opening')
    move(0, 1)
    expect(fire.isOpen()).toBe(true)
    expect(world.isPositionSafe(player.body, plane)).toBe(true)
    move(0.7, 1)
    expect(fire.isClosed() && fire.isLocked()).toBe(true)
    expect(fire.getInteractionPrompt()).toBe('Locked')
    expect(fire.toggle(player.body)).toBe(false)
    expect(world.isPositionSafe(player.body, plane)).toBe(false)
    expect(play).not.toHaveBeenCalledWith('door.close', 'SFX')
    const recovery = world.getRecoveryPosition()!
    expect(recovery.x).toBeGreaterThan(plane.x + player.body.radius)
    expect(world.isPositionSafe(player.body, recovery)).toBe(true)
    player.body.setFeetPosition(0, floor.worldMinY - 5, 0)
    world.movePlayer(player.body, player.velocity, 1 / 60)
    tick()
    expect(world.getRecoveryCount()).toBe(1)
    expect(player.body.getFeetPosition().distanceTo(recovery)).toBeLessThan(0.01)
    expect(session.progression.getSnapshot()).toEqual(visit)
    expect(fire.isLocked()).toBe(true)
    floor.dispose()
  })

  it('clears a pending close and named gate on restart, including after DEV stair access', () => {
    const { session, cross, floor, fire, player, tick } = reliabilitySession()
    cross()
    session.loop.setDevAccess(true)
    const visit = session.progression.getSnapshot()
    player.body.setFeetPositionFromVector(floor.staircases.arrival.corridorSafe)
    tick()
    session.loop.setDevAccess(false)
    tick()
    expect(fire.isOpen()).toBe(true)
    expect(session.progression.getSnapshot()).toEqual(visit)
    player.body.setFeetPositionFromVector(fire.build.group.getWorldPosition(new Vector3()).add(new Vector3(1, 0, 0)))
    tick()
    expect(fire.getState()).toBe('closing')
    session.progression.blockDescent(session.progression.getVisitToken(), 'archive')
    session.restart()
    tick(5)
    expect(fire.isLocked() && fire.isClosed()).toBe(true)
    expect(session.progression.getSnapshot()).toMatchObject({ blockReason: null, visitId: 0 })
    cross()
    expect(session.progression.getSnapshot()).toMatchObject({ floor: 7, visitId: 1 })
    floor.dispose()
  })

  it('rejects a blocked B crossing once, permits retreat, then requires a fresh crossing', () => {
    const { session, floor, player, tick, cross, world } = reliabilitySession()
    cross()
    const p = session.progression
    const release = p.blockDescent(p.getVisitToken(), 'projector')!
    expect(session.getDevInspectionSnapshot().blockReason).toBe('projector')
    const before = p.getSnapshot()
    const src = session.loop.getFrames().forwardSource
    player.spawn(new Vector3(src.origin.x - 0.12, src.groundY, src.origin.z))
    session.notifyExternalReposition()
    const check = vi.spyOn(p, 'canDescend')
    const move = (offset: number) => {
      player.body.setFeetPosition(src.origin.x + offset, src.groundY, src.origin.z)
      tick()
    }
    move(0.05)
    for (let i = 0; i < 80; i++) move(i % 2 ? 0.02 : -0.02)
    expect(check).toHaveBeenCalledTimes(1)
    expect(session.loop.getState().lastRejectedReason).toBe('session-gate-rejected')
    expect(p.getSnapshot()).toEqual(before)
    expect(floor.materials.getDecay()).toBe(0.15)
    release()
    tick(1)
    expect(p.getSnapshot().visitId).toBe(1)
    walk(player, world, session, approachForward(session), { routeName: 'back from gate' })
    expect(walk(player, world, session, approachForwardPast(session), { routeName: 'retry' }).transitioned).toBe(true)
    expect(p.getSnapshot()).toMatchObject({ floor: 6, visitId: 2, blockReason: null })
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  })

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
    expect(session.progression.getSnapshot().visitId).toBe(0)
    expect(session.narrative.getHighestStage()).toBe(8)
    expect(session.atmosphere.getProfile()).toBe('PRISTINE')
    expect(session.atmosphere.getPeakDecay()).toBe(0)
    expect(floor.materials.getVariant()).toBe('PRISTINE')
    expect(floor.materials.getDecay()).toBeCloseTo(0, 5)
    expect(session.anomalies.getActiveId()).toBeNull()
    const insp = session.getDevInspectionSnapshot()
    expect(insp.anomalyPresent).toBe(false)
    expect(insp.phase).toBe('PROLOGUE')
    expect(insp.environmentPreviewActive).toBe(false)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  }, 60_000)

  it('H0: DEV inspection tracks encounters independently of the visit', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    const before = session.getDevInspectionSnapshot()
    expect(before.phase).toBe('PROLOGUE')

    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    const after = session.getDevInspectionSnapshot()
    expect(after.visitId).toBeGreaterThan(0)

    session.overrideCurrentAnomaly('time_is_wrong')
    const anomalous = session.getDevInspectionSnapshot()
    expect(anomalous.anomalyPresent).toBe(true)
    expect(anomalous.anomalyId).toBe('time_is_wrong')
    expect(anomalous.anomalyClue).toMatch(/03:17/)

    session.overrideCurrentAnomaly(null)
    const normal = session.getDevInspectionSnapshot()
    expect(normal.anomalyPresent).toBe(false)
    expect(session.progression.getSnapshot().floor).toBe(7)
    expect(session.progression.getSnapshot().completedDescents).toBe(1)

    session.atmosphere.previewFloor(1)
    expect(session.getDevInspectionSnapshot().environmentPreviewActive).toBe(true)
    session.atmosphere.restoreProduction()
    expect(session.getDevInspectionSnapshot().environmentPreviewActive).toBe(false)
    void world
    void classroomDoor
    floor.dispose()
  }, 60_000)

  it('H2: a shallower baseline preserves peak decay and narrative', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    expect(floor.materials.getVariant()).toBe('PRISTINE')
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    session.narrative.unlockStage(3)
    session.applyEnvironmentalBaseline({ logicalFloor: 3 })
    const peak = session.atmosphere.getPeakDecay()
    expect(peak).toBeGreaterThan(0.5)
    expect(session.narrative.getHighestStage()).toBe(3)

    // Reapply a pristine baseline under an advanced narrative stage.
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

  it('restores all seven encounters without losing the last-floor doorway or prop poses', () => {
    const { floor, session, player, world, counts } = setupSession()
    player.body.setFeetPosition(-6.15, 0, 6.94)
    session.notifyExternalReposition()
    const stile = floor.group.getObjectByName('classroom.second.door.main.stile.1') as Mesh
    const original = stile.material
    session.applyEnvironmentalBaseline({ logicalFloor: 1 })
    const clean = stile.material
    expect(clean).not.toBe(original)
    const locker = floor.entities.require('waiting.locker.3')
    const angle = locker.rotation.y
    expect(angle).toBeLessThan(-1)
    for (const id of ['the_audience', 'still_working', 'the_missing_room', 'the_watcher',
      'you_heard_it', BEHIND_YOU_ID, ALL_OPEN_ID]) {
      const result = session.overrideCurrentAnomaly(id,
        id === 'the_missing_room' ? { target: 'classroom.second' } : undefined)
      expect(result).toMatchObject({ present: true, id })
      session.overrideCurrentAnomaly(null)
      expect(stile.material).toBe(clean)
      expect(locker.rotation.y).toBe(angle)
      expect(floor.entities.require('security.cord').visible).toBe(true)
      expect(world.getColliderIds()).toHaveLength(counts.colliders)
      expect(floor.entities.size()).toBe(counts.entities)
    }
    session.restart()
    expect(stile.material).toBe(original)
    expect(locker.rotation.y).toBe(0)
    session.dispose()
    floor.dispose()
  })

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

  it('I: unsafe destination leaves the visit untouched', () => {
    const { floor, world, player, classroomDoor, session } = setupSession()
    prologueToFirstLoop(floor, world, player, classroomDoor, session)
    const before = session.progression.getSnapshot()
    const src = session.loop.getFrames().forwardSource
    player.spawn(new Vector3(src.origin.x - 0.1, src.groundY, src.origin.z))
    session.notifyExternalReposition()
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

    player.body.setFeetPosition(src.origin.x + 0.1, src.groundY, src.origin.z)
    session.update(1 / 30, player.body, 4.2, true)
    expect(session.progression.getSnapshot()).toEqual(before)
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
      for (const bend of floor.corridor.plan.route.slice(1, -1)) {
        walk(player, world, session, bend, { routeName: 'return through hall', maxSeconds: 28 })
      }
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

    expect(world.getRecoveryCount()).toBe(0)
    expect(world.getColliderIds().length).toBe(counts.colliders)
    expect(world.getWalkSurfaceIds().length).toBe(counts.walkSurfaces)
    expect(floor.entities.size()).toBe(counts.entities)
    floor.dispose()
  }, 120_000)
})

// Exercise the production detectors and session order, including audio sampling on the
// crossing frame. Only the approach is shortened here. The route tests above walk it.
function prepareCrossing({ player, session, world }: ReturnType<typeof setupSession>) {
  const frames = session.loop.getFrames()
  const src = frames.forwardSource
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
  const cross = () => prepareCrossing(setup)()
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

describe('Visit integrity and session reliability', () => {
  it('binds the physical B lock to the current visit and leaves a safe exit for late gates', () => {
    const { doors, floor, player, session, tick, cross, world } = reliabilitySession()
    const door = doors.find(d => d.build.entityId === 'staircase.descent.firedoor')!
    const p = session.progression
    expect(door.isOpen() && !door.isLocked()).toBe(true)
    const release = p.blockDescent(p.getVisitToken(), 'office')!
    expect(door.isClosed() && door.isLocked()).toBe(true)
    expect(door.getInteractionPrompt()).toBe('Locked')
    expect(door.canPlayerOperate()).toBe(false)
    release()
    expect(door.isOpen() && door.canPlayerOperate()).toBe(true)
    cross()
    player.body.setFeetPositionFromVector(floor.staircases.descent.corridorSafe)
    const unlock = p.blockDescent(p.getVisitToken(), 'keys')!
    release()
    tick()
    expect(p.getSnapshot().blockReason).toBe('keys')
    expect(door.isOpen() && door.canPlayerOperate()).toBe(true)
    const end = floor.corridor.plan.route[4]
    player.body.setFeetPosition(end.x,0,end.z)
    tick()
    expect(door.isOpen()).toBe(true)
    player.body.setFeetPosition(end.x,0,end.z-1.2)
    tick()
    expect(door.isClosed() && door.isLocked()).toBe(true)
    const velocity = new Vector3()
    for (let i=0; i<60; i++) world.movePlayer(player.body, velocity.set(0,0,3), 1/60)
    expect(player.body.getFeetPosition().z).toBeLessThan(end.z)
    expect(player.body.getFeetPosition().z).toBeGreaterThan(end.z-0.5)
    unlock()
    // The capsule still touches the closed leaf. Its sweep must wait until
    // the player backs off, then complete automatically without another E.
    tick()
    expect(door.isLocked()).toBe(false)
    expect(door.hasPendingRestore() && door.isClosed()).toBe(true)
    for (let i=0; i<4; i++) world.movePlayer(player.body, velocity.set(0,0,-1.5), 1/60)
    tick()
    expect(door.isOpen()).toBe(true)
    for (let i=0; i<25; i++) world.movePlayer(player.body, velocity.set(0,0,3), 1/60)
    expect(player.body.getFeetPosition().z).toBeGreaterThan(end.z+0.6)
    expect(world.getRecoveryCount()).toBe(0)
    expect(door.isOpen() && !door.hasPendingRestore()).toBe(true)
    const stale = p.blockDescent(p.getVisitToken(), 'pending')!
    session.restart()
    stale()
    expect(door.isOpen() && !door.isLocked()).toBe(true)
    floor.dispose()
  })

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
    session.queueNormalNextAttempt()
    play.mockClear()
    cross()
    expectBaseline()
    expect(fire.snapshot()).toMatchObject({ state: 'open', access: 'scripted', locked: false })
    expect(session.getDevInspectionSnapshot()).toMatchObject({ logicalFloor: 7, anomalyPresent: false })
    expect(second.toggle(body)).toBe(true)
    tick(1)
    session.queueAnomalyNextAttempt(ALL_OPEN_ID)
    play.mockClear()
    cross()
    expect(getAllOpen(floor)!.leaves.every((l) => l.saved.state === 'closed')).toBe(true)
    session.queueNormalNextAttempt()
    cross()
    expectBaseline()
    expect(play).not.toHaveBeenCalled()
    expect(session.narrative.getHighestStage()).toBe(5)
    expect(floor.materials.getDecay()).toBeCloseTo(0.35)
    expect(floor.propApis.floorSigns.every((s) => s.getFloorLabel() === '5')).toBe(true)
    expect(session.anomalies.getActiveId()).toBeNull()
    expect(fire.isOpen()).toBe(true)
    floor.dispose()
  })

  it('restores both manual classroom doors on restart and keeps preferences', () => {
    const { floor, classroomDoor, player, second, fire, session, tick, play, expectBaseline, cross } = reliabilitySession()
    session.queueNormalNextAttempt()
    cross()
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
    expect(player.body.getFeetPosition().distanceTo(floor.spawnFeet)).toBeLessThan(0.01)
    expect(session.progression.getSnapshot()).toMatchObject({ floor: 8, visitId: 0 })
    expect(session.audio.getDebug().master).toBe(0.27)
    expect(session.thoughts.getDeliveredIds()).toEqual([])
    expect(play).not.toHaveBeenCalled()
    floor.dispose()
  })

  it.each([0, 1])('rebases relocation after %i earlier visits', (prior) => {
    const setup = reliabilitySession()
    const { player, session, cross, play, floor } = setup
    if (prior) cross()
    session.queueNormalNextAttempt()
    const finish = prepareCrossing(setup)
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
    cross()
    const z = floor.entities.require('corridor.light.02').position.z
    player.body.setFeetPosition(-15, 0, z)
    session.notifyExternalReposition()
    session.overrideCurrentAnomaly(ALL_OPEN_ID)
    const run = getAllOpen(floor)!
    for (let i = 1; i < 250 && !run.first.door.isAnimating(); i++) {
      player.body.setFeetPosition(Math.min(-7.35, -15 + i * 0.06), 0, z)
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
    for (let i = 0; i < 6; i++) {
      session.queueNormalNextAttempt()
      cross()
    }
    session.queueAnomalyNextAttempt(ALL_OPEN_ID)
    cross()
    expect(session.getDevInspectionSnapshot()).toMatchObject({ logicalFloor: 1, anomalyId: ALL_OPEN_ID })
    session.thoughts.tryTrigger('still_working.who')
    expect(session.thoughts.getPendingIds()).toContain('still_working.who')
    const finish = prepareCrossing(setup)
    const updateDoor = vi.spyOn(second, 'update')
    const encounters = vi.spyOn(session.encounters, 'update')
    play.mockClear()
    finish()
    tick(10)
    session.resume()
    expect(session.getUiState()).toBe('VICTORY')
    expect(session.progression.getSnapshot()).toMatchObject({
      floor: 0, phase: 'VICTORY', completedDescents: 8, descentAvailable: false,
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
    const resources = () => {
      const geometries = new Set()
      const materials = new Set()
      floor.group.traverse((object) => {
        if (!(object instanceof Mesh)) return
        geometries.add(object.geometry)
        for (const material of [object.material].flat()) materials.add(material)
      })
      return { geometries: geometries.size, materials: materials.size }
    }
    const baseline = resources()
    for (let i = 0; i < 4; i++) {
      if (i === 2) session.restart()
      for (const id of [BEHIND_YOU_ID, ALL_OPEN_ID, null]) {
        if (id) session.queueAnomalyNextAttempt(id)
        else session.queueNormalNextAttempt()
        cross()
        expect(session.anomalies.getActiveId()).toBe(id)
        expect(world.getColliderIds()).toHaveLength(counts.colliders)
        expect(floor.entities.size()).toBe(counts.entities)
      }
      expectBaseline()
      expect(resources()).toEqual(baseline)
      expect(floor.lights.getFixtureOverrideCount()).toBe(0)
      expect(getAllOpen(floor)).toBeUndefined()
      expect(getBehindYouRuntime(floor)).toBeNull()
    }
    floor.dispose()
  })
})

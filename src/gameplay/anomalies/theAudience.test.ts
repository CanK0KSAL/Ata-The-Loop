import { describe, expect, it } from 'vitest'
import { Euler, Vector3 } from 'three'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { DoorController } from '../../world/interaction/DoorController'
import { PlayerCollider } from '../../physics/PlayerCollider'
import { AnomalyDirector } from './AnomalyDirector'
import { ANOMALY_CATALOGUE } from './anomalyCatalogue'
import { evaluateDecision } from '../progression/RouteDecision'
import {
  applyTheAudience,
  audienceDoorFocalLocal,
  canApplyTheAudience,
  formatTheAudienceDiagnostics,
  getTheAudienceDiagnostics,
  isTheAudienceEligible,
  localForwardFromYaw,
  measureAudienceFacingScore,
  measureAudienceFacingScoreForRoom,
  restoreTheAudience,
  THE_AUDIENCE_CHAIR_IDS,
  THE_AUDIENCE_DOOR_IDS,
  THE_AUDIENCE_ID,
  THE_AUDIENCE_ROOMS,
  yawFacingLocalPoint,
} from './theAudience'
import { getAnomalyInspectionMeta } from '../dev/anomalyInspectionMeta'
import {
  buildDevInspectionSnapshot,
  formatDevInspectionLines,
} from '../dev/DevInspectionState'
import type { ProgressionSnapshot } from '../progression/ProgressionController'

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
  player.setFeetPosition(floor.spawnFeet.x, floor.spawnFeet.y, floor.spawnFeet.z)
  const ctx = { floor, world, doors, player }
  const director = new AnomalyDirector(ctx, 42)
  return { ...ctx, director }
}

describe('yawFacingLocalPoint / chair forward', () => {
  it('aims local +Z toward the target (door south of chairs)', () => {
    expect(yawFacingLocalPoint(0, 0, 0, 4)).toBeCloseTo(0, 5)
    expect(yawFacingLocalPoint(0, 0, 0, -4)).toBeCloseTo(Math.PI, 5)
    const forward = localForwardFromYaw(0)
    expect(forward.z).toBeCloseTo(1, 5)
    expect(forward.x).toBeCloseTo(0, 5)
  })
})

describe('The Audience (the_audience) — both classrooms', () => {
  it('is registered once in the catalogue', () => {
    const matches = ANOMALY_CATALOGUE.filter((a) => a.id === THE_AUDIENCE_ID)
    expect(matches).toHaveLength(1)
    expect(matches[0]?.category).toBe('visual')
    expect(matches[0]?.requiresAudio).toBe(false)
  })

  it('targets every student chair in ATA-204 and ATA-206', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    expect(canApplyTheAudience(ctx)).toBe(true)

    const diag = getTheAudienceDiagnostics()
    expect(diag.rooms).toHaveLength(2)
    expect(diag.totalChairs).toBe(24)
    expect(THE_AUDIENCE_CHAIR_IDS).toHaveLength(24)
    expect(THE_AUDIENCE_DOOR_IDS).toEqual([
      'classroom.door.main',
      'classroom.second.door.main',
    ])

    for (const room of THE_AUDIENCE_ROOMS) {
      expect(room.chairIds.length).toBe(12)
      for (const id of room.chairIds) {
        expect(floor.entities.has(id)).toBe(true)
      }
      expect(floor.entities.has(room.doorId)).toBe(true)
      expect(doors.some((d) => d.build.entityId === room.doorId)).toBe(true)
    }
    floor.dispose()
  })

  it('eligibility uses persistent decay band (floors ~7–3)', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    floor.materials.setDecay(0)
    expect(isTheAudienceEligible(ctx)).toBe(false)
    floor.materials.setDecay(0.2)
    expect(isTheAudienceEligible(ctx)).toBe(true)
    floor.materials.setDecay(0.5)
    expect(isTheAudienceEligible(ctx)).toBe(true)
    floor.materials.setDecay(0.8)
    expect(isTheAudienceEligible(ctx)).toBe(false)
    floor.dispose()
  })

  it('excludes from random pool when decay is outside eligibility', () => {
    const { floor, world, doors, player, director } = setup()
    floor.materials.setDecay(0)
    expect(
      director.getAvailable().some((a) => a.id === THE_AUDIENCE_ID),
    ).toBe(false)
    floor.materials.setDecay(0.3)
    expect(
      director.getAvailable().some((a) => a.id === THE_AUDIENCE_ID),
    ).toBe(true)
    floor.dispose()
  })

  it('orients every student chair toward its own classroom doorway', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    expect(applyTheAudience(ctx)).toBe(true)
    expect(measureAudienceFacingScore(ctx)).toBeGreaterThan(0.98)

    for (const room of THE_AUDIENCE_ROOMS) {
      expect(measureAudienceFacingScoreForRoom(ctx, room.roomKey)).toBeGreaterThan(
        0.98,
      )
      const focal = audienceDoorFocalLocal(ctx, room.doorId)
      // Focal points differ per room (different half-lengths / assemblies).
      expect(focal.z).toBeGreaterThan(3)

      for (const id of room.chairIds) {
        const chair = floor.entities.require(id)
        const toDoor = new Vector3(
          focal.x - chair.position.x,
          0,
          focal.z - chair.position.z,
        ).normalize()
        const forward = localForwardFromYaw(chair.rotation.y)
        expect(forward.dot(toDoor)).toBeGreaterThan(0.98)
      }
    }

    // Rooms must not share one world yaw — ATA-204 and ATA-206 have different
    // parent rotations, but each room's local yaw faces that room's door.
    const yaw204 = floor.entities.require('classroom.chair.01').rotation.y
    const yaw206 = floor.entities.require('classroom.second.chair.01').rotation.y
    // Both face local +Z door → local yaw near 0 in each parent space.
    expect(Math.abs(yaw204)).toBeLessThan(0.35)
    expect(Math.abs(yaw206)).toBeLessThan(0.35)
    floor.dispose()
  })

  it('leaves desks, computers, teacher furniture and whiteboards unchanged', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    const snapshots = new Map<
      string,
      { pos: Vector3; rot: Euler; scale: Vector3 }
    >()
    for (const room of THE_AUDIENCE_ROOMS) {
      for (const id of room.preservedIds) {
        const obj = floor.entities.get(id)
        if (!obj) {
          continue
        }
        snapshots.set(id, {
          pos: obj.position.clone(),
          rot: obj.rotation.clone(),
          scale: obj.scale.clone(),
        })
      }
    }
    expect(snapshots.size).toBeGreaterThan(20)
    applyTheAudience(ctx)
    for (const [id, snap] of snapshots) {
      const obj = floor.entities.require(id)
      expect(obj.position.x).toBeCloseTo(snap.pos.x, 5)
      expect(obj.position.y).toBeCloseTo(snap.pos.y, 5)
      expect(obj.position.z).toBeCloseTo(snap.pos.z, 5)
      expect(obj.rotation.x).toBeCloseTo(snap.rot.x, 5)
      expect(obj.rotation.y).toBeCloseTo(snap.rot.y, 5)
      expect(obj.rotation.z).toBeCloseTo(snap.rot.z, 5)
    }
    floor.dispose()
  })

  it('keeps chairs clear of their paired desks (doorward offset)', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    applyTheAudience(ctx)

    const pairs: Array<{ chair: string; desk: string }> = [
      { chair: 'classroom.chair.01', desk: 'classroom.desk.01' },
      { chair: 'classroom.chair.06', desk: 'classroom.desk.06' },
      { chair: 'classroom.second.chair.01', desk: 'classroom.second.desk.01' },
      { chair: 'classroom.second.chair.12', desk: 'classroom.second.desk.12' },
    ]
    for (const { chair: chairId, desk: deskId } of pairs) {
      const chair = floor.entities.require(chairId)
      const desk = floor.entities.require(deskId)
      const doorId = chairId.startsWith('classroom.second')
        ? 'classroom.second.door.main'
        : 'classroom.door.main'
      const focal = audienceDoorFocalLocal(ctx, doorId)
      const chairToDoor = new Vector3(
        focal.x - chair.position.x,
        0,
        focal.z - chair.position.z,
      ).length()
      const deskToDoor = new Vector3(
        focal.x - desk.position.x,
        0,
        focal.z - desk.position.z,
      ).length()
      // Chair sits closer to the door than its desk (aisle side).
      expect(chairToDoor).toBeLessThan(deskToDoor)
      const sep = chair.position.distanceTo(desk.position)
      expect(sep).toBeGreaterThan(0.35)
    }
    floor.dispose()
  })

  it('synchronizes chair colliders in both rooms', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    const samples = [
      'classroom.chair.01',
      'classroom.second.chair.01',
    ] as const
    const befores = samples.map((id) => ({
      id,
      aabb: { ...world.getColliderAabb(`collision:${id}`)! },
    }))
    applyTheAudience(ctx)
    for (const before of befores) {
      const after = world.getColliderAabb(`collision:${before.id}`)!
      const moved =
        Math.abs(after.minX - before.aabb.minX) > 0.05 ||
        Math.abs(after.minZ - before.aabb.minZ) > 0.05 ||
        Math.abs(after.maxX - before.aabb.maxX) > 0.05 ||
        Math.abs(after.maxZ - before.aabb.maxZ) > 0.05
      expect(moved).toBe(true)
    }
    floor.dispose()
  })

  it('opens both classroom doors and keeps entrances traversable', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    for (const doorId of THE_AUDIENCE_DOOR_IDS) {
      const door = doors.find((d) => d.build.entityId === doorId)!
      expect(door.isClosed()).toBe(true)
    }
    applyTheAudience(ctx)
    for (const doorId of THE_AUDIENCE_DOOR_IDS) {
      const door = doors.find((d) => d.build.entityId === doorId)!
      expect(door.isOpen()).toBe(true)
      expect(world.getColliderAabb(`collision:${doorId}`)).toBeDefined()
    }
    floor.dispose()
  })

  it('restores both rooms, colliders, and door states', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    const originals = THE_AUDIENCE_CHAIR_IDS.map((id) => {
      const c = floor.entities.require(id)
      return {
        id,
        x: c.position.x,
        y: c.position.y,
        z: c.position.z,
        yaw: c.rotation.y,
        aabb: { ...world.getColliderAabb(`collision:${id}`)! },
      }
    })
    applyTheAudience(ctx)
    restoreTheAudience(ctx)
    for (const snap of originals) {
      const c = floor.entities.require(snap.id)
      expect(c.position.x).toBeCloseTo(snap.x, 5)
      expect(c.position.y).toBeCloseTo(snap.y, 5)
      expect(c.position.z).toBeCloseTo(snap.z, 5)
      expect(c.rotation.y).toBeCloseTo(snap.yaw, 5)
      const aabb = world.getColliderAabb(`collision:${snap.id}`)!
      expect(aabb.minX).toBeCloseTo(snap.aabb.minX, 4)
      expect(aabb.maxX).toBeCloseTo(snap.aabb.maxX, 4)
      expect(aabb.minZ).toBeCloseTo(snap.aabb.minZ, 4)
      expect(aabb.maxZ).toBeCloseTo(snap.aabb.maxZ, 4)
    }
    for (const doorId of THE_AUDIENCE_DOOR_IDS) {
      const door = doors.find((d) => d.build.entityId === doorId)!
      expect(door.isClosed()).toBe(true)
    }
    expect(floor.group.userData._audienceRestore).toBeUndefined()
    floor.dispose()
  })

  it('preserves environmental decay across apply/restore', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    floor.materials.setDecay(0.42)
    applyTheAudience(ctx)
    expect(floor.materials.getDecay()).toBeCloseTo(0.42, 5)
    restoreTheAudience(ctx)
    expect(floor.materials.getDecay()).toBeCloseTo(0.42, 5)
    floor.dispose()
  })

  it('repeated apply/restore does not leak restore state', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    for (let i = 0; i < 3; i += 1) {
      expect(applyTheAudience(ctx)).toBe(true)
      expect(floor.group.userData._audienceRestore).toBeDefined()
      restoreTheAudience(ctx)
      expect(floor.group.userData._audienceRestore).toBeUndefined()
    }
    restoreTheAudience(ctx)
    expect(floor.group.userData._audienceRestore).toBeUndefined()
    floor.dispose()
  })

  it('rolls back both rooms if application fails mid-mutation', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    const originals = THE_AUDIENCE_CHAIR_IDS.map((id) => {
      const c = floor.entities.require(id)
      return { id, x: c.position.x, z: c.position.z, yaw: c.rotation.y }
    })

    const lastId = THE_AUDIENCE_CHAIR_IDS[THE_AUDIENCE_CHAIR_IDS.length - 1]!
    const originalRefresh = floor.entities.refreshCollision.bind(floor.entities)
    let failedOnce = false
    floor.entities.refreshCollision = (id: string) => {
      // Fail only on the first anomalous refresh so rollback can sync colliders.
      if (id === lastId && !failedOnce) {
        failedOnce = true
        throw new Error('simulated mid-apply failure')
      }
      originalRefresh(id)
    }

    expect(() => applyTheAudience(ctx)).toThrow(/simulated mid-apply failure/)
    floor.entities.refreshCollision = originalRefresh

    for (const snap of originals) {
      const c = floor.entities.require(snap.id)
      expect(c.position.x).toBeCloseTo(snap.x, 5)
      expect(c.position.z).toBeCloseTo(snap.z, 5)
      expect(c.rotation.y).toBeCloseTo(snap.yaw, 5)
    }
    for (const doorId of THE_AUDIENCE_DOOR_IDS) {
      const door = doors.find((d) => d.build.entityId === doorId)!
      expect(door.isClosed()).toBe(true)
    }
    expect(floor.group.userData._audienceRestore).toBeUndefined()
    expect(canApplyTheAudience(ctx)).toBe(true)
    floor.dispose()
  })

  it('director applySpecific is one anomaly; reset clears both rooms', () => {
    const { floor, world, doors, player, director } = setup()
    const applied = director.applySpecific(THE_AUDIENCE_ID)
    expect(applied.present).toBe(true)
    expect(applied.id).toBe(THE_AUDIENCE_ID)
    expect(director.getActiveId()).toBe(THE_AUDIENCE_ID)
    expect(
      measureAudienceFacingScore({ floor, world, doors, player }),
    ).toBeGreaterThan(0.98)
    director.reset()
    expect(director.getActiveId()).toBeNull()
    expect(floor.group.userData._audienceRestore).toBeUndefined()
    for (const doorId of THE_AUDIENCE_DOOR_IDS) {
      expect(doors.find((d) => d.build.entityId === doorId)!.isClosed()).toBe(
        true,
      )
    }
    floor.dispose()
  })

  it('failed applySpecific does not mark the anomaly active', () => {
    const { director, floor } = setup()
    const miss = director.applySpecific('no_such_anomaly')
    expect(miss.present).toBe(false)
    expect(director.getActiveId()).toBeNull()
    floor.dispose()
  })

  it('correct RETURN and incorrect FORWARD scoring when present', () => {
    const { floor, director } = setup()
    const r = director.applySpecific(THE_AUDIENCE_ID)
    expect(r.present).toBe(true)
    expect(evaluateDecision('RETURN', r.present)).toBe('correct')
    expect(evaluateDecision('FORWARD', r.present)).toBe('incorrect')
    floor.dispose()
  })

  it('DEV inspection meta and HUD lines cover both rooms + chair counts', () => {
    const meta = getAnomalyInspectionMeta(THE_AUDIENCE_ID)
    expect(meta?.displayName).toBe('The Audience')
    expect(meta?.target).toBe('ATA-204 and ATA-206')
    expect(meta?.clue).toBe('All student chairs face their room entrances')
    expect(meta?.diagnostics).toBe(formatTheAudienceDiagnostics())
    expect(meta?.diagnostics).toMatch(/ATA-204: 12 chairs/)
    expect(meta?.diagnostics).toMatch(/ATA-206: 12 chairs/)

    const prog: ProgressionSnapshot = {
      phase: 'OBSERVATION',
      floor: 5,
      attemptId: 3,
      entrySide: 'A',
      correctCount: 3,
      incorrectCount: 0,
      anomalyPresent: true,
      anomalyId: THE_AUDIENCE_ID,
      attemptScored: false,
      lastDecision: null,
      lastResult: null,
      onboardingComplete: true,
    }
    const snap = buildDevInspectionSnapshot({
      progression: prog,
      narrativeStage: 5,
      atmosphereProfile: 'ABANDONED',
      appliedDecay: 0.35,
      peakDecay: 0.35,
      materialVariant: 'ABANDONED',
      activeDetailCount: 10,
      catalogDetailCount: 36,
      environmentPreviewActive: false,
      recoveryCount: 0,
      forwardTriggerArmed: true,
      returnTriggerArmed: true,
    })
    const text = formatDevInspectionLines(snap).join('\n')
    expect(text).toContain('ANOMALY: The Audience')
    expect(text).toContain('TARGETS: ATA-204 and ATA-206')
    expect(text).toContain('CLUE: All student chairs face their room entrances')
    expect(text).toContain('CHAIRS: ATA-204: 12 chairs; ATA-206: 12 chairs')
    expect(text).toContain('CORRECT ROUTE: RETURN — STAIRWELL A')
  })
})

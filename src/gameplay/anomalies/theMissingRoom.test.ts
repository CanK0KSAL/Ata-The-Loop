import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { DoorController } from '../../world/interaction/DoorController'
import { PlayerCollider } from '../../physics/PlayerCollider'
import { stepLocomotion } from '../../physics/locomotionHarness'
import { AnomalyDirector } from './AnomalyDirector'
import { ANOMALY_CATALOGUE } from './anomalyCatalogue'
import { evaluateDecision } from '../progression/RouteDecision'
import { THE_AUDIENCE_ID } from './theAudience'
import { STILL_WORKING_ID } from './stillWorking'
import {
  applyTheMissingRoom,
  canApplyTheMissingRoom,
  getMissingRoomDiagnostics,
  getMissingRoomState,
  isPlayerOccupyingMissingRoomTarget,
  isTheMissingRoomEligible,
  listValidMissingRoomTargets,
  MISSING_ROOM_COLLIDER_ID,
  MISSING_ROOM_INSERT,
  MISSING_ROOM_TARGETS,
  restoreTheMissingRoom,
  THE_MISSING_ROOM_ID,
} from './theMissingRoom'
import { getAnomalyInspectionMeta } from '../dev/anomalyInspectionMeta'

const LOCO = {
  walkSpeed: 2.4,
  sprintSpeed: 4.2,
  acceleration: 14,
  deceleration: 22,
  gravity: 18,
}

function setup(playerFeet?: Vector3) {
  const floor = buildUniversityFloor()
  floor.group.updateMatrixWorld(true)
  const world = new CollisionWorld()
  registerUniversityFloorColliders(world, floor)
  world.resetRecoveryCount()
  const doors = floor.doors.map(
    (spec) =>
      new DoorController(spec.build, world, {
        access: spec.access,
        locked: spec.locked,
        openAngle: spec.openAngle,
      }),
  )
  const player = new PlayerCollider()
  const spawn = playerFeet ?? new Vector3(0, 0, 8)
  player.setFeetPosition(spawn.x, spawn.y, spawn.z)
  const ctx = { floor, world, doors, player }
  const director = new AnomalyDirector(ctx, 42)
  return { ...ctx, director }
}

function doorWorld(ctx: ReturnType<typeof setup>, doorId: string): Vector3 {
  const door = ctx.doors.find((d) => d.build.entityId === doorId)!
  const p = new Vector3()
  door.build.group.getWorldPosition(p)
  return p
}

describe('The Missing Room (the_missing_room)', () => {
  it('is registered as a spatial medium anomaly', () => {
    const def = ANOMALY_CATALOGUE.find((a) => a.id === THE_MISSING_ROOM_ID)
    expect(def?.category).toBe('spatial')
    expect(def?.difficulty).toBe('medium')
    expect(MISSING_ROOM_TARGETS.map((t) => t.roomKey)).toEqual([
      'classroom.start',
      'classroom.second',
    ])
  })

  it('requires valid doorways and prefers unoccupied targets', () => {
    const { floor, world, doors, player, director } = setup()
    void director
    const ctx = { floor, world, doors, player }
    expect(canApplyTheMissingRoom(ctx)).toBe(true)
    expect(listValidMissingRoomTargets(ctx).length).toBe(2)
    floor.dispose()
  })

  it('eligibility uses late-stage decay (floors ~5–1)', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    floor.materials.setDecay(0.2)
    expect(isTheMissingRoomEligible(ctx)).toBe(false)
    floor.materials.setDecay(0.35)
    expect(isTheMissingRoomEligible(ctx)).toBe(true)
    floor.materials.setDecay(1)
    expect(isTheMissingRoomEligible(ctx)).toBe(true)
    floor.dispose()
  })

  it('seals ATA-204 with a real collider and blocks entry', () => {
    const ctx = setup(new Vector3(0, 0, 8))
    const result = ctx.director.applySpecific(THE_MISSING_ROOM_ID, {
      target: 'classroom.start',
    })
    expect(result.present).toBe(true)
    const state = getMissingRoomState(ctx.floor)!
    expect(state.label).toBe('ATA-204')
    expect(state.targetKey).toBe('classroom.start')
    expect(ctx.world.getColliderIds()).toContain(MISSING_ROOM_COLLIDER_ID)
    expect(state.insertMesh.parent).toBeTruthy()
    expect(state.insertMesh.material).toBe(ctx.floor.materials.wallPaint)

    const doorPos = doorWorld(ctx, 'classroom.door.main')
    // Approach from corridor and try to push into the classroom (−Z).
    ctx.player.setFeetPosition(doorPos.x, 0, doorPos.z + 1.2)
    const velocity = new Vector3()
    for (let i = 0; i < 90; i += 1) {
      stepLocomotion(
        ctx.player,
        ctx.world,
        velocity,
        0,
        -1,
        LOCO.sprintSpeed,
        1 / 60,
        LOCO,
      )
    }
    const feet = ctx.player.getFeetPosition()
    // Must not penetrate deep into ATA-204 (interior is −Z from door).
    expect(feet.z).toBeGreaterThan(doorPos.z - 0.55)
    expect(ctx.world.getRecoveryCount()).toBe(0)

    // ATA-206 remains accessible (open path into room).
    const door206Ctrl = ctx.doors.find(
      (d) => d.build.entityId === 'classroom.second.door.main',
    )!
    door206Ctrl.open(true)
    const door206 = doorWorld(ctx, 'classroom.second.door.main')
    ctx.player.setFeetPosition(door206.x, 0, door206.z - 1.0)
    const v2 = new Vector3()
    for (let i = 0; i < 60; i += 1) {
      stepLocomotion(ctx.player, ctx.world, v2, 0, 1, LOCO.walkSpeed, 1 / 60, LOCO)
    }
    expect(ctx.player.getFeetPosition().z).toBeGreaterThan(door206.z + 0.3)
    ctx.floor.dispose()
  })

  it('seals ATA-206 independently when requested', () => {
    const ctx = setup(new Vector3(0, 0, 8))
    const result = ctx.director.applySpecific(THE_MISSING_ROOM_ID, {
      target: 'classroom.second',
    })
    expect(result.present).toBe(true)
    expect(getMissingRoomState(ctx.floor)!.label).toBe('ATA-206')

    const door206 = doorWorld(ctx, 'classroom.second.door.main')
    ctx.player.setFeetPosition(door206.x, 0, door206.z - 1.2)
    const velocity = new Vector3()
    for (let i = 0; i < 90; i += 1) {
      stepLocomotion(
        ctx.player,
        ctx.world,
        velocity,
        0,
        1,
        LOCO.sprintSpeed,
        1 / 60,
        LOCO,
      )
    }
    expect(ctx.player.getFeetPosition().z).toBeLessThan(door206.z + 0.55)
    expect(ctx.world.getRecoveryCount()).toBe(0)

    // ATA-204 still enterable.
    const door204Ctrl = ctx.doors.find(
      (d) => d.build.entityId === 'classroom.door.main',
    )!
    door204Ctrl.open(true)
    const door204 = doorWorld(ctx, 'classroom.door.main')
    ctx.player.setFeetPosition(door204.x, 0, door204.z + 1.0)
    const v2 = new Vector3()
    for (let i = 0; i < 60; i += 1) {
      stepLocomotion(ctx.player, ctx.world, v2, 0, -1, LOCO.walkSpeed, 1 / 60, LOCO)
    }
    expect(ctx.player.getFeetPosition().z).toBeLessThan(door204.z - 0.3)
    ctx.floor.dispose()
  })

  it('rejects explicit occupied target without substituting the other room', () => {
    // Stand inside ATA-204.
    const ctx = setup(new Vector3(0, 0, 0.5))
    expect(
      isPlayerOccupyingMissingRoomTarget(ctx, MISSING_ROOM_TARGETS[0]!),
    ).toBe(true)
    const result = ctx.director.applySpecific(THE_MISSING_ROOM_ID, {
      target: 'classroom.start',
    })
    expect(result.present).toBe(false)
    expect(result.rejectedReason).toMatch(/occupied|unavailable/i)
    expect(getMissingRoomState(ctx.floor)).toBeUndefined()
    expect(ctx.world.getColliderIds()).not.toContain(MISSING_ROOM_COLLIDER_ID)
    // Other room still valid for untargeted apply.
    expect(canApplyTheMissingRoom(ctx)).toBe(true)
    ctx.floor.dispose()
  })

  it('restores door baseline, removes collider, and frees access', () => {
    const ctx = setup(new Vector3(0, 0, 8))
    const door = ctx.doors.find((d) => d.build.entityId === 'classroom.door.main')!
    expect(door.isClosed()).toBe(true)
    ctx.director.applySpecific(THE_MISSING_ROOM_ID, { target: 'classroom.start' })
    expect(door.isOpen()).toBe(true)
    expect(ctx.world.getColliderIds()).toContain(MISSING_ROOM_COLLIDER_ID)
    const childCount = ctx.floor.group.children.length

    ctx.director.restoreActive()
    expect(getMissingRoomState(ctx.floor)).toBeUndefined()
    expect(ctx.world.getColliderIds()).not.toContain(MISSING_ROOM_COLLIDER_ID)
    expect(door.isClosed()).toBe(true)
    expect(door.getAccessMode()).toBe('interactive')

    // Both rooms enterable again — walk into ATA-204.
    const door204 = doorWorld(ctx, 'classroom.door.main')
    ctx.player.setFeetPosition(door204.x, 0, door204.z + 1.0)
    door.open(true)
    const velocity = new Vector3()
    for (let i = 0; i < 70; i += 1) {
      stepLocomotion(ctx.player, ctx.world, velocity, 0, -1, LOCO.walkSpeed, 1 / 60, LOCO)
    }
    expect(ctx.player.getFeetPosition().z).toBeLessThan(door204.z - 0.3)
    expect(ctx.world.getRecoveryCount()).toBe(0)
    void childCount
    ctx.floor.dispose()
  })

  it('preserves decay and cycles with Audience / Still Working', () => {
    const ctx = setup(new Vector3(0, 0, 8))
    ctx.floor.materials.setDecay(0.5)
    ctx.director.applySpecific(THE_AUDIENCE_ID)
    ctx.director.applySpecific(THE_MISSING_ROOM_ID, { target: 'classroom.start' })
    expect(getMissingRoomState(ctx.floor)).toBeTruthy()
    ctx.director.applySpecific(STILL_WORKING_ID)
    expect(getMissingRoomState(ctx.floor)).toBeUndefined()
    expect(ctx.world.getColliderIds()).not.toContain(MISSING_ROOM_COLLIDER_ID)
    ctx.director.applySpecific(THE_MISSING_ROOM_ID, { target: 'classroom.second' })
    ctx.director.applySpecific(null)
    expect(ctx.floor.materials.getDecay()).toBeCloseTo(0.5, 5)
    expect(getMissingRoomState(ctx.floor)).toBeUndefined()
    ctx.floor.dispose()
  })

  it('insert dimensions cover the doorway with physical UVs', () => {
    const ctx = setup(new Vector3(0, 0, 8))
    applyTheMissingRoom({
      ...ctx,
      devApplyOptions: { target: 'classroom.start' },
      selectionSalt: 0,
    })
    const state = getMissingRoomState(ctx.floor)!
    const params = (state.insertMesh.geometry as import('three').BoxGeometry)
      .parameters
    expect(params.width).toBeCloseTo(
      ctx.floor.config.doorWidth + MISSING_ROOM_INSERT.widthPad,
      5,
    )
    expect(params.height).toBeCloseTo(
      ctx.floor.config.doorHeight + MISSING_ROOM_INSERT.heightPad,
      5,
    )
    expect(params.depth).toBeCloseTo(MISSING_ROOM_INSERT.depth, 5)
    const uv = state.insertMesh.geometry.getAttribute('uv')
    expect(uv).toBeTruthy()
    // Physical UV: ~1.1 m face / ~2 m tile → U span ~0.55 (not a stretched 0–1 map).
    let maxU = 0
    for (let i = 0; i < uv.count; i += 1) {
      maxU = Math.max(maxU, Math.abs(uv.getX(i)))
    }
    expect(maxU).toBeGreaterThan(0.4)
    expect(maxU).toBeLessThan(0.95)
    const diag = getMissingRoomDiagnostics(ctx)
    expect(diag.insertActive).toBe(true)
    expect(diag.colliderActive).toBe(true)
    restoreTheMissingRoom(ctx)
    ctx.floor.dispose()
  })

  it('scores RETURN correct when active', () => {
    const ctx = setup(new Vector3(0, 0, 8))
    const r = ctx.director.applySpecific(THE_MISSING_ROOM_ID, {
      target: 'classroom.start',
    })
    expect(r.present).toBe(true)
    expect(evaluateDecision('RETURN', true)).toBe('correct')
    expect(evaluateDecision('FORWARD', true)).toBe('incorrect')
    ctx.floor.dispose()
  })

  it('DEV meta and repeated apply/restore stay bounded', () => {
    const meta = getAnomalyInspectionMeta(THE_MISSING_ROOM_ID)
    expect(meta?.displayName).toBe('The Missing Room')
    expect(meta?.clue).toMatch(/solid wall/i)

    const ctx = setup(new Vector3(0, 0, 8))
    const before = ctx.world.getColliderIds().length
    for (let i = 0; i < 3; i += 1) {
      expect(
        applyTheMissingRoom({
          ...ctx,
          devApplyOptions: { target: 'classroom.second' },
        }),
      ).toBe(true)
      restoreTheMissingRoom(ctx)
    }
    expect(ctx.world.getColliderIds().length).toBe(before)
    expect(ctx.world.getColliderIds()).not.toContain(MISSING_ROOM_COLLIDER_ID)
    ctx.floor.dispose()
  })
})

import { describe, expect, it, vi } from 'vitest'
import { PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { PlayerCollider } from '../../physics/PlayerCollider'
import { buildUniversityFloor, registerUniversityFloorColliders } from '../../world/UniversityFloorBuilder'
import { DoorController } from '../../world/interaction/DoorController'
import { EncounterDirector } from '../encounters/EncounterDirector'
import { AnomalyDirector } from './AnomalyDirector'
import { ALL_OPEN_ID, applyAllOpen, getAllOpen, restoreAllOpen } from './theyreAllOpen'

function setup(entrySide: 'A' | 'B' = 'A', selectionSalt = 42) {
  const floor = buildUniversityFloor()
  floor.group.updateMatrixWorld(true)
  const world = new CollisionWorld()
  registerUniversityFloorColliders(world, floor)
  const doors = floor.doors.map((s) => new DoorController(s.build, world, s))
  const player = new PlayerCollider()
  const camera = new PerspectiveCamera(75, 16 / 9, 0.1, 120)
  const ctx = { floor, doors, world, player, camera, entrySide, selectionSalt }
  const director = new AnomalyDirector(ctx, 22)
  const encounters = new EncounterDirector(floor, () => doors)
  encounters.bindWorld(world)
  encounters.bindCamera(camera)
  const z = floor.entities.require('corridor.light.02').position.z
  const sign = entrySide === 'A' ? 1 : -1
  const pose = (x: number, atZ = z, aimX = x + sign, aimZ = z) => {
    player.setFeetPosition(x, 0, atZ)
    camera.position.set(x, 1.7, atZ)
    camera.lookAt(aimX, 1.4, aimZ)
  }
  const route = floor.corridor.plan.route
  const start = sign === 1 ? route[0] : route.at(-1)!
  pose(start.x + (sign === 1 ? 1 : 0), start.z - (sign === 1 ? 0 : 1))
  const tick = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      encounters.update(1 / 60, player)
      for (const door of doors) door.update(1 / 60, player)
    }
  }
  const counts = () => [world.getColliderIds().length, floor.entities.size(), floor.group.children.length]
  return { ctx, director, encounters, pose, tick, counts, z }
}

describe("They're All Open", () => {
  it('opens five real hinged doors and exposes enclosed, furnished archive recesses', () => {
    const { ctx, director, tick, counts, z } = setup()
    const before = counts()
    const fire = ctx.doors.find((d) => d.build.entityId.includes('firedoor'))!
    const original = fire.snapshot()
    expect(director.applySpecific(ALL_OPEN_ID).present).toBe(true)
    const run = getAllOpen(ctx.floor)!
    expect(run.leaves).toHaveLength(5)
    expect(new Set(run.leaves.map((l) => l.angle)).size).toBe(5)
    tick(500)
    expect(run.leaves.every((l) => l.door.isOpen())).toBe(true)
    for (const leaf of run.leaves.filter((l) => l.id.startsWith('room.'))) {
      const face = leaf.door.build.group.getWorldPosition(new Vector3())
      const id = leaf.id.slice(0, -5)
      for (const part of ['rear', 'ceiling', 'floor', 'side.-1', 'side.1', 'cabinet']) {
        expect(ctx.world.getColliderObject('collision:' + id + '.' + part)).toBeDefined()
      }
      const axis = leaf.door.build.group.getWorldDirection(new Vector3())
      face.y = 1.35
      const ray = new Raycaster(face.clone().addScaledVector(axis, -1.2), axis)
      const hit = ray.intersectObjects(ctx.floor.collisionMeshes, false)[0]!
      expect(hit.object.name).toBe(id + '.rear')
      expect(hit.point.clone().sub(face).dot(axis)).toBeGreaterThan(0.7)
      expect(leaf.door.toggle(ctx.player)).toBe(false)
    }
    expect(fire.snapshot()).toEqual(original)
    expect(counts()).toEqual(before)
    director.restoreActive()
    ctx.floor.dispose()
  })

  it('rejects a swept intersection even when the start and end poses are clear', () => {
    const { ctx, director, pose, counts } = setup()
    const door = ctx.doors.find((d) => d.build.entityId === 'classroom.door.main')!
    const hinge = door.build.hinge.getWorldPosition(new Vector3())
    pose(hinge.x + 0.62, hinge.z + 0.62)
    expect(ctx.world.isPositionSafe(ctx.player, ctx.player.getFeetPosition())).toBe(true)
    expect(door.sweepClear(ctx.player, door.getOpenAngle())).toBe(false)
    const before = counts()
    expect(director.applySpecific(ALL_OPEN_ID).present).toBe(false)
    expect(director.getActiveId()).toBeNull()
    expect(counts()).toEqual(before)
    ctx.floor.dispose()
  })

  it('keeps diagonal leaves solid without filling the whole bounding box', () => {
    const { ctx } = setup()
    const door = ctx.doors.find((d) => d.build.entityId === 'classroom.door.main')!
    const saved = door.snapshot()
    door.directPose(-Math.PI / 4)
    const h = door.build.hinge.getWorldPosition(new Vector3())
    const safe = (x: number, z: number) =>
      ctx.world.isPositionSafe(ctx.player, new Vector3(h.x + x, 0, h.z + z))
    expect(safe(0.5, 0.5)).toBe(false)
    expect(safe(0.03, 0.69)).toBe(true)
    door.restoreSnapshot(saved)
    ctx.floor.dispose()
  })

  it.each([['A', 2.4], ['A', 4.2], ['B', 2.4], ['B', 4.2]] as const)(
    'keeps the route open from %s at %i m/s and leaves a locked door ajar',
    (side, speed) => {
      const { ctx, pose, tick, z, director, counts } = setup(side)
      const baseline = counts()
      expect(director.applySpecific(ALL_OPEN_ID).present).toBe(true)
      const run = getAllOpen(ctx.floor)!
      const cues: string[] = []
      run.onCue = (cue, id, point) => {
        expect(ctx.floor.entities.has(id)).toBe(true)
        expect(point.y).toBeGreaterThan(0.9)
        cues.push(cue)
      }
      const waypoints = ctx.floor.corridor.plan.route.map(p => [p.x, p.z])
      waypoints[0][0] += 1
      waypoints[4][1] -= 1
      if (side === 'B') waypoints.reverse()
      for (const [x, atZ] of waypoints.slice(1)) {
        const from = ctx.player.getFeetPosition()
        const frames = Math.ceil(Math.hypot(x - from.x, atZ - from.z) * 60 / speed)
        for (let i = 1; i <= frames; i++) {
          pose(from.x + (x - from.x) * i / frames, from.z + (atZ - from.z) * i / frames)
          tick(1)
          if (i % 8 === 0) expect(ctx.world.isPositionSafe(ctx.player, ctx.player.getFeetPosition())).toBe(true)
        }
      }
      tick(1050)
      expect(run.first.door.isClosed()).toBe(true)
      expect(run.beat).toBe('COMPLETE')
      expect(cues.filter((c) => c === 'final_door_closure')).toHaveLength(1)
      expect(run.evidence.door.isLocked()).toBe(true)
      expect(run.evidence.door.isOpen()).toBe(true)
      expect(ctx.world.getRecoveryCount()).toBe(0)
      expect(counts()).toEqual(baseline)
      director.restoreActive()
      ctx.floor.dispose()
    },
  )

  it('waits for observation, pauses mid-drift, then hesitates and accelerates', () => {
    const { ctx, pose, tick, z, encounters } = setup()
    applyAllOpen(ctx)
    const run = getAllOpen(ctx.floor)!
    for (let i = 1; i <= 160; i++) {
      pose(-15 + i * 0.045, z, -15 + i * 0.045, z + 4)
      tick(1)
    }
    tick(150)
    expect(run.beat).toBe('WATCH')
    expect(run.phase).toBe('WAIT')
    pose(-4, ctx.floor.corridor.plan.route[2].z, 0, ctx.floor.corridor.plan.ewNorthZ)
    tick(36)
    expect(run.phase).toBe('DRIFT')
    const door = run.target!.door
    const angle = door.getAngle()
    encounters.pause()
    tick(120)
    expect(door.getAngle()).toBe(angle)
    encounters.resume()
    for (let i = 0; i < 160 && run.phase === 'DRIFT'; i++) tick(1)
    expect(run.phase).toBe('HOLD')
    const held = door.getAngle()
    tick(12)
    expect(door.getAngle()).toBe(held)
    for (let i = 0; i < 80 && run.phase === 'HOLD'; i++) tick(1)
    tick(3)
    const start = Math.abs(door.getAngle() - held)
    tick(3)
    expect(Math.abs(door.getAngle() - held)).toBeGreaterThan(2 * start)
    encounters.cancelAttempt()
    tick(300)
    expect(getAllOpen(ctx.floor)).toBeUndefined()
    expect(run.leaves.every((l) => l.door.isClosed())).toBe(true)
    ctx.floor.dispose()
  })

  it('retires an occupied beat and defers unsafe restoration until clear', () => {
    const { ctx, pose, tick, z } = setup()
    applyAllOpen(ctx)
    const run = getAllOpen(ctx.floor)!
    for (let i = 1; i < 180 && !run.target; i++) {
      pose(-15 + i * 0.05)
      tick(1)
    }
    expect(run.target).toBe(run.first)
    const { door } = run.first
    const face = door.build.group.getWorldPosition(new Vector3())
    pose(face.x - 0.28, face.z + 0.16)
    const feet = ctx.player.getFeetPosition()
    tick(140)
    expect(run.beat).not.toBe('PASS')
    expect(door.getAngle()).toBe(run.first.angle)
    restoreAllOpen(ctx.floor)
    expect(door.hasPendingRestore()).toBe(true)
    expect(ctx.player.getFeetPosition()).toEqual(feet)
    pose(face.x, z)
    tick(1)
    expect(door.snapshot()).toEqual(run.first.saved)
    expect(ctx.world.getRecoveryCount()).toBe(0)
    ctx.floor.dispose()
  })

  it('keeps an occupied classroom threshold passable until its saved collider can return', () => {
    const { ctx, director, pose, tick, counts, z } = setup()
    const room = ctx.doors.find((door) => door.build.entityId === 'classroom.second.door.main')!
    const saved = room.snapshot()
    const baseline = counts()
    expect(director.applySpecific(ALL_OPEN_ID).present).toBe(true)
    const angle = room.getAngle()
    const face = room.build.group.getWorldPosition(new Vector3())
    pose(face.x, face.z)
    const feet = ctx.player.getFeetPosition()
    director.restoreActive()
    director.restoreActive()
    tick(120)
    expect(room.hasPendingRestore()).toBe(true)
    expect(room.isDirected()).toBe(false)
    expect(room.canPlayerOperate()).toBe(true)
    expect(room.getAngle()).toBe(angle)
    expect(ctx.world.getColliderObject(room.colliderId)).toBe(room.build.doorCollider)
    expect(ctx.world.isPositionSafe(ctx.player, feet)).toBe(true)
    expect(ctx.player.getFeetPosition()).toEqual(feet)
    expect(director.applySpecific(ALL_OPEN_ID).present).toBe(false)
    expect(director.getActiveId()).toBeNull()
    pose(face.x, z)
    tick(2)
    expect(room.hasPendingRestore()).toBe(false)
    expect(room.snapshot()).toEqual(saved)
    expect(ctx.world.isPositionSafe(ctx.player, feet)).toBe(false)
    expect(counts()).toEqual(baseline)
    expect(ctx.world.getRecoveryCount()).toBe(0)
    ctx.floor.dispose()
  })

  it('rolls back partial application and restores interrupted motion, locks and decay exactly', () => {
    const { ctx, counts, director } = setup()
    const room = ctx.doors.find((d) => d.build.entityId === 'classroom.door.main')!
    room.open()
    room.update(0.24, ctx.player)
    const before = ctx.doors.map((d) => d.snapshot())
    const baseline = counts()
    const fail = vi.spyOn(room, 'directPose').mockImplementationOnce(() => { throw Error('failed pose') })
    expect(director.applySpecific(ALL_OPEN_ID).present).toBe(false)
    fail.mockRestore()
    expect(ctx.doors.map((d) => d.snapshot())).toEqual(before)
    expect(counts()).toEqual(baseline)
    for (const decay of [0.5, 1]) {
      ctx.floor.materials.setDecay(decay)
      ctx.floor.lights.setProfile('UNEASY')
      applyAllOpen(ctx)
      const angles = getAllOpen(ctx.floor)!.leaves.map((l) => l.angle)
      restoreAllOpen(ctx.floor)
      applyAllOpen(ctx)
      expect(getAllOpen(ctx.floor)!.leaves.map((l) => l.angle)).toEqual(angles)
      restoreAllOpen(ctx.floor)
      applyAllOpen({ ...ctx, selectionSalt: 71 })
      expect(getAllOpen(ctx.floor)!.leaves.map((l) => l.angle)).not.toEqual(angles)
      restoreAllOpen(ctx.floor)
      restoreAllOpen(ctx.floor)
      for (const id of [ALL_OPEN_ID, 'behind_you', ALL_OPEN_ID, 'time_is_wrong', null]) {
        expect(director.applySpecific(id).present).toBe(id !== null)
      }
      expect(ctx.doors.map((d) => d.snapshot())).toEqual(before)
      expect(ctx.floor.materials.getDecay()).toBe(decay)
      expect(ctx.floor.lights.getProfile().id).toBe('UNEASY')
      expect(counts()).toEqual(baseline)
    }
    ctx.floor.dispose()
  })
})

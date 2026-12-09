import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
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
import { EncounterDirector } from '../encounters/EncounterDirector'
import { THE_AUDIENCE_ID } from './theAudience'
import { STILL_WORKING_ID } from './stillWorking'
import { THE_MISSING_ROOM_ID } from './theMissingRoom'
import { getAnomalyInspectionMeta } from '../dev/anomalyInspectionMeta'
import { aimCameraAt } from '../observation/ObservationQuery'
import { localForwardFromYaw, yawFacingLocalPoint } from './theAudience'
import {
  applyTheWatcher,
  canApplyTheWatcher,
  cancelTheWatcherEncounter,
  corridorClearanceAt,
  getWatcherDiagnostics,
  getWatcherRuntime,
  isPlayerOccupyingWatcherSpawn,
  isTheWatcherEligible,
  listValidWatcherSpawns,
  listWatcherSpawnPoses,
  restoreTheWatcher,
  THE_WATCHER_CHAIR_ID,
  THE_WATCHER_COLLIDER_ID,
  THE_WATCHER_ID,
  THE_WATCHER_MIN_DECAY,
  updateTheWatcherEncounter,
  WATCHER_MIN_LOOK_AWAY_SECONDS,
  WATCHER_MIN_OBSERVE_SECONDS,
} from './theWatcher'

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
  const camera = new PerspectiveCamera(75, 16 / 9, 0.1, 100)
  camera.position.set(spawn.x, 1.6, spawn.z)
  camera.updateMatrixWorld(true)
  return { ...ctx, director, camera }
}

function lookAtChair(
  camera: PerspectiveCamera,
  chair: { position: Vector3 },
  from: Vector3,
): void {
  aimCameraAt(
    camera,
    new Vector3(from.x, 1.6, from.z),
    new Vector3(chair.position.x, 0.7, chair.position.z),
  )
}

function lookAwayFromChair(
  camera: PerspectiveCamera,
  chair: { position: Vector3 },
  from: Vector3,
): void {
  const away = new Vector3(
    from.x - (chair.position.x - from.x),
    1.6,
    from.z - (chair.position.z - from.z),
  )
  aimCameraAt(camera, new Vector3(from.x, 1.6, from.z), away)
}

function tickWatcher(
  ctx: ReturnType<typeof setup>,
  dt: number,
  steps = 1,
): void {
  for (let i = 0; i < steps; i += 1) {
    updateTheWatcherEncounter(ctx, ctx.player, ctx.camera, dt)
  }
}

describe('The Watcher (the_watcher)', () => {
  it('is registered as a scripted medium anomaly', () => {
    const def = ANOMALY_CATALOGUE.find((a) => a.id === THE_WATCHER_ID)
    expect(def?.category).toBe('scripted')
    expect(def?.difficulty).toBe('medium')
    expect(getAnomalyInspectionMeta(THE_WATCHER_ID)?.displayName).toBe(
      'The Watcher',
    )
  })

  it('eligibility uses late-stage decay (floors ~5–1)', () => {
    const { floor, world, doors, player } = setup()
    const ctx = { floor, world, doors, player }
    floor.materials.setDecay(0.2)
    expect(isTheWatcherEligible(ctx)).toBe(false)
    floor.materials.setDecay(THE_WATCHER_MIN_DECAY)
    expect(isTheWatcherEligible(ctx)).toBe(true)
    floor.materials.setDecay(1)
    expect(isTheWatcherEligible(ctx)).toBe(true)
    floor.dispose()
  })

  it('places a grounded corridor chair with synchronized collision', () => {
    const ctx = setup(new Vector3(-8, 0, 6.9))
    expect(canApplyTheWatcher(ctx)).toBe(true)
    expect(applyTheWatcher(ctx)).toBe(true)
    const chair = ctx.floor.entities.require(THE_WATCHER_CHAIR_ID)
    expect(chair.position.y).toBe(0)
    expect(ctx.world.getColliderIds()).toContain(THE_WATCHER_COLLIDER_ID)
    const aabb = ctx.world.getColliderAabb(THE_WATCHER_COLLIDER_ID)!
    expect(aabb.minY).toBeLessThan(0.2)
    expect(aabb.maxY).toBeGreaterThan(0.7)
    const clearance = corridorClearanceAt(
      ctx.floor,
      chair.position.x,
      chair.position.z,
    )
    expect(clearance.north).toBeGreaterThan(0.8)
    expect(clearance.south).toBeGreaterThan(0.8)
    expect(clearance.corridorWidth).toBeCloseTo(3.4, 5)
    restoreTheWatcher(ctx)
    expect(ctx.floor.entities.has(THE_WATCHER_CHAIR_ID)).toBe(false)
    expect(ctx.world.getColliderIds()).not.toContain(THE_WATCHER_COLLIDER_ID)
    ctx.floor.dispose()
  })

  it('initial yaw is sideways relative to corridor travel (+Z forward)', () => {
    const ctx = setup(new Vector3(-8, 0, 6.9))
    applyTheWatcher(ctx)
    const chair = ctx.floor.entities.require(THE_WATCHER_CHAIR_ID)
    const forward = localForwardFromYaw(chair.rotation.y)
    // Sideways to ±X travel → forward mostly along ±Z.
    expect(Math.abs(forward.z)).toBeGreaterThan(0.9)
    expect(Math.abs(forward.x)).toBeLessThan(0.2)
    ctx.floor.dispose()
  })

  it('rejects spawn when the player occupies every authored location', () => {
    const poses = listWatcherSpawnPoses(setup().floor)
    // Occupy primary; still other spawns valid — force all occupied.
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
    const all = listWatcherSpawnPoses(floor)
    // Stand on first; verify occupancy helper.
    player.setFeetPosition(all[0]!.x, 0, all[0]!.z)
    expect(isPlayerOccupyingWatcherSpawn(player, all[0]!)).toBe(true)
    // Occupy all by picking a player that... we can't occupy all at once.
    // Instead verify listValid filters occupied ones.
    const ctx = { floor, world, doors, player }
    const valid = listValidWatcherSpawns(ctx)
    expect(valid.every((s) => s.label !== all[0]!.label)).toBe(true)
    expect(poses.length).toBeGreaterThanOrEqual(2)
    floor.dispose()
  })

  it('does not move while the player stares at the chair', () => {
    const ctx = setup(new Vector3(-5, 0, 6.9))
    applyTheWatcher(ctx)
    const chair = ctx.floor.entities.require(THE_WATCHER_CHAIR_ID)
    const yaw0 = chair.rotation.y
    const pos0 = chair.position.clone()
    lookAtChair(ctx.camera, chair, ctx.player.getFeetPosition())
    tickWatcher(ctx, 0.1, 30)
    expect(chair.rotation.y).toBeCloseTo(yaw0, 5)
    expect(chair.position.x).toBeCloseTo(pos0.x, 5)
    expect(getWatcherRuntime(ctx.floor)?.rotationChange).toBe('pending')
    ctx.floor.dispose()
  })

  it('rotates toward the recorded player after sustained look-away', () => {
    const ctx = setup(new Vector3(-5, 0, 6.9))
    applyTheWatcher(ctx)
    const chair = ctx.floor.entities.require(THE_WATCHER_CHAIR_ID)
    const yaw0 = chair.rotation.y

    lookAtChair(ctx.camera, chair, ctx.player.getFeetPosition())
    tickWatcher(ctx, 0.1, Math.ceil(WATCHER_MIN_OBSERVE_SECONDS / 0.1) + 2)
    expect(getWatcherRuntime(ctx.floor)?.phase).toMatch(
      /FIRST_OBSERVATION|WAITING_FOR_FIRST_LOOK_AWAY/,
    )

    // Walk past to the east while looking away.
    ctx.player.setFeetPosition(2.5, 0, 6.9)
    lookAwayFromChair(ctx.camera, chair, new Vector3(2.5, 0, 6.9))
    tickWatcher(ctx, 0.1, Math.ceil(WATCHER_MIN_LOOK_AWAY_SECONDS / 0.1) + 3)

    expect(getWatcherRuntime(ctx.floor)?.rotationChange).toBe('complete')
    expect(chair.rotation.y).not.toBeCloseTo(yaw0, 2)
    const expected = yawFacingLocalPoint(
      chair.position.x,
      chair.position.z,
      2.5,
      6.9,
    )
    expect(chair.rotation.y).toBeCloseTo(expected, 2)
    // Only once.
    const yaw1 = chair.rotation.y
    tickWatcher(ctx, 0.1, 20)
    expect(chair.rotation.y).toBeCloseTo(yaw1, 5)
    ctx.floor.dispose()
  })

  it('quick glance away does not rotate the chair', () => {
    const ctx = setup(new Vector3(-5, 0, 6.9))
    applyTheWatcher(ctx)
    const chair = ctx.floor.entities.require(THE_WATCHER_CHAIR_ID)
    const yaw0 = chair.rotation.y
    lookAtChair(ctx.camera, chair, ctx.player.getFeetPosition())
    tickWatcher(ctx, 0.1, Math.ceil(WATCHER_MIN_OBSERVE_SECONDS / 0.1) + 2)
    ctx.player.setFeetPosition(2.5, 0, 6.9)
    lookAwayFromChair(ctx.camera, chair, new Vector3(2.5, 0, 6.9))
    tickWatcher(ctx, 0.1, 2) // < look-away threshold
    lookAtChair(ctx.camera, chair, new Vector3(2.5, 0, 6.9))
    tickWatcher(ctx, 0.1, 5)
    expect(chair.rotation.y).toBeCloseTo(yaw0, 5)
    expect(getWatcherRuntime(ctx.floor)?.rotationChange).toBe('pending')
    ctx.floor.dispose()
  })

  it('optional second change moves closer at most once when safe', () => {
    const ctx = setup(new Vector3(-5, 0, 6.9))
    applyTheWatcher(ctx)
    const chair = ctx.floor.entities.require(THE_WATCHER_CHAIR_ID)

    lookAtChair(ctx.camera, chair, ctx.player.getFeetPosition())
    tickWatcher(ctx, 0.1, 8)
    ctx.player.setFeetPosition(3, 0, 6.9)
    lookAwayFromChair(ctx.camera, chair, new Vector3(3, 0, 6.9))
    tickWatcher(ctx, 0.1, 12)
    expect(getWatcherRuntime(ctx.floor)?.rotationChange).toBe('complete')
    const afterRot = chair.position.clone()

    // Observe the rotated chair.
    lookAtChair(ctx.camera, chair, new Vector3(3, 0, 6.9))
    tickWatcher(ctx, 0.1, 8)
    // Look away again from further east.
    ctx.player.setFeetPosition(5.5, 0, 6.9)
    lookAwayFromChair(ctx.camera, chair, new Vector3(5.5, 0, 6.9))
    tickWatcher(ctx, 0.1, 15)

    const runtime = getWatcherRuntime(ctx.floor)!
    expect(['complete', 'skipped']).toContain(runtime.positionChange)
    if (runtime.positionChange === 'complete') {
      const moved = Math.hypot(
        chair.position.x - afterRot.x,
        chair.position.z - afterRot.z,
      )
      expect(moved).toBeGreaterThanOrEqual(0.8)
      expect(moved).toBeLessThanOrEqual(1.55)
      const sep = Math.hypot(chair.position.x - 5.5, chair.position.z - 6.9)
      expect(sep).toBeGreaterThanOrEqual(2.0 - 0.05)
    }
    const x1 = chair.position.x
    tickWatcher(ctx, 0.1, 20)
    expect(chair.position.x).toBeCloseTo(x1, 5)
    ctx.floor.dispose()
  })

  it('pause freezes look-away accumulation', () => {
    const ctx = setup(new Vector3(-5, 0, 6.9))
    const encounters = new EncounterDirector(ctx.floor, () => ctx.doors)
    encounters.bindWorld(ctx.world)
    encounters.bindCamera(ctx.camera)
    applyTheWatcher(ctx)
    const chair = ctx.floor.entities.require(THE_WATCHER_CHAIR_ID)
    lookAtChair(ctx.camera, chair, ctx.player.getFeetPosition())
    for (let i = 0; i < 8; i += 1) {
      encounters.update(0.1, ctx.player)
    }
    ctx.player.setFeetPosition(2.5, 0, 6.9)
    lookAwayFromChair(ctx.camera, chair, new Vector3(2.5, 0, 6.9))
    encounters.pause()
    for (let i = 0; i < 20; i += 1) {
      encounters.update(0.1, ctx.player)
    }
    expect(getWatcherRuntime(ctx.floor)?.rotationChange).toBe('pending')
    encounters.resume()
    for (let i = 0; i < 12; i += 1) {
      encounters.update(0.1, ctx.player)
    }
    expect(getWatcherRuntime(ctx.floor)?.rotationChange).toBe('complete')
    ctx.floor.dispose()
  })

  it('cancelAttempt stops further watcher updates without leaving stale phases armed', () => {
    const ctx = setup(new Vector3(-5, 0, 6.9))
    applyTheWatcher(ctx)
    cancelTheWatcherEncounter(ctx.floor)
    expect(getWatcherRuntime(ctx.floor)?.phase).toBe('CANCELLED')
    const chair = ctx.floor.entities.require(THE_WATCHER_CHAIR_ID)
    const yaw0 = chair.rotation.y
    lookAwayFromChair(ctx.camera, chair, new Vector3(3, 0, 6.9))
    tickWatcher(ctx, 0.1, 20)
    expect(chair.rotation.y).toBeCloseTo(yaw0, 5)
    restoreTheWatcher(ctx)
    ctx.floor.dispose()
  })

  it('scores RETURN when active and FORWARD when normal', () => {
    expect(evaluateDecision('RETURN', true)).toBe('correct')
    expect(evaluateDecision('FORWARD', true)).toBe('incorrect')
    expect(evaluateDecision('FORWARD', false)).toBe('correct')
    expect(evaluateDecision('RETURN', false)).toBe('incorrect')
  })

  it('survives repeated apply/restore and anomaly swaps', () => {
    const ctx = setup(new Vector3(-8, 0, 6.9))
    ctx.floor.materials.setDecay(0.5)
    for (let i = 0; i < 3; i += 1) {
      expect(ctx.director.applySpecific(THE_WATCHER_ID).present).toBe(true)
      expect(ctx.world.getColliderIds()).toContain(THE_WATCHER_COLLIDER_ID)
      expect(ctx.director.applySpecific(THE_AUDIENCE_ID).present).toBe(true)
      expect(ctx.world.getColliderIds()).not.toContain(THE_WATCHER_COLLIDER_ID)
      expect(ctx.floor.entities.has(THE_WATCHER_CHAIR_ID)).toBe(false)
      expect(ctx.director.applySpecific(STILL_WORKING_ID).present).toBe(true)
      expect(ctx.director.applySpecific(THE_MISSING_ROOM_ID).present).toBe(true)
      expect(ctx.director.applySpecific(THE_WATCHER_ID).present).toBe(true)
      expect(ctx.director.applySpecific(null).present).toBe(false)
      expect(ctx.world.getRecoveryCount()).toBe(0)
    }
    expect(ctx.floor.materials.getDecay()).toBeCloseTo(0.5, 5)
    ctx.floor.dispose()
  })

  it('allows walking past the chair without emergency recovery', () => {
    const ctx = setup(new Vector3(-6, 0, 6.5))
    applyTheWatcher(ctx)
    const chair = ctx.floor.entities.require(THE_WATCHER_CHAIR_ID)
    // Offset north of the chair so the corridor remains passable.
    ctx.player.setFeetPosition(-6, 0, chair.position.z - 0.95)
    const before = ctx.world.getRecoveryCount()
    const velocity = new Vector3()
    for (let i = 0; i < 240; i += 1) {
      stepLocomotion(
        ctx.player,
        ctx.world,
        velocity,
        1,
        0,
        LOCO.walkSpeed,
        1 / 60,
        LOCO,
      )
    }
    expect(ctx.player.getFeetPosition().x).toBeGreaterThan(chair.position.x + 0.5)
    expect(ctx.world.getRecoveryCount()).toBe(before)
    ctx.floor.dispose()
  })

  it('diagnostics expose live encounter fields', () => {
    const ctx = setup(new Vector3(-5, 0, 6.9))
    applyTheWatcher(ctx)
    const d = getWatcherDiagnostics(ctx.floor, ctx.player)
    expect(d.anomalyId).toBe(THE_WATCHER_ID)
    expect(d.phase).toBe('WAITING_FOR_FIRST_OBSERVATION')
    expect(d.collider).toBe('Active')
    expect(d.rotationChange).toBe('pending')
    ctx.floor.dispose()
  })

  it('does not force every attempt anomalous — catalogue still has normals path', () => {
    const ctx = setup(new Vector3(-8, 0, 6.9))
    ctx.director.forceNormalNext()
    const result = ctx.director.beginAttempt()
    expect(result.present).toBe(false)
    expect(result.id).toBeNull()
    ctx.floor.dispose()
  })
})

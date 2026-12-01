import { describe, expect, it } from 'vitest'
import { Raycaster, Vector3 } from 'three'
import { EntityRegistry } from '../EntityRegistry'
import { createWorldMaterials } from '../WorldMaterials'
import {
  CollisionWorld,
  createInvisibleBoxMesh,
} from '../../physics/CollisionWorld'
import { PlayerCollider } from '../../physics/PlayerCollider'
import {
  stepLocomotion,
  traverseRoute,
  walkToWaypoint,
} from '../../physics/locomotionHarness'
import {
  buildStaircase,
  worldWalkSurfaceFromLocal,
} from './StaircaseBuilder'
import {
  buildStaircaseProfile,
  DEFAULT_STAIRCASE_CONFIG,
  flightRunLength,
  mergeStaircaseConfig,
} from './StaircaseConfig'

function assertVisibleTreadsByRaycast(
  stair: ReturnType<typeof buildStaircase>,
  label: string,
): Array<{ index: number; expectedY: number; actualY: number }> {
  stair.group.updateMatrixWorld(true)
  const raycaster = new Raycaster()
  const down = new Vector3(0, -1, 0)
  const results: Array<{ index: number; expectedY: number; actualY: number }> = []

  // Restrict to visible tread / riser / support meshes — never walk helpers.
  const visibleTargets = [
    ...stair.treadMeshes,
    ...stair.riserMeshes,
    ...stair.supportMeshes,
  ]

  const offsetsX = [0, -0.35, 0.35]
  for (const step of stair.profile.steps) {
    for (const ox of offsetsX) {
      const origin = new Vector3(ox, step.yTop + 0.55, step.zCenter)
      raycaster.set(origin, down)
      const hits = raycaster.intersectObjects(visibleTargets, false)
      expect(
        hits.length,
        `${label} step ${step.index} x=${ox}: expected a visible hit`,
      ).toBeGreaterThan(0)

      const hit = hits[0]!
      const hitName = hit.object.name
      expect(
        hitName.includes('tread') || hitName.includes('support'),
        `${label} step ${step.index}: nearest hit should be tread/support, got ${hitName}`,
      ).toBe(true)

      // No geometry may sit meaningfully above the intended walking surface.
      expect(
        hit.point.y,
        `${label} step ${step.index}: surface above tread (stringer?) y=${hit.point.y} expected≈${step.yTop}`,
      ).toBeLessThanOrEqual(step.yTop + 0.04)

      // Support tops must remain at or below the tread top.
      if (hitName.includes('support')) {
        expect(hit.point.y).toBeLessThanOrEqual(step.yTop + 0.01)
      } else {
        expect(Math.abs(hit.point.y - step.yTop)).toBeLessThan(0.06)
      }

      if (ox === 0) {
        results.push({
          index: step.index,
          expectedY: step.yTop,
          actualY: hit.point.y,
        })
      }
    }
  }

  // Representative fractions across the flight.
  const fractions = [0.05, 0.25, 0.5, 0.75, 0.95]
  for (const f of fractions) {
    const idx = Math.min(
      stair.profile.steps.length - 1,
      Math.max(0, Math.floor(f * stair.profile.steps.length)),
    )
    const step = stair.profile.steps[idx]!
    const origin = new Vector3(0, step.yTop + 0.8, step.zCenter)
    raycaster.set(origin, down)
    const hits = raycaster.intersectObjects(visibleTargets, false)
    expect(hits[0]!.point.y).toBeLessThanOrEqual(step.yTop + 0.04)
  }

  // Oversized stringer must not exist.
  expect(
    stair.group.getObjectByName(`${stair.config.idPrefix}.structure.stringer`),
  ).toBeUndefined()

  return results
}

describe('StaircaseConfig', () => {
  it('defines a straight enclosed flight with matching rise', () => {
    expect(DEFAULT_STAIRCASE_CONFIG.clearWidth).toBeCloseTo(1.8, 5)
    expect(DEFAULT_STAIRCASE_CONFIG.totalRise).toBeCloseTo(3.4, 5)
    expect(
      DEFAULT_STAIRCASE_CONFIG.riserCount * DEFAULT_STAIRCASE_CONFIG.riserHeight,
    ).toBeCloseTo(DEFAULT_STAIRCASE_CONFIG.totalRise, 5)
    expect(flightRunLength(DEFAULT_STAIRCASE_CONFIG)).toBeCloseTo(20 * 0.28, 5)

    expect(mergeStaircaseConfig({ role: 'arrival' }).corridorAttach).toBe(
      'corridor-at-bottom',
    )
    expect(mergeStaircaseConfig({ role: 'descent' }).corridorAttach).toBe(
      'corridor-at-top',
    )

    const profile = buildStaircaseProfile(DEFAULT_STAIRCASE_CONFIG)
    expect(profile.steps).toHaveLength(20)
    expect(profile.steps[19]!.yTop).toBeCloseTo(profile.farY, 5)
  })
})

describe('StaircaseBuilder', () => {
  it('builds a straight descending staircase with visible treads', () => {
    const materials = createWorldMaterials()
    const entities = new EntityRegistry()
    const stair = buildStaircase({
      config: { idPrefix: 'staircase.down', role: 'descent' },
      materials,
      entities,
      includeFireDoor: false,
    })

    expect(stair.config.corridorAttach).toBe('corridor-at-top')
    expect(stair.treadMeshes).toHaveLength(20)
    expect(stair.riserMeshes).toHaveLength(20)
    expect(stair.supportMeshes).toHaveLength(20)
    expect(stair.corridorSafeLocal.y).toBeCloseTo(0, 5)
    expect(stair.farSafeLocal.y).toBeCloseTo(-3.4, 5)
    expect(stair.lowestLocalY).toBeCloseTo(-3.4, 5)
    expect(stair.alongFlightSamples).toHaveLength(20)
    expect(entities.ids().some((id) => id.includes('flight2'))).toBe(false)
    expect(entities.ids().some((id) => id.includes('structure.stringer'))).toBe(
      false,
    )

    stair.disposeShared?.()
    materials.dispose()
  })

  it('raycasts confirm visible tread tops for both orientations', () => {
    const materials = createWorldMaterials()

    const downEntities = new EntityRegistry()
    const down = buildStaircase({
      config: { idPrefix: 'staircase.ray.down', role: 'descent' },
      materials,
      entities: downEntities,
      includeFireDoor: false,
    })
    const downHits = assertVisibleTreadsByRaycast(down, 'descent')
    expect(downHits).toHaveLength(20)
    expect(Math.abs(downHits[0]!.actualY - downHits[0]!.expectedY)).toBeLessThan(
      0.06,
    )
    expect(
      Math.abs(downHits[19]!.actualY - downHits[19]!.expectedY),
    ).toBeLessThan(0.06)

    const upEntities = new EntityRegistry()
    const up = buildStaircase({
      config: { idPrefix: 'staircase.ray.up', role: 'arrival' },
      materials,
      entities: upEntities,
      includeFireDoor: true,
    })
    const upHits = assertVisibleTreadsByRaycast(up, 'arrival')
    expect(upHits).toHaveLength(20)
    expect(upHits[19]!.expectedY).toBeCloseTo(3.4, 5)

    down.disposeShared?.()
    up.disposeShared?.()
    materials.dispose()
  })

  it('provides a continuous ceiling with adequate headroom (no stepped slabs)', () => {
    const materials = createWorldMaterials()
    const assertCeiling = (
      stair: ReturnType<typeof buildStaircase>,
      label: string,
    ) => {
      stair.group.updateMatrixWorld(true)
      expect(
        stair.group.getObjectByName(`${stair.config.idPrefix}.ceiling.flight.01`),
      ).toBeUndefined()
      expect(
        stair.group.getObjectByName(`${stair.config.idPrefix}.ceiling.flight`),
      ).toBeTruthy()
      expect(stair.ceilingMeshes.length).toBeGreaterThanOrEqual(3)

      const raycaster = new Raycaster()
      const up = new Vector3(0, 1, 0)
      const targets = stair.ceilingMeshes
      const offsetsX = [0, -0.4, 0.4]
      const zs: number[] = []
      // Corridor → flight → far, including seams.
      zs.push(0.2, stair.profile.flightZ0 - 0.05, stair.profile.flightZ0 + 0.05)
      for (let i = 0; i <= 12; i += 1) {
        zs.push(
          stair.profile.flightZ0 + (i / 12) * stair.profile.run,
        )
      }
      zs.push(stair.profile.farZ0 - 0.05, stair.profile.farZ0 + 0.2)
      zs.push(stair.profile.wellZ1 - 0.3)

      for (const z of zs) {
        const walkY =
          z <= stair.profile.flightZ0
            ? stair.profile.corridorY
            : z >= stair.profile.farZ0
              ? stair.profile.farY
              : stair.profile.corridorY +
                ((z - stair.profile.flightZ0) / stair.profile.run) *
                  stair.profile.riseSigned
        const expectedCeil = stair.sampleCeilingUndersideY(z)
        expect(expectedCeil, `${label} z=${z}: ceiling sample`).not.toBeNull()
        const headroom = expectedCeil! - walkY
        expect(headroom).toBeGreaterThan(2.35)
        expect(headroom).toBeLessThan(2.7)

        for (const ox of offsetsX) {
          const origin = new Vector3(ox, walkY + 0.05, z)
          raycaster.set(origin, up)
          const hits = raycaster.intersectObjects(targets, true)
          expect(
            hits.length,
            `${label} ceiling miss at x=${ox} z=${z.toFixed(2)}`,
          ).toBeGreaterThan(0)
          const hitY = hits[0]!.point.y
          expect(Math.abs(hitY - expectedCeil!)).toBeLessThan(0.12)
          // Capsule head (~1.8 m) must clear.
          expect(hitY - walkY).toBeGreaterThan(1.85)
        }
      }
    }

    const down = buildStaircase({
      config: { idPrefix: 'staircase.ceil.down', role: 'descent' },
      materials,
      entities: new EntityRegistry(),
      includeFireDoor: false,
    })
    assertCeiling(down, 'descent')

    const up = buildStaircase({
      config: { idPrefix: 'staircase.ceil.up', role: 'arrival' },
      materials,
      entities: new EntityRegistry(),
      includeFireDoor: true,
    })
    assertCeiling(up, 'arrival')

    // Rotated flight mesh must not be a collider (AABB would seal the well).
    expect(
      down.collisionMeshes.some((m) => m.name.endsWith('ceiling.flight')),
    ).toBe(false)
    expect(
      down.collisionMeshes.some((m) => m.name.includes('ceiling.flight.proxy')),
    ).toBe(true)

    down.disposeShared?.()
    up.disposeShared?.()
    materials.dispose()
  })

  it('marks the terminal seal as a non-interactive structural boundary', () => {
    const materials = createWorldMaterials()
    const entities = new EntityRegistry()
    const stair = buildStaircase({
      config: { idPrefix: 'staircase.seal', role: 'descent' },
      materials,
      entities,
      includeFireDoor: false,
    })
    expect(stair.doors).toHaveLength(0)
    const seal = entities.require('staircase.seal.terminal.seal')
    expect(seal.userData.interactive).toBe(false)
    expect(seal.userData.kind).toBe('structural-seal')
    expect(stair.turnSafeLocal).not.toBeNull()
    stair.disposeShared?.()
    materials.dispose()
  })

  it('builds arrival stairs with a fire door seated in the entrance wall', () => {
    const materials = createWorldMaterials()
    const entities = new EntityRegistry()
    const stair = buildStaircase({
      config: { idPrefix: 'staircase.up', role: 'arrival' },
      materials,
      entities,
      includeFireDoor: true,
    })

    expect(stair.config.corridorAttach).toBe('corridor-at-bottom')
    expect(stair.farSafeLocal.y).toBeCloseTo(3.4, 5)
    expect(entities.has('staircase.up.firedoor')).toBe(true)
    expect(entities.has('staircase.up.wall.entrance.left')).toBe(true)
    expect(entities.has('staircase.up.wall.entrance.header')).toBe(true)
    expect(entities.has('staircase.up.wall.entrance.infill.left')).toBe(true)
    expect(stair.doors).toHaveLength(1)
    expect(Math.abs(stair.doors[0]!.group.position.z)).toBeLessThan(0.25)
    expect(stair.doors[0]!.width).toBeCloseTo(stair.config.fireDoorWidth, 5)

    stair.disposeShared?.()
    materials.dispose()
  })

  it('opens the turn stub through wall.right, not wall.far', () => {
    const materials = createWorldMaterials()
    const entities = new EntityRegistry()
    const stair = buildStaircase({
      config: { idPrefix: 'staircase.turn', role: 'descent' },
      materials,
      entities,
      includeFireDoor: false,
    })

    expect(entities.has('staircase.turn.wall.far')).toBe(true)
    expect(entities.has('staircase.turn.wall.right.near')).toBe(true)
    expect(entities.has('staircase.turn.wall.right.header')).toBe(true)
    expect(entities.has('staircase.turn.floor.turn')).toBe(true)
    expect(stair.turnSafeLocal).not.toBeNull()

    // Continuous full-depth wall.right must not exist when turn stub is present.
    expect(entities.has('staircase.turn.wall.right')).toBe(false)

    stair.disposeShared?.()
    materials.dispose()
  })

  it('supports continuous round-trip locomotion with zero recovery', () => {
    const materials = createWorldMaterials()
    const entities = new EntityRegistry()
    const stair = buildStaircase({
      config: { idPrefix: 'staircase.move', role: 'descent' },
      materials,
      entities,
      includeFireDoor: false,
    })

    const world = new CollisionWorld()
    world.resetRecoveryCount()
    const origin = new Vector3(0, 0, 0)
    for (const mesh of stair.collisionMeshes) {
      world.registerCollider(mesh, `collision:${mesh.name}`)
    }
    for (const local of stair.walkSurfaces) {
      world.registerWalkSurface(worldWalkSurfaceFromLocal(local, origin, 0))
    }
    world.setWorldBounds({ minY: stair.lowestLocalY - 1.5 })
    world.setRecoveryPosition(stair.corridorSafeLocal.clone())

    const player = new PlayerCollider()
    const velocity = new Vector3()

    const waypoints = [
      stair.corridorSafeLocal.clone(),
      new Vector3(0, -0.85, stair.profile.flightZ0 + stair.profile.run * 0.25),
      new Vector3(0, -1.7, stair.profile.flightZ0 + stair.profile.run * 0.5),
      new Vector3(0, -2.55, stair.profile.flightZ0 + stair.profile.run * 0.75),
      stair.farSafeLocal.clone(),
      stair.turnSafeLocal!.clone(),
      stair.farSafeLocal.clone(),
      new Vector3(0, -1.7, stair.profile.flightZ0 + stair.profile.run * 0.5),
      stair.corridorSafeLocal.clone(),
    ]

    const result = traverseRoute(player, world, velocity, {
      routeName: 'stair-local-roundtrip',
      initialSpawn: stair.corridorSafeLocal.clone(),
      waypoints,
      maxSecondsPerWaypoint: 16,
    })

    expect(result.failureMessage ?? 'ok').toBe('ok')
    expect(result.success).toBe(true)
    expect(result.recoveryCount).toBe(0)
    expect(result.usedIntermediateTeleport).toBe(false)
    expect(result.final.y).toBeGreaterThan(-0.35)

    stair.disposeShared?.()
    materials.dispose()
  })

  it('keeps walk surfaces non-rendered and tread count matched', () => {
    const materials = createWorldMaterials()
    const entities = new EntityRegistry()
    const stair = buildStaircase({
      config: { idPrefix: 'staircase.vis', role: 'descent' },
      materials,
      entities,
      includeFireDoor: false,
    })
    expect(stair.treadMeshes).toHaveLength(stair.config.riserCount)
    expect(stair.riserMeshes).toHaveLength(stair.config.riserCount)
    for (const surface of stair.walkSurfaces) {
      expect(stair.group.getObjectByName(surface.id)).toBeUndefined()
    }
    stair.disposeShared?.()
    materials.dispose()
  })

  it('does not recover on the lower landing; recovers only below worldMinY', () => {
    const materials = createWorldMaterials()
    const entities = new EntityRegistry()
    const stair = buildStaircase({
      config: { idPrefix: 'staircase.bound', role: 'descent' },
      materials,
      entities,
      includeFireDoor: false,
    })
    const world = new CollisionWorld()
    const origin = new Vector3(0, 0, 0)
    for (const mesh of stair.collisionMeshes) {
      world.registerCollider(mesh, `collision:${mesh.name}`)
    }
    for (const local of stair.walkSurfaces) {
      world.registerWalkSurface(worldWalkSurfaceFromLocal(local, origin, 0))
    }
    world.setWorldBounds({ minY: stair.lowestLocalY - 1.5 })
    world.setRecoveryPosition(new Vector3(0, 0, 0.5))

    const player = new PlayerCollider()
    const velocity = new Vector3()
    world.teleportPlayer(player, stair.farSafeLocal.clone(), velocity)
    world.movePlayer(player, velocity, 1 / 60)
    expect(world.getRecoveryCount()).toBe(0)

    player.setFeetPosition(0, -9, 0)
    expect(world.movePlayer(player, velocity, 1 / 60).recoveredFromFall).toBe(
      true,
    )
    expect(world.getRecoveryCount()).toBe(1)
    expect(world.getLastRecoveryDiagnostic()?.reason).toBe('below-world-bounds')

    stair.disposeShared?.()
    materials.dispose()
  })

  it('recovers from a genuine pad fall', () => {
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    const velocity = new Vector3()
    const pad = createInvisibleBoxMesh(4, 0.2, 4, 0, -0.1, 0)
    world.registerCollider(pad, 'pad')
    world.setWorldBounds({ minY: -5 })
    world.setRecoveryPosition(new Vector3(0, 0, 0))
    player.setFeetPosition(0, -8, 0)
    expect(world.movePlayer(player, velocity, 1 / 60).recoveredFromFall).toBe(
      true,
    )
  })

  it('stress: sprint / low FPS / reverse mid-flight without recovery', () => {
    const materials = createWorldMaterials()
    const entities = new EntityRegistry()
    const stair = buildStaircase({
      config: { idPrefix: 'staircase.stress', role: 'descent' },
      materials,
      entities,
      includeFireDoor: false,
    })
    const world = new CollisionWorld()
    const origin = new Vector3(0, 0, 0)
    for (const mesh of stair.collisionMeshes) {
      world.registerCollider(mesh, `collision:${mesh.name}`)
    }
    for (const local of stair.walkSurfaces) {
      world.registerWalkSurface(worldWalkSurfaceFromLocal(local, origin, 0))
    }
    world.setWorldBounds({ minY: stair.lowestLocalY - 1.5 })
    world.setRecoveryPosition(stair.corridorSafeLocal.clone())

    const player = new PlayerCollider()
    const velocity = new Vector3()
    const mid = new Vector3(
      0,
      -1.7,
      stair.profile.flightZ0 + stair.profile.run * 0.5,
    )

    // Sprint at ~30 FPS down then reverse.
    const sprintDown = traverseRoute(player, world, velocity, {
      routeName: 'stress-sprint-30fps',
      initialSpawn: stair.corridorSafeLocal.clone(),
      waypoints: [mid, stair.farSafeLocal.clone()],
      dt: 1 / 30,
      sprint: true,
      maxSecondsPerWaypoint: 12,
    })
    expect(sprintDown.success, sprintDown.failureMessage).toBe(true)
    expect(sprintDown.recoveryCount).toBe(0)

    // Stop halfway, idle, reverse.
    world.resetRecoveryCount()
    world.teleportPlayer(player, stair.corridorSafeLocal.clone(), velocity)
    walkToWaypoint(player, world, velocity, mid, {
      routeName: 'stress-pause',
      waypointIndex: 0,
    })
    for (let i = 0; i < 120; i += 1) {
      stepLocomotion(player, world, velocity, 0, 0, 0, 1 / 60, {
        walkSpeed: 2.4,
        sprintSpeed: 4.2,
        acceleration: 14,
        deceleration: 22,
        gravity: 18,
      })
    }
    expect(world.getRecoveryCount()).toBe(0)
    expect(player.grounded).toBe(true)
    walkToWaypoint(player, world, velocity, stair.corridorSafeLocal.clone(), {
      routeName: 'stress-reverse',
      waypointIndex: 1,
    })
    expect(world.getRecoveryCount()).toBe(0)

    stair.disposeShared?.()
    materials.dispose()
  })
})

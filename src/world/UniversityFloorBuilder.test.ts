import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from './UniversityFloorBuilder'
import {
  DEFAULT_FLOOR_CONFIG,
  estimateCorridorWalkLength,
  buildCorridorPlan,
  mergeFloorConfig,
} from './FloorConfig'
import { CollisionWorld } from '../physics/CollisionWorld'
import { PlayerCollider } from '../physics/PlayerCollider'
import { traverseRoute } from '../physics/locomotionHarness'
import { DoorController } from './interaction/DoorController'
import { LIGHTING_PROFILES } from './lighting/LightingProfiles'
import { lookupTextureAsset } from './materials/TextureManifest'

describe('FloorConfig', () => {
  it('exposes a configurable floor indicator label', () => {
    expect(DEFAULT_FLOOR_CONFIG.floorLabel).toBe('8')
    const merged = mergeFloorConfig({ floorLabel: '7', lightingProfile: 'UNEASY' })
    expect(merged.floorLabel).toBe('7')
    expect(merged.lightingProfile).toBe('UNEASY')
    expect(DEFAULT_FLOOR_CONFIG.floorLabel).toBe('8')
  })

  it('targets a spacious corridor width and ~30 m walk', () => {
    expect(DEFAULT_FLOOR_CONFIG.corridorWidth).toBeGreaterThanOrEqual(3.2)
    expect(DEFAULT_FLOOR_CONFIG.corridorWidth).toBeLessThanOrEqual(3.6)
    expect(DEFAULT_FLOOR_CONFIG.ceilingHeight).toBeCloseTo(3.1, 5)
    const plan = buildCorridorPlan(DEFAULT_FLOOR_CONFIG)
    const walk = estimateCorridorWalkLength(plan)
    expect(walk).toBeGreaterThanOrEqual(28)
    expect(walk).toBeLessThanOrEqual(36)
  })
})

describe('UniversityFloorBuilder', () => {
  it('registers unique entity ids across the full floor', () => {
    const floor = buildUniversityFloor()
    const ids = floor.entities.ids()
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain('classroom.door.main')
    expect(ids).toContain('classroom.start.door.main')
    expect(ids).toContain('classroom.start.whiteboard')
    expect(ids).toContain('classroom.second.door.main')
    expect(ids).toContain('classroom.second.whiteboard')
    expect(ids).toContain('floor.sign.main')
    expect(ids).toContain('floor.sign.descent')
    expect(ids).toContain('staircase.arrival.sign')
    expect(ids).toContain('staircase.descent.sign')
    expect(ids).toContain('corridor.noticeboard.01')
    expect(ids).toContain('corridor.bench.01')
    expect(ids).toContain('corridor.clock.01')
    expect(ids).toContain('corridor.bin.01')
    expect(ids).toContain('corridor.extinguisher.01')
    expect(ids).toContain('corridor.light.01')
    expect(ids).toContain('room.locked.01.door')
    expect(ids).toContain('floor.stair.west')
    expect(ids).toContain('floor.stair.east')
    floor.dispose()
  })

  it('builds revised corridor dimensions into the floor', () => {
    const floor = buildUniversityFloor()
    expect(floor.corridor.dimensions.width).toBeCloseTo(3.4, 5)
    expect(floor.corridor.dimensions.walkLengthEstimate).toBeGreaterThanOrEqual(28)
    expect(floor.corridor.dimensions.walkLengthEstimate).toBeLessThanOrEqual(36)
    floor.dispose()
  })

  it('keeps lighting groups addressable and profile-swappable', () => {
    const floor = buildUniversityFloor()
    const groups = floor.lights.getGroupIds()
    expect(groups).toContain('light.ambient')
    expect(groups).toContain('light.corridor')
    expect(groups).toContain('light.corridor.secondary')
    expect(groups).toContain('light.classroom.start')
    expect(groups).toContain('light.classroom.second')
    expect(groups).toContain('light.stair')
    expect(groups).toContain('light.stair.secondary')

    expect(floor.lights.getProfile().id).toBe('NORMAL')
    const normalCorridor = floor.lights.getLightsInGroup('light.corridor')[0]!.intensity

    floor.lights.setProfile('UNEASY')
    expect(floor.lights.getProfile().id).toBe('UNEASY')
    expect(floor.lights.getLightsInGroup('light.corridor')[0]!.intensity).toBeLessThan(
      normalCorridor,
    )
    expect(LIGHTING_PROFILES.UNEASY.groupScales['light.corridor']).toBeLessThan(1)

    floor.lights.setProfile('NIGHTMARE')
    expect(floor.lights.getLightsInGroup('light.corridor.secondary')[0]?.intensity).toBe(0)

    floor.lights.setProfile('NORMAL')
    expect(floor.lights.getLightsInGroup('light.corridor')[0]!.intensity).toBeCloseTo(
      normalCorridor,
      5,
    )

    floor.lights.setGroupEnabled('light.corridor', false)
    expect(floor.lights.getLightsInGroup('light.corridor')[0]?.intensity).toBe(0)

    floor.dispose()
  })

  it('exposes staircase connection anchors for Phase 1.6', () => {
    const floor = buildUniversityFloor()
    expect(floor.stairAnchors).toHaveLength(2)
    const ids = floor.stairAnchors.map((a) => a.id).sort()
    expect(ids).toEqual(['floor.stair.east', 'floor.stair.west'])
    for (const anchor of floor.stairAnchors) {
      expect(anchor.position.length()).toBeGreaterThan(1)
      expect(floor.entities.has(anchor.id)).toBe(true)
    }
    expect(floor.entities.has('floor.stair.arrival')).toBe(true)
    expect(floor.entities.has('floor.stair.descent')).toBe(true)
    expect(floor.staircases.arrival.corridorSafe.x).toBeLessThan(-10)
    expect(floor.staircases.descent.corridorSafe.z).toBeGreaterThan(8)
    expect(floor.staircases.arrival.farSafe.y).toBeCloseTo(3.4, 1)
    expect(floor.staircases.descent.farSafe.y).toBeCloseTo(-3.4, 1)
    expect(floor.lowestValidY).toBeCloseTo(-3.4, 1)
    expect(floor.worldMinY).toBeLessThan(floor.lowestValidY - 1)
    // Opposite ends of the corridor route.
    const dx =
      floor.staircases.arrival.corridorSafe.x -
      floor.staircases.descent.corridorSafe.x
    const dz =
      floor.staircases.arrival.corridorSafe.z -
      floor.staircases.descent.corridorSafe.z
    expect(Math.hypot(dx, dz)).toBeGreaterThan(18)
    floor.dispose()
  })

  it('connects the start classroom safely into the corridor when the door is open', () => {
    const floor = buildUniversityFloor()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)

    const startDoor = floor.doors.find(
      (d) => d.build.entityId === 'classroom.door.main',
    )!
    const door = new DoorController(startDoor.build, world, {
      access: startDoor.access,
    })
    door.open(true)

    const blocked: Vector3[] = []
    for (const sample of floor.routeSamples.toCorridor) {
      if (!world.isPositionSafe(player, sample)) {
        blocked.push(sample.clone())
      }
    }
    expect(blocked).toEqual([])
    floor.dispose()
  })

  it('keeps the main corridor route walkable', () => {
    const floor = buildUniversityFloor()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)

    for (const spec of floor.doors) {
      new DoorController(spec.build, world, {
        access: spec.access,
        locked: spec.locked,
        openAngle: spec.openAngle,
      })
    }

    const blocked: Vector3[] = []
    for (const sample of floor.routeSamples.corridor) {
      if (!world.isPositionSafe(player, sample)) {
        blocked.push(sample.clone())
      }
    }
    expect(blocked).toEqual([])
    floor.dispose()
  })

  it('keeps prop colliders off the corridor centreline', () => {
    const floor = buildUniversityFloor()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)

    for (const spec of floor.doors) {
      new DoorController(spec.build, world, {
        access: spec.access,
        locked: spec.locked,
        openAngle: spec.openAngle,
      })
    }

    const blocked: Vector3[] = []
    for (const sample of floor.routeSamples.corridorClearance) {
      if (!world.isPositionSafe(player, sample)) {
        blocked.push(sample.clone())
      }
    }
    expect(blocked).toEqual([])
    floor.dispose()
  })

  it('allows access into the second classroom when its door is open', () => {
    const floor = buildUniversityFloor()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)

    for (const spec of floor.doors) {
      const controller = new DoorController(spec.build, world, {
        access: spec.access,
        locked: spec.locked,
        openAngle: spec.openAngle,
      })
      if (spec.build.entityId === 'classroom.second.door.main') {
        controller.open(true)
      }
    }

    const blocked: Vector3[] = []
    for (const sample of floor.routeSamples.toSecondClassroom) {
      if (!world.isPositionSafe(player, sample)) {
        blocked.push(sample.clone())
      }
    }
    expect(blocked).toEqual([])
    floor.dispose()
  })

  it('moves a capsule from the corridor through ATA-206 and back out', () => {
    const floor = buildUniversityFloor()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    const velocity = new Vector3()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)

    let secondDoor: DoorController | null = null
    for (const spec of floor.doors) {
      const controller = new DoorController(spec.build, world, {
        access: spec.access,
        locked: spec.locked,
        openAngle: spec.openAngle,
      })
      if (spec.build.entityId === 'classroom.second.door.main') {
        secondDoor = controller
        controller.open(true)
      }
    }
    expect(secondDoor).toBeTruthy()

    const doorX = floor.corridor.openings.secondClassroomDoor.x
    const doorZ = floor.corridor.openings.secondClassroomDoor.z

    // Start in the corridor, north of the doorway.
    player.setFeetPositionFromVector(new Vector3(doorX, 0, doorZ - 1.0))
    expect(world.isPositionSafe(player, player.getFeetPosition())).toBe(true)

    // Push south through the open doorway into the classroom.
    velocity.set(0, 0, 2.8)
    for (let i = 0; i < 150; i += 1) {
      world.movePlayer(player, velocity, 1 / 60)
      velocity.set(0, 0, 2.8)
    }
    const inside = player.getFeetPosition()
    expect(inside.z).toBeGreaterThan(doorZ + 0.6)
    expect(Math.abs(inside.x - doorX)).toBeLessThan(1.0)

    // Return north into the corridor.
    velocity.set(0, 0, -2.8)
    for (let i = 0; i < 150; i += 1) {
      world.movePlayer(player, velocity, 1 / 60)
      velocity.set(0, 0, -2.8)
    }
    const back = player.getFeetPosition()
    expect(back.z).toBeLessThan(doorZ - 0.2)

    floor.dispose()
  })

  it('keeps the open ATA-206 door leaf solid beside the doorway', () => {
    const floor = buildUniversityFloor()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)

    const spec = floor.doors.find(
      (d) => d.build.entityId === 'classroom.second.door.main',
    )!
    const door = new DoorController(spec.build, world, {
      access: 'interactive',
      openAngle: spec.openAngle,
    })
    door.open(true)
    expect(world.getColliderIds()).toContain(door.colliderId)

    const aabb = world.getColliderAabb(door.colliderId)!
    const doorX = floor.corridor.openings.secondClassroomDoor.x
    const doorZ = floor.corridor.openings.secondClassroomDoor.z

    // Doorway centre must stay clear.
    expect(world.isPositionSafe(player, new Vector3(doorX, 0, doorZ))).toBe(true)

    // A sample inside the open leaf AABB (expanded slightly) should be blocked.
    const leafCenter = new Vector3(
      (aabb.minX + aabb.maxX) / 2,
      0,
      (aabb.minZ + aabb.maxZ) / 2,
    )
    expect(world.isPositionSafe(player, leafCenter)).toBe(false)

    floor.dispose()
  })

  it('treats locked doors as non-operable with locked feedback', () => {
    const floor = buildUniversityFloor()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)

    const lockedSpec = floor.doors.find((d) => d.access === 'locked')!
    const door = new DoorController(lockedSpec.build, world, {
      access: 'locked',
      locked: true,
      openAngle: lockedSpec.openAngle,
    })

    expect(door.isLocked()).toBe(true)
    expect(door.canPlayerOperate()).toBe(false)
    expect(door.getInteractionPrompt()).toBe('Locked')
    expect(door.toggle(player)).toBe(false)
    expect(door.isClosed()).toBe(true)
    floor.dispose()
  })

  it('opens and closes interactive doors safely from both sides of the leaf', () => {
    const floor = buildUniversityFloor()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)

    const startSpec = floor.doors.find(
      (d) => d.build.entityId === 'classroom.door.main',
    )!
    const door = new DoorController(startSpec.build, world, {
      access: 'interactive',
    })
    const halfL = floor.startClassroom.config.length / 2
    const inside = new Vector3(0, 0, halfL - 1.0)
    const threshold = new Vector3(0, 0, halfL)
    const outside = new Vector3(0, 0, halfL + 1.2)

    expect(world.isPositionSafe(player, inside)).toBe(true)
    expect(world.isPositionSafe(player, threshold)).toBe(false)

    door.open(true)
    expect(world.isPositionSafe(player, threshold)).toBe(true)
    expect(world.isPositionSafe(player, outside)).toBe(true)

    // Closing while standing in the doorway is refused.
    player.setFeetPositionFromVector(threshold)
    expect(door.close(player)).toBe(false)

    // Closing from the corridor side while clear of the leaf volume succeeds.
    player.setFeetPositionFromVector(outside)
    expect(door.close(player, true)).toBe(true)
    expect(door.isClosed()).toBe(true)
    expect(world.isPositionSafe(player, threshold)).toBe(false)

    // Re-open and close from the classroom side.
    door.open(true)
    player.setFeetPositionFromVector(inside)
    expect(door.close(player, true)).toBe(true)
    expect(door.isClosed()).toBe(true)

    floor.dispose()
  })

  it('restores corridor and classroom entity transforms', () => {
    const floor = buildUniversityFloor()
    const chair = floor.entities.require('classroom.chair.01')
    const board = floor.entities.require('corridor.noticeboard.01')
    const ox = chair.position.x
    const oy = board.position.y
    chair.position.x += 0.55
    board.position.y += 0.25
    floor.entities.reset('classroom.chair.01')
    floor.entities.reset('corridor.noticeboard.01')
    expect(chair.position.x).toBeCloseTo(ox, 5)
    expect(board.position.y).toBeCloseTo(oy, 5)
    floor.dispose()
  })

  it('registers future encounter trigger zones without activating them', () => {
    const floor = buildUniversityFloor()
    expect(floor.triggers.ids().length).toBeGreaterThanOrEqual(5)
    expect(floor.triggers.get('trigger.classroom.second.enter')?.tags).toContain(
      'encounter',
    )
    expect(floor.triggers.get('trigger.stair.west.approach')).toBeTruthy()
    floor.dispose()
  })

  it('mounts key signs against walls clear of the walking centreline', () => {
    const floor = buildUniversityFloor()
    floor.group.updateMatrixWorld(true)
    const planZ = (floor.corridor.openings.classroomDoor.z +
      floor.corridor.openings.secondClassroomDoor.z) / 2

    const floorSign = floor.entities.require('floor.sign.main')
    const floorPos = new Vector3()
    floorSign.getWorldPosition(floorPos)
    // Near the west stair approach on the south wall — not hallway centre.
    expect(floorPos.x).toBeLessThan(-10)
    expect(Math.abs(floorPos.z - planZ)).toBeLessThan(3.5)

    const exitSign = floor.entities.require('corridor.sign.exit.west')
    const exitPos = new Vector3()
    exitSign.getWorldPosition(exitPos)
    expect(exitPos.z).toBeGreaterThan(floor.corridor.openings.classroomDoor.z + 1.5)

    const ata206 = floor.entities.require('corridor.sign.ata206')
    const ataPos = new Vector3()
    ata206.getWorldPosition(ataPos)
    expect(
      Math.abs(ataPos.x - floor.corridor.openings.secondClassroomDoor.x),
    ).toBeGreaterThan(0.5)

    floor.dispose()
  })

  it('labels stairwells A/B with physical direction, EXIT only toward B', () => {
    const floor = buildUniversityFloor()
    const west = floor.entities.require('corridor.sign.exit.west')
    const east = floor.entities.require('corridor.sign.stairs.east')
    const corner = floor.entities.require('corridor.sign.stairs.corner')
    const dirA = floor.entities.require('staircase.arrival.sign.direction')
    const dirB = floor.entities.require('staircase.descent.sign.direction')

    expect(String(west.userData.signText ?? '')).toMatch(/STAIRWELL A/i)
    expect(String(west.userData.signText ?? '')).toMatch(/UPPER/i)
    expect(String(west.userData.signText ?? '')).not.toMatch(/EXIT/i)

    expect(String(east.userData.signText ?? '')).toMatch(/STAIRWELL B/i)
    expect(String(east.userData.signText ?? '')).toMatch(/EXIT/i)
    expect(String(east.userData.signText ?? '')).toMatch(/LOWER/i)

    expect(String(corner.userData.signText ?? '')).toMatch(/STAIRWELL B/i)

    expect(String(dirA.userData.signText ?? '')).toMatch(/STAIRWELL A/i)
    expect(String(dirA.userData.signText ?? '')).toMatch(/UPPER/i)
    expect(String(dirB.userData.signText ?? '')).toMatch(/STAIRWELL B/i)
    expect(String(dirB.userData.signText ?? '')).toMatch(/LOWER/i)

    expect(floor.materials.getVariant()).toBe('PRISTINE')
    expect(lookupTextureAsset('plaster.color')?.path).toContain('PaintedPlaster017')

    floor.dispose()
  })

  it('locks the arrival fire door in prologue and unlocks in loop/dev', () => {
    const floor = buildUniversityFloor({ stairAccessMode: 'prologue' })
    const world = new CollisionWorld()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)

    const fireSpec = floor.doors.find(
      (d) => d.build.entityId === 'staircase.arrival.firedoor',
    )!
    expect(fireSpec.locked).toBe(true)
    const fireDoor = new DoorController(fireSpec.build, world, {
      access: fireSpec.access,
      locked: fireSpec.locked,
      openAngle: fireSpec.openAngle,
    })
    expect(fireDoor.isLocked()).toBe(true)
    expect(fireDoor.canPlayerOperate()).toBe(false)

    floor.applyStairAccessMode('dev')
    expect(
      floor.doors.find((d) => d.build.entityId === 'staircase.arrival.firedoor')
        ?.locked,
    ).toBe(false)

    floor.dispose()
  })

  it('registers the EW east terminal wall (void seal)', () => {
    const floor = buildUniversityFloor()
    expect(floor.entities.has('corridor.wall.ew.east')).toBe(true)
    const plan = buildCorridorPlan(floor.config)
    const wall = floor.entities.require('corridor.wall.ew.east')
    const pos = new Vector3()
    wall.getWorldPosition(pos)
    expect(pos.x).toBeGreaterThan(plan.ewMaxX)
    expect(pos.z).toBeCloseTo((plan.ewNorthZ + plan.ewSouthZ) / 2, 1)
    floor.dispose()
  })

  it('ROUTE 1: staircase B full round trip with turn stub (real locomotion)', () => {
    const floor = buildUniversityFloor({ stairAccessMode: 'dev' })
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    const velocity = new Vector3()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)
    world.resetRecoveryCount()

    const stair = floor.staircases.descent
    expect(stair.turnSafe).not.toBeNull()
    expect(stair.build.treadMeshes).toHaveLength(20)

    const approach = stair.corridorSafe.clone()
    approach.z -= 1.2

    const flight = floor.routeSamples.stairDescentDescent
    const q1 = flight[Math.floor(flight.length * 0.25)]!
    const mid = flight[Math.floor(flight.length * 0.5)]!
    const q3 = flight[Math.floor(flight.length * 0.75)]!

    const result = traverseRoute(player, world, velocity, {
      routeName: 'ROUTE1-stair-B-roundtrip',
      initialSpawn: approach,
      waypoints: [
        stair.corridorSafe.clone(),
        q1.clone(),
        mid.clone(),
        q3.clone(),
        stair.farSafe.clone(),
        stair.turnSafe!.clone(),
        stair.farSafe.clone(),
        mid.clone(),
        stair.corridorSafe.clone(),
      ],
      maxSecondsPerWaypoint: 18,
      horizontalTolerance: 0.25,
      verticalTolerance: 0.2,
    })

    expect(result.failureMessage ?? 'ok').toBe('ok')
    expect(result.success).toBe(true)
    expect(result.waypointsReached).toBe(result.waypointsTotal)
    expect(result.recoveryCount).toBe(0)
    expect(result.usedIntermediateTeleport).toBe(false)
    expect(result.usedActualLocomotion).toBe(true)
    expect(result.minFeetY).toBeLessThan(-3.0)
    expect(result.final.y).toBeGreaterThan(-0.35)

    floor.dispose()
  })

  it('ROUTE 2: staircase A full round trip through open fire door', () => {
    const floor = buildUniversityFloor({ stairAccessMode: 'dev' })
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    const velocity = new Vector3()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)
    world.resetRecoveryCount()

    const fireSpec = floor.doors.find(
      (d) => d.build.entityId === 'staircase.arrival.firedoor',
    )!
    const fireDoor = new DoorController(fireSpec.build, world, {
      access: 'interactive',
      locked: false,
      openAngle: fireSpec.openAngle,
    })

    const stair = floor.staircases.arrival
    const along = floor.routeSamples.stairArrivalDescent
    const mid = along[Math.floor(along.length * 0.5)]!
    const corridorApproach = stair.corridorSafe.clone()
    // Step slightly into the main corridor past the fire-door threshold.
    corridorApproach.x += 1.1

    const result = traverseRoute(player, world, velocity, {
      routeName: 'ROUTE2-stair-A-roundtrip',
      initialSpawn: stair.farSafe.clone(),
      afterSpawn: () => {
        fireDoor.open(true)
      },
      waypoints: [
        mid.clone(),
        stair.corridorSafe.clone(),
        corridorApproach,
        stair.corridorSafe.clone(),
        mid.clone(),
        stair.farSafe.clone(),
        ...(stair.turnSafe ? [stair.turnSafe.clone()] : []),
      ],
      maxSecondsPerWaypoint: 20,
      horizontalTolerance: 0.25,
      verticalTolerance: 0.22,
    })

    expect(result.failureMessage ?? 'ok').toBe('ok')
    expect(result.success).toBe(true)
    expect(result.recoveryCount).toBe(0)
    expect(result.usedIntermediateTeleport).toBe(false)
    expect(result.maxFeetY).toBeGreaterThan(3.0)
    expect(result.final.y).toBeGreaterThan(3.0)

    floor.dispose()
  })

  it('ROUTE 3: full university navigation spawn → corridor → B → return', () => {
    const floor = buildUniversityFloor({ stairAccessMode: 'dev' })
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    const velocity = new Vector3()
    floor.group.updateMatrixWorld(true)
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
    const classroomDoor = doors.find(
      (d) => d.build.entityId === 'classroom.door.main',
    )!

    const corridorSamples = floor.routeSamples.corridor
    const midCorridor =
      corridorSamples[Math.floor(corridorSamples.length * 0.45)] ??
      corridorSamples[0]!
    const stair = floor.staircases.descent
    const flightMid =
      floor.routeSamples.stairDescentDescent[
        Math.floor(floor.routeSamples.stairDescentDescent.length * 0.5)
      ]!

    const result = traverseRoute(player, world, velocity, {
      routeName: 'ROUTE3-university-nav',
      initialSpawn: floor.spawnFeet.clone(),
      afterSpawn: () => {
        classroomDoor.open(true)
      },
      waypoints: [
        ...floor.routeSamples.toCorridor.slice(1),
        midCorridor.clone(),
        new Vector3(stair.corridorSafe.x, 0, floor.staircases.arrival.corridorSafe.z),
        stair.corridorSafe.clone(),
        flightMid.clone(),
        stair.farSafe.clone(),
        flightMid.clone(),
        stair.corridorSafe.clone(),
      ],
      maxSecondsPerWaypoint: 22,
      horizontalTolerance: 0.28,
      verticalTolerance: 0.22,
    })

    expect(result.failureMessage ?? 'ok').toBe('ok')
    expect(result.success).toBe(true)
    expect(result.recoveryCount).toBe(0)
    expect(result.usedIntermediateTeleport).toBe(false)
    expect(result.minFeetY).toBeLessThan(-3.0)

    floor.dispose()
  })

  it('ROUTE 4: EW east terminal wall blocks movement with zero recovery', () => {
    const floor = buildUniversityFloor()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    const velocity = new Vector3()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)
    world.resetRecoveryCount()

    const plan = buildCorridorPlan(floor.config)
    const spawn = new Vector3(
      plan.ewMaxX - 1.6,
      0,
      (plan.ewNorthZ + plan.ewSouthZ) / 2,
    )
    expect(world.isPositionSafe(player, spawn)).toBe(true)

    world.teleportPlayer(player, spawn, velocity)
    // Walk directly toward the former void (+X).
    for (let i = 0; i < 180; i += 1) {
      velocity.set(2.4, 0, 0)
      world.movePlayer(player, velocity, 1 / 60)
    }
    const feet = player.getFeetPosition()
    expect(feet.x).toBeLessThan(plan.ewMaxX + 0.15)
    expect(feet.y).toBeGreaterThan(-0.2)
    expect(world.getRecoveryCount()).toBe(0)
    // Standing contact may report ungrounded for one frame while pressed into a wall.
    expect(Math.abs(feet.y)).toBeLessThan(0.15)

    floor.dispose()
  })

  it('ROUTE 5: prologue fire door blocks A; DEV unlock allows passage', () => {
    const floor = buildUniversityFloor({ stairAccessMode: 'prologue' })
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    const velocity = new Vector3()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)
    world.resetRecoveryCount()

    const fireSpec = floor.doors.find(
      (d) => d.build.entityId === 'staircase.arrival.firedoor',
    )!
    const fireDoor = new DoorController(fireSpec.build, world, {
      access: fireSpec.access,
      locked: fireSpec.locked,
      openAngle: fireSpec.openAngle,
    })
    expect(fireDoor.isLocked()).toBe(true)

    const stair = floor.staircases.arrival
    const outside = stair.corridorSafe.clone()
    outside.x += 1.4
    world.teleportPlayer(player, outside, velocity)

    // Attempt entry while locked — must not reach far landing / deep vestibule.
    for (let i = 0; i < 200; i += 1) {
      const feet = player.getFeetPosition()
      const dx = stair.corridorSafe.x - feet.x
      const dz = stair.corridorSafe.z - feet.z
      velocity.set(dx * 3, 0, dz * 3)
      const speed = Math.hypot(velocity.x, velocity.z)
      if (speed > 2.4) {
        velocity.multiplyScalar(2.4 / speed)
      }
      world.movePlayer(player, velocity, 1 / 60)
    }
    expect(player.getFeetPosition().x).toBeGreaterThan(stair.corridorSafe.x - 0.15)
    expect(world.getRecoveryCount()).toBe(0)

    floor.applyStairAccessMode('dev')
    fireDoor.setAccessMode('interactive')
    fireDoor.unlock()
    fireDoor.open(true)

    const opened = traverseRoute(player, world, velocity, {
      routeName: 'ROUTE5-dev-enter-A',
      initialSpawn: outside,
      waypoints: [stair.corridorSafe.clone()],
      maxSecondsPerWaypoint: 10,
    })
    expect(opened.success, opened.failureMessage).toBe(true)
    expect(opened.recoveryCount).toBe(0)

    floor.dispose()
  })

  it('keeps recovery threshold below the descent lower landing', () => {
    const floor = buildUniversityFloor()
    expect(floor.worldMinY).toBeLessThan(-4.5)
    expect(floor.lowestValidY).toBeCloseTo(-3.4, 1)

    const world = new CollisionWorld()
    const player = new PlayerCollider()
    const velocity = new Vector3()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)
    world.resetRecoveryCount()

    world.teleportPlayer(
      player,
      floor.staircases.descent.farSafe.clone(),
      velocity,
    )
    world.movePlayer(player, velocity, 1 / 60)
    expect(world.getRecoveryCount()).toBe(0)
    expect(player.getFeetPosition().y).toBeGreaterThan(floor.worldMinY)

    // Genuine invalid fall still recovers.
    player.setFeetPosition(0, -12, 0)
    const result = world.movePlayer(player, velocity, 1 / 60)
    expect(result.recoveredFromFall).toBe(true)
    expect(world.getRecoveryCount()).toBe(1)

    floor.dispose()
  })

  it('exposes a clear staircase entrance without threshold barriers', () => {
    const floor = buildUniversityFloor({ stairAccessMode: 'dev' })
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)

    expect(floor.entities.has('floor.stair.west.block')).toBe(false)
    expect(floor.entities.has('floor.stair.east.block')).toBe(false)

    const entrance = floor.staircases.descent.corridorSafe.clone()
    expect(world.isPositionSafe(player, entrance)).toBe(true)

    // Approach from the corridor side of the terminal opening.
    const fromCorridor = entrance.clone()
    fromCorridor.z -= 0.6
    fromCorridor.y = 0
    expect(world.isPositionSafe(player, fromCorridor)).toBe(true)

    floor.dispose()
  })

  it('registers staircase lighting groups and trigger ids', () => {
    const floor = buildUniversityFloor()
    expect(floor.lights.getGroupIds()).toContain('light.stair')
    expect(floor.lights.getGroupIds()).toContain('light.stair.secondary')
    expect(floor.triggers.get('trigger.stair.arrival')).toBeTruthy()
    expect(floor.triggers.get('trigger.stair.return')).toBeUndefined()
    expect(floor.triggers.get('trigger.stair.descent')).toBeTruthy()
    expect(floor.entities.has('staircase.arrival.firedoor')).toBe(true)
    expect(floor.entities.has('staircase.arrival.light.01')).toBe(true)
    expect(floor.entities.has('staircase.descent.light.01')).toBe(true)
    floor.dispose()
  })

  it('supports independent noticeboard content restore and clock baseline time', () => {
    const floor = buildUniversityFloor()
    expect(floor.propApis.noticeboards.length).toBeGreaterThanOrEqual(1)
    const board = floor.propApis.noticeboards[0]
    board.setContent({
      papers: [
        {
          title: 'Temporary Notice',
          body: 'Replacement content\nfor anomaly tests',
        },
      ],
    })
    board.restoreContent()
    expect(floor.entities.has(board.id)).toBe(true)

    expect(floor.propApis.clock).toBeTruthy()
    const clock = floor.propApis.clock!
    expect(clock.getTime()).toEqual({ hours: 23, minutes: 47 })
    const angles = clock.getHandAnglesDegrees()
    expect(angles.minute).toBeCloseTo(282, 0)
    expect(angles.hour).toBeCloseTo(353.5, 0)
    clock.setTime(3, 15)
    expect(clock.getTime()).toEqual({ hours: 3, minutes: 15 })
    clock.restoreTime()
    expect(clock.getTime()).toEqual({ hours: 23, minutes: 47 })

    // Face plane points local +Z; south-wall mount uses yaw π → into corridor.
    const clockObj = floor.entities.require('corridor.clock.01')
    expect(clockObj.rotation.y).toBeCloseTo(Math.PI, 5)
    const face = clockObj.getObjectByName('corridor.clock.01.face')
    expect(face).toBeTruthy()

    floor.dispose()
  })
})

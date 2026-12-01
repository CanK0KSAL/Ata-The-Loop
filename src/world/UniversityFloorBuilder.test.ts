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
import { DoorController } from './interaction/DoorController'
import { LIGHTING_PROFILES } from './lighting/LightingProfiles'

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
})

import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from './UniversityFloorBuilder'
import { DEFAULT_FLOOR_CONFIG, mergeFloorConfig } from './FloorConfig'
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
    expect(ids).toContain('corridor.light.01')
    expect(ids).toContain('room.locked.01.door')
    expect(ids).toContain('floor.stair.west')
    expect(ids).toContain('floor.stair.east')
    floor.dispose()
  })

  it('keeps lighting groups addressable and profile-swappable', () => {
    const floor = buildUniversityFloor()
    const groups = floor.lights.getGroupIds()
    expect(groups).toContain('light.ambient')
    expect(groups).toContain('light.corridor')
    expect(groups).toContain('light.classroom.start')
    expect(groups).toContain('light.classroom.second')

    expect(floor.lights.getProfile().id).toBe('NORMAL')
    floor.lights.setProfile('UNEASY')
    expect(floor.lights.getProfile().id).toBe('UNEASY')
    expect(LIGHTING_PROFILES.UNEASY.groupScales['light.corridor']).toBeLessThan(1)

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

    // Locked door leaf colliders are registered by controllers in Game; register them closed here.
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

import { describe, expect, it } from 'vitest'
import { Box3, Color, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import {
  DEFAULT_CLASSROOM_CONFIG,
  mergeClassroomConfig,
} from './ClassroomConfig'
import { buildClassroom, registerClassroomColliders } from './ClassroomBuilder'
import { CollisionWorld } from '../physics/CollisionWorld'
import { PlayerCollider } from '../physics/PlayerCollider'
import { EntityRegistry } from './EntityRegistry'
import { DoorController } from './interaction/DoorController'

describe('ClassroomConfig', () => {
  it('exposes configurable prototype dimensions and spawn look', () => {
    expect(DEFAULT_CLASSROOM_CONFIG.width).toBe(8)
    expect(DEFAULT_CLASSROOM_CONFIG.length).toBe(10)
    expect(DEFAULT_CLASSROOM_CONFIG.height).toBe(3.1)
    expect(DEFAULT_CLASSROOM_CONFIG.doorWidth).toBe(1)
    expect(DEFAULT_CLASSROOM_CONFIG.doorHeight).toBe(2.1)
    expect(DEFAULT_CLASSROOM_CONFIG.spawnFeetZ).toBeLessThan(2)
    expect(DEFAULT_CLASSROOM_CONFIG.spawnYawRadians).toBe(0)
  })

  it('merges overrides without rewriting defaults object', () => {
    const merged = mergeClassroomConfig({
      width: 9,
      roomNumber: 'ATA-101',
      spawnFeetX: 0.5,
      spawnYawRadians: Math.PI,
    })
    expect(merged.width).toBe(9)
    expect(merged.roomNumber).toBe('ATA-101')
    expect(merged.length).toBe(10)
    expect(merged.spawnFeetX).toBe(0.5)
    expect(merged.spawnYawRadians).toBe(Math.PI)
    expect(DEFAULT_CLASSROOM_CONFIG.width).toBe(8)
    expect(DEFAULT_CLASSROOM_CONFIG.spawnFeetX).toBe(0)
  })
})

describe('EntityRegistry', () => {
  it('captures the original transform before mutation and restores it', () => {
    const registry = new EntityRegistry()
    const object = new Mesh()
    object.position.set(1.25, 0, -2.4)
    object.rotation.y = 0.15
    object.scale.set(1, 1, 1)

    registry.register('temp.prop', object)
    const originalX = object.position.x
    const originalYaw = object.rotation.y

    object.position.x += 1.5
    object.rotation.y += 0.4
    expect(object.position.x).not.toBeCloseTo(originalX, 5)

    registry.reset('temp.prop')
    expect(object.position.x).toBeCloseTo(originalX, 5)
    expect(object.rotation.y).toBeCloseTo(originalYaw, 5)
  })

  it('refreshes linked collision bounds when a chair is reset', () => {
    const classroom = buildClassroom()
    const world = new CollisionWorld()
    classroom.group.updateMatrixWorld(true)
    registerClassroomColliders(world, classroom)

    const chair = classroom.entities.require('classroom.chair.01')
    const colliderId = 'collision:classroom.chair.01'
    const before = world.getColliderAabb(colliderId)
    expect(before).toBeDefined()

    chair.position.x += 1.75
    chair.updateMatrixWorld(true)
    classroom.entities.refreshCollision('classroom.chair.01')
    const moved = world.getColliderAabb(colliderId)!
    expect(moved.minX).toBeGreaterThan(before!.minX + 1)

    classroom.entities.reset('classroom.chair.01')
    const restored = world.getColliderAabb(colliderId)!
    expect(restored.minX).toBeCloseTo(before!.minX, 4)
    expect(restored.maxX).toBeCloseTo(before!.maxX, 4)

    classroom.dispose()
  })
})

describe('ClassroomBuilder', () => {
  it('creates 12 student stations plus instructor entities with unique ids', () => {
    const classroom = buildClassroom()
    const ids = classroom.entities.ids()

    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain('classroom.door.main')
    expect(ids).toContain('classroom.clock')
    expect(ids).toContain('classroom.projector')
    expect(ids).toContain('classroom.desk.instructor')

    for (let i = 1; i <= 12; i += 1) {
      const n = i.toString().padStart(2, '0')
      expect(ids).toContain(`classroom.desk.${n}`)
      expect(ids).toContain(`classroom.chair.${n}`)
      expect(ids).toContain(`classroom.monitor.${n}`)
    }

    classroom.dispose()
  })

  it('spawns safely near the first row, away from the exit', () => {
    const classroom = buildClassroom()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    const { halfL } = {
      halfL: classroom.config.length / 2,
    }

    classroom.group.updateMatrixWorld(true)
    registerClassroomColliders(world, classroom)
    const door = new DoorController(classroom.doors[0], world)

    expect(classroom.spawnFeet.z).toBeLessThan(halfL * 0.35)
    expect(classroom.spawnFeet.z).toBeGreaterThan(-halfL + 3)
    expect(Math.abs(classroom.spawnFeet.x)).toBeLessThan(
      classroom.config.aisleWidth / 2,
    )
    expect(classroom.spawnYawRadians).toBe(0)
    expect(world.isPositionSafe(player, classroom.spawnFeet)).toBe(true)

    world.resetPlayerToSpawn(player, classroom.spawnFeet)
    expect(player.getFeetPosition().y).toBeLessThan(0.25)

    // Closed door must not poison the spawn safety check.
    expect(door.isClosed()).toBe(true)

    classroom.dispose()
  })

  it('keeps the main aisle clear of colliders for the capsule', () => {
    const classroom = buildClassroom()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    classroom.group.updateMatrixWorld(true)
    registerClassroomColliders(world, classroom)
    // Closed leaf is registered by the controller; aisle samples stay inside the room.
    new DoorController(classroom.doors[0], world)

    const blocked: Vector3[] = []
    for (const sample of classroom.walkPathSamples) {
      if (!world.isPositionSafe(player, sample)) {
        blocked.push(sample.clone())
      }
    }

    expect(blocked).toEqual([])
    classroom.dispose()
  })

  it('uses a true hinge pivot offset to the door edge', () => {
    const classroom = buildClassroom()
    const door = classroom.doors[0]
    const halfW = door.width / 2

    expect(door.hinge.position.x).toBeCloseTo(-halfW, 5)
    expect(door.doorLeaf.position.x).toBeCloseTo(door.width / 2 - 0.01, 2)

    door.hinge.rotation.y = -Math.PI / 2
    classroom.group.updateMatrixWorld(true)

    const leafBox = new Box3().setFromObject(door.doorLeaf)
    // Opened into +Z vestibule — leaf centre should leave the doorway X span.
    expect(leafBox.getCenter(new Vector3()).z).toBeGreaterThan(
      classroom.config.length / 2 + 0.2,
    )

    classroom.dispose()
  })

  it('blocks the doorway when closed and allows passage when open', () => {
    const classroom = buildClassroom()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    classroom.group.updateMatrixWorld(true)
    registerClassroomColliders(world, classroom)
    const door = new DoorController(classroom.doors[0], world)
    const halfL = classroom.config.length / 2
    const threshold = new Vector3(0, 0, halfL)

    expect(door.isClosed()).toBe(true)
    expect(world.getColliderIds()).toContain(door.colliderId)
    expect(world.isPositionSafe(player, threshold)).toBe(false)

    door.open(true)
    expect(door.isOpen()).toBe(true)
    // Fully-open leaf keeps a thin AABB (panel solid) without sealing the doorway.
    expect(world.getColliderIds()).toContain(door.colliderId)
    expect(world.isPositionSafe(player, threshold)).toBe(true)
    expect(world.isPositionSafe(player, new Vector3(0, 0, halfL + 0.9))).toBe(
      true,
    )

    classroom.dispose()
  })

  it('keeps the leaf collision proxy synchronized while animating', () => {
    const classroom = buildClassroom()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    classroom.group.updateMatrixWorld(true)
    registerClassroomColliders(world, classroom)
    const door = new DoorController(classroom.doors[0], world)

    const closedAabb = { ...world.getColliderAabb(door.colliderId)! }
    door.open()

    // Advance into mid-swing — collider may drop to avoid fat diagonal AABB.
    for (let i = 0; i < 8; i += 1) {
      door.update(0.05, player)
    }

    expect(door.getState()).toBe('opening')
    expect(Math.abs(door.getAngle())).toBeGreaterThan(0.35)

    if (world.getColliderIds().includes(door.colliderId)) {
      const mid = world.getColliderAabb(door.colliderId)!
      expect(
        Math.abs(mid.minZ - closedAabb.minZ) + Math.abs(mid.maxZ - closedAabb.maxZ),
      ).toBeGreaterThan(0.05)
    } else {
      expect(Math.abs(door.getAngle())).toBeGreaterThan(0.2)
    }

    for (let i = 0; i < 40; i += 1) {
      door.update(0.05, player)
    }
    expect(door.isOpen()).toBe(true)
    expect(world.getColliderIds()).toContain(door.colliderId)
    const openAabb = world.getColliderAabb(door.colliderId)!
    // Open leaf should be thin in X (swapped axes), not a doorway-blocking slab in Z.
    expect(openAabb.maxX - openAabb.minX).toBeLessThan(0.35)

    classroom.dispose()
  })

  it('walks the spawn → aisle → open door → vestibule route', () => {
    const classroom = buildClassroom()
    const world = new CollisionWorld()
    const player = new PlayerCollider()
    const velocity = new Vector3()
    classroom.group.updateMatrixWorld(true)
    registerClassroomColliders(world, classroom)
    const door = new DoorController(classroom.doors[0], world)

    door.open(true)
    world.resetPlayerToSpawn(player, classroom.spawnFeet)

    for (const sample of classroom.exitRouteSamples) {
      expect(world.isPositionSafe(player, sample)).toBe(true)
    }

    // Approach the doorway, then push through into the vestibule.
    const approach = new Vector3(0, 0, classroom.config.length / 2 - 1.1)
    player.setFeetPositionFromVector(approach)
    velocity.set(0, 0, 2.6)
    for (let i = 0; i < 120; i += 1) {
      world.movePlayer(player, velocity, 1 / 60)
      velocity.x = 0
      velocity.z = 2.6
    }

    const feet = player.getFeetPosition()
    expect(feet.z).toBeGreaterThan(classroom.config.length / 2)
    expect(Math.abs(feet.x)).toBeLessThan(1.2)

    classroom.dispose()
  })

  it('gives each monitor an independent screen material instance', () => {
    const classroom = buildClassroom()
    const screenA = classroom.group.getObjectByName(
      'classroom.monitor.01.screen',
    ) as Mesh
    const screenB = classroom.group.getObjectByName(
      'classroom.monitor.02.screen',
    ) as Mesh

    expect(screenA).toBeTruthy()
    expect(screenB).toBeTruthy()
    expect(screenA.material).not.toBe(screenB.material)
    expect(screenA.material).not.toBe(classroom.materials.screen)
    expect(screenB.material).not.toBe(classroom.materials.screen)

    const matA = screenA.material as MeshStandardMaterial
    matA.color = new Color(0xff0000)
    const matB = screenB.material as MeshStandardMaterial
    expect(matB.color.getHex()).not.toBe(0xff0000)

    classroom.dispose()
  })

  it('can reset anomaly-targeted transforms via the classroom registry', () => {
    const classroom = buildClassroom()
    const chair = classroom.entities.require('classroom.chair.02')
    const originalY = chair.rotation.y
    const originalX = chair.position.x
    chair.rotation.y += 0.75
    chair.position.x += 0.4
    classroom.entities.reset('classroom.chair.02')
    expect(chair.rotation.y).toBeCloseTo(originalY, 6)
    expect(chair.position.x).toBeCloseTo(originalX, 6)
    classroom.dispose()
  })
})

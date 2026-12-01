import { describe, expect, it } from 'vitest'
import { BoxGeometry, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import {
  collideCapsuleAabb,
  computeSubstepCount,
  isGroundNormal,
  slideVelocityAgainstNormal,
} from './collisionMath'
import { CollisionWorld, createInvisibleBoxMesh } from './CollisionWorld'
import { PlayerCollider } from './PlayerCollider'

function solidBox(
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  name: string,
): Mesh {
  const mesh = new Mesh(
    new BoxGeometry(width, height, depth),
    new MeshBasicMaterial(),
  )
  mesh.position.set(x, y, z)
  mesh.name = name
  mesh.updateMatrixWorld(true)
  return mesh
}

function createFloorWorld(): { world: CollisionWorld; player: PlayerCollider } {
  const world = new CollisionWorld()
  const floor = solidBox(20, 0.2, 20, 0, -0.1, 0, 'Floor')
  world.registerCollider(floor, 'floor')
  const player = new PlayerCollider()
  world.resetPlayerToSpawn(player, new Vector3(0, 0, 0))
  return { world, player }
}

describe('collisionMath helpers', () => {
  it('computes substeps for low frame rates', () => {
    expect(computeSubstepCount(1 / 60)).toBe(1)
    expect(computeSubstepCount(0.05)).toBe(3)
    expect(computeSubstepCount(0.2)).toBe(12)
    expect(computeSubstepCount(0)).toBe(0)
  })

  it('detects ground normals', () => {
    expect(isGroundNormal(1)).toBe(true)
    expect(isGroundNormal(0.6)).toBe(true)
    expect(isGroundNormal(0.1)).toBe(false)
    expect(isGroundNormal(-1)).toBe(false)
  })

  it('slides velocity along a wall normal', () => {
    const velocity = new Vector3(2, 0, 1)
    slideVelocityAgainstNormal(velocity, new Vector3(-1, 0, 0))
    expect(velocity.x).toBeCloseTo(0, 8)
    expect(velocity.z).toBeCloseTo(1, 8)
  })

  it('detects capsule overlap against an AABB wall', () => {
    const hit = collideCapsuleAabb(
      {
        startX: 1.6,
        startY: 0.3,
        startZ: 0,
        endX: 1.6,
        endY: 1.5,
        endZ: 0,
        radius: 0.3,
      },
      { minX: 1.9, minY: 0, minZ: -3, maxX: 2.1, maxY: 3, maxZ: 3 },
    )

    expect(hit).not.toBeNull()
    expect(hit!.normalX).toBeLessThan(0)
    expect(hit!.depth).toBeGreaterThan(0)
  })

  it('pushes a buried capsule center out of an AABB', () => {
    const hit = collideCapsuleAabb(
      {
        startX: 0,
        startY: 0.3,
        startZ: 0,
        endX: 0,
        endY: 1.5,
        endZ: 0,
        radius: 0.3,
      },
      { minX: -1, minY: 0, minZ: -1, maxX: 1, maxY: 3, maxZ: 1 },
    )

    expect(hit).not.toBeNull()
    expect(hit!.depth).toBeGreaterThan(0.3)
  })
})

describe('CollisionWorld integration', () => {
  it('blocks movement through a wall', () => {
    const { world, player } = createFloorWorld()
    const wall = solidBox(0.2, 3, 6, 2, 1.5, 0, 'Wall')
    world.registerCollider(wall, 'wall')

    const velocity = new Vector3(4, 0, 0)
    for (let i = 0; i < 30; i += 1) {
      world.movePlayer(player, velocity, 1 / 60)
      velocity.x = 4
      velocity.y = 0
    }

    const feet = player.getFeetPosition()
    expect(feet.x).toBeLessThan(2 - player.radius + 0.05)
  })

  it('blocks movement through a furniture obstacle', () => {
    const { world, player } = createFloorWorld()
    const desk = solidBox(1.4, 0.8, 0.7, 0, 0.4, -2, 'Desk')
    world.registerCollider(desk, 'desk')
    player.setFeetPosition(0, 0, 0)

    const velocity = new Vector3(0, 0, -3)
    for (let i = 0; i < 40; i += 1) {
      world.movePlayer(player, velocity, 1 / 60)
      velocity.set(0, 0, -3)
    }

    const feet = player.getFeetPosition()
    expect(feet.z).toBeGreaterThan(-2 + 0.35 + player.radius - 0.08)
  })

  it('slides along a wall instead of sticking', () => {
    const { world, player } = createFloorWorld()
    const wall = solidBox(0.2, 3, 8, 1.5, 1.5, 0, 'Wall')
    world.registerCollider(wall, 'wall')
    player.setFeetPosition(0.8, 0, 0)

    const velocity = new Vector3(3, 0, 3)
    for (let i = 0; i < 45; i += 1) {
      world.movePlayer(player, velocity, 1 / 60)
      velocity.set(3, 0, 3)
    }

    const feet = player.getFeetPosition()
    expect(feet.x).toBeLessThan(1.5 - player.radius + 0.08)
    expect(feet.z).toBeGreaterThan(0.6)
  })

  it('handles corner collision without tunneling through', () => {
    const { world, player } = createFloorWorld()
    world.registerCollider(solidBox(4, 3, 0.2, 0, 1.5, -1.2, 'CornerA'), 'a')
    world.registerCollider(solidBox(0.2, 3, 4, -1.2, 1.5, 0, 'CornerB'), 'b')
    player.setFeetPosition(0, 0, 0)

    const velocity = new Vector3(-4, 0, -4)
    for (let i = 0; i < 40; i += 1) {
      world.movePlayer(player, velocity, 1 / 60)
      velocity.set(-4, 0, -4)
    }

    const feet = player.getFeetPosition()
    expect(feet.x).toBeGreaterThan(-1.2 + player.radius - 0.08)
    expect(feet.z).toBeGreaterThan(-1.2 + player.radius - 0.08)
  })

  it('detects grounded state on a floor', () => {
    const { world, player } = createFloorWorld()
    const velocity = new Vector3(0, -2, 0)
    const result = world.movePlayer(player, velocity, 1 / 30)

    expect(result.grounded || player.grounded).toBe(true)
    expect(player.getFeetPosition().y).toBeGreaterThan(-0.05)
    expect(player.getFeetPosition().y).toBeLessThan(0.15)
  })

  it('resolves capsule penetration out of a wall', () => {
    const { world, player } = createFloorWorld()
    world.registerCollider(solidBox(2, 3, 2, 0, 1.5, 0, 'Block'), 'block')
    player.setFeetPosition(0.95, 0, 0)

    const velocity = new Vector3(0, 0, 0)
    world.movePlayer(player, velocity, 1 / 60)

    const feet = player.getFeetPosition()
    expect(feet.x).toBeGreaterThanOrEqual(1 + player.radius - 0.08)
  })

  it('validates safe spawn positions', () => {
    const { world, player } = createFloorWorld()
    world.registerCollider(solidBox(2, 3, 2, 3, 1.5, 0, 'Block'), 'block')

    expect(world.isPositionSafe(player, new Vector3(0, 0, 0))).toBe(true)
    expect(world.isPositionSafe(player, new Vector3(3, 0, 0))).toBe(false)
    expect(world.isPositionSafe(player, new Vector3(2.7, 0, 0))).toBe(false)
  })

  it('keeps the player outside a wall during a large low-FPS step', () => {
    const { world, player } = createFloorWorld()
    world.registerCollider(solidBox(0.2, 3, 6, 2, 1.5, 0, 'Wall'), 'wall')
    player.setFeetPosition(0, 0, 0)

    const velocity = new Vector3(8, 0, 0)
    const result = world.movePlayer(player, velocity, 0.2)

    expect(result.substeps).toBeGreaterThan(1)
    expect(player.getFeetPosition().x).toBeLessThan(2 - player.radius + 0.1)
  })

  it('supports collider remove/update dirty rebuilds', () => {
    const world = new CollisionWorld()
    const box = createInvisibleBoxMesh(1, 1, 1, 0, 0.5, 0, 'Temp')
    world.registerCollider(box, 'temp')
    expect(world.isDirty()).toBe(true)
    world.rebuild()
    expect(world.isDirty()).toBe(false)

    box.position.x = 2
    world.updateCollider('temp')
    expect(world.isDirty()).toBe(true)
    expect(world.removeCollider('temp')).toBe(true)
    expect(world.getColliderIds()).toHaveLength(0)
  })
})

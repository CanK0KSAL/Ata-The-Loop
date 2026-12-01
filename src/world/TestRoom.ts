import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  Vector3,
  type Material,
  type Object3D,
} from 'three'
import type { CollisionWorld } from '../physics/CollisionWorld'

/** Shared temporary room metrics for rendering and collision registration. */
export const TEST_ROOM = {
  width: 16,
  depth: 16,
  height: 3.2,
  wallThickness: 0.15,
} as const

export const TEST_ROOM_SPAWN = new Vector3(0, 0, 3)

export interface TestRoomBuild {
  group: Group
  /** Meshes that should be registered with CollisionWorld. */
  collisionMeshes: Object3D[]
  spawnFeet: Vector3
}

/**
 * Temporary sealed indoor box used to validate rendering, locomotion,
 * and collision before the real ATA building map exists.
 */
export function createTestRoom(): TestRoomBuild {
  const group = new Group()
  group.name = 'TestRoom'

  const floorMaterial = createNeutralMaterial(0x6e6a64)
  const ceilingMaterial = createNeutralMaterial(0xb8b4ac)
  const wallMaterial = createNeutralMaterial(0x8f8a82)
  const propMaterial = createNeutralMaterial(0x5c5852)
  const deskMaterial = createNeutralMaterial(0x8a735a)
  const accentMaterial = createNeutralMaterial(0x6d7c8c)

  const collisionMeshes: Object3D[] = []

  const floor = createFloor(floorMaterial)
  const ceiling = createCeiling(ceilingMaterial)
  const walls = createWalls(wallMaterial)
  group.add(floor, ceiling, ...walls)
  collisionMeshes.push(floor, ceiling, ...walls)

  const pillars = createPillars(propMaterial)
  group.add(...pillars)
  collisionMeshes.push(...pillars)

  const desk = createDesk(deskMaterial)
  group.add(desk)
  collisionMeshes.push(desk)

  const passage = createNarrowPassage(wallMaterial)
  group.add(...passage)
  collisionMeshes.push(...passage)

  const cornerWalls = createInteriorCorner(wallMaterial)
  group.add(...cornerWalls)
  collisionMeshes.push(...cornerWalls)

  const platform = createRaisedPlatform(accentMaterial)
  group.add(platform)
  collisionMeshes.push(platform)

  group.add(...createInteriorLights())

  return {
    group,
    collisionMeshes,
    spawnFeet: TEST_ROOM_SPAWN.clone(),
  }
}

/** Register every solid test-room mesh with the reusable collision world. */
export function registerTestRoomColliders(
  world: CollisionWorld,
  room: TestRoomBuild,
): string[] {
  const ids: string[] = []
  for (const mesh of room.collisionMeshes) {
    ids.push(world.registerCollider(mesh, `test-room:${mesh.name}`))
  }
  return ids
}

function createNeutralMaterial(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    roughness: 0.85,
    metalness: 0.05,
  })
}

function createFloor(material: Material): Mesh {
  const floor = new Mesh(
    new BoxGeometry(TEST_ROOM.width, TEST_ROOM.wallThickness, TEST_ROOM.depth),
    material,
  )
  floor.position.y = -TEST_ROOM.wallThickness / 2
  floor.name = 'Floor'
  return floor
}

function createCeiling(material: Material): Mesh {
  const ceiling = new Mesh(
    new BoxGeometry(TEST_ROOM.width, TEST_ROOM.wallThickness, TEST_ROOM.depth),
    material,
  )
  ceiling.position.y = TEST_ROOM.height + TEST_ROOM.wallThickness / 2
  ceiling.name = 'Ceiling'
  return ceiling
}

function createWalls(material: Material): Mesh[] {
  const halfWidth = TEST_ROOM.width / 2
  const halfDepth = TEST_ROOM.depth / 2
  const wallCenterY = TEST_ROOM.height / 2

  const north = new Mesh(
    new BoxGeometry(TEST_ROOM.width, TEST_ROOM.height, TEST_ROOM.wallThickness),
    material,
  )
  north.position.set(0, wallCenterY, -halfDepth)
  north.name = 'WallNorth'

  const south = new Mesh(
    new BoxGeometry(TEST_ROOM.width, TEST_ROOM.height, TEST_ROOM.wallThickness),
    material,
  )
  south.position.set(0, wallCenterY, halfDepth)
  south.name = 'WallSouth'

  const east = new Mesh(
    new BoxGeometry(TEST_ROOM.wallThickness, TEST_ROOM.height, TEST_ROOM.depth),
    material,
  )
  east.position.set(halfWidth, wallCenterY, 0)
  east.name = 'WallEast'

  const west = new Mesh(
    new BoxGeometry(TEST_ROOM.wallThickness, TEST_ROOM.height, TEST_ROOM.depth),
    material,
  )
  west.position.set(-halfWidth, wallCenterY, 0)
  west.name = 'WallWest'

  return [north, south, east, west]
}

function createPillars(material: Material): Mesh[] {
  const positions: Array<[number, number, string]> = [
    [-5, -5, 'PillarSW'],
    [-5, 5, 'PillarNW'],
    [5, -5, 'PillarSE'],
    [5, 5, 'PillarNE'],
  ]

  return positions.map(([x, z, name]) => {
    const pillar = new Mesh(
      new CylinderGeometry(0.28, 0.32, 2.6, 12),
      material,
    )
    pillar.position.set(x, 1.3, z)
    pillar.name = name
    return pillar
  })
}

function createDesk(material: Material): Mesh {
  const desk = new Mesh(new BoxGeometry(1.6, 0.75, 0.8), material)
  desk.position.set(-3.2, 0.375, -1.5)
  desk.name = 'Desk'
  return desk
}

/** Two walls forming a ~0.85 m gap the capsule can squeeze through. */
function createNarrowPassage(material: Material): Mesh[] {
  const left = new Mesh(new BoxGeometry(2.6, 2.4, 0.25), material)
  left.position.set(3.0, 1.2, 0.55)
  left.name = 'PassageLeft'

  const right = new Mesh(new BoxGeometry(2.6, 2.4, 0.25), material)
  right.position.set(3.0, 1.2, -0.55)
  right.name = 'PassageRight'

  return [left, right]
}

/** Interior L-shaped corner for slide / corner tests. */
function createInteriorCorner(material: Material): Mesh[] {
  const wingA = new Mesh(new BoxGeometry(3.2, 2.6, 0.25), material)
  wingA.position.set(-5.5, 1.3, 1.5)
  wingA.name = 'CornerWingA'

  const wingB = new Mesh(new BoxGeometry(0.25, 2.6, 3.2), material)
  wingB.position.set(-4.0, 1.3, 0.0)
  wingB.name = 'CornerWingB'

  return [wingA, wingB]
}

function createRaisedPlatform(material: Material): Mesh {
  const platform = new Mesh(new BoxGeometry(2.4, 0.28, 2.4), material)
  platform.position.set(4.5, 0.14, 4.5)
  platform.name = 'RaisedPlatform'
  return platform
}

function createInteriorLights(): PointLight[] {
  const main = new PointLight(0xfff2dd, 110, 22, 2)
  main.position.set(0, TEST_ROOM.height - 0.25, 0)
  main.name = 'CeilingLight'

  const fillA = new PointLight(0xdde4f0, 35, 14, 2)
  fillA.position.set(-4, 2.4, 3)
  fillA.name = 'FillLightA'

  const fillB = new PointLight(0xffe8d2, 30, 14, 2)
  fillB.position.set(4, 2.4, -3)
  fillB.name = 'FillLightB'

  return [main, fillA, fillB]
}

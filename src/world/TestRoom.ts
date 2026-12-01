import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  type Material,
} from 'three'

const ROOM_WIDTH = 8
const ROOM_DEPTH = 8
const ROOM_HEIGHT = 3
const WALL_THICKNESS = 0.15

/**
 * Temporary sealed indoor box used to validate rendering, lighting,
 * and first-person framing before the real ATA building map exists.
 */
export function createTestRoom(): Group {
  const room = new Group()
  room.name = 'TestRoom'

  const floorMaterial = createNeutralMaterial(0x6e6a64)
  const ceilingMaterial = createNeutralMaterial(0xb8b4ac)
  const wallMaterial = createNeutralMaterial(0x8f8a82)

  room.add(createFloor(floorMaterial))
  room.add(createCeiling(ceilingMaterial))
  room.add(...createWalls(wallMaterial))
  room.add(...createInteriorLights())

  return room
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
    new BoxGeometry(ROOM_WIDTH, WALL_THICKNESS, ROOM_DEPTH),
    material,
  )
  floor.position.y = -WALL_THICKNESS / 2
  floor.name = 'Floor'
  return floor
}

function createCeiling(material: Material): Mesh {
  const ceiling = new Mesh(
    new BoxGeometry(ROOM_WIDTH, WALL_THICKNESS, ROOM_DEPTH),
    material,
  )
  ceiling.position.y = ROOM_HEIGHT + WALL_THICKNESS / 2
  ceiling.name = 'Ceiling'
  return ceiling
}

function createWalls(material: Material): Mesh[] {
  const halfWidth = ROOM_WIDTH / 2
  const halfDepth = ROOM_DEPTH / 2
  const wallCenterY = ROOM_HEIGHT / 2

  const north = new Mesh(
    new BoxGeometry(ROOM_WIDTH, ROOM_HEIGHT, WALL_THICKNESS),
    material,
  )
  north.position.set(0, wallCenterY, -halfDepth)
  north.name = 'WallNorth'

  const south = new Mesh(
    new BoxGeometry(ROOM_WIDTH, ROOM_HEIGHT, WALL_THICKNESS),
    material,
  )
  south.position.set(0, wallCenterY, halfDepth)
  south.name = 'WallSouth'

  const east = new Mesh(
    new BoxGeometry(WALL_THICKNESS, ROOM_HEIGHT, ROOM_DEPTH),
    material,
  )
  east.position.set(halfWidth, wallCenterY, 0)
  east.name = 'WallEast'

  const west = new Mesh(
    new BoxGeometry(WALL_THICKNESS, ROOM_HEIGHT, ROOM_DEPTH),
    material,
  )
  west.position.set(-halfWidth, wallCenterY, 0)
  west.name = 'WallWest'

  return [north, south, east, west]
}

function createInteriorLights(): PointLight[] {
  // Intensities use Three.js physically based units (candela).
  const main = new PointLight(0xfff2dd, 80, 16, 2)
  main.position.set(0, ROOM_HEIGHT - 0.2, 0)
  main.name = 'CeilingLight'

  const fill = new PointLight(0xdde4f0, 25, 12, 2)
  fill.position.set(-2.2, 2.2, 1.5)
  fill.name = 'FillLight'

  return [main, fill]
}

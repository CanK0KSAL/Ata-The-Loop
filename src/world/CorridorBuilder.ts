import {
  BoxGeometry,
  Group,
  Mesh,
  PointLight,
  Vector3,
  type Light,
  type Object3D,
} from 'three'
import type { CorridorPlan, FloorConfig } from './FloorConfig'
import type { EntityRegistry } from './EntityRegistry'
import type { WorldMaterialLibrary } from './WorldMaterials'
import { buildWallSegments } from './architecture/WallBuilder'
import {
  createClassroomDoor,
  type DoorBuild,
} from './architecture/DoorFactory'
import {
  createCorridorBench,
  createDirectionalSign,
  createFloorIndicator,
  createInfoPlaque,
  createNoticeboard,
  createWallSwitch,
} from './props/CorridorProps'

export interface CorridorBuild {
  group: Group
  doors: DoorBuild[]
  lockedDoorIds: string[]
  collisionMeshes: Object3D[]
  walkSamples: Vector3[]
  stairAnchors: { id: string; position: Vector3 }[]
  openings: {
    classroomDoor: { x: number; z: number }
    secondClassroomDoor: { x: number; z: number }
  }
}

export interface CorridorBuildOptions {
  config: FloorConfig
  plan: CorridorPlan
  materials: WorldMaterialLibrary
  entities: EntityRegistry
  onLightCreated?: (info: {
    groupId: string
    light: Light
    baseIntensity: number
  }) => void
}

/**
 * L-shaped university corridor attached flush to the start classroom south face.
 */
export function buildCorridor(options: CorridorBuildOptions): CorridorBuild {
  const { config, plan, materials, entities } = options
  const group = new Group()
  group.name = 'Corridor'
  const collisionMeshes: Object3D[] = []
  const doors: DoorBuild[] = []
  const lockedDoorIds: string[] = []
  const walkSamples: Vector3[] = []
  const t = config.wallThickness
  const h = config.ceilingHeight
  const doorW = config.doorWidth
  const doorH = config.doorHeight

  const {
    ewNorthZ,
    ewSouthZ,
    ewMinX,
    ewMaxX,
    nsWestX,
    nsEastX,
    nsNorthZ,
    nsSouthZ,
  } = plan

  const ewDepth = ewSouthZ - ewNorthZ
  const ewLength = ewMaxX - ewMinX
  const ewCenterX = (ewMinX + ewMaxX) / 2
  const ewCenterZ = (ewNorthZ + ewSouthZ) / 2

  // --- East–west wing shell ---
  const ewFloor = new Mesh(
    new BoxGeometry(ewLength + t * 2, t, ewDepth),
    materials.floor,
  )
  ewFloor.position.set(ewCenterX, -t / 2, ewCenterZ)
  ewFloor.name = 'corridor.segment.ew.floor'
  group.add(ewFloor)
  collisionMeshes.push(ewFloor)
  entities.register('corridor.segment.ew.floor', ewFloor)

  const ewCeiling = new Mesh(
    new BoxGeometry(ewLength + t * 2, t, ewDepth),
    materials.ceiling,
  )
  ewCeiling.position.set(ewCenterX, h + t / 2, ewCenterZ)
  ewCeiling.name = 'corridor.segment.ew.ceiling'
  group.add(ewCeiling)
  collisionMeshes.push(ewCeiling)

  // Ceiling grid strips
  for (let i = 0; i < 8; i += 1) {
    const rail = new Mesh(
      new BoxGeometry(ewLength, 0.02, 0.03),
      materials.ceilingFrame,
    )
    rail.position.set(ewCenterX, h - 0.02, ewNorthZ + 0.3 + i * ((ewDepth - 0.6) / 7))
    rail.name = `corridor.ceiling.rail.ew.${i + 1}`
    group.add(rail)
  }

  // North wall only outside the start classroom footprint to avoid double colliders
  // with classroom.wall.south.* (classroom already provides the door opening).
  const classroomHalfW = 4
  const northZ = ewNorthZ - t / 2
  const westNorthWidth = classroomHalfW * -1 - ewMinX
  buildWallSegments(
    [
      {
        x: (ewMinX + -classroomHalfW) / 2,
        y: h / 2,
        z: northZ,
        width: Math.max(westNorthWidth, 0.2),
        height: h,
        depth: t,
        name: 'corridor.wall.ew.north.west',
      },
      {
        x: (classroomHalfW + ewMaxX) / 2,
        y: h / 2,
        z: northZ,
        width: Math.max(ewMaxX - classroomHalfW, 0.2),
        height: h,
        depth: t,
        name: 'corridor.wall.ew.north.east',
      },
    ],
    materials.wallPaint,
    group,
    collisionMeshes,
  )
  void doorH

  // EW south wall: solid west of NS junction; open where NS wing begins.
  buildWallSegments(
    [
      {
        x: (ewMinX + nsWestX) / 2,
        y: h / 2,
        z: ewSouthZ + t / 2,
        width: nsWestX - ewMinX,
        height: h,
        depth: t,
        name: 'corridor.wall.ew.south.west',
      },
    ],
    materials.wallPaint,
    group,
    collisionMeshes,
  )

  // West end wall (stair block later adds collider at opening).
  buildWallSegments(
    [
      {
        x: ewMinX - t / 2,
        y: h / 2,
        z: ewCenterZ,
        width: t,
        height: h,
        depth: ewDepth + t * 2,
        name: 'corridor.wall.ew.west',
      },
    ],
    materials.wallPaint,
    group,
    collisionMeshes,
  )

  // --- North–south wing (LOS bend) ---
  const nsDepth = nsSouthZ - nsNorthZ
  const nsWidth = nsEastX - nsWestX
  const nsCenterX = (nsWestX + nsEastX) / 2
  const nsCenterZ = (nsNorthZ + nsSouthZ) / 2

  const nsFloor = new Mesh(
    new BoxGeometry(nsWidth, t, nsDepth + t),
    materials.floor,
  )
  nsFloor.position.set(nsCenterX, -t / 2, nsCenterZ)
  nsFloor.name = 'corridor.segment.ns.floor'
  group.add(nsFloor)
  collisionMeshes.push(nsFloor)
  entities.register('corridor.segment.ns.floor', nsFloor)

  const nsCeiling = new Mesh(
    new BoxGeometry(nsWidth, t, nsDepth + t),
    materials.ceiling,
  )
  nsCeiling.position.set(nsCenterX, h + t / 2, nsCenterZ)
  nsCeiling.name = 'corridor.segment.ns.ceiling'
  group.add(nsCeiling)
  collisionMeshes.push(nsCeiling)

  buildWallSegments(
    [
      {
        x: nsWestX - t / 2,
        y: h / 2,
        z: nsCenterZ,
        width: t,
        height: h,
        depth: nsDepth,
        name: 'corridor.wall.ns.west',
      },
      {
        x: nsEastX + t / 2,
        y: h / 2,
        z: nsCenterZ,
        width: t,
        height: h,
        depth: nsDepth,
        name: 'corridor.wall.ns.east',
      },
      {
        x: nsCenterX,
        y: h / 2,
        z: nsSouthZ + t / 2,
        width: nsWidth + t * 2,
        height: h,
        depth: t,
        name: 'corridor.wall.ns.south',
      },
    ],
    materials.wallPaint,
    group,
    collisionMeshes,
  )

  // Second classroom door opening in the EW south wall / spur (east of NS junction).
  const secondDoorX = plan.secondClassroomOrigin.x
  const secondDoorLeft = secondDoorX - doorW / 2
  const secondDoorRight = secondDoorX + doorW / 2
  const southWallZ = ewSouthZ + t / 2
  const midLeft = nsEastX
  const midRight = secondDoorLeft
  const eastLeft = secondDoorRight
  const eastRight = ewMaxX + 5.5
  buildWallSegments(
    [
      {
        x: (midLeft + midRight) / 2,
        y: h / 2,
        z: southWallZ,
        width: Math.max(midRight - midLeft, 0.05),
        height: h,
        depth: t,
        name: 'corridor.wall.ew.south.mid',
      },
      {
        x: (eastLeft + eastRight) / 2,
        y: h / 2,
        z: southWallZ,
        width: Math.max(eastRight - eastLeft, 0.05),
        height: h,
        depth: t,
        name: 'corridor.wall.ew.south.east',
      },
      {
        x: secondDoorX,
        y: doorH + (h - doorH) / 2,
        z: southWallZ,
        width: doorW,
        height: h - doorH,
        depth: t,
        name: 'corridor.wall.ew.south.second.header',
      },
    ],
    materials.wallPaint,
    group,
    collisionMeshes,
  )

  // Extend floor east to second classroom door threshold.
  const spurLength = 5.5
  const spurFloor = new Mesh(
    new BoxGeometry(spurLength, t, ewDepth),
    materials.floor,
  )
  spurFloor.position.set(ewMaxX + spurLength / 2, -t / 2, ewCenterZ)
  spurFloor.name = 'corridor.segment.spur.floor'
  group.add(spurFloor)
  collisionMeshes.push(spurFloor)

  const spurCeiling = new Mesh(
    new BoxGeometry(spurLength, t, ewDepth),
    materials.ceiling,
  )
  spurCeiling.position.set(ewMaxX + spurLength / 2, h + t / 2, ewCenterZ)
  spurCeiling.name = 'corridor.segment.spur.ceiling'
  group.add(spurCeiling)
  collisionMeshes.push(spurCeiling)

  const spurEndX = ewMaxX + spurLength
  buildWallSegments(
    [
      {
        x: ewMaxX + spurLength / 2,
        y: h / 2,
        z: ewNorthZ - t / 2,
        width: spurLength,
        height: h,
        depth: t,
        name: 'corridor.wall.spur.north',
      },
      {
        x: spurEndX + t / 2,
        y: h / 2,
        z: ewCenterZ,
        width: t,
        height: h,
        depth: ewDepth + t * 2,
        name: 'corridor.wall.spur.east',
      },
    ],
    materials.wallPaint,
    group,
    collisionMeshes,
  )

  // Locked office doors on north wall of EW corridor.
  const lockedXs = [-7.5, -4.2, 2.4]
  lockedXs.forEach((x, i) => {
    const id = `room.locked.0${i + 1}.door`
    // Opening pier already continuous; place locked door flush on north interior.
    const door = createClassroomDoor(doorW, doorH, materials, {
      entityId: id,
      hingeSide: 'left',
    })
    door.group.position.set(x, 0, ewNorthZ)
    door.group.rotation.y = Math.PI
    group.add(door.group)
    entities.register(id, door.doorLeaf)
    collisionMeshes.push(...door.frameCollisionMeshes)
    doors.push(door)
    lockedDoorIds.push(id)

    // Solid wall behind locked door (inaccessible room stub).
    const stub = new Mesh(
      new BoxGeometry(doorW + 0.4, h, 0.5),
      materials.wallPaint,
    )
    stub.position.set(x, h / 2, ewNorthZ - t - 0.35)
    stub.name = `room.locked.0${i + 1}.stub`
    group.add(stub)
    collisionMeshes.push(stub)
    entities.register(`room.locked.0${i + 1}.stub`, stub)

    const sign = createRoomNumberSign(materials, `room.locked.0${i + 1}.sign`, `2${i + 1}0`)
    sign.position.set(x - 0.55, 2.2, ewNorthZ + 0.02)
    group.add(sign)
    entities.register(`room.locked.0${i + 1}.sign`, sign)
  })

  // Props
  const board = createNoticeboard(materials, 'corridor.noticeboard.01')
  board.group.position.set(-2.2, 0, ewSouthZ - 0.05)
  board.group.rotation.y = Math.PI
  group.add(board.group)
  entities.register('corridor.noticeboard.01', board.group)
  collisionMeshes.push(...board.collisionMeshes)

  const board2 = createNoticeboard(materials, 'corridor.noticeboard.02', 1.1, 0.8)
  board2.group.position.set(nsWestX + 0.08, 0, nsCenterZ - 1)
  board2.group.rotation.y = Math.PI / 2
  group.add(board2.group)
  entities.register('corridor.noticeboard.02', board2.group)
  collisionMeshes.push(...board2.collisionMeshes)

  const bench = createCorridorBench(materials, 'corridor.bench.01')
  // Park against the south wall so the centreline stays clear.
  bench.group.position.set(-8.5, 0, ewSouthZ - 0.35)
  bench.group.rotation.y = Math.PI
  group.add(bench.group)
  entities.register('corridor.bench.01', bench.group, {
    colliderId: 'collision:corridor.bench.01',
  })
  for (const mesh of bench.collisionMeshes) {
    mesh.userData.entityId = 'corridor.bench.01'
  }
  collisionMeshes.push(...bench.collisionMeshes)

  const floorSign = createFloorIndicator(
    materials,
    'floor.sign.main',
    config.floorLabel,
  )
  floorSign.position.set(-9.6, 0, ewCenterZ)
  floorSign.rotation.y = Math.PI / 2
  group.add(floorSign)
  entities.register('floor.sign.main', floorSign)

  const exitSign = createDirectionalSign(
    materials,
    'corridor.sign.exit.west',
    'EXIT  ←',
  )
  exitSign.position.set(ewMinX + 1.2, 0, ewCenterZ)
  exitSign.rotation.y = Math.PI / 2
  group.add(exitSign)
  entities.register('corridor.sign.exit.west', exitSign)

  const stairsSign = createDirectionalSign(
    materials,
    'corridor.sign.stairs.east',
    'STAIRS →',
  )
  stairsSign.position.set(nsCenterX, 0, nsSouthZ - 1.5)
  group.add(stairsSign)
  entities.register('corridor.sign.stairs.east', stairsSign)

  const wallSwitch = createWallSwitch(materials, 'corridor.switch.01')
  wallSwitch.position.set(0.85, 0, ewNorthZ + 0.02)
  group.add(wallSwitch)
  entities.register('corridor.switch.01', wallSwitch)

  const plaque = createInfoPlaque(materials, 'corridor.plaque.01')
  plaque.position.set(-1.1, 0, ewNorthZ + 0.02)
  group.add(plaque)
  entities.register('corridor.plaque.01', plaque)

  // Radiator
  const radiator = new Mesh(
    new BoxGeometry(0.12, 0.5, 0.9),
    materials.metalPainted,
  )
  radiator.position.set(3.2, 0.28, ewSouthZ - 0.12)
  radiator.name = 'corridor.radiator.01'
  group.add(radiator)
  entities.register('corridor.radiator.01', radiator)
  collisionMeshes.push(radiator)

  // Fluorescent fixtures + point lights along corridor
  const fixtureXs = [-9, -6, -3, 0, 2.5]
  fixtureXs.forEach((x, i) => {
    const id = `corridor.light.${(i + 1).toString().padStart(2, '0')}`
    const fixture = createFluorescent(materials, id)
    fixture.position.set(x, h - 0.08, ewCenterZ)
    group.add(fixture)
    entities.register(id, fixture)

    const light = new PointLight(0xe8f0ff, 40, 11, 2)
    light.position.set(x, h - 0.2, ewCenterZ)
    light.name = `${id}.point`
    group.add(light)
    options.onLightCreated?.({
      groupId: 'light.corridor',
      light,
      baseIntensity: 40,
    })
  })

  const nsLights = [nsNorthZ + 2, nsNorthZ + 5, nsNorthZ + 8]
  nsLights.forEach((z, i) => {
    const id = `corridor.light.${(i + 6).toString().padStart(2, '0')}`
    const fixture = createFluorescent(materials, id)
    fixture.position.set(nsCenterX, h - 0.08, z)
    fixture.rotation.y = Math.PI / 2
    group.add(fixture)
    entities.register(id, fixture)

    const light = new PointLight(0xe8f0ff, 36, 10, 2)
    light.position.set(nsCenterX, h - 0.2, z)
    group.add(light)
    options.onLightCreated?.({
      groupId: 'light.corridor',
      light,
      baseIntensity: 36,
    })
  })

  // Staircase connection anchors — blocked temporary walls (no stair geometry yet).
  const westBlock = new Mesh(
    new BoxGeometry(t * 2, h, ewDepth - 0.1),
    materials.wallPaint,
  )
  westBlock.position.set(ewMinX + 0.35, h / 2, ewCenterZ)
  westBlock.name = 'floor.stair.west.block'
  group.add(westBlock)
  collisionMeshes.push(westBlock)
  entities.register('floor.stair.west.block', westBlock)

  const westAnchor = new Group()
  westAnchor.name = 'floor.stair.west'
  westAnchor.position.set(ewMinX + 0.8, 0, ewCenterZ)
  westAnchor.userData.stairConnection = 'west'
  westAnchor.userData.phase = '1.6'
  group.add(westAnchor)
  entities.register('floor.stair.west', westAnchor)

  const eastBlock = new Mesh(
    new BoxGeometry(nsWidth - 0.1, h, t * 2),
    materials.wallPaint,
  )
  eastBlock.position.set(nsCenterX, h / 2, nsSouthZ - 0.35)
  eastBlock.name = 'floor.stair.east.block'
  group.add(eastBlock)
  collisionMeshes.push(eastBlock)
  entities.register('floor.stair.east.block', eastBlock)

  const eastAnchor = new Group()
  eastAnchor.name = 'floor.stair.east'
  eastAnchor.position.set(nsCenterX, 0, nsSouthZ - 0.8)
  eastAnchor.userData.stairConnection = 'east'
  eastAnchor.userData.phase = '1.6'
  group.add(eastAnchor)
  entities.register('floor.stair.east', eastAnchor)

  // Walk samples along centreline (world space).
  for (let x = ewMinX + 1.5; x <= ewMaxX - 0.4; x += 1.2) {
    walkSamples.push(new Vector3(x, 0, ewCenterZ))
  }
  for (let z = nsNorthZ + 0.8; z <= nsSouthZ - 1.2; z += 1.2) {
    walkSamples.push(new Vector3(nsCenterX, 0, z))
  }
  for (let x = ewMaxX + 0.5; x < secondDoorX; x += 1.0) {
    walkSamples.push(new Vector3(x, 0, ewCenterZ))
  }

  return {
    group,
    doors,
    lockedDoorIds,
    collisionMeshes,
    walkSamples,
    stairAnchors: [
      {
        id: 'floor.stair.west',
        position: westAnchor.position.clone(),
      },
      {
        id: 'floor.stair.east',
        position: eastAnchor.position.clone(),
      },
    ],
    openings: {
      classroomDoor: { x: 0, z: ewNorthZ },
      secondClassroomDoor: { x: secondDoorX, z: ewSouthZ },
    },
  }
}

function createFluorescent(
  materials: WorldMaterialLibrary,
  entityId: string,
): Group {
  const group = new Group()
  group.name = entityId
  const housing = new Mesh(
    new BoxGeometry(1.35, 0.05, 0.22),
    materials.fixtureHousing,
  )
  const glow = new Mesh(
    new BoxGeometry(1.2, 0.02, 0.14),
    materials.fixtureGlow,
  )
  glow.position.y = -0.03
  group.add(housing, glow)
  return group
}

function createRoomNumberSign(
  materials: WorldMaterialLibrary,
  entityId: string,
  number: string,
): Group {
  const group = new Group()
  group.name = entityId
  const plate = new Mesh(
    new BoxGeometry(0.36, 0.16, 0.02),
    materials.signPlate,
  )
  plate.position.set(0, 0, 0)
  group.add(plate)
  group.userData.roomNumber = number
  return group
}

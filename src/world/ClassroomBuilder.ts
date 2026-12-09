import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  HemisphereLight,
  Mesh,
  PointLight,
  SRGBColorSpace,
  Vector3,
  type Object3D,
} from 'three'
import {
  classroomFirstRowZ,
  classroomHalfExtents,
  DEFAULT_CLASSROOM_CONFIG,
  mergeClassroomConfig,
  type ClassroomConfig,
} from './ClassroomConfig'
import { EntityRegistry } from './EntityRegistry'
import { createWorldMaterials, type WorldMaterialLibrary } from './WorldMaterials'
import { applyBoxPhysicalUVs } from './materials/SurfaceMapping'
import { buildBaseboard, buildWallSegments } from './architecture/WallBuilder'
import {
  createClassroomDoor,
  type DoorBuild,
} from './architecture/DoorFactory'
import { createWindowUnit } from './architecture/WindowFactory'
import { createChair } from './furniture/ChairFactory'
import {
  createInstructorDesk,
  createStudentDesk,
} from './furniture/DeskFactory'
import { createComputerWorkstation } from './furniture/ComputerFactory'
import type { CollisionWorld } from '../physics/CollisionWorld'
import type { Light } from 'three'

export interface ClassroomLightInfo {
  groupId: string
  light: Light
  baseIntensity: number
}

export interface ClassroomBuildOptions {
  /** Merged onto DEFAULT_CLASSROOM_CONFIG. */
  config?: Partial<ClassroomConfig>
  /** Shared materials (floor ownership). */
  materials?: WorldMaterialLibrary
  /** Shared entity registry (floor ownership). */
  entities?: EntityRegistry
  /** When false, omit temporary vestibule (corridor attaches instead). */
  includeVestibule?: boolean
  /** When false, desks/chairs only (no PC workstations). */
  includeComputers?: boolean
  /** When false, skip ambient/hemi/point banks (floor lighting owns them). */
  includeFillLights?: boolean
  /** Light group id for fixtures / banks. */
  lightGroupId?: string
  /** Optional sink for lights created by this room. */
  onLightCreated?: (info: ClassroomLightInfo) => void
  /** Group name override. */
  groupName?: string
}

export interface ClassroomBuild {
  group: Group
  config: ClassroomConfig
  materials: WorldMaterialLibrary
  entities: EntityRegistry
  collisionMeshes: Object3D[]
  /** Interactive hinged doors (leaf collider managed by DoorController). */
  doors: DoorBuild[]
  spawnFeet: Vector3
  /** Initial look yaw (radians). `0` faces instructor (−Z). */
  spawnYawRadians: number
  /** Sample points along the main aisle inside the classroom (feet Y = 0). */
  walkPathSamples: Vector3[]
  /**
   * Spawn → aisle → doorway threshold → (optional vestibule) samples.
   * Doorway / vestibule points require an open door to be walkable.
   */
  exitRouteSamples: Vector3[]
  /** True when this build owns and should dispose materials/entities. */
  ownsResources: boolean
  dispose: () => void
}

/**
 * Builds the university computer classroom prototype.
 * Accepts either legacy Partial<ClassroomConfig> or ClassroomBuildOptions.
 */
export function buildClassroom(
  overrides: Partial<ClassroomConfig> | ClassroomBuildOptions = {},
): ClassroomBuild {
  const options = normalizeClassroomOptions(overrides)
  const config = mergeClassroomConfig(options.config)
  const ownsMaterials = !options.materials
  const ownsEntities = !options.entities
  const materials = options.materials ?? createWorldMaterials()
  const entities = options.entities ?? new EntityRegistry()
  const collisionMeshes: Object3D[] = []
  const walkPathSamples: Vector3[] = []
  const doors: DoorBuild[] = []
  const includeVestibule = options.includeVestibule ?? true
  const includeComputers = options.includeComputers ?? true
  const includeFillLights = options.includeFillLights ?? true
  const lightGroupId = options.lightGroupId ?? 'light.classroom.start'

  const group = new Group()
  group.name = options.groupName ?? 'Classroom'

  const { halfL } = classroomHalfExtents(config)

  addShell(group, config, materials, collisionMeshes, entities)
  addDoorAndVestibule(
    group,
    config,
    materials,
    collisionMeshes,
    entities,
    doors,
    includeVestibule,
  )
  addLighting(
    group,
    config,
    materials,
    entities,
    includeFillLights,
    lightGroupId,
    options.onLightCreated,
  )
  addInstructorArea(
    group,
    config,
    materials,
    collisionMeshes,
    entities,
    includeComputers,
  )
  addStudentWorkstations(
    group,
    config,
    materials,
    collisionMeshes,
    entities,
    walkPathSamples,
    includeComputers,
  )
  addProps(group, config, materials, collisionMeshes, entities)

  const spawnFeet = new Vector3(
    config.spawnFeetX,
    config.spawnFeetY,
    config.spawnFeetZ,
  )

  // Centre aisle from first row toward the exit (inside classroom only).
  const firstRowZ = classroomFirstRowZ(config)
  for (let z = firstRowZ + 0.6; z <= halfL - 0.85; z += 0.75) {
    walkPathSamples.push(new Vector3(0, 0, z))
  }

  const exitRouteSamples: Vector3[] = [
    spawnFeet.clone(),
    ...walkPathSamples.map((p) => p.clone()),
    new Vector3(0, 0, halfL - 0.35),
  ]
  if (includeVestibule) {
    exitRouteSamples.push(
      new Vector3(0, 0, halfL + 0.55),
      new Vector3(0, 0, halfL + 1.2),
    )
  }

  return {
    group,
    config,
    materials,
    entities,
    collisionMeshes,
    doors,
    spawnFeet,
    spawnYawRadians: config.spawnYawRadians,
    walkPathSamples,
    exitRouteSamples,
    ownsResources: ownsMaterials || ownsEntities,
    dispose: () => {
      if (ownsEntities) {
        entities.clear()
      }
      if (ownsMaterials) {
        materials.dispose()
      }
    },
  }
}

function normalizeClassroomOptions(
  overrides: Partial<ClassroomConfig> | ClassroomBuildOptions,
): ClassroomBuildOptions {
  if (
    'config' in overrides ||
    'materials' in overrides ||
    'entities' in overrides ||
    'includeVestibule' in overrides ||
    'includeComputers' in overrides ||
    'includeFillLights' in overrides ||
    'lightGroupId' in overrides ||
    'onLightCreated' in overrides ||
    'groupName' in overrides
  ) {
    return overrides as ClassroomBuildOptions
  }
  return { config: overrides as Partial<ClassroomConfig> }
}

export function registerClassroomColliders(
  world: CollisionWorld,
  classroom: ClassroomBuild,
): string[] {
  const ids: string[] = []
  for (const mesh of classroom.collisionMeshes) {
    const id = mesh.userData.entityId
      ? `collision:${mesh.userData.entityId}`
      : `collision:${mesh.name}`
    ids.push(world.registerCollider(mesh, id))
  }

  classroom.entities.bindCollisionWorld(world)
  return ids
}

function addShell(
  parent: Group,
  config: ClassroomConfig,
  materials: WorldMaterialLibrary,
  collisionMeshes: Object3D[],
  entities: EntityRegistry,
): void {
  const { halfW, halfL } = classroomHalfExtents(config)
  const t = config.wallThickness
  const h = config.height

  const floorW = config.width + t * 2
  const floorD = config.length + t * 2
  const floorGeo = new BoxGeometry(floorW, t, floorD)
  const floorTile = materials.floor.userData.physicalTileSize as
    | { widthMeters: number; heightMeters: number }
    | undefined
  if (floorTile) {
    applyBoxPhysicalUVs(floorGeo, floorW, t, floorD, floorTile)
  }
  const floor = new Mesh(floorGeo, materials.floor)
  floor.position.set(0, -t / 2, 0)
  floor.name = 'classroom.floor'
  parent.add(floor)
  collisionMeshes.push(floor)
  entities.register('classroom.floor', floor)

  const ceilingGeo = new BoxGeometry(floorW, t, floorD)
  const ceilingTile = materials.ceiling.userData.physicalTileSize as
    | { widthMeters: number; heightMeters: number }
    | undefined
  if (ceilingTile) {
    applyBoxPhysicalUVs(ceilingGeo, floorW, t, floorD, ceilingTile)
  }
  const ceiling = new Mesh(ceilingGeo, materials.ceiling)
  ceiling.position.set(0, h + t / 2, 0)
  ceiling.name = 'classroom.ceiling'
  parent.add(ceiling)
  collisionMeshes.push(ceiling)
  entities.register('classroom.ceiling', ceiling)

  // Subtle ceiling grid rails.
  for (let i = -4; i <= 4; i += 1) {
    const rail = new Mesh(
      new BoxGeometry(0.03, 0.02, config.length),
      materials.ceilingFrame,
    )
    rail.position.set(i * (config.width / 8), h - 0.02, 0)
    rail.name = `classroom.ceiling.rail.${i + 5}`
    parent.add(rail)
  }

  // West wall (−X): solid.
  buildWallSegments(
    [
      {
        x: -halfW - t / 2,
        y: h / 2,
        z: 0,
        width: t,
        height: h,
        depth: config.length + t * 2,
        name: 'classroom.wall.west',
      },
    ],
    materials.wallPaint,
    parent,
    collisionMeshes,
  )
  entities.register('classroom.wall.west', parent.getObjectByName('classroom.wall.west')!)

  // North wall (−Z): solid instructor wall.
  buildWallSegments(
    [
      {
        x: 0,
        y: h / 2,
        z: -halfL - t / 2,
        width: config.width + t * 2,
        height: h,
        depth: t,
        name: 'classroom.wall.north',
      },
    ],
    materials.wallPaint,
    parent,
    collisionMeshes,
  )
  entities.register(
    'classroom.wall.north',
    parent.getObjectByName('classroom.wall.north')!,
  )

  // East wall (+X): window openings.
  addEastWallWithWindows(parent, config, materials, collisionMeshes, entities)

  // South wall (+Z): door opening.
  addSouthWallWithDoor(parent, config, materials, collisionMeshes, entities)

  // Baseboards on solid stretches.
  const westBoard = buildBaseboard(
    -halfW + 0.02,
    0,
    0.04,
    config.length,
    materials.baseboard,
    'classroom.baseboard.west',
  )
  const northBoard = buildBaseboard(
    0,
    -halfL + 0.02,
    config.width,
    0.04,
    materials.baseboard,
    'classroom.baseboard.north',
  )
  parent.add(westBoard, northBoard)
}

function addSouthWallWithDoor(
  parent: Group,
  config: ClassroomConfig,
  materials: WorldMaterialLibrary,
  collisionMeshes: Object3D[],
  entities: EntityRegistry,
): void {
  const { halfL } = classroomHalfExtents(config)
  const t = config.wallThickness
  const h = config.height
  const doorW = config.doorWidth
  const doorH = config.doorHeight
  const z = halfL + t / 2

  const sideWidth = (config.width - doorW) / 2

  buildWallSegments(
    [
      {
        x: -doorW / 2 - sideWidth / 2,
        y: h / 2,
        z,
        width: sideWidth,
        height: h,
        depth: t,
        name: 'classroom.wall.south.left',
      },
      {
        x: doorW / 2 + sideWidth / 2,
        y: h / 2,
        z,
        width: sideWidth,
        height: h,
        depth: t,
        name: 'classroom.wall.south.right',
      },
      {
        x: 0,
        y: doorH + (h - doorH) / 2,
        z,
        width: doorW,
        height: h - doorH,
        depth: t,
        name: 'classroom.wall.south.header',
      },
    ],
    materials.wallPaint,
    parent,
    collisionMeshes,
  )

  entities.register(
    'classroom.wall.south.left',
    parent.getObjectByName('classroom.wall.south.left')!,
  )
  entities.register(
    'classroom.wall.south.right',
    parent.getObjectByName('classroom.wall.south.right')!,
  )
}

function addEastWallWithWindows(
  parent: Group,
  config: ClassroomConfig,
  materials: WorldMaterialLibrary,
  collisionMeshes: Object3D[],
  entities: EntityRegistry,
): void {
  const { halfW, halfL } = classroomHalfExtents(config)
  const t = config.wallThickness
  const h = config.height
  const x = halfW + t / 2
  const winW = config.windowWidth
  const winH = config.windowHeight
  const sill = config.windowSillHeight
  const count = config.windowCount

  const usable = config.length - 1.2
  const startZ = -usable / 2
  const step = count > 1 ? usable / (count - 1) : 0
  const windowCenters: number[] = []
  for (let i = 0; i < count; i += 1) {
    windowCenters.push(startZ + i * step)
  }

  // Solid end caps and pier segments between window openings.
  const cuts = [
    -halfL,
    ...windowCenters.flatMap((c) => [c - winW / 2, c + winW / 2]),
    halfL,
  ]

  for (let i = 0; i < cuts.length - 1; i += 1) {
    const z0 = cuts[i]
    const z1 = cuts[i + 1]
    const span = z1 - z0
    if (span <= 0.02) {
      continue
    }

    const mid = (z0 + z1) / 2
    const inWindow = windowCenters.some((c) => mid > c - winW / 2 && mid < c + winW / 2)

    if (inWindow) {
      buildWallSegments(
        [
          {
            x,
            y: sill / 2,
            z: mid,
            width: t,
            height: sill,
            depth: span,
            name: `classroom.wall.east.below.${i}`,
          },
          {
            x,
            y: sill + winH + (h - sill - winH) / 2,
            z: mid,
            width: t,
            height: Math.max(h - sill - winH, 0.05),
            depth: span,
            name: `classroom.wall.east.above.${i}`,
          },
        ],
        materials.wallPaint,
        parent,
        collisionMeshes,
      )
    } else {
      buildWallSegments(
        [
          {
            x,
            y: h / 2,
            z: mid,
            width: t,
            height: h,
            depth: span,
            name: `classroom.wall.east.solid.${i}`,
          },
        ],
        materials.wallPaint,
        parent,
        collisionMeshes,
      )
    }
  }

  windowCenters.forEach((z, index) => {
    const id = `classroom.window.${index + 1}`
    const unit = createWindowUnit(winW, winH, materials, id)
    unit.group.position.set(halfW - 0.01, sill + winH / 2, z)
    unit.group.rotation.y = -Math.PI / 2
    parent.add(unit.group)
    entities.register(id, unit.group)
    collisionMeshes.push(...unit.collisionMeshes)

    if (index % 2 === 0) {
      const radiatorId = `classroom.radiator.${index + 1}`
      const radiator = createRadiator(materials, radiatorId)
      radiator.position.set(halfW - 0.12, 0.28, z)
      radiator.rotation.y = -Math.PI / 2
      parent.add(radiator)
      entities.register(radiatorId, radiator)
      const radCollider = radiator.getObjectByName(`${radiatorId}.collider`)
      if (radCollider) {
        collisionMeshes.push(radCollider)
      }
    }
  })
}

function addDoorAndVestibule(
  parent: Group,
  config: ClassroomConfig,
  materials: WorldMaterialLibrary,
  collisionMeshes: Object3D[],
  entities: EntityRegistry,
  doors: DoorBuild[],
  includeVestibule: boolean,
): void {
  const { halfL } = classroomHalfExtents(config)
  const t = config.wallThickness

  const door = createClassroomDoor(
    config.doorWidth,
    config.doorHeight,
    materials,
    { entityId: 'classroom.door.main', hingeSide: 'left' },
  )
  door.group.position.set(0, 0, halfL)
  parent.add(door.group)
  entities.register('classroom.door.main', door.doorLeaf)
  // Frame only — leaf AABB is toggled by DoorController so the opening stays usable.
  collisionMeshes.push(...door.frameCollisionMeshes)
  doors.push(door)

  const sign = createRoomSign(config, materials)
  sign.position.set(-0.85, 2.25, halfL - 0.02)
  parent.add(sign)
  entities.register('classroom.sign', sign)

  if (!includeVestibule || config.vestibuleDepth <= 0.05) {
    return
  }

  // Temporary landing / vestibule south of the door (standalone classroom only).
  const vestibule = new Group()
  vestibule.name = 'classroom.vestibule'
  const vz0 = halfL + t
  const vz1 = halfL + t + config.vestibuleDepth
  const vHalfW = config.vestibuleWidth / 2

  const vFloor = new Mesh(
    new BoxGeometry(config.vestibuleWidth, t, config.vestibuleDepth),
    materials.floor,
  )
  vFloor.position.set(0, -t / 2, (vz0 + vz1) / 2)
  vFloor.name = 'classroom.vestibule.floor'

  const vCeiling = new Mesh(
    new BoxGeometry(config.vestibuleWidth, t, config.vestibuleDepth),
    materials.ceiling,
  )
  vCeiling.position.set(0, config.height + t / 2, (vz0 + vz1) / 2)
  vCeiling.name = 'classroom.vestibule.ceiling'

  const vLeft = new Mesh(
    new BoxGeometry(t, config.height, config.vestibuleDepth),
    materials.wallPaint,
  )
  vLeft.position.set(-vHalfW - t / 2, config.height / 2, (vz0 + vz1) / 2)
  vLeft.name = 'classroom.vestibule.wall.left'

  const vRight = new Mesh(
    new BoxGeometry(t, config.height, config.vestibuleDepth),
    materials.wallPaint,
  )
  vRight.position.set(vHalfW + t / 2, config.height / 2, (vz0 + vz1) / 2)
  vRight.name = 'classroom.vestibule.wall.right'

  const vEnd = new Mesh(
    new BoxGeometry(config.vestibuleWidth + t * 2, config.height, t),
    materials.wallPaint,
  )
  vEnd.position.set(0, config.height / 2, vz1 + t / 2)
  vEnd.name = 'classroom.vestibule.wall.end'

  vestibule.add(vFloor, vCeiling, vLeft, vRight, vEnd)
  parent.add(vestibule)
  entities.register('classroom.vestibule', vestibule)
  collisionMeshes.push(vFloor, vCeiling, vLeft, vRight, vEnd)
}

function addLighting(
  parent: Group,
  config: ClassroomConfig,
  materials: WorldMaterialLibrary,
  entities: EntityRegistry,
  includeFillLights: boolean,
  lightGroupId: string,
  onLightCreated?: (info: ClassroomLightInfo) => void,
): void {
  if (includeFillLights) {
    const ambient = new AmbientLight(0xdde2e8, 0.22)
    ambient.name = 'classroom.light.ambient'
    parent.add(ambient)
    onLightCreated?.({
      groupId: 'light.ambient',
      light: ambient,
      baseIntensity: 0.22,
    })

    const hemi = new HemisphereLight(0xf2f5f8, 0x6a645c, 0.28)
    hemi.position.set(0, config.height, 0)
    hemi.name = 'classroom.light.hemisphere'
    parent.add(hemi)
    onLightCreated?.({
      groupId: 'light.hemi',
      light: hemi,
      baseIntensity: 0.28,
    })
  }

  // Shared point banks — moderated for ACESFilmic + night-time mood.
  const bankA = new PointLight(0xfff1d6, 14, 9, 2)
  bankA.position.set(-1.6, config.height - 0.25, -1.5)
  bankA.name = 'classroom.light.bank.a'
  parent.add(bankA)
  onLightCreated?.({
    groupId: lightGroupId,
    light: bankA,
    baseIntensity: 14,
  })

  const bankB = new PointLight(0xfff1d6, 14, 9, 2)
  bankB.position.set(1.6, config.height - 0.25, 1.8)
  bankB.name = 'classroom.light.bank.b'
  parent.add(bankB)
  onLightCreated?.({
    groupId: lightGroupId,
    light: bankB,
    baseIntensity: 14,
  })

  const fixturePositions: Array<[number, number]> = [
    [-2.2, -3.2],
    [0, -3.2],
    [2.2, -3.2],
    [-2.2, 0.2],
    [0, 0.2],
    [2.2, 0.2],
  ]

  fixturePositions.forEach(([x, z], index) => {
    const fixture = createLightFixture(materials, `classroom.light.${index + 1}`)
    fixture.position.set(x, config.height - 0.08, z)
    parent.add(fixture)
    entities.register(`classroom.light.${index + 1}`, fixture)
  })
}

function addInstructorArea(
  parent: Group,
  config: ClassroomConfig,
  materials: WorldMaterialLibrary,
  collisionMeshes: Object3D[],
  entities: EntityRegistry,
  includeComputers: boolean,
): void {
  const { halfL } = classroomHalfExtents(config)

  const board = createWhiteboard(materials, 'classroom.whiteboard')
  board.position.set(0, 1.55, -halfL + 0.08)
  parent.add(board)
  entities.register('classroom.whiteboard', board)
  const boardCollider = board.getObjectByName('classroom.whiteboard.collider')
  if (boardCollider) {
    collisionMeshes.push(boardCollider)
  }

  const projector = createProjector(materials, 'classroom.projector')
  projector.position.set(0, config.height - 0.28, -halfL + 2.2)
  parent.add(projector)
  entities.register('classroom.projector', projector)

  const desk = createInstructorDesk(materials, 'classroom.desk.instructor')
  desk.group.position.set(0, 0, -halfL + 2.6)
  parent.add(desk.group)
  entities.register('classroom.desk.instructor', desk.group)
  collisionMeshes.push(...desk.collisionMeshes)

  const chair = createChair(materials, 'classroom.chair.instructor')
  chair.group.position.set(0, 0, -halfL + 3.25)
  chair.group.rotation.y = Math.PI
  parent.add(chair.group)
  for (const mesh of chair.collisionMeshes) {
    mesh.userData.entityId = 'classroom.chair.instructor'
  }
  entities.register('classroom.chair.instructor', chair.group, {
    colliderId: 'collision:classroom.chair.instructor',
  })
  collisionMeshes.push(...chair.collisionMeshes)

  if (includeComputers) {
    const computer = createComputerWorkstation(
      materials,
      'classroom.monitor.instructor',
      { includeTower: true },
    )
    computer.group.position.copy(desk.group.position)
    parent.add(computer.group)
    entities.register('classroom.monitor.instructor', computer.monitor)
    const instructorKeyboard = computer.group.getObjectByName(
      'classroom.keyboard.instructor',
    )
    if (instructorKeyboard) {
      entities.register('classroom.keyboard.instructor', instructorKeyboard)
    }
  }
}

function addStudentWorkstations(
  parent: Group,
  config: ClassroomConfig,
  materials: WorldMaterialLibrary,
  collisionMeshes: Object3D[],
  entities: EntityRegistry,
  walkPathSamples: Vector3[],
  includeComputers: boolean,
): void {
  const { halfL } = classroomHalfExtents(config)
  const rowCount = config.studentRows
  const perRow = config.desksPerRow
  const sideCount = perRow / 2

  const firstRowZ = -halfL + 4.2
  const rowSpacing = 2.15
  const halfAisle = config.aisleWidth / 2
  const deskGap = 0.2

  let stationIndex = 1

  for (let row = 0; row < rowCount; row += 1) {
    const z = firstRowZ + row * rowSpacing

    for (let side = 0; side < 2; side += 1) {
      const sign = side === 0 ? -1 : 1
      for (let n = 0; n < sideCount; n += 1) {
        const x =
          sign *
          (halfAisle +
            config.deskWidth / 2 +
            0.08 +
            n * (config.deskWidth + deskGap))

        const deskId = `classroom.desk.${pad(stationIndex)}`
        const chairId = `classroom.chair.${pad(stationIndex)}`
        const monitorId = `classroom.monitor.${pad(stationIndex)}`

        const desk = createStudentDesk(
          config.deskWidth,
          config.deskDepth,
          config.deskHeight,
          materials,
          deskId,
        )
        desk.group.position.set(x, 0, z)
        parent.add(desk.group)
        entities.register(deskId, desk.group)
        collisionMeshes.push(...desk.collisionMeshes)

        const chair = createChair(materials, chairId)
        chair.group.position.set(x, 0, z + 0.55)
        chair.group.rotation.y = Math.PI
        parent.add(chair.group)
        for (const mesh of chair.collisionMeshes) {
          mesh.userData.entityId = chairId
        }
        entities.register(chairId, chair.group, {
          colliderId: `collision:${chairId}`,
        })
        collisionMeshes.push(...chair.collisionMeshes)

        if (includeComputers) {
          const computer = createComputerWorkstation(materials, monitorId, {
            includeTower: stationIndex % 2 === 1,
          })
          computer.group.position.set(x, 0, z)
          parent.add(computer.group)
          entities.register(monitorId, computer.monitor)
          const keyboard = computer.group.getObjectByName(
            monitorId.replace('monitor', 'keyboard'),
          )
          const mouse = computer.group.getObjectByName(
            monitorId.replace('monitor', 'mouse'),
          )
          if (keyboard) {
            entities.register(
              monitorId.replace('monitor', 'keyboard'),
              keyboard,
            )
          }
          if (mouse) {
            entities.register(monitorId.replace('monitor', 'mouse'), mouse)
          }
        }

        // Keep side aisle samples clear of desk footprints.
        if (n === 0 && side === 0) {
          walkPathSamples.push(new Vector3(0, 0, z + 0.9))
        }

        stationIndex += 1
      }
    }
  }
}

function addProps(
  parent: Group,
  config: ClassroomConfig,
  materials: WorldMaterialLibrary,
  collisionMeshes: Object3D[],
  entities: EntityRegistry,
): void {
  const { halfW, halfL } = classroomHalfExtents(config)

  const clock = createWallClock(config, materials, 'classroom.clock')
  clock.position.set(-halfW + 0.06, 2.5, -halfL + 1.8)
  clock.rotation.y = Math.PI / 2
  parent.add(clock)
  entities.register('classroom.clock', clock)

  const bin = createWasteBin(materials, 'classroom.bin')
  bin.position.set(halfW - 0.45, 0, halfL - 1.1)
  parent.add(bin)
  entities.register('classroom.bin', bin)
  const binCollider = bin.getObjectByName('classroom.bin.collider')
  if (binCollider) {
    collisionMeshes.push(binCollider)
  }

  for (let i = 0; i < 3; i += 1) {
    const outlet = createOutlet(materials, `classroom.outlet.${i + 1}`)
    outlet.position.set(-halfW + 0.03, 0.35, -2 + i * 2.2)
    outlet.rotation.y = Math.PI / 2
    parent.add(outlet)
    entities.register(`classroom.outlet.${i + 1}`, outlet)
  }
}

function createLightFixture(
  materials: WorldMaterialLibrary,
  entityId: string,
): Group {
  const group = new Group()
  group.name = entityId
  const housing = new Mesh(new BoxGeometry(1.2, 0.06, 0.28), materials.fixtureHousing)
  housing.name = `${entityId}.housing`
  const glow = new Mesh(new BoxGeometry(1.08, 0.02, 0.18), materials.fixtureGlow)
  glow.position.y = -0.035
  glow.name = `${entityId}.glow`
  group.add(housing, glow)
  return group
}

function createWhiteboard(
  materials: WorldMaterialLibrary,
  entityId: string,
): Group {
  const group = new Group()
  group.name = entityId
  const board = new Mesh(new BoxGeometry(3.6, 1.4, 0.04), materials.whiteboard)
  board.name = `${entityId}.surface`
  const frame = new Mesh(new BoxGeometry(3.72, 1.52, 0.05), materials.metalPainted)
  frame.position.z = -0.01
  frame.name = `${entityId}.frame`
  const tray = new Mesh(new BoxGeometry(3.4, 0.04, 0.1), materials.metalPainted)
  tray.position.set(0, -0.74, 0.06)
  tray.name = `${entityId}.tray`
  const collider = new Mesh(new BoxGeometry(3.72, 1.55, 0.12), materials.whiteboard)
  collider.visible = false
  collider.name = `${entityId}.collider`
  group.add(frame, board, tray, collider)
  return group
}

function createProjector(
  materials: WorldMaterialLibrary,
  entityId: string,
): Group {
  const group = new Group()
  group.name = entityId
  const body = new Mesh(new BoxGeometry(0.36, 0.14, 0.28), materials.plasticDark)
  body.name = `${entityId}.body`
  const lens = new Mesh(new CylinderGeometry(0.04, 0.04, 0.05, 12), materials.metalPainted)
  lens.rotation.x = Math.PI / 2
  lens.position.set(0, 0, 0.16)
  lens.name = `${entityId}.lens`
  const mount = new Mesh(new BoxGeometry(0.08, 0.2, 0.08), materials.metalPainted)
  mount.position.y = 0.16
  mount.name = `${entityId}.mount`
  group.add(body, lens, mount)
  return group
}

function createRadiator(
  materials: WorldMaterialLibrary,
  entityId: string,
): Group {
  const group = new Group()
  group.name = entityId
  for (let i = 0; i < 6; i += 1) {
    const fin = new Mesh(new BoxGeometry(0.08, 0.45, 0.06), materials.metalPainted)
    fin.position.set(0, 0, (i - 2.5) * 0.09)
    fin.name = `${entityId}.fin.${i + 1}`
    group.add(fin)
  }
  const collider = new Mesh(new BoxGeometry(0.12, 0.5, 0.6), materials.metalPainted)
  collider.visible = false
  collider.name = `${entityId}.collider`
  group.add(collider)
  return group
}

function createWallClock(
  config: ClassroomConfig,
  materials: WorldMaterialLibrary,
  entityId: string,
): Group {
  const group = new Group()
  group.name = entityId
  const face = new Mesh(new CylinderGeometry(0.18, 0.18, 0.03, 24), materials.signPlate)
  face.rotation.x = Math.PI / 2
  face.name = `${entityId}.face`

  // Bake a simple clock face texture with 23:47-ish hands via canvas when available.
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#f5f5f5'
      ctx.beginPath()
      ctx.arc(64, 64, 60, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#222'
      ctx.lineWidth = 3
      ctx.stroke()
      const hours = config.clockHours % 12
      const minutes = config.clockMinutes
      const minuteAngle = (minutes / 60) * Math.PI * 2 - Math.PI / 2
      const hourAngle =
        ((hours + minutes / 60) / 12) * Math.PI * 2 - Math.PI / 2
      ctx.strokeStyle = '#111'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(64, 64)
      ctx.lineTo(64 + Math.cos(hourAngle) * 28, 64 + Math.sin(hourAngle) * 28)
      ctx.stroke()
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(64, 64)
      ctx.lineTo(64 + Math.cos(minuteAngle) * 42, 64 + Math.sin(minuteAngle) * 42)
      ctx.stroke()
      const texture = new CanvasTexture(canvas)
      texture.colorSpace = SRGBColorSpace
      const faceMaterial = materials.signPlate.clone()
      faceMaterial.map = texture
      faceMaterial.needsUpdate = true
      face.material = faceMaterial
    }
  }

  const rim = new Mesh(new CylinderGeometry(0.19, 0.19, 0.04, 24), materials.metalDark)
  rim.rotation.x = Math.PI / 2
  rim.position.z = -0.005
  rim.name = `${entityId}.rim`
  group.add(rim, face)
  return group
}

function createWasteBin(
  materials: WorldMaterialLibrary,
  entityId: string,
): Group {
  const group = new Group()
  group.name = entityId
  const body = new Mesh(new CylinderGeometry(0.14, 0.16, 0.4, 12), materials.metalPainted)
  body.position.y = 0.2
  body.name = `${entityId}.body`
  const collider = new Mesh(new BoxGeometry(0.34, 0.42, 0.34), materials.metalPainted)
  collider.visible = false
  collider.position.y = 0.21
  collider.name = `${entityId}.collider`
  group.add(body, collider)
  return group
}

function createOutlet(
  materials: WorldMaterialLibrary,
  entityId: string,
): Group {
  const group = new Group()
  group.name = entityId
  const plate = new Mesh(new BoxGeometry(0.08, 0.12, 0.01), materials.plastic)
  plate.name = `${entityId}.plate`
  group.add(plate)
  return group
}

function createRoomSign(
  config: ClassroomConfig,
  materials: WorldMaterialLibrary,
): Group {
  const group = new Group()
  group.name = 'classroom.sign'
  const plate = new Mesh(new BoxGeometry(0.42, 0.18, 0.02), materials.signPlate)
  plate.name = 'classroom.sign.plate'
  group.add(plate)

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#f2f2f2'
      ctx.fillRect(0, 0, 256, 128)
      ctx.fillStyle = '#1a1a1a'
      ctx.font = 'bold 48px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(config.roomNumber, 128, 64)
      const texture = new CanvasTexture(canvas)
      texture.colorSpace = SRGBColorSpace
      const mat = materials.signPlate.clone()
      mat.map = texture
      mat.needsUpdate = true
      plate.material = mat
    }
  }

  return group
}

function pad(value: number): string {
  return value.toString().padStart(2, '0')
}

// Re-export default config for docs/tests convenience.
export { DEFAULT_CLASSROOM_CONFIG }

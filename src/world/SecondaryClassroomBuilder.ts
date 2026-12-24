import {
  BoxGeometry,
  Group,
  Mesh,
  PointLight,
  Vector3,
  type Light,
  type Object3D,
} from 'three'
import {
  classroomHalfExtents,
  mergeClassroomConfig,
  type ClassroomConfig,
} from './ClassroomConfig'
import type { EntityRegistry } from './EntityRegistry'
import type { WorldMaterialLibrary } from './WorldMaterials'
import { applyBoxPhysicalUVs } from './materials/SurfaceMapping'
import { buildBaseboard, buildWallSegments } from './architecture/WallBuilder'
import {
  createClassroomDoor,
  type DoorBuild,
} from './architecture/DoorFactory'
import { createChair } from './furniture/ChairFactory'
import { createComputerWorkstation } from './furniture/ComputerFactory'
import {
  createInstructorDesk,
  createStudentDesk,
} from './furniture/DeskFactory'

const PREFIX = 'classroom.second'

export interface SecondaryClassroomBuild {
  group: Group
  config: ClassroomConfig
  doors: DoorBuild[]
  collisionMeshes: Object3D[]
  /** Local-space samples inside the room (apply parent transform for world). */
  interiorSamples: Vector3[]
}

export interface SecondaryClassroomOptions {
  config?: Partial<ClassroomConfig>
  materials: WorldMaterialLibrary
  entities: EntityRegistry
  /** When true, skip the door-wall slabs (corridor already frames the opening). */
  omitDoorWall?: boolean
  onLightCreated?: (info: {
    groupId: string
    light: Light
    baseIntensity: number
  }) => void
}

/**
 * Ordinary lecture classroom for future encounter scripting.
 * Door on local +Z (south); rotate the group in the floor builder as needed.
 */
export function buildSecondaryClassroom(
  options: SecondaryClassroomOptions,
): SecondaryClassroomBuild {
  const config = mergeClassroomConfig({
    width: 7,
    length: 8,
    studentRows: 3,
    desksPerRow: 4,
    aisleWidth: 1.3,
    deskWidth: 1.1,
    deskDepth: 0.6,
    windowCount: 0,
    roomNumber: 'ATA-206',
    vestibuleDepth: 0,
    ...options.config,
  })
  const { materials, entities } = options
  const collisionMeshes: Object3D[] = []
  const doors: DoorBuild[] = []
  const interiorSamples: Vector3[] = []

  const group = new Group()
  group.name = 'ClassroomSecond'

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
  floor.name = `${PREFIX}.floor`
  group.add(floor)
  collisionMeshes.push(floor)
  entities.register(`${PREFIX}.floor`, floor)

  const ceilingGeo = new BoxGeometry(floorW, t, floorD)
  const ceilingTile = materials.ceiling.userData.physicalTileSize as
    | { widthMeters: number; heightMeters: number }
    | undefined
  if (ceilingTile) {
    applyBoxPhysicalUVs(ceilingGeo, floorW, t, floorD, ceilingTile)
  }
  const ceiling = new Mesh(ceilingGeo, materials.ceiling)
  ceiling.position.set(0, h + t / 2, 0)
  ceiling.name = `${PREFIX}.ceiling`
  group.add(ceiling)
  collisionMeshes.push(ceiling)
  entities.register(`${PREFIX}.ceiling`, ceiling)

  // North / west / east solid walls; south has door opening.
  buildWallSegments(
    [
      {
        x: 0,
        y: h / 2,
        z: -halfL - t / 2,
        width: config.width + t * 2,
        height: h,
        depth: t,
        name: `${PREFIX}.wall.north`,
      },
      {
        x: -halfW - t / 2,
        y: h / 2,
        z: 0,
        width: t,
        height: h,
        depth: config.length,
        name: `${PREFIX}.wall.west`,
      },
      {
        x: halfW + t / 2,
        y: h / 2,
        z: 0,
        width: t,
        height: h,
        depth: config.length,
        name: `${PREFIX}.wall.east`,
      },
    ],
    materials.wallPaint,
    group,
    collisionMeshes,
  )
  entities.register(`${PREFIX}.wall.north`, group.getObjectByName(`${PREFIX}.wall.north`)!)
  entities.register(`${PREFIX}.wall.west`, group.getObjectByName(`${PREFIX}.wall.west`)!)
  entities.register(`${PREFIX}.wall.east`, group.getObjectByName(`${PREFIX}.wall.east`)!)

  const doorW = config.doorWidth
  const doorH = config.doorHeight
  const sideWidth = (config.width - doorW) / 2
  const zDoor = halfL + t / 2
  if (!options.omitDoorWall) {
    buildWallSegments(
      [
        {
          x: -doorW / 2 - sideWidth / 2,
          y: h / 2,
          z: zDoor,
          width: sideWidth,
          height: h,
          depth: t,
          name: `${PREFIX}.wall.south.left`,
        },
        {
          x: doorW / 2 + sideWidth / 2,
          y: h / 2,
          z: zDoor,
          width: sideWidth,
          height: h,
          depth: t,
          name: `${PREFIX}.wall.south.right`,
        },
        {
          x: 0,
          y: doorH + (h - doorH) / 2,
          z: zDoor,
          width: doorW,
          height: h - doorH,
          depth: t,
          name: `${PREFIX}.wall.south.header`,
        },
      ],
      materials.wallPaint,
      group,
      collisionMeshes,
    )
  }

  const door = createClassroomDoor(doorW, doorH, materials, {
    entityId: `${PREFIX}.door.main`,
    hingeSide: 'left',
    visionPanel: true,
  })
  door.group.position.set(0, 0, halfL)
  group.add(door.group)
  entities.register(`${PREFIX}.door.main`, door.doorLeaf)
  collisionMeshes.push(...door.frameCollisionMeshes)
  doors.push(door)

  const board = new Mesh(new BoxGeometry(3.2, 1.3, 0.04), materials.whiteboard)
  board.position.set(0, 1.5, -halfL + 0.08)
  board.name = `${PREFIX}.whiteboard`
  const boardCollider = new Mesh(
    new BoxGeometry(3.3, 1.4, 0.1),
    materials.whiteboard,
  )
  boardCollider.visible = false
  boardCollider.position.copy(board.position)
  boardCollider.name = `${PREFIX}.whiteboard.collider`
  group.add(board, boardCollider)
  entities.register(`${PREFIX}.whiteboard`, board)
  collisionMeshes.push(boardCollider)

  const instructorDesk = createInstructorDesk(
    materials,
    `${PREFIX}.desk.instructor`,
  )
  instructorDesk.group.position.set(0, 0, -halfL + 2.4)
  group.add(instructorDesk.group)
  entities.register(`${PREFIX}.desk.instructor`, instructorDesk.group)
  collisionMeshes.push(...instructorDesk.collisionMeshes)

  const instructorChair = createChair(materials, `${PREFIX}.chair.instructor`)
  instructorChair.group.position.set(0, 0, -halfL + 3.0)
  instructorChair.group.rotation.y = Math.PI
  group.add(instructorChair.group)
  for (const mesh of instructorChair.collisionMeshes) {
    mesh.userData.entityId = `${PREFIX}.chair.instructor`
  }
  entities.register(`${PREFIX}.chair.instructor`, instructorChair.group, {
    colliderId: `collision:${PREFIX}.chair.instructor`,
  })
  collisionMeshes.push(...instructorChair.collisionMeshes)

  const firstRowZ = -halfL + 3.6
  const rowSpacing = 1.7
  const halfAisle = config.aisleWidth / 2
  let index = 1
  for (let row = 0; row < config.studentRows; row += 1) {
    const z = firstRowZ + row * rowSpacing
    for (let side = 0; side < 2; side += 1) {
      const sign = side === 0 ? -1 : 1
      for (let n = 0; n < config.desksPerRow / 2; n += 1) {
        const x =
          sign *
          (halfAisle + config.deskWidth / 2 + 0.06 + n * (config.deskWidth + 0.15))
        const pad = index.toString().padStart(2, '0')
        const deskId = `${PREFIX}.desk.${pad}`
        const chairId = `${PREFIX}.chair.${pad}`

        const desk = createStudentDesk(
          config.deskWidth,
          config.deskDepth,
          config.deskHeight,
          materials,
          deskId,
        )
        desk.group.position.set(x, 0, z)
        group.add(desk.group)
        entities.register(deskId, desk.group)
        collisionMeshes.push(...desk.collisionMeshes)

        const chair = createChair(materials, chairId)
        chair.group.position.set(x, 0, z + 0.5)
        chair.group.rotation.y = Math.PI
        group.add(chair.group)
        for (const mesh of chair.collisionMeshes) {
          mesh.userData.entityId = chairId
        }
        entities.register(chairId, chair.group, {
          colliderId: `collision:${chairId}`,
        })
        collisionMeshes.push(...chair.collisionMeshes)

        // Student PCs for Still Working / future room anomalies (independent screen mats).
        const monitorId = `${PREFIX}.monitor.${pad}`
        const computer = createComputerWorkstation(materials, monitorId, {
          includeTower: index % 2 === 1,
        })
        computer.group.position.set(x, 0, z)
        group.add(computer.group)
        entities.register(monitorId, computer.monitor)
        const keyboard = computer.group.getObjectByName(
          monitorId.replace('monitor', 'keyboard'),
        )
        const mouse = computer.group.getObjectByName(
          monitorId.replace('monitor', 'mouse'),
        )
        if (keyboard) {
          entities.register(monitorId.replace('monitor', 'keyboard'), keyboard)
        }
        if (mouse) {
          entities.register(monitorId.replace('monitor', 'mouse'), mouse)
        }

        index += 1
      }
    }
    interiorSamples.push(new Vector3(0, 0, z + 0.7))
  }

  const bank = new PointLight(0xfff1d6, 12, 8, 2)
  bank.position.set(0, h - 0.3, 0)
  bank.name = `${PREFIX}.light.bank`
  group.add(bank)
  options.onLightCreated?.({
    groupId: 'light.classroom.second',
    light: bank,
    baseIntensity: 12,
  })
  entities.register(`${PREFIX}.light.bank`, bank)

  const westBoard = buildBaseboard(
    -halfW + 0.02,
    0,
    0.04,
    config.length,
    materials.baseboard,
    `${PREFIX}.baseboard.west`,
  )
  group.add(westBoard)

  return { group, config, doors, collisionMeshes, interiorSamples }
}

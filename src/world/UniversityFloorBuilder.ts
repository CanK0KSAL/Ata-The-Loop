import {
  AmbientLight,
  Group,
  HemisphereLight,
  Vector3,
  type Object3D,
} from 'three'
import {
  buildClassroom,
  type ClassroomBuild,
} from './ClassroomBuilder'
import { buildCorridor, type CorridorBuild } from './CorridorBuilder'
import { buildSecondaryClassroom } from './SecondaryClassroomBuilder'
import {
  buildCorridorPlan,
  mergeFloorConfig,
  type FloorConfig,
} from './FloorConfig'
import { EntityRegistry } from './EntityRegistry'
import { createWorldMaterials, type WorldMaterialLibrary } from './WorldMaterials'
import { LightGroupRegistry } from './lighting/LightGroupRegistry'
import {
  TriggerZoneRegistry,
  type TriggerZone,
} from './triggers/TriggerZone'
import type { DoorBuild } from './architecture/DoorFactory'
import type { CollisionWorld } from '../physics/CollisionWorld'
import type { DoorAccessMode } from './interaction/DoorController'

export interface FloorDoorSpec {
  build: DoorBuild
  access: DoorAccessMode
  locked?: boolean
  openAngle?: number
}

export interface UniversityFloorBuild {
  group: Group
  config: FloorConfig
  materials: WorldMaterialLibrary
  entities: EntityRegistry
  lights: LightGroupRegistry
  triggers: TriggerZoneRegistry
  collisionMeshes: Object3D[]
  doors: FloorDoorSpec[]
  startClassroom: ClassroomBuild
  corridor: CorridorBuild
  spawnFeet: Vector3
  spawnYawRadians: number
  /** Safe samples: spawn → classroom exit threshold (door open) → corridor → second room. */
  routeSamples: {
      toCorridor: Vector3[]
      corridor: Vector3[]
      toSecondClassroom: Vector3[]
      /** Centreline samples expected clear of prop colliders. */
      corridorClearance: Vector3[]
    }
  stairAnchors: { id: string; position: Vector3 }[]
  /** Handles for anomaly-ready props (content / time APIs). */
  propApis: {
    noticeboards: Array<{
      id: string
      setContent: (content: import('./props/CorridorProps').NoticeboardContent) => void
      restoreContent: () => void
    }>
    clock: {
      setTime: (hours: number, minutes: number) => void
      getTime: () => { hours: number; minutes: number }
      restoreTime: () => void
    } | null
  }
  dispose: () => void
}

/**
 * Assembles the Phase 1.5 prototype floor: start computer classroom,
 * L-shaped corridor, second lecture room, locked stubs, stair anchors.
 */
export function buildUniversityFloor(
  overrides: Partial<FloorConfig> = {},
): UniversityFloorBuild {
  const config = mergeFloorConfig(overrides)
  const plan = buildCorridorPlan(config)
  const materials = createWorldMaterials()
  const entities = new EntityRegistry()
  const lights = new LightGroupRegistry()
  const triggers = new TriggerZoneRegistry()
  const collisionMeshes: Object3D[] = []
  const doors: FloorDoorSpec[] = []

  const group = new Group()
  group.name = 'UniversityFloor'

  const onLightCreated = (info: {
    groupId: string
    light: AmbientLight | HemisphereLight | import('three').Light
    baseIntensity: number
  }) => {
    lights.register(info.groupId, info.light, info.baseIntensity)
  }

  // Low fill — point fixtures carry most illumination (prevents washed walls).
  const ambient = new AmbientLight(0xb8c0c8, 0.06)
  ambient.name = 'floor.light.ambient'
  group.add(ambient)
  lights.register('light.ambient', ambient, 0.06)

  const hemi = new HemisphereLight(0xd8dde4, 0x3a3834, 0.1)
  hemi.position.set(0, config.ceilingHeight, 0)
  hemi.name = 'floor.light.hemi'
  group.add(hemi)
  lights.register('light.hemi', hemi, 0.1)

  const startClassroom = buildClassroom({
    config: config.startClassroom,
    materials,
    entities,
    includeVestibule: false,
    includeFillLights: false,
    lightGroupId: 'light.classroom.start',
    groupName: 'ClassroomStart',
    onLightCreated,
  })
  group.add(startClassroom.group)
  collisionMeshes.push(...startClassroom.collisionMeshes)
  for (const door of startClassroom.doors) {
    doors.push({ build: door, access: 'interactive', locked: false })
  }

  // Floor-level aliases for anomaly / encounter targeting.
  aliasIfPresent(entities, 'classroom.door.main', 'classroom.start.door.main')
  aliasIfPresent(entities, 'classroom.whiteboard', 'classroom.start.whiteboard')
  aliasIfPresent(entities, 'classroom.clock', 'classroom.start.clock')
  aliasIfPresent(entities, 'classroom.sign', 'classroom.start.sign')

  const corridor = buildCorridor({
    config,
    plan,
    materials,
    entities,
    onLightCreated,
  })
  group.add(corridor.group)
  collisionMeshes.push(...corridor.collisionMeshes)
  for (const door of corridor.doors) {
    doors.push({
      build: door,
      access: 'locked',
      locked: true,
      // Doors are rotated PI; open into the corridor (+Z local after rotation → world -Z).
      openAngle: Math.PI / 2,
    })
  }

  const second = buildSecondaryClassroom({
    config: config.secondClassroom,
    materials,
    entities,
    omitDoorWall: true,
    onLightCreated,
  })
  const halfL2 = second.config.length / 2
  // Door local +Z → after yaw π faces −Z (into corridor from the south).
  // Door world ≈ origin + (0,0,−halfL2); place so it meets the corridor opening.
  second.group.rotation.y = Math.PI
  second.group.position.set(
    corridor.openings.secondClassroomDoor.x,
    0,
    corridor.openings.secondClassroomDoor.z + halfL2,
  )
  group.add(second.group)
  collisionMeshes.push(...second.collisionMeshes)
  for (const door of second.doors) {
    doors.push({
      build: door,
      access: 'interactive',
      locked: false,
      // Room rotated PI; keep default open direction into corridor.
      openAngle: Math.PI / 2,
    })
  }

  registerTriggers(triggers, config, plan, corridor, startClassroom, second)

  lights.setProfile(config.lightingProfile)

  const spawnFeet = startClassroom.spawnFeet.clone()
  const routeToCorridor: Vector3[] = [
    spawnFeet.clone(),
    ...startClassroom.walkPathSamples.map((p) => p.clone()),
    new Vector3(0, 0, startClassroom.config.length / 2 - 0.35),
    new Vector3(0, 0, corridor.openings.classroomDoor.z + 0.55),
  ]

  const toSecond: Vector3[] = [
    new Vector3(
      corridor.openings.secondClassroomDoor.x,
      0,
      corridor.openings.secondClassroomDoor.z - 0.85,
    ),
    new Vector3(
      corridor.openings.secondClassroomDoor.x,
      0,
      corridor.openings.secondClassroomDoor.z + 1.4,
    ),
  ]
  // Deep aisle samples inside the second classroom (earlier rows = away from door).
  second.group.updateMatrixWorld(true)
  for (const local of second.interiorSamples.slice(0, 2)) {
    const world = local.clone()
    second.group.localToWorld(world)
    world.y = 0
    toSecond.push(world)
  }

  return {
    group,
    config,
    materials,
    entities,
    lights,
    triggers,
    collisionMeshes,
    doors,
    startClassroom,
    corridor,
    spawnFeet,
    spawnYawRadians: startClassroom.spawnYawRadians,
    routeSamples: {
      toCorridor: routeToCorridor,
      corridor: corridor.walkSamples.map((p) => p.clone()),
      toSecondClassroom: toSecond,
      corridorClearance: corridor.clearanceSamples.map((p) => p.clone()),
    },
    stairAnchors: corridor.stairAnchors,
    propApis: {
      noticeboards: [
        corridor.group.userData.noticeboard01,
        corridor.group.userData.noticeboard02,
        corridor.group.userData.noticeboard03,
      ]
        .filter(Boolean)
        .map(
          (board: {
            group: { name: string }
            setContent: (c: import('./props/CorridorProps').NoticeboardContent) => void
            restoreContent: () => void
          }) => ({
            id: board.group.name,
            setContent: board.setContent,
            restoreContent: board.restoreContent,
          }),
        ),
      clock: corridor.group.userData.clock01
        ? {
            setTime: corridor.group.userData.clock01.setTime,
            getTime: corridor.group.userData.clock01.getTime,
            restoreTime: corridor.group.userData.clock01.restoreTime,
          }
        : null,
    },
    dispose: () => {
      entities.clear()
      lights.clear()
      triggers.clear()
      materials.dispose()
    },
  }
}

export function registerUniversityFloorColliders(
  world: CollisionWorld,
  floor: UniversityFloorBuild,
): string[] {
  const ids: string[] = []
  for (const mesh of floor.collisionMeshes) {
    const id = mesh.userData.entityId
      ? `collision:${mesh.userData.entityId}`
      : `collision:${mesh.name}`
    if (world.getColliderIds().includes(id)) {
      continue
    }
    ids.push(world.registerCollider(mesh, id))
  }
  floor.entities.bindCollisionWorld(world)
  return ids
}

function aliasIfPresent(
  entities: EntityRegistry,
  existingId: string,
  aliasId: string,
): void {
  if (entities.has(existingId) && !entities.has(aliasId)) {
    entities.registerAlias(aliasId, existingId)
  }
}

function registerTriggers(
  triggers: TriggerZoneRegistry,
  config: FloorConfig,
  plan: ReturnType<typeof buildCorridorPlan>,
  corridor: CorridorBuild,
  start: ClassroomBuild,
  second: { group: Group; config: { length: number; width: number; height: number } },
): void {
  const halfL = start.config.length / 2
  const zones: TriggerZone[] = [
    {
      id: 'trigger.classroom.start.exit',
      tags: ['progression', 'encounter'],
      bounds: {
        minX: -0.7,
        maxX: 0.7,
        minY: 0,
        maxY: 2.2,
        minZ: halfL - 0.4,
        maxZ: halfL + 0.8,
      },
    },
    {
      id: 'trigger.corridor.enter',
      tags: ['progression', 'audio'],
      bounds: {
        minX: -1.2,
        maxX: 1.2,
        minY: 0,
        maxY: 2.2,
        minZ: plan.ewNorthZ,
        maxZ: plan.ewSouthZ,
      },
    },
    {
      id: 'trigger.classroom.second.enter',
      tags: ['encounter', 'progression'],
      bounds: {
        minX: corridor.openings.secondClassroomDoor.x - 0.8,
        maxX: corridor.openings.secondClassroomDoor.x + 0.8,
        minY: 0,
        maxY: 2.2,
        minZ: corridor.openings.secondClassroomDoor.z - 0.3,
        maxZ: corridor.openings.secondClassroomDoor.z + 1.2,
      },
    },
    {
      id: 'trigger.stair.west.approach',
      tags: ['progression'],
      bounds: {
        minX: plan.ewMinX,
        maxX: plan.ewMinX + 2.5,
        minY: 0,
        maxY: 2.2,
        minZ: plan.ewNorthZ,
        maxZ: plan.ewSouthZ,
      },
    },
    {
      id: 'trigger.stair.east.approach',
      tags: ['progression'],
      bounds: {
        minX: plan.nsWestX,
        maxX: plan.nsEastX,
        minY: 0,
        maxY: 2.2,
        minZ: plan.nsSouthZ - 2.5,
        maxZ: plan.nsSouthZ,
      },
    },
    {
      id: 'trigger.look.floor.sign',
      tags: ['look'],
      bounds: {
        minX: plan.ewMinX + 0.5,
        maxX: plan.ewMinX + 2.2,
        minY: 0.8,
        maxY: 2.2,
        minZ: plan.ewNorthZ,
        maxZ: plan.ewSouthZ,
      },
    },
  ]

  // Keep second room group referenced for future expansion without unused warnings.
  void second
  void config

  for (const zone of zones) {
    triggers.register(zone)
  }
}

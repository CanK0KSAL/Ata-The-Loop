import { labFinishes } from './architecture/LabFinishes'
import {
  AmbientLight, Box3, Frustum, Matrix4, Sphere, type Camera,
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
import type { WalkSurface } from '../physics/WalkSurface'
import type { DoorAccessMode } from './interaction/DoorController'
import {
  buildStaircase,
  worldWalkSurfaceFromLocal,
  type StaircaseBuild,
} from './architecture/StaircaseBuilder'
import type { StairAccessMode } from './architecture/StaircaseConfig'
import {
  buildDecayDetailLayer,
  type DecayDetailLayer,
} from './decay/DecayDetailLayer'

export interface FloorDoorSpec {
  build: DoorBuild
  access: DoorAccessMode
  locked?: boolean
  openAngle?: number
}

export interface StairConnectionInfo {
  id: string
  role: 'arrival' | 'descent'
  build: StaircaseBuild
  /** Corridor-connected landing (world). */
  corridorSafe: Vector3
  /** Far terminal landing (world). */
  farSafe: Vector3
  /** Turn-stub safe point (world), when present. */
  turnSafe: Vector3 | null
  /** Lower elevation landing (world). */
  lowerSafe: Vector3
  /** Upper elevation landing (world). */
  upperSafe: Vector3
  entranceYaw: number
  lowestY: number
  highestY: number
}

export interface UniversityFloorBuild {
  group: Group
  config: FloorConfig
  materials: WorldMaterialLibrary
  entities: EntityRegistry
  lights: LightGroupRegistry
  triggers: TriggerZoneRegistry
  /** Localized dirt/moisture overlays — opacity from AtmosphereDirector. */
  decayDetails: DecayDetailLayer
  lab: ReturnType<typeof labFinishes>
  collisionMeshes: Object3D[]
  walkSurfaces: WalkSurface[]
  doors: FloorDoorSpec[]
  startClassroom: ClassroomBuild
  corridor: CorridorBuild
  updateClassroomVisibility: (cameraZ: number, camera?: Camera) => void
  staircases: {
    arrival: StairConnectionInfo
    descent: StairConnectionInfo
  }
  spawnFeet: Vector3
  spawnYawRadians: number
  /** Safe recovery feet if the player falls out of the world. */
  recoveryFeet: Vector3
  /** Feet Y below this triggers recovery. */
  worldMinY: number
  /** Lowest valid walking surface Y (before safety margin). */
  lowestValidY: number
  /** Safe samples: spawn → classroom exit threshold (door open) → corridor → second room. */
  routeSamples: {
      toCorridor: Vector3[]
      corridor: Vector3[]
      toSecondClassroom: Vector3[]
      /** Centreline samples expected clear of prop colliders. */
      corridorClearance: Vector3[]
      stairArrivalAscent: Vector3[]
      stairDescentAscent: Vector3[]
      stairArrivalDescent: Vector3[]
      stairDescentDescent: Vector3[]
    }
  stairAnchors: { id: string; position: Vector3 }[]
  /** Handles for anomaly-ready props (content / time APIs). */
  propApis: {
    noticeboards: Array<{
      id: string
      setContent: (content: import('./props/CorridorProps').NoticeboardContent) => void
      restoreContent: () => void
    }>
    floorSigns: Array<{
      id: string
      setFloorLabel: (label: string) => void
      getFloorLabel: () => string
      getDisplayText: () => string
    }>
    clock: {
      setTime: (hours: number, minutes: number) => void
      getTime: () => { hours: number; minutes: number }
      restoreTime: () => void
      getHandAnglesDegrees: () => { hour: number; minute: number }
    } | null
  }
  /** Sync all physical floor plaques to the authoritative logical floor. */
  setLogicalFloorLabel: (floor: number) => void
  applyStairAccessMode: (mode: StairAccessMode) => void
  dispose: () => void
}

/**
 * Assembles the university floor: start classroom, dogleg corridor, second room,
 * opposite-end staircases (Phase 1.6).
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
  const walkSurfaces: WalkSurface[] = []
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

  doors.push({ build: corridor.securityDoor, access: 'interactive', locked: false, openAngle: -Math.PI / 2 })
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
      // Room rotated PI, leaf swings inward along the east jamb.
      openAngle: Math.PI / 2,
    })
  }

  // A glazed door needs a portal test even when the hinge is closed. Only
  // toggle a parent, preserving each child visibility flag, transform and ID.
  group.updateMatrixWorld(true)
  const stations = [startClassroom, second].map((room) => {
    const furniture = new Group()
    furniture.name = room.group.name + '.workstations'
    const items = room.group.children.filter((child) =>
      /\.(chair|desk|monitor)\./.test(child.name),
    )
    room.group.add(furniture)
    // Project a conservative horizontal disc about each pivot. This also covers
    // chairs rotated by The Audience, without touching encounter visibility.
    const discs = items.map(item => {
      const centre = item.getWorldPosition(new Vector3())
      const box = new Box3().setFromObject(item)
      const radius = Math.hypot(
        Math.max(centre.x - box.min.x, box.max.x - centre.x),
        Math.max(centre.z - box.min.z, box.max.z - centre.z),
      ) + 0.12
      const holder = new Group()
      furniture.add(holder)
      holder.add(item)
      return { holder, centre, radius }
    })
    const door = room.doors[0]!
    const opening = new Sphere(door.group.getWorldPosition(new Vector3()).setY(1.05), 1.28)
    return { furniture, door, discs, opening }
  })
  const frustum = new Frustum()
  const vp = new Matrix4()
  const portal = new Sphere(new Vector3(plan.secondClassroomDoorX, 1.53, plan.ewSouthZ), 0.5)
  const updateClassroomVisibility = (cameraZ: number, camera?: Camera) => {
    const x = camera?.position.x ?? 0
    const inside204 = cameraZ <= plan.ewNorthZ + 0.1 && Math.abs(x) <= startClassroom.config.width / 2 + 0.1
    const inside206 = cameraZ >= plan.ewSouthZ - 0.1 &&
      Math.abs(x - portal.center.x) <= second.config.width / 2 + 0.1 && cameraZ <= plan.ewSouthZ + second.config.length
    if (camera) frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const o = plan.office
    corridor.details.office.visible = !camera || corridor.securityDoor.hinge.rotation.y !== 0 ||
      (x >= plan.nsEastX - 0.15 && cameraZ >= o.z0 && cameraZ <= o.z1)
    for (let i = 0; i < stations.length; i++) {
      const { furniture, door, discs, opening } = stations[i]
      const inside = i === 0 ? inside204 : inside206
      const open = door.hinge.rotation.y !== 0
      const side = i === 0 ? -1 : 1
      const distance = (opening.center.z - cameraZ) * side
      const dx = opening.center.x - x
      // The clear aperture spans 211 mm between two 63 mm deep beads.
      const pane = camera && i === 1 && frustum.intersectsSphere(portal) &&
        Math.abs(dx) <= 0.2 + 3.6 * Math.abs(distance)
      // The return wall of the dogleg blocks both portals from the lobby.
      const behindTurn = cameraZ <= plan.waiting.z1 && x <= plan.link.x1
      const visible = !behindTurn && (open ? !camera || frustum.intersectsSphere(opening) : !!pane)
      furniture.visible = inside || (visible && (!camera || distance >= -0.1))
      if (!furniture.visible) continue
      const half = open ? config.doorWidth / 2 + 0.09 : 0.15
      const left = dx - half, right = dx + half
      const l = Math.hypot(distance, left), r = Math.hypot(distance, right)
      for (const { holder, centre, radius } of discs) {
        const depth = side * (centre.z - cameraZ)
        const offset = (centre.x - x) * distance
        holder.visible = !camera || inside || distance < 0.1 ||
          (offset >= depth * left - radius * l && offset <= depth * right + radius * r)
      }
    }
  }

  const nsCenterX = (plan.nsWestX + plan.nsEastX) / 2

  // --- Staircase A: arrival (west) — corridor at bottom, upper at +rise ---
  const arrivalBuild = buildStaircase({
    config: {
      idPrefix: 'staircase.arrival',
      role: 'arrival',
      corridorAttach: 'corridor-at-bottom',
      totalRise: config.floorToFloorRise,
      wallThickness: config.wallThickness,
      openingWidth: plan.stairOpeningWidth,
      openingHeight: plan.stairOpeningHeight,
      clearWidth: 1.8,
    },
    materials,
    entities,
    floorLabel: config.floorLabel,
    includeFireDoor: true,
    onLightCreated,
  })
  const arrivalYaw = -Math.PI / 2
  arrivalBuild.group.position.set(plan.westStairX, 0, plan.route[0].z)
  arrivalBuild.group.rotation.y = arrivalYaw
  group.add(arrivalBuild.group)
  collisionMeshes.push(...arrivalBuild.collisionMeshes)
  for (const localSurface of arrivalBuild.walkSurfaces) {
    walkSurfaces.push(
      worldWalkSurfaceFromLocal(
        localSurface,
        arrivalBuild.group.position,
        arrivalYaw,
      ),
    )
  }

  // --- Staircase B: descent / forward (south stub) — corridor at top, lower at −rise ---
  const descentBuild = buildStaircase({
    config: {
      idPrefix: 'staircase.descent',
      role: 'descent',
      corridorAttach: 'corridor-at-top',
      totalRise: config.floorToFloorRise,
      wallThickness: config.wallThickness,
      openingWidth: plan.stairOpeningWidth,
      openingHeight: plan.stairOpeningHeight,
      clearWidth: 1.8,
    },
    materials,
    entities,
    floorLabel: config.floorLabel,
    includeFireDoor: true,
    onLightCreated,
  })
  const descentYaw = 0
  descentBuild.group.position.set(nsCenterX, 0, plan.nsSouthZ)
  descentBuild.group.rotation.y = descentYaw
  group.add(descentBuild.group)
  collisionMeshes.push(...descentBuild.collisionMeshes)
  for (const localSurface of descentBuild.walkSurfaces) {
    walkSurfaces.push(
      worldWalkSurfaceFromLocal(
        localSurface,
        descentBuild.group.position,
        descentYaw,
      ),
    )
  }

  const toWorld = (stair: StaircaseBuild, local: Vector3, yaw: number): Vector3 => {
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    return new Vector3(
      stair.group.position.x + local.x * cos + local.z * sin,
      stair.group.position.y + local.y,
      stair.group.position.z - local.x * sin + local.z * cos,
    )
  }

  const arrivalCorridor = toWorld(
    arrivalBuild,
    arrivalBuild.corridorSafeLocal,
    arrivalYaw,
  )
  const arrivalFar = toWorld(arrivalBuild, arrivalBuild.farSafeLocal, arrivalYaw)
  const arrivalTurn = arrivalBuild.turnSafeLocal
    ? toWorld(arrivalBuild, arrivalBuild.turnSafeLocal, arrivalYaw)
    : null
  const descentCorridor = toWorld(
    descentBuild,
    descentBuild.corridorSafeLocal,
    descentYaw,
  )
  const descentFar = toWorld(descentBuild, descentBuild.farSafeLocal, descentYaw)
  const descentTurn = descentBuild.turnSafeLocal
    ? toWorld(descentBuild, descentBuild.turnSafeLocal, descentYaw)
    : null

  // Sync legacy corridor anchors to corridor-connected vestibules.
  corridor.stairAnchors[0]!.position.copy(arrivalCorridor)
  corridor.stairAnchors[1]!.position.copy(descentCorridor)
  const westMarker = entities.get('floor.stair.west')
  if (westMarker) {
    westMarker.position.copy(arrivalCorridor)
  }
  const eastMarker = entities.get('floor.stair.east')
  if (eastMarker) {
    eastMarker.position.copy(descentCorridor)
  }
  if (!entities.has('floor.stair.arrival') && entities.has('floor.stair.west')) {
    entities.registerAlias('floor.stair.arrival', 'floor.stair.west')
  }
  if (!entities.has('floor.stair.descent') && entities.has('floor.stair.east')) {
    entities.registerAlias('floor.stair.descent', 'floor.stair.east')
  }

  for (const door of arrivalBuild.doors) {
    doors.push({
      build: door,
      access: 'locked',
      locked: true,
      openAngle: Math.PI / 2,
    })
  }
  for (const door of descentBuild.doors) {
    doors.push({
      build: door,
      access: 'interactive',
      locked: false,
      openAngle: Math.PI / 2,
    })
  }

  const staircases = {
    arrival: {
      id: 'floor.stair.arrival',
      role: 'arrival' as const,
      build: arrivalBuild,
      corridorSafe: arrivalCorridor,
      farSafe: arrivalFar,
      turnSafe: arrivalTurn,
      lowerSafe: arrivalCorridor,
      upperSafe: arrivalFar,
      entranceYaw: arrivalYaw,
      lowestY: arrivalBuild.lowestLocalY,
      highestY: arrivalBuild.highestLocalY,
    },
    descent: {
      id: 'floor.stair.descent',
      role: 'descent' as const,
      build: descentBuild,
      corridorSafe: descentCorridor,
      farSafe: descentFar,
      turnSafe: descentTurn,
      lowerSafe: descentFar,
      upperSafe: descentCorridor,
      entranceYaw: descentYaw,
      lowestY: descentBuild.lowestLocalY,
      highestY: descentBuild.highestLocalY,
    },
  }

  const lowestValidY = Math.min(
    staircases.arrival.lowestY,
    staircases.descent.lowestY,
    0,
  )
  // Safety margin below the lowest valid landing — never inside a stair flight.
  const worldMinY = lowestValidY - 1.5

  const applyStairAccessMode = (mode: StairAccessMode): void => {
    config.stairAccessMode = mode
    // DoorController instances are owned by Game; store desired mode on door specs.
    for (const spec of doors) {
      if (spec.build.entityId === 'staircase.arrival.firedoor') {
        if (mode === 'prologue' || mode === 'sealed') {
          spec.access = 'locked'
          spec.locked = true
        } else {
          spec.access = mode === 'loop' ? 'scripted' : 'interactive'
          spec.locked = false
        }
      }
    }
    group.userData.stairAccessMode = mode
  }
  applyStairAccessMode(config.stairAccessMode)

  registerTriggers(triggers, config, plan, corridor, startClassroom, staircases)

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

  const mapStairSamples = (
    stair: StaircaseBuild,
    yaw: number,
    which: 'along' | 'ascent' | 'descent',
  ): Vector3[] => {
    const locals =
      which === 'ascent'
        ? stair.ascentSamples
        : which === 'along'
          ? stair.alongFlightSamples
          : stair.descentSamples
    return locals.map((local) => toWorld(stair, local, yaw))
  }

  const floorSignApis = [
    corridor.group.userData.floorSignMain,
    corridor.group.userData.floorSignDescent,
    arrivalBuild.group.userData.floorSign,
    descentBuild.group.userData.floorSign,
  ]
    .filter(Boolean)
    .map(
      (sign: {
        group: { name: string }
        setFloorLabel: (label: string) => void
        getFloorLabel: () => string
        getDisplayText: () => string
      }) => ({
        id: sign.group.name,
        setFloorLabel: sign.setFloorLabel,
        getFloorLabel: sign.getFloorLabel,
        getDisplayText: sign.getDisplayText,
      }),
    )

  const lab = labFinishes(second.group,materials,lights)
  const setLogicalFloorLabel = (floorNumber: number): void => {
    const label = String(Math.max(0, Math.floor(floorNumber)))
    config.floorLabel = label
    config.floorName = floorNumber === 0 ? 'Ground floor' : `Floor ${label}`
    for (const sign of floorSignApis) {
      sign.setFloorLabel(label)
    }
  }

  const decayDetails = buildDecayDetailLayer(
    plan,
    entities,
    config.ceilingHeight,
  )
  group.add(decayDetails.group)

  return {
    group,
    config,
    materials,
    entities,
    lights,
    triggers,
    decayDetails, lab,
    collisionMeshes,
    walkSurfaces,
    doors,
    startClassroom,
    corridor,
    updateClassroomVisibility,
    staircases,
    spawnFeet,
    spawnYawRadians: startClassroom.spawnYawRadians,
    recoveryFeet: spawnFeet.clone(),
    worldMinY,
    lowestValidY,
    routeSamples: {
      toCorridor: routeToCorridor,
      corridor: corridor.walkSamples.map((p) => p.clone()),
      toSecondClassroom: toSecond,
      corridorClearance: corridor.clearanceSamples.map((p) => p.clone()),
      stairArrivalAscent: mapStairSamples(arrivalBuild, arrivalYaw, 'ascent'),
      stairDescentAscent: mapStairSamples(descentBuild, descentYaw, 'ascent'),
      stairArrivalDescent: mapStairSamples(arrivalBuild, arrivalYaw, 'descent'),
      stairDescentDescent: mapStairSamples(descentBuild, descentYaw, 'descent'),
    },
    stairAnchors: [
      { id: 'floor.stair.west', position: arrivalCorridor.clone() },
      { id: 'floor.stair.east', position: descentCorridor.clone() },
    ],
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
      floorSigns: floorSignApis,
      clock: corridor.group.userData.clock01
        ? {
            setTime: corridor.group.userData.clock01.setTime,
            getTime: corridor.group.userData.clock01.getTime,
            restoreTime: corridor.group.userData.clock01.restoreTime,
            getHandAnglesDegrees:
              corridor.group.userData.clock01.getHandAnglesDegrees,
          }
        : null,
    },
    setLogicalFloorLabel,
    applyStairAccessMode,
    dispose: () => {
      arrivalBuild.disposeShared?.()
      descentBuild.disposeShared?.()
      corridor.details.dispose()
      corridor.serviceBay.dispose()
      lab.dispose()
      decayDetails.dispose()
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
    if (mesh.userData.oriented) {
      const { width, height, depth } = (mesh as import('three').Mesh<import('three').BoxGeometry>).geometry.parameters
      world.setOrientedBox(id, {
        minX: -width/2, maxX: width/2, minY: -height/2, maxY: height/2, minZ: -depth/2, maxZ: depth/2,
      })
    }
  }
  for (const surface of floor.walkSurfaces) {
    if (!world.getWalkSurfaceIds().includes(surface.id)) {
      world.registerWalkSurface(surface)
    }
  }
  world.setWorldBounds({ minY: floor.worldMinY })
  world.setRecoveryPosition(floor.recoveryFeet)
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
  staircases: UniversityFloorBuild['staircases'],
): void {
  const halfL = start.config.length / 2
  const arrival = staircases.arrival.corridorSafe
  const descent = staircases.descent.corridorSafe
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
        minX: plan.westStairX,
        maxX: plan.westStairX + 2.5,
        minY: 0,
        maxY: 2.2,
        minZ: plan.waiting.z0,
        maxZ: plan.waiting.z1,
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
      id: 'trigger.stair.arrival',
      tags: ['progression', 'loop'],
      bounds: {
        minX: arrival.x - 1.2,
        maxX: arrival.x + 1.2,
        minY: 0,
        maxY: 2.4,
        minZ: arrival.z - 1.2,
        maxZ: arrival.z + 1.2,
      },
    },
    {
      id: 'trigger.stair.descent',
      tags: ['progression', 'loop'],
      bounds: {
        minX: descent.x - 1.2,
        maxX: descent.x + 1.2,
        minY: 0,
        maxY: 2.4,
        minZ: descent.z - 1.2,
        maxZ: descent.z + 1.2,
      },
    },
    {
      id: 'trigger.look.floor.sign',
      tags: ['look'],
      bounds: {
        minX: plan.westStairX + 0.5,
        maxX: plan.westStairX + 2.2,
        minY: 0.8,
        maxY: 2.2,
        minZ: plan.waiting.z0,
        maxZ: plan.waiting.z1,
      },
    },
  ]

  void config

  for (const zone of zones) {
    triggers.register(zone)
  }
}

import { furnishUniversity } from './architecture/UniversityDetails'
import {
  BoxGeometry,
  Group,
  Mesh,
  PointLight,
  Vector3,
  type Light,
  type Material,
  type Object3D,
} from 'three'
import { estimateCorridorWalkLength, type CorridorPlan, type FloorConfig } from './FloorConfig'
import type { EntityRegistry } from './EntityRegistry'
import type { WorldMaterialLibrary } from './WorldMaterials'
import { applyBoxPhysicalUVs } from './materials/SurfaceMapping'
import { Assembly, buildServiceBay } from './architecture/ServiceBay'
import { buildWallSegments } from './architecture/WallBuilder'
import {
  createClassroomDoor,
  type DoorBuild,
} from './architecture/DoorFactory'
import {
  createCorridorBench,
  createCorridorClock,
  createDirectionalSign,
  createFireExtinguisher,
  createFloorIndicator,
  createInfoPlaque,
  createNoticeboard,
  createRoomNumberSign,
  createWallSwitch,
  createWasteBin,
} from './props/CorridorProps'

export interface CorridorBuild {
  plan: CorridorPlan
  securityDoor: DoorBuild
  details: ReturnType<typeof furnishUniversity>
  serviceBay: ReturnType<typeof buildServiceBay>
  group: Group
  doors: DoorBuild[]
  lockedDoorIds: string[]
  collisionMeshes: Object3D[]
  walkSamples: Vector3[]
  /** Samples that must stay clear of prop colliders (centreline). */
  clearanceSamples: Vector3[]
  stairAnchors: { id: string; position: Vector3 }[]
  openings: {
    classroomDoor: { x: number; z: number }
    secondClassroomDoor: { x: number; z: number }
  }
  dimensions: {
    width: number
    walkLengthEstimate: number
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

export function buildCorridor(options: CorridorBuildOptions): CorridorBuild {
  const { config, plan, materials, entities } = options
  const group = new Group()
  group.name = 'Corridor'
  const collisionMeshes: Object3D[] = []
  const doors: DoorBuild[] = []
  const lockedDoorIds: string[] = []
  const walkSamples: Vector3[] = []
  const clearanceSamples: Vector3[] = []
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
    secondClassroomDoorX,
  } = plan

  const { waiting, link, office, archives: lockedSpecs, route } = plan
  const ewDepth = ewSouthZ - ewNorthZ
  const ewCenterZ = route[2].z
  const nsCenterX = route[3].x
  const nsCenterZ = (nsNorthZ + nsSouthZ) / 2
  const arrivalZ = route[0].z
  for (const r of plan.halls) {
    for (const top of [false, true]) {
      addBox(group, top ? materials.ceiling : materials.floor, r.x1 - r.x0, t, r.z1 - r.z0,
        (r.x0 + r.x1) / 2, top ? h + t / 2 : -t / 2, (r.z0 + r.z1) / 2,
        'corridor.segment.' + r.name + (top ? '.ceiling' : '.floor'), collisionMeshes, entities)
    }
  }
  const serviceBay = buildServiceBay(plan, config, materials, collisionMeshes)
  group.add(serviceBay.root)

  // Each run is on the interior face. Headers and jambs leave genuine through-openings.
  function wall(id: string, side: 'N' | 'S' | 'E' | 'W', face: number, a: number, b: number,
    openings: number[] = [], width = doorW, height = doorH) {
    const horizontal = side === 'N' || side === 'S'
    const fixed = face + (side === 'N' || side === 'W' ? -t : t) / 2
    let edge = a
    function span(start: number, end: number, bottom = 0) {
      if (end <= start) return
      const mid = (start + end) / 2
      const name = 'corridor.wall.' + id + (id === 'ew.east' ? '' : '.' + start.toFixed(2))
      const [mesh] = buildWallSegments([{ name,
        x: horizontal ? mid : fixed, y: (h + bottom) / 2, z: horizontal ? fixed : mid,
        width: horizontal ? end - start : t, height: h - bottom, depth: horizontal ? t : end - start,
      }], materials.wallPaint, group, collisionMeshes)
      if (mesh) entities.register(name, mesh)
    }
    for (const c of openings) {
      span(edge, c - width / 2)
      span(c - width / 2, c + width / 2, height)
      edge = c + width / 2
    }
    span(edge, b)
  }
  wall('waiting.west','W',waiting.x0,waiting.z0,waiting.z1,[arrivalZ],plan.stairOpeningWidth,plan.stairOpeningHeight)
  wall('waiting.north','N',waiting.z0,waiting.x0-t,waiting.x1+t,[lockedSpecs[0].x])
  wall('waiting.south','S',waiting.z1,waiting.x0-t,link.x0)
  wall('link.east','E',link.x1,waiting.z0,ewNorthZ)
  wall('link.west','W',link.x0,link.z0+t,ewSouthZ)
  const half = (config.startClassroom.width ?? 8) / 2
  wall('ew.north.west','N',ewNorthZ,link.x1,-half)
  wall('ew.north.east','N',ewNorthZ,half,ewMaxX+t)
  wall('ew.south','S',ewSouthZ,ewMinX-t,nsWestX,[secondClassroomDoorX])
  wall('ew.east','E',ewMaxX,ewNorthZ,ewSouthZ)
  wall('ns.west','W',nsWestX,nsNorthZ+t,nsSouthZ)
  wall('ns.east','E',nsEastX,nsNorthZ,nsSouthZ,[lockedSpecs[1].z,lockedSpecs[2].z,office.doorZ])
  wall('ns.south','S',nsSouthZ,nsWestX-t,nsEastX+t,[nsCenterX],plan.stairOpeningWidth,plan.stairOpeningHeight)

  wall('security.east','E',office.x1,office.z0,office.z1)
  wall('security.north','N',office.z0,office.x0,office.x1+t)
  wall('security.south','S',office.z1,office.x0,office.x1+t)
  for (const top of [false,true]) {
    addBox(group, top ? materials.ceiling : materials.floor, office.x1 - nsEastX, t,
      office.z1 - office.z0, (nsEastX + office.x1) / 2, top ? h + t / 2 : -t / 2,
      (office.z0 + office.z1) / 2, 'security.' + (top ? 'ceiling' : 'floor'), collisionMeshes, entities)
  }
  const securityDoor = createClassroomDoor(doorW, doorH, materials, { entityId: 'security.door.main' })
  securityDoor.group.position.set(nsEastX, 0, office.doorZ)
  securityDoor.group.rotation.y = Math.PI / 2
  group.add(securityDoor.group)
  entities.register(securityDoor.entityId, securityDoor.doorLeaf)
  collisionMeshes.push(...securityDoor.frameCollisionMeshes)

  lockedSpecs.forEach((spec, index) => {
    const recess = new Group()
    recess.position.set(spec.x, 0, spec.z)
    recess.rotation.y = spec.east ? -Math.PI / 2 : 0
    group.add(recess)
    const doorId = `${spec.id}.door`
    const door = createClassroomDoor(doorW, doorH, materials, {
      entityId: doorId,
      hingeSide: 'left',
    })
    door.group.position.set(0, 0, 0)
    door.group.rotation.y = Math.PI
    recess.add(door.group)
    entities.register(doorId, door.doorLeaf)
    collisionMeshes.push(...door.frameCollisionMeshes)
    doors.push(door)
    lockedDoorIds.push(doorId)

    // Reach-in records cupboards. The full-width steel base stops the player
    // at the shelving, with no walkable pocket behind a locked leaf.
    const solid = (name: string, mat: Material, w: number, height: number,
      depth: number, dx: number, y: number, inset: number) =>
      addBox(recess, mat, w, height, depth, dx, y, -inset,
        spec.id + '.' + name, collisionMeshes, entities)
    const depth = 0.88
    solid('floor', materials.floor, doorW, t, depth, 0, -t / 2, depth / 2)
    solid('ceiling', materials.ceiling, doorW, t, depth, 0, h + t / 2, depth / 2)
    solid('rear', materials.wallPaint, doorW + 2 * t, h, t, 0, h / 2, depth + t / 2)
    for (const side of [-1, 1]) {
      solid('side.' + side, materials.wallPaint, t, h, depth - t,
        side * (doorW + t) / 2, h / 2, (depth + t) / 2)
    }
    solid('cabinet', materials.metalPainted, doorW, 0.69, 0.59, 0, 0.345, 0.565)
    const shelves = new Assembly()
    recess.add(shelves)
    const files = new Assembly()
    if (index === 2) {
      recess.add(files)
      entities.register('archive.212.files',files)
    }
    let contents = shelves
    const detail = (mat: Material, w: number, height: number, d: number,
      dx: number, y: number, inset: number) => {
      contents.box(mat, w, height, d, dx, y, -inset)
    }
    for (let row = 0; row < 3; row++) {
      const y = 0.71 + row * 0.44
      detail(materials.metalDark, doorW, 0.04, 0.57, 0, y, 0.56)
      for (const side of [-1, 1]) {
        if (row === index && side === 1) continue
        contents = index === 2 && side === -1 && row === 2 ? files : shelves
        const x = side * doorW * 0.223
        const inset = 0.53 + 0.03 * ((row + side + index + 1) % 3)
        const height = 0.24 + 0.045 * ((row + index) % 3)
        const bottom = y + 0.02
        detail(materials.corkBoard, 0.39, height, 0.42, x, bottom + height / 2, inset)
        detail(materials.woodDark, 0.405, 0.035, 0.435, x, bottom + height, inset)
        detail(materials.signPlate, 0.145, 0.056, 0.006, x, bottom + 0.11, inset - 0.212)
        detail(materials.metalDark, 0.085, 0.022, 0.007, x, bottom + 0.18, inset - 0.212)
        contents = shelves
      }
    }

    if (index === 2) files.bake()
    shelves.bake()
    // Mount clear of the door leaf / frame (plate ≈0.48 wide → ≥0.95 from centre).
    const sign = createRoomNumberSign(
      materials,
      `${spec.id}.sign`,
      spec.label,
    )
    sign.position.set(-0.85, 0, 0.02)
    recess.add(sign)
    entities.register(`${spec.id}.sign`, sign)
  })

  // ATA-204 / ATA-206 corridor-facing room signs (flush, clear of frames).
  const sign204 = createRoomNumberSign(materials, 'corridor.sign.ata204', 'ATA-204')
  sign204.position.set(-1.05, -0.26, ewNorthZ + 0.02) // Below the service return line.
  group.add(sign204)
  entities.register('corridor.sign.ata204', sign204)

  const sign206 = createRoomNumberSign(materials, 'corridor.sign.ata206', 'ATA-206')
  sign206.position.set(secondClassroomDoorX + 1.05, 0, ewSouthZ - 0.02)
  sign206.rotation.y = Math.PI
  group.add(sign206)
  entities.register('corridor.sign.ata206', sign206)

  // --- Section B: Waiting area (against south wall, west of classrooms) ---
  // Mount offset: local +Z faces into corridor after yaw π, so sit just off the wall face.
  const southMountZ = ewSouthZ - 0.04
  const board = createNoticeboard(materials, 'corridor.noticeboard.01')
  board.group.position.set(waiting.x0 + 5.95, 0, waiting.z1 - 0.04)
  board.group.rotation.y = Math.PI
  group.add(board.group)
  entities.register('corridor.noticeboard.01', board.group)
  group.userData.noticeboard01 = board
  collisionMeshes.push(...board.collisionMeshes)

  const plaque = createInfoPlaque(
    materials,
    'corridor.plaque.01',
    'ATA Building\nQuiet hours\nafter 22:00',
  )
  plaque.position.set(waiting.x0 + 7.23, 0, waiting.z1 - 0.04)
  plaque.rotation.y = Math.PI
  group.add(plaque)
  entities.register('corridor.plaque.01', plaque)

  const bench = createCorridorBench(materials, 'corridor.bench.01', 1.8)
  bench.group.position.set(waiting.x0 + 5.9, 0, waiting.z1 - 0.32)
  bench.group.rotation.y = Math.PI
  group.add(bench.group)
  entities.register('corridor.bench.01', bench.group, {
    colliderId: 'collision:corridor.bench.01',
  })
  for (const mesh of bench.collisionMeshes) {
    mesh.userData.entityId = 'corridor.bench.01'
    mesh.userData.oriented = true
  }
  collisionMeshes.push(...bench.collisionMeshes)

  const bin = createWasteBin(materials, 'corridor.bin.01')
  bin.group.position.set(waiting.x0 + 4.65, 0, waiting.z1 - 0.28)
  group.add(bin.group)
  entities.register('corridor.bin.01', bin.group, {
    colliderId: 'collision:corridor.bin.01',
  })
  collisionMeshes.push(...bin.collisionMeshes)

  const extinguisher = createFireExtinguisher(
    materials,
    'corridor.extinguisher.01',
  )
  extinguisher.group.position.set(-5.4, 0, southMountZ)
  extinguisher.group.rotation.y = Math.PI
  group.add(extinguisher.group)
  entities.register('corridor.extinguisher.01', extinguisher.group, {
    colliderId: 'collision:corridor.extinguisher.01',
  })
  collisionMeshes.push(...extinguisher.collisionMeshes)

  const clock = createCorridorClock(materials, 'corridor.clock.01', 23, 47)
  clock.group.position.set(waiting.x0 + 4.1, 0, waiting.z1 - 0.04)
  clock.group.rotation.y = Math.PI
  group.add(clock.group)
  entities.register('corridor.clock.01', clock.group)
  group.userData.clock01 = clock

  const wallSwitch = createWallSwitch(materials, 'corridor.switch.01')
  wallSwitch.position.set(0.9, 0, ewNorthZ + 0.02)
  group.add(wallSwitch)
  entities.register('corridor.switch.01', wallSwitch)

  // --- Section A: classroom noticeboard on south wall near ATA-204 ---
  const boardClass = createNoticeboard(
    materials,
    'corridor.noticeboard.02',
    1.2,
    0.85,
    {
      papers: [
        {
          title: 'Laboratory Opening Hours',
          body: 'Mon–Fri 08:00–22:00\nSat 10:00–16:00\nSun closed',
          paperColor: '#f7f3ea',
        },
        {
          title: 'Student Workshop',
          body: '3D prototyping\nThu 17:00 Lab 206\nBring student ID',
          paperColor: '#eef4f8',
        },
      ],
    },
  )
  boardClass.group.position.set(-1.8, 0, southMountZ)
  boardClass.group.rotation.y = Math.PI
  group.add(boardClass.group)
  entities.register('corridor.noticeboard.02', boardClass.group)
  group.userData.noticeboard02 = boardClass
  collisionMeshes.push(...boardClass.collisionMeshes)

  // Radiator on EW south wall west of the NS junction (was floating in the bend).
  const radiator = new Mesh(
    new BoxGeometry(0.9, 0.5, 0.12),
    materials.metalPainted,
  )
  radiator.position.set(5.2, 0.28, ewSouthZ - 0.08)
  radiator.name = 'corridor.radiator.01'
  group.add(radiator)
  entities.register('corridor.radiator.01', radiator)
  collisionMeshes.push(radiator)

  // --- Section C: quiet wing landmark ---
  const quietBoard = createNoticeboard(
    materials,
    'corridor.noticeboard.03',
    1.1,
    0.8,
    {
      papers: [
        {
          title: 'University Announcements',
          body: 'Library renovation\nFloor 2 closed\nuntil 12 Jan',
          paperColor: '#f3efe6',
        },
        {
          title: 'Student Project Exhibition',
          body: 'Atrium gallery\n18–20 Dec\nOpen to public',
          paperColor: '#eef2f7',
        },
      ],
    },
  )
  quietBoard.group.position.set(nsWestX + 0.04, 0, nsCenterZ - 1.5)
  quietBoard.group.rotation.y = Math.PI / 2
  group.add(quietBoard.group)
  entities.register('corridor.noticeboard.03', quietBoard.group, { colliderId: 'collision:corridor.noticeboard.03' })
  group.userData.noticeboard03 = quietBoard
  collisionMeshes.push(...quietBoard.collisionMeshes)

  // --- Section D: stair approaches / signage ---
  // Floor sign on south wall near west stair opening (arrival / A approach).
  const floorSignMain = createFloorIndicator(
    materials,
    'floor.sign.main',
    config.floorLabel,
  )
  floorSignMain.group.position.set(waiting.x0 + 1.35, 0, waiting.z1 - 0.04)
  floorSignMain.group.rotation.y = Math.PI
  group.add(floorSignMain.group)
  entities.register('floor.sign.main', floorSignMain.group)
  group.userData.floorSignMain = floorSignMain

  // Floor sign near descent / B stair so both arrival directions show the number.
  const floorSignDescent = createFloorIndicator(
    materials,
    'floor.sign.descent',
    config.floorLabel,
  )
  floorSignDescent.group.position.set(nsWestX + 0.04, 0, nsSouthZ - 1.55)
  floorSignDescent.group.rotation.y = Math.PI / 2
  group.add(floorSignDescent.group)
  entities.register('floor.sign.descent', floorSignDescent.group)
  group.userData.floorSignDescent = floorSignDescent

  // West / Staircase A approach (south wall faces north into corridor).
  // Viewer facing the sign looks south: right = west toward Stairwell A ascent.
  const exitSign = createDirectionalSign(
    materials,
    'corridor.sign.exit.west',
    'STAIRWELL A · UPPER FLOORS →',
  )
  exitSign.position.set(waiting.x0 + 2.8, 0, waiting.z1 - 0.04)
  exitSign.rotation.y = Math.PI
  group.add(exitSign)
  entities.register('corridor.sign.exit.west', exitSign)

  // NS west wall near B: face looks east; viewer looking west: left = south = B.
  const stairsEast = createDirectionalSign(
    materials,
    'corridor.sign.stairs.east',
    'STAIRWELL B · EXIT / LOWER ←',
  )
  stairsEast.position.set(nsWestX + 0.04, 0, nsSouthZ - 2.4)
  stairsEast.rotation.y = Math.PI / 2
  group.add(stairsEast)
  entities.register('corridor.sign.stairs.east', stairsEast)

  // EW north wall near L-corner: face looks south; viewer looking north: right = east → B wing.
  const stairsCorner = createDirectionalSign(
    materials,
    'corridor.sign.stairs.corner',
    'TO STAIRWELL B →',
  )
  stairsCorner.position.set(ewMaxX - 1.5, 0, ewNorthZ + 0.04)
  group.add(stairsCorner)
  entities.register('corridor.sign.stairs.corner', stairsCorner)

  // Legacy + Phase 1.6 anchor markers (geometry comes from StaircaseBuilder).
  const westAnchor = new Group()
  westAnchor.name = 'floor.stair.west'
  westAnchor.position.set(waiting.x0 + 1.0, 0, arrivalZ)
  westAnchor.userData.stairConnection = 'arrival'
  westAnchor.userData.phase = '1.6'
  group.add(westAnchor)
  entities.register('floor.stair.west', westAnchor)

  const eastAnchor = new Group()
  eastAnchor.name = 'floor.stair.east'
  eastAnchor.position.set(nsCenterX, 0, nsSouthZ - 1.0)
  eastAnchor.userData.stairConnection = 'descent'
  eastAnchor.userData.phase = '1.6'
  group.add(eastAnchor)
  entities.register('floor.stair.east', eastAnchor)

  // --- Lighting: fewer, weaker, localized pools ---
  const mainFixtures = [
    { x: waiting.x0 + 1.65, z: arrivalZ },
    { x: route[1].x - 2.85, z: arrivalZ },
    { x: route[1].x, z: link.z0 + 0.3 },
    { x: -3.2, z: ewCenterZ },
    { x: 0.2, z: ewCenterZ },
    { x: 3.5, z: ewCenterZ, secondary: true },
    { x: nsCenterX - 0.55, z: ewCenterZ },
    { x: nsCenterX, z: nsNorthZ + 2.1 },
    { x: nsCenterX, z: office.doorZ },
    { x: nsCenterX, z: nsSouthZ - 1.65 },
  ]

  mainFixtures.forEach((fx, i) => {
    const id = `corridor.light.${(i + 1).toString().padStart(2, '0')}`
    const fixture = createFluorescent(materials, id)
    const inBay = fx.z === ewCenterZ && fx.x > serviceBay.start && fx.x < serviceBay.end
    if (inBay) serviceBay.mountFixture(fx.x, fx.z)
    const ceilingY = inBay ? serviceBay.soffit : h - 0.255
    fixture.position.set(fx.x, ceilingY - 0.08, fx.z)
    if (Math.abs(fx.x - nsCenterX) < 0.1 || i === 2) {
      fixture.rotation.y = Math.PI / 2
    }
    group.add(fixture)
    entities.register(id, fixture)

    const intensity = inBay ? (fx.secondary ? 6.4 : 8.6) : (fx.secondary ? 7.5 : 10)
    const tint = inBay ? (fx.secondary ? 0xffe6bc : 0xe4f6ff) : 0xfff1d6
    const light = new PointLight(tint, intensity, inBay ? 5.3 : 7.5, 2)
    light.position.set(fx.x, ceilingY - 0.35, fx.z)
    light.name = `${id}.point`
    group.add(light)
    options.onLightCreated?.({
      groupId: fx.secondary ? 'light.corridor.secondary' : 'light.corridor',
      light,
      baseIntensity: intensity,
    })
  })

  serviceBay.bake()
  const details = furnishUniversity(options, group, collisionMeshes)

  // Walk / clearance samples along centreline (away from wall props).
  for (let i = 1; i < route.length; i++) {
    const start = route[i - 1], end = route[i]
    const count = Math.ceil(start.distanceTo(end))
    for (let j = i === 1 ? 1 : 0; j < count; j++) {
      const p = start.clone().lerp(end, j / count)
      walkSamples.push(p)
      clearanceSamples.push(p.clone())
    }
  }
  return {
    group, plan, securityDoor,
    serviceBay, details,
    doors,
    lockedDoorIds,
    collisionMeshes,
    walkSamples,
    clearanceSamples,
    stairAnchors: [
      { id: 'floor.stair.west', position: westAnchor.position.clone() },
      { id: 'floor.stair.east', position: eastAnchor.position.clone() },
    ],
    openings: {
      classroomDoor: { x: 0, z: ewNorthZ },
      secondClassroomDoor: { x: secondClassroomDoorX, z: ewSouthZ },
    },
    dimensions: {
      width: ewDepth,
      walkLengthEstimate: estimateCorridorWalkLength(plan),
    },
  }
}

function addBox(
  parent: Group,
  material: Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  name: string,
  collisionMeshes: Object3D[],
  entities: EntityRegistry,
): Mesh {
  const geometry = new BoxGeometry(w, h, d)
  const tile = (material as { userData?: { physicalTileSize?: { widthMeters: number; heightMeters: number } } })
    .userData?.physicalTileSize
  if (tile) {
    applyBoxPhysicalUVs(geometry, w, h, d, tile)
  }
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.name = name
  parent.add(mesh)
  collisionMeshes.push(mesh)
  entities.register(name, mesh)
  return mesh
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

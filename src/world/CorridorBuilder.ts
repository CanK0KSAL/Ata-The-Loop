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
import type { CorridorPlan, FloorConfig } from './FloorConfig'
import type { EntityRegistry } from './EntityRegistry'
import type { WorldMaterialLibrary } from './WorldMaterials'
import { applyBoxPhysicalUVs } from './materials/SurfaceMapping'
import { buildServiceBay } from './architecture/ServiceBay'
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

/**
 * Spacious L-shaped university corridor (Phase 1.5.1).
 * Sections: waiting → classrooms → quiet wing → stair approaches.
 */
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
    sections,
  } = plan

  const ewDepth = ewSouthZ - ewNorthZ
  const ewLength = ewMaxX - ewMinX
  const ewCenterX = (ewMinX + ewMaxX) / 2
  const ewCenterZ = (ewNorthZ + ewSouthZ) / 2
  const nsDepth = nsSouthZ - nsNorthZ
  const nsWidth = nsEastX - nsWestX
  const nsCenterX = (nsWestX + nsEastX) / 2
  const nsCenterZ = (nsNorthZ + nsSouthZ) / 2

  // --- Shell: EW main hallway ---
  addBox(
    group,
    materials.floor,
    ewLength + t * 2,
    t,
    ewDepth,
    ewCenterX,
    -t / 2,
    ewCenterZ,
    'corridor.segment.ew.floor',
    collisionMeshes,
    entities,
  )
  addBox(
    group,
    materials.ceiling,
    ewLength + t * 2,
    t,
    ewDepth,
    ewCenterX,
    h + t / 2,
    ewCenterZ,
    'corridor.segment.ew.ceiling',
    collisionMeshes,
    entities,
  )
  const serviceBay = buildServiceBay(plan, config, materials, collisionMeshes)
  group.add(serviceBay.root)
  addCeilingRails(group, materials, (ewMinX + serviceBay.start) / 2, serviceBay.start - ewMinX, ewNorthZ, ewSouthZ, h, 'west')
  addCeilingRails(group, materials, (ewMaxX + serviceBay.end) / 2, ewMaxX - serviceBay.end, ewNorthZ, ewSouthZ, h, 'east')

  // North wall only outside classroom footprint (avoid double colliders).
  const classroomHalfW = 4
  const northZ = ewNorthZ - t / 2
  const lockedSpecs = [
    { x: -9.2, label: '208', id: 'room.locked.01' },
    { x: -6.4, label: '210', id: 'room.locked.02' },
    { x: 7.2, label: '212', id: 'room.locked.03' },
  ]
  // Split both layers of the wall. A continuous dado would seal the lower
  // half of an otherwise open cupboard.
  for (const [start, end] of [[ewMinX, -classroomHalfW], [classroomHalfW, ewMaxX]]) {
    let left = start
    const span = (right: number) => {
      const x = (left + right) / 2
      const width = right - left
      const id = `corridor.wall.ew.north.${left}`
      buildWallSegments([{ x, y: h / 2, z: northZ, width, height: h, depth: t, name: id }],
        materials.wallPaint, group, collisionMeshes)
      addDadoBand(group, materials, x, northZ + 0.01, width, t * 0.6, id + '.dado')
    }
    for (const spec of lockedSpecs) {
      if (spec.x <= start || spec.x >= end) continue
      span(spec.x - doorW / 2)
      left = spec.x + doorW / 2
      addBox(group, materials.wallPaint, doorW, h - doorH, t, spec.x,
        (h + doorH) / 2, northZ, spec.id + '.header', collisionMeshes, entities)
    }
    span(end)
  }

  // South wall of EW hallway with a real opening for ATA-206.
  // BUG FIX (1.5.2): previous continuous slab ewMinX→nsWestX sealed the doorway.
  const southWallZ = ewSouthZ + t / 2
  const secondDoorLeft = secondClassroomDoorX - doorW / 2
  const secondDoorRight = secondClassroomDoorX + doorW / 2
  buildWallSegments(
    [
      {
        x: (ewMinX + secondDoorLeft) / 2,
        y: h / 2,
        z: southWallZ,
        width: Math.max(secondDoorLeft - ewMinX, 0.05),
        height: h,
        depth: t,
        name: 'corridor.wall.ew.south.west',
      },
      {
        x: secondClassroomDoorX,
        y: doorH + (h - doorH) / 2,
        z: southWallZ,
        width: doorW,
        height: Math.max(h - doorH, 0.05),
        depth: t,
        name: 'corridor.wall.ew.south.second.header',
      },
      {
        x: (secondDoorRight + nsWestX) / 2,
        y: h / 2,
        z: southWallZ,
        width: Math.max(nsWestX - secondDoorRight, 0.05),
        height: h,
        depth: t,
        name: 'corridor.wall.ew.south.mid',
      },
    ],
    materials.wallPaint,
    group,
    collisionMeshes,
  )

  // West end — opening into Staircase A (arrival).
  {
    const openW = plan.stairOpeningWidth
    const openH = plan.stairOpeningHeight
    const sideDepth = Math.max((ewDepth - openW) / 2, 0.05)
    buildWallSegments(
      [
        {
          x: ewMinX - t / 2,
          y: h / 2,
          z: ewNorthZ + sideDepth / 2,
          width: t,
          height: h,
          depth: sideDepth,
          name: 'corridor.wall.ew.west.north',
        },
        {
          x: ewMinX - t / 2,
          y: h / 2,
          z: ewSouthZ - sideDepth / 2,
          width: t,
          height: h,
          depth: sideDepth,
          name: 'corridor.wall.ew.west.south',
        },
        {
          x: ewMinX - t / 2,
          y: openH + (h - openH) / 2,
          z: ewCenterZ,
          width: t,
          height: Math.max(h - openH, 0.05),
          depth: openW,
          name: 'corridor.wall.ew.west.header',
        },
      ],
      materials.wallPaint,
      group,
      collisionMeshes,
    )
  }

  // EW east terminal wall — seals the main hallway end at ewMaxX.
  // The NS east wall only covers the quiet wing; this closes the exposed
  // EW east boundary (ewNorthZ → ewSouthZ) so the player cannot walk into void.
  addBox(
    group,
    materials.wallPaint,
    t,
    h,
    ewDepth,
    ewMaxX + t / 2,
    h / 2,
    ewCenterZ,
    'corridor.wall.ew.east',
    collisionMeshes,
    entities,
  )
  addDadoBand(
    group,
    materials,
    ewMaxX + t / 2 - 0.01,
    ewCenterZ,
    t * 0.6,
    ewDepth,
    'corridor.dado.ew.east',
  )

  // --- Shell: NS quiet wing ---
  addBox(
    group,
    materials.floor,
    nsWidth,
    t,
    nsDepth + t,
    nsCenterX,
    -t / 2,
    nsCenterZ,
    'corridor.segment.ns.floor',
    collisionMeshes,
    entities,
  )
  addBox(
    group,
    materials.ceiling,
    nsWidth,
    t,
    nsDepth + t,
    nsCenterX,
    h + t / 2,
    nsCenterZ,
    'corridor.segment.ns.ceiling',
    collisionMeshes,
    entities,
  )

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
    ],
    materials.wallPaint,
    group,
    collisionMeshes,
  )

  // South end — opening into Staircase B (descent / forward).
  {
    const openW = plan.stairOpeningWidth
    const openH = plan.stairOpeningHeight
    const sideW = Math.max((nsWidth - openW) / 2, 0.05)
    buildWallSegments(
      [
        {
          x: nsWestX + sideW / 2,
          y: h / 2,
          z: nsSouthZ + t / 2,
          width: sideW,
          height: h,
          depth: t,
          name: 'corridor.wall.ns.south.west',
        },
        {
          x: nsEastX - sideW / 2,
          y: h / 2,
          z: nsSouthZ + t / 2,
          width: sideW,
          height: h,
          depth: t,
          name: 'corridor.wall.ns.south.east',
        },
        {
          x: nsCenterX,
          y: openH + (h - openH) / 2,
          z: nsSouthZ + t / 2,
          width: openW,
          height: Math.max(h - openH, 0.05),
          depth: t,
          name: 'corridor.wall.ns.south.header',
        },
      ],
      materials.wallPaint,
      group,
      collisionMeshes,
    )
  }

  // --- Locked rooms (north wall, classroom section + waiting) ---
  lockedSpecs.forEach((spec, index) => {
    const doorId = `${spec.id}.door`
    const door = createClassroomDoor(doorW, doorH, materials, {
      entityId: doorId,
      hingeSide: 'left',
    })
    door.group.position.set(spec.x, 0, ewNorthZ)
    door.group.rotation.y = Math.PI
    group.add(door.group)
    entities.register(doorId, door.doorLeaf)
    collisionMeshes.push(...door.frameCollisionMeshes)
    doors.push(door)
    lockedDoorIds.push(doorId)

    // Reach-in records cupboards. The full-width steel base stops the player
    // at the shelving, with no walkable pocket behind a locked leaf.
    const solid = (name: string, mat: Material, w: number, height: number,
      depth: number, dx: number, y: number, inset: number) =>
      addBox(group, mat, w, height, depth, spec.x + dx, y, ewNorthZ - inset,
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
    const detail = (mat: Material, w: number, height: number, d: number,
      dx: number, y: number, inset: number) => {
      const part = new Mesh(new BoxGeometry(w, height, d), mat)
      part.position.set(spec.x + dx, y, ewNorthZ - inset)
      group.add(part)
    }
    for (let row = 0; row < 3; row++) {
      const y = 0.71 + row * 0.44
      detail(materials.metalDark, doorW, 0.04, 0.57, 0, y, 0.56)
      for (const side of [-1, 1]) {
        if (row === index && side === 1) continue
        const x = side * doorW * 0.223
        const inset = 0.53 + 0.03 * ((row + side + index + 1) % 3)
        const height = 0.24 + 0.045 * ((row + index) % 3)
        const bottom = y + 0.02
        detail(materials.corkBoard, 0.39, height, 0.42, x, bottom + height / 2, inset)
        detail(materials.woodDark, 0.405, 0.035, 0.435, x, bottom + height, inset)
        detail(materials.signPlate, 0.145, 0.056, 0.006, x, bottom + 0.11, inset - 0.212)
        detail(materials.metalDark, 0.085, 0.022, 0.007, x, bottom + 0.18, inset - 0.212)
      }
    }

    // Mount clear of the door leaf / frame (plate ≈0.48 wide → ≥0.95 from centre).
    const sign = createRoomNumberSign(
      materials,
      `${spec.id}.sign`,
      spec.label,
    )
    sign.position.set(spec.x - 0.95, 0, ewNorthZ + 0.02)
    group.add(sign)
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
  board.group.position.set(-8.2, 0, southMountZ)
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
  plaque.position.set(-6.6, 0, southMountZ)
  plaque.rotation.y = Math.PI
  group.add(plaque)
  entities.register('corridor.plaque.01', plaque)

  const bench = createCorridorBench(materials, 'corridor.bench.01', 1.8)
  bench.group.position.set(-10.2, 0, ewSouthZ - 0.32)
  bench.group.rotation.y = Math.PI
  group.add(bench.group)
  entities.register('corridor.bench.01', bench.group, {
    colliderId: 'collision:corridor.bench.01',
  })
  for (const mesh of bench.collisionMeshes) {
    mesh.userData.entityId = 'corridor.bench.01'
  }
  collisionMeshes.push(...bench.collisionMeshes)

  const bin = createWasteBin(materials, 'corridor.bin.01')
  bin.group.position.set(-11.2, 0, ewSouthZ - 0.28)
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
  clock.group.position.set(-7.4, 0, southMountZ)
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
  entities.register('corridor.noticeboard.03', quietBoard.group)
  group.userData.noticeboard03 = quietBoard
  collisionMeshes.push(...quietBoard.collisionMeshes)

  // --- Section D: stair approaches / signage ---
  // Floor sign on south wall near west stair opening (arrival / A approach).
  const floorSignMain = createFloorIndicator(
    materials,
    'floor.sign.main',
    config.floorLabel,
  )
  floorSignMain.group.position.set(ewMinX + 1.35, 0, ewSouthZ - 0.04)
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
  exitSign.position.set(ewMinX + 2.8, 0, ewSouthZ - 0.04)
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
  westAnchor.position.set(ewMinX + 1.0, 0, ewCenterZ)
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
  const mainFixtures: Array<{ x: number; z: number; secondary?: boolean }> = [
    { x: -12.2, z: ewCenterZ },
    { x: -9.5, z: ewCenterZ },
    { x: -6.5, z: ewCenterZ, secondary: true },
    { x: -3.2, z: ewCenterZ },
    { x: 0.2, z: ewCenterZ },
    { x: 3.5, z: ewCenterZ, secondary: true },
    { x: 6.8, z: ewCenterZ },
    { x: nsCenterX, z: nsNorthZ + 2.5 },
    { x: nsCenterX, z: nsNorthZ + 5.5, secondary: true },
    { x: nsCenterX, z: nsSouthZ - 2.8 },
  ]

  mainFixtures.forEach((fx, i) => {
    const id = `corridor.light.${(i + 1).toString().padStart(2, '0')}`
    const fixture = createFluorescent(materials, id)
    const inBay = fx.x > serviceBay.start && fx.x < serviceBay.end
    if (inBay) serviceBay.mountFixture(fx.x, fx.z)
    const ceilingY = inBay ? serviceBay.soffit : h
    fixture.position.set(fx.x, ceilingY - 0.08, fx.z)
    if (Math.abs(fx.x - nsCenterX) < 0.1) {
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

  // Walk / clearance samples along centreline (away from wall props).
  for (let x = ewMinX + 1.8; x <= ewMaxX - 0.5; x += 1.1) {
    const p = new Vector3(x, 0, ewCenterZ)
    walkSamples.push(p)
    clearanceSamples.push(p.clone())
  }
  for (let z = nsNorthZ + 1.0; z <= nsSouthZ - 1.4; z += 1.1) {
    const p = new Vector3(nsCenterX, 0, z)
    walkSamples.push(p)
    clearanceSamples.push(p.clone())
  }

  void sections

  return {
    group,
    serviceBay,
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
      walkLengthEstimate: ewLength + nsDepth,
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

function addCeilingRails(
  parent: Group,
  materials: WorldMaterialLibrary,
  centerX: number,
  length: number,
  northZ: number,
  southZ: number,
  height: number,
  tag: string,
): void {
  const depth = southZ - northZ
  for (let i = 0; i < 5; i += 1) {
    const rail = new Mesh(
      new BoxGeometry(length - 0.4, 0.02, 0.04),
      materials.ceilingFrame,
    )
    rail.position.set(centerX, height - 0.02, northZ + 0.4 + i * ((depth - 0.8) / 4))
    rail.name = `corridor.ceiling.rail.${tag}.${i + 1}`
    parent.add(rail)
  }
}

function addDadoBand(
  parent: Group,
  materials: WorldMaterialLibrary,
  x: number,
  z: number,
  width: number,
  depth: number,
  name: string,
): void {
  const band = new Mesh(new BoxGeometry(width, 1.05, depth), materials.wallDado)
  band.position.set(x, 0.52, z)
  band.name = name
  parent.add(band)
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

/**
 * Straight enclosed staircase builder (Phase 1.6.3).
 *
 * Single profile drives visible steps, stepped supports, walk surfaces,
 * handrails, and route samples. No oversized stringer covering the flight.
 */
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
import type { EntityRegistry } from '../EntityRegistry'
import type { WorldMaterialLibrary } from '../WorldMaterials'
import { applyBoxPhysicalUVs } from '../materials/SurfaceMapping'
import {
  createDirectionalSign,
  createFloorIndicator,
} from '../props/CorridorProps'
import { createClassroomDoor, type DoorBuild } from './DoorFactory'
import {
  createFlatWalkSurface,
  createOrientedRampSurface,
  type WalkSurface,
} from '../../physics/WalkSurface'
import {
  buildStaircaseProfile,
  DEFAULT_STAIRCASE_CONFIG,
  mergeStaircaseConfig,
  type StaircaseConfig,
  type StaircaseProfile,
  type StaircaseTransitionAnchors,
} from './StaircaseConfig'

export interface StaircaseBuildOptions {
  config?: Partial<StaircaseConfig>
  materials: WorldMaterialLibrary
  entities: EntityRegistry
  floorLabel?: string
  includeFireDoor?: boolean
  onLightCreated?: (info: {
    groupId: string
    light: Light
    baseIntensity: number
  }) => void
}

export interface StaircaseBuild {
  group: Group
  config: StaircaseConfig
  profile: StaircaseProfile
  collisionMeshes: Object3D[]
  /** Collision-only walk surfaces (never rendered as gameplay geometry). */
  walkSurfaces: WalkSurface[]
  doors: DoorBuild[]
  /** Visible tread meshes (for validation). */
  treadMeshes: Object3D[]
  /** Visible riser meshes (for validation). */
  riserMeshes: Object3D[]
  /** Structural supports under treads (must stay below tread tops). */
  supportMeshes: Object3D[]
  /** Visible ceiling meshes (corridor / flight slope / far / turn). */
  ceilingMeshes: Object3D[]
  /**
   * Samples along +Z from corridor toward far (elevation follows profile).
   * Prefer `alongFlightSamples` / role-aware route helpers for new code.
   * @deprecated name — historically used for “descent”; still filled for compatibility.
   */
  descentSamples: Vector3[]
  /** Samples along −Z from far toward corridor. */
  ascentSamples: Vector3[]
  /** Direction-aware: corridor → far along the flight centres. */
  alongFlightSamples: Vector3[]
  transitionLocal: StaircaseTransitionAnchors
  entranceLocal: Vector3
  corridorSafeLocal: Vector3
  farSafeLocal: Vector3
  lowerSafeLocal: Vector3
  upperSafeLocal: Vector3
  turnSafeLocal: Vector3 | null
  /** Local underside Y of the continuous ceiling at a local Z (for tests). */
  sampleCeilingUndersideY: (localZ: number) => number | null
  lowestLocalY: number
  highestLocalY: number
  disposeShared?: () => void
}

/**
 * Straight enclosed staircase.
 *
 * Local frame: origin at corridor threshold centre, +Z into the well,
 * corridor floor at local Y = 0.
 *
 * Visible geometry = individual treads/risers + stepped supports under each tread.
 * Locomotion = invisible WalkSurface ramp matching the same profile.
 */
export function buildStaircase(options: StaircaseBuildOptions): StaircaseBuild {
  const config = mergeStaircaseConfig(options.config)
  const profile = buildStaircaseProfile(config)
  const { materials, entities } = options
  const floorLabel = options.floorLabel ?? '8'
  const includeFireDoor = options.includeFireDoor ?? config.role === 'arrival'

  const group = new Group()
  group.name = config.idPrefix
  const collisionMeshes: Object3D[] = []
  const walkSurfaces: WalkSurface[] = []
  const doors: DoorBuild[] = []
  const treadMeshes: Object3D[] = []
  const riserMeshes: Object3D[] = []
  const supportMeshes: Object3D[] = []
  const ceilingMeshes: Object3D[] = []
  const descentSamples: Vector3[] = []
  const ascentSamples: Vector3[] = []
  const alongFlightSamples: Vector3[] = []

  const t = config.wallThickness
  const {
    wellW,
    run,
    flightZ0,
    farZ0,
    wellZ1,
    corridorY,
    farY,
    riseSigned,
  } = profile
  const wellD = wellZ1
  const lowestLocalY = Math.min(corridorY, farY)
  const highestLocalY = Math.max(corridorY, farY)

  const shellMinY = lowestLocalY - t
  const shellMaxY = Math.max(
    highestLocalY + config.headroom,
    config.openingHeight + 0.15,
  )
  const shellHeight = shellMaxY - shellMinY
  const shellCenterY = (shellMinY + shellMaxY) / 2

  const treadGeo = new BoxGeometry(wellW - 0.06, 0.045, config.treadDepth - 0.02)
  const riserGeo = new BoxGeometry(wellW - 0.06, config.riserHeight, 0.03)
  const supportGeo = new BoxGeometry(
    wellW - 0.14,
    config.riserHeight + 0.05,
    config.treadDepth - 0.04,
  )
  const id = (suffix: string) => `${config.idPrefix}.${suffix}`

  // Shared lateral inset for walk surfaces (capsule clearance from side walls).
  const walkInsetX = 0.08
  const walkMinX = -wellW / 2 + walkInsetX
  const walkMaxX = wellW / 2 - walkInsetX

  // --- Corridor / far landing floors (visual only) ---
  // Landing support is provided by WalkSurface flats. Registering thick floor
  // AABBs creates vertical lips that the capsule radius hits before feet reach
  // the continuous walk height — blocking ascent/descent at every seam.
  const stairMat = materials.stairConcrete
  addVisualBox(
    group,
    stairMat,
    wellW + t * 2,
    t,
    config.corridorLandingDepth + t * 0.5,
    0,
    corridorY - t / 2,
    config.corridorLandingDepth / 2,
    id('floor.corridor'),
    entities,
  )
  walkSurfaces.push(
    createFlatWalkSurface({
      id: id('walk.corridor'),
      minX: walkMinX,
      maxX: walkMaxX,
      minZ: 0.02,
      maxZ: flightZ0 + 0.08,
      y: corridorY,
    }),
  )

  addVisualBox(
    group,
    stairMat,
    wellW + t * 2,
    t,
    config.farLandingDepth + t * 0.5,
    0,
    farY - t / 2,
    farZ0 + config.farLandingDepth / 2,
    id('floor.far'),
    entities,
  )
  walkSurfaces.push(
    createFlatWalkSurface({
      id: id('walk.far'),
      minX: walkMinX,
      maxX: walkMaxX,
      minZ: farZ0 - 0.08,
      maxZ: wellZ1 - 0.02,
      y: farY,
    }),
  )

  // Physical UVs on shared tread/riser geos (once).
  {
    const treadTile = stairMat.userData.physicalTileSize as
      | { widthMeters: number; heightMeters: number }
      | undefined
    if (treadTile) {
      applyBoxPhysicalUVs(
        treadGeo,
        wellW - 0.06,
        0.045,
        config.treadDepth - 0.02,
        treadTile,
      )
      applyBoxPhysicalUVs(
        riserGeo,
        wellW - 0.06,
        config.riserHeight,
        0.03,
        treadTile,
      )
    }
  }

  // --- Visible treads + risers + stepped supports (from shared profile) ---
  for (const step of profile.steps) {
    const tread = new Mesh(treadGeo, stairMat)
    // Tread top ≈ step.yTop (box half-height 0.0225, centre at yTop - 0.0225).
    tread.position.set(0, step.yTop - 0.0225, step.zCenter)
    tread.name = id(`tread.${(step.index + 1).toString().padStart(2, '0')}`)
    group.add(tread)
    treadMeshes.push(tread)

    const riser = new Mesh(riserGeo, materials.wallDado)
    riser.position.set(
      0,
      (step.yBottom + step.yTop) / 2,
      step.zRiser + 0.01,
    )
    riser.name = id(`riser.${(step.index + 1).toString().padStart(2, '0')}`)
    group.add(riser)
    riserMeshes.push(riser)

    // Stepped support: top face at or below tread underside (never above walking surface).
    const supportTop = step.yTop - 0.045
    const supportH = config.riserHeight + 0.05
    const support = new Mesh(supportGeo, materials.wallDado)
    support.position.set(0, supportTop - supportH / 2, step.zCenter)
    support.name = id(`support.${(step.index + 1).toString().padStart(2, '0')}`)
    group.add(support)
    supportMeshes.push(support)

    const sample = new Vector3(0, step.yTop, step.zCenter)
    alongFlightSamples.push(sample.clone())
    descentSamples.push(sample.clone())
  }
  for (let i = alongFlightSamples.length - 1; i >= 0; i -= 1) {
    ascentSamples.push(alongFlightSamples[i]!.clone())
  }

  // Invisible locomotion ramp — matches visible tread tops; not rendered in gameplay.
  walkSurfaces.push(
    createOrientedRampSurface({
      id: id('walk.flight'),
      originX: walkMinX,
      originY: corridorY,
      originZ: flightZ0,
      alongX: 0,
      alongZ: 1,
      acrossX: 1,
      acrossZ: 0,
      runLength: run,
      width: wellW - walkInsetX * 2,
      rise: riseSigned,
      edgeInset: 0.03,
    }),
  )

  // --- Side walls ---
  // Left wall: continuous full-depth enclosure.
  addBox(
    group,
    materials.wallPaint,
    t,
    shellHeight,
    wellD,
    -wellW / 2 - t / 2,
    shellCenterY,
    wellD / 2,
    id('wall.left'),
    collisionMeshes,
    entities,
  )

  // Right wall: segment around the turn stub opening when present.
  const turnZ =
    config.turnStubLength > 0.1
      ? wellZ1 - config.farLandingDepth * 0.35
      : null
  const turnOpenW =
    turnZ !== null
      ? Math.min(config.turnOpeningWidth, wellW * 0.85)
      : 0
  const turnOpenH =
    turnZ !== null
      ? Math.min(config.turnOpeningHeight, config.headroom - 0.15)
      : 0

  if (turnZ !== null) {
    const rightX = wellW / 2 + t / 2
    const openZ0 = turnZ - turnOpenW / 2
    const openZ1 = turnZ + turnOpenW / 2
    const openY0 = farY
    const openY1 = farY + turnOpenH

    // Corridor → opening (full height).
    const zSeg0 = Math.max(openZ0, 0)
    if (zSeg0 > 0.05) {
      addBox(
        group,
        materials.wallPaint,
        t,
        shellHeight,
        zSeg0,
        rightX,
        shellCenterY,
        zSeg0 / 2,
        id('wall.right.near'),
        collisionMeshes,
        entities,
      )
    }

    // Far of opening → well end (full height).
    const zAfter = wellD - openZ1
    if (zAfter > 0.05) {
      addBox(
        group,
        materials.wallPaint,
        t,
        shellHeight,
        zAfter + t * 0.5,
        rightX,
        shellCenterY,
        openZ1 + (zAfter + t * 0.5) / 2,
        id('wall.right.far'),
        collisionMeshes,
        entities,
      )
    }

    // Opening bay: solid below floor / sill band and header above headroom.
    const belowH = Math.max(openY0 - shellMinY, 0.08)
    addBox(
      group,
      materials.wallPaint,
      t,
      belowH,
      turnOpenW,
      rightX,
      shellMinY + belowH / 2,
      turnZ,
      id('wall.right.sill'),
      collisionMeshes,
      entities,
    )
    const aboveH = Math.max(shellMaxY - openY1, 0.08)
    addBox(
      group,
      materials.wallPaint,
      t,
      aboveH,
      turnOpenW,
      rightX,
      openY1 + aboveH / 2,
      turnZ,
      id('wall.right.header'),
      collisionMeshes,
      entities,
    )
  } else {
    addBox(
      group,
      materials.wallPaint,
      t,
      shellHeight,
      wellD,
      wellW / 2 + t / 2,
      shellCenterY,
      wellD / 2,
      id('wall.right'),
      collisionMeshes,
      entities,
    )
  }

  // Far end wall — sealed completely (turn exits through wall.right, not wall.far).
  addBox(
    group,
    materials.wallPaint,
    wellW + t * 2,
    shellHeight,
    t,
    0,
    shellCenterY,
    wellZ1 + t / 2,
    id('wall.far'),
    collisionMeshes,
    entities,
  )

  // --- Continuous enclosed ceiling (Phase 1.6.4) ---
  // Visual: corridor flat + one profile-derived sloped flight slab + far flat.
  // Collision: landing flats + thin overlapping AA proxies along the underside
  // (never register the rotated flight mesh — its AABB would seal the well).
  const headroom = config.headroom
  const ceilCorridorY = corridorY + headroom
  const ceilFarY = farY + headroom
  const ceilWidth = wellW + t * 2

  const sampleCeilingUndersideY = (localZ: number): number | null => {
    if (localZ < -0.05 || localZ > wellZ1 + 0.05) {
      return null
    }
    if (localZ <= flightZ0) {
      return ceilCorridorY
    }
    if (localZ >= farZ0) {
      return ceilFarY
    }
    const u = (localZ - flightZ0) / run
    return ceilCorridorY + u * (ceilFarY - ceilCorridorY)
  }

  // Corridor landing ceiling — extends to the flight start (overlap closes the black seam).
  // Centre sits above the underside so the visible bottom face is at ceilCorridorY.
  {
    const depth = flightZ0 + 0.08
    const mesh = addBox(
      group,
      materials.ceiling,
      ceilWidth,
      t,
      depth,
      0,
      ceilCorridorY + t / 2,
      depth / 2,
      id('ceiling.corridor'),
      collisionMeshes,
      entities,
    )
    ceilingMeshes.push(mesh)
  }

  // Continuous sloped flight ceiling — derived from the same rise/run as the profile.
  {
    const y0 = ceilCorridorY
    const y1 = ceilFarY
    const riseCeil = y1 - y0
    const slopeLen = Math.hypot(run, riseCeil)
    const angle = Math.atan2(riseCeil, run)
    // Midplane offset along underside normal so the visible underside hits y0/y1.
    const normalY = Math.cos(angle)
    const normalZ = -Math.sin(angle)
    const midUndersideY = (y0 + y1) / 2
    const midUndersideZ = flightZ0 + run / 2
    const flightCeil = new Mesh(
      new BoxGeometry(ceilWidth, t, slopeLen + 0.06),
      materials.ceiling,
    )
    flightCeil.position.set(
      0,
      midUndersideY + normalY * (t / 2),
      midUndersideZ + normalZ * (t / 2),
    )
    flightCeil.rotation.x = -angle
    flightCeil.name = id('ceiling.flight')
    group.add(flightCeil)
    entities.register(id('ceiling.flight'), flightCeil)
    ceilingMeshes.push(flightCeil)
    // Visual only — collision uses thin AA proxies below.
  }

  // Lightweight AA collision proxies along the flight underside (overlapping, thin).
  {
    const proxyCount = 10
    const proxyDepth = run / proxyCount + 0.1
    const proxyH = 0.1
    for (let i = 0; i < proxyCount; i += 1) {
      const zCenter = flightZ0 + ((i + 0.5) / proxyCount) * run
      const underside = sampleCeilingUndersideY(zCenter)!
      const proxy = new Mesh(
        new BoxGeometry(ceilWidth - 0.04, proxyH, proxyDepth),
        materials.ceiling,
      )
      proxy.position.set(0, underside + proxyH / 2, zCenter)
      proxy.name = id(`ceiling.flight.proxy.${(i + 1).toString().padStart(2, '0')}`)
      proxy.visible = false
      group.add(proxy)
      collisionMeshes.push(proxy)
      entities.register(proxy.name, proxy)
    }
  }

  // Far landing ceiling — starts at flight end with overlap.
  {
    const depth = config.farLandingDepth + 0.08
    const mesh = addBox(
      group,
      materials.ceiling,
      ceilWidth,
      t,
      depth,
      0,
      ceilFarY + t / 2,
      farZ0 - 0.04 + depth / 2,
      id('ceiling.far'),
      collisionMeshes,
      entities,
    )
    ceilingMeshes.push(mesh)
  }

  // --- Entrance wall with coherent opening + optional fire-door assembly ---
  const openW = Math.min(config.openingWidth, wellW - 0.05)
  const openH = Math.min(config.openingHeight, shellMaxY - 0.1)
  const sideW = Math.max((wellW - openW) / 2, 0.05)
  // Recess the well reveal behind the overlapping corridor lintel.
  const nearZ = t / 2 + 0.009

  addBox(
    group,
    materials.wallPaint,
    sideW,
    shellHeight,
    t,
    -wellW / 2 + sideW / 2,
    shellCenterY,
    nearZ,
    id('wall.entrance.left'),
    collisionMeshes,
    entities,
  )
  addBox(
    group,
    materials.wallPaint,
    sideW,
    shellHeight,
    t,
    wellW / 2 - sideW / 2,
    shellCenterY,
    nearZ,
    id('wall.entrance.right'),
    collisionMeshes,
    entities,
  )
  addBox(
    group,
    materials.wallPaint,
    openW,
    Math.max(shellMaxY - openH, 0.1),
    t,
    0,
    openH + (shellMaxY - openH) / 2,
    nearZ,
    id('wall.entrance.header'),
    collisionMeshes,
    entities,
  )

  if (includeFireDoor) {
    const doorW = Math.min(config.fireDoorWidth, openW - 0.1)
    const doorH = Math.min(config.fireDoorHeight, openH - 0.08)
    const framePad = 0.07
    const assemblyW = doorW + framePad * 2
    const assemblyH = doorH + framePad

    // Structural infill between opening and door assembly (sides + header).
    const infillSide = Math.max((openW - assemblyW) / 2, 0.02)
    addBox(
      group,
      materials.wallPaint,
      infillSide,
      openH,
      t,
      -openW / 2 + infillSide / 2,
      openH / 2,
      nearZ,
      id('wall.entrance.infill.left'),
      collisionMeshes,
      entities,
    )
    addBox(
      group,
      materials.wallPaint,
      infillSide,
      openH,
      t,
      openW / 2 - infillSide / 2,
      openH / 2,
      nearZ,
      id('wall.entrance.infill.right'),
      collisionMeshes,
      entities,
    )
    const infillHeaderH = Math.max(openH - assemblyH, 0.04)
    addBox(
      group,
      materials.wallPaint,
      assemblyW,
      infillHeaderH,
      t,
      0,
      assemblyH + infillHeaderH / 2,
      nearZ,
      id('wall.entrance.infill.header'),
      collisionMeshes,
      entities,
    )

    const door = createClassroomDoor(doorW, doorH, materials, {
      entityId: id('firedoor'),
      fireExit: config.role === 'descent',
      hingeSide: 'left',
    })
    door.normallyOpen = config.role === 'descent'
    door.group.position.set(0, corridorY, t / 2)
    door.group.rotation.y = Math.PI
    group.add(door.group)
    entities.register(id('firedoor'), door.doorLeaf)
    collisionMeshes.push(...door.frameCollisionMeshes)
    doors.push(door)
  }

  // Wall-mounted handrails — true sloped length.
  addWallHandrail(
    group,
    materials,
    id('handrail.left'),
    -wellW / 2 + 0.06,
    flightZ0,
    run,
    corridorY,
    riseSigned,
    config.railingHeight,
  )
  addWallHandrail(
    group,
    materials,
    id('handrail.right'),
    wellW / 2 - 0.06,
    flightZ0,
    run,
    corridorY,
    riseSigned,
    config.railingHeight,
  )

  // --- Enclosed 90° turn stub beyond far landing (future hidden transition) ---
  let turnSafeLocal: Vector3 | null = null
  if (turnZ !== null && config.turnStubLength > 0.1) {
    const turnY = farY
    const stubLen = config.turnStubLength
    const stubW = Math.max(turnOpenW + 0.15, wellW * 0.75)

    addVisualBox(
      group,
      stairMat,
      stubLen + t,
      t,
      stubW,
      wellW / 2 + stubLen / 2,
      turnY - t / 2,
      turnZ,
      id('floor.turn'),
      entities,
    )
    // Overlap with far landing so the player can cross the side opening.
    walkSurfaces.push(
      createFlatWalkSurface({
        id: id('walk.turn'),
        minX: wellW / 2 - 0.12,
        maxX: wellW / 2 + stubLen - 0.08,
        minZ: turnZ - stubW / 2 + 0.05,
        maxZ: turnZ + stubW / 2 - 0.05,
        y: turnY,
      }),
    )
    addBox(
      group,
      materials.wallPaint,
      t,
      Math.max(config.headroom, turnOpenH + 0.3),
      stubW + t,
      wellW / 2 + stubLen + t / 2,
      turnY + Math.max(config.headroom, turnOpenH + 0.3) / 2,
      turnZ,
      id('wall.turn.end'),
      collisionMeshes,
      entities,
    )
    addBox(
      group,
      materials.wallPaint,
      stubLen,
      Math.max(config.headroom, turnOpenH + 0.3),
      t,
      wellW / 2 + stubLen / 2,
      turnY + Math.max(config.headroom, turnOpenH + 0.3) / 2,
      turnZ - stubW / 2 - t / 2,
      id('wall.turn.south'),
      collisionMeshes,
      entities,
    )
    addBox(
      group,
      materials.wallPaint,
      stubLen,
      Math.max(config.headroom, turnOpenH + 0.3),
      t,
      wellW / 2 + stubLen / 2,
      turnY + Math.max(config.headroom, turnOpenH + 0.3) / 2,
      turnZ + stubW / 2 + t / 2,
      id('wall.turn.north'),
      collisionMeshes,
      entities,
    )
    {
      const turnCeil = addBox(
        group,
        materials.ceiling,
        stubLen + t,
        t,
        stubW + t * 2,
        wellW / 2 + stubLen / 2,
        turnY + headroom + t / 2,
        turnZ,
        id('ceiling.turn'),
        collisionMeshes,
        entities,
      )
      ceilingMeshes.push(turnCeil)
    }
    // Protective structural seal beyond the Phase 1.7 forward transition plane.
    // NOT an interactive DoorController door — does not open. The loop
    // activation plane sits earlier in the stub; this panel only blocks void.
    const seal = new Mesh(
      new BoxGeometry(0.08, 2.1, stubW * 0.7),
      materials.woodDark,
    )
    seal.position.set(wellW / 2 + stubLen - 0.05, turnY + 1.05, turnZ)
    seal.name = id('terminal.seal')
    seal.userData.kind = 'structural-seal'
    seal.userData.interactive = false
    group.add(seal)
    collisionMeshes.push(seal)
    entities.register(id('terminal.seal'), seal)

    turnSafeLocal = new Vector3(
      wellW / 2 + stubLen * 0.7,
      turnY,
      turnZ,
    )
  } else {
    const seal = new Mesh(
      new BoxGeometry(wellW * 0.55, 2.1, 0.08),
      materials.woodDark,
    )
    seal.position.set(0, farY + 1.05, wellZ1 - 0.08)
    seal.name = id('terminal.seal')
    seal.userData.kind = 'structural-seal'
    seal.userData.interactive = false
    group.add(seal)
    collisionMeshes.push(seal)
    entities.register(id('terminal.seal'), seal)
  }

  // Signage + lights (mounted to ceiling underside — not mid-air).
  const floorSign = createFloorIndicator(materials, id('sign'), floorLabel)
  floorSign.group.position.set(
    -wellW / 2 + 0.08,
    corridorY,
    config.corridorLandingDepth * 0.5,
  )
  floorSign.group.rotation.y = Math.PI / 2
  group.add(floorSign.group)
  entities.register(id('sign'), floorSign.group)
  group.userData.floorSign = floorSign

  const dirSign = createDirectionalSign(
    materials,
    id('sign.direction'),
    profile.descending
      ? 'STAIRWELL B · LOWER FLOORS ↓'
      : 'STAIRWELL A · UPPER FLOORS ↑',
  )
  dirSign.position.set(
    wellW / 2 - 0.08,
    corridorY,
    config.corridorLandingDepth * 0.45,
  )
  dirSign.rotation.y = -Math.PI / 2
  group.add(dirSign)
  entities.register(id('sign.direction'), dirSign)

  const lightSpecs = [
    {
      z: config.corridorLandingDepth * 0.5,
      suffix: '01',
    },
    {
      z: flightZ0 + run * 0.5,
      suffix: '02',
    },
    {
      z: farZ0 + config.farLandingDepth * 0.5,
      suffix: '03',
      secondary: true,
    },
  ]
  lightSpecs.forEach((spec) => {
    const lightId = id(`light.${spec.suffix}`)
    const fixture = createStairFluorescent(materials, lightId)
    const underside = sampleCeilingUndersideY(spec.z) ?? ceilCorridorY
    // Housing sits just under the ceiling underside.
    const fy = underside - 0.04
    fixture.position.set(0, fy, spec.z)
    group.add(fixture)
    entities.register(lightId, fixture)
    const intensity = spec.secondary ? 6.5 : 9
    const light = new PointLight(0xfff1d6, intensity, 6.5, 2)
    light.position.set(0, fy - 0.22, spec.z)
    light.name = `${lightId}.point`
    group.add(light)
    options.onLightCreated?.({
      groupId: spec.secondary ? 'light.stair.secondary' : 'light.stair',
      light,
      baseIntensity: intensity,
    })
  })

  const corridorSafeLocal = new Vector3(
    0,
    corridorY,
    config.corridorLandingDepth * 0.55,
  )
  const farSafeLocal = new Vector3(
    0,
    farY,
    farZ0 + config.farLandingDepth * 0.55,
  )
  const entranceLocal = new Vector3(0, corridorY, 0.15)
  const lowerSafeLocal = profile.descending ? farSafeLocal : corridorSafeLocal
  const upperSafeLocal = profile.descending ? corridorSafeLocal : farSafeLocal

  const transitionLocal: StaircaseTransitionAnchors = {
    arrivalAnchor: {
      id: id('anchor.arrival'),
      position: { ...corridorSafeLocal },
      yaw: 0,
    },
    safeSpawn: {
      id: id('anchor.spawn'),
      position: { ...corridorSafeLocal },
      yaw: 0,
    },
    returnDecision: {
      id: id('anchor.return'),
      position: {
        x: 0,
        y: corridorY + riseSigned * 0.3,
        z: flightZ0 + run * 0.3,
      },
    },
    forwardDecision: {
      id: id('anchor.forward'),
      position: {
        x: 0,
        y: corridorY + riseSigned * 0.7,
        z: flightZ0 + run * 0.7,
      },
    },
    hiddenTransition: {
      id: id('anchor.transition'),
      position: turnSafeLocal
        ? {
            x: turnSafeLocal.x,
            y: turnSafeLocal.y,
            z: turnSafeLocal.z,
          }
        : {
            x: 0,
            y: farY,
            z: farZ0 + config.farLandingDepth * 0.7,
          },
      forward: turnSafeLocal
        ? { x: 1, y: 0, z: 0 }
        : { x: 0, y: 0, z: 1 },
      frame: {
        along: turnSafeLocal
          ? { x: 1, y: 0, z: 0 }
          : { x: 0, y: 0, z: 1 },
        across: turnSafeLocal
          ? { x: 0, y: 0, z: 1 }
          : { x: 1, y: 0, z: 0 },
        up: { x: 0, y: 1, z: 0 },
      },
    },
  }

  const registerAnchor = (anchorId: string, pos: Vector3, meta: unknown) => {
    const g = new Group()
    g.name = anchorId
    g.position.copy(pos)
    g.userData.transition = meta
    group.add(g)
    entities.register(anchorId, g)
  }
  registerAnchor(
    transitionLocal.arrivalAnchor.id,
    corridorSafeLocal.clone(),
    transitionLocal.arrivalAnchor,
  )
  registerAnchor(
    transitionLocal.safeSpawn.id,
    corridorSafeLocal.clone(),
    transitionLocal.safeSpawn,
  )
  registerAnchor(
    transitionLocal.returnDecision.id,
    new Vector3(
      transitionLocal.returnDecision.position.x,
      transitionLocal.returnDecision.position.y,
      transitionLocal.returnDecision.position.z,
    ),
    transitionLocal.returnDecision,
  )
  registerAnchor(
    transitionLocal.forwardDecision.id,
    new Vector3(
      transitionLocal.forwardDecision.position.x,
      transitionLocal.forwardDecision.position.y,
      transitionLocal.forwardDecision.position.z,
    ),
    transitionLocal.forwardDecision,
  )
  registerAnchor(
    transitionLocal.hiddenTransition.id,
    new Vector3(
      transitionLocal.hiddenTransition.position.x,
      transitionLocal.hiddenTransition.position.y,
      transitionLocal.hiddenTransition.position.z,
    ),
    transitionLocal.hiddenTransition,
  )

  return {
    group,
    config,
    profile,
    collisionMeshes,
    walkSurfaces,
    doors,
    treadMeshes,
    riserMeshes,
    supportMeshes,
    ceilingMeshes,
    descentSamples,
    ascentSamples,
    alongFlightSamples,
    transitionLocal,
    entranceLocal,
    corridorSafeLocal,
    farSafeLocal,
    lowerSafeLocal,
    upperSafeLocal,
    turnSafeLocal,
    sampleCeilingUndersideY,
    lowestLocalY,
    highestLocalY,
    disposeShared: () => {
      treadGeo.dispose()
      riserGeo.dispose()
      supportGeo.dispose()
    },
  }
}

export { DEFAULT_STAIRCASE_CONFIG }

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
  applyPhysicalUVsIfPresent(geometry, material, w, h, d)
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.name = name
  parent.add(mesh)
  collisionMeshes.push(mesh)
  entities.register(name, mesh)
  return mesh
}

/** Visual-only box (no CollisionWorld registration). */
function addVisualBox(
  parent: Group,
  material: Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  name: string,
  entities: EntityRegistry,
): Mesh {
  const geometry = new BoxGeometry(w, h, d)
  applyPhysicalUVsIfPresent(geometry, material, w, h, d)
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.name = name
  parent.add(mesh)
  entities.register(name, mesh)
  return mesh
}

function applyPhysicalUVsIfPresent(
  geometry: BoxGeometry,
  material: Material,
  w: number,
  h: number,
  d: number,
): void {
  const tile = (material as { userData?: { physicalTileSize?: { widthMeters: number; heightMeters: number } } })
    .userData?.physicalTileSize
  if (tile) {
    applyBoxPhysicalUVs(geometry, w, h, d, tile)
  }
}

function addWallHandrail(
  parent: Group,
  materials: WorldMaterialLibrary,
  name: string,
  x: number,
  z0: number,
  run: number,
  yBase: number,
  riseSigned: number,
  railHeight: number,
): void {
  const railLength = Math.hypot(run, riseSigned)
  const angle = Math.atan2(riseSigned, run)
  const y0 = yBase + railHeight
  const y1 = yBase + riseSigned + railHeight
  const midY = (y0 + y1) / 2
  const midZ = z0 + run / 2

  const rail = new Mesh(
    new BoxGeometry(0.04, 0.04, railLength),
    materials.metalDark,
  )
  rail.position.set(x, midY, midZ)
  rail.rotation.x = -angle
  rail.name = name
  parent.add(rail)

  // Simple wall brackets at both ends + mid.
  const bracketZs = [z0 + 0.15, midZ, z0 + run - 0.15]
  bracketZs.forEach((bz, i) => {
    const tParam = (bz - z0) / run
    const by = yBase + riseSigned * tParam + railHeight - 0.08
    const bracket = new Mesh(
      new BoxGeometry(0.05, 0.08, 0.04),
      materials.metalPainted,
    )
    bracket.position.set(x + (x < 0 ? 0.02 : -0.02), by, bz)
    bracket.name = `${name}.bracket.${i + 1}`
    parent.add(bracket)
  })
}

function createStairFluorescent(
  materials: WorldMaterialLibrary,
  entityId: string,
): Group {
  const group = new Group()
  group.name = entityId
  const housing = new Mesh(
    new BoxGeometry(1.0, 0.05, 0.18),
    materials.fixtureHousing,
  )
  const glow = new Mesh(new BoxGeometry(0.85, 0.02, 0.1), materials.fixtureGlow)
  glow.position.y = -0.03
  group.add(housing, glow)
  return group
}

/** World-space walk surface from a local surface + yaw placement. */
export function worldWalkSurfaceFromLocal(
  local: WalkSurface,
  origin: Vector3,
  yawRadians: number,
): WalkSurface {
  const cos = Math.cos(yawRadians)
  const sin = Math.sin(yawRadians)
  return {
    id: local.id,
    sampleHeight(x: number, z: number): number | null {
      const dx = x - origin.x
      const dz = z - origin.z
      // Inverse of toWorld: wx = ox + lx*cos + lz*sin, wz = oz - lx*sin + lz*cos
      const localX = dx * cos - dz * sin
      const localZ = dx * sin + dz * cos
      const yLocal = local.sampleHeight(localX, localZ)
      if (yLocal === null) {
        return null
      }
      return yLocal + origin.y
    },
  }
}

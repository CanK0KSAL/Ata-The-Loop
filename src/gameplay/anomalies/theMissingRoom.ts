/**
 * The Missing Room — classroom doorway opens onto a solid institutional wall.
 * One target per attempt (ATA-204 preferred; ATA-206 alternate). Classroom stays
 * behind an anomaly-owned insert; real CollisionWorld collider blocks entry.
 */
import { BoxGeometry, Mesh, Vector3 } from 'three'
import type { AnomalyContext } from './AnomalyDefinition'
import type { DoorController } from '../../world/interaction/DoorController'
import type { DoorAccessMode } from '../../world/interaction/DoorController'
import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import { applyBoxPhysicalUVs } from '../../world/materials/SurfaceMapping'
import type { PhysicalTileSize } from '../../world/materials/MaterialTypes'

export const THE_MISSING_ROOM_ID = 'the_missing_room'

export type MissingRoomTargetKey = 'classroom.start' | 'classroom.second'

export interface MissingRoomTargetSpec {
  label: string
  roomKey: MissingRoomTargetKey
  doorId: string
  /** Config path for half-extents. */
  configSource: 'startClassroom' | 'secondClassroom'
}

export const MISSING_ROOM_TARGETS: readonly MissingRoomTargetSpec[] = [
  {
    label: 'ATA-204',
    roomKey: 'classroom.start',
    doorId: 'classroom.door.main',
    configSource: 'startClassroom',
  },
  {
    label: 'ATA-206',
    roomKey: 'classroom.second',
    doorId: 'classroom.second.door.main',
    configSource: 'secondClassroom',
  },
]

export const MISSING_ROOM_COLLIDER_ID = 'collision:missing_room.insert'

/** Insert covers the doorway with slight frame overlap. */
export const MISSING_ROOM_INSERT = {
  /** Extra width beyond door clear opening (metres). */
  widthPad: 0.12,
  /** Extra height above door clear opening (metres). */
  heightPad: 0.08,
  /** Wall thickness (metres). */
  depth: 0.22,
  /** Inset from door assembly into the classroom interior (metres). */
  interiorInset: 0.1,
} as const

interface DoorSnapshot {
  doorId: string
  wasClosed: boolean
  access: DoorAccessMode
  locked: boolean
}

interface MissingRoomRestoreState {
  targetKey: MissingRoomTargetKey
  label: string
  door: DoorSnapshot
  insertMesh: Mesh
  colliderId: string
  colliderRegistered: boolean
  thoughtArmed: boolean
  thoughtFired: boolean
}

export interface MissingRoomDiagnostics {
  anomalyId: string
  target: string
  targetKey: MissingRoomTargetKey | null
  insertActive: boolean
  colliderActive: boolean
  doorState: string
  playerOccupancy: 'safe' | 'blocked' | 'n/a'
  insertSize: { width: number; height: number; depth: number } | null
}

const USERDATA_KEY = '_missingRoom'
const scratchLocal = new Vector3()
const scratchFeet = new Vector3()

function findDoor(
  ctx: AnomalyContext,
  doorId: string,
): DoorController | undefined {
  return ctx.doors.find((d) => d.build.entityId === doorId)
}

function roomHalfExtents(
  ctx: AnomalyContext,
  target: MissingRoomTargetSpec,
): { halfW: number; halfL: number; height: number; doorW: number; doorH: number } {
  const partial =
    target.configSource === 'startClassroom'
      ? ctx.floor.config.startClassroom
      : ctx.floor.config.secondClassroom
  const width = partial.width ?? (target.configSource === 'startClassroom' ? 8 : 6.4)
  const length = partial.length ?? (target.configSource === 'startClassroom' ? 10 : 8)
  const height = partial.height ?? ctx.floor.config.ceilingHeight
  const doorW = ctx.floor.config.doorWidth
  const doorH = ctx.floor.config.doorHeight
  return { halfW: width / 2, halfL: length / 2, height, doorW, doorH }
}

function roomGroupForDoor(door: DoorController): import('three').Object3D | null {
  return door.build.group.parent
}

/**
 * True when the player capsule feet are inside the classroom volume
 * (or straddling the doorway) — unsafe to seal with a wall.
 */
export function isPlayerOccupyingMissingRoomTarget(
  ctx: AnomalyContext,
  target: MissingRoomTargetSpec,
): boolean {
  const door = findDoor(ctx, target.doorId)
  if (!door) {
    return true
  }
  const group = roomGroupForDoor(door)
  if (!group) {
    return true
  }
  group.updateMatrixWorld(true)
  const { halfW, halfL } = roomHalfExtents(ctx, target)
  const feet = ctx.player.getFeetPosition(scratchFeet)
  scratchLocal.copy(feet)
  group.worldToLocal(scratchLocal)

  const marginX = 0.25
  const insideX = Math.abs(scratchLocal.x) <= halfW - marginX
  // Include doorway threshold so we never seal while the player is in the opening.
  const insideZ =
    scratchLocal.z >= -halfL + 0.15 && scratchLocal.z <= halfL + 0.55
  return insideX && insideZ
}

export function listValidMissingRoomTargets(
  ctx: AnomalyContext,
): MissingRoomTargetSpec[] {
  const valid: MissingRoomTargetSpec[] = []
  for (const target of MISSING_ROOM_TARGETS) {
    if (!ctx.floor.entities.has(target.doorId)) {
      continue
    }
    if (!findDoor(ctx, target.doorId)) {
      continue
    }
    if (isPlayerOccupyingMissingRoomTarget(ctx, target)) {
      continue
    }
    valid.push(target)
  }
  return valid
}

export function canApplyTheMissingRoom(ctx: AnomalyContext): boolean {
  const forced = ctx.devApplyOptions?.target as MissingRoomTargetKey | undefined
  if (forced) {
    const spec = MISSING_ROOM_TARGETS.find((t) => t.roomKey === forced)
    if (!spec) {
      return false
    }
    if (!ctx.floor.entities.has(spec.doorId) || !findDoor(ctx, spec.doorId)) {
      return false
    }
    return !isPlayerOccupyingMissingRoomTarget(ctx, spec)
  }
  return listValidMissingRoomTargets(ctx).length > 0
}

/** Floors ~5–1 via persistent applied decay (survives wrong-route floor 8). */
export function isTheMissingRoomEligible(ctx: AnomalyContext): boolean {
  if (!canApplyTheMissingRoom(ctx)) {
    return false
  }
  const decay = ctx.floor.materials.getDecay()
  return decay >= 0.34 && decay <= 1.0
}

function resolveTarget(ctx: AnomalyContext): MissingRoomTargetSpec | null {
  const valid = listValidMissingRoomTargets(ctx)
  if (valid.length === 0) {
    return null
  }

  const forced = ctx.devApplyOptions?.target as MissingRoomTargetKey | undefined
  if (forced) {
    const match = valid.find((t) => t.roomKey === forced)
    return match ?? null
  }

  const ata204 = valid.find((t) => t.roomKey === 'classroom.start')
  const ata206 = valid.find((t) => t.roomKey === 'classroom.second')
  if (ata204 && ata206) {
    // Deterministic variety from director selection salt; prefer 204 on even.
    const salt = ctx.selectionSalt ?? 0
    return salt % 2 === 0 ? ata204 : ata206
  }
  return ata204 ?? ata206 ?? null
}

function wallTile(ctx: AnomalyContext): PhysicalTileSize {
  const tile = ctx.floor.materials.wallPaint.userData.physicalTileSize as
    | PhysicalTileSize
    | undefined
  return tile ?? { widthMeters: 2, heightMeters: 2 }
}

function buildInsertMesh(
  ctx: AnomalyContext,
  target: MissingRoomTargetSpec,
): { mesh: Mesh; width: number; height: number; depth: number; localZ: number } {
  const { halfL, doorW, doorH } = roomHalfExtents(ctx, target)
  const width = doorW + MISSING_ROOM_INSERT.widthPad
  const height = doorH + MISSING_ROOM_INSERT.heightPad
  const depth = MISSING_ROOM_INSERT.depth
  const localZ =
    halfL - MISSING_ROOM_INSERT.interiorInset - depth / 2

  const geo = new BoxGeometry(width, height, depth)
  applyBoxPhysicalUVs(geo, width, height, depth, wallTile(ctx))
  const mesh = new Mesh(geo, ctx.floor.materials.wallPaint)
  mesh.name = `missing_room.insert.${target.roomKey}`
  mesh.userData.missingRoomInsert = true
  mesh.userData.entityId = `missing_room.insert.${target.roomKey}`
  mesh.position.set(0, height / 2, localZ)
  mesh.visible = true
  mesh.updateMatrixWorld(true)
  return { mesh, width, height, depth, localZ }
}

export function getMissingRoomState(
  floor: UniversityFloorBuild,
): MissingRoomRestoreState | undefined {
  return floor.group.userData[USERDATA_KEY] as
    | MissingRoomRestoreState
    | undefined
}

export function getMissingRoomDiagnostics(
  ctx: AnomalyContext,
): MissingRoomDiagnostics {
  const state = getMissingRoomState(ctx.floor)
  if (!state) {
    const occupied = MISSING_ROOM_TARGETS.some((t) =>
      isPlayerOccupyingMissingRoomTarget(ctx, t),
    )
    return {
      anomalyId: THE_MISSING_ROOM_ID,
      target: '—',
      targetKey: null,
      insertActive: false,
      colliderActive: false,
      doorState: '—',
      playerOccupancy: occupied ? 'blocked' : 'safe',
      insertSize: null,
    }
  }
  const door = findDoor(ctx, state.door.doorId)
  const params = (
    state.insertMesh.geometry as BoxGeometry
  ).parameters
  return {
    anomalyId: THE_MISSING_ROOM_ID,
    target: state.label,
    targetKey: state.targetKey,
    insertActive: state.insertMesh.visible && state.insertMesh.parent !== null,
    colliderActive:
      state.colliderRegistered &&
      ctx.world.getColliderIds().includes(state.colliderId),
    doorState: door
      ? `${door.getState()}${door.isOpen() ? '/open' : '/closed'}`
      : 'missing',
    playerOccupancy: 'safe',
    insertSize: {
      width: params.width,
      height: params.height,
      depth: params.depth,
    },
  }
}

export function formatMissingRoomDiagnostics(ctx?: AnomalyContext): string {
  if (!ctx) {
    return 'ATA-204|ATA-206 doorway wall insert'
  }
  const d = getMissingRoomDiagnostics(ctx)
  return `${d.target} insert=${d.insertActive ? 1 : 0} collider=${d.colliderActive ? 1 : 0} door=${d.doorState} occ=${d.playerOccupancy}`
}

/**
 * Apply The Missing Room. Returns false if no safe target (no partial mutation).
 * Explicit DEV target that is occupied / invalid → false (no silent substitute).
 */
export function applyTheMissingRoom(ctx: AnomalyContext): boolean {
  if (ctx.floor.group.userData[USERDATA_KEY]) {
    restoreTheMissingRoom(ctx)
  }

  const forced = ctx.devApplyOptions?.target as MissingRoomTargetKey | undefined
  if (forced) {
    const spec = MISSING_ROOM_TARGETS.find((t) => t.roomKey === forced)
    if (!spec) {
      return false
    }
    if (!ctx.floor.entities.has(spec.doorId) || !findDoor(ctx, spec.doorId)) {
      return false
    }
    if (isPlayerOccupyingMissingRoomTarget(ctx, spec)) {
      return false
    }
  } else if (!canApplyTheMissingRoom(ctx)) {
    return false
  }

  const target = resolveTarget(ctx)
  if (!target) {
    return false
  }

  // Re-check occupancy immediately before mutation.
  if (isPlayerOccupyingMissingRoomTarget(ctx, target)) {
    return false
  }

  const door = findDoor(ctx, target.doorId)!
  const group = roomGroupForDoor(door)
  if (!group) {
    return false
  }

  const doorSnap: DoorSnapshot = {
    doorId: target.doorId,
    wasClosed: door.isClosed(),
    access: door.getAccessMode(),
    locked: door.isLocked(),
  }

  let mesh: Mesh | null = null
  let colliderRegistered = false

  try {
    // Open door before insert so the leaf clears the seal plane.
    door.open(true)
    door.setAccessMode('scripted')
    door.unlock()

    const built = buildInsertMesh(ctx, target)
    mesh = built.mesh
    group.add(mesh)
    mesh.updateMatrixWorld(true)

    if (ctx.world.getColliderIds().includes(MISSING_ROOM_COLLIDER_ID)) {
      ctx.world.removeCollider(MISSING_ROOM_COLLIDER_ID)
    }
    ctx.world.registerCollider(mesh, MISSING_ROOM_COLLIDER_ID)
    colliderRegistered = true

    // Final occupancy guard — if somehow overlapping, abort.
    if (isPlayerOccupyingMissingRoomTarget(ctx, target)) {
      throw new Error('missing_room occupancy conflict after insert')
    }

    const state: MissingRoomRestoreState = {
      targetKey: target.roomKey,
      label: target.label,
      door: doorSnap,
      insertMesh: mesh,
      colliderId: MISSING_ROOM_COLLIDER_ID,
      colliderRegistered: true,
      thoughtArmed: target.roomKey === 'classroom.start',
      thoughtFired: false,
    }
    ctx.floor.group.userData[USERDATA_KEY] = state
    return true
  } catch (error) {
    if (colliderRegistered) {
      ctx.world.removeCollider(MISSING_ROOM_COLLIDER_ID)
    }
    if (mesh) {
      mesh.parent?.remove(mesh)
      mesh.geometry.dispose()
    }
    // Restore door presentation from snapshot.
    if (doorSnap.wasClosed) {
      door.forceClosed()
    } else {
      door.open(true)
    }
    door.setAccessMode(doorSnap.access)
    if (doorSnap.locked) {
      door.lock()
    } else {
      door.unlock()
    }
    delete ctx.floor.group.userData[USERDATA_KEY]
    throw error
  }
}

export function restoreTheMissingRoom(ctx: AnomalyContext): void {
  const state = getMissingRoomState(ctx.floor)
  if (!state) {
    return
  }

  if (state.colliderRegistered) {
    ctx.world.removeCollider(state.colliderId)
    state.colliderRegistered = false
  }

  state.insertMesh.parent?.remove(state.insertMesh)
  state.insertMesh.geometry.dispose()
  // Shared wallPaint material — do not dispose.

  const door = findDoor(ctx, state.door.doorId)
  if (door) {
    door.setAccessMode(state.door.access)
    if (state.door.locked) {
      door.lock()
    } else {
      door.unlock()
    }
    if (state.door.wasClosed) {
      if (!door.isClosed()) {
        door.forceClosed()
      }
    } else if (!door.isOpen()) {
      door.open(true)
    }
  }

  delete ctx.floor.group.userData[USERDATA_KEY]
}

/** Proximity thought for ATA-204 — call from EncounterDirector. */
export function updateMissingRoomEncounter(
  ctx: AnomalyContext,
  onMemoryThought?: () => void,
): void {
  const state = getMissingRoomState(ctx.floor)
  if (!state || !state.thoughtArmed || state.thoughtFired) {
    return
  }
  const door = findDoor(ctx, state.door.doorId)
  if (!door) {
    return
  }
  const feet = ctx.player.getFeetPosition(scratchFeet)
  const anchor = new Vector3()
  door.build.group.getWorldPosition(anchor)
  const dist = Math.hypot(feet.x - anchor.x, feet.z - anchor.z)
  if (dist < 2.4) {
    state.thoughtFired = true
    onMemoryThought?.()
  }
}

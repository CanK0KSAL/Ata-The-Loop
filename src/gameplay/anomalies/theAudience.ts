/**
 * The Audience — student chairs in ATA-204 and ATA-206 face their doorways.
 * Chair mesh faces local +Z (backrest at local −Z). See ChairFactory.
 * Both rooms are one anomaly (`the_audience`); apply/restore is atomic.
 */
import { MathUtils, Object3D, Vector3 } from 'three'
import type { AnomalyContext } from './AnomalyDefinition'
import type { DoorController } from '../../world/interaction/DoorController'

export const THE_AUDIENCE_ID = 'the_audience'

function padChair(index: number): string {
  return String(index).padStart(2, '0')
}

function studentChairIds(prefix: string, count: number): readonly string[] {
  return Array.from({ length: count }, (_, i) => `${prefix}.${padChair(i + 1)}`)
}

/** Per-classroom targeting — orientations use each room's own doorway. */
export interface AudienceRoomSpec {
  /** Short room label for HUD / diagnostics. */
  label: string
  /** Stable room key (not an anomaly id). */
  roomKey: string
  doorId: string
  chairIds: readonly string[]
  /** Furniture that must remain untouched. */
  preservedIds: readonly string[]
}

export const THE_AUDIENCE_ROOMS: readonly AudienceRoomSpec[] = [
  {
    label: 'ATA-204',
    roomKey: 'classroom.start',
    doorId: 'classroom.door.main',
    chairIds: studentChairIds('classroom.chair', 12),
    preservedIds: [
      ...studentChairIds('classroom.desk', 12),
      ...studentChairIds('classroom.monitor', 12),
      'classroom.desk.instructor',
      'classroom.chair.instructor',
      'classroom.whiteboard',
    ],
  },
  {
    label: 'ATA-206',
    roomKey: 'classroom.second',
    doorId: 'classroom.second.door.main',
    chairIds: studentChairIds('classroom.second.chair', 12),
    preservedIds: [
      ...studentChairIds('classroom.second.desk', 12),
      'classroom.second.desk.instructor',
      'classroom.second.chair.instructor',
      'classroom.second.whiteboard',
    ],
  },
]

/** All student chairs across both rooms (single anomaly). */
export const THE_AUDIENCE_CHAIR_IDS: readonly string[] =
  THE_AUDIENCE_ROOMS.flatMap((room) => [...room.chairIds])

export const THE_AUDIENCE_DOOR_IDS: readonly string[] = THE_AUDIENCE_ROOMS.map(
  (room) => room.doorId,
)

/** @deprecated Prefer THE_AUDIENCE_ROOMS / THE_AUDIENCE_DOOR_IDS — ATA-206 door. */
export const THE_AUDIENCE_DOOR_ID = 'classroom.second.door.main'
/** @deprecated Prefer THE_AUDIENCE_ROOMS — ATA-206 room key. */
export const THE_AUDIENCE_ROOM = 'classroom.second'

/** Pull chairs slightly toward the door so rotated backs clear desks. */
const DOORWARD_OFFSET_METERS = 0.2

interface ChairSnapshot {
  id: string
  x: number
  y: number
  z: number
  rotX: number
  rotY: number
  rotZ: number
  sx: number
  sy: number
  sz: number
}

interface DoorSnapshot {
  doorId: string
  wasClosed: boolean
}

interface AudienceRestoreState {
  chairs: ChairSnapshot[]
  doors: DoorSnapshot[]
}

const scratchToDoor = new Vector3()
const scratchForward = new Vector3()

function findDoor(
  ctx: AnomalyContext,
  doorId: string,
): DoorController | undefined {
  return ctx.doors.find((d) => d.build.entityId === doorId)
}

/** Doorway focal point in that classroom's local space (from door assembly). */
export function audienceDoorFocalLocal(
  ctx: AnomalyContext,
  doorId: string,
): Vector3 {
  const door = findDoor(ctx, doorId)
  if (!door) {
    return new Vector3(0, 0, 0)
  }
  const p = door.build.group.position
  return new Vector3(p.x, 0, p.z)
}

/**
 * Yaw so chair local +Z aims at the focal point (parent/local classroom space).
 */
export function yawFacingLocalPoint(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): number {
  return Math.atan2(toX - fromX, toZ - fromZ)
}

/** Unit forward in parent XZ for a Y-rotated object that faces local +Z. */
export function localForwardFromYaw(yaw: number, out = new Vector3()): Vector3 {
  return out.set(Math.sin(yaw), 0, Math.cos(yaw))
}

export interface AudienceRoomDiagnostics {
  label: string
  roomKey: string
  doorId: string
  chairCount: number
  chairIds: readonly string[]
}

export function getTheAudienceDiagnostics(): {
  anomalyId: string
  rooms: AudienceRoomDiagnostics[]
  totalChairs: number
} {
  const rooms = THE_AUDIENCE_ROOMS.map((room) => ({
    label: room.label,
    roomKey: room.roomKey,
    doorId: room.doorId,
    chairCount: room.chairIds.length,
    chairIds: room.chairIds,
  }))
  return {
    anomalyId: THE_AUDIENCE_ID,
    rooms,
    totalChairs: rooms.reduce((sum, r) => sum + r.chairCount, 0),
  }
}

export function formatTheAudienceDiagnostics(): string {
  const diag = getTheAudienceDiagnostics()
  return diag.rooms
    .map((r) => `${r.label}: ${r.chairCount} chairs`)
    .join('; ')
}

export function canApplyTheAudience(ctx: AnomalyContext): boolean {
  for (const room of THE_AUDIENCE_ROOMS) {
    if (!ctx.floor.entities.has(room.doorId)) {
      return false
    }
    if (!findDoor(ctx, room.doorId)) {
      return false
    }
    for (const id of room.chairIds) {
      if (!ctx.floor.entities.has(id)) {
        return false
      }
    }
  }
  return true
}

/**
 * Eligible roughly Floors 7–3 via persistent applied decay
 * (survives wrong-route floor reset to 8).
 */
export function isTheAudienceEligible(ctx: AnomalyContext): boolean {
  if (!canApplyTheAudience(ctx)) {
    return false
  }
  const decay = ctx.floor.materials.getDecay()
  return decay >= 0.14 && decay <= 0.66
}

function snapshotChair(id: string, object: Object3D): ChairSnapshot {
  return {
    id,
    x: object.position.x,
    y: object.position.y,
    z: object.position.z,
    rotX: object.rotation.x,
    rotY: object.rotation.y,
    rotZ: object.rotation.z,
    sx: object.scale.x,
    sy: object.scale.y,
    sz: object.scale.z,
  }
}

function restoreChairSnapshot(
  ctx: AnomalyContext,
  snap: ChairSnapshot,
): void {
  const object = ctx.floor.entities.get(snap.id)
  if (!object) {
    return
  }
  object.position.set(snap.x, snap.y, snap.z)
  object.rotation.set(snap.rotX, snap.rotY, snap.rotZ)
  object.scale.set(snap.sx, snap.sy, snap.sz)
  object.updateMatrixWorld(true)
  ctx.floor.entities.refreshCollision(snap.id)
}

function orientChairTowardFocal(
  ctx: AnomalyContext,
  chairId: string,
  snap: ChairSnapshot,
  focal: Vector3,
): void {
  const chair = ctx.floor.entities.require(chairId)

  scratchToDoor.set(focal.x - snap.x, 0, focal.z - snap.z)
  const dist = scratchToDoor.length()
  if (dist > 1e-4) {
    scratchToDoor.multiplyScalar(1 / dist)
    chair.position.set(
      snap.x + scratchToDoor.x * DOORWARD_OFFSET_METERS,
      snap.y,
      snap.z + scratchToDoor.z * DOORWARD_OFFSET_METERS,
    )
  }

  chair.rotation.set(
    snap.rotX,
    yawFacingLocalPoint(chair.position.x, chair.position.z, focal.x, focal.z),
    snap.rotZ,
  )
  chair.scale.set(snap.sx, snap.sy, snap.sz)
  chair.updateMatrixWorld(true)
  ctx.floor.entities.refreshCollision(chairId)
}

/**
 * Apply The Audience to both classrooms. Returns false if prerequisites fail
 * (no partial mutation). Mid-apply failure rolls back every room.
 */
export function applyTheAudience(ctx: AnomalyContext): boolean {
  if (!canApplyTheAudience(ctx)) {
    return false
  }
  if (ctx.floor.group.userData._audienceRestore) {
    restoreTheAudience(ctx)
  }

  const snapshots: ChairSnapshot[] = []
  const doorSnaps: DoorSnapshot[] = []

  // Snapshot first — fail before mutating if any chair missing mid-flight.
  for (const room of THE_AUDIENCE_ROOMS) {
    for (const id of room.chairIds) {
      snapshots.push(snapshotChair(id, ctx.floor.entities.require(id)))
    }
    const door = findDoor(ctx, room.doorId)!
    doorSnaps.push({ doorId: room.doorId, wasClosed: door.isClosed() })
  }

  try {
    let snapIndex = 0
    for (const room of THE_AUDIENCE_ROOMS) {
      const focal = audienceDoorFocalLocal(ctx, room.doorId)
      for (const id of room.chairIds) {
        orientChairTowardFocal(ctx, id, snapshots[snapIndex]!, focal)
        snapIndex += 1
      }
      // Presentation aid — chairs remain the primary evidence.
      findDoor(ctx, room.doorId)!.open(true)
    }

    const state: AudienceRestoreState = {
      chairs: snapshots,
      doors: doorSnaps,
    }
    ctx.floor.group.userData._audienceRestore = state
    return true
  } catch (error) {
    for (const snap of snapshots) {
      restoreChairSnapshot(ctx, snap)
    }
    for (const doorSnap of doorSnaps) {
      const door = findDoor(ctx, doorSnap.doorId)
      if (door && doorSnap.wasClosed && !door.isClosed()) {
        door.forceClosed()
      }
    }
    delete ctx.floor.group.userData._audienceRestore
    throw error
  }
}

export function restoreTheAudience(ctx: AnomalyContext): void {
  const state = ctx.floor.group.userData._audienceRestore as
    | AudienceRestoreState
    | undefined
  if (!state) {
    return
  }

  for (const snap of state.chairs) {
    restoreChairSnapshot(ctx, snap)
  }

  for (const doorSnap of state.doors) {
    const door = findDoor(ctx, doorSnap.doorId)
    if (door && doorSnap.wasClosed) {
      door.forceClosed()
    }
  }

  delete ctx.floor.group.userData._audienceRestore
}

/** Test helper: average alignment of chair forward vs its room's door (1 = perfect). */
export function measureAudienceFacingScore(ctx: AnomalyContext): number {
  let sum = 0
  let n = 0
  for (const room of THE_AUDIENCE_ROOMS) {
    const focal = audienceDoorFocalLocal(ctx, room.doorId)
    for (const id of room.chairIds) {
      const chair = ctx.floor.entities.get(id)
      if (!chair) {
        continue
      }
      localForwardFromYaw(chair.rotation.y, scratchForward)
      scratchToDoor.set(
        focal.x - chair.position.x,
        0,
        focal.z - chair.position.z,
      )
      if (scratchToDoor.lengthSq() < 1e-8) {
        continue
      }
      scratchToDoor.normalize()
      sum += MathUtils.clamp(scratchForward.dot(scratchToDoor), -1, 1)
      n += 1
    }
  }
  return n === 0 ? 0 : sum / n
}

/** Per-room facing score for tests. */
export function measureAudienceFacingScoreForRoom(
  ctx: AnomalyContext,
  roomKey: string,
): number {
  const room = THE_AUDIENCE_ROOMS.find((r) => r.roomKey === roomKey)
  if (!room) {
    return 0
  }
  const focal = audienceDoorFocalLocal(ctx, room.doorId)
  let sum = 0
  let n = 0
  for (const id of room.chairIds) {
    const chair = ctx.floor.entities.get(id)
    if (!chair) {
      continue
    }
    localForwardFromYaw(chair.rotation.y, scratchForward)
    scratchToDoor.set(
      focal.x - chair.position.x,
      0,
      focal.z - chair.position.z,
    )
    if (scratchToDoor.lengthSq() < 1e-8) {
      continue
    }
    scratchToDoor.normalize()
    sum += MathUtils.clamp(scratchForward.dot(scratchToDoor), -1, 1)
    n += 1
  }
  return n === 0 ? 0 : sum / n
}

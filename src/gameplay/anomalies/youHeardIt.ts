/**
 * You Heard It — accusatory whiteboard writing in ATA-204 and ATA-206.
 * One coordinated visual anomaly; writing is the primary clue.
 *
 * ATA-204 board entity is a Group (surface/frame/tray/collider).
 * ATA-206 board entity is a Mesh with a sibling collider proxy.
 */
import {
  BoxGeometry,
  FrontSide,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Vector3,
  type Texture,
} from 'three'
import type { AnomalyContext } from './AnomalyDefinition'
import type { DoorController } from '../../world/interaction/DoorController'
import type { DoorAccessMode } from '../../world/interaction/DoorController'
import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import type { PlayerCollider } from '../../physics/PlayerCollider'
import { createWhiteboardHandwritingTexture } from './whiteboardWritingTexture'

export const YOU_HEARD_IT_ID = 'you_heard_it'
export const YOU_HEARD_IT_MIN_DECAY = 0.34

export type YouHeardItRoomKey = 'classroom.start' | 'classroom.second'

export interface YouHeardItRoomSpec {
  label: string
  roomKey: YouHeardItRoomKey
  /** Canonical entity id (prefer over aliases). */
  boardId: string
  /** Alias ids that must resolve to the same object as boardId. */
  aliasIds: readonly string[]
  doorId: string
  message: string
  /** Texture seed salt (deterministic per room). */
  textureSeed: number
}

export const YOU_HEARD_IT_ROOMS: readonly YouHeardItRoomSpec[] = [
  {
    label: 'ATA-204',
    roomKey: 'classroom.start',
    boardId: 'classroom.whiteboard',
    aliasIds: ['classroom.start.whiteboard'],
    doorId: 'classroom.door.main',
    message: 'YOU HEARD IT.',
    textureSeed: 0x204a7e,
  },
  {
    label: 'ATA-206',
    roomKey: 'classroom.second',
    boardId: 'classroom.second.whiteboard',
    aliasIds: [],
    doorId: 'classroom.second.door.main',
    message: 'YOU KNEW.',
    textureSeed: 0x206b0d,
  },
]

export const YOU_HEARD_IT_DOOR_IDS: readonly string[] = YOU_HEARD_IT_ROOMS.map(
  (r) => r.doorId,
)

const USERDATA_KEY = '_youHeardIt'
const OVERLAY_NAME_PREFIX = 'anomaly.you_heard_it.writing.'

interface DoorSnapshot {
  doorId: string
  wasClosed: boolean
  access: DoorAccessMode
  locked: boolean
}

interface WritingLayerRecord {
  roomKey: YouHeardItRoomKey
  boardId: string
  overlay: Mesh
  texture: Texture
  material: MeshBasicMaterial
  geometry: PlaneGeometry
  parent: Object3D
  message: string
  boardWidth: number
  boardHeight: number
  boardDepth: number
}

interface YouHeardItRestoreState {
  layers: WritingLayerRecord[]
  doors: DoorSnapshot[]
  thoughtArmed: boolean
  thoughtFired: boolean
}

export interface YouHeardItDiagnostics {
  anomalyId: string
  boards: string[]
  writingLayers: number
  messages: string[]
  doors: string[]
  thoughtFired: boolean
}

const scratchBoard = new Vector3()
const scratchFeet = new Vector3()

function findDoor(
  ctx: AnomalyContext,
  doorId: string,
): DoorController | undefined {
  return ctx.doors.find((d) => d.build.entityId === doorId)
}

/** Resolve the visible writing surface mesh for either board representation. */
export function resolveWhiteboardSurface(
  boardEntity: Object3D,
): Mesh | null {
  const asMesh = boardEntity as Mesh
  if (asMesh.isMesh) {
    // ATA-206: entity itself is the writing surface.
    return asMesh
  }
  // ATA-204: Group containing `.surface`.
  const named = boardEntity.getObjectByName(`${boardEntity.name}.surface`)
  if (named && (named as Mesh).isMesh) {
    return named as Mesh
  }
  for (const child of boardEntity.children) {
    const mesh = child as Mesh
    if (
      mesh.isMesh &&
      !mesh.name.endsWith('.collider') &&
      !mesh.name.endsWith('.frame') &&
      !mesh.name.endsWith('.tray')
    ) {
      return mesh
    }
  }
  return null
}

export function readBoardFaceSize(surface: Mesh): {
  width: number
  height: number
  depth: number
} {
  const geo = surface.geometry
  if (geo instanceof BoxGeometry) {
    return {
      width: geo.parameters.width,
      height: geo.parameters.height,
      depth: geo.parameters.depth,
    }
  }
  geo.computeBoundingBox()
  const box = geo.boundingBox
  if (!box) {
    return { width: 3.2, height: 1.3, depth: 0.04 }
  }
  return {
    width: Math.max(0.1, box.max.x - box.min.x),
    height: Math.max(0.1, box.max.y - box.min.y),
    depth: Math.max(0.02, box.max.z - box.min.z),
  }
}

/**
 * Canonical board object for a room — never returns the same Object3D twice
 * when resolving aliases.
 */
export function resolveBoardEntity(
  floor: UniversityFloorBuild,
  room: YouHeardItRoomSpec,
): Object3D | null {
  const primary = floor.entities.get(room.boardId)
  if (!primary) {
    return null
  }
  for (const alias of room.aliasIds) {
    const aliased = floor.entities.get(alias)
    if (aliased && aliased !== primary) {
      // Alias must point at the same object; treat mismatch as invalid.
      return null
    }
  }
  return primary
}

export function listResolvedYouHeardItBoards(
  floor: UniversityFloorBuild,
): Array<{ room: YouHeardItRoomSpec; entity: Object3D; surface: Mesh }> {
  const out: Array<{ room: YouHeardItRoomSpec; entity: Object3D; surface: Mesh }> =
    []
  const seen = new Set<Object3D>()
  for (const room of YOU_HEARD_IT_ROOMS) {
    const entity = resolveBoardEntity(floor, room)
    if (!entity || seen.has(entity)) {
      continue
    }
    const surface = resolveWhiteboardSurface(entity)
    if (!surface) {
      continue
    }
    seen.add(entity)
    out.push({ room, entity, surface })
  }
  return out
}

export function canApplyYouHeardIt(ctx: AnomalyContext): boolean {
  for (const room of YOU_HEARD_IT_ROOMS) {
    const entity = resolveBoardEntity(ctx.floor, room)
    if (!entity) {
      return false
    }
    if (!resolveWhiteboardSurface(entity)) {
      return false
    }
    if (!findDoor(ctx, room.doorId)) {
      return false
    }
  }
  // Alias integrity: start alias must equal primary when present.
  const start = ctx.floor.entities.get('classroom.whiteboard')
  const startAlias = ctx.floor.entities.get('classroom.start.whiteboard')
  if (start && startAlias && start !== startAlias) {
    return false
  }
  return listResolvedYouHeardItBoards(ctx.floor).length === YOU_HEARD_IT_ROOMS.length
}

export function isYouHeardItEligible(ctx: AnomalyContext): boolean {
  if (!canApplyYouHeardIt(ctx)) {
    return false
  }
  const decay = ctx.floor.materials.getDecay()
  return decay >= YOU_HEARD_IT_MIN_DECAY && decay <= 1.0
}

function snapshotDoor(door: DoorController): DoorSnapshot {
  return {
    doorId: door.build.entityId,
    wasClosed: door.isClosed(),
    access: door.getAccessMode(),
    locked: door.isLocked(),
  }
}

function restoreDoorPresentation(
  ctx: AnomalyContext,
  snap: DoorSnapshot,
): void {
  const door = findDoor(ctx, snap.doorId)
  if (!door) {
    return
  }
  door.setAccessMode(snap.access)
  if (snap.locked) {
    door.lock()
  } else {
    door.unlock()
  }
  if (snap.wasClosed) {
    // Prefer safe close — never trap the player in a doorway leaf.
    if (!door.isClosed()) {
      if (!door.slamClosed(ctx.player)) {
        // Leave open if the leaf would occupy the player.
      }
    }
  } else if (!door.isOpen()) {
    door.open(true)
  }
}

function disposeLayer(layer: WritingLayerRecord): void {
  layer.parent.remove(layer.overlay)
  layer.geometry.dispose()
  layer.material.dispose()
  layer.texture.dispose()
}

function createWritingOverlay(
  room: YouHeardItRoomSpec,
  surface: Mesh,
): WritingLayerRecord {
  const size = readBoardFaceSize(surface)
  const planeW = size.width * 0.86
  const planeH = size.height * 0.62
  const { texture } = createWhiteboardHandwritingTexture({
    text: room.message,
    width: 1024,
    height: 512,
    seed: room.textureSeed,
  })
  const geometry = new PlaneGeometry(planeW, planeH)
  const material = new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    side: FrontSide,
    toneMapped: false,
  })
  const overlay = new Mesh(geometry, material)
  overlay.name = `${OVERLAY_NAME_PREFIX}${room.roomKey}`
  overlay.userData.youHeardItOverlay = true
  overlay.userData.message = room.message
  // Local +Z is the board front for both classrooms; slight offset avoids z-fight.
  overlay.position.set(0, 0.02, size.depth / 2 + 0.004)
  overlay.renderOrder = 2
  surface.add(overlay)
  surface.updateMatrixWorld(true)

  return {
    roomKey: room.roomKey,
    boardId: room.boardId,
    overlay,
    texture,
    material,
    geometry,
    parent: surface,
    message: room.message,
    boardWidth: size.width,
    boardHeight: size.height,
    boardDepth: size.depth,
  }
}

function scrubOrphanOverlays(floor: UniversityFloorBuild): void {
  for (const room of YOU_HEARD_IT_ROOMS) {
    const entity = floor.entities.get(room.boardId)
    if (!entity) {
      continue
    }
    const surface = resolveWhiteboardSurface(entity)
    if (!surface) {
      continue
    }
    const doomed: Object3D[] = []
    surface.traverse((obj) => {
      if (obj.name.startsWith(OVERLAY_NAME_PREFIX)) {
        doomed.push(obj)
      }
    })
    for (const obj of doomed) {
      obj.parent?.remove(obj)
      const mesh = obj as Mesh
      if (mesh.isMesh) {
        mesh.geometry?.dispose()
        const mat = mesh.material as MeshBasicMaterial
        mat.map?.dispose()
        mat.dispose?.()
      }
    }
  }
}

export function getYouHeardItState(
  floor: UniversityFloorBuild,
): YouHeardItRestoreState | undefined {
  return floor.group.userData[USERDATA_KEY] as YouHeardItRestoreState | undefined
}

export function getYouHeardItDiagnostics(
  floor: UniversityFloorBuild,
): YouHeardItDiagnostics {
  const state = getYouHeardItState(floor)
  if (!state) {
    return {
      anomalyId: YOU_HEARD_IT_ID,
      boards: [],
      writingLayers: 0,
      messages: [],
      doors: [],
      thoughtFired: false,
    }
  }
  return {
    anomalyId: YOU_HEARD_IT_ID,
    boards: state.layers.map((l) => l.boardId),
    writingLayers: state.layers.length,
    messages: state.layers.map((l) => l.message),
    doors: state.doors.map(
      (d) => `${d.doorId}:${d.wasClosed ? 'wasClosed' : 'wasOpen'}`,
    ),
    thoughtFired: state.thoughtFired,
  }
}

export function formatYouHeardItDiagnostics(floor: UniversityFloorBuild): string {
  const d = getYouHeardItDiagnostics(floor)
  if (d.writingLayers === 0) {
    return 'ATA-204|ATA-206 whiteboard writing'
  }
  return `layers=${d.writingLayers} msgs=${d.messages.join(' / ')} thought=${d.thoughtFired ? 1 : 0}`
}

/**
 * Apply You Heard It. Returns false on prerequisite failure (no partial state).
 */
export function applyYouHeardIt(ctx: AnomalyContext): boolean {
  if (getYouHeardItState(ctx.floor)) {
    restoreYouHeardIt(ctx)
  }

  if (!canApplyYouHeardIt(ctx)) {
    return false
  }

  const resolved = listResolvedYouHeardItBoards(ctx.floor)
  if (resolved.length !== YOU_HEARD_IT_ROOMS.length) {
    return false
  }

  const doorSnaps: DoorSnapshot[] = []
  for (const room of YOU_HEARD_IT_ROOMS) {
    const door = findDoor(ctx, room.doorId)
    if (!door) {
      return false
    }
    doorSnaps.push(snapshotDoor(door))
  }

  const layers: WritingLayerRecord[] = []
  try {
    for (const { room, surface } of resolved) {
      layers.push(createWritingOverlay(room, surface))
    }
    for (const room of YOU_HEARD_IT_ROOMS) {
      findDoor(ctx, room.doorId)!.open(true)
    }

    const state: YouHeardItRestoreState = {
      layers,
      doors: doorSnaps,
      thoughtArmed: true,
      thoughtFired: false,
    }
    ctx.floor.group.userData[USERDATA_KEY] = state
    return true
  } catch {
    for (const layer of layers) {
      disposeLayer(layer)
    }
    for (const snap of doorSnaps) {
      restoreDoorPresentation(ctx, snap)
    }
    scrubOrphanOverlays(ctx.floor)
    delete ctx.floor.group.userData[USERDATA_KEY]
    return false
  }
}

export function restoreYouHeardIt(ctx: AnomalyContext): void {
  const state = getYouHeardItState(ctx.floor)
  if (!state) {
    scrubOrphanOverlays(ctx.floor)
    return
  }

  for (const layer of state.layers) {
    disposeLayer(layer)
  }
  for (const snap of state.doors) {
    restoreDoorPresentation(ctx, snap)
  }
  scrubOrphanOverlays(ctx.floor)
  delete ctx.floor.group.userData[USERDATA_KEY]
}

/** Attempt-scoped discovery thought arming (cancel without removing visuals). */
export function cancelYouHeardItEncounter(floor: UniversityFloorBuild): void {
  const state = getYouHeardItState(floor)
  if (!state) {
    return
  }
  state.thoughtArmed = false
}

/**
 * Fire optional discovery thought when the player approaches a written board.
 * Returns true once when discovery should trigger the thought hook.
 */
export function updateYouHeardItEncounter(
  ctx: AnomalyContext,
  player: PlayerCollider,
): boolean {
  const state = getYouHeardItState(ctx.floor)
  if (!state || !state.thoughtArmed || state.thoughtFired) {
    return false
  }

  const feet = player.getFeetPosition(scratchFeet)
  for (const layer of state.layers) {
    layer.overlay.getWorldPosition(scratchBoard)
    const dist = Math.hypot(feet.x - scratchBoard.x, feet.z - scratchBoard.z)
    // Inside the classroom, near the board — discovery, not apply-time.
    if (dist < 4.2 && feet.y > -0.5) {
      state.thoughtFired = true
      state.thoughtArmed = false
      return true
    }
  }
  return false
}

export function getBoardColliderObject(
  floor: UniversityFloorBuild,
  room: YouHeardItRoomSpec,
): Object3D | null {
  if (room.roomKey === 'classroom.start') {
    const group = floor.entities.get(room.boardId)
    return group?.getObjectByName('classroom.whiteboard.collider') ?? null
  }
  // ATA-206 collider is a sibling of the board mesh.
  const board = floor.entities.get(room.boardId)
  if (!board?.parent) {
    return null
  }
  return (
    board.parent.getObjectByName('classroom.second.whiteboard.collider') ?? null
  )
}

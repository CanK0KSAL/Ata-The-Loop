/**
 * Still Working — empty ATA-204 / ATA-206 monitors activate without people.
 * Independent screen materials (ComputerFactory clones). One anomaly, both rooms.
 *
 * Choreography (per classroom, from valid approach):
 *   T=0.0  WAITING → TRIGGERED (all screens still dark)
 *   T=0.4  first isolated monitor
 *   T=1.2+ staggered rest of door-nearest row → 4/12
 *   T=2.2+ second row → 8/12
 *   T=3.4+ final row → 12/12
 *   T=3.8  ACTIVE
 */
import {
  CanvasTexture,
  Color,
  DataTexture,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  RGBAFormat,
  Vector3,
  type Texture,
} from 'three'
import type { AnomalyContext } from './AnomalyDefinition'
import type { DoorController } from '../../world/interaction/DoorController'
import type { PlayerCollider } from '../../physics/PlayerCollider'
import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'

export const STILL_WORKING_ID = 'still_working'

export type StillWorkingRoomPhase =
  | 'WAITING'
  | 'TRIGGERED'
  | 'ACTIVATING'
  | 'ACTIVE'
  | 'CANCELLED'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function monitorIds(prefix: string, count: number): readonly string[] {
  return Array.from({ length: count }, (_, i) => `${prefix}.${pad(i + 1)}`)
}

/** Door-nearest row first (last station block), then toward whiteboard. */
function banksFromMonitors(
  ids: readonly string[],
  perRow: number,
): readonly (readonly string[])[] {
  const rows: string[][] = []
  for (let i = 0; i < ids.length; i += perRow) {
    rows.push([...ids.slice(i, i + perRow)])
  }
  return rows.reverse()
}

export interface StillWorkingRoomSpec {
  label: string
  roomKey: string
  doorId: string
  monitorIds: readonly string[]
  /** Activation banks: door-nearest → far. */
  banks: readonly (readonly string[])[]
  /**
   * Corridor/room axis for approach gating.
   * ATA-204: corridor is +Z beyond the door; room is −Z.
   * ATA-206: corridor is −Z beyond the door; room is +Z.
   */
  corridorSignZ: 1 | -1
}

export const STILL_WORKING_ROOMS: readonly StillWorkingRoomSpec[] = [
  {
    label: 'ATA-204',
    roomKey: 'classroom.start',
    doorId: 'classroom.door.main',
    monitorIds: monitorIds('classroom.monitor', 12),
    banks: banksFromMonitors(monitorIds('classroom.monitor', 12), 4),
    corridorSignZ: 1,
  },
  {
    label: 'ATA-206',
    roomKey: 'classroom.second',
    doorId: 'classroom.second.door.main',
    monitorIds: monitorIds('classroom.second.monitor', 12),
    banks: banksFromMonitors(monitorIds('classroom.second.monitor', 12), 4),
    corridorSignZ: -1,
  },
]

export const STILL_WORKING_MONITOR_IDS: readonly string[] =
  STILL_WORKING_ROOMS.flatMap((r) => [...r.monitorIds])

export const STILL_WORKING_DOOR_IDS: readonly string[] = STILL_WORKING_ROOMS.map(
  (r) => r.doorId,
)

/** Approach trigger radius (metres) — doorway proximity, not corridor-wide. */
export const STILL_WORKING_APPROACH_RADIUS = 2.0

/** Half-width of doorway approach corridor (metres). */
export const STILL_WORKING_APPROACH_LATERAL = 1.45

/** Max depth into corridor or room from the door plane (metres). */
export const STILL_WORKING_APPROACH_DEPTH = 2.4

/** Intra-row stagger between individual monitors (seconds). */
const MONITOR_STAGGER = 0.15

/**
 * Absolute activation times (seconds from room trigger) for each monitor
 * in bank-major order (door-nearest row first).
 * Stage checkpoints: 1 @ 0.4, 4 @ ~1.5, 8 @ ~2.65, 12 @ ~3.85 → ACTIVE @ 3.8+.
 */
export const STILL_WORKING_ACTIVATION_TIMES: readonly number[] = [
  // Row 0 (door-nearest): isolated, then rest of row
  0.4, 1.2, 1.2 + MONITOR_STAGGER, 1.2 + MONITOR_STAGGER * 2,
  // Row 1
  2.2, 2.2 + MONITOR_STAGGER, 2.2 + MONITOR_STAGGER * 2, 2.2 + MONITOR_STAGGER * 3,
  // Row 2
  3.4, 3.4 + MONITOR_STAGGER, 3.4 + MONITOR_STAGGER * 2, 3.4 + MONITOR_STAGGER * 3,
]

/** Mark room ACTIVE after final staggered monitor (~3.85). */
export const STILL_WORKING_ACTIVE_AT = 4.0

/** When already inside a room at apply/DEV, delay before allowing trigger. */
const INSIDE_OBSERVE_GRACE = 0.65

interface ScreenSnapshot {
  monitorId: string
  color: string
  emissive: string
  emissiveIntensity: number
  map: Texture | null
}

interface DoorSnapshot {
  doorId: string
  wasClosed: boolean
}

interface RoomRuntime {
  label: string
  roomKey: string
  doorId: string
  phase: StillWorkingRoomPhase
  monitorIds: readonly string[]
  banks: readonly (readonly string[])[]
  corridorSignZ: 1 | -1
  activatedIds: Set<string>
  /** Index of next scheduled stage label for diagnostics. */
  activationStage: number
  approachAnchor: { x: number; z: number }
  /** Elapsed seconds since TRIGGERED (advances only while unpaused via schedules). */
  triggeredAtAttemptTime: number | null
  elapsedSinceTrigger: number
  /** Grace before proximity can fire (DEV already-inside). */
  graceRemaining: number
  proximitySatisfied: boolean
  approachLaneSatisfied: boolean
  pendingScheduled: number
}

export interface StillWorkingRestoreState {
  screens: ScreenSnapshot[]
  doors: DoorSnapshot[]
  rooms: RoomRuntime[]
  roomsDiscovered: number
  sharedDesktopMap: Texture | null
  lights: PointLight[]
  thoughtWhoFired: boolean
  teachingHintPending: boolean
  audioHooksFired: string[]
  /** Cumulative unpaused encounter time for diagnostics. */
  encounterClock: number
}

export interface StillWorkingRoomDiagnostics {
  label: string
  phase: StillWorkingRoomPhase
  monitorCount: number
  activatedCount: number
  activationStage: number
  elapsedSinceTrigger: number
  proximitySatisfied: boolean
  approachLaneSatisfied: boolean
  pendingScheduled: number
  triggerRadius: number
}

export interface StillWorkingDiagnostics {
  anomalyId: string
  rooms: StillWorkingRoomDiagnostics[]
  totalMonitors: number
  totalActivated: number
  temporaryLights: number
  pendingActionsHint: string
  triggerRadius: number
}

const USERDATA_KEY = '_stillWorking'
const scratchFeet = new Vector3()

function findDoor(
  ctx: AnomalyContext,
  doorId: string,
): DoorController | undefined {
  return ctx.doors.find((d) => d.build.entityId === doorId)
}

function getScreenMesh(
  entities: UniversityFloorBuild['entities'],
  monitorId: string,
): Mesh | null {
  const monitor = entities.get(monitorId)
  if (!monitor) {
    return null
  }
  const screen =
    monitor.getObjectByName(`${monitorId}.screen`) ??
    monitor.children.find((c) => c.name.endsWith('.screen'))
  return screen instanceof Mesh ? screen : null
}

function getScreenMaterial(mesh: Mesh): MeshStandardMaterial | null {
  const mat = mesh.material
  return mat instanceof MeshStandardMaterial ? mat : null
}

/** Single shared muted “desktop” map — not per-frame, not per-monitor allocate. */
export function createStillWorkingDesktopTexture(): Texture {
  if (typeof document === 'undefined') {
    const data = new Uint8Array([0x1c, 0x24, 0x30, 0xff])
    const tex = new DataTexture(data, 1, 1, RGBAFormat)
    tex.needsUpdate = true
    tex.name = 'still_working.desktop'
    return tex
  }
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const g = canvas.getContext('2d')
  if (!g) {
    const data = new Uint8Array([0x1c, 0x24, 0x30, 0xff])
    const tex = new DataTexture(data, 1, 1, RGBAFormat)
    tex.needsUpdate = true
    tex.name = 'still_working.desktop'
    return tex
  }
  g.fillStyle = '#1c2430'
  g.fillRect(0, 0, size, size)
  g.fillStyle = '#2a3340'
  g.fillRect(0, size - 8, size, 8)
  g.fillStyle = '#3a4554'
  g.fillRect(8, 10, 36, 28)
  g.fillStyle = '#4a5666'
  g.fillRect(10, 14, 32, 3)
  g.fillStyle = '#2e3845'
  g.fillRect(10, 20, 20, 14)
  const tex = new CanvasTexture(canvas)
  tex.needsUpdate = true
  tex.name = 'still_working.desktop'
  return tex
}

const ACTIVE_COLOR = new Color('#1a2230')
const ACTIVE_EMISSIVE = new Color('#b8c6d4')
const ACTIVE_EMISSIVE_INTENSITY = 0.92

function snapshotScreen(
  monitorId: string,
  mesh: Mesh,
): ScreenSnapshot | null {
  const mat = getScreenMaterial(mesh)
  if (!mat) {
    return null
  }
  return {
    monitorId,
    color: `#${mat.color.getHexString()}`,
    emissive: `#${mat.emissive.getHexString()}`,
    emissiveIntensity: mat.emissiveIntensity,
    map: mat.map,
  }
}

function restoreScreenSnapshot(
  entities: UniversityFloorBuild['entities'],
  snap: ScreenSnapshot,
): void {
  const mesh = getScreenMesh(entities, snap.monitorId)
  const mat = mesh ? getScreenMaterial(mesh) : null
  if (!mat) {
    return
  }
  mat.color.set(snap.color)
  mat.emissive.set(snap.emissive)
  mat.emissiveIntensity = snap.emissiveIntensity
  mat.map = snap.map
  mat.needsUpdate = true
}

function setScreenActive(
  entities: UniversityFloorBuild['entities'],
  monitorId: string,
  desktopMap: Texture | null,
): boolean {
  const mesh = getScreenMesh(entities, monitorId)
  const mat = mesh ? getScreenMaterial(mesh) : null
  if (!mat) {
    return false
  }
  mat.color.copy(ACTIVE_COLOR)
  mat.emissive.copy(ACTIVE_EMISSIVE)
  mat.emissiveIntensity = ACTIVE_EMISSIVE_INTENSITY
  if (desktopMap) {
    mat.map = desktopMap
  }
  mat.needsUpdate = true
  return true
}

function doorApproachAnchor(
  ctx: AnomalyContext,
  room: StillWorkingRoomSpec,
): { x: number; z: number } {
  if (room.doorId === 'classroom.second.door.main') {
    const opening = ctx.floor.corridor.openings.secondClassroomDoor
    return { x: opening.x, z: opening.z }
  }
  const door = findDoor(ctx, room.doorId)
  if (door) {
    const world = new Vector3()
    door.build.group.getWorldPosition(world)
    return { x: world.x, z: world.z }
  }
  const halfL = (ctx.floor.config.startClassroom.length ?? 10) / 2
  return { x: 0, z: halfL }
}

/**
 * Doorway approach lane: near the door in XZ, on corridor side or inside room.
 * Rejects positions that are only close in Euclidean distance through a wall.
 */
export function evaluateStillWorkingApproach(
  feetX: number,
  feetZ: number,
  room: Pick<RoomRuntime, 'approachAnchor' | 'corridorSignZ'>,
  radius = STILL_WORKING_APPROACH_RADIUS,
): { proximity: boolean; lane: boolean } {
  const dx = feetX - room.approachAnchor.x
  const dz = feetZ - room.approachAnchor.z
  const dist = Math.hypot(dx, dz)
  const proximity = dist <= radius
  const lateralOk = Math.abs(dx) <= STILL_WORKING_APPROACH_LATERAL
  // Depth along door normal: corridorSignZ points into the corridor from the door.
  const depthAlongCorridor = dz * room.corridorSignZ
  const inCorridorApproach =
    depthAlongCorridor >= -0.35 &&
    depthAlongCorridor <= STILL_WORKING_APPROACH_DEPTH
  const inRoom =
    depthAlongCorridor <= 0.35 &&
    depthAlongCorridor >= -STILL_WORKING_APPROACH_DEPTH
  const lane = proximity && lateralOk && (inCorridorApproach || inRoom)
  return { proximity, lane }
}

export function canApplyStillWorking(ctx: AnomalyContext): boolean {
  for (const room of STILL_WORKING_ROOMS) {
    if (!ctx.floor.entities.has(room.doorId) || !findDoor(ctx, room.doorId)) {
      return false
    }
    for (const id of room.monitorIds) {
      if (!ctx.floor.entities.has(id)) {
        return false
      }
      if (!getScreenMesh(ctx.floor.entities, id)) {
        return false
      }
    }
  }
  return true
}

export function isStillWorkingEligible(ctx: AnomalyContext): boolean {
  if (!canApplyStillWorking(ctx)) {
    return false
  }
  const decay = ctx.floor.materials.getDecay()
  return decay >= 0.14 && decay <= 0.66
}

export function getStillWorkingState(
  floor: UniversityFloorBuild,
): StillWorkingRestoreState | undefined {
  return floor.group.userData[USERDATA_KEY] as
    | StillWorkingRestoreState
    | undefined
}

export function getStillWorkingDiagnostics(
  floor: UniversityFloorBuild,
): StillWorkingDiagnostics {
  const state = getStillWorkingState(floor)
  if (!state) {
    return {
      anomalyId: STILL_WORKING_ID,
      rooms: STILL_WORKING_ROOMS.map((r) => ({
        label: r.label,
        phase: 'WAITING' as const,
        monitorCount: r.monitorIds.length,
        activatedCount: 0,
        activationStage: 0,
        elapsedSinceTrigger: 0,
        proximitySatisfied: false,
        approachLaneSatisfied: false,
        pendingScheduled: 0,
        triggerRadius: STILL_WORKING_APPROACH_RADIUS,
      })),
      totalMonitors: STILL_WORKING_MONITOR_IDS.length,
      totalActivated: 0,
      temporaryLights: 0,
      pendingActionsHint: 'inactive',
      triggerRadius: STILL_WORKING_APPROACH_RADIUS,
    }
  }
  const rooms = state.rooms.map((r) => ({
    label: r.label,
    phase: r.phase,
    monitorCount: r.monitorIds.length,
    activatedCount: r.activatedIds.size,
    activationStage: r.activationStage,
    elapsedSinceTrigger: r.elapsedSinceTrigger,
    proximitySatisfied: r.proximitySatisfied,
    approachLaneSatisfied: r.approachLaneSatisfied,
    pendingScheduled: r.pendingScheduled,
    triggerRadius: STILL_WORKING_APPROACH_RADIUS,
  }))
  return {
    anomalyId: STILL_WORKING_ID,
    rooms,
    totalMonitors: STILL_WORKING_MONITOR_IDS.length,
    totalActivated: rooms.reduce((s, r) => s + r.activatedCount, 0),
    temporaryLights: state.lights.length,
    pendingActionsHint: rooms
      .map(
        (r) =>
          `${r.label}:${r.phase} ${r.activatedCount}/${r.monitorCount} stage${r.activationStage} pend${r.pendingScheduled}`,
      )
      .join(' | '),
    triggerRadius: STILL_WORKING_APPROACH_RADIUS,
  }
}

export function formatStillWorkingDiagnostics(
  floor?: UniversityFloorBuild,
): string {
  if (!floor) {
    return STILL_WORKING_ROOMS.map(
      (r) => `${r.label}: ${r.monitorIds.length} monitors`,
    ).join('; ')
  }
  const d = getStillWorkingDiagnostics(floor)
  return d.rooms
    .map(
      (r) =>
        `${r.label}: ${r.activatedCount}/${r.monitorCount} (${r.phase}, stage ${r.activationStage}, t=${r.elapsedSinceTrigger.toFixed(1)}s, prox=${r.proximitySatisfied ? 1 : 0}, lane=${r.approachLaneSatisfied ? 1 : 0})`,
    )
    .join(' · ')
}

export type StillWorkingAudioHook =
  | 'still_working.first_monitor'
  | 'still_working.bank'
  | 'still_working.fan'
  | 'still_working.keyboard'

export function emitStillWorkingAudioHook(
  state: StillWorkingRestoreState,
  hook: StillWorkingAudioHook,
  play?: (id: string) => void,
): void {
  if (state.audioHooksFired.includes(hook)) {
    if (hook !== 'still_working.bank') {
      return
    }
  } else {
    state.audioHooksFired.push(hook)
  }
  play?.(hook)
}

function syncRoomFillLight(
  room: RoomRuntime,
  light: PointLight | undefined,
): void {
  if (!light) {
    return
  }
  const ratio =
    room.monitorIds.length === 0
      ? 0
      : room.activatedIds.size / room.monitorIds.length
  if (ratio <= 0) {
    light.intensity = 0
    light.visible = false
    return
  }
  // Very subtle after first monitor; ramp to restrained glow.
  light.intensity = 0.12 + ratio * 1.25
  light.visible = true
}

function activationStageForCount(count: number): number {
  if (count <= 0) {
    return 0
  }
  if (count === 1) {
    return 1
  }
  if (count < 4) {
    return 2
  }
  if (count === 4) {
    return 3
  }
  if (count < 8) {
    return 4
  }
  if (count === 8) {
    return 5
  }
  if (count < 12) {
    return 6
  }
  return 7
}

function activateMonitor(
  ctx: AnomalyContext,
  state: StillWorkingRestoreState,
  room: RoomRuntime,
  monitorId: string,
  onFirstMonitor?: () => void,
): void {
  if (room.activatedIds.has(monitorId)) {
    return
  }
  if (setScreenActive(ctx.floor.entities, monitorId, state.sharedDesktopMap)) {
    const wasEmpty = room.activatedIds.size === 0
    room.activatedIds.add(monitorId)
    room.activationStage = activationStageForCount(room.activatedIds.size)
    if (wasEmpty) {
      emitStillWorkingAudioHook(state, 'still_working.first_monitor')
      onFirstMonitor?.()
    }
    emitStillWorkingAudioHook(state, 'still_working.bank')
    const light = state.lights.find((l) => l.userData.roomKey === room.roomKey)
    syncRoomFillLight(room, light)
    if (room.activatedIds.size >= room.monitorIds.length) {
      room.phase = 'ACTIVE'
      room.activationStage = 7
    }
  }
}

function restoreDoorPresentation(
  ctx: AnomalyContext,
  doorSnap: DoorSnapshot,
): void {
  const door = findDoor(ctx, doorSnap.doorId)
  if (!door) {
    return
  }
  if (doorSnap.wasClosed) {
    if (!door.isClosed()) {
      door.forceClosed()
    }
  } else if (!door.isOpen()) {
    door.open(true)
  }
}

/**
 * Apply Still Working. All monitors stay inactive until approach choreography.
 */
export function applyStillWorking(
  ctx: AnomalyContext,
  options: { teachingHintPending?: boolean } = {},
): boolean {
  if (!canApplyStillWorking(ctx)) {
    return false
  }
  if (ctx.floor.group.userData[USERDATA_KEY]) {
    restoreStillWorking(ctx)
  }

  const screens: ScreenSnapshot[] = []
  const doors: DoorSnapshot[] = []

  for (const room of STILL_WORKING_ROOMS) {
    for (const id of room.monitorIds) {
      const mesh = getScreenMesh(ctx.floor.entities, id)
      if (!mesh) {
        return false
      }
      const snap = snapshotScreen(id, mesh)
      if (!snap) {
        return false
      }
      screens.push(snap)
    }
    const door = findDoor(ctx, room.doorId)!
    doors.push({ doorId: room.doorId, wasClosed: door.isClosed() })
  }

  let desktopMap: Texture | null = null
  const lights: PointLight[] = []
  const rooms: RoomRuntime[] = []

  try {
    desktopMap = createStillWorkingDesktopTexture()
    const feet = ctx.player.getFeetPosition(scratchFeet)

    for (const room of STILL_WORKING_ROOMS) {
      const anchor = doorApproachAnchor(ctx, room)
      const runtime: RoomRuntime = {
        label: room.label,
        roomKey: room.roomKey,
        doorId: room.doorId,
        phase: 'WAITING',
        monitorIds: room.monitorIds,
        banks: room.banks,
        corridorSignZ: room.corridorSignZ,
        activatedIds: new Set(),
        activationStage: 0,
        approachAnchor: anchor,
        triggeredAtAttemptTime: null,
        elapsedSinceTrigger: 0,
        graceRemaining: 0,
        proximitySatisfied: false,
        approachLaneSatisfied: false,
        pendingScheduled: 0,
      }

      const approach = evaluateStillWorkingApproach(
        feet.x,
        feet.z,
        runtime,
      )
      if (approach.lane) {
        // Already inside / at doorway (DEV apply) — brief observe grace.
        runtime.graceRemaining = INSIDE_OBSERVE_GRACE
      }
      rooms.push(runtime)

      const light = new PointLight(0xc5d0dc, 0, 5.5, 2)
      light.name = `still_working.light.${room.roomKey}`
      light.castShadow = false
      light.userData.roomKey = room.roomKey
      light.userData.stillWorkingTemp = true
      if (room.roomKey === 'classroom.second') {
        light.position.set(anchor.x, 1.35, anchor.z + 1.2)
      } else {
        light.position.set(anchor.x, 1.35, anchor.z - 1.1)
      }
      light.visible = false
      light.intensity = 0
      ctx.floor.group.add(light)
      lights.push(light)

      findDoor(ctx, room.doorId)!.open(true)
    }

    const state: StillWorkingRestoreState = {
      screens,
      doors,
      rooms,
      roomsDiscovered: 0,
      sharedDesktopMap: desktopMap,
      lights,
      thoughtWhoFired: false,
      teachingHintPending: Boolean(options.teachingHintPending),
      audioHooksFired: [],
      encounterClock: 0,
    }
    ctx.floor.group.userData[USERDATA_KEY] = state
    return true
  } catch (error) {
    for (const snap of screens) {
      restoreScreenSnapshot(ctx.floor.entities, snap)
    }
    for (const doorSnap of doors) {
      restoreDoorPresentation(ctx, doorSnap)
    }
    for (const light of lights) {
      light.parent?.remove(light)
      light.dispose()
    }
    desktopMap?.dispose()
    delete ctx.floor.group.userData[USERDATA_KEY]
    throw error
  }
}

export function restoreStillWorking(ctx: AnomalyContext): void {
  const state = getStillWorkingState(ctx.floor)
  if (!state) {
    return
  }

  for (const room of state.rooms) {
    room.phase = 'CANCELLED'
    room.pendingScheduled = 0
  }

  for (const snap of state.screens) {
    restoreScreenSnapshot(ctx.floor.entities, snap)
  }

  for (const doorSnap of state.doors) {
    restoreDoorPresentation(ctx, doorSnap)
  }

  for (const light of state.lights) {
    light.parent?.remove(light)
    light.dispose()
  }
  state.lights.length = 0

  state.sharedDesktopMap?.dispose()
  state.sharedDesktopMap = null

  delete ctx.floor.group.userData[USERDATA_KEY]
}

export interface StillWorkingEncounterHost {
  schedule: (
    id: string,
    delaySeconds: number,
    run: () => void,
    onceKey?: string,
  ) => void
  attemptId: number
}

export interface StillWorkingEncounterHooks {
  onFirstMonitorActivated?: (roomLabel: string) => void
  onRoomTriggered?: (roomLabel: string, isSecond: boolean) => void
}

function scheduleRoomChoreography(
  ctx: AnomalyContext,
  room: RoomRuntime,
  host: StillWorkingEncounterHost,
  hooks?: StillWorkingEncounterHooks,
): void {
  const flatIds = room.banks.flatMap((b) => [...b])
  let scheduled = 0

  for (let i = 0; i < flatIds.length; i += 1) {
    const monitorId = flatIds[i]!
    const delay =
      STILL_WORKING_ACTIVATION_TIMES[i] ??
      STILL_WORKING_ACTIVATION_TIMES[STILL_WORKING_ACTIVATION_TIMES.length - 1]!
    scheduled += 1
    host.schedule(
      `still_working.${room.roomKey}.mon.${i}`,
      delay,
      () => {
        const live = getStillWorkingState(ctx.floor)
        if (!live) {
          return
        }
        const liveRoom = live.rooms.find((r) => r.roomKey === room.roomKey)
        if (
          !liveRoom ||
          liveRoom.phase === 'CANCELLED' ||
          liveRoom.phase === 'WAITING'
        ) {
          return
        }
        liveRoom.pendingScheduled = Math.max(0, liveRoom.pendingScheduled - 1)
        liveRoom.elapsedSinceTrigger = Math.max(
          liveRoom.elapsedSinceTrigger,
          delay,
        )
        if (liveRoom.phase === 'TRIGGERED') {
          liveRoom.phase = 'ACTIVATING'
        }
        activateMonitor(ctx, live, liveRoom, monitorId, () => {
          hooks?.onFirstMonitorActivated?.(liveRoom.label)
          if (live.teachingHintPending) {
            live.teachingHintPending = false
          }
        })
      },
      `still_working_${host.attemptId}_${room.roomKey}_mon_${i}`,
    )
  }

  scheduled += 1
  host.schedule(
    `still_working.${room.roomKey}.active`,
    STILL_WORKING_ACTIVE_AT,
    () => {
      const live = getStillWorkingState(ctx.floor)
      if (!live) {
        return
      }
      const liveRoom = live.rooms.find((r) => r.roomKey === room.roomKey)
      if (!liveRoom || liveRoom.phase === 'CANCELLED') {
        return
      }
      liveRoom.pendingScheduled = Math.max(0, liveRoom.pendingScheduled - 1)
      liveRoom.elapsedSinceTrigger = Math.max(
        liveRoom.elapsedSinceTrigger,
        STILL_WORKING_ACTIVE_AT,
      )
      if (liveRoom.activatedIds.size >= liveRoom.monitorIds.length) {
        liveRoom.phase = 'ACTIVE'
        liveRoom.activationStage = 7
      }
    },
    `still_working_${host.attemptId}_${room.roomKey}_active`,
  )

  room.pendingScheduled = scheduled
}

/**
 * Drive proximity activation from EncounterDirector.
 * Classrooms are independent — approaching one never starts the other.
 */
export function updateStillWorkingEncounter(
  ctx: AnomalyContext,
  player: PlayerCollider,
  host: StillWorkingEncounterHost,
  hooks?: StillWorkingEncounterHooks,
  deltaSeconds = 0,
): void {
  const state = getStillWorkingState(ctx.floor)
  if (!state) {
    return
  }

  if (deltaSeconds > 0) {
    state.encounterClock += deltaSeconds
  }

  const feet = player.getFeetPosition(scratchFeet)

  for (const room of state.rooms) {
    const approach = evaluateStillWorkingApproach(feet.x, feet.z, room)
    room.proximitySatisfied = approach.proximity
    room.approachLaneSatisfied = approach.lane

    if (room.graceRemaining > 0) {
      room.graceRemaining = Math.max(0, room.graceRemaining - deltaSeconds)
    }

    if (
      room.phase === 'ACTIVE' ||
      room.phase === 'CANCELLED' ||
      room.phase === 'ACTIVATING' ||
      room.phase === 'TRIGGERED'
    ) {
      if (
        room.phase === 'ACTIVATING' ||
        room.phase === 'TRIGGERED'
      ) {
        room.elapsedSinceTrigger += deltaSeconds
      }
      continue
    }

    if (room.phase !== 'WAITING') {
      continue
    }

    if (room.graceRemaining > 0) {
      continue
    }

    if (!approach.lane) {
      continue
    }

    // Start this classroom only.
    room.phase = 'TRIGGERED'
    room.triggeredAtAttemptTime = state.encounterClock
    room.elapsedSinceTrigger = 0
    room.activationStage = 0
    state.roomsDiscovered += 1
    const isSecond = state.roomsDiscovered >= 2
    hooks?.onRoomTriggered?.(room.label, isSecond)
    emitStillWorkingAudioHook(state, 'still_working.fan')
    scheduleRoomChoreography(ctx, room, host, hooks)
  }
}

/** Test helper: count monitors currently in active appearance. */
export function countActiveStillWorkingScreens(ctx: AnomalyContext): number {
  const state = getStillWorkingState(ctx.floor)
  if (!state) {
    return 0
  }
  return state.rooms.reduce((n, r) => n + r.activatedIds.size, 0)
}

export function countActiveStillWorkingScreensInRoom(
  ctx: AnomalyContext,
  roomKey: string,
): number {
  const state = getStillWorkingState(ctx.floor)
  const room = state?.rooms.find((r) => r.roomKey === roomKey)
  return room?.activatedIds.size ?? 0
}

/** Force-complete a room (tests only). */
export function forceActivateStillWorkingRoom(
  ctx: AnomalyContext,
  roomKey: string,
): void {
  const state = getStillWorkingState(ctx.floor)
  if (!state) {
    return
  }
  const room = state.rooms.find((r) => r.roomKey === roomKey)
  if (!room) {
    return
  }
  for (const id of room.monitorIds) {
    activateMonitor(ctx, state, room, id)
  }
  room.phase = 'ACTIVE'
  room.activationStage = 7
  room.elapsedSinceTrigger = STILL_WORKING_ACTIVE_AT
  room.pendingScheduled = 0
}

export function peekStillWorkingScreenMaterial(
  ctx: AnomalyContext,
  monitorId: string,
): MeshStandardMaterial | null {
  const mesh = getScreenMesh(ctx.floor.entities, monitorId)
  return mesh ? getScreenMaterial(mesh) : null
}

/** Mark teaching hint so first monitor can release narrative guidance. */
export function setStillWorkingTeachingHintPending(
  floor: UniversityFloorBuild,
  pending: boolean,
): void {
  const state = getStillWorkingState(floor)
  if (state) {
    state.teachingHintPending = pending
  }
}

export function consumeStillWorkingTeachingHint(
  floor: UniversityFloorBuild,
): boolean {
  const state = getStillWorkingState(floor)
  if (!state?.teachingHintPending) {
    return false
  }
  state.teachingHintPending = false
  return true
}

/**
 * The Watcher — corridor chair that reorients (then optionally approaches)
 * only while confidently unobserved. One scored anomaly; silent by default.
 */
import { PerspectiveCamera, Raycaster, Vector3 } from 'three'
import type { AnomalyContext } from './AnomalyDefinition'
import { createChair } from '../../world/furniture/ChairFactory'
import { buildCorridorPlan } from '../../world/FloorConfig'
import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import type { PlayerCollider } from '../../physics/PlayerCollider'
import {
  evaluateObservation,
  fillChairObservationSamples,
  type ObservationResult,
} from '../observation/ObservationQuery'
import { yawFacingLocalPoint } from './theAudience'

export const THE_WATCHER_ID = 'the_watcher'
export const THE_WATCHER_CHAIR_ID = 'anomaly.the_watcher.chair'
export const THE_WATCHER_COLLIDER_ID = 'collision:anomaly.the_watcher.chair'

const USERDATA_KEY = '_theWatcher'

/** Persistent decay band ≈ Floors 5–1 (matches The Missing Room). */
export const THE_WATCHER_MIN_DECAY = 0.34

export type WatcherPhase =
  | 'WAITING_FOR_FIRST_OBSERVATION'
  | 'FIRST_OBSERVATION_CONFIRMED'
  | 'WAITING_FOR_FIRST_LOOK_AWAY'
  | 'FIRST_CHANGE_APPLIED'
  | 'WAITING_FOR_SECOND_OBSERVATION'
  | 'SECOND_OBSERVATION_CONFIRMED'
  | 'WAITING_FOR_SECOND_LOOK_AWAY'
  | 'SECOND_CHANGE_APPLIED'
  | 'COMPLETE'
  | 'CANCELLED'

export interface WatcherSpawnPose {
  x: number
  y: number
  z: number
  /** Yaw; chair local +Z is forward. */
  yaw: number
  label: string
}

/** Observation hysteresis (seconds). */
export const WATCHER_MIN_OBSERVE_SECONDS = 0.45
export const WATCHER_MIN_LOOK_AWAY_SECONDS = 0.75
export const WATCHER_MIN_MOVE_DISTANCE = 2.0
export const WATCHER_SECOND_MOVE_METERS = 1.1
export const WATCHER_PLAYER_OCCUPANCY_RADIUS = 1.05

/** Chair observation half-extents (metres) matching ChairFactory collider. */
const CHAIR_HALF_W = 0.23
const CHAIR_HALF_H = 0.45
const CHAIR_HALF_D = 0.24

export type WatcherAudioHooks = {
  onOrientationChange?: () => void
  onPositionChange?: () => void
}

export interface WatcherRuntimeState {
  chairId: string
  colliderId: string
  spawn: WatcherSpawnPose
  phase: WatcherPhase
  observeAccum: number
  lookAwayAccum: number
  rotationChange: 'pending' | 'complete'
  positionChange: 'pending' | 'complete' | 'skipped'
  colliderActive: boolean
  lastObservation: ObservationResult | null
  recordedPlayerX: number
  recordedPlayerZ: number
  cancelled: boolean
  audioHooks: WatcherAudioHooks | null
}

interface WatcherRestoreState {
  runtime: WatcherRuntimeState
}

const scratchFeet = new Vector3()
const scratchCenter = new Vector3()
const samplePool: Vector3[] = [
  new Vector3(),
  new Vector3(),
  new Vector3(),
  new Vector3(),
  new Vector3(),
]
const destSamplePool: Vector3[] = [
  new Vector3(),
  new Vector3(),
  new Vector3(),
  new Vector3(),
  new Vector3(),
]
const sharedRaycaster = new Raycaster()

/** Authored corridor placements derived from the live floor plan. */
export function listWatcherSpawnPoses(
  floor: UniversityFloorBuild,
): WatcherSpawnPose[] {
  const plan = buildCorridorPlan(floor.config)
  const cz = (plan.ewNorthZ + plan.ewSouthZ) / 2
  return [
    {
      x: -1.5,
      y: 0,
      z: cz,
      yaw: 0,
      label: 'classroom-section-center',
    },
    {
      x: -3.6,
      y: 0,
      z: cz + 0.35,
      yaw: Math.PI,
      label: 'classroom-section-west',
    },
    {
      x: 4.6,
      y: 0,
      z: cz - 0.25,
      yaw: 0,
      label: 'east-of-ata206',
    },
  ]
}

export function corridorClearanceAt(
  floor: UniversityFloorBuild,
  _x: number,
  z: number,
): { north: number; south: number; corridorWidth: number } {
  const plan = buildCorridorPlan(floor.config)
  return {
    north: z - plan.ewNorthZ,
    south: plan.ewSouthZ - z,
    corridorWidth: plan.ewSouthZ - plan.ewNorthZ,
  }
}

function isInsideCorridorWalk(
  floor: UniversityFloorBuild,
  x: number,
  z: number,
  margin = 0.55,
): boolean {
  const plan = buildCorridorPlan(floor.config)
  const inEw =
    x >= plan.ewMinX + margin &&
    x <= plan.ewMaxX - margin &&
    z >= plan.ewNorthZ + margin &&
    z <= plan.ewSouthZ - margin
  if (inEw) {
    return true
  }
  const inNs =
    x >= plan.nsWestX + margin &&
    x <= plan.nsEastX - margin &&
    z >= plan.nsNorthZ + margin &&
    z <= plan.nsSouthZ - margin
  return inNs
}

export function isPlayerOccupyingWatcherSpawn(
  player: PlayerCollider,
  spawn: WatcherSpawnPose,
  radius = WATCHER_PLAYER_OCCUPANCY_RADIUS,
): boolean {
  const feet = player.getFeetPosition(scratchFeet)
  return Math.hypot(feet.x - spawn.x, feet.z - spawn.z) < radius
}

export function listValidWatcherSpawns(ctx: AnomalyContext): WatcherSpawnPose[] {
  return listWatcherSpawnPoses(ctx.floor).filter(
    (s) =>
      isInsideCorridorWalk(ctx.floor, s.x, s.z) &&
      !isPlayerOccupyingWatcherSpawn(ctx.player, s),
  )
}

export function canApplyTheWatcher(ctx: AnomalyContext): boolean {
  return listValidWatcherSpawns(ctx).length > 0
}

export function isTheWatcherEligible(ctx: AnomalyContext): boolean {
  if (!canApplyTheWatcher(ctx)) {
    return false
  }
  const decay = ctx.floor.materials.getDecay()
  return decay >= THE_WATCHER_MIN_DECAY && decay <= 1.0
}

function resolveSpawn(ctx: AnomalyContext): WatcherSpawnPose | null {
  const valid = listValidWatcherSpawns(ctx)
  if (valid.length === 0) {
    return null
  }
  const salt = ctx.selectionSalt ?? 0
  return valid[salt % valid.length]!
}

export function getWatcherState(
  floor: UniversityFloorBuild,
): WatcherRestoreState | undefined {
  return floor.group.userData[USERDATA_KEY] as WatcherRestoreState | undefined
}

export function getWatcherRuntime(
  floor: UniversityFloorBuild,
): WatcherRuntimeState | null {
  return getWatcherState(floor)?.runtime ?? null
}

function collectOccluders(floor: UniversityFloorBuild): import('three').Object3D[] {
  const chair = floor.entities.get(THE_WATCHER_CHAIR_ID)
  return floor.collisionMeshes.filter((mesh) => {
    let node: import('three').Object3D | null = mesh
    while (node) {
      if (chair && node === chair) {
        return false
      }
      if (node.name === THE_WATCHER_CHAIR_ID) {
        return false
      }
      node = node.parent
    }
    return true
  })
}

function chairWorldSamples(
  x: number,
  y: number,
  z: number,
  yaw: number,
  pool: Vector3[],
): Vector3[] {
  return fillChairObservationSamples(
    x,
    y,
    z,
    CHAIR_HALF_W,
    CHAIR_HALF_H,
    CHAIR_HALF_D,
    yaw,
    pool,
  )
}

export function observeWatcherChair(
  camera: PerspectiveCamera,
  floor: UniversityFloorBuild,
  x: number,
  y: number,
  z: number,
  yaw: number,
  pool: Vector3[] = samplePool,
): ObservationResult {
  const samples = chairWorldSamples(x, y, z, yaw, pool)
  return evaluateObservation(camera, samples, {
    occluders: collectOccluders(floor),
    raycaster: sharedRaycaster,
    potentialPadDegrees: 6,
    unobservedMarginDegrees: 10,
  })
}

function syncChairCollider(ctx: AnomalyContext, colliderId: string): void {
  if (ctx.world.getColliderIds().includes(colliderId)) {
    ctx.world.updateCollider(colliderId)
  }
}

function placeChair(
  ctx: AnomalyContext,
  spawn: WatcherSpawnPose,
): { group: import('three').Group; colliderId: string } {
  const build = createChair(ctx.floor.materials, THE_WATCHER_CHAIR_ID)
  build.group.position.set(spawn.x, spawn.y, spawn.z)
  build.group.rotation.y = spawn.yaw
  build.group.visible = true
  for (const mesh of build.collisionMeshes) {
    mesh.userData.entityId = THE_WATCHER_CHAIR_ID
  }
  ctx.floor.group.add(build.group)
  build.group.updateMatrixWorld(true)

  if (ctx.floor.entities.has(THE_WATCHER_CHAIR_ID)) {
    ctx.floor.entities.unregister(THE_WATCHER_CHAIR_ID)
  }
  ctx.floor.entities.register(THE_WATCHER_CHAIR_ID, build.group, {
    colliderId: THE_WATCHER_COLLIDER_ID,
  })

  const colliderMesh = build.collisionMeshes[0]!
  if (ctx.world.getColliderIds().includes(THE_WATCHER_COLLIDER_ID)) {
    ctx.world.removeCollider(THE_WATCHER_COLLIDER_ID)
  }
  ctx.world.registerCollider(colliderMesh, THE_WATCHER_COLLIDER_ID)
  ctx.floor.collisionMeshes.push(colliderMesh)

  return { group: build.group, colliderId: THE_WATCHER_COLLIDER_ID }
}

function removeChairResources(ctx: AnomalyContext): void {
  const chair = ctx.floor.entities.get(THE_WATCHER_CHAIR_ID)
  if (ctx.world.getColliderIds().includes(THE_WATCHER_COLLIDER_ID)) {
    ctx.world.removeCollider(THE_WATCHER_COLLIDER_ID)
  }
  if (chair) {
    chair.parent?.remove(chair)
    // Dispose only unique collider geometry (shared seat/leg geos stay alive).
    chair.traverse((obj) => {
      const mesh = obj as import('three').Mesh
      if (
        mesh.isMesh &&
        mesh.name.endsWith('.collider') &&
        mesh.geometry
      ) {
        mesh.geometry.dispose()
      }
    })
  }
  if (ctx.floor.entities.has(THE_WATCHER_CHAIR_ID)) {
    ctx.floor.entities.unregister(THE_WATCHER_CHAIR_ID)
  }

  const meshes = ctx.floor.collisionMeshes
  for (let i = meshes.length - 1; i >= 0; i -= 1) {
    if (meshes[i]?.userData?.entityId === THE_WATCHER_CHAIR_ID) {
      meshes.splice(i, 1)
    }
  }
}

/** Add unregister to keep repeated apply/restore bounded — see EntityRegistry patch. */

export function applyTheWatcher(ctx: AnomalyContext): boolean {
  if (getWatcherState(ctx.floor)) {
    restoreTheWatcher(ctx)
  }

  if (!canApplyTheWatcher(ctx)) {
    return false
  }

  const spawn = resolveSpawn(ctx)
  if (!spawn) {
    return false
  }
  if (isPlayerOccupyingWatcherSpawn(ctx.player, spawn)) {
    return false
  }

  placeChair(ctx, spawn)

  const runtime: WatcherRuntimeState = {
    chairId: THE_WATCHER_CHAIR_ID,
    colliderId: THE_WATCHER_COLLIDER_ID,
    spawn: { ...spawn },
    phase: 'WAITING_FOR_FIRST_OBSERVATION',
    observeAccum: 0,
    lookAwayAccum: 0,
    rotationChange: 'pending',
    positionChange: 'pending',
    colliderActive: true,
    lastObservation: null,
    recordedPlayerX: 0,
    recordedPlayerZ: 0,
    cancelled: false,
    audioHooks: null,
  }

  ctx.floor.group.userData[USERDATA_KEY] = { runtime } satisfies WatcherRestoreState
  return true
}

export function restoreTheWatcher(ctx: AnomalyContext): void {
  const state = getWatcherState(ctx.floor)
  if (!state) {
    // Still scrub any orphaned chair.
    if (
      ctx.floor.entities.has(THE_WATCHER_CHAIR_ID) ||
      ctx.world.getColliderIds().includes(THE_WATCHER_COLLIDER_ID)
    ) {
      removeChairResources(ctx)
    }
    return
  }
  state.runtime.phase = 'CANCELLED'
  state.runtime.cancelled = true
  state.runtime.colliderActive = false
  removeChairResources(ctx)
  delete ctx.floor.group.userData[USERDATA_KEY]
}

export function cancelTheWatcherEncounter(floor: UniversityFloorBuild): void {
  const runtime = getWatcherRuntime(floor)
  if (!runtime || runtime.cancelled) {
    return
  }
  runtime.phase = 'CANCELLED'
  runtime.cancelled = true
  runtime.observeAccum = 0
  runtime.lookAwayAccum = 0
}

export function setWatcherAudioHooks(
  floor: UniversityFloorBuild,
  hooks: WatcherAudioHooks | null,
): void {
  const runtime = getWatcherRuntime(floor)
  if (runtime) {
    runtime.audioHooks = hooks
  }
}

function recordPlayer(runtime: WatcherRuntimeState, player: PlayerCollider): void {
  const feet = player.getFeetPosition(scratchFeet)
  runtime.recordedPlayerX = feet.x
  runtime.recordedPlayerZ = feet.z
}

function applyOrientationChange(
  ctx: AnomalyContext,
  runtime: WatcherRuntimeState,
): boolean {
  const chair = ctx.floor.entities.get(THE_WATCHER_CHAIR_ID)
  if (!chair) {
    return false
  }
  const yaw = yawFacingLocalPoint(
    chair.position.x,
    chair.position.z,
    runtime.recordedPlayerX,
    runtime.recordedPlayerZ,
  )
  chair.rotation.y = yaw
  chair.updateMatrixWorld(true)
  syncChairCollider(ctx, runtime.colliderId)
  runtime.rotationChange = 'complete'
  runtime.audioHooks?.onOrientationChange?.()
  return true
}

function proposeApproachDestination(
  floor: UniversityFloorBuild,
  chairX: number,
  chairZ: number,
  playerX: number,
  playerZ: number,
): { x: number; z: number } | null {
  const dx = playerX - chairX
  const dz = playerZ - chairZ
  const dist = Math.hypot(dx, dz)
  if (dist < WATCHER_MIN_MOVE_DISTANCE + 0.15) {
    return null
  }
  const step = Math.min(WATCHER_SECOND_MOVE_METERS, dist - WATCHER_MIN_MOVE_DISTANCE)
  if (step < 0.8) {
    return null
  }
  const nx = chairX + (dx / dist) * step
  const nz = chairZ + (dz / dist) * step
  if (!isInsideCorridorWalk(floor, nx, nz, 0.6)) {
    return null
  }
  const sep = Math.hypot(playerX - nx, playerZ - nz)
  if (sep < WATCHER_MIN_MOVE_DISTANCE) {
    return null
  }
  return { x: nx, z: nz }
}

function applyPositionChange(
  ctx: AnomalyContext,
  runtime: WatcherRuntimeState,
  camera: PerspectiveCamera,
): boolean {
  const chair = ctx.floor.entities.get(THE_WATCHER_CHAIR_ID)
  if (!chair) {
    return false
  }
  const dest = proposeApproachDestination(
    ctx.floor,
    chair.position.x,
    chair.position.z,
    runtime.recordedPlayerX,
    runtime.recordedPlayerZ,
  )
  if (!dest) {
    runtime.positionChange = 'skipped'
    return false
  }

  // Both current and destination volumes must be confidently unobserved.
  const currentObs = observeWatcherChair(
    camera,
    ctx.floor,
    chair.position.x,
    chair.position.y,
    chair.position.z,
    chair.rotation.y,
    samplePool,
  )
  const destObs = observeWatcherChair(
    camera,
    ctx.floor,
    dest.x,
    chair.position.y,
    dest.z,
    chair.rotation.y,
    destSamplePool,
  )
  if (
    !currentObs.confidentlyUnobserved ||
    currentObs.confidentlyVisible ||
    !destObs.confidentlyUnobserved ||
    destObs.confidentlyVisible
  ) {
    return false
  }

  chair.position.x = dest.x
  chair.position.z = dest.z
  chair.updateMatrixWorld(true)
  syncChairCollider(ctx, runtime.colliderId)
  runtime.positionChange = 'complete'
  runtime.audioHooks?.onPositionChange?.()
  return true
}

/**
 * Attempt-scoped encounter tick. Requires a live camera for observation checks.
 * Pause is owned by EncounterDirector (this is not called while paused).
 */
export function updateTheWatcherEncounter(
  ctx: AnomalyContext,
  player: PlayerCollider,
  camera: PerspectiveCamera | null,
  deltaSeconds: number,
): void {
  const runtime = getWatcherRuntime(ctx.floor)
  if (!runtime || runtime.cancelled) {
    return
  }
  if (
    runtime.phase === 'COMPLETE' ||
    runtime.phase === 'CANCELLED' ||
    runtime.phase === 'SECOND_CHANGE_APPLIED'
  ) {
    if (runtime.phase === 'SECOND_CHANGE_APPLIED') {
      runtime.phase = 'COMPLETE'
    }
    return
  }
  if (!camera) {
    return
  }

  const chair = ctx.floor.entities.get(THE_WATCHER_CHAIR_ID)
  if (!chair) {
    return
  }

  const dt = Math.max(0, deltaSeconds)
  const obs = observeWatcherChair(
    camera,
    ctx.floor,
    chair.position.x,
    chair.position.y,
    chair.position.z,
    chair.rotation.y,
  )
  runtime.lastObservation = obs

  const feet = player.getFeetPosition(scratchFeet)
  const distance = Math.hypot(feet.x - chair.position.x, feet.z - chair.position.z)
  const farEnough = distance >= WATCHER_MIN_MOVE_DISTANCE

  switch (runtime.phase) {
    case 'WAITING_FOR_FIRST_OBSERVATION': {
      if (obs.confidentlyVisible) {
        runtime.observeAccum += dt
        if (runtime.observeAccum >= WATCHER_MIN_OBSERVE_SECONDS) {
          runtime.phase = 'FIRST_OBSERVATION_CONFIRMED'
          recordPlayer(runtime, player)
        }
      } else {
        runtime.observeAccum = Math.max(0, runtime.observeAccum - dt * 0.5)
      }
      break
    }
    case 'FIRST_OBSERVATION_CONFIRMED': {
      runtime.phase = 'WAITING_FOR_FIRST_LOOK_AWAY'
      runtime.lookAwayAccum = 0
      break
    }
    case 'WAITING_FOR_FIRST_LOOK_AWAY': {
      // Occlusion may leave potentiallyVisible true while confidentlyUnobserved.
      if (obs.confidentlyVisible || !obs.confidentlyUnobserved || !farEnough) {
        runtime.lookAwayAccum = 0
        break
      }
      runtime.lookAwayAccum += dt
      if (runtime.lookAwayAccum >= WATCHER_MIN_LOOK_AWAY_SECONDS) {
        // Fresh check immediately before mutation.
        const fresh = observeWatcherChair(
          camera,
          ctx.floor,
          chair.position.x,
          chair.position.y,
          chair.position.z,
          chair.rotation.y,
        )
        runtime.lastObservation = fresh
        if (fresh.confidentlyUnobserved && !fresh.confidentlyVisible) {
          recordPlayer(runtime, player)
          if (applyOrientationChange(ctx, runtime)) {
            runtime.phase = 'FIRST_CHANGE_APPLIED'
            runtime.lookAwayAccum = 0
            runtime.observeAccum = 0
          }
        } else {
          runtime.lookAwayAccum = 0
        }
      }
      break
    }
    case 'FIRST_CHANGE_APPLIED': {
      runtime.phase = 'WAITING_FOR_SECOND_OBSERVATION'
      runtime.observeAccum = 0
      break
    }
    case 'WAITING_FOR_SECOND_OBSERVATION': {
      if (obs.confidentlyVisible) {
        runtime.observeAccum += dt
        if (runtime.observeAccum >= WATCHER_MIN_OBSERVE_SECONDS) {
          runtime.phase = 'SECOND_OBSERVATION_CONFIRMED'
          recordPlayer(runtime, player)
        }
      } else {
        runtime.observeAccum = Math.max(0, runtime.observeAccum - dt * 0.5)
      }
      break
    }
    case 'SECOND_OBSERVATION_CONFIRMED': {
      runtime.phase = 'WAITING_FOR_SECOND_LOOK_AWAY'
      runtime.lookAwayAccum = 0
      break
    }
    case 'WAITING_FOR_SECOND_LOOK_AWAY': {
      if (obs.confidentlyVisible || !obs.confidentlyUnobserved || !farEnough) {
        runtime.lookAwayAccum = 0
        break
      }
      runtime.lookAwayAccum += dt
      if (runtime.lookAwayAccum >= WATCHER_MIN_LOOK_AWAY_SECONDS) {
        recordPlayer(runtime, player)
        const moved = applyPositionChange(ctx, runtime, camera)
        if (moved) {
          runtime.phase = 'SECOND_CHANGE_APPLIED'
        } else if (runtime.positionChange === 'skipped') {
          runtime.phase = 'COMPLETE'
        } else {
          // Deferred — keep waiting for a safe window.
          runtime.lookAwayAccum = Math.min(
            runtime.lookAwayAccum,
            WATCHER_MIN_LOOK_AWAY_SECONDS * 0.5,
          )
        }
      }
      break
    }
    default:
      break
  }

  void scratchCenter
}

export interface WatcherDiagnostics {
  anomalyId: string
  phase: WatcherPhase | '—'
  observed: 'Yes' | 'No'
  potentiallyVisible: 'Yes' | 'No'
  occluded: 'Yes' | 'No'
  lookAwayTime: number
  distance: number
  rotationChange: WatcherRuntimeState['rotationChange'] | '—'
  positionChange: WatcherRuntimeState['positionChange'] | '—'
  collider: 'Active' | 'Inactive'
  spawnLabel: string
}

export function getWatcherDiagnostics(
  floor: UniversityFloorBuild,
  player?: PlayerCollider,
): WatcherDiagnostics {
  const runtime = getWatcherRuntime(floor)
  if (!runtime) {
    return {
      anomalyId: THE_WATCHER_ID,
      phase: '—',
      observed: 'No',
      potentiallyVisible: 'No',
      occluded: 'No',
      lookAwayTime: 0,
      distance: 0,
      rotationChange: '—',
      positionChange: '—',
      collider: 'Inactive',
      spawnLabel: '—',
    }
  }
  const chair = floor.entities.get(THE_WATCHER_CHAIR_ID)
  let distance = 0
  if (player && chair) {
    const feet = player.getFeetPosition(scratchFeet)
    distance = Math.hypot(feet.x - chair.position.x, feet.z - chair.position.z)
  }
  const obs = runtime.lastObservation
  return {
    anomalyId: THE_WATCHER_ID,
    phase: runtime.phase,
    observed: obs?.confidentlyVisible ? 'Yes' : 'No',
    potentiallyVisible: obs?.potentiallyVisible ? 'Yes' : 'No',
    occluded: obs?.occluded ? 'Yes' : 'No',
    lookAwayTime: runtime.lookAwayAccum,
    distance,
    rotationChange: runtime.rotationChange,
    positionChange: runtime.positionChange,
    collider: runtime.colliderActive ? 'Active' : 'Inactive',
    spawnLabel: runtime.spawn.label,
  }
}

export function formatWatcherDiagnostics(
  floor: UniversityFloorBuild,
  player?: PlayerCollider,
): string {
  const d = getWatcherDiagnostics(floor, player)
  return [
    `PHASE: ${d.phase}`,
    `OBSERVED: ${d.observed}`,
    `POTENTIALLY VISIBLE: ${d.potentiallyVisible}`,
    `OCCLUDED: ${d.occluded}`,
    `LOOK-AWAY TIME: ${d.lookAwayTime.toFixed(2)}s`,
    `DISTANCE: ${d.distance.toFixed(2)}m`,
    `ROTATION CHANGE: ${d.rotationChange}`,
    `POSITION CHANGE: ${d.positionChange}`,
    `COLLIDER: ${d.collider}`,
  ].join('\n')
}

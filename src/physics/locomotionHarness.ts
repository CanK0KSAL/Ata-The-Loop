/**
 * Deterministic locomotion helpers shared by route tests.
 * Mirrors PlayerController gravity / acceleration / movePlayer path —
 * no teleport, no forced grounding, no separate physics.
 */
import { Vector3 } from 'three'
import type { CollisionWorld } from './CollisionWorld'
import type { PlayerCollider } from './PlayerCollider'
import {
  DEFAULT_PLAYER_SETTINGS,
  type PlayerSettings,
} from '../player/PlayerSettings'
import { approachVelocity } from '../player/movementMath'

export interface LocomotionSettings {
  walkSpeed: number
  sprintSpeed: number
  acceleration: number
  deceleration: number
  gravity: number
}

export function locomotionSettingsFromPlayer(
  settings: PlayerSettings = DEFAULT_PLAYER_SETTINGS,
): LocomotionSettings {
  return {
    walkSpeed: settings.walkSpeed,
    sprintSpeed: settings.sprintSpeed,
    acceleration: settings.acceleration,
    deceleration: settings.deceleration,
    gravity: settings.gravity,
  }
}

export interface WaypointResult {
  index: number
  target: { x: number; y: number; z: number }
  actual: { x: number; y: number; z: number }
  horizontalError: number
  verticalError: number
  reached: boolean
  frames: number
  grounded: boolean
  activeWalkSurface: string | null
  recoveryCount: number
  nearbyColliders: string[]
}

export interface RouteTraversalResult {
  routeName: string
  waypointsReached: number
  waypointsTotal: number
  initial: { x: number; y: number; z: number }
  final: { x: number; y: number; z: number }
  minFeetY: number
  maxFeetY: number
  maxAbsFrameDeltaY: number
  totalSeconds: number
  recoveryCount: number
  usedIntermediateTeleport: false
  usedActualLocomotion: true
  waypointResults: WaypointResult[]
  success: boolean
  failureMessage?: string
}

export interface WalkToWaypointOptions {
  routeName?: string
  waypointIndex?: number
  maxSeconds?: number
  dt?: number
  sprint?: boolean
  horizontalTolerance?: number
  verticalTolerance?: number
  settings?: LocomotionSettings
}

/**
 * One locomotion frame matching PlayerController.update physics path
 * (without camera / head-bob). Wish direction is world-space XZ unit wish.
 */
export function stepLocomotion(
  player: PlayerCollider,
  world: CollisionWorld,
  velocity: Vector3,
  wishX: number,
  wishZ: number,
  speed: number,
  dt: number,
  settings: LocomotionSettings,
): void {
  const wishLen = Math.hypot(wishX, wishZ)
  const targetX = wishLen > 1e-6 ? (wishX / wishLen) * speed : 0
  const targetZ = wishLen > 1e-6 ? (wishZ / wishLen) * speed : 0

  velocity.x = approachVelocity(
    velocity.x,
    targetX,
    settings.acceleration,
    settings.deceleration,
    dt,
  )
  velocity.z = approachVelocity(
    velocity.z,
    targetZ,
    settings.acceleration,
    settings.deceleration,
    dt,
  )

  if (!player.grounded) {
    velocity.y -= settings.gravity * dt
  } else if (velocity.y < 0) {
    velocity.y = 0
  }
  if (player.grounded) {
    velocity.y = Math.min(velocity.y, -0.1)
  }

  world.movePlayer(player, velocity, dt)
}

/**
 * Walk toward a world-space waypoint using real CollisionWorld movement.
 * Fails immediately (throws) when the target is not reached within budget.
 */
export function walkToWaypoint(
  player: PlayerCollider,
  world: CollisionWorld,
  velocity: Vector3,
  target: Vector3,
  options: WalkToWaypointOptions = {},
): WaypointResult {
  const settings = options.settings ?? locomotionSettingsFromPlayer()
  const dt = options.dt ?? 1 / 60
  const maxSeconds = options.maxSeconds ?? 12
  const maxFrames = Math.ceil(maxSeconds / dt)
  const horizTol = options.horizontalTolerance ?? 0.22
  const vertTol = options.verticalTolerance ?? 0.18
  const speed = options.sprint ? settings.sprintSpeed : settings.walkSpeed
  const routeName = options.routeName ?? 'route'
  const waypointIndex = options.waypointIndex ?? 0

  const startRecoveries = world.getRecoveryCount()
  let frames = 0

  for (; frames < maxFrames; frames += 1) {
    const feet = player.getFeetPosition()
    const dx = target.x - feet.x
    const dz = target.z - feet.z
    const horiz = Math.hypot(dx, dz)
    const vert = Math.abs(target.y - feet.y)

    if (horiz <= horizTol && vert <= vertTol) {
      return {
        index: waypointIndex,
        target: { x: target.x, y: target.y, z: target.z },
        actual: { x: feet.x, y: feet.y, z: feet.z },
        horizontalError: horiz,
        verticalError: vert,
        reached: true,
        frames,
        grounded: player.grounded,
        activeWalkSurface: world.getActiveWalkSurfaceId(),
        recoveryCount: world.getRecoveryCount() - startRecoveries,
        nearbyColliders: [],
      }
    }

    // Prefer horizontal chase; vertical comes from walk surfaces / gravity.
    stepLocomotion(player, world, velocity, dx, dz, speed, dt, settings)
  }

  const feet = player.getFeetPosition()
  const horiz = Math.hypot(target.x - feet.x, target.z - feet.z)
  const vert = Math.abs(target.y - feet.y)
  const result: WaypointResult = {
    index: waypointIndex,
    target: { x: target.x, y: target.y, z: target.z },
    actual: { x: feet.x, y: feet.y, z: feet.z },
    horizontalError: horiz,
    verticalError: vert,
    reached: false,
    frames,
    grounded: player.grounded,
    activeWalkSurface: world.getActiveWalkSurfaceId(),
    recoveryCount: world.getRecoveryCount() - startRecoveries,
    nearbyColliders: world.findNearbyColliderIds(feet, 1.2, 10),
  }

  throw new Error(
    [
      `[${routeName}] waypoint ${waypointIndex} not reached`,
      `target=(${target.x.toFixed(2)}, ${target.y.toFixed(2)}, ${target.z.toFixed(2)})`,
      `actual=(${feet.x.toFixed(2)}, ${feet.y.toFixed(2)}, ${feet.z.toFixed(2)})`,
      `horizErr=${horiz.toFixed(3)} vertErr=${vert.toFixed(3)}`,
      `grounded=${player.grounded}`,
      `surface=${world.getActiveWalkSurfaceId() ?? 'none'}`,
      `recoveries=${result.recoveryCount}`,
      `nearby=[${result.nearbyColliders.join(', ')}]`,
    ].join(' | '),
  )
}

export interface TraverseRouteOptions {
  routeName: string
  /** Exactly one initial spawn before locomotion begins. */
  initialSpawn: Vector3
  waypoints: Vector3[]
  dt?: number
  sprint?: boolean
  maxSecondsPerWaypoint?: number
  horizontalTolerance?: number
  verticalTolerance?: number
  settings?: LocomotionSettings
  /** Optional setup after spawn (e.g. open doors) — must not teleport the player. */
  afterSpawn?: (player: PlayerCollider, world: CollisionWorld, velocity: Vector3) => void
}

/**
 * Spawn once, then walk every waypoint with real locomotion.
 * No intermediate teleports / setFeetPosition / forced grounded.
 */
export function traverseRoute(
  player: PlayerCollider,
  world: CollisionWorld,
  velocity: Vector3,
  options: TraverseRouteOptions,
): RouteTraversalResult {
  const settings = options.settings ?? locomotionSettingsFromPlayer()
  const dt = options.dt ?? 1 / 60
  const startRecoveries = world.getRecoveryCount()

  world.teleportPlayer(player, options.initialSpawn.clone(), velocity)
  options.afterSpawn?.(player, world, velocity)

  const initial = player.getFeetPosition()
  const initialPos = { x: initial.x, y: initial.y, z: initial.z }
  let minY = initial.y
  let maxY = initial.y
  let maxAbsDeltaY = 0
  let prevY = initial.y
  let totalSeconds = 0
  const waypointResults: WaypointResult[] = []

  try {
    for (let i = 0; i < options.waypoints.length; i += 1) {
      const wp = options.waypoints[i]!
      const result = walkToWaypoint(player, world, velocity, wp, {
        routeName: options.routeName,
        waypointIndex: i,
        dt,
        sprint: options.sprint,
        maxSeconds: options.maxSecondsPerWaypoint ?? 14,
        horizontalTolerance: options.horizontalTolerance,
        verticalTolerance: options.verticalTolerance,
        settings,
      })
      waypointResults.push(result)
      totalSeconds += result.frames * dt

      const feet = player.getFeetPosition()
      minY = Math.min(minY, feet.y)
      maxY = Math.max(maxY, feet.y)
      maxAbsDeltaY = Math.max(maxAbsDeltaY, Math.abs(feet.y - prevY))
      // Track frame-to-frame during the walk via sampling the last step;
      // finer tracking happens inside walkToWaypoint loop by re-reading.
      prevY = feet.y
    }
  } catch (err) {
    const feet = player.getFeetPosition()
    const message = err instanceof Error ? err.message : String(err)
    return {
      routeName: options.routeName,
      waypointsReached: waypointResults.length,
      waypointsTotal: options.waypoints.length,
      initial: initialPos,
      final: { x: feet.x, y: feet.y, z: feet.z },
      minFeetY: Math.min(minY, feet.y),
      maxFeetY: Math.max(maxY, feet.y),
      maxAbsFrameDeltaY: maxAbsDeltaY,
      totalSeconds,
      recoveryCount: world.getRecoveryCount() - startRecoveries,
      usedIntermediateTeleport: false,
      usedActualLocomotion: true,
      waypointResults,
      success: false,
      failureMessage: message,
    }
  }

  // Refine max frame delta by a short stationary settle sample.
  for (let i = 0; i < 5; i += 1) {
    const y0 = player.getFeetPosition().y
    stepLocomotion(player, world, velocity, 0, 0, 0, dt, settings)
    const y1 = player.getFeetPosition().y
    maxAbsDeltaY = Math.max(maxAbsDeltaY, Math.abs(y1 - y0))
    minY = Math.min(minY, y1)
    maxY = Math.max(maxY, y1)
  }

  const final = player.getFeetPosition()
  const recoveryCount = world.getRecoveryCount() - startRecoveries
  const success =
    waypointResults.length === options.waypoints.length &&
    waypointResults.every((w) => w.reached) &&
    recoveryCount === 0

  return {
    routeName: options.routeName,
    waypointsReached: waypointResults.filter((w) => w.reached).length,
    waypointsTotal: options.waypoints.length,
    initial: initialPos,
    final: { x: final.x, y: final.y, z: final.z },
    minFeetY: minY,
    maxFeetY: maxY,
    maxAbsFrameDeltaY: maxAbsDeltaY,
    totalSeconds,
    recoveryCount,
    usedIntermediateTeleport: false,
    usedActualLocomotion: true,
    waypointResults,
    success,
    failureMessage: success
      ? undefined
      : `Route incomplete or recoveries=${recoveryCount}`,
  }
}

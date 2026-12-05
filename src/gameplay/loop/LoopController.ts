/**
 * Owns intentional spatial-loop detection, validation, and execution.
 * Separate from emergency CollisionWorld recovery.
 */
import { Vector3 } from 'three'
import type { CollisionWorld } from '../../physics/CollisionWorld'
import type { PlayerCollider } from '../../physics/PlayerCollider'
import type { DoorController } from '../../world/interaction/DoorController'
import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import {
  buildLoopRouteFrames,
  FORWARD_TRANSITION_ID,
  type LoopRouteFrames,
} from './LoopConfig'
import {
  createInitialLoopState,
  type LoopDirection,
  type LoopStateSnapshot,
  type LoopTransitionEvent,
} from './LoopState'
import {
  detectForwardCrossing,
  mapPoseAcrossFrames,
  type CrossingSample,
  type TransitionFrame,
  type Vec3,
} from './LoopTransition'

/** Minimal player surface for loop execution (real controller or test harness). */
export interface LoopPlayerHandle {
  getCollider(): PlayerCollider
  getVelocity(): Vector3
  getLookYaw(): number
  getLookPitch(): number
  relocateForLoop(
    feetPosition: Vector3,
    options: {
      yawRadians: number
      pitchRadians: number
      velocity: Vector3
    },
  ): void
}

export type LoopEventListener = (event: LoopTransitionEvent) => void

export interface LoopControllerOptions {
  floor: UniversityFloorBuild
  world: CollisionWorld
  player: LoopPlayerHandle
  getArrivalFireDoor: () => DoorController | undefined
  onTransition?: LoopEventListener
  /** Secondary debounce (seconds); primary safety is arming + directional cross. */
  cooldownSeconds?: number
}

export class LoopController {
  private readonly floor: UniversityFloorBuild
  private readonly world: CollisionWorld
  private readonly player: LoopPlayerHandle
  private readonly getArrivalFireDoor: () => DoorController | undefined
  private readonly cooldownSeconds: number
  private readonly listeners: LoopEventListener[] = []

  private state: LoopStateSnapshot = createInitialLoopState()
  private frames: LoopRouteFrames
  private previousFeet: Vector3 | null = null
  private cooldownRemaining = 0
  private insideSourceRegion = false

  private readonly scratchFeet = new Vector3()

  constructor(options: LoopControllerOptions) {
    this.floor = options.floor
    this.world = options.world
    this.player = options.player
    this.getArrivalFireDoor = options.getArrivalFireDoor
    this.cooldownSeconds = options.cooldownSeconds ?? 0.35
    if (options.onTransition) {
      this.listeners.push(options.onTransition)
    }
    this.frames = buildLoopRouteFrames(options.floor)
  }

  getState(): LoopStateSnapshot {
    return { ...this.state }
  }

  getFrames(): LoopRouteFrames {
    return this.frames
  }

  onTransition(listener: LoopEventListener): void {
    this.listeners.push(listener)
  }

  /**
   * Full gameplay restart: PROLOGUE, counters, arming, classroom spawn semantics.
   * Pause/resume must NOT call this.
   */
  resetToPrologue(): void {
    this.state = createInitialLoopState()
    this.frames = buildLoopRouteFrames(this.floor)
    this.previousFeet = null
    this.cooldownRemaining = 0
    this.insideSourceRegion = false
    this.floor.applyStairAccessMode('prologue')
    this.world.setRecoveryPosition(this.floor.recoveryFeet)
    this.world.resetRecoveryCount()
  }

  /** Call after DEV teleports so the displacement is not treated as a crossing. */
  notifyExternalReposition(): void {
    const feet = this.player.getCollider().getFeetPosition(this.scratchFeet)
    this.previousFeet = feet.clone()
    this.insideSourceRegion = this.isNearSource(feet)
    const along =
      (feet.x - this.frames.forwardSource.origin.x) *
        this.frames.forwardSource.forward.x +
      (feet.z - this.frames.forwardSource.origin.z) *
        this.frames.forwardSource.forward.z -
      this.frames.forwardSource.planeOffset
    // Disarm only when already past the plane (would instantly re-fire).
    // Approach-side DEV/test spawns must remain armed with no cooldown delay.
    const pastPlane = this.insideSourceRegion && along >= 0
    this.state.forwardTriggerArmed = !pastPlane
    this.cooldownRemaining = pastPlane ? this.cooldownSeconds : 0
  }

  /**
   * Per-frame update after player locomotion.
   * Returns the transition event when one succeeds this frame.
   */
  update(deltaSeconds: number): LoopTransitionEvent | null {
    const dt = Math.max(0, deltaSeconds)
    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining = Math.max(0, this.cooldownRemaining - dt)
    }

    const feet = this.player.getCollider().getFeetPosition(this.scratchFeet)
    const nearSource = this.isNearSource(feet)

    // Rearm only after leaving the source region following a transition.
    if (!this.state.forwardTriggerArmed && !nearSource && !this.insideSourceRegion) {
      this.state.forwardTriggerArmed = true
    }
    this.insideSourceRegion = nearSource

    let event: LoopTransitionEvent | null = null

    if (
      this.state.forwardTriggerArmed &&
      this.cooldownRemaining <= 0 &&
      this.previousFeet
    ) {
      const sample: CrossingSample = {
        previous: {
          x: this.previousFeet.x,
          y: this.previousFeet.y,
          z: this.previousFeet.z,
        },
        current: { x: feet.x, y: feet.y, z: feet.z },
      }

      if (detectForwardCrossing(this.frames.forwardSource, sample)) {
        event = this.tryForwardTransition()
      }
    }

    this.previousFeet = feet.clone()
    return event
  }

  /** Test / DEV: attempt transition if current pose is a valid crossing. */
  tryForwardTransition(): LoopTransitionEvent | null {
    const body = this.player.getCollider()
    const feet = body.getFeetPosition(this.scratchFeet)
    const velocity = this.player.getVelocity()
    const yaw = this.player.getLookYaw()
    const pitch = this.player.getLookPitch()

    // Prepare arrival route BEFORE destination validation.
    this.prepareArrivalRoute()

    const mapped = mapPoseAcrossFrames(
      this.frames.forwardSource,
      this.frames.forwardDestination,
      { x: feet.x, y: feet.y, z: feet.z },
      yaw,
      pitch,
      { x: velocity.x, y: velocity.y, z: velocity.z },
    )

    const destFeet = new Vector3(mapped.feet.x, mapped.feet.y, mapped.feet.z)
    if (!this.world.isPositionSafe(body, destFeet)) {
      this.state.lastRejectedReason = 'destination-unsafe'
      // eslint-disable-next-line no-console
      console.warn(
        `[LOOP] Rejected forward transition: destination unsafe ` +
          `(${destFeet.x.toFixed(2)}, ${destFeet.y.toFixed(2)}, ${destFeet.z.toFixed(2)})`,
      )
      return null
    }

    // Sample walk support at destination.
    const supportY = this.world.sampleWalkHeight(
      destFeet.x,
      destFeet.z,
      destFeet.y,
    )
    if (supportY === null || Math.abs(supportY - destFeet.y) > 0.45) {
      this.state.lastRejectedReason = 'destination-no-support'
      // eslint-disable-next-line no-console
      console.warn('[LOOP] Rejected forward transition: no walk support')
      return null
    }
    destFeet.y = supportY

    const previousState = { ...this.state }
    const previousStage = this.state.stage

    // Execute intentional relocation (preserve mapped velocity).
    this.player.relocateForLoop(destFeet, {
      yawRadians: mapped.yawRadians,
      pitchRadians: mapped.pitchRadians,
      velocity: new Vector3(
        mapped.velocity.x,
        mapped.velocity.y,
        mapped.velocity.z,
      ),
    })

    this.state.stage = 'LOOP_ACTIVE'
    this.state.prologueComplete = true
    this.state.forwardTransitionCount += 1
    this.state.intentionalTransitionCount += 1
    this.state.lastTransitionId = FORWARD_TRANSITION_ID
    this.state.lastDirection = 'forward'
    this.state.lastSourceId = this.frames.forwardSource.id
    this.state.lastDestinationId = this.frames.forwardDestination.id
    this.state.lastRejectedReason = null
    this.state.forwardTriggerArmed = false
    this.cooldownRemaining = this.cooldownSeconds
    this.insideSourceRegion = false

    // Prefer arrival checkpoint for emergency recovery once looping.
    this.world.setRecoveryPosition(this.floor.staircases.arrival.corridorSafe)

    const after = this.player.getCollider().getFeetPosition(this.scratchFeet)
    this.previousFeet = after.clone()

    const event: LoopTransitionEvent = {
      transitionId: FORWARD_TRANSITION_ID,
      direction: 'forward',
      iteration: this.state.forwardTransitionCount,
      previousState,
      currentState: { ...this.state },
      sourceId: this.frames.forwardSource.id,
      destinationId: this.frames.forwardDestination.id,
    }

    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.info(
        `[LOOP] Forward transition #${event.iteration}\n` +
          `State: ${previousStage} -> ${this.state.stage}\n` +
          `Source: ${event.sourceId}\n` +
          `Destination: ${event.destinationId}\n` +
          `Emergency recoveries: ${this.world.getRecoveryCount()}`,
      )
    }

    for (const listener of this.listeners) {
      listener(event)
    }
    return event
  }

  getDebugSnapshot(): Record<string, unknown> {
    const feet = this.player.getCollider().getFeetPosition()
    const vel = this.player.getVelocity()
    return {
      ...this.state,
      feet: { x: feet.x, y: feet.y, z: feet.z },
      yaw: this.player.getLookYaw(),
      pitch: this.player.getLookPitch(),
      velocity: { x: vel.x, y: vel.y, z: vel.z },
      activeWalkSurface: this.world.getActiveWalkSurfaceId(),
      recoveryCount: this.world.getRecoveryCount(),
      cooldownRemaining: this.cooldownRemaining,
      source: frameToPlain(this.frames.forwardSource),
      destination: frameToPlain(this.frames.forwardDestination),
      returnRoute: 'deferred-phase-1.8',
    }
  }

  private prepareArrivalRoute(): void {
    this.floor.applyStairAccessMode('loop')
    const door = this.getArrivalFireDoor()
    if (!door) {
      return
    }
    door.setAccessMode('interactive')
    door.unlock()
    if (door.isClosed()) {
      door.open(true)
    }
  }

  private isNearSource(feet: Vector3): boolean {
    const frame = this.frames.forwardSource
    const dx = feet.x - frame.origin.x
    const dz = feet.z - frame.origin.z
    const along = dx * frame.forward.x + dz * frame.forward.z
    const across = dx * frame.right.x + dz * frame.right.z
    return (
      Math.abs(across) <= frame.halfWidth + 0.35 &&
      along > -1.2 &&
      along < 1.6 &&
      Math.abs(feet.y - frame.groundY) <= frame.verticalTolerance + 0.2
    )
  }
}

function frameToPlain(frame: TransitionFrame): Record<string, unknown> {
  return {
    id: frame.id,
    origin: frame.origin,
    forward: frame.forward,
    right: frame.right,
    groundY: frame.groundY,
    halfWidth: frame.halfWidth,
    planeOffset: frame.planeOffset,
  }
}

/** Exposed for invalid-destination tests. */
export function toVec3(v: Vector3): Vec3 {
  return { x: v.x, y: v.y, z: v.z }
}

export type { LoopDirection }

/**
 * Bidirectional intentional spatial-loop detection and execution.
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
  RETURN_TRANSITION_ID,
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

/** Optional gate: return false to abort before relocation (session transaction). */
export type LoopTransitionGate = (
  direction: LoopDirection,
  frames: LoopRouteFrames,
) => boolean

export interface LoopControllerOptions {
  floor: UniversityFloorBuild
  world: CollisionWorld
  player: LoopPlayerHandle
  getArrivalFireDoor: () => DoorController | undefined
  onTransition?: LoopEventListener
  /** Called after a successful physical transition for scoring / attempt setup. */
  afterTransition?: LoopEventListener
  /** If provided, may veto a transition before relocate (no counter bump). */
  beforeTransition?: LoopTransitionGate
  cooldownSeconds?: number
  /** When false, return crossings are ignored (prologue). Default true after loop. */
  returnEnabled?: boolean
}

export class LoopController {
  private readonly floor: UniversityFloorBuild
  private readonly world: CollisionWorld
  private readonly player: LoopPlayerHandle
  private readonly getArrivalFireDoor: () => DoorController | undefined
  private readonly cooldownSeconds: number
  private readonly listeners: LoopEventListener[] = []
  private readonly afterListeners: LoopEventListener[] = []
  private beforeTransition: LoopTransitionGate | null = null

  private state: LoopStateSnapshot = createInitialLoopState()
  private frames: LoopRouteFrames
  private previousFeet: Vector3 | null = null
  private cooldownRemaining = 0
  private insideForwardSource = false
  private insideReturnSource = false
  private returnEnabled = false
  private forwardArmed = true
  private returnArmed = true

  private readonly scratchFeet = new Vector3()

  constructor(options: LoopControllerOptions) {
    this.floor = options.floor
    this.world = options.world
    this.player = options.player
    this.getArrivalFireDoor = options.getArrivalFireDoor
    this.cooldownSeconds = options.cooldownSeconds ?? 0.35
    this.returnEnabled = options.returnEnabled ?? false
    this.beforeTransition = options.beforeTransition ?? null
    if (options.onTransition) {
      this.listeners.push(options.onTransition)
    }
    if (options.afterTransition) {
      this.afterListeners.push(options.afterTransition)
    }
    this.frames = buildLoopRouteFrames(options.floor)
  }

  getState(): LoopStateSnapshot {
    return { ...this.state, forwardTriggerArmed: this.forwardArmed }
  }

  getFrames(): LoopRouteFrames {
    return this.frames
  }

  setReturnEnabled(enabled: boolean): void {
    this.returnEnabled = enabled
  }

  setBeforeTransition(gate: LoopTransitionGate | null): void {
    this.beforeTransition = gate
  }

  onTransition(listener: LoopEventListener): void {
    this.listeners.push(listener)
  }

  afterTransition(listener: LoopEventListener): void {
    this.afterListeners.push(listener)
  }

  resetToPrologue(): void {
    this.state = createInitialLoopState()
    this.frames = buildLoopRouteFrames(this.floor)
    this.previousFeet = null
    this.cooldownRemaining = 0
    this.insideForwardSource = false
    this.insideReturnSource = false
    this.forwardArmed = true
    this.returnArmed = true
    this.returnEnabled = false
    this.floor.applyStairAccessMode('prologue')
    this.world.setRecoveryPosition(this.floor.recoveryFeet)
    this.world.resetRecoveryCount()
  }

  notifyExternalReposition(): void {
    const feet = this.player.getCollider().getFeetPosition(this.scratchFeet)
    this.previousFeet = feet.clone()
    this.insideForwardSource = this.isNearFrame(this.frames.forwardSource, feet)
    this.insideReturnSource = this.isNearFrame(this.frames.returnSource, feet)
    const alongF = this.along(this.frames.forwardSource, feet)
    const alongR = this.along(this.frames.returnSource, feet)
    this.forwardArmed = !(this.insideForwardSource && alongF >= 0)
    this.returnArmed = !(this.insideReturnSource && alongR >= 0)
    this.cooldownRemaining =
      (!this.forwardArmed || !this.returnArmed) &&
      (this.insideForwardSource || this.insideReturnSource)
        ? this.cooldownSeconds
        : 0
  }

  update(deltaSeconds: number): LoopTransitionEvent | null {
    const dt = Math.max(0, deltaSeconds)
    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining = Math.max(0, this.cooldownRemaining - dt)
    }

    const feet = this.player.getCollider().getFeetPosition(this.scratchFeet)
    const nearF = this.isNearFrame(this.frames.forwardSource, feet)
    const nearR = this.isNearFrame(this.frames.returnSource, feet)

    if (!this.forwardArmed && !nearF && !this.insideForwardSource) {
      this.forwardArmed = true
    }
    if (!this.returnArmed && !nearR && !this.insideReturnSource) {
      this.returnArmed = true
    }
    this.insideForwardSource = nearF
    this.insideReturnSource = nearR

    let event: LoopTransitionEvent | null = null

    if (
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

      if (
        this.forwardArmed &&
        detectForwardCrossing(this.frames.forwardSource, sample)
      ) {
        event = this.executeTransition('forward')
      } else if (
        this.returnEnabled &&
        this.returnArmed &&
        detectForwardCrossing(this.frames.returnSource, sample)
      ) {
        event = this.executeTransition('return')
      }
    }

    this.previousFeet = feet.clone()
    this.state.forwardTriggerArmed = this.forwardArmed
    return event
  }

  tryForwardTransition(): LoopTransitionEvent | null {
    return this.executeTransition('forward')
  }

  tryReturnTransition(): LoopTransitionEvent | null {
    if (!this.returnEnabled) {
      this.state.lastRejectedReason = 'return-disabled'
      return null
    }
    return this.executeTransition('return')
  }

  getDebugSnapshot(): Record<string, unknown> {
    const feet = this.player.getCollider().getFeetPosition()
    const vel = this.player.getVelocity()
    return {
      ...this.state,
      forwardArmed: this.forwardArmed,
      returnArmed: this.returnArmed,
      returnEnabled: this.returnEnabled,
      feet: { x: feet.x, y: feet.y, z: feet.z },
      yaw: this.player.getLookYaw(),
      pitch: this.player.getLookPitch(),
      velocity: { x: vel.x, y: vel.y, z: vel.z },
      activeWalkSurface: this.world.getActiveWalkSurfaceId(),
      recoveryCount: this.world.getRecoveryCount(),
      cooldownRemaining: this.cooldownRemaining,
      forwardSource: frameToPlain(this.frames.forwardSource),
      forwardDestination: frameToPlain(this.frames.forwardDestination),
      returnSource: frameToPlain(this.frames.returnSource),
      returnDestination: frameToPlain(this.frames.returnDestination),
    }
  }

  private executeTransition(
    direction: LoopDirection,
  ): LoopTransitionEvent | null {
    if (this.beforeTransition && !this.beforeTransition(direction, this.frames)) {
      this.state.lastRejectedReason = 'session-gate-rejected'
      return null
    }

    const source =
      direction === 'forward'
        ? this.frames.forwardSource
        : this.frames.returnSource
    const destination =
      direction === 'forward'
        ? this.frames.forwardDestination
        : this.frames.returnDestination
    const transitionId =
      direction === 'forward' ? FORWARD_TRANSITION_ID : RETURN_TRANSITION_ID

    const body = this.player.getCollider()
    const feet = body.getFeetPosition(this.scratchFeet)
    const velocity = this.player.getVelocity()
    const yaw = this.player.getLookYaw()
    const pitch = this.player.getLookPitch()

    const mapped = mapPoseAcrossFrames(
      source,
      destination,
      { x: feet.x, y: feet.y, z: feet.z },
      yaw,
      pitch,
      { x: velocity.x, y: velocity.y, z: velocity.z },
    )

    const destFeet = new Vector3(mapped.feet.x, mapped.feet.y, mapped.feet.z)
    // Validate A against the actual open leaf, but publish access only on success.
    const fireDoor = this.getArrivalFireDoor()
    const safe = direction === 'forward' && fireDoor
      ? fireDoor.isSafeWithDoorOpen(body, destFeet)
      : this.world.isPositionSafe(body, destFeet)
    if (!safe) {
      this.state.lastRejectedReason = 'destination-unsafe'
      // eslint-disable-next-line no-console
      console.warn(`[LOOP] Rejected ${direction}: destination unsafe`)
      return null
    }

    const supportY = this.world.sampleWalkHeight(
      destFeet.x,
      destFeet.z,
      destFeet.y,
    )
    if (supportY === null || Math.abs(supportY - destFeet.y) > 0.45) {
      this.state.lastRejectedReason = 'destination-no-support'
      return null
    }
    destFeet.y = supportY

    const previousState = { ...this.state }
    const previousStage = this.state.stage

    // Settling at A needs the validated leaf pose. On the reverse crossing
    // release A only after the player has left its sweep.
    if (direction === 'forward') this.prepareArrivalRoute()
    this.player.relocateForLoop(destFeet, {
      yawRadians: mapped.yawRadians,
      pitchRadians: mapped.pitchRadians,
      velocity: new Vector3(
        mapped.velocity.x,
        mapped.velocity.y,
        mapped.velocity.z,
      ),
    })

    if (direction === 'return') this.prepareArrivalRoute()
    this.state.stage = 'LOOP_ACTIVE'
    this.state.prologueComplete = true
    if (direction === 'forward') {
      this.state.forwardTransitionCount += 1
    } else {
      this.state.returnTransitionCount += 1
    }
    this.state.intentionalTransitionCount += 1
    this.state.lastTransitionId = transitionId
    this.state.lastDirection = direction
    this.state.lastSourceId = source.id
    this.state.lastDestinationId = destination.id
    this.state.lastRejectedReason = null
    this.cooldownRemaining = this.cooldownSeconds

    if (direction === 'forward') {
      this.forwardArmed = false
      this.insideForwardSource = false
      this.world.setRecoveryPosition(this.floor.staircases.arrival.corridorSafe)
    } else {
      this.returnArmed = false
      this.insideReturnSource = false
      this.world.setRecoveryPosition(this.floor.staircases.descent.corridorSafe)
    }

    // Enable return after first successful intentional transfer.
    this.returnEnabled = true

    const after = this.player.getCollider().getFeetPosition(this.scratchFeet)
    this.previousFeet = after.clone()

    const event: LoopTransitionEvent = {
      transitionId,
      direction,
      iteration: this.state.intentionalTransitionCount,
      previousState,
      currentState: { ...this.state },
      sourceId: source.id,
      destinationId: destination.id,
    }

    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.info(
        `[LOOP] ${direction} transition #${event.iteration}\n` +
          `State: ${previousStage} -> ${this.state.stage}\n` +
          `Source: ${event.sourceId}\n` +
          `Destination: ${event.destinationId}\n` +
          `Emergency recoveries: ${this.world.getRecoveryCount()}`,
      )
    }

    for (const listener of this.listeners) {
      listener(event)
    }
    for (const listener of this.afterListeners) {
      listener(event)
    }
    return event
  }

  private prepareArrivalRoute(): void {
    this.floor.applyStairAccessMode('loop')
    const door = this.getArrivalFireDoor()
    if (!door) {
      return
    }
    door.setAccessMode('interactive')
    door.unlock()
    door.open(true)
  }

  private along(frame: TransitionFrame, feet: Vector3): number {
    return (
      (feet.x - frame.origin.x) * frame.forward.x +
      (feet.z - frame.origin.z) * frame.forward.z -
      frame.planeOffset
    )
  }

  private isNearFrame(frame: TransitionFrame, feet: Vector3): boolean {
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

export function toVec3(v: Vector3): Vec3 {
  return { x: v.x, y: v.y, z: v.z }
}

export type { LoopDirection }

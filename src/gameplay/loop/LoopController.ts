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
  type LoopStateSnapshot,
  type LoopTransitionEvent,
} from './LoopState'
import {
  detectForwardCrossing,
  mapPoseAcrossFrames,
  signedPlaneDistance,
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

export interface LoopControllerOptions {
  floor: UniversityFloorBuild
  world: CollisionWorld
  player: LoopPlayerHandle
  getArrivalFireDoor: () => DoorController | undefined
  beforeTransition?: () => boolean
  afterTransition?: (event: LoopTransitionEvent) => void
  onArrivalLocked?: () => void
  cooldownSeconds?: number
}

/** One concealed crossing at the bottom of B. A is only a destination. */
export class LoopController {
  private state = createInitialLoopState()
  private readonly frames: LoopRouteFrames
  private readonly sample = { previous: new Vector3(), current: new Vector3() }
  private sampled = false
  private cooldownRemaining = 0
  private readonly door: DoorController | undefined
  private readonly exitPlane = new Vector3()
  private readonly corridorRecovery = new Vector3()
  private readonly options: LoopControllerOptions

  constructor(options: LoopControllerOptions) {
    this.options = options
    const { floor, player } = options
    this.frames = buildLoopRouteFrames(floor)
    this.door = options.getArrivalFireDoor()
    // The fire door is centred halfway through the entrance wall. Measure
    // clearance from its corridor face, along the actual exit normal.
    const arrival = floor.staircases.arrival.build
    const normal = this.frames.forwardDestination.forward
    const outward = new Vector3(normal.x, 0, normal.z)
    if (this.door) {
      this.door.build.group.getWorldPosition(this.exitPlane)
      this.exitPlane.addScaledVector(outward, arrival.config.wallThickness / 2)
    } else {
      arrival.group.getWorldPosition(this.exitPlane)
    }
    const reach = this.door?.build.width ?? arrival.config.fireDoorWidth
    this.corridorRecovery.copy(this.exitPlane).addScaledVector(outward, reach + player.getCollider().radius + 0.1)
  }

  getState(): LoopStateSnapshot {
    return { ...this.state }
  }

  getFrames(): LoopRouteFrames {
    return this.frames
  }

  resetToPrologue(): void {
    this.state = createInitialLoopState()
    this.sampled = false
    this.cooldownRemaining = 0
    this.options.floor.applyStairAccessMode('prologue')
    this.options.world.setRecoveryPosition(this.options.floor.recoveryFeet)
    this.options.world.resetRecoveryCount()
  }

  notifyExternalReposition(): void {
    const feet = this.options.player.getCollider().getFeetPosition(this.sample.previous)
    this.sampled = true
    this.state.forwardTriggerArmed = signedPlaneDistance(this.frames.forwardSource, feet) < 0
    this.cooldownRemaining = 0
  }

  update(deltaSeconds: number): LoopTransitionEvent | null {
    const dt = Math.max(0, deltaSeconds)
    const body = this.options.player.getCollider()
    const { previous, current } = this.sample
    body.getFeetPosition(current)
    const source = this.frames.forwardSource
    this.cooldownRemaining = Math.max(0, this.cooldownRemaining - dt)
    if (!this.state.forwardTriggerArmed && signedPlaneDistance(source, current) < -0.2) {
      this.state.forwardTriggerArmed = true
    }

    let event: LoopTransitionEvent | null = null
    if (
      this.sampled &&
      this.cooldownRemaining === 0 &&
      this.state.forwardTriggerArmed &&
      detectForwardCrossing(source, this.sample)
    ) {
      // A refused crossing also requires a deliberate step back before retry.
      event = this.executeTransition(current)
      if (!event) this.state.forwardTriggerArmed = false
    }
    if (!event) this.updateArrival(dt, body, current)
    body.getFeetPosition(previous)
    this.sampled = true
    return event
  }

  /** F5 can expose the physical flight, never a reverse transfer. */
  setDevAccess(enabled: boolean): void {
    const door = this.door
    if (!door) return
    if (enabled) {
      this.options.floor.applyStairAccessMode('dev')
      door.setAccessMode('interactive')
      door.unlock()
      return
    }
    // Returning control inside A must leave a way out.
    this.options.floor.applyStairAccessMode('loop')
    door.setAccessMode('scripted')
    if (!this.hasExited(this.options.player.getCollider().getFeetPosition())) door.open()
  }

  private hasExited(feet: Vector3): boolean {
    const normal = this.frames.forwardDestination.forward
    const distance = (feet.x - this.exitPlane.x) * normal.x + (feet.z - this.exitPlane.z) * normal.z
    return distance >= this.options.player.getCollider().radius + 0.08
  }

  private updateArrival(dt: number, body: PlayerCollider, feet: Vector3): void {
    const door = this.door
    if (!door || door.isLocked()) return
    const scripted = door.getAccessMode() === 'scripted'
    if (scripted) {
      if (!this.hasExited(feet)) {
        if (door.getState() === 'closing' || door.isClosed()) door.open()
      } else if (door.isOpen()) {
        // close checks the whole arc. DoorController checks each moving segment too.
        door.close(body)
      }
    }
    door.update(dt, body)
    if (scripted && door.isClosed()) {
      this.options.floor.applyStairAccessMode('sealed')
      door.setAccessMode('locked')
      door.lock()
      this.options.onArrivalLocked?.()
    }
  }

  getDebugSnapshot(): Record<string, unknown> {
    const { player, world } = this.options
    const feet = player.getCollider().getFeetPosition()
    const vel = player.getVelocity()
    return {
      ...this.state,
      feet: { x: feet.x, y: feet.y, z: feet.z },
      yaw: player.getLookYaw(),
      pitch: player.getLookPitch(),
      velocity: { x: vel.x, y: vel.y, z: vel.z },
      activeWalkSurface: world.getActiveWalkSurfaceId(),
      recoveryCount: world.getRecoveryCount(),
      cooldownRemaining: this.cooldownRemaining,
      forwardSource: this.frames.forwardSource,
      forwardDestination: this.frames.forwardDestination,
    }
  }

  private executeTransition(feet: Vector3): LoopTransitionEvent | null {
    const { world, player, floor, beforeTransition, afterTransition } = this.options
    if (beforeTransition && !beforeTransition()) {
      this.state.lastRejectedReason = 'session-gate-rejected'
      return null
    }
    const { forwardSource: source, forwardDestination: destination } = this.frames
    const body = player.getCollider()
    const mapped = mapPoseAcrossFrames(
      source, destination, feet, player.getLookYaw(), player.getLookPitch(), player.getVelocity(),
    )
    const destFeet = new Vector3(mapped.feet.x, mapped.feet.y, mapped.feet.z)
    const supportY = world.sampleWalkHeight(destFeet.x, destFeet.z, destFeet.y)
    if (supportY === null || Math.abs(supportY - destFeet.y) > 0.45) {
      this.state.lastRejectedReason = 'destination-no-support'
      return null
    }
    destFeet.y = supportY
    const safe = this.door
      ? this.door.isSafeWithDoorOpen(body, destFeet)
      : world.isPositionSafe(body, destFeet)
    if (!safe) {
      this.state.lastRejectedReason = 'destination-unsafe'
      return null
    }

    const previousState = this.getState()
    floor.applyStairAccessMode('loop')
    this.door?.setAccessMode('scripted')
    this.door?.unlock()
    this.door?.open(true)
    player.relocateForLoop(destFeet, {
      yawRadians: mapped.yawRadians,
      pitchRadians: mapped.pitchRadians,
      velocity: new Vector3(mapped.velocity.x, mapped.velocity.y, mapped.velocity.z),
    })
    world.setRecoveryPosition(this.corridorRecovery)
    this.cooldownRemaining = this.options.cooldownSeconds ?? 0.35
    this.state.forwardTriggerArmed = false
    this.state.intentionalTransitionCount++
    this.state.lastTransitionId = FORWARD_TRANSITION_ID
    this.state.lastSourceId = source.id
    this.state.lastDestinationId = destination.id
    this.state.lastRejectedReason = null
    const event = {
      transitionId: FORWARD_TRANSITION_ID,
      iteration: this.state.intentionalTransitionCount,
      previousState,
      currentState: this.getState(),
      sourceId: source.id,
      destinationId: destination.id,
    }
    afterTransition?.(event)
    return event
  }
}

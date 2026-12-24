import { Vector3 } from 'three'
import type { CollisionWorld } from '../../physics/CollisionWorld'
import type { PlayerCollider } from '../../physics/PlayerCollider'
import type { Aabb } from '../../physics/collisionMath'
import type { DoorBuild, DoorHingeSide } from '../architecture/DoorFactory'

export type DoorMotionState = 'closed' | 'open' | 'opening' | 'closing'

/** Player/script access category for future encounter scripting. */
export type DoorAccessMode = 'interactive' | 'locked' | 'scripted'

export interface DoorControllerOptions {
  /** Radians. Negative opens a left-hinged south door into +Z. */
  openAngle?: number
  openSpeed?: number
  colliderId?: string
  access?: DoorAccessMode
  /** Initial locked state (usually true for access='locked'). */
  locked?: boolean
}

export interface DoorDefaultState {
  angle: number
  locked: boolean
  access: DoorAccessMode
}

export interface DoorSnapshot extends DoorDefaultState {
  doorId: string
  target: number
  state: DoorMotionState
  registered: boolean
}

/**
 * Reusable hinged-door controller for gameplay and future scripted events.
 *
 * The registered leaf follows the actual hinge, including diagonal poses.
 * Only manual motion can produce generic opening or closing events.
 */
export class DoorController {
  readonly build: DoorBuild
  readonly colliderId: string

  private readonly world: CollisionWorld
  private readonly openAngle: number
  private readonly openSpeed: number
  private readonly defaults: DoorSnapshot

  private access: DoorAccessMode
  private locked: boolean
  private targetAngle = 0
  private currentAngle = 0
  private state: DoorMotionState = 'closed'
  private manualMotion = false
  private motionEvent: 'opened' | 'closed' | null = null
  private readonly leafBox: Aabb
  private directed = false
  private deferredRestore: DoorSnapshot | null = null

  private readonly scratchVec = new Vector3()

  constructor(
    build: DoorBuild,
    world: CollisionWorld,
    options: DoorControllerOptions = {},
  ) {
    this.build = build
    const geometry = build.doorCollider.geometry
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox!
    this.leafBox = {
      minX: min.x, minY: min.y, minZ: min.z,
      maxX: max.x, maxY: max.y, maxZ: max.z,
    }
    this.world = world
    this.openAngle = options.openAngle ?? defaultOpenAngle(build.hingeSide)
    this.openSpeed = options.openSpeed ?? 2.6
    this.colliderId = options.colliderId ?? `collision:${build.entityId}`
    this.access = options.access ?? 'interactive'
    this.locked =
      options.locked ?? (this.access === 'locked' || this.access === 'scripted')

    this.defaults = {
      doorId: build.entityId, angle: 0, target: 0, state: 'closed', registered: true,
      locked: this.locked,
      access: this.access,
    }

    this.build.hinge.rotation.y = 0
    this.world.registerCollider(this.build.doorCollider, this.colliderId)
    if (build.normallyOpen) this.open(true)
  }

  getState(): DoorMotionState {
    return this.state
  }

  getAngle(): number {
    return this.currentAngle
  }

  getOpenAngle(): number {
    return this.openAngle
  }

  isDirected(): boolean {
    return this.directed
  }

  hasPendingRestore(): boolean {
    return this.deferredRestore !== null
  }

  snapshot(): DoorSnapshot {
    return {
      doorId: this.build.entityId, angle: this.currentAngle, target: this.targetAngle, state: this.state,
      locked: this.locked, access: this.access, registered: true,
    }
  }

  takeMotionEvent(): 'opened' | 'closed' | null {
    const event = this.motionEvent
    this.motionEvent = null
    return event
  }

  /** Check a proposed arrival without transferring control or changing motion history. */
  isSafeWithDoorOpen(player: PlayerCollider, feet: Vector3): boolean {
    const hinge = this.build.hinge
    try {
      hinge.rotation.y = this.openAngle
      this.world.setOrientedBox(this.colliderId)
      return this.world.isPositionSafe(player, feet)
    } finally {
      this.syncPrecisePose()
    }
  }

  /** A DEV preview can start with the player in the swing. Keep the leaf
   * solid at its current angle until it is safe to show the open pose. */
  stageOpen(player: PlayerCollider): void {
    this.restoreSnapshot({
      ...this.snapshot(), angle: this.openAngle, target: this.openAngle, state: 'open',
    }, player)
  }

  canStageOpen(player: PlayerCollider): boolean {
    return !this.directed && !this.deferredRestore && this.sweepClear(player, this.openAngle)
  }

  /** Sweep the actual hinged rectangle, including intermediate poses on long
   * frames. Inflate by the maximum travel to the nearest angular sample. */
  sweepClear(player: PlayerCollider, to: number): boolean {
    const { group, hinge, doorCollider } = this.build
    const p = group.worldToLocal(player.getFeetPosition(this.scratchVec)).sub(hinge.position)
    const b = this.leafBox
    const center = doorCollider.position
    if (p.y >= center.y + b.maxY || p.y + player.height <= center.y + b.minY) return true
    // The records cupboards are recesses behind the local +Z face.
    // Keep an exit even for a capsule positioned past the closed leaf.
    if (to === 0 && this.build.entityId.startsWith('room.locked.') &&
        p.z > 0 && p.z <= 0.88 + player.radius &&
        Math.abs(p.x + hinge.position.x) <= this.build.width / 2 + player.radius) return false
    const arc = to - this.currentAngle
    const reach = Math.hypot(Math.abs(center.x) + b.maxX, b.maxZ)
    if (Math.hypot(p.x, p.z) > reach + player.radius + 0.02) return true
    const samples = Math.max(1, Math.ceil(Math.abs(arc) * reach / 0.018))
    const padding = player.radius + Math.abs(arc) * reach / (2 * samples)
    for (let i = 0; i <= samples; i++) {
      const a = this.currentAngle + arc * i / samples
      const c = Math.cos(a), s = Math.sin(a)
      const x = c * p.x - s * p.z - center.x
      const z = s * p.x + c * p.z - center.z
      const dx = Math.max(b.minX - x, 0, x - b.maxX)
      const dz = Math.max(b.minZ - z, 0, z - b.maxZ)
      if (dx * dx + dz * dz < padding * padding) return false
    }
    return true
  }

  /** Encounter owns the clock. E on a classroom immediately returns control to the player. */
  directPose(angle: number, moving = false): void {
    this.cancelMotion()
    this.directed = true
    this.currentAngle = angle
    this.targetAngle = moving ? 0 : angle
    this.state = moving ? 'closing' : angle === 0 ? 'closed' : 'open'
    this.syncPrecisePose()
  }

  private cancelMotion(): void {
    this.deferredRestore = null
    this.directed = false
    this.manualMotion = false
    this.motionEvent = null
  }

  private syncPrecisePose(): void {
    this.build.hinge.rotation.y = this.currentAngle
    this.build.group.updateMatrixWorld(true)
    const diagonal = this.currentAngle !== 0 && Math.abs(this.currentAngle) !== Math.PI / 2
    this.world.setOrientedBox(this.colliderId, diagonal ? this.leafBox : undefined)
  }

  restoreSnapshot(saved: DoorSnapshot, player?: PlayerCollider): void {
    this.cancelMotion()
    this.access = saved.access
    this.locked = saved.locked
    if (player && saved.angle !== this.currentAngle && !this.sweepClear(player, saved.angle)) {
      // Retain the current solid pose until the entire arc is clear.
      this.deferredRestore = saved
      this.targetAngle = this.currentAngle
      this.state = this.currentAngle === 0 ? 'closed' : 'open'
      return
    }
    this.currentAngle = saved.angle
    this.targetAngle = saved.target
    this.state = saved.state
    this.syncPrecisePose()
  }

  getAccessMode(): DoorAccessMode {
    return this.access
  }

  setAccessMode(mode: DoorAccessMode): void {
    if (mode !== this.access) this.deferredRestore = null
    this.access = mode
  }

  isLocked(): boolean {
    return this.locked
  }

  isOpen(): boolean {
    return this.state === 'open'
  }

  isClosed(): boolean {
    return this.state === 'closed'
  }

  isAnimating(): boolean {
    return this.state === 'opening' || this.state === 'closing'
  }

  /** Prompt text while focused, or null if this door should not prompt. */
  getInteractionPrompt(): string | null {
    if (this.state === 'open' && this.canPlayerOperate() && Math.abs(this.currentAngle) < 1.15) {
      return 'Press E to open'
    }
    if (this.access === 'scripted') {
      return this.locked ? 'It will not budge' : null
    }
    if (this.locked || this.access === 'locked') {
      return 'Locked'
    }
    if (this.state === 'open' || this.state === 'opening') {
      return 'Press E to close'
    }
    return 'Press E to open'
  }

  canPlayerOperate(): boolean {
    return this.access === 'interactive' && !this.locked
  }

  lock(): void {
    if (!this.locked) this.deferredRestore = null
    this.locked = true
  }

  unlock(): void {
    if (this.locked) this.deferredRestore = null
    this.locked = false
  }

  /** Immediate poses are silent. Scripted callers check canStageOpen first. */
  open(immediate = false): void {
    this.cancelMotion()
    this.targetAngle = this.openAngle
    if (immediate) {
      this.currentAngle = this.openAngle
      this.state = 'open'
      this.syncPrecisePose()
      return
    }
    this.manualMotion = this.access === 'interactive' && this.currentAngle === 0
    this.state = 'opening'
  }

  close(player: PlayerCollider, immediate = false): boolean {
    if (!this.sweepClear(player, 0)) return false
    this.cancelMotion()
    this.targetAngle = 0
    if (immediate || this.currentAngle === 0) {
      this.currentAngle = 0
      this.state = 'closed'
      this.syncPrecisePose()
    } else {
      this.manualMotion = this.access === 'interactive'
      this.state = 'closing'
    }
    return true
  }

  toggle(player: PlayerCollider): boolean {
    if (!this.canPlayerOperate()) return false
    if (this.state === 'opening' ||
        (this.state === 'open' && Math.abs(this.currentAngle) >= 1.15)) {
      return this.close(player)
    }
    this.open()
    return true
  }

  slamClosed(player: PlayerCollider): boolean {
    // A one-shot scripted close owns its request until the arc clears or
    // another owner (including attempt cleanup) explicitly replaces it.
    this.restoreSnapshot({ ...this.defaults, access: this.access, locked: this.locked }, player)
    if (!this.deferredRestore) return true
    this.targetAngle = 0
    this.state = 'closing'
    return false
  }

  /** Unoccupied setup only. Runtime cleanup must supply the player. */
  forceClosed(): void {
    this.restoreSnapshot({ ...this.defaults, access: this.access, locked: this.locked })
  }

  restoreDefaultState(player: PlayerCollider): void {
    this.restoreSnapshot(this.build.normallyOpen ? { ...this.defaults, state: 'open',
      angle: this.openAngle, target: this.openAngle } : this.defaults, player)
  }

  update(deltaSeconds: number, player: PlayerCollider): void {
    if (this.directed) return
    if (this.deferredRestore) {
      const saved = this.deferredRestore
      if (this.sweepClear(player, saved.angle)) this.restoreSnapshot(saved)
      return
    }
    if (!this.isAnimating() || deltaSeconds <= 0) return

    const delta = this.targetAngle - this.currentAngle
    const step = Math.min(Math.abs(delta), this.openSpeed * deltaSeconds)
    const done = step === Math.abs(delta)
    const next = done ? this.targetAngle : this.currentAngle + Math.sign(delta) * step
    if (!this.sweepClear(player, next)) {
      // Abort a blocked close. An opening leaf waits for space to swing.
      if (this.state === 'closing') this.open()
      return
    }
    if (this.manualMotion && this.state === 'opening' && this.currentAngle === 0 && step > 0) {
      this.motionEvent = 'opened'
    }
    this.currentAngle = next
    if (done) {
      this.state = next === 0 ? 'closed' : 'open'
      if (this.manualMotion && this.state === 'closed') this.motionEvent = 'closed'
      this.manualMotion = false
    }
    this.syncPrecisePose()
  }
}

function defaultOpenAngle(side: DoorHingeSide): number {
  return side === 'left' ? -Math.PI / 2 : Math.PI / 2
}

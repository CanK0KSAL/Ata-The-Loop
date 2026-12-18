import { Box3, Vector3 } from 'three'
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
  /** Leaf collider active near closed OR near fully-open poses. */
  colliderActiveAngle?: number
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
  target: number
  state: DoorMotionState
  registered: boolean
}

/**
 * Reusable hinged-door controller for gameplay and future scripted events.
 *
 * Collision model (Phase 1.5.2):
 * - Leaf collider stays registered when **nearly closed** or **nearly fully open**.
 * - At ±90° the rotated leaf AABB is still thin (axes swap), so it blocks the
 *   panel without sealing the doorway.
 * - Mid-swing the leaf collider is removed to avoid a fat diagonal AABB that
 *   would choke the opening (documented remaining limitation).
 * - Closing refuses / aborts if the player overlaps the closed doorway volume
 *   or the current leaf volume.
 */
export class DoorController {
  readonly build: DoorBuild
  readonly colliderId: string

  private readonly world: CollisionWorld
  private readonly openAngle: number
  private readonly openSpeed: number
  private readonly colliderActiveAngle: number
  private readonly defaults: DoorDefaultState

  private access: DoorAccessMode
  private locked: boolean
  private targetAngle = 0
  private currentAngle = 0
  private state: DoorMotionState = 'closed'
  private leafColliderRegistered = false
  private readonly leafBox: Aabb
  private precise = false
  private directed = false
  private deferredRestore: DoorSnapshot | null = null

  private readonly scratchBox = new Box3()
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
    this.colliderActiveAngle = options.colliderActiveAngle ?? 0.2
    this.colliderId = options.colliderId ?? `collision:${build.entityId}`
    this.access = options.access ?? 'interactive'
    this.locked =
      options.locked ?? (this.access === 'locked' || this.access === 'scripted')

    this.defaults = {
      angle: 0,
      locked: this.locked,
      access: this.access,
    }

    this.build.hinge.rotation.y = 0
    this.syncLeafCollider(true)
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
      angle: this.currentAngle, target: this.targetAngle, state: this.state,
      locked: this.locked, access: this.access, registered: this.leafColliderRegistered,
    }
  }

  /** Sweep the actual hinged rectangle, including intermediate poses on long
   * frames. Inflate by the maximum travel to the nearest angular sample. */
  sweepClear(player: PlayerCollider, to: number): boolean {
    const { group, hinge, doorCollider } = this.build
    const p = group.worldToLocal(player.getFeetPosition(this.scratchVec)).sub(hinge.position)
    const b = this.leafBox
    const center = doorCollider.position
    if (p.y >= center.y + b.maxY || p.y + player.height <= center.y + b.minY) return true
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
    this.directed = true
    this.precise = true
    this.currentAngle = angle
    this.targetAngle = moving ? 0 : angle
    this.state = moving ? 'closing' : angle === 0 ? 'closed' : 'open'
    this.syncPrecisePose()
  }

  private syncPrecisePose(): void {
    this.build.hinge.rotation.y = this.currentAngle
    this.build.group.updateMatrixWorld(true)
    if (!this.leafColliderRegistered) this.syncLeafCollider(true)
    this.world.setOrientedBox(this.colliderId, this.leafBox)
  }

  restoreSnapshot(saved: DoorSnapshot, player?: PlayerCollider): void {
    this.directed = false
    this.access = saved.access
    this.locked = saved.locked
    if (player && !this.sweepClear(player, saved.angle)) {
      // DEV removal at the threshold: leave the current solid leaf in place
      // until the player steps clear. Never displace the capsule.
      this.deferredRestore = saved
      this.state = this.currentAngle === 0 ? 'closed' : 'open'
      return
    }
    this.deferredRestore = null
    this.precise = false
    this.currentAngle = saved.angle
    this.targetAngle = saved.target
    this.state = saved.state
    this.build.hinge.rotation.y = saved.angle
    this.syncLeafCollider(saved.registered)
    if (saved.registered) this.world.setOrientedBox(this.colliderId)
  }

  getAccessMode(): DoorAccessMode {
    return this.access
  }

  setAccessMode(mode: DoorAccessMode): void {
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
    if (this.precise && this.canPlayerOperate() && Math.abs(this.currentAngle) < 1.15) {
      return 'Press E to open'
    }
    if (this.access === 'scripted' && this.locked) {
      return 'It will not budge'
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
    this.locked = true
  }

  unlock(): void {
    this.locked = false
  }

  /** Immediate or animated open — used by interaction and future scripts. */
  open(immediate = false): void {
    this.targetAngle = this.openAngle
    if (immediate) {
      this.currentAngle = this.openAngle
      this.build.hinge.rotation.y = this.currentAngle
      this.state = 'open'
      // Fully-open leaf AABB is thin — keep it solid.
      this.syncLeafCollider(true)
      return
    }
    this.state = 'opening'
  }

  /**
   * Close unless the player occupies the closed doorway or swinging leaf volume.
   * Returns false when blocked.
   */
  close(player: PlayerCollider, immediate = false): boolean {
    if (this.wouldBlockPlayer(player, true)) {
      return false
    }

    this.targetAngle = 0
    if (immediate) {
      this.currentAngle = 0
      this.build.hinge.rotation.y = 0
      this.state = 'closed'
      this.syncLeafCollider(true)
      return true
    }
    this.state = 'closing'
    return true
  }

  toggle(player: PlayerCollider): boolean {
    if (!this.canPlayerOperate()) {
      return false
    }
    if (this.precise) {
      this.directed = false
      this.deferredRestore = null
      if (Math.abs(this.currentAngle) < 1.15 || this.state === 'closing') {
        this.open()
      } else {
        this.state = 'closing'
        this.targetAngle = 0
      }
      return true
    }
    if (this.state === 'open' || this.state === 'opening') {
      return this.close(player)
    }
    this.open()
    return true
  }

  /** Scripted slam helper (no audio yet). Ignores locked for scripts. */
  slamClosed(player: PlayerCollider): boolean {
    return this.close(player, true)
  }

  /**
   * Anomaly/script restore: always return the leaf to closed, even if the
   * player currently occupies the doorway volume.
   */
  forceClosed(): void {
    this.targetAngle = 0
    this.currentAngle = 0
    this.build.hinge.rotation.y = 0
    this.state = 'closed'
    this.build.group.updateMatrixWorld(true)
    this.syncLeafCollider(true)
  }

  /** Restore angle/lock/access captured at construction. */
  restoreDefaultState(player?: PlayerCollider): void {
    this.access = this.defaults.access
    this.locked = this.defaults.locked
    this.currentAngle = this.defaults.angle
    this.targetAngle = this.defaults.angle
    this.build.hinge.rotation.y = this.defaults.angle
    this.build.group.updateMatrixWorld(true)
    if (Math.abs(this.defaults.angle) < 1e-4) {
      this.state = 'closed'
      if (player && this.wouldBlockPlayer(player, true)) {
        this.open(true)
        return
      }
      this.syncLeafCollider(true)
    } else {
      this.state = 'open'
      this.syncLeafCollider(true)
    }
  }

  update(deltaSeconds: number, player: PlayerCollider): void {
    if (this.directed) return
    if (this.deferredRestore) {
      this.restoreSnapshot(this.deferredRestore, player)
      return
    }
    if (this.state !== 'opening' && this.state !== 'closing') {
      return
    }

    if (this.precise) {
      const delta = this.targetAngle - this.currentAngle
      const step = Math.min(Math.abs(delta), this.openSpeed * Math.max(0, deltaSeconds))
      const next = this.currentAngle + Math.sign(delta) * step
      if (!this.sweepClear(player, next)) {
        this.state = this.currentAngle === 0 ? 'closed' : 'open'
        return
      }
      this.currentAngle = next
      if (step === Math.abs(delta)) {
        this.state = this.targetAngle === 0 ? 'closed' : 'open'
      }
      this.syncPrecisePose()
      return
    }

    if (this.state === 'closing' && this.wouldBlockPlayer(player, false)) {
      this.open()
      return
    }

    const dt = Math.max(deltaSeconds, 0)
    const direction = Math.sign(this.targetAngle - this.currentAngle)
    if (direction === 0) {
      this.finishMotion()
      return
    }

    this.currentAngle += direction * this.openSpeed * dt
    if (
      (direction > 0 && this.currentAngle >= this.targetAngle) ||
      (direction < 0 && this.currentAngle <= this.targetAngle)
    ) {
      this.currentAngle = this.targetAngle
      this.finishMotion()
    }

    this.build.hinge.rotation.y = this.currentAngle
    this.build.group.updateMatrixWorld(true)
    this.syncLeafCollider(this.shouldLeafColliderBeActive())
  }

  private finishMotion(): void {
    this.build.hinge.rotation.y = this.currentAngle
    this.build.group.updateMatrixWorld(true)
    if (Math.abs(this.currentAngle) < 1e-4) {
      this.state = 'closed'
    } else {
      this.state = 'open'
    }
    this.syncLeafCollider(true)
  }

  private shouldLeafColliderBeActive(): boolean {
    const nearClosed = Math.abs(this.currentAngle) <= this.colliderActiveAngle
    const nearOpen =
      Math.abs(Math.abs(this.currentAngle) - Math.abs(this.openAngle)) <=
      this.colliderActiveAngle
    return nearClosed || nearOpen
  }

  private syncLeafCollider(enabled: boolean): void {
    this.build.group.updateMatrixWorld(true)

    if (enabled && !this.leafColliderRegistered) {
      this.world.registerCollider(this.build.doorCollider, this.colliderId)
      this.leafColliderRegistered = true
      return
    }

    if (!enabled && this.leafColliderRegistered) {
      this.world.removeCollider(this.colliderId)
      this.leafColliderRegistered = false
      return
    }

    if (enabled && this.leafColliderRegistered) {
      this.world.updateCollider(this.colliderId)
    }
  }

  /**
   * @param closedPoseOnly when true, only test the closed doorway leaf.
   *        when false (mid-close), also test the current swinging leaf AABB.
   */
  private wouldBlockPlayer(
    player: PlayerCollider,
    closedPoseOnly: boolean,
  ): boolean {
    if (this.overlapsPlayerWithClosedLeaf(player)) {
      return true
    }
    if (!closedPoseOnly && this.overlapsPlayerWithCurrentLeaf(player)) {
      return true
    }
    // Fully open: also treat open-leaf solid as a close blocker.
    if (
      closedPoseOnly &&
      (this.state === 'open' || this.state === 'opening') &&
      this.overlapsPlayerWithCurrentLeaf(player)
    ) {
      return true
    }
    return false
  }

  private overlapsPlayerWithClosedLeaf(player: PlayerCollider): boolean {
    const hinge = this.build.hinge
    const saved = hinge.rotation.y
    hinge.rotation.y = 0
    this.build.group.updateMatrixWorld(true)
    this.scratchBox.setFromObject(this.build.doorCollider)
    hinge.rotation.y = saved
    this.build.group.updateMatrixWorld(true)
    return this.capsuleOverlapsBox(player, this.scratchBox)
  }

  private overlapsPlayerWithCurrentLeaf(player: PlayerCollider): boolean {
    this.build.group.updateMatrixWorld(true)
    this.scratchBox.setFromObject(this.build.doorCollider)
    return this.capsuleOverlapsBox(player, this.scratchBox)
  }

  private capsuleOverlapsBox(player: PlayerCollider, box: Box3): boolean {
    const feet = player.getFeetPosition(this.scratchVec)
    const radius = player.radius
    const headY = feet.y + player.height

    const overlapsX =
      feet.x >= box.min.x - radius && feet.x <= box.max.x + radius
    const overlapsZ =
      feet.z >= box.min.z - radius && feet.z <= box.max.z + radius
    const overlapsY = feet.y < box.max.y && headY > box.min.y
    return overlapsX && overlapsY && overlapsZ
  }
}

function defaultOpenAngle(side: DoorHingeSide): number {
  return side === 'left' ? -Math.PI / 2 : Math.PI / 2
}

import {
  Box3,
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  type Object3D,
} from 'three'
import type { Capsule } from 'three/addons/math/Capsule.js'
import {
  collideCapsuleAabb,
  computeSubstepCount,
  DEFAULT_CONTACT_EPSILON,
  DEFAULT_GROUND_NORMAL_MIN_Y,
  DEFAULT_MAX_SUBSTEP_SECONDS,
  isGroundNormal,
  slideVelocityAgainstNormal,
  type Aabb,
} from './collisionMath'
import type { PlayerCollider } from './PlayerCollider'
import {
  sampleNearestWalkHeight,
  type WalkSurface,
} from './WalkSurface'

export interface CollisionHit {
  normal: Vector3
  depth: number
  grounded: boolean
  hitWall: boolean
}

export interface MovePlayerResult {
  grounded: boolean
  hitWall: boolean
  substeps: number
  /** True when the player was recovered after falling below world bounds. */
  recoveredFromFall?: boolean
}

export interface CollisionWorldOptions {
  maxSubstepSeconds?: number
  groundNormalMinY?: number
  contactEpsilon?: number
  resolvePasses?: number
  /** Max ledge height the capsule may automatically step onto (metres). */
  stepHeight?: number
  /**
   * Vertical snap tolerance onto walk surfaces (stairs / ramps).
   * Player sticks when within this band of the sampled height.
   */
  walkSurfaceSnapUp?: number
  walkSurfaceSnapDown?: number
}

export interface WorldBoundsConfig {
  /** Feet Y below this triggers defensive recovery. */
  minY: number
}

export interface RecoveryDiagnostic {
  reason: string
  feetBefore: { x: number; y: number; z: number }
  grounded: boolean
  activeWalkSurfaceId: string | null
  recoveryDestination: { x: number; y: number; z: number } | null
  recoveryCount: number
  worldMinY: number | null
}

interface ColliderEntry {
  id: string
  object: Object3D
  aabb: Aabb
  /** Optional rigid, yaw-only box in mesh-local coordinates. */
  localBox?: Aabb
}

/**
 * Static AABB collision world for university interiors.
 *
 * Evaluated Three.js Octree + Capsule triangle tests, then chose capsule–AABB
 * for reliable wall/floor resting contact on axis-aligned level geometry.
 * Player body still uses Three.js `Capsule`.
 *
 * Walk surfaces (stair ramps) provide continuous ground height without a
 * single blocking AABB that would seal the whole stair volume.
 *
 * Register meshes once (or mark dirty when doors move). Bounds are refreshed
 * lazily — never rebuilt every frame.
 */
export class CollisionWorld {
  private readonly colliders = new Map<string, ColliderEntry>()
  private readonly walkSurfaces = new Map<string, WalkSurface>()
  private readonly options: Required<CollisionWorldOptions>
  private dirty = true
  private nextId = 1
  private worldBounds: WorldBoundsConfig | null = null
  private recoveryFeet: Vector3 | null = null
  private recoveryCount = 0
  private lastActiveWalkSurfaceId: string | null = null
  private lastRecoveryDiagnostic: RecoveryDiagnostic | null = null

  private readonly scratchOffset = new Vector3()
  private readonly scratchNormal = new Vector3()
  private readonly scratchVelocity = new Vector3()
  private readonly worldBox = new Box3()
  private readonly scratchFeet = new Vector3()
  private readonly scratchPredictFeet = new Vector3()

  constructor(options: CollisionWorldOptions = {}) {
    this.options = {
      maxSubstepSeconds: options.maxSubstepSeconds ?? DEFAULT_MAX_SUBSTEP_SECONDS,
      groundNormalMinY: options.groundNormalMinY ?? DEFAULT_GROUND_NORMAL_MIN_Y,
      contactEpsilon: options.contactEpsilon ?? DEFAULT_CONTACT_EPSILON,
      resolvePasses: options.resolvePasses ?? 4,
      stepHeight: options.stepHeight ?? 0.35,
      walkSurfaceSnapUp: options.walkSurfaceSnapUp ?? 0.42,
      walkSurfaceSnapDown: options.walkSurfaceSnapDown ?? 0.45,
    }
  }

  /** Register a mesh (or hierarchy) as solid geometry via its world AABB. */
  registerCollider(object: Object3D, id?: string): string {
    const handle = id ?? `collider_${this.nextId++}`

    if (this.colliders.has(handle)) {
      throw new Error(`Collider id already registered: ${handle}`)
    }

    this.colliders.set(handle, {
      id: handle,
      object,
      aabb: { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 },
    })
    this.dirty = true
    return handle
  }

  removeCollider(id: string): boolean {
    const removed = this.colliders.delete(id)
    if (removed) {
      this.dirty = true
    }
    return removed
  }

  /**
   * Mark a collider dirty after transforming it (future moving doors).
   * Triggers a lazy bounds refresh on the next query.
   */
  updateCollider(id: string): void {
    if (!this.colliders.has(id)) {
      throw new Error(`Unknown collider id: ${id}`)
    }
    this.dirty = true
  }

  /** Keep the same collider handle and broad bounds while a door is diagonal. */
  setOrientedBox(id: string, localBox?: Aabb): void {
    const entry = this.colliders.get(id)
    if (!entry) throw new Error(`Unknown collider id: ${id}`)
    entry.localBox = localBox
    entry.object.updateWorldMatrix(true, false)
    this.worldBox.setFromObject(entry.object)
    const { min, max } = this.worldBox
    entry.aabb = {
      minX: min.x, minY: min.y, minZ: min.z,
      maxX: max.x, maxY: max.y, maxZ: max.z,
    }
  }

  clear(): void {
    this.colliders.clear()
    this.walkSurfaces.clear()
    this.recoveryCount = 0
    this.lastActiveWalkSurfaceId = null
    this.dirty = true
  }

  /** Register a continuous walkable height field (stair flights, etc.). */
  registerWalkSurface(surface: WalkSurface): void {
    if (this.walkSurfaces.has(surface.id)) {
      throw new Error(`Walk surface id already registered: ${surface.id}`)
    }
    this.walkSurfaces.set(surface.id, surface)
  }

  removeWalkSurface(id: string): boolean {
    return this.walkSurfaces.delete(id)
  }

  getWalkSurfaceIds(): string[] {
    return [...this.walkSurfaces.keys()]
  }

  /**
   * Sample walk height nearest to `preferY` (defaults to +∞ for legacy “highest”).
   */
  sampleWalkHeight(x: number, z: number, preferY = Number.POSITIVE_INFINITY): number | null {
    return sampleNearestWalkHeight(this.walkSurfaces.values(), x, z, preferY)
  }

  getActiveWalkSurfaceId(): string | null {
    return this.lastActiveWalkSurfaceId
  }

  getRecoveryCount(): number {
    return this.recoveryCount
  }

  getLastRecoveryDiagnostic(): RecoveryDiagnostic | null {
    return this.lastRecoveryDiagnostic
      ? { ...this.lastRecoveryDiagnostic, feetBefore: { ...this.lastRecoveryDiagnostic.feetBefore } }
      : null
  }

  resetRecoveryCount(): void {
    this.recoveryCount = 0
  }

  /**
   * Nearby collider ids whose AABBs overlap an expanded query box around a point.
   * Useful for route-test failure diagnostics.
   */
  findNearbyColliderIds(
    point: Vector3,
    radius = 0.8,
    maxResults = 8,
  ): string[] {
    this.ensureSynced()
    const hits: Array<{ id: string; dist: number }> = []
    for (const entry of this.colliders.values()) {
      const cx = (entry.aabb.minX + entry.aabb.maxX) * 0.5
      const cy = (entry.aabb.minY + entry.aabb.maxY) * 0.5
      const cz = (entry.aabb.minZ + entry.aabb.maxZ) * 0.5
      const dx = Math.max(entry.aabb.minX - point.x, 0, point.x - entry.aabb.maxX)
      const dy = Math.max(entry.aabb.minY - point.y, 0, point.y - entry.aabb.maxY)
      const dz = Math.max(entry.aabb.minZ - point.z, 0, point.z - entry.aabb.maxZ)
      const dist = Math.hypot(dx, dy, dz)
      if (dist <= radius) {
        hits.push({ id: entry.id, dist })
      } else {
        // Also accept centre proximity for thin walls.
        const centreDist = Math.hypot(cx - point.x, cy - point.y, cz - point.z)
        if (centreDist <= radius * 2.5) {
          hits.push({ id: entry.id, dist: centreDist })
        }
      }
    }
    hits.sort((a, b) => a.dist - b.dist)
    return hits.slice(0, maxResults).map((h) => h.id)
  }

  /**
   * Defensive out-of-world recovery. If feet drop below `minY`, teleport to the
   * recovery position. This is a safety net — missing geometry should still be fixed.
   */
  setWorldBounds(bounds: WorldBoundsConfig | null): void {
    this.worldBounds = bounds
  }

  getWorldBounds(): WorldBoundsConfig | null {
    return this.worldBounds ? { ...this.worldBounds } : null
  }

  setRecoveryPosition(feet: Vector3 | null): void {
    this.recoveryFeet = feet ? feet.clone() : null
  }

  getRecoveryPosition(): Vector3 | null {
    return this.recoveryFeet?.clone() ?? null
  }

  getColliderIds(): string[] {
    return [...this.colliders.keys()]
  }

  getColliderObject(id: string): Object3D | undefined {
    return this.colliders.get(id)?.object
  }

  getColliderAabb(id: string): Aabb | undefined {
    this.ensureSynced()
    return this.colliders.get(id)?.aabb
  }

  /** Force bounds refresh now (tests / debug). */
  rebuild(): void {
    this.syncBounds()
  }

  isDirty(): boolean {
    return this.dirty
  }

  /**
   * Integrate velocity with substeps, resolve capsule collisions, and slide.
   * Mutates `velocity` and the player capsule.
   */
  movePlayer(
    player: PlayerCollider,
    velocity: Vector3,
    deltaSeconds: number,
  ): MovePlayerResult {
    this.ensureSynced()

    const steps = computeSubstepCount(
      deltaSeconds,
      this.options.maxSubstepSeconds,
    )

    if (steps === 0) {
      return {
        grounded: player.grounded,
        hitWall: false,
        substeps: 0,
      }
    }

    const subDt = deltaSeconds / steps
    let grounded = false
    let hitWall = false

    for (let step = 0; step < steps; step += 1) {
      const horizontalX = velocity.x * subDt
      const horizontalZ = velocity.z * subDt
      const verticalY = velocity.y * subDt
      // Preserve intended planar speed before collision resolution mutates velocity.
      const intendedHorizSpeed = Math.hypot(velocity.x, velocity.z)

      // Vertical first keeps floor contact predictable.
      if (verticalY !== 0) {
        player.translate(this.scratchOffset.set(0, verticalY, 0))
        this.resolvePasses(player, velocity, (g, w) => {
          if (g) grounded = true
          if (w) hitWall = true
        })
      }

      if (horizontalX !== 0 || horizontalZ !== 0) {
        const beforeX = player.capsule.start.x
        const beforeY = player.capsule.start.y
        const beforeZ = player.capsule.start.z
        const beforeEndY = player.capsule.end.y
        const beforeFeetY = player.getFeetPosition(this.scratchFeet).y

        // Walk-surface-aware elevation: raise/lower onto the continuous profile
        // before treating a connected landing AABB lip as a horizontal blocker.
        this.prepareWalkSurfaceElevation(
          player,
          horizontalX,
          horizontalZ,
          beforeFeetY,
        )

        player.translate(this.scratchOffset.set(horizontalX, 0, horizontalZ))
        let blocked = false

        this.resolvePasses(player, velocity, (g, w) => {
          if (g) grounded = true
          if (w) {
            hitWall = true
            blocked = true
          }
        })

        // Small ledge step-up for platforms / discrete treads.
        // Use intended horizontal speed — not the post-resolve (possibly zeroed) velocity.
        if (
          blocked &&
          (player.grounded || grounded) &&
          this.options.stepHeight > 0 &&
          intendedHorizSpeed > 0.05
        ) {
          player.capsule.start.set(beforeX, beforeY, beforeZ)
          player.capsule.end.set(beforeX, beforeEndY, beforeZ)

          player.translate(this.scratchOffset.set(0, this.options.stepHeight, 0))
          this.prepareWalkSurfaceElevation(
            player,
            horizontalX,
            horizontalZ,
            beforeFeetY + this.options.stepHeight,
          )
          player.translate(this.scratchOffset.set(horizontalX, 0, horizontalZ))

          let stepFailed = false
          this.resolvePasses(player, velocity, (_g, w) => {
            if (w) {
              stepFailed = true
            }
          })

          if (stepFailed) {
            player.capsule.start.set(beforeX, beforeY, beforeZ)
            player.capsule.end.set(beforeX, beforeEndY, beforeZ)
            this.prepareWalkSurfaceElevation(
              player,
              horizontalX,
              horizontalZ,
              beforeFeetY,
            )
            player.translate(this.scratchOffset.set(horizontalX, 0, horizontalZ))
            this.resolvePasses(player, velocity, (g, w) => {
              if (g) grounded = true
              if (w) hitWall = true
            })
          } else {
            grounded = true
            hitWall = false
          }
        }
      } else {
        this.resolvePasses(player, velocity, (g, w) => {
          if (g) grounded = true
          if (w) hitWall = true
        })
      }

      if (this.applyWalkSurface(player, velocity)) {
        grounded = true
      }
    }

    player.grounded = grounded
    if (grounded && velocity.y < 0) {
      velocity.y = 0
    }

    const recoveredFromFall = this.recoverIfBelowWorld(player, velocity)
    if (recoveredFromFall) {
      grounded = player.grounded
    }

    return { grounded, hitWall, substeps: steps, recoveredFromFall }
  }

  /**
   * Returns true when a capsule at `feetPosition` is not stuck inside solids.
   * Floor contact is allowed; large sideways correction means the spot is blocked.
   */
  isPositionSafe(player: PlayerCollider, feetPosition: Vector3): boolean {
    this.ensureSynced()

    const previous = {
      sx: player.capsule.start.x,
      sy: player.capsule.start.y,
      sz: player.capsule.start.z,
      ex: player.capsule.end.x,
      ey: player.capsule.end.y,
      ez: player.capsule.end.z,
      grounded: player.grounded,
    }

    player.setFeetPositionFromVector(feetPosition)

    let maxWallDepth = 0
    for (let pass = 0; pass < this.options.resolvePasses; pass += 1) {
      const hit = this.resolveCapsule(player.capsule)
      if (!hit) {
        break
      }
      if (hit.hitWall) {
        maxWallDepth = Math.max(maxWallDepth, hit.depth)
      }
    }

    const feet = player.getFeetPosition()
    const lateralDrift = Math.hypot(
      feet.x - feetPosition.x,
      feet.z - feetPosition.z,
    )

    const remaining = this.findDeepestHit(player.capsule)
    const stillBuried =
      remaining !== null && remaining.depth > Math.max(player.radius * 0.25, 0.08)

    player.capsule.start.set(previous.sx, previous.sy, previous.sz)
    player.capsule.end.set(previous.ex, previous.ey, previous.ez)
    player.grounded = previous.grounded

    if (stillBuried) {
      return false
    }

    if (lateralDrift > player.radius * 0.35 || maxWallDepth > 0.05) {
      return false
    }

    return true
  }

  resetPlayerToSpawn(
    player: PlayerCollider,
    preferredFeet: Vector3,
    velocity?: Vector3,
  ): Vector3 {
    const candidate = preferredFeet.clone()
    const offsets: Array<[number, number]> = [
      [0, 0],
      [0.5, 0],
      [-0.5, 0],
      [0, 0.5],
      [0, -0.5],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]

    for (const [dx, dz] of offsets) {
      candidate.set(preferredFeet.x + dx, preferredFeet.y, preferredFeet.z + dz)
      if (this.isPositionSafe(player, candidate)) {
        player.teleportTo(candidate)
        this.settleToGround(player)
        if (velocity) {
          velocity.set(0, 0, 0)
        }
        return player.getFeetPosition()
      }
    }

    player.teleportTo(preferredFeet)
    this.settleToGround(player)
    if (velocity) {
      velocity.set(0, 0, 0)
    }
    return player.getFeetPosition()
  }

  /**
   * Safe reposition helper for future loop teleports.
   */
  teleportPlayer(
    player: PlayerCollider,
    feetPosition: Vector3,
    velocity?: Vector3,
    options: { resetVelocity?: boolean; settle?: boolean } = {},
  ): void {
    const resetVelocity = options.resetVelocity ?? true
    const settle = options.settle ?? true

    player.teleportTo(feetPosition, { resetVelocity })
    if (settle) {
      this.settleToGround(player)
    }
    if (resetVelocity && velocity) {
      velocity.set(0, 0, 0)
    }
  }

  private settleToGround(player: PlayerCollider): void {
    this.ensureSynced()
    player.grounded = false

    const feet = player.getFeetPosition(this.scratchFeet)
    const surfaceY = this.sampleWalkHeight(feet.x, feet.z, feet.y)
    if (surfaceY !== null && Math.abs(surfaceY - feet.y) < 1.2) {
      player.setFeetPosition(feet.x, surfaceY, feet.z)
      player.grounded = true
      this.scratchVelocity.set(0, 0, 0)
      this.resolvePasses(player, this.scratchVelocity, () => undefined)
      return
    }

    for (let i = 0; i < 10; i += 1) {
      const hit = this.resolveCapsule(player.capsule)
      if (!hit) {
        player.translate(this.scratchOffset.set(0, -0.04, 0))
        const floorHit = this.resolveCapsule(player.capsule)
        if (floorHit?.grounded) {
          player.grounded = true
        } else if (!floorHit) {
          player.translate(this.scratchOffset.set(0, 0.04, 0))
        }
        break
      }
      if (hit.grounded) {
        player.grounded = true
      }
    }
  }

  /**
   * Before horizontal AABB resolution, align feet with a reachable walk surface
   * under the predicted XZ so landing lips do not block continuous stair travel.
   */
  private prepareWalkSurfaceElevation(
    player: PlayerCollider,
    horizontalX: number,
    horizontalZ: number,
    preferY: number,
  ): void {
    if (this.walkSurfaces.size === 0) {
      return
    }

    const feet = player.getFeetPosition(this.scratchPredictFeet)
    // Look ahead by the step plus a fraction of the capsule radius so landing
    // seams are detected before the AABB lip is reached.
    const lead = player.radius * 0.55
    const horiz = Math.hypot(horizontalX, horizontalZ)
    const leadX = horiz > 1e-8 ? (horizontalX / horiz) * lead : 0
    const leadZ = horiz > 1e-8 ? (horizontalZ / horiz) * lead : 0
    const predictX = feet.x + horizontalX + leadX
    const predictZ = feet.z + horizontalZ + leadZ

    const sampled = this.pickWalkSurface(predictX, predictZ, preferY)
    if (!sampled) {
      return
    }

    const dy = sampled.y - preferY
    const maxUp = Math.max(this.options.walkSurfaceSnapUp, this.options.stepHeight)
    const maxDown = this.options.walkSurfaceSnapDown
    if (dy > maxUp || dy < -maxDown) {
      return
    }

    // Only pre-adjust when the change is meaningful (landing / ramp seam).
    if (Math.abs(dy) < 0.002) {
      return
    }

    player.setFeetPosition(feet.x, sampled.y, feet.z)
  }

  private pickWalkSurface(
    x: number,
    z: number,
    preferY: number,
  ): { id: string; y: number } | null {
    let bestId: string | null = null
    let bestY: number | null = null
    let bestDist = Infinity

    // Prefer staying on the active surface when it still supports this XZ.
    if (this.lastActiveWalkSurfaceId) {
      const active = this.walkSurfaces.get(this.lastActiveWalkSurfaceId)
      const y = active?.sampleHeight(x, z) ?? null
      if (y !== null) {
        const dist = Math.abs(y - preferY)
        if (
          dist <= Math.max(this.options.walkSurfaceSnapUp, this.options.walkSurfaceSnapDown) + 0.05
        ) {
          bestId = this.lastActiveWalkSurfaceId
          bestY = y
          bestDist = dist
        }
      }
    }

    for (const surface of this.walkSurfaces.values()) {
      const y = surface.sampleHeight(x, z)
      if (y === null) {
        continue
      }
      const dist = Math.abs(y - preferY)
      if (dist < bestDist) {
        bestDist = dist
        bestY = y
        bestId = surface.id
      }
    }

    if (bestId === null || bestY === null) {
      return null
    }
    return { id: bestId, y: bestY }
  }

  /**
   * Snap the capsule onto a registered walk surface when close enough.
   * Returns true when the player remains supported after collision correction.
   */
  private applyWalkSurface(player: PlayerCollider, velocity: Vector3): boolean {
    if (this.walkSurfaces.size === 0) {
      this.lastActiveWalkSurfaceId = null
      return false
    }

    const feet = player.getFeetPosition(this.scratchFeet)
    const picked = this.pickWalkSurface(feet.x, feet.z, feet.y)
    if (!picked) {
      this.lastActiveWalkSurfaceId = null
      return false
    }

    const dy = picked.y - feet.y
    if (dy > this.options.walkSurfaceSnapUp || dy < -this.options.walkSurfaceSnapDown) {
      this.lastActiveWalkSurfaceId = null
      return false
    }

    player.setFeetPosition(feet.x, picked.y, feet.z)
    // Clear residual penetrations against adjacent rail / wall AABBs.
    this.resolvePasses(player, velocity, () => undefined)

    // Re-validate support after collision correction — do not claim grounded
    // solely because a pre-resolve sample existed.
    const after = player.getFeetPosition(this.scratchFeet)
    const confirmed = this.pickWalkSurface(after.x, after.z, after.y)
    if (!confirmed) {
      this.lastActiveWalkSurfaceId = null
      return false
    }
    const confirmDy = confirmed.y - after.y
    if (
      confirmDy > this.options.walkSurfaceSnapUp ||
      confirmDy < -this.options.walkSurfaceSnapDown
    ) {
      this.lastActiveWalkSurfaceId = null
      return false
    }

    if (Math.abs(confirmDy) > 0.001) {
      player.setFeetPosition(after.x, confirmed.y, after.z)
    }

    this.lastActiveWalkSurfaceId = confirmed.id
    if (velocity.y < 0) {
      velocity.y = 0
    }
    player.grounded = true
    return true
  }

  private recoverIfBelowWorld(
    player: PlayerCollider,
    velocity: Vector3,
  ): boolean {
    if (!this.worldBounds || !this.recoveryFeet) {
      return false
    }

    const feet = player.getFeetPosition(this.scratchFeet)
    if (feet.y >= this.worldBounds.minY) {
      return false
    }

    const dest = this.recoveryFeet
    this.lastRecoveryDiagnostic = {
      reason: 'below-world-bounds',
      feetBefore: { x: feet.x, y: feet.y, z: feet.z },
      grounded: player.grounded,
      activeWalkSurfaceId: this.lastActiveWalkSurfaceId,
      recoveryDestination: { x: dest.x, y: dest.y, z: dest.z },
      recoveryCount: this.recoveryCount + 1,
      worldMinY: this.worldBounds.minY,
    }

    this.recoveryCount += 1
    // DEV diagnostics — never use recovery as a loop mechanic.
    // eslint-disable-next-line no-console
    console.warn(
      `[recovery] #${this.recoveryCount} feet=(${feet.x.toFixed(2)}, ${feet.y.toFixed(2)}, ${feet.z.toFixed(2)}) ` +
        `minY=${this.worldBounds.minY} surface=${this.lastActiveWalkSurfaceId ?? 'none'} ` +
        `grounded=${player.grounded} dest=(${dest.x.toFixed(2)}, ${dest.y.toFixed(2)}, ${dest.z.toFixed(2)}) ` +
        `reason=below-world-bounds`,
    )

    this.resetPlayerToSpawn(player, this.recoveryFeet, velocity)
    return true
  }

  private resolvePasses(
    player: PlayerCollider,
    velocity: Vector3,
    onHit: (grounded: boolean, hitWall: boolean) => void,
  ): void {
    for (let pass = 0; pass < this.options.resolvePasses; pass += 1) {
      const hit = this.resolveCapsule(player.capsule)
      if (!hit) {
        return
      }
      onHit(hit.grounded, hit.hitWall)
      slideVelocityAgainstNormal(velocity, hit.normal)
    }
  }

  private resolveCapsule(capsule: Capsule): CollisionHit | null {
    const hit = this.findDeepestHit(capsule)
    if (!hit || hit.depth < this.options.contactEpsilon) {
      return null
    }

    this.scratchNormal.set(hit.normalX, hit.normalY, hit.normalZ)
    capsule.translate(
      this.scratchOffset.copy(this.scratchNormal).multiplyScalar(hit.depth),
    )

    return {
      normal: this.scratchNormal.clone(),
      depth: hit.depth,
      grounded: isGroundNormal(
        this.scratchNormal.y,
        this.options.groundNormalMinY,
      ),
      hitWall: Math.abs(this.scratchNormal.y) < this.options.groundNormalMinY,
    }
  }

  private findDeepestHit(capsule: Capsule): {
    normalX: number
    normalY: number
    normalZ: number
    depth: number
  } | null {
    let deepest: {
      normalX: number
      normalY: number
      normalZ: number
      depth: number
    } | null = null

    const endpoints = {
      startX: capsule.start.x,
      startY: capsule.start.y,
      startZ: capsule.start.z,
      endX: capsule.end.x,
      endY: capsule.end.y,
      endZ: capsule.end.z,
      radius: capsule.radius,
    }

    for (const entry of this.colliders.values()) {
      let hit = collideCapsuleAabb(
        endpoints,
        entry.aabb,
        this.options.contactEpsilon,
      )
      if (hit && entry.localBox) {
        // Transform the upright capsule into leaf space and rotate the contact
        // normal back. A diagonal AABB alone would fill the open doorway.
        const m = entry.object.matrixWorld.elements
        const dx = endpoints.startX - m[12]
        const dz = endpoints.startZ - m[14]
        const x = m[0] * dx + m[2] * dz
        const z = m[8] * dx + m[10] * dz
        hit = collideCapsuleAabb({
          startX: x, endX: x, startZ: z, endZ: z,
          startY: endpoints.startY - m[13], endY: endpoints.endY - m[13],
          radius: endpoints.radius,
        }, entry.localBox, this.options.contactEpsilon)
        if (hit) {
          const { normalX, normalZ } = hit
          hit.normalX = m[0] * normalX + m[8] * normalZ
          hit.normalZ = m[2] * normalX + m[10] * normalZ
        }
      }
      if (!hit) {
        continue
      }
      if (!deepest || hit.depth > deepest.depth) {
        deepest = hit
      }
    }

    return deepest
  }

  private ensureSynced(): void {
    if (!this.dirty) {
      return
    }
    this.syncBounds()
  }

  private syncBounds(): void {
    for (const entry of this.colliders.values()) {
      entry.object.updateWorldMatrix(true, true)
      this.worldBox.setFromObject(entry.object)
      entry.aabb = {
        minX: this.worldBox.min.x,
        minY: this.worldBox.min.y,
        minZ: this.worldBox.min.z,
        maxX: this.worldBox.max.x,
        maxY: this.worldBox.max.y,
        maxZ: this.worldBox.max.z,
      }
    }
    this.dirty = false
  }
}

/** Invisible box mesh helper for tests and non-rendered collider proxies. */
export function createInvisibleBoxMesh(
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  name = 'BoxCollider',
): Mesh {
  const mesh = new Mesh(
    new BoxGeometry(width, height, depth),
    new MeshBasicMaterial({ visible: false }),
  )
  mesh.position.set(x, y, z)
  mesh.name = name
  mesh.updateMatrixWorld(true)
  return mesh
}

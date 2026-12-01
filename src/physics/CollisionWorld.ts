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
}

export interface CollisionWorldOptions {
  maxSubstepSeconds?: number
  groundNormalMinY?: number
  contactEpsilon?: number
  resolvePasses?: number
  /** Max ledge height the capsule may automatically step onto (metres). */
  stepHeight?: number
}

interface ColliderEntry {
  id: string
  object: Object3D
  aabb: Aabb
}

/**
 * Static AABB collision world for university interiors.
 *
 * Evaluated Three.js Octree + Capsule triangle tests, then chose capsule–AABB
 * for reliable wall/floor resting contact on axis-aligned level geometry.
 * Player body still uses Three.js `Capsule`.
 *
 * Register meshes once (or mark dirty when doors move). Bounds are refreshed
 * lazily — never rebuilt every frame.
 */
export class CollisionWorld {
  private readonly colliders = new Map<string, ColliderEntry>()
  private readonly options: Required<CollisionWorldOptions>
  private dirty = true
  private nextId = 1

  private readonly scratchOffset = new Vector3()
  private readonly scratchNormal = new Vector3()
  private readonly worldBox = new Box3()

  constructor(options: CollisionWorldOptions = {}) {
    this.options = {
      maxSubstepSeconds: options.maxSubstepSeconds ?? DEFAULT_MAX_SUBSTEP_SECONDS,
      groundNormalMinY: options.groundNormalMinY ?? DEFAULT_GROUND_NORMAL_MIN_Y,
      contactEpsilon: options.contactEpsilon ?? DEFAULT_CONTACT_EPSILON,
      resolvePasses: options.resolvePasses ?? 4,
      stepHeight: options.stepHeight ?? 0.35,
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

  clear(): void {
    this.colliders.clear()
    this.dirty = true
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

        player.translate(this.scratchOffset.set(horizontalX, 0, horizontalZ))
        let blocked = false

        this.resolvePasses(player, velocity, (g, w) => {
          if (g) grounded = true
          if (w) {
            hitWall = true
            blocked = true
          }
        })

        // Small ledge step-up for platforms / future stair treads.
        if (
          blocked &&
          player.grounded &&
          this.options.stepHeight > 0 &&
          Math.hypot(velocity.x, velocity.z) > 0.05
        ) {
          player.capsule.start.set(beforeX, beforeY, beforeZ)
          player.capsule.end.set(beforeX, beforeEndY, beforeZ)

          player.translate(this.scratchOffset.set(0, this.options.stepHeight, 0))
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
    }

    player.grounded = grounded
    if (grounded && velocity.y < 0) {
      velocity.y = 0
    }

    return { grounded, hitWall, substeps: steps }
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
      const hit = collideCapsuleAabb(
        endpoints,
        entry.aabb,
        this.options.contactEpsilon,
      )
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

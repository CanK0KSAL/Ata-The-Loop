import { Euler, Object3D, Vector3 } from 'three'
import type { CollisionWorld } from '../physics/CollisionWorld'

export interface EntityTransformSnapshot {
  position: Vector3
  rotation: Euler
  scale: Vector3
}

export interface EntityRegisterOptions {
  /** CollisionWorld id to refresh after transform reset/moves. */
  colliderId?: string
}

/**
 * Lightweight registry for anomaly-compatible scene objects.
 * Stores original transforms so future systems can mutate and restore state.
 */
export class EntityRegistry {
  private readonly entities = new Map<string, Object3D>()
  private readonly originals = new Map<string, EntityTransformSnapshot>()
  private readonly colliderIds = new Map<string, string>()
  private collisionWorld: CollisionWorld | null = null

  bindCollisionWorld(world: CollisionWorld): void {
    this.collisionWorld = world
  }

  register(
    id: string,
    object: Object3D,
    options: EntityRegisterOptions = {},
  ): void {
    if (this.entities.has(id)) {
      throw new Error(`Entity id already registered: ${id}`)
    }

    object.name = id
    object.userData.entityId = id
    this.entities.set(id, object)
    this.originals.set(id, {
      position: object.position.clone(),
      rotation: object.rotation.clone(),
      scale: object.scale.clone(),
    })
    if (options.colliderId) {
      this.colliderIds.set(id, options.colliderId)
    }
  }

  linkCollider(entityId: string, colliderId: string): void {
    if (!this.entities.has(entityId)) {
      throw new Error(`Unknown entity id: ${entityId}`)
    }
    this.colliderIds.set(entityId, colliderId)
  }

  /**
   * Secondary stable id for the same object (does not rename the Object3D).
   * Used when floor-level ids must coexist with room-local ids.
   */
  registerAlias(aliasId: string, existingId: string): void {
    if (this.entities.has(aliasId)) {
      throw new Error(`Entity id already registered: ${aliasId}`)
    }
    const object = this.require(existingId)
    const original = this.originals.get(existingId)
    this.entities.set(aliasId, object)
    if (original) {
      this.originals.set(aliasId, {
        position: original.position.clone(),
        rotation: original.rotation.clone(),
        scale: original.scale.clone(),
      })
    }
    const colliderId = this.colliderIds.get(existingId)
    if (colliderId) {
      this.colliderIds.set(aliasId, colliderId)
    }
  }

  /** Remove a temporary entity registration (anomaly-owned props). */
  unregister(id: string): boolean {
    const removed = this.entities.delete(id)
    this.originals.delete(id)
    this.colliderIds.delete(id)
    return removed
  }

  has(id: string): boolean {
    return this.entities.has(id)
  }

  get(id: string): Object3D | undefined {
    return this.entities.get(id)
  }

  require(id: string): Object3D {
    const object = this.entities.get(id)
    if (!object) {
      throw new Error(`Unknown entity id: ${id}`)
    }
    return object
  }

  ids(): string[] {
    return [...this.entities.keys()].sort()
  }

  size(): number {
    return this.entities.size
  }

  /** Restore one entity to its registered transform and refresh linked collision. */
  reset(id: string): void {
    const object = this.require(id)
    const original = this.originals.get(id)
    if (!original) {
      return
    }
    object.position.copy(original.position)
    object.rotation.copy(original.rotation)
    object.scale.copy(original.scale)
    object.updateMatrixWorld(true)
    this.refreshCollision(id)
  }

  /** Call after externally moving an entity so AABB proxies stay correct. */
  refreshCollision(id: string): void {
    const colliderId = this.colliderIds.get(id)
    if (!colliderId || !this.collisionWorld) {
      return
    }
    if (this.collisionWorld.getColliderIds().includes(colliderId)) {
      this.collisionWorld.updateCollider(colliderId)
    }
  }

  resetAll(): void {
    for (const id of this.entities.keys()) {
      this.reset(id)
    }
  }

  clear(): void {
    this.entities.clear()
    this.originals.clear()
    this.colliderIds.clear()
  }
}

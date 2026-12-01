import { Box3, Vector3 } from 'three'

/**
 * Lightweight axis-aligned trigger volume for future encounter / audio / look scripts.
 * Phase 1.5 only registers metadata — no gameplay reactions yet.
 */
export interface TriggerZone {
  id: string
  /** Inclusive world AABB. */
  bounds: {
    minX: number
    minY: number
    minZ: number
    maxX: number
    maxY: number
    maxZ: number
  }
  /** Optional tags: 'encounter' | 'audio' | 'progression' | 'look'. */
  tags: string[]
}

export class TriggerZoneRegistry {
  private readonly zones = new Map<string, TriggerZone>()

  register(zone: TriggerZone): void {
    if (this.zones.has(zone.id)) {
      throw new Error(`Trigger zone already registered: ${zone.id}`)
    }
    this.zones.set(zone.id, zone)
  }

  get(id: string): TriggerZone | undefined {
    return this.zones.get(id)
  }

  ids(): string[] {
    return [...this.zones.keys()].sort()
  }

  containsPoint(id: string, point: Vector3): boolean {
    const zone = this.zones.get(id)
    if (!zone) {
      return false
    }
    const b = zone.bounds
    return (
      point.x >= b.minX &&
      point.x <= b.maxX &&
      point.y >= b.minY &&
      point.y <= b.maxY &&
      point.z >= b.minZ &&
      point.z <= b.maxZ
    )
  }

  clear(): void {
    this.zones.clear()
  }
}

export function triggerFromBox(id: string, box: Box3, tags: string[]): TriggerZone {
  return {
    id,
    tags,
    bounds: {
      minX: box.min.x,
      minY: box.min.y,
      minZ: box.min.z,
      maxX: box.max.x,
      maxY: box.max.y,
      maxZ: box.max.z,
    },
  }
}

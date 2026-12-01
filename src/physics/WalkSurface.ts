/**
 * Lightweight walkable ground sampling for stair flights / ramps.
 * Used by CollisionWorld so visible stair treads can stay cosmetic
 * while locomotion follows a continuous height field.
 */

export interface WalkSurface {
  id: string
  /**
   * Return ground height (metres) at world XZ, or null when outside the surface.
   */
  sampleHeight(x: number, z: number): number | null
}

export interface OrientedRampSurfaceParams {
  id: string
  /** World-space point at the low corner of the ramp (start of run, min across). */
  originX: number
  originY: number
  originZ: number
  /** Horizontal unit direction of ascent (height increases along this). */
  alongX: number
  alongZ: number
  /** Horizontal unit direction across the width. */
  acrossX: number
  acrossZ: number
  runLength: number
  width: number
  /** Signed rise along the run (negative = descending ramp). */
  rise: number
  /** Optional inset so capsule edges don't catch railing AABBs. */
  edgeInset?: number
}

/** Continuous ramp from (originY) to (originY + rise) along `along`. */
export function createOrientedRampSurface(
  params: OrientedRampSurfaceParams,
): WalkSurface {
  const inset = params.edgeInset ?? 0.02
  const run = Math.max(params.runLength, 1e-4)
  const width = Math.max(params.width, 1e-4)

  return {
    id: params.id,
    sampleHeight(x: number, z: number): number | null {
      const dx = x - params.originX
      const dz = z - params.originZ
      const along = dx * params.alongX + dz * params.alongZ
      const across = dx * params.acrossX + dz * params.acrossZ

      if (along < -inset || along > run + inset) {
        return null
      }
      if (across < -inset || across > width + inset) {
        return null
      }

      const t = Math.min(Math.max(along, 0), run) / run
      return params.originY + t * params.rise
    },
  }
}

export interface FlatWalkSurfaceParams {
  id: string
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  y: number
}

export function createFlatWalkSurface(params: FlatWalkSurfaceParams): WalkSurface {
  return {
    id: params.id,
    sampleHeight(x: number, z: number): number | null {
      if (x < params.minX || x > params.maxX || z < params.minZ || z > params.maxZ) {
        return null
      }
      return params.y
    },
  }
}

/**
 * Pick the walk height nearest to `preferY` so overlapping stair levels
 * (e.g. upper at 0 and lower at −3.4) do not snap to the wrong floor.
 */
export function sampleNearestWalkHeight(
  surfaces: Iterable<WalkSurface>,
  x: number,
  z: number,
  preferY: number,
): number | null {
  let best: number | null = null
  let bestDist = Infinity
  for (const surface of surfaces) {
    const y = surface.sampleHeight(x, z)
    if (y === null) {
      continue
    }
    const dist = Math.abs(y - preferY)
    if (dist < bestDist) {
      bestDist = dist
      best = y
    }
  }
  return best
}

/** @deprecated Prefer sampleNearestWalkHeight for multi-level stairs. */
export function sampleHighestWalkHeight(
  surfaces: Iterable<WalkSurface>,
  x: number,
  z: number,
): number | null {
  return sampleNearestWalkHeight(surfaces, x, z, Number.POSITIVE_INFINITY)
}

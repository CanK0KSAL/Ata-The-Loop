/**
 * Deterministic L-shaped corridor route for observation-reactive lighting.
 * Cumulative distance runs Arrival A (west) → corner → Descent B (south).
 */
import { Vector3 } from 'three'
import {
  buildCorridorPlan,
  type CorridorPlan,
  type FloorConfig,
} from '../../world/FloorConfig'

export interface CorridorRoute {
  /** Polyline vertices in travel order A → B. */
  points: Vector3[]
  /** Segment lengths between consecutive points. */
  segmentLengths: number[]
  totalLength: number
  plan: CorridorPlan
}

export interface RouteProjection {
  /** Cumulative metres from A toward B. */
  s: number
  /** Horizontal distance from the centreline polyline. */
  lateral: number
  /** True when inside the corridor walk volume (not classrooms). */
  inCorridor: boolean
  segmentIndex: number
}

const scratchA = new Vector3()
const scratchB = new Vector3()
const scratchP = new Vector3()
const scratchAB = new Vector3()
const scratchAP = new Vector3()

export function buildCorridorRoute(config: FloorConfig): CorridorRoute {
  const plan = buildCorridorPlan(config)
  const ewZ = (plan.ewNorthZ + plan.ewSouthZ) / 2
  const nsX = (plan.nsWestX + plan.nsEastX) / 2
  const points = [
    new Vector3(plan.ewMinX + 0.4, 0, ewZ),
    new Vector3(nsX, 0, ewZ),
    new Vector3(nsX, 0, plan.nsSouthZ - 0.4),
  ]
  const segmentLengths: number[] = []
  let total = 0
  for (let i = 0; i < points.length - 1; i += 1) {
    const len = points[i]!.distanceTo(points[i + 1]!)
    segmentLengths.push(len)
    total += len
  }
  return { points, segmentLengths, totalLength: total, plan }
}

export function isInsideCorridorVolume(
  plan: CorridorPlan,
  x: number,
  z: number,
  margin = 0.15,
): boolean {
  const inEw =
    x >= plan.ewMinX - margin &&
    x <= plan.ewMaxX + margin &&
    z >= plan.ewNorthZ - margin &&
    z <= plan.ewSouthZ + margin
  if (inEw) {
    return true
  }
  return (
    x >= plan.nsWestX - margin &&
    x <= plan.nsEastX + margin &&
    z >= plan.nsNorthZ - margin &&
    z <= plan.nsSouthZ + margin
  )
}

/**
 * Project a world XZ point onto the A→B corridor polyline.
 */
export function projectOntoCorridorRoute(
  route: CorridorRoute,
  x: number,
  z: number,
): RouteProjection {
  scratchP.set(x, 0, z)
  let bestDist = Number.POSITIVE_INFINITY
  let bestS = 0
  let bestSeg = 0
  let prefix = 0

  for (let i = 0; i < route.points.length - 1; i += 1) {
    scratchA.copy(route.points[i]!)
    scratchB.copy(route.points[i + 1]!)
    scratchAB.subVectors(scratchB, scratchA)
    const abLenSq = scratchAB.lengthSq()
    let t = 0
    if (abLenSq > 1e-8) {
      scratchAP.subVectors(scratchP, scratchA)
      t = Math.min(1, Math.max(0, scratchAP.dot(scratchAB) / abLenSq))
    }
    const closestX = scratchA.x + scratchAB.x * t
    const closestZ = scratchA.z + scratchAB.z * t
    const dist = Math.hypot(x - closestX, z - closestZ)
    if (dist < bestDist) {
      bestDist = dist
      bestS = prefix + Math.sqrt(abLenSq) * t
      bestSeg = i
    }
    prefix += route.segmentLengths[i]!
  }

  return {
    s: bestS,
    lateral: bestDist,
    inCorridor: isInsideCorridorVolume(route.plan, x, z),
    segmentIndex: bestSeg,
  }
}

/** Clamp route coordinate into [0, totalLength]. */
export function clampRouteS(route: CorridorRoute, s: number): number {
  return Math.min(route.totalLength, Math.max(0, s))
}

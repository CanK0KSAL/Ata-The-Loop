import { Vector3 } from 'three'

/** Max simulation step used to reduce tunnelling at low frame rates. */
export const DEFAULT_MAX_SUBSTEP_SECONDS = 1 / 60

/** Normals with Y above this count as walkable ground (stairs/slopes later). */
export const DEFAULT_GROUND_NORMAL_MIN_Y = 0.5

/** Ignore microscopic penetration noise. */
export const DEFAULT_CONTACT_EPSILON = 1e-4

export interface Aabb {
  minX: number
  minY: number
  minZ: number
  maxX: number
  maxY: number
  maxZ: number
}

export interface CapsuleEndpoints {
  startX: number
  startY: number
  startZ: number
  endX: number
  endY: number
  endZ: number
  radius: number
}

export interface CapsuleAabbHit {
  normalX: number
  normalY: number
  normalZ: number
  depth: number
}

export function computeSubstepCount(
  deltaSeconds: number,
  maxSubstepSeconds: number = DEFAULT_MAX_SUBSTEP_SECONDS,
): number {
  if (deltaSeconds <= 0) {
    return 0
  }

  const safeMax = Math.max(maxSubstepSeconds, 1e-4)
  return Math.max(1, Math.ceil(deltaSeconds / safeMax))
}

export function isGroundNormal(
  normalY: number,
  minY: number = DEFAULT_GROUND_NORMAL_MIN_Y,
): boolean {
  return normalY >= minY
}

/**
 * Removes the velocity component that pushes into a collision normal.
 * Leaves the tangential component so the player slides along walls/floors.
 */
export function slideVelocityAgainstNormal(
  velocity: Vector3,
  normal: Vector3,
): void {
  const into = velocity.dot(normal)
  if (into < 0) {
    velocity.addScaledVector(normal, -into)
  }
}

export function almostZero(value: number, epsilon = DEFAULT_CONTACT_EPSILON): boolean {
  return Math.abs(value) <= epsilon
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Closest point on segment AB to point P, written into out*.
 */
export function closestPointOnSegment(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): { x: number; y: number; z: number; t: number } {
  const abx = bx - ax
  const aby = by - ay
  const abz = bz - az
  const abLenSq = abx * abx + aby * aby + abz * abz

  if (abLenSq <= 1e-12) {
    return { x: ax, y: ay, z: az, t: 0 }
  }

  const t = clamp(
    ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / abLenSq,
    0,
    1,
  )

  return {
    x: ax + abx * t,
    y: ay + aby * t,
    z: az + abz * t,
    t,
  }
}

/**
 * Capsule (vertical or arbitrary segment + radius) vs AABB.
 * Returns the minimum translation vector to separate, or null if disjoint.
 */
export function collideCapsuleAabb(
  capsule: CapsuleEndpoints,
  aabb: Aabb,
  epsilon: number = DEFAULT_CONTACT_EPSILON,
): CapsuleAabbHit | null {
  // Find the point on the capsule segment closest to the AABB by clamping
  // a reasonable probe: use segment midpoint clamped to box, then project
  // back onto the segment, then clamp that point to the box.
  const midX = (capsule.startX + capsule.endX) * 0.5
  const midY = (capsule.startY + capsule.endY) * 0.5
  const midZ = (capsule.startZ + capsule.endZ) * 0.5

  const clampedMidX = clamp(midX, aabb.minX, aabb.maxX)
  const clampedMidY = clamp(midY, aabb.minY, aabb.maxY)
  const clampedMidZ = clamp(midZ, aabb.minZ, aabb.maxZ)

  const onSegment = closestPointOnSegment(
    clampedMidX,
    clampedMidY,
    clampedMidZ,
    capsule.startX,
    capsule.startY,
    capsule.startZ,
    capsule.endX,
    capsule.endY,
    capsule.endZ,
  )

  // Also consider both endpoints for better vertical capsule accuracy.
  const candidates = [
    onSegment,
    { x: capsule.startX, y: capsule.startY, z: capsule.startZ, t: 0 },
    { x: capsule.endX, y: capsule.endY, z: capsule.endZ, t: 1 },
  ]

  let bestHit: CapsuleAabbHit | null = null

  for (const point of candidates) {
    const hit = hitFromCapsulePoint(point.x, point.y, point.z, capsule.radius, aabb, epsilon)
    if (!hit) {
      continue
    }
    if (!bestHit || hit.depth > bestHit.depth) {
      bestHit = hit
    }
  }

  // Inside-box special case: segment point inside AABB ⇒ distance 0 after clamp.
  for (const point of candidates) {
    const inside =
      point.x >= aabb.minX &&
      point.x <= aabb.maxX &&
      point.y >= aabb.minY &&
      point.y <= aabb.maxY &&
      point.z >= aabb.minZ &&
      point.z <= aabb.maxZ

    if (!inside) {
      continue
    }

    const escape = escapeVectorFromAabb(point.x, point.y, point.z, aabb, capsule.radius)
    if (!bestHit || escape.depth > bestHit.depth) {
      bestHit = escape
    }
  }

  return bestHit
}

function hitFromCapsulePoint(
  px: number,
  py: number,
  pz: number,
  radius: number,
  aabb: Aabb,
  epsilon: number,
): CapsuleAabbHit | null {
  const qx = clamp(px, aabb.minX, aabb.maxX)
  const qy = clamp(py, aabb.minY, aabb.maxY)
  const qz = clamp(pz, aabb.minZ, aabb.maxZ)

  let dx = px - qx
  let dy = py - qy
  let dz = pz - qz
  const distSq = dx * dx + dy * dy + dz * dz

  if (distSq > radius * radius) {
    return null
  }

  if (distSq <= epsilon * epsilon) {
    return null
  }

  const dist = Math.sqrt(distSq)
  dx /= dist
  dy /= dist
  dz /= dist

  return {
    normalX: dx,
    normalY: dy,
    normalZ: dz,
    depth: radius - dist,
  }
}

/**
 * When a capsule sphere center is inside an AABB, push out along the shallowest face
 * and add the capsule radius so the body fully clears the solid.
 */
function escapeVectorFromAabb(
  px: number,
  py: number,
  pz: number,
  aabb: Aabb,
  radius: number,
): CapsuleAabbHit {
  const toMinX = px - aabb.minX
  const toMaxX = aabb.maxX - px
  const toMinY = py - aabb.minY
  const toMaxY = aabb.maxY - py
  const toMinZ = pz - aabb.minZ
  const toMaxZ = aabb.maxZ - pz

  const options: CapsuleAabbHit[] = [
    { normalX: -1, normalY: 0, normalZ: 0, depth: toMinX + radius },
    { normalX: 1, normalY: 0, normalZ: 0, depth: toMaxX + radius },
    { normalX: 0, normalY: -1, normalZ: 0, depth: toMinY + radius },
    { normalX: 0, normalY: 1, normalZ: 0, depth: toMaxY + radius },
    { normalX: 0, normalY: 0, normalZ: -1, depth: toMinZ + radius },
    { normalX: 0, normalY: 0, normalZ: 1, depth: toMaxZ + radius },
  ]

  let best = options[0]
  for (let i = 1; i < options.length; i += 1) {
    if (options[i].depth < best.depth) {
      best = options[i]
    }
  }

  return best
}

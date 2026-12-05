/**
 * Pure coordinate-frame mathematics for intentional spatial transitions.
 * No rendering / Three.js scene dependency — unit-testable in isolation.
 */

export interface Vec3 {
  x: number
  y: number
  z: number
}

/** Horizontal orthonormal frame with supporting ground elevation. */
export interface TransitionFrame {
  id: string
  origin: Vec3
  /** Unit horizontal forward (activation approach direction). */
  forward: Vec3
  /** Unit horizontal right. */
  right: Vec3
  /** Supporting floor elevation at the frame origin. */
  groundY: number
  /** Half-width of valid lateral corridor (metres). */
  halfWidth: number
  /** Vertical acceptance band around groundY for feet. */
  verticalTolerance: number
  /**
   * Signed distance along forward from origin where the activation plane sits.
   * Crossing from negative → positive (approaching along forward) is valid.
   */
  planeOffset: number
}

export interface MappedPose {
  feet: Vec3
  yawRadians: number
  pitchRadians: number
  velocity: Vec3
}

export interface CrossingSample {
  previous: Vec3
  current: Vec3
}

function lengthXZ(v: Vec3): number {
  return Math.hypot(v.x, v.z)
}

function normalizeXZ(v: Vec3): Vec3 {
  const len = lengthXZ(v)
  if (len < 1e-8) {
    throw new Error('Degenerate horizontal vector')
  }
  return { x: v.x / len, y: 0, z: v.z / len }
}

function crossY(a: Vec3, b: Vec3): number {
  return a.x * b.z - a.z * b.x
}

export function createTransitionFrame(params: {
  id: string
  origin: Vec3
  forward: Vec3
  groundY: number
  halfWidth: number
  verticalTolerance?: number
  planeOffset?: number
  right?: Vec3
}): TransitionFrame {
  const forward = normalizeXZ(params.forward)
  const right = params.right
    ? normalizeXZ(params.right)
    : normalizeXZ({ x: forward.z, y: 0, z: -forward.x })

  // Ensure right-handed: forward × right should point roughly +Y (in XZ, cross > 0).
  if (crossY(forward, right) < 0) {
    right.x *= -1
    right.z *= -1
  }

  if (Math.abs(forward.x * right.x + forward.z * right.z) > 0.05) {
    throw new Error(`Non-orthogonal transition frame: ${params.id}`)
  }

  return {
    id: params.id,
    origin: { ...params.origin, y: params.groundY },
    forward,
    right,
    groundY: params.groundY,
    halfWidth: params.halfWidth,
    verticalTolerance: params.verticalTolerance ?? 0.55,
    planeOffset: params.planeOffset ?? 0,
  }
}

/** Signed distance to the activation plane (origin + planeOffset * forward). */
export function signedPlaneDistance(frame: TransitionFrame, point: Vec3): number {
  const px = point.x - frame.origin.x
  const pz = point.z - frame.origin.z
  const along =
    px * frame.forward.x + pz * frame.forward.z - frame.planeOffset
  return along
}

export function lateralOffset(frame: TransitionFrame, point: Vec3): number {
  const px = point.x - frame.origin.x
  const pz = point.z - frame.origin.z
  return px * frame.right.x + pz * frame.right.z
}

export function isWithinLateralBounds(
  frame: TransitionFrame,
  point: Vec3,
): boolean {
  return Math.abs(lateralOffset(frame, point)) <= frame.halfWidth
}

export function isWithinVerticalBounds(
  frame: TransitionFrame,
  feetY: number,
): boolean {
  return Math.abs(feetY - frame.groundY) <= frame.verticalTolerance
}

/**
 * Swept segment–plane crossing: previous on approach side (signed < 0),
 * current on or past plane (signed >= 0). Both samples must stay in-bounds.
 */
export function detectForwardCrossing(
  frame: TransitionFrame,
  sample: CrossingSample,
): boolean {
  if (
    !isWithinLateralBounds(frame, sample.previous) ||
    !isWithinLateralBounds(frame, sample.current)
  ) {
    return false
  }
  if (
    !isWithinVerticalBounds(frame, sample.previous.y) ||
    !isWithinVerticalBounds(frame, sample.current.y)
  ) {
    return false
  }

  const d0 = signedPlaneDistance(frame, sample.previous)
  const d1 = signedPlaneDistance(frame, sample.current)
  return d0 < 0 && d1 >= 0
}

/** World feet → frame-local (along, heightAboveGround, across). */
export function worldToLocal(frame: TransitionFrame, feet: Vec3): Vec3 {
  const px = feet.x - frame.origin.x
  const pz = feet.z - frame.origin.z
  return {
    x: px * frame.forward.x + pz * frame.forward.z,
    y: feet.y - frame.groundY,
    z: px * frame.right.x + pz * frame.right.z,
  }
}

export function localToWorld(frame: TransitionFrame, local: Vec3): Vec3 {
  return {
    x:
      frame.origin.x +
      local.x * frame.forward.x +
      local.z * frame.right.x,
    y: frame.groundY + local.y,
    z:
      frame.origin.z +
      local.x * frame.forward.z +
      local.z * frame.right.z,
  }
}

/** Yaw of a horizontal forward vector (Three.js YXZ: 0 faces −Z). */
export function yawFromForward(forward: Vec3): number {
  // Camera looks along −Z when yaw=0; forward world direction of look is
  // (−sin(yaw), 0, −cos(yaw)) in Three.js YXZ.
  return Math.atan2(-forward.x, -forward.z)
}

export function relativeYaw(worldYaw: number, frame: TransitionFrame): number {
  return worldYaw - yawFromForward(frame.forward)
}

export function worldYawFromRelative(
  relative: number,
  frame: TransitionFrame,
): number {
  return relative + yawFromForward(frame.forward)
}

/** Rotate horizontal velocity from source frame basis into destination basis. */
export function mapHorizontalVelocity(
  velocity: Vec3,
  source: TransitionFrame,
  destination: TransitionFrame,
): Vec3 {
  const along =
    velocity.x * source.forward.x + velocity.z * source.forward.z
  const across =
    velocity.x * source.right.x + velocity.z * source.right.z
  return {
    x: along * destination.forward.x + across * destination.right.x,
    y: velocity.y,
    z: along * destination.forward.z + across * destination.right.z,
  }
}

/**
 * Map a player pose from source frame to destination.
 * Preserves lateral offset, relative yaw, pitch, and horizontal speed basis.
 * Ground-relative height is preserved then clamped to a small band.
 */
export function mapPoseAcrossFrames(
  source: TransitionFrame,
  destination: TransitionFrame,
  feet: Vec3,
  yawRadians: number,
  pitchRadians: number,
  velocity: Vec3,
  options: { maxRelativeHeight?: number } = {},
): MappedPose {
  const local = worldToLocal(source, feet)
  const maxH = options.maxRelativeHeight ?? 0.35
  const clampedLocal: Vec3 = {
    x: Math.max(0.05, local.x), // slightly past destination plane
    y: Math.min(Math.max(local.y, 0), maxH),
    z: local.z,
  }
  // Place slightly past the destination plane so we do not immediately re-cross.
  const destLocal: Vec3 = {
    x: destination.planeOffset + Math.max(clampedLocal.x, 0.35),
    y: clampedLocal.y,
    z: clampedLocal.z,
  }

  const mappedFeet = localToWorld(destination, destLocal)
  const relYaw = relativeYaw(yawRadians, source)
  const mappedYaw = worldYawFromRelative(relYaw, destination)
  let mappedVel = mapHorizontalVelocity(velocity, source, destination)
  // If destination is grounded support, kill residual falling speed.
  if (mappedVel.y < 0) {
    mappedVel = { ...mappedVel, y: 0 }
  }

  return {
    feet: mappedFeet,
    yawRadians: mappedYaw,
    pitchRadians,
    velocity: mappedVel,
  }
}

export function horizontalSpeed(velocity: Vec3): number {
  return Math.hypot(velocity.x, velocity.z)
}

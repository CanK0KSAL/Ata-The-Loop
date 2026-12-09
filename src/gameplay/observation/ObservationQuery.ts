/**
 * Reusable camera observation helpers for observation-reactive anomalies.
 * Distinguishes FOV membership, occlusion, and confident unobserved state.
 */
import {
  MathUtils,
  PerspectiveCamera,
  Raycaster,
  Vector3,
  type Camera,
  type Object3D,
} from 'three'

export interface ObservationResult {
  /** At least one sample lies inside an expanded view cone. */
  potentiallyVisible: boolean
  /** At least one sample is in FOV and not occluded. */
  confidentlyVisible: boolean
  /** Every sample is outside a conservative cone or fully occluded. */
  confidentlyUnobserved: boolean
  /** All in-FOV samples are blocked by occluders (or no samples in FOV). */
  occluded: boolean
  /** Distance from camera to the primary sample (usually object center). */
  distance: number
  /** Horizontal half-angle of the widest sample that sits in FOV (radians). */
  maxInFovAngle: number
}

export interface ObservationQueryOptions {
  /** Vertical FOV override (degrees). Defaults to PerspectiveCamera.fov. */
  fovDegrees?: number
  /** Extra degrees added to half-FOV for "potentially visible". */
  potentialPadDegrees?: number
  /**
   * Extra degrees beyond half-FOV required before a sample counts as
   * confidently outside the view (hysteresis against edge flicker).
   */
  unobservedMarginDegrees?: number
  /** Objects that may block line of sight (walls, solid props). */
  occluders?: Object3D[]
  /** Reusable raycaster (avoids per-frame allocation). */
  raycaster?: Raycaster
  /** Near/far for occlusion rays. */
  near?: number
  far?: number
}

const DEFAULT_POTENTIAL_PAD = 6
const DEFAULT_UNOBSERVED_MARGIN = 10

const scratchCamPos = new Vector3()
const scratchForward = new Vector3()
const scratchTo = new Vector3()
const scratchHitPoint = new Vector3()

function verticalHalfFovRad(camera: Camera, fovDegrees?: number): number {
  const fov =
    fovDegrees ??
    (camera instanceof PerspectiveCamera ? camera.fov : 75)
  return MathUtils.degToRad(fov) * 0.5
}

function horizontalHalfFovRad(camera: Camera, fovDegrees?: number): number {
  const vHalf = verticalHalfFovRad(camera, fovDegrees)
  const aspect =
    camera instanceof PerspectiveCamera && camera.aspect > 0
      ? camera.aspect
      : 16 / 9
  return Math.atan(Math.tan(vHalf) * aspect)
}

/**
 * Angle between camera forward and direction to a world point (radians).
 */
export function angleFromCameraForward(
  camera: Camera,
  worldPoint: Vector3,
  outCamPos = scratchCamPos,
  outForward = scratchForward,
  outTo = scratchTo,
): number {
  camera.getWorldPosition(outCamPos)
  camera.getWorldDirection(outForward)
  outTo.subVectors(worldPoint, outCamPos)
  const len = outTo.length()
  if (len < 1e-6) {
    return 0
  }
  outTo.multiplyScalar(1 / len)
  const dot = MathUtils.clamp(outForward.dot(outTo), -1, 1)
  return Math.acos(dot)
}

/**
 * Evaluate whether sample world points are observed by the camera.
 * Conservative: uncertain / partial edge cases prefer postponing movement
 * (confidentlyUnobserved === false when any sample is potentially visible
 * and not proven occluded).
 */
export function evaluateObservation(
  camera: Camera,
  samplePoints: readonly Vector3[],
  options: ObservationQueryOptions = {},
): ObservationResult {
  const potentialPad = MathUtils.degToRad(
    options.potentialPadDegrees ?? DEFAULT_POTENTIAL_PAD,
  )
  const unobservedMargin = MathUtils.degToRad(
    options.unobservedMarginDegrees ?? DEFAULT_UNOBSERVED_MARGIN,
  )
  const hHalf = horizontalHalfFovRad(camera, options.fovDegrees)
  const vHalf = verticalHalfFovRad(camera, options.fovDegrees)
  // Use the larger half-angle so wide aspects do not falsely hide side samples.
  const halfFov = Math.max(hHalf, vHalf)
  const potentialLimit = halfFov + potentialPad
  const unobservedLimit = halfFov + unobservedMargin

  camera.getWorldPosition(scratchCamPos)
  camera.getWorldDirection(scratchForward)

  let potentiallyVisible = false
  let anyInStrictFov = false
  let anyVisibleUnoccluded = false
  let allInFovOccluded = true
  let maxInFovAngle = 0
  let primaryDistance = 0

  const occluders = options.occluders ?? []
  const raycaster = options.raycaster ?? new Raycaster()
  raycaster.near = options.near ?? 0.05
  raycaster.far = options.far ?? 80

  if (samplePoints.length === 0) {
    return {
      potentiallyVisible: false,
      confidentlyVisible: false,
      confidentlyUnobserved: true,
      occluded: true,
      distance: 0,
      maxInFovAngle: 0,
    }
  }

  for (let i = 0; i < samplePoints.length; i += 1) {
    const point = samplePoints[i]!
    scratchTo.subVectors(point, scratchCamPos)
    const distance = scratchTo.length()
    if (i === 0) {
      primaryDistance = distance
    }
    if (distance < 1e-5) {
      potentiallyVisible = true
      anyInStrictFov = true
      anyVisibleUnoccluded = true
      allInFovOccluded = false
      maxInFovAngle = 0
      continue
    }
    scratchTo.multiplyScalar(1 / distance)
    const angle = Math.acos(
      MathUtils.clamp(scratchForward.dot(scratchTo), -1, 1),
    )

    if (angle <= potentialLimit) {
      potentiallyVisible = true
    }

    if (angle > unobservedLimit) {
      continue
    }

    // Inside conservative view volume — check occlusion.
    anyInStrictFov = true
    maxInFovAngle = Math.max(maxInFovAngle, angle)

    let blocked = false
    if (occluders.length > 0) {
      raycaster.set(scratchCamPos, scratchTo)
      raycaster.far = Math.max(distance - 0.08, raycaster.near + 0.01)
      const hits = raycaster.intersectObjects(occluders, false)
      if (hits.length > 0 && hits[0]!.distance < distance - 0.05) {
        blocked = true
      }
    }

    if (blocked) {
      continue
    }
    allInFovOccluded = false
    anyVisibleUnoccluded = true
  }

  const occluded = anyInStrictFov && allInFovOccluded && !anyVisibleUnoccluded
  const confidentlyVisible = anyVisibleUnoccluded
  // Confidently unobserved: entirely outside the expanded view cone,
  // or every in-cone sample is proven structurally occluded.
  const confidentlyUnobserved =
    !potentiallyVisible || (occluded && !anyVisibleUnoccluded)

  return {
    potentiallyVisible,
    confidentlyVisible,
    confidentlyUnobserved,
    occluded,
    distance: primaryDistance,
    maxInFovAngle,
  }
}

/**
 * Sample representative points on an axis-aligned world bounds of a chair-like object.
 * Writes into the provided pool (must have length >= 5).
 */
export function fillChairObservationSamples(
  centerX: number,
  centerY: number,
  centerZ: number,
  halfW: number,
  halfH: number,
  halfD: number,
  yaw: number,
  pool: Vector3[],
): Vector3[] {
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const local: Array<[number, number, number]> = [
    [0, halfH * 0.55, 0], // seat / body center
    [0, halfH * 1.15, -halfD * 0.85], // upper backrest
    [0, halfH * 0.4, halfD * 0.9], // forward seat edge
    [-halfW * 0.85, halfH * 0.7, 0],
    [halfW * 0.85, halfH * 0.7, 0],
  ]
  while (pool.length < local.length) {
    pool.push(new Vector3())
  }
  for (let i = 0; i < local.length; i += 1) {
    const [lx, ly, lz] = local[i]!
    const wx = centerX + lx * cos + lz * sin
    const wz = centerZ - lx * sin + lz * cos
    pool[i]!.set(wx, centerY + ly, wz)
  }
  return pool.slice(0, local.length)
}

/** Test helper: place a camera looking toward a world point. */
export function aimCameraAt(
  camera: PerspectiveCamera,
  from: Vector3,
  target: Vector3,
): void {
  camera.position.copy(from)
  camera.lookAt(target)
  camera.updateMatrixWorld(true)
  void scratchHitPoint
}

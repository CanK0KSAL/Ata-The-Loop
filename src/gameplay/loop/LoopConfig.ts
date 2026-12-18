import { Vector3 } from 'three'
import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import {
  createTransitionFrame,
  type TransitionFrame,
} from './LoopTransition'

export const FORWARD_TRANSITION_ID = 'loop.forward.b_to_a'

export type StairSide = 'A' | 'B'

export interface LoopRouteFrames {
  forwardSource: TransitionFrame
  forwardDestination: TransitionFrame
  descentTurnApproach: Vector3
  arrivalCorridorExit: Vector3
  descentCorridorExit: Vector3
}

export function buildLoopRouteFrames(
  floor: UniversityFloorBuild,
): LoopRouteFrames {
  const descent = floor.staircases.descent
  const arrival = floor.staircases.arrival

  if (!descent.turnSafe) {
    throw new Error('Descent staircase missing turnSafe for loop source')
  }

  const descentOrigin = descent.build.group.position
  const descentYaw = descent.entranceYaw
  const cosD = Math.cos(descentYaw)
  const sinD = Math.sin(descentYaw)

  const sourceForward = { x: cosD, y: 0, z: -sinD }

  const stub = descent.build.config.turnStubLength
  const wellW = descent.build.profile.wellW
  const turnZ =
    descent.build.profile.wellZ1 -
    descent.build.config.farLandingDepth * 0.35
  const localPlaneX = wellW / 2 + stub * 0.55
  const sourceOriginLocal = new Vector3(
    localPlaneX,
    descent.build.farSafeLocal.y,
    turnZ,
  )
  const sourceOrigin = new Vector3(
    descentOrigin.x + sourceOriginLocal.x * cosD + sourceOriginLocal.z * sinD,
    descentOrigin.y + sourceOriginLocal.y,
    descentOrigin.z - sourceOriginLocal.x * sinD + sourceOriginLocal.z * cosD,
  )

  const forwardSource = createTransitionFrame({
    id: 'loop.source.descent.turn',
    origin: { x: sourceOrigin.x, y: sourceOrigin.y, z: sourceOrigin.z },
    forward: sourceForward,
    groundY: descent.farSafe.y,
    halfWidth: Math.min(wellW * 0.4, 0.7),
    verticalTolerance: 0.5,
    planeOffset: 0,
  })

  const arrivalOrigin = arrival.build.group.position
  const arrivalYaw = arrival.entranceYaw
  const cosA = Math.cos(arrivalYaw)
  const sinA = Math.sin(arrivalYaw)

  // Out of A toward corridor = −local Z.
  const destForward = { x: -sinA, y: 0, z: -cosA }

  const destLocal = new Vector3(
    0,
    0,
    arrival.build.config.corridorLandingDepth * 0.4,
  )
  const destOrigin = new Vector3(
    arrivalOrigin.x + destLocal.x * cosA + destLocal.z * sinA,
    arrivalOrigin.y + destLocal.y,
    arrivalOrigin.z - destLocal.x * sinA + destLocal.z * cosA,
  )

  const forwardDestination = createTransitionFrame({
    id: 'loop.dest.arrival.corridor',
    origin: { x: destOrigin.x, y: destOrigin.y, z: destOrigin.z },
    forward: destForward,
    groundY: arrival.corridorSafe.y,
    halfWidth: Math.min(arrival.build.profile.wellW * 0.4, 0.7),
    verticalTolerance: 0.45,
    planeOffset: 0,
  })

  return {
    forwardSource,
    forwardDestination,
    descentTurnApproach: descent.turnSafe.clone(),
    arrivalCorridorExit: arrival.corridorSafe.clone(),
    descentCorridorExit: descent.corridorSafe.clone(),
  }
}

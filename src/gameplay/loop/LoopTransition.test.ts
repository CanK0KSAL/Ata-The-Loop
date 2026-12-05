import { describe, expect, it } from 'vitest'
import {
  createTransitionFrame,
  detectForwardCrossing,
  horizontalSpeed,
  localToWorld,
  mapHorizontalVelocity,
  mapPoseAcrossFrames,
  relativeYaw,
  signedPlaneDistance,
  worldToLocal,
  worldYawFromRelative,
  yawFromForward,
} from './LoopTransition'

describe('LoopTransition mathematics', () => {
  const source = createTransitionFrame({
    id: 'src',
    origin: { x: 10, y: -3.4, z: 20 },
    forward: { x: 1, y: 0, z: 0 },
    groundY: -3.4,
    halfWidth: 0.7,
  })

  const dest = createTransitionFrame({
    id: 'dst',
    origin: { x: -14.5, y: 0, z: 6 },
    forward: { x: 1, y: 0, z: 0 },
    groundY: 0,
    halfWidth: 0.7,
  })

  const rotated90 = createTransitionFrame({
    id: 'rot90',
    origin: { x: 0, y: 0, z: 0 },
    forward: { x: 0, y: 0, z: 1 },
    groundY: 0,
    halfWidth: 1,
  })

  it('round-trips local/world for identical and rotated frames', () => {
    const feet = { x: 10.4, y: -3.35, z: 20.2 }
    const local = worldToLocal(source, feet)
    const back = localToWorld(source, local)
    expect(back.x).toBeCloseTo(feet.x, 5)
    expect(back.y).toBeCloseTo(feet.y, 5)
    expect(back.z).toBeCloseTo(feet.z, 5)

    const local2 = { x: 1, y: 0.1, z: -0.25 }
    const w = localToWorld(rotated90, local2)
    const l = worldToLocal(rotated90, w)
    expect(l.x).toBeCloseTo(local2.x, 5)
    expect(l.z).toBeCloseTo(local2.z, 5)
  })

  it('preserves lateral offset and ground-relative height across elevation change', () => {
    const feet = { x: 10.2, y: -3.3, z: 20.25 }
    const mapped = mapPoseAcrossFrames(
      source,
      dest,
      feet,
      yawFromForward(source.forward),
      0.15,
      { x: 2.4, y: -0.5, z: 0 },
    )
    expect(mapped.feet.y).toBeCloseTo(0.1, 2)
    expect(mapped.pitchRadians).toBeCloseTo(0.15, 5)
    expect(mapped.velocity.y).toBe(0)
    expect(horizontalSpeed(mapped.velocity)).toBeCloseTo(2.4, 3)
  })

  it('maps yaw/velocity through 90° and 180° frame changes', () => {
    const face180 = createTransitionFrame({
      id: 'face180',
      origin: { x: 0, y: 0, z: 0 },
      forward: { x: -1, y: 0, z: 0 },
      groundY: 0,
      halfWidth: 1,
    })

    const yaw = yawFromForward(source.forward)
    const rel = relativeYaw(yaw, source)
    expect(worldYawFromRelative(rel, dest)).toBeCloseTo(yaw, 5)

    const vel = { x: 2, y: 0, z: 0.5 }
    const mapped90 = mapHorizontalVelocity(vel, source, rotated90)
    expect(Math.hypot(mapped90.x, mapped90.z)).toBeCloseTo(
      Math.hypot(vel.x, vel.z),
      5,
    )

    const mapped180 = mapHorizontalVelocity(vel, source, face180)
    expect(mapped180.x).toBeCloseTo(-2, 5)
  })

  it('detects forward crossings and rejects reverse / out-of-bounds', () => {
    expect(
      detectForwardCrossing(source, {
        previous: { x: 9.7, y: -3.4, z: 20 },
        current: { x: 10.1, y: -3.4, z: 20 },
      }),
    ).toBe(true)

    expect(
      detectForwardCrossing(source, {
        previous: { x: 10.2, y: -3.4, z: 20 },
        current: { x: 9.8, y: -3.4, z: 20 },
      }),
    ).toBe(false)

    expect(
      detectForwardCrossing(source, {
        previous: { x: 9.7, y: -3.4, z: 22 },
        current: { x: 10.1, y: -3.4, z: 22 },
      }),
    ).toBe(false)

    // Large timestep still catches the sweep.
    expect(
      detectForwardCrossing(source, {
        previous: { x: 9.2, y: -3.4, z: 20 },
        current: { x: 10.8, y: -3.4, z: 20 },
      }),
    ).toBe(true)

    expect(signedPlaneDistance(source, { x: 9.5, y: -3.4, z: 20 })).toBeLessThan(
      0,
    )
  })
})

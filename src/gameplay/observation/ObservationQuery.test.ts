import { describe, expect, it } from 'vitest'
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three'
import {
  aimCameraAt,
  angleFromCameraForward,
  evaluateObservation,
  fillChairObservationSamples,
} from './ObservationQuery'

describe('ObservationQuery', () => {
  it('detects a point directly ahead as confidently visible', () => {
    const camera = new PerspectiveCamera(75, 16 / 9, 0.1, 100)
    aimCameraAt(camera, new Vector3(0, 1.6, 0), new Vector3(0, 1.0, -5))
    const point = new Vector3(0, 1.0, -5)
    const result = evaluateObservation(camera, [point], { occluders: [] })
    expect(result.confidentlyVisible).toBe(true)
    expect(result.potentiallyVisible).toBe(true)
    expect(result.confidentlyUnobserved).toBe(false)
  })

  it('treats a point behind the camera as confidently unobserved', () => {
    const camera = new PerspectiveCamera(75, 16 / 9, 0.1, 100)
    aimCameraAt(camera, new Vector3(0, 1.6, 0), new Vector3(0, 1.6, -5))
    const behind = new Vector3(0, 1.0, 4)
    const result = evaluateObservation(camera, [behind], { occluders: [] })
    expect(result.confidentlyVisible).toBe(false)
    expect(result.confidentlyUnobserved).toBe(true)
    expect(result.occluded).toBe(false)
  })

  it('marks occluded in-FOV points as unobserved when a wall blocks them', () => {
    const camera = new PerspectiveCamera(75, 16 / 9, 0.1, 100)
    aimCameraAt(camera, new Vector3(0, 1.6, 0), new Vector3(0, 1.0, -8))
    const wall = new Mesh(
      new BoxGeometry(4, 3, 0.2),
      new MeshBasicMaterial(),
    )
    wall.position.set(0, 1.5, -3)
    wall.updateMatrixWorld(true)
    const behindWall = new Vector3(0, 1.0, -8)
    const result = evaluateObservation(camera, [behindWall], {
      occluders: [wall],
    })
    expect(result.potentiallyVisible).toBe(true)
    expect(result.confidentlyVisible).toBe(false)
    expect(result.occluded).toBe(true)
    expect(result.confidentlyUnobserved).toBe(true)
  })

  it('fillChairObservationSamples returns five grounded world points', () => {
    const pool = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()]
    const samples = fillChairObservationSamples(1, 0, 2, 0.23, 0.45, 0.24, 0, pool)
    expect(samples).toHaveLength(5)
    expect(samples[0]!.x).toBeCloseTo(1, 5)
    expect(samples[0]!.z).toBeCloseTo(2, 5)
  })

  it('angleFromCameraForward is ~0 when looking at the target', () => {
    const camera = new PerspectiveCamera(75, 16 / 9, 0.1, 100)
    const target = new Vector3(3, 1.6, 0)
    aimCameraAt(camera, new Vector3(0, 1.6, 0), target)
    expect(angleFromCameraForward(camera, target)).toBeLessThan(0.05)
  })
})

import { describe, expect, it } from 'vitest'
import {
  approachVelocity,
  clearKeyState,
  createEmptyKeyState,
  clampToRoomBounds,
  displacementForFrame,
  normalizePlanarInput,
  planarInputFromKeys,
  selectLocomotionSpeed,
  shouldSprint,
} from './movementMath'

describe('normalizePlanarInput', () => {
  it('leaves single-axis input unchanged', () => {
    expect(normalizePlanarInput({ forward: 1, right: 0 })).toEqual({
      forward: 1,
      right: 0,
    })
    expect(normalizePlanarInput({ forward: 0, right: -1 })).toEqual({
      forward: 0,
      right: -1,
    })
  })

  it('normalizes diagonal input to unit length', () => {
    const diagonal = normalizePlanarInput({ forward: 1, right: 1 })
    const length = Math.hypot(diagonal.forward, diagonal.right)

    expect(length).toBeCloseTo(1, 8)
    expect(diagonal.forward).toBeCloseTo(Math.SQRT1_2, 8)
    expect(diagonal.right).toBeCloseTo(Math.SQRT1_2, 8)
  })
})

describe('selectLocomotionSpeed', () => {
  it('uses walk speed when not sprinting', () => {
    expect(selectLocomotionSpeed(false, 2.4, 4.2)).toBe(2.4)
  })

  it('uses sprint speed when sprinting', () => {
    expect(selectLocomotionSpeed(true, 2.4, 4.2)).toBe(4.2)
  })
})

describe('shouldSprint', () => {
  it('requires both sprint modifier and movement', () => {
    const idleSprint = createEmptyKeyState()
    idleSprint.sprint = true
    expect(shouldSprint(idleSprint)).toBe(false)

    const walking = createEmptyKeyState()
    walking.forward = true
    expect(shouldSprint(walking)).toBe(false)

    const sprinting = createEmptyKeyState()
    sprinting.forward = true
    sprinting.sprint = true
    expect(shouldSprint(sprinting)).toBe(true)
  })
})

describe('frame-rate-independent movement', () => {
  it('scales displacement by delta time', () => {
    expect(displacementForFrame(2.4, 1)).toBeCloseTo(2.4, 8)
    expect(displacementForFrame(2.4, 0.5)).toBeCloseTo(1.2, 8)
    expect(displacementForFrame(2.4, 1 / 60)).toBeCloseTo(2.4 / 60, 8)
  })

  it('approaches target velocity consistently across frame sizes', () => {
    const acceleration = 14
    const deceleration = 22

    let fine = 0
    for (let i = 0; i < 60; i += 1) {
      fine = approachVelocity(fine, 2.4, acceleration, deceleration, 1 / 60)
    }

    let coarse = 0
    for (let i = 0; i < 12; i += 1) {
      coarse = approachVelocity(coarse, 2.4, acceleration, deceleration, 1 / 12)
    }

    expect(fine).toBeCloseTo(2.4, 5)
    expect(coarse).toBeCloseTo(2.4, 5)
    expect(Math.abs(fine - coarse)).toBeLessThan(0.05)
  })

  it('decelerates to zero when target is cleared', () => {
    let velocity = 2.4
    for (let i = 0; i < 30; i += 1) {
      velocity = approachVelocity(velocity, 0, 14, 22, 1 / 60)
    }

    expect(velocity).toBeLessThan(0.05)
  })
})

describe('input reset behaviour', () => {
  it('clears every locomotion key', () => {
    const keys = createEmptyKeyState()
    keys.forward = true
    keys.backward = true
    keys.left = true
    keys.right = true
    keys.sprint = true

    clearKeyState(keys)

    expect(keys).toEqual(createEmptyKeyState())
  })

  it('maps cleared keys to a zero planar input', () => {
    const keys = createEmptyKeyState()
    keys.forward = true
    keys.right = true
    clearKeyState(keys)

    expect(planarInputFromKeys(keys)).toEqual({ forward: 0, right: 0 })
  })
})

describe('clampToRoomBounds', () => {
  it('keeps positions inside the temporary inset bounds', () => {
    expect(clampToRoomBounds(100, -100, 8, 8, 0.5)).toEqual({ x: 7.5, z: -7.5 })
    expect(clampToRoomBounds(1, 2, 8, 8, 0.5)).toEqual({ x: 1, z: 2 })
  })
})

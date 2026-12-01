export interface PlanarInput {
  forward: number
  right: number
}

export interface MovementKeyState {
  forward: boolean
  backward: boolean
  left: boolean
  right: boolean
  sprint: boolean
}

export function createEmptyKeyState(): MovementKeyState {
  return {
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
  }
}

/** Clears all pressed locomotion keys to avoid stuck movement. */
export function clearKeyState(state: MovementKeyState): void {
  state.forward = false
  state.backward = false
  state.left = false
  state.right = false
  state.sprint = false
}

/**
 * Builds a camera-relative planar input vector from key state.
 * Forward/back map to Z, strafe to X. Values are typically -1..1 before normalize.
 */
export function planarInputFromKeys(keys: MovementKeyState): PlanarInput {
  return {
    forward: Number(keys.forward) - Number(keys.backward),
    right: Number(keys.right) - Number(keys.left),
  }
}

/**
 * Normalizes diagonal input so combined WASD never exceeds unit length.
 * Axis-aligned input is left unchanged.
 */
export function normalizePlanarInput(input: PlanarInput): PlanarInput {
  const length = Math.hypot(input.forward, input.right)

  if (length > 1) {
    return {
      forward: input.forward / length,
      right: input.right / length,
    }
  }

  return { forward: input.forward, right: input.right }
}

export function selectLocomotionSpeed(
  isSprinting: boolean,
  walkSpeed: number,
  sprintSpeed: number,
): number {
  return isSprinting ? sprintSpeed : walkSpeed
}

/**
 * Whether sprint should apply: Shift held and the player is actually moving.
 */
export function shouldSprint(keys: MovementKeyState): boolean {
  if (!keys.sprint) {
    return false
  }

  return keys.forward || keys.backward || keys.left || keys.right
}

/**
 * Frame-rate-independent approach toward a target scalar velocity.
 * Uses acceleration while there is a target, deceleration when target is zero.
 */
export function approachVelocity(
  current: number,
  target: number,
  acceleration: number,
  deceleration: number,
  deltaSeconds: number,
): number {
  if (deltaSeconds <= 0) {
    return current
  }

  const rate = target === 0 ? deceleration : acceleration
  const maxDelta = rate * deltaSeconds
  const delta = target - current

  if (Math.abs(delta) <= maxDelta) {
    return target
  }

  return current + Math.sign(delta) * maxDelta
}

/** Distance traveled along one axis this frame. */
export function displacementForFrame(
  velocity: number,
  deltaSeconds: number,
): number {
  return velocity * Math.max(deltaSeconds, 0)
}

/**
 * Soft temporary room bounds for Phase 1.2 testing.
 * Not the permanent collision system.
 */
export function clampToRoomBounds(
  x: number,
  z: number,
  halfWidth: number,
  halfDepth: number,
  inset: number,
): { x: number; z: number } {
  const maxX = Math.max(halfWidth - inset, 0)
  const maxZ = Math.max(halfDepth - inset, 0)

  return {
    x: Math.min(maxX, Math.max(-maxX, x)),
    z: Math.min(maxZ, Math.max(-maxZ, z)),
  }
}

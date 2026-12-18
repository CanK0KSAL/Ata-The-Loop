/**
 * Straight enclosed staircase configuration + shared geometry profile (Phase 1.6.3).
 */

export type StaircaseRole = 'arrival' | 'descent'
export type StairAccessMode = 'prologue' | 'loop' | 'sealed' | 'dev'
export type StairCorridorAttach = 'corridor-at-bottom' | 'corridor-at-top'

export interface StaircaseConfig {
  idPrefix: string
  role: StaircaseRole
  corridorAttach: StairCorridorAttach
  clearWidth: number
  totalRise: number
  riserCount: number
  riserHeight: number
  treadDepth: number
  corridorLandingDepth: number
  farLandingDepth: number
  turnStubLength: number
  /** Clear opening width into the turn stub from the side wall. */
  turnOpeningWidth: number
  turnOpeningHeight: number
  railingHeight: number
  wallThickness: number
  openingWidth: number
  openingHeight: number
  /** Door leaf size when a fire door is installed (must fit opening + infill). */
  fireDoorWidth: number
  fireDoorHeight: number
  headroom: number
}

export const DEFAULT_STAIRCASE_CONFIG: Readonly<StaircaseConfig> = {
  idPrefix: 'staircase',
  role: 'descent',
  corridorAttach: 'corridor-at-top',
  clearWidth: 1.8,
  totalRise: 3.4,
  riserCount: 20,
  riserHeight: 0.17,
  treadDepth: 0.28,
  corridorLandingDepth: 1.8,
  farLandingDepth: 1.8,
  turnStubLength: 2.2,
  turnOpeningWidth: 1.2,
  turnOpeningHeight: 2.2,
  railingHeight: 0.92,
  wallThickness: 0.18,
  openingWidth: 1.8,
  openingHeight: 2.4,
  fireDoorWidth: 1.1,
  fireDoorHeight: 2.15,
  headroom: 2.5,
}

export function mergeStaircaseConfig(
  overrides: Partial<StaircaseConfig> = {},
): StaircaseConfig {
  const role = overrides.role ?? DEFAULT_STAIRCASE_CONFIG.role
  const roleDefaults: Partial<StaircaseConfig> =
    role === 'arrival'
      ? { corridorAttach: 'corridor-at-bottom' }
      : { corridorAttach: 'corridor-at-top' }

  const merged: StaircaseConfig = {
    ...DEFAULT_STAIRCASE_CONFIG,
    ...roleDefaults,
    ...overrides,
    role,
  }

  if (overrides.riserHeight !== undefined || overrides.riserCount !== undefined) {
    merged.totalRise = merged.riserCount * merged.riserHeight
  } else if (overrides.totalRise !== undefined) {
    merged.riserHeight = merged.totalRise / merged.riserCount
  }

  if (overrides.corridorAttach === undefined && overrides.role !== undefined) {
    merged.corridorAttach =
      role === 'arrival' ? 'corridor-at-bottom' : 'corridor-at-top'
  }

  return merged
}

export function flightRunLength(config: StaircaseConfig): number {
  return config.riserCount * config.treadDepth
}

export function wellInteriorDepth(config: StaircaseConfig): number {
  return (
    config.corridorLandingDepth +
    flightRunLength(config) +
    config.farLandingDepth
  )
}

export function wellInteriorWidth(config: StaircaseConfig): number {
  return config.clearWidth
}

/** One step in the shared staircase profile. */
export interface StairStepProfile {
  index: number
  /** Local Z of the tread centre. */
  zCenter: number
  /** Local Z of the riser face (start of this tread). */
  zRiser: number
  /** Top elevation of this tread. */
  yTop: number
  /** Elevation at the bottom of this riser. */
  yBottom: number
}

/**
 * Single source of truth for staircase geometry.
 * All visible meshes, walk surfaces, supports, and samples derive from this.
 */
export interface StaircaseProfile {
  config: StaircaseConfig
  descending: boolean
  corridorY: number
  farY: number
  flightZ0: number
  farZ0: number
  wellZ1: number
  wellW: number
  run: number
  riseSigned: number
  steps: StairStepProfile[]
  /** Along +Z from corridor toward far: elevation samples at tread tops. */
  alongFlightSamples: Array<{ x: number; y: number; z: number }>
}

export function buildStaircaseProfile(config: StaircaseConfig): StaircaseProfile {
  const descending = config.corridorAttach === 'corridor-at-top'
  const corridorY = 0
  const farY = descending ? -config.totalRise : config.totalRise
  const run = flightRunLength(config)
  const flightZ0 = config.corridorLandingDepth
  const farZ0 = flightZ0 + run
  const wellZ1 = farZ0 + config.farLandingDepth
  const wellW = wellInteriorWidth(config)
  const riseSigned = farY - corridorY

  const steps: StairStepProfile[] = []
  const alongFlightSamples: Array<{ x: number; y: number; z: number }> = []

  for (let i = 0; i < config.riserCount; i += 1) {
    const yBottom = corridorY + riseSigned * (i / config.riserCount)
    const yTop = corridorY + riseSigned * ((i + 1) / config.riserCount)
    const zRiser = flightZ0 + i * config.treadDepth
    const zCenter = flightZ0 + (i + 0.5) * config.treadDepth
    steps.push({ index: i, zCenter, zRiser, yTop, yBottom })
    alongFlightSamples.push({ x: 0, y: yTop, z: zCenter })
  }

  return {
    config,
    descending,
    corridorY,
    farY,
    flightZ0,
    farZ0,
    wellZ1,
    wellW,
    run,
    riseSigned,
    steps,
    alongFlightSamples,
  }
}

export interface StaircaseTransitionAnchors {
  arrivalAnchor: {
    id: string
    position: { x: number; y: number; z: number }
    yaw: number
  }
  safeSpawn: {
    id: string
    position: { x: number; y: number; z: number }
    yaw: number
  }
  returnDecision: { id: string; position: { x: number; y: number; z: number } }
  forwardDecision: { id: string; position: { x: number; y: number; z: number } }
  hiddenTransition: {
    id: string
    position: { x: number; y: number; z: number }
    forward: { x: number; y: number; z: number }
    frame: {
      along: { x: number; y: number; z: number }
      across: { x: number; y: number; z: number }
      up: { x: number; y: number; z: number }
    }
  }
}

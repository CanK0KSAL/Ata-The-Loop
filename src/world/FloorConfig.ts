import type { LightingProfileId } from './lighting/LightingProfiles'
import {
  DEFAULT_CLASSROOM_CONFIG,
  type ClassroomConfig,
} from './ClassroomConfig'
import type { StairAccessMode } from './architecture/StaircaseConfig'

/**
 * Configurable prototype university floor (Phase 1.5 / 1.5.1 / 1.6).
 * Dimensions are metres.
 */
export interface FloorConfig {
  floorLabel: string
  floorName: string
  ceilingHeight: number
  /** Storey height used by staircases (floor slab to floor slab). */
  floorToFloorRise: number
  wallThickness: number
  /** Clear interior corridor width (metres). Target 3.2–3.6. */
  corridorWidth: number
  /** Design target for main centreline walking length. */
  targetCorridorWalkLength: number
  lightingProfile: LightingProfileId
  doorWidth: number
  doorHeight: number
  doorInteractDistance: number
  /**
   * Staircase entrance access:
   * - prologue: arrival fire door locked; descent open (initial awakening)
   * - loop: scripted arrival through A
   * - sealed: A locked after safe exit
   * - dev: both unlocked for inspection
   */
  stairAccessMode: StairAccessMode
  startClassroom: Partial<ClassroomConfig>
  secondClassroom: Partial<ClassroomConfig>
}

export const DEFAULT_FLOOR_CONFIG: Readonly<FloorConfig> = {
  floorLabel: '8',
  floorName: 'Floor 8',
  ceilingHeight: 3.1,
  floorToFloorRise: 3.4,
  wallThickness: 0.18,
  corridorWidth: 3.4,
  targetCorridorWalkLength: 30,
  lightingProfile: 'NORMAL',
  doorWidth: 1.0,
  doorHeight: 2.1,
  doorInteractDistance: 2.25,
  stairAccessMode: 'prologue',
  startClassroom: {
    roomNumber: 'ATA-204',
    vestibuleDepth: 0,
    vestibuleWidth: 0,
  },
  secondClassroom: {
    // Keep narrow enough that the room body does not intersect the NS quiet wing.
    width: 6.4,
    length: 8,
    height: 3.1,
    roomNumber: 'ATA-206',
    studentRows: 3,
    desksPerRow: 4,
    aisleWidth: 1.3,
    deskWidth: 1.1,
    deskDepth: 0.6,
    windowCount: 0,
    vestibuleDepth: 0,
    vestibuleWidth: 0,
    spawnFeetX: 0,
    spawnFeetY: 0,
    spawnFeetZ: 0,
    spawnYawRadians: 0,
  },
}

export function mergeFloorConfig(
  overrides: Partial<FloorConfig> = {},
): FloorConfig {
  return {
    ...DEFAULT_FLOOR_CONFIG,
    ...overrides,
    startClassroom: {
      ...DEFAULT_FLOOR_CONFIG.startClassroom,
      ...overrides.startClassroom,
    },
    secondClassroom: {
      ...DEFAULT_FLOOR_CONFIG.secondClassroom,
      ...overrides.secondClassroom,
    },
  }
}

/**
 * World-space corridor plan (classroom origin = start room centre).
 *
 * Layout (Phase 1.5.1):
 * - Long EW main hallway south of ATA-204
 * - One south-going quiet wing at the east end (LOS break)
 * - West stair (arrival) + south stair (descent)
 * - ATA-206 on the south wall of the main hallway
 */
export interface CorridorPlan {
  ewNorthZ: number
  ewSouthZ: number
  ewMinX: number
  ewMaxX: number
  nsWestX: number
  nsEastX: number
  nsNorthZ: number
  nsSouthZ: number
  westStairX: number
  eastStairZ: number
  /** Clear width of staircase openings cut into terminal walls. */
  stairOpeningWidth: number
  stairOpeningHeight: number
  secondClassroomDoorX: number
  /** Named section ranges along the main EW centreline (for landmarks / tests). */
  sections: {
    waitingMinX: number
    waitingMaxX: number
    classroomMinX: number
    classroomMaxX: number
  }
}

export function buildCorridorPlan(config: FloorConfig): CorridorPlan {
  const halfL = DEFAULT_CLASSROOM_CONFIG.length / 2
  const t = config.wallThickness
  const cw = config.corridorWidth

  const ewNorthZ = halfL + t
  const ewSouthZ = ewNorthZ + cw

  // ~14 m west of door + ~10 m east to corner ≈ 24 m EW, plus ~10 m NS ≈ 30–32 m total.
  const ewMinX = -14
  const ewMaxX = 10

  const nsWestX = ewMaxX - cw
  const nsEastX = ewMaxX
  const nsNorthZ = ewSouthZ
  // Short quiet-wing stub — stairs sit at the terminal, not down a long side passage.
  const nsSouthZ = ewSouthZ + 4.0

  // Door must sit west of the NS wing so ATA-206 does not intersect it.
  // halfWidth≈3.2 → doorX + 3.2 < nsWestX (6.6).
  const secondClassroomDoorX = 2.8

  return {
    ewNorthZ,
    ewSouthZ,
    ewMinX,
    ewMaxX,
    nsWestX,
    nsEastX,
    nsNorthZ,
    nsSouthZ,
    westStairX: ewMinX,
    eastStairZ: nsSouthZ,
    // Match straight stair clear width (+ small frame allowance).
    stairOpeningWidth: 1.9,
    stairOpeningHeight: 2.4,
    secondClassroomDoorX,
    sections: {
      waitingMinX: -11.5,
      waitingMaxX: -4.5,
      classroomMinX: -2.5,
      classroomMaxX: 7.5,
    },
  }
}

/** Approximate centreline walk length for the default plan. */
export function estimateCorridorWalkLength(plan: CorridorPlan): number {
  const ew = plan.ewMaxX - plan.ewMinX
  const ns = plan.nsSouthZ - plan.nsNorthZ
  return ew + ns
}

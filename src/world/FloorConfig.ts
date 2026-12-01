import type { LightingProfileId } from './lighting/LightingProfiles'
import {
  DEFAULT_CLASSROOM_CONFIG,
  type ClassroomConfig,
} from './ClassroomConfig'

/**
 * Configurable prototype university floor (Phase 1.5).
 * Dimensions are metres. Layout supports future loop / anomaly hooks
 * without implementing those systems yet.
 */
export interface FloorConfig {
  /** Display label on the floor indicator (e.g. "8"). */
  floorLabel: string
  /** Narrative floor name for future UI. */
  floorName: string
  ceilingHeight: number
  wallThickness: number
  corridorWidth: number
  /**
   * Approximate centreline walking length of the main corridor route (metres).
   * Used as a design target; geometry is built from segment specs below.
   */
  targetCorridorWalkLength: number
  /** Active lighting profile for this build. */
  lightingProfile: LightingProfileId
  doorWidth: number
  doorHeight: number
  doorInteractDistance: number
  /** Start computer classroom overrides (merged onto defaults). */
  startClassroom: Partial<ClassroomConfig>
  /** Second accessible classroom overrides. */
  secondClassroom: Partial<ClassroomConfig>
}

export const DEFAULT_FLOOR_CONFIG: Readonly<FloorConfig> = {
  floorLabel: '8',
  floorName: 'Floor 8',
  ceilingHeight: DEFAULT_CLASSROOM_CONFIG.height,
  wallThickness: 0.18,
  corridorWidth: 2.6,
  targetCorridorWalkLength: 24,
  lightingProfile: 'NORMAL',
  doorWidth: 1.0,
  doorHeight: 2.1,
  doorInteractDistance: 2.25,
  startClassroom: {
    roomNumber: 'ATA-204',
    vestibuleDepth: 0,
    vestibuleWidth: 0,
  },
  secondClassroom: {
    width: 7,
    length: 8,
    height: DEFAULT_CLASSROOM_CONFIG.height,
    roomNumber: 'ATA-206',
    studentRows: 3,
    desksPerRow: 4,
    aisleWidth: 1.3,
    deskWidth: 1.1,
    deskDepth: 0.6,
    windowCount: 3,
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
 * World-space corridor segment plan (classroom origin = start room centre).
 * Classroom door sits at (0, halfL≈5). Corridor attaches flush on +Z.
 */
export interface CorridorPlan {
  /** North interior face of the east–west wing (flush with classroom south exterior). */
  ewNorthZ: number
  ewSouthZ: number
  ewMinX: number
  ewMaxX: number
  /** South-going wing after the bend (LOS break). */
  nsWestX: number
  nsEastX: number
  nsNorthZ: number
  nsSouthZ: number
  westStairX: number
  eastStairZ: number
  secondClassroomOrigin: { x: number; y: number; z: number }
  /** Yaw of second classroom group (radians). Door faces into corridor. */
  secondClassroomYaw: number
}

export function buildCorridorPlan(config: FloorConfig): CorridorPlan {
  const halfL = (DEFAULT_CLASSROOM_CONFIG.length) / 2
  const t = config.wallThickness
  const cw = config.corridorWidth

  const ewNorthZ = halfL + t
  const ewSouthZ = ewNorthZ + cw
  const ewMinX = -11
  const ewMaxX = 5.2

  const nsWestX = ewMaxX - cw
  const nsEastX = ewMaxX
  const nsNorthZ = ewSouthZ
  const nsSouthZ = ewSouthZ + 9.2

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
    // Second classroom south of EW wing, east of junction, door on its north wall.
    secondClassroomOrigin: {
      x: 9.2,
      y: 0,
      z: ewSouthZ + 4.2,
    },
    secondClassroomYaw: 0,
  }
}

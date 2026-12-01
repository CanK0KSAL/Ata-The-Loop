/**
 * Configurable prototype layout for the Phase 1.4 computer classroom.
 * Dimensions are metres. This is NOT an exact ATA reconstruction —
 * values can be tuned later without rewriting builders.
 */
export interface ClassroomConfig {
  /** Interior clear width (X), metres. */
  width: number
  /** Interior clear length (Z), metres. */
  length: number
  /** Interior clear height (Y), metres. */
  height: number
  wallThickness: number
  doorWidth: number
  doorHeight: number
  /** Exterior wall that hosts the exit door: +Z side. */
  doorWall: 'south'
  windowCount: number
  windowWidth: number
  windowHeight: number
  windowSillHeight: number
  /** Vestibule / temporary landing beyond the door. */
  vestibuleDepth: number
  vestibuleWidth: number
  /** Student desk footprint. */
  deskWidth: number
  deskDepth: number
  deskHeight: number
  /** Rows of student desks (along Z toward whiteboard). */
  studentRows: number
  /** Desks per row (split by centre aisle). */
  desksPerRow: number
  aisleWidth: number
  /** Classroom number shown on the sign. */
  roomNumber: string
  /** Wall clock display. */
  clockHours: number
  clockMinutes: number
  /**
   * Player spawn feet position (metres, classroom origin).
   * Defaults place the capsule in the centre aisle near the first student row,
   * clear of desks/chairs and away from the south exit.
   */
  spawnFeetX: number
  spawnFeetY: number
  spawnFeetZ: number
  /**
   * Initial camera yaw in radians (YXZ order).
   * `0` looks toward −Z (instructor / whiteboard).
   * `Math.PI` looks toward +Z (exit door).
   */
  spawnYawRadians: number
  /** Max eye-to-door distance for E interact / prompts. */
  doorInteractDistance: number
}

export const DEFAULT_CLASSROOM_CONFIG: Readonly<ClassroomConfig> = {
  width: 8,
  length: 10,
  height: 3.1,
  wallThickness: 0.18,
  doorWidth: 1.0,
  doorHeight: 2.1,
  doorWall: 'south',
  windowCount: 4,
  windowWidth: 1.35,
  windowHeight: 1.45,
  windowSillHeight: 0.95,
  vestibuleDepth: 2.4,
  vestibuleWidth: 3.2,
  deskWidth: 1.2,
  deskDepth: 0.65,
  deskHeight: 0.75,
  studentRows: 3,
  desksPerRow: 4,
  aisleWidth: 1.4,
  roomNumber: 'ATA-204',
  clockHours: 23,
  clockMinutes: 47,
  // First row ≈ z = -0.8; aisle centre, slightly south of the row, clear of chairs.
  spawnFeetX: 0,
  spawnFeetY: 0,
  spawnFeetZ: 0.25,
  spawnYawRadians: 0,
  doorInteractDistance: 2.25,
}

export function mergeClassroomConfig(
  overrides: Partial<ClassroomConfig> = {},
): ClassroomConfig {
  return { ...DEFAULT_CLASSROOM_CONFIG, ...overrides }
}

/** Half extents of the interior volume (excluding wall thickness). */
export function classroomHalfExtents(config: ClassroomConfig): {
  halfW: number
  halfL: number
} {
  return {
    halfW: config.width / 2,
    halfL: config.length / 2,
  }
}

/** Z of the first student desk row (matches ClassroomBuilder layout). */
export function classroomFirstRowZ(config: ClassroomConfig): number {
  const { halfL } = classroomHalfExtents(config)
  return -halfL + 4.2
}

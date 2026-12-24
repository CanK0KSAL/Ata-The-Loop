import { Vector3 } from 'three'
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
  targetCorridorWalkLength: 43.8,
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

export interface HallRect {
  x0: number; x1: number; z0: number; z1: number
}
export type Zone = 'waiting' | 'link' | 'ew' | 'ns'
export type Hall = HallRect & { name: Zone }
export interface ArchiveAnchor {
  id: string; label: string; x: number; z: number; east: boolean
}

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
  stairOpeningWidth: number
  stairOpeningHeight: number
  secondClassroomDoorX: number
  waiting: Hall
  link: Hall
  halls: Hall[]
  route: Vector3[]
  archives: ArchiveAnchor[]
  office: HallRect & { doorZ: number }
  watcher: Array<{ x: number; z: number; yaw: number; label: string }>
}

export function buildCorridorPlan(config: FloorConfig): CorridorPlan {
  const t = config.wallThickness
  const ewNorthZ = (config.startClassroom.length ?? DEFAULT_CLASSROOM_CONFIG.length) / 2 + t
  const ewSouthZ = ewNorthZ + config.corridorWidth
  const mid = (ewNorthZ + ewSouthZ) / 2
  const secondClassroomDoorX = 2.8
  const nsWestX = secondClassroomDoorX + (config.secondClassroom.width ?? 6.4) / 2 + 0.6
  const nsEastX = nsWestX + 3.4
  const nsSouthZ = ewSouthZ + 11.7
  const bendX = (nsWestX + nsEastX) / 2
  const linkX = -7.35
  const arrivalZ = mid - 5.7
  const waiting: Hall = { name: 'waiting', x0: -16.4, x1: linkX + 1.4, z0: arrivalZ - 2.2, z1: arrivalZ + 2.2 }
  const link: Hall = { name: 'link', x0: linkX - 1.4, x1: waiting.x1, z0: waiting.z1, z1: ewNorthZ }
  const ew: Hall = { name: 'ew', x0: link.x0, x1: nsEastX, z0: ewNorthZ, z1: ewSouthZ }
  const ns: Hall = { name: 'ns', x0: nsWestX, x1: nsEastX, z0: ewSouthZ, z1: nsSouthZ }
  const route = [
    new Vector3(waiting.x0, 0, arrivalZ), new Vector3(linkX, 0, arrivalZ),
    new Vector3(linkX, 0, mid), new Vector3(bendX, 0, mid), new Vector3(bendX, 0, nsSouthZ),
  ]
  const archives: ArchiveAnchor[] = [
    { id: 'room.locked.01', label: '208', x: linkX - 2.85, z: waiting.z0, east: false },
    { id: 'room.locked.02', label: '210', x: nsEastX, z: ns.z0 + 1.15, east: true },
    { id: 'room.locked.03', label: '212', x: nsEastX, z: ns.z0 + 3.5, east: true },
  ]
  const office = { x0: nsEastX + t, x1: nsEastX + t + 3.85,
    z0: ns.z0 + 4.7, z1: ns.z0 + 8.5, doorZ: ns.z0 + 5.75 }
  return {
    ewNorthZ, ewSouthZ, ewMinX: ew.x0, ewMaxX: ew.x1, nsWestX, nsEastX,
    nsNorthZ: ns.z0, nsSouthZ, westStairX: waiting.x0, eastStairZ: nsSouthZ,
    stairOpeningWidth: 1.9, stairOpeningHeight: 2.4, secondClassroomDoorX,
    waiting, link, halls: [waiting, link, ew, ns], route, archives, office,
    watcher: [
      { x: secondClassroomDoorX - 4.3, z: mid, yaw: 0, label: 'classroom-section-center' },
      { x: link.x1 + 2.35, z: mid + 0.35, yaw: Math.PI, label: 'classroom-section-west' },
      { x: secondClassroomDoorX + 1.8, z: mid - 0.25, yaw: 0, label: 'east-of-ata206' },
    ],
  }
}

export function estimateCorridorWalkLength(plan: CorridorPlan): number {
  return plan.route.slice(1).reduce((sum, point, i) => sum + point.distanceTo(plan.route[i]), 0)
}

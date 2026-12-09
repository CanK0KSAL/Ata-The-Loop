/**
 * Data-driven cumulative environmental decay details (Phase 2.2.2).
 * Each entry activates at minDecay and stays active at higher decay.
 */
import type { DetailTextureKind } from './DetailTextures'
import type { CorridorPlan } from '../FloorConfig'

export type DetailMeshKind = 'plane' | 'box' | 'ceilingPanel'

export interface EnvironmentalDetailSpec {
  id: string
  /** Activate when applied decay >= this value (inclusive). */
  minDecay: number
  /** Artistic stage label for diagnostics. */
  stage: 7 | 6 | 5 | 4 | 3 | 2 | 1
  kind: DetailMeshKind
  texture: DetailTextureKind
  x: number
  y: number
  z: number
  rotX?: number
  rotY?: number
  rotZ?: number
  w: number
  h: number
  /** Box depth when kind === 'box'. */
  d?: number
  /** Base opacity at activation (scales up slightly with further decay). */
  opacity: number
  color?: number
}

/** Build deterministic corridor/classroom/stair detail placements from the floor plan. */
export function buildEnvironmentalDetailCatalog(
  plan: CorridorPlan,
  ceilingHeight: number,
): EnvironmentalDetailSpec[] {
  const {
    ewNorthZ,
    ewSouthZ,
    ewMinX,
    ewMaxX,
    nsWestX,
    nsEastX,
    nsNorthZ,
    nsSouthZ,
    secondClassroomDoorX,
    sections,
  } = plan
  const ewMidZ = (ewNorthZ + ewSouthZ) * 0.5
  const nsMidX = (nsWestX + nsEastX) * 0.5
  const specs: EnvironmentalDetailSpec[] = []

  const add = (spec: EnvironmentalDetailSpec) => {
    specs.push(spec)
  }

  // --- Floor 7 WEAR (0.15): baseboard dirt, door scuffs, floor marks ---
  add({
    id: 'env.corridor.baseboard.dirt.01',
    minDecay: 0.15,
    stage: 7,
    kind: 'plane',
    texture: 'grime',
    x: sections.waitingMinX + 2,
    y: 0.28,
    z: ewSouthZ - 0.025,
    rotY: Math.PI,
    w: 2.2,
    h: 0.45,
    opacity: 0.55,
  })
  add({
    id: 'env.corridor.baseboard.dirt.02',
    minDecay: 0.15,
    stage: 7,
    kind: 'plane',
    texture: 'grime',
    x: sections.classroomMinX + 1.5,
    y: 0.26,
    z: ewNorthZ + 0.025,
    rotY: 0,
    w: 1.8,
    h: 0.4,
    opacity: 0.5,
  })
  add({
    id: 'env.door.ata204.scuff',
    minDecay: 0.15,
    stage: 7,
    kind: 'plane',
    texture: 'scuff',
    x: -0.85,
    y: 0.85,
    z: ewSouthZ - 0.025,
    rotY: Math.PI,
    w: 0.95,
    h: 1.2,
    opacity: 0.45,
  })
  add({
    id: 'env.floor.mark.waiting.01',
    minDecay: 0.15,
    stage: 7,
    kind: 'plane',
    texture: 'scuff',
    x: sections.waitingMinX + 3.5,
    y: 0.012,
    z: ewSouthZ - 0.55,
    rotX: -Math.PI / 2,
    w: 1.4,
    h: 0.55,
    opacity: 0.4,
  })
  add({
    id: 'env.stair.a.landing.dirt',
    minDecay: 0.15,
    stage: 7,
    kind: 'plane',
    texture: 'grime',
    x: ewMinX + 1.4,
    y: 0.25,
    z: ewSouthZ - 0.025,
    rotY: Math.PI,
    w: 1.3,
    h: 0.5,
    opacity: 0.5,
  })

  // --- Floor 6 NEGLECT (0.25): moisture, ceiling discoloration, worn furniture ---
  add({
    id: 'env.corridor.drip.01',
    minDecay: 0.25,
    stage: 6,
    kind: 'plane',
    texture: 'drip',
    x: ewMaxX - 4,
    y: 1.7,
    z: ewSouthZ - 0.025,
    rotY: Math.PI,
    w: 0.7,
    h: 1.8,
    opacity: 0.55,
  })
  add({
    id: 'env.corridor.drip.02',
    minDecay: 0.25,
    stage: 6,
    kind: 'plane',
    texture: 'drip',
    x: nsWestX + 0.025,
    y: 1.55,
    z: nsNorthZ + 1.2,
    rotY: Math.PI / 2,
    w: 0.65,
    h: 1.6,
    opacity: 0.5,
  })
  add({
    id: 'env.ceiling.discolor.01',
    minDecay: 0.25,
    stage: 6,
    kind: 'ceilingPanel',
    texture: 'ceilingPatch',
    x: (ewMinX + ewMaxX) * 0.4,
    y: ceilingHeight - 0.03,
    z: ewMidZ,
    rotX: -Math.PI / 2,
    w: 2.2,
    h: 1.6,
    opacity: 0.5,
  })
  add({
    id: 'env.furniture.dust.bench.01',
    minDecay: 0.25,
    stage: 6,
    kind: 'plane',
    texture: 'dust',
    x: sections.waitingMinX + 1.8,
    y: 0.52,
    z: ewNorthZ + 0.55,
    rotX: -Math.PI / 2,
    w: 1.3,
    h: 0.45,
    opacity: 0.55,
  })
  add({
    id: 'env.door.ata206.scuff',
    minDecay: 0.25,
    stage: 6,
    kind: 'plane',
    texture: 'scuff',
    x: secondClassroomDoorX - 0.7,
    y: 0.9,
    z: ewSouthZ - 0.025,
    rotY: Math.PI,
    w: 1.0,
    h: 1.3,
    opacity: 0.5,
  })

  // --- Floor 5 ABANDONMENT (0.35): paper debris, dusty corners, neglected equipment ---
  add({
    id: 'env.paper.corridor.01',
    minDecay: 0.35,
    stage: 5,
    kind: 'box',
    texture: 'paper',
    x: sections.classroomMinX + 0.8,
    y: 0.01,
    z: ewSouthZ - 0.45,
    rotY: 0.35,
    w: 0.28,
    h: 0.002,
    d: 0.36,
    opacity: 0.95,
    color: 0xe8e2d4,
  })
  add({
    id: 'env.paper.corridor.02',
    minDecay: 0.35,
    stage: 5,
    kind: 'box',
    texture: 'paper',
    x: nsMidX + 0.4,
    y: 0.01,
    z: nsSouthZ - 1.6,
    rotY: -0.6,
    w: 0.24,
    h: 0.002,
    d: 0.32,
    opacity: 0.95,
    color: 0xe4dcc8,
  })
  add({
    id: 'env.corner.dust.01',
    minDecay: 0.35,
    stage: 5,
    kind: 'plane',
    texture: 'dust',
    x: ewMaxX - 0.35,
    y: 0.02,
    z: ewSouthZ - 0.35,
    rotX: -Math.PI / 2,
    w: 0.9,
    h: 0.9,
    opacity: 0.6,
  })
  add({
    id: 'env.corridor.drip.03',
    minDecay: 0.35,
    stage: 5,
    kind: 'plane',
    texture: 'drip',
    x: sections.waitingMaxX - 1,
    y: 1.9,
    z: ewNorthZ + 0.025,
    rotY: 0,
    w: 0.8,
    h: 2.0,
    opacity: 0.6,
  })
  add({
    id: 'env.equipment.dust.monitor.hint',
    minDecay: 0.35,
    stage: 5,
    kind: 'plane',
    texture: 'dust',
    x: secondClassroomDoorX + 0.2,
    y: 1.15,
    z: ewSouthZ - 0.03,
    rotY: Math.PI,
    w: 0.55,
    h: 0.4,
    opacity: 0.45,
  })

  // --- Floor 4 DECAY (0.50): peeling paint, stronger ceiling water, dusty desks ---
  add({
    id: 'env.wall.peel.01',
    minDecay: 0.5,
    stage: 4,
    kind: 'plane',
    texture: 'peel',
    x: ewMinX + 6.5,
    y: 1.5,
    z: ewSouthZ - 0.028,
    rotY: Math.PI,
    w: 1.4,
    h: 1.6,
    opacity: 0.7,
  })
  add({
    id: 'env.wall.peel.02',
    minDecay: 0.5,
    stage: 4,
    kind: 'plane',
    texture: 'peel',
    x: nsEastX - 0.028,
    y: 1.4,
    z: nsSouthZ - 2.2,
    rotY: -Math.PI / 2,
    w: 1.2,
    h: 1.5,
    opacity: 0.65,
  })
  add({
    id: 'env.ceiling.water.02',
    minDecay: 0.5,
    stage: 4,
    kind: 'ceilingPanel',
    texture: 'ceilingPatch',
    x: nsMidX,
    y: ceilingHeight - 0.035,
    z: nsSouthZ - 2.0,
    rotX: -Math.PI / 2,
    w: 1.8,
    h: 1.8,
    opacity: 0.65,
  })
  add({
    id: 'env.paper.corridor.03',
    minDecay: 0.5,
    stage: 4,
    kind: 'box',
    texture: 'paper',
    x: sections.waitingMinX + 4.2,
    y: 0.01,
    z: ewNorthZ + 0.5,
    rotY: 1.1,
    w: 0.3,
    h: 0.002,
    d: 0.22,
    opacity: 0.95,
  })
  add({
    id: 'env.desk.dust.ata206.01',
    minDecay: 0.5,
    stage: 4,
    kind: 'plane',
    texture: 'dust',
    x: secondClassroomDoorX,
    y: 0.78,
    z: ewSouthZ + 1.8,
    rotX: -Math.PI / 2,
    w: 1.1,
    h: 0.6,
    opacity: 0.55,
  })

  // --- Floor 3 DETERIORATION (0.65): damaged ceiling panels, corrosion, larger damp ---
  add({
    id: 'env.ceiling.panel.damage.01',
    minDecay: 0.65,
    stage: 3,
    kind: 'box',
    texture: 'ceilingPatch',
    x: (ewMinX + ewMaxX) * 0.55,
    y: ceilingHeight - 0.08,
    z: ewMidZ + 0.4,
    w: 1.1,
    h: 0.04,
    d: 0.85,
    opacity: 0.85,
    color: 0x8a8070,
  })
  add({
    id: 'env.ceiling.panel.damage.02',
    minDecay: 0.65,
    stage: 3,
    kind: 'box',
    texture: 'ceilingPatch',
    x: nsMidX - 0.3,
    y: ceilingHeight - 0.09,
    z: (nsNorthZ + nsSouthZ) * 0.55,
    rotY: 0.2,
    w: 0.95,
    h: 0.045,
    d: 0.7,
    opacity: 0.85,
    color: 0x7a7264,
  })
  add({
    id: 'env.metal.corrosion.rail.hint',
    minDecay: 0.65,
    stage: 3,
    kind: 'plane',
    texture: 'corrosion',
    x: ewMinX + 0.9,
    y: 1.05,
    z: ewMidZ,
    rotY: Math.PI / 2,
    w: 0.8,
    h: 0.35,
    opacity: 0.55,
  })
  add({
    id: 'env.corridor.damp.large.01',
    minDecay: 0.65,
    stage: 3,
    kind: 'plane',
    texture: 'drip',
    x: ewMaxX - 2.2,
    y: 1.6,
    z: ewNorthZ + 0.028,
    rotY: 0,
    w: 1.4,
    h: 2.2,
    opacity: 0.7,
  })
  add({
    id: 'env.stair.b.damp',
    minDecay: 0.65,
    stage: 3,
    kind: 'plane',
    texture: 'drip',
    x: nsWestX + 0.028,
    y: 1.5,
    z: nsSouthZ - 0.9,
    rotY: Math.PI / 2,
    w: 1.1,
    h: 1.8,
    opacity: 0.65,
  })

  // --- Floor 2 CORRUPTION (0.80): heavy wear, more debris, fixture aging ---
  add({
    id: 'env.wall.peel.heavy.01',
    minDecay: 0.8,
    stage: 2,
    kind: 'plane',
    texture: 'peel',
    x: sections.classroomMaxX - 1.5,
    y: 1.55,
    z: ewSouthZ - 0.03,
    rotY: Math.PI,
    w: 1.8,
    h: 1.9,
    opacity: 0.8,
  })
  add({
    id: 'env.wall.peel.heavy.02',
    minDecay: 0.8,
    stage: 2,
    kind: 'plane',
    texture: 'peel',
    x: ewMinX + 3.2,
    y: 1.45,
    z: ewNorthZ + 0.03,
    rotY: 0,
    w: 1.6,
    h: 1.7,
    opacity: 0.75,
  })
  add({
    id: 'env.paper.debris.cluster.01',
    minDecay: 0.8,
    stage: 2,
    kind: 'box',
    texture: 'paper',
    x: nsEastX - 0.55,
    y: 0.01,
    z: nsSouthZ - 2.8,
    rotY: 0.9,
    w: 0.35,
    h: 0.002,
    d: 0.28,
    opacity: 0.95,
  })
  add({
    id: 'env.paper.debris.cluster.02',
    minDecay: 0.8,
    stage: 2,
    kind: 'box',
    texture: 'paper',
    x: sections.waitingMinX + 2.4,
    y: 0.01,
    z: ewSouthZ - 0.5,
    rotY: -0.4,
    w: 0.26,
    h: 0.002,
    d: 0.34,
    opacity: 0.95,
  })
  add({
    id: 'env.fixture.aging.01',
    minDecay: 0.8,
    stage: 2,
    kind: 'plane',
    texture: 'corrosion',
    x: (ewMinX + ewMaxX) * 0.3,
    y: ceilingHeight - 0.15,
    z: ewMidZ,
    rotX: -Math.PI / 2,
    w: 0.7,
    h: 0.35,
    opacity: 0.5,
  })
  add({
    id: 'env.floor.grime.heavy.01',
    minDecay: 0.8,
    stage: 2,
    kind: 'plane',
    texture: 'grime',
    x: ewMinX + 8,
    y: 0.015,
    z: ewSouthZ - 0.4,
    rotX: -Math.PI / 2,
    w: 2.5,
    h: 0.7,
    opacity: 0.55,
  })

  // --- Floor 1 THE END (1.00): maximum authored extras ---
  add({
    id: 'env.end.wall.collapse.look.01',
    minDecay: 1.0,
    stage: 1,
    kind: 'plane',
    texture: 'peel',
    x: nsWestX + 0.03,
    y: 1.5,
    z: (nsNorthZ + nsSouthZ) * 0.5,
    rotY: Math.PI / 2,
    w: 2.0,
    h: 2.2,
    opacity: 0.85,
  })
  add({
    id: 'env.end.ceiling.heavy.01',
    minDecay: 1.0,
    stage: 1,
    kind: 'ceilingPanel',
    texture: 'ceilingPatch',
    x: (ewMinX + ewMaxX) * 0.25,
    y: ceilingHeight - 0.04,
    z: ewMidZ,
    rotX: -Math.PI / 2,
    w: 2.6,
    h: 2.0,
    opacity: 0.8,
  })
  add({
    id: 'env.end.paper.04',
    minDecay: 1.0,
    stage: 1,
    kind: 'box',
    texture: 'paper',
    x: secondClassroomDoorX - 1.2,
    y: 0.01,
    z: ewNorthZ + 0.55,
    rotY: 0.2,
    w: 0.32,
    h: 0.002,
    d: 0.4,
    opacity: 0.95,
  })
  add({
    id: 'env.end.damp.column.01',
    minDecay: 1.0,
    stage: 1,
    kind: 'plane',
    texture: 'drip',
    x: ewMaxX - 1.0,
    y: 1.55,
    z: ewSouthZ - 0.03,
    rotY: Math.PI,
    w: 1.5,
    h: 2.4,
    opacity: 0.8,
  })
  add({
    id: 'env.end.corrosion.wide',
    minDecay: 1.0,
    stage: 1,
    kind: 'plane',
    texture: 'corrosion',
    x: ewMinX + 2.5,
    y: 1.1,
    z: ewNorthZ + 0.03,
    rotY: 0,
    w: 1.6,
    h: 0.5,
    opacity: 0.6,
  })

  return specs
}

/** Count of catalog entries that are active at a given decay. */
export function countActiveDetails(
  specs: readonly EnvironmentalDetailSpec[],
  decay: number,
): number {
  return specs.filter((s) => decay + 1e-6 >= s.minDecay).length
}

export function activeDetailIds(
  specs: readonly EnvironmentalDetailSpec[],
  decay: number,
): string[] {
  return specs.filter((s) => decay + 1e-6 >= s.minDecay).map((s) => s.id)
}

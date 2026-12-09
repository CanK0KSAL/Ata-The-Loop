import type { MaterialVariantId } from './MaterialTypes'

/**
 * Map continuous decay 0–1 onto discrete material variant bands.
 *
 * Phase 2.2.2 thresholds (aligned to floor stages):
 * - ≤0.02  PRISTINE     Floor 8 — PaintedPlaster017
 * - <0.30  NEGLECTED    Floors 7–6 — 017 + stronger scalars + env details
 * - <0.58  ABANDONED    Floors 5–4 — PaintedPlaster014 + env details
 * - ≥0.58  DETERIORATED Floors 3–1 — PaintedPlaster010 + heavy env details
 *
 * The large visual step around Floor 5 is intentional (aged albedo),
 * but Floors 7–6 and 4→1 must also differ via details + continuous scalars.
 */
export function materialVariantFromDecay(decay: number): MaterialVariantId {
  if (decay <= 0.02) {
    return 'PRISTINE'
  }
  if (decay < 0.3) {
    return 'NEGLECTED'
  }
  if (decay < 0.58) {
    return 'ABANDONED'
  }
  return 'DETERIORATED'
}

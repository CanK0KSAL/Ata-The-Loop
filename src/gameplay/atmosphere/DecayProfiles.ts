/**
 * Floor-driven environmental decay parameters (Phase 2.2).
 * Decay is artistic tension 0–1, not a percentage of damaged geometry.
 */
import type { MaterialVariantId } from '../../world/materials/MaterialTypes'
import { materialVariantFromDecay } from '../../world/materials/DecayBands'
import type { AtmosphereProfileId } from './AtmosphereTypes'
import type { LightingProfileId } from '../../world/lighting/LightingProfiles'

export { materialVariantFromDecay }

/** Suggested artistic decay per logical / narrative floor stage. */
export const FLOOR_DECAY: Readonly<Record<number, number>> = {
  8: 0.0,
  7: 0.15,
  6: 0.25,
  5: 0.35,
  4: 0.5,
  3: 0.65,
  2: 0.8,
  1: 1.0,
  // Floor 0 uses a separate ending contract — not “max damage”.
  0: 0.55,
}

export interface DecayPresentation {
  /** Persistent / previewed decay intensity 0–1. */
  decay: number
  /** Discrete material variant band. */
  materialVariant: MaterialVariantId
  /** Atmosphere profile label. */
  atmosphereProfile: AtmosphereProfileId
  /** Lighting profile id. */
  lightingProfile: LightingProfileId
  /** Secondary light intensity multiplier (navigable). */
  lightingScale: number
  /** Localized stain / dirt overlay opacity 0–1. */
  detailOpacity: number
  /** True when Floor 0 ending presentation is active. */
  ending: boolean
}

export function decayForFloor(floor: number): number {
  const key = Math.max(0, Math.min(8, Math.floor(floor)))
  return FLOOR_DECAY[key] ?? 0
}

/**
 * Monotonic peak decay from the deepest narrative stage reached (1 = worst).
 * Stage 8 → 0; stage 1 → 1.0. Does not use Floor 0 ending value.
 */
export function peakDecayFromNarrativeStage(stage: number): number {
  const s = Math.max(1, Math.min(8, Math.floor(stage)))
  return decayForFloor(s)
}

export function atmosphereProfileFromDecay(
  decay: number,
  ending: boolean,
): AtmosphereProfileId {
  if (ending) {
    return 'FINAL_SILENCE'
  }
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

export function lightingProfileForAtmosphere(
  profile: AtmosphereProfileId,
): LightingProfileId {
  switch (profile) {
    case 'PRISTINE':
      return 'NORMAL'
    case 'NEGLECTED':
      // Mild secondary dimming starts at Floor 7–6 — not a Floor-5 cliff.
      return 'NORMAL'
    case 'ABANDONED':
    case 'DETERIORATED':
      return 'UNEASY'
    case 'FINAL_SILENCE':
      return 'NIGHTMARE'
    default:
      return 'NORMAL'
  }
}

/** Base lightingScale before bounded incorrect-streak bump. */
export function baseLightingScale(decay: number, ending: boolean): number {
  if (ending) {
    return 0.62
  }
  // Earlier, gentler falloff so Floors 7–6 already feel slightly tired.
  return Math.max(0.55, 1 - decay * 0.42)
}

/** @deprecated Prefer setDecay on the detail layer; kept for presentation contract. */
export function detailOpacityFromDecay(decay: number): number {
  return Math.min(1, Math.max(0, decay))
}

export function buildDecayPresentation(
  decay: number,
  options: { ending?: boolean; incorrectStreak?: number } = {},
): DecayPresentation {
  const ending = options.ending ?? false
  const streak = Math.min(options.incorrectStreak ?? 0, 6)
  const clamped = Math.min(1, Math.max(0, decay))
  const atmosphereProfile = atmosphereProfileFromDecay(clamped, ending)
  const lightingScale = Math.max(
    0.5,
    baseLightingScale(clamped, ending) - streak * 0.02,
  )
  return {
    decay: clamped,
    materialVariant: ending
      ? materialVariantFromDecay(Math.min(clamped, 0.55))
      : materialVariantFromDecay(clamped),
    atmosphereProfile,
    lightingProfile: lightingProfileForAtmosphere(atmosphereProfile),
    lightingScale,
    detailOpacity: ending
      ? detailOpacityFromDecay(Math.min(clamped, 0.55))
      : detailOpacityFromDecay(clamped),
    ending,
  }
}

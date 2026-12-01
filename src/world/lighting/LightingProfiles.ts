/**
 * Reusable lighting profiles for progressive oppressive mood.
 * No flashlight — visibility stays navigable; hostility comes from balance.
 */

export type LightingProfileId = 'NORMAL' | 'UNEASY' | 'NIGHTMARE'

export interface LightingProfile {
  id: LightingProfileId
  /** Scene-wide ambient multiplier applied to registered ambient lights. */
  ambientScale: number
  /** Hemisphere light scale. */
  hemiScale: number
  /** Per light-group intensity multipliers (missing groups default to 1). */
  groupScales: Record<string, number>
  /** Optional tint hint for future material/fog work (not applied heavily yet). */
  clearColor: number
}

export const LIGHTING_PROFILES: Record<LightingProfileId, LightingProfile> = {
  NORMAL: {
    id: 'NORMAL',
    ambientScale: 1,
    hemiScale: 1,
    groupScales: {
      'light.ambient': 1,
      'light.hemi': 1,
      'light.classroom.start': 1,
      'light.classroom.second': 1,
      'light.corridor': 1,
    },
    clearColor: 0x0b0d10,
  },
  UNEASY: {
    id: 'UNEASY',
    ambientScale: 0.72,
    hemiScale: 0.78,
    groupScales: {
      'light.ambient': 0.72,
      'light.hemi': 0.78,
      'light.classroom.start': 0.85,
      'light.classroom.second': 0.8,
      'light.corridor': 0.7,
    },
    clearColor: 0x090a0c,
  },
  NIGHTMARE: {
    id: 'NIGHTMARE',
    ambientScale: 0.45,
    hemiScale: 0.5,
    groupScales: {
      'light.ambient': 0.45,
      'light.hemi': 0.5,
      'light.classroom.start': 0.55,
      'light.classroom.second': 0.5,
      'light.corridor': 0.4,
    },
    clearColor: 0x070709,
  },
}

export function getLightingProfile(id: LightingProfileId): LightingProfile {
  return LIGHTING_PROFILES[id]
}

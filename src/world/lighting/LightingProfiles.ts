/**
 * Reusable lighting profiles for progressive oppressive mood.
 * No flashlight — visibility stays navigable; hostility comes from balance.
 */

export type LightingProfileId = 'NORMAL' | 'UNEASY' | 'NIGHTMARE'

export interface LightingProfile {
  id: LightingProfileId
  /** Applied to registered ambient lights via groupScales['light.ambient']. */
  ambientScale: number
  hemiScale: number
  /** Per light-group intensity multipliers (missing groups default to 1). */
  groupScales: Record<string, number>
  /** Groups forced off in this profile (intensity 0). */
  disabledGroups: string[]
  /** Scene clear / background colour. */
  clearColor: number
  /** Optional exposure hint for the renderer (Game may apply). */
  exposure: number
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
      'light.corridor.secondary': 1,
      'light.stair': 1,
      'light.stair.secondary': 1,
    },
    disabledGroups: [],
    clearColor: 0x0a0c10,
    exposure: 0.9,
  },
  UNEASY: {
    id: 'UNEASY',
    ambientScale: 0.65,
    hemiScale: 0.7,
    groupScales: {
      'light.ambient': 0.65,
      'light.hemi': 0.7,
      'light.classroom.start': 0.75,
      'light.classroom.second': 0.7,
      'light.corridor': 0.72,
      'light.corridor.secondary': 0.45,
      'light.stair': 0.7,
      'light.stair.secondary': 0.4,
    },
    disabledGroups: [],
    clearColor: 0x08090c,
    exposure: 0.78,
  },
  NIGHTMARE: {
    id: 'NIGHTMARE',
    ambientScale: 0.35,
    hemiScale: 0.4,
    groupScales: {
      'light.ambient': 0.35,
      'light.hemi': 0.4,
      'light.classroom.start': 0.45,
      'light.classroom.second': 0.4,
      'light.corridor': 0.5,
      'light.corridor.secondary': 0,
      'light.stair': 0.48,
      'light.stair.secondary': 0.22,
    },
    disabledGroups: ['light.corridor.secondary'],
    clearColor: 0x050608,
    exposure: 0.65,
  },
}

export const LIGHTING_PROFILE_ORDER: LightingProfileId[] = [
  'NORMAL',
  'UNEASY',
  'NIGHTMARE',
]

export function getLightingProfile(id: LightingProfileId): LightingProfile {
  return LIGHTING_PROFILES[id]
}

export function nextLightingProfile(
  current: LightingProfileId,
): LightingProfileId {
  const index = LIGHTING_PROFILE_ORDER.indexOf(current)
  return LIGHTING_PROFILE_ORDER[(index + 1) % LIGHTING_PROFILE_ORDER.length]
}

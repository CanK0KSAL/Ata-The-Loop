import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import type { LightingProfileId } from '../../world/lighting/LightingProfiles'

export type AtmosphereProfileId =
  | 'PRISTINE'
  | 'NEGLECTED'
  | 'ABANDONED'
  | 'DETERIORATED'
  | 'FINAL_SILENCE'

export interface TensionState {
  ambientGain: number
  eventDensity: number
  lightingScale: number
  decay: number
}

const PROFILE_LIGHT: Record<AtmosphereProfileId, LightingProfileId> = {
  PRISTINE: 'NORMAL',
  NEGLECTED: 'NORMAL',
  ABANDONED: 'UNEASY',
  DETERIORATED: 'UNEASY',
  FINAL_SILENCE: 'NIGHTMARE',
}

const PROFILE_TENSION: Record<AtmosphereProfileId, TensionState> = {
  PRISTINE: { ambientGain: 0.35, eventDensity: 0.1, lightingScale: 1, decay: 0 },
  NEGLECTED: { ambientGain: 0.4, eventDensity: 0.2, lightingScale: 0.92, decay: 0.2 },
  ABANDONED: { ambientGain: 0.45, eventDensity: 0.35, lightingScale: 0.8, decay: 0.45 },
  DETERIORATED: { ambientGain: 0.5, eventDensity: 0.5, lightingScale: 0.68, decay: 0.7 },
  FINAL_SILENCE: { ambientGain: 0.25, eventDensity: 0.15, lightingScale: 0.55, decay: 0.85 },
}

/**
 * Persistent environmental tension — independent of attempt-specific anomalies.
 */
export class AtmosphereDirector {
  private profile: AtmosphereProfileId = 'PRISTINE'
  private tension: TensionState = { ...PROFILE_TENSION.PRISTINE }
  private incorrectStreak = 0

  private readonly floor: UniversityFloorBuild
  private readonly onLighting?: (id: LightingProfileId) => void

  constructor(
    floor: UniversityFloorBuild,
    onLighting?: (id: LightingProfileId) => void,
  ) {
    this.floor = floor
    this.onLighting = onLighting
  }

  reset(): void {
    this.profile = 'PRISTINE'
    this.tension = { ...PROFILE_TENSION.PRISTINE }
    this.incorrectStreak = 0
    this.apply()
  }

  getProfile(): AtmosphereProfileId {
    return this.profile
  }

  getTension(): TensionState {
    return { ...this.tension }
  }

  syncFromProgress(floor: number, incorrectCount: number): void {
    this.incorrectStreak = Math.min(incorrectCount, 6)
    if (floor >= 8) {
      this.profile = this.incorrectStreak >= 2 ? 'NEGLECTED' : 'PRISTINE'
    } else if (floor >= 6) {
      this.profile = 'NEGLECTED'
    } else if (floor >= 4) {
      this.profile = 'ABANDONED'
    } else if (floor >= 1) {
      this.profile = 'DETERIORATED'
    } else {
      this.profile = 'FINAL_SILENCE'
    }
    this.tension = {
      ...PROFILE_TENSION[this.profile],
      // Bounded bump from failures — never infinite.
      eventDensity: Math.min(
        0.85,
        PROFILE_TENSION[this.profile].eventDensity + this.incorrectStreak * 0.04,
      ),
      lightingScale: Math.max(
        0.5,
        PROFILE_TENSION[this.profile].lightingScale - this.incorrectStreak * 0.02,
      ),
    }
    this.apply()
  }

  preview(profile: AtmosphereProfileId): void {
    this.profile = profile
    this.tension = { ...PROFILE_TENSION[profile] }
    this.apply()
  }

  private apply(): void {
    const lightId = PROFILE_LIGHT[this.profile]
    this.floor.lights.setProfile(lightId)
    this.onLighting?.(lightId)
    // Phase 2.1: lighting only. Material decay variants are DEV-previewable via
    // materials.setVariant; persistent production decay integration is Phase 2.5.
    //
    // Known limitation: syncFromProgress can return to PRISTINE/NEGLECTED when
    // an incorrect decision resets logical floor to 8. Intended final design is
    // monotonic (or otherwise persistent) bounded deterioration that does not
    // automatically erase after one wrong route.
  }

  /** Integration contract for Phase 2.5 material decay (not applied in production yet). */
  getMaterialDecayContract(): {
    variant: AtmosphereProfileId
    decay: number
  } {
    return {
      variant: this.profile,
      decay: this.tension.decay,
    }
  }

  getDebug(): Record<string, unknown> {
    return {
      profile: this.profile,
      tension: this.tension,
      materialDecayContract: this.getMaterialDecayContract(),
      note: 'Material variants not auto-applied from atmosphere in Phase 2.1',
    }
  }
}

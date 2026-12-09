import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import type { LightingProfileId } from '../../world/lighting/LightingProfiles'
import type { MaterialVariantId } from '../../world/materials/MaterialTypes'
import {
  buildDecayPresentation,
  decayForFloor,
  peakDecayFromNarrativeStage,
  type DecayPresentation,
} from './DecayProfiles'
import type { AtmosphereProfileId, TensionState } from './AtmosphereTypes'

export type { AtmosphereProfileId, TensionState }

const PROFILE_TENSION_BASE: Record<
  AtmosphereProfileId,
  Omit<TensionState, 'decay' | 'lightingScale'>
> = {
  PRISTINE: { ambientGain: 0.35, eventDensity: 0.1 },
  NEGLECTED: { ambientGain: 0.4, eventDensity: 0.2 },
  ABANDONED: { ambientGain: 0.45, eventDensity: 0.35 },
  DETERIORATED: { ambientGain: 0.5, eventDensity: 0.5 },
  FINAL_SILENCE: { ambientGain: 0.25, eventDensity: 0.15 },
}

export interface AtmosphereSyncInput {
  /** Current logical floor plaque number (may reset to 8). */
  logicalFloor: number
  /**
   * Deepest narrative stage unlocked (8 early → 1 late).
   * Drives persistent decay that survives wrong-route floor resets.
   */
  highestNarrativeStage: number
  incorrectCount: number
  /** Floor 0 ending presentation (restrained, not max damage). */
  ending?: boolean
}

/**
 * Persistent environmental tension + production decay presentation.
 * Independent of attempt-specific anomalies.
 */
export class AtmosphereDirector {
  private profile: AtmosphereProfileId = 'PRISTINE'
  private tension: TensionState = {
    ambientGain: 0.35,
    eventDensity: 0.1,
    lightingScale: 1,
    decay: 0,
  }
  private incorrectStreak = 0
  /** Monotonic peak decay 0–1 for this session (never decreases until restart). */
  private peakDecay = 0
  private logicalFloor = 8
  private ending = false
  private presentation: DecayPresentation = buildDecayPresentation(0)
  /** DEV visual override — does not mutate peakDecay / progression. */
  private previewDecay: number | null = null
  private previewEnding = false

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
    this.tension = {
      ambientGain: 0.35,
      eventDensity: 0.1,
      lightingScale: 1,
      decay: 0,
    }
    this.incorrectStreak = 0
    this.peakDecay = 0
    this.logicalFloor = 8
    this.ending = false
    this.previewDecay = null
    this.previewEnding = false
    this.applyPresentation(buildDecayPresentation(0))
  }

  getProfile(): AtmosphereProfileId {
    return this.profile
  }

  getTension(): TensionState {
    return { ...this.tension }
  }

  getPeakDecay(): number {
    return this.peakDecay
  }

  getPresentation(): DecayPresentation {
    return { ...this.presentation }
  }

  getMaterialVariant(): MaterialVariantId {
    return this.presentation.materialVariant
  }

  /**
   * Production sync after scored decisions / restarts.
   * Decay is monotonic from deepest narrative stage; logical floor alone cannot erase it.
   */
  syncFromProgress(input: AtmosphereSyncInput | number, incorrectCount = 0): void {
    // Back-compat: syncFromProgress(floor, incorrectCount)
    const parsed: AtmosphereSyncInput =
      typeof input === 'number'
        ? {
            logicalFloor: input,
            highestNarrativeStage: input <= 0 ? 1 : Math.max(1, Math.min(8, input)),
            incorrectCount,
            ending: input <= 0,
          }
        : input

    this.logicalFloor = parsed.logicalFloor
    this.incorrectStreak = Math.min(parsed.incorrectCount, 6)
    this.ending = parsed.ending ?? parsed.logicalFloor <= 0

    const stageDecay = peakDecayFromNarrativeStage(
      Math.max(1, Math.min(8, parsed.highestNarrativeStage)),
    )
    const floorDecay =
      parsed.logicalFloor > 0 ? decayForFloor(parsed.logicalFloor) : stageDecay
    this.peakDecay = Math.max(this.peakDecay, stageDecay, floorDecay)

    if (this.previewDecay !== null) {
      // Production state updated underneath; keep preview until restore().
      return
    }

    const presentation = buildDecayPresentation(this.peakDecay, {
      ending: this.ending,
      incorrectStreak: this.incorrectStreak,
    })
    this.applyPresentation(presentation)
  }

  /**
   * DEV: preview the production look associated with a floor stage.
   * Does not score routes, unlock narrative, or change peakDecay.
   */
  previewFloor(floor: number): DecayPresentation {
    const ending = floor <= 0
    const decay = ending ? decayForFloor(0) : decayForFloor(floor)
    this.previewDecay = decay
    this.previewEnding = ending
    const presentation = buildDecayPresentation(decay, {
      ending,
      incorrectStreak: 0,
    })
    this.applyPresentation(presentation)
    return presentation
  }

  /** DEV discrete atmosphere profile preview (lighting + mapped decay). */
  preview(profile: AtmosphereProfileId): void {
    const decay =
      profile === 'PRISTINE'
        ? 0
        : profile === 'NEGLECTED'
          ? 0.2
          : profile === 'ABANDONED'
            ? 0.45
            : profile === 'DETERIORATED'
              ? 0.85
              : 0.55
    this.previewDecay = decay
    this.previewEnding = profile === 'FINAL_SILENCE'
    this.applyPresentation(
      buildDecayPresentation(decay, {
        ending: this.previewEnding,
        incorrectStreak: 0,
      }),
    )
  }

  /** Clear DEV preview and re-apply production peak decay. */
  restoreProduction(): DecayPresentation {
    this.previewDecay = null
    this.previewEnding = false
    const presentation = buildDecayPresentation(this.peakDecay, {
      ending: this.ending,
      incorrectStreak: this.incorrectStreak,
    })
    this.applyPresentation(presentation)
    return presentation
  }

  private applyPresentation(presentation: DecayPresentation): void {
    this.presentation = presentation
    this.profile = presentation.atmosphereProfile
    const base = PROFILE_TENSION_BASE[presentation.atmosphereProfile]
    this.tension = {
      ambientGain: base.ambientGain,
      eventDensity: Math.min(
        0.85,
        base.eventDensity + this.incorrectStreak * 0.04,
      ),
      lightingScale: presentation.lightingScale,
      decay: presentation.decay,
    }

    this.floor.lights.setProfile(presentation.lightingProfile)
    this.floor.lights.setGlobalIntensityScale(presentation.lightingScale)
    this.floor.materials.setDecay(presentation.decay)
    // Cumulative env details keyed by decay (not a single opacity ramp).
    this.floor.decayDetails?.setDecay(presentation.decay)
    this.onLighting?.(presentation.lightingProfile)
  }

  isPreviewActive(): boolean {
    return this.previewDecay !== null
  }

  getMaterialDecayContract(): {
    variant: MaterialVariantId
    decay: number
    peakDecay: number
    previewActive: boolean
  } {
    return {
      variant: this.presentation.materialVariant,
      decay: this.presentation.decay,
      peakDecay: this.peakDecay,
      previewActive: this.isPreviewActive(),
    }
  }

  getDebug(): Record<string, unknown> {
    return {
      profile: this.profile,
      tension: this.tension,
      peakDecay: this.peakDecay,
      logicalFloor: this.logicalFloor,
      ending: this.ending,
      previewActive: this.previewDecay !== null,
      presentation: this.presentation,
      materialDecayContract: this.getMaterialDecayContract(),
      materialVariant: this.floor.materials.getVariant(),
      materialDecay: this.floor.materials.getDecay(),
      detailOpacity: this.floor.decayDetails?.getOpacity() ?? 0,
      activeDetailCount: this.floor.decayDetails?.getActiveCount() ?? 0,
      catalogDetailCount: this.floor.decayDetails?.getCatalogSize() ?? 0,
      detailFingerprint: this.floor.decayDetails?.getPresentationFingerprint() ?? '',
      note: 'Production decay: materials.setDecay + cumulative environmental details',
    }
  }
}

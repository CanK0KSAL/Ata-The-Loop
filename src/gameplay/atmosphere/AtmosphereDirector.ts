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
  /** Current logical floor plaque number. */
  logicalFloor: number
  /**
   * Deepest narrative stage unlocked (8 early → 1 late).
   */
  highestNarrativeStage: number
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

  /** Production decay is monotonic until a full restart. */
  syncFromProgress(input: AtmosphereSyncInput): void {
    this.logicalFloor = input.logicalFloor
    this.ending = input.ending ?? input.logicalFloor <= 0

    const stageDecay = peakDecayFromNarrativeStage(
      Math.max(1, Math.min(8, input.highestNarrativeStage)),
    )
    const floorDecay =
      input.logicalFloor > 0 ? decayForFloor(input.logicalFloor) : stageDecay
    this.peakDecay = Math.max(this.peakDecay, stageDecay, floorDecay)

    if (this.previewDecay !== null) {
      // Production state updated underneath; keep preview until restore().
      return
    }

    const presentation = buildDecayPresentation(this.peakDecay, {
      ending: this.ending,
    })
    this.applyPresentation(presentation)
  }

  /**
   * DEV: preview the production look associated with a floor stage.
   * Does not advance the journey or change peakDecay.
   */
  previewFloor(floor: number): DecayPresentation {
    const ending = floor <= 0
    const decay = ending ? decayForFloor(0) : decayForFloor(floor)
    this.previewDecay = decay
    this.previewEnding = ending
    const presentation = buildDecayPresentation(decay, {
      ending,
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
      }),
    )
  }

  /** Clear DEV preview and re-apply production peak decay. */
  restoreProduction(): DecayPresentation {
    this.previewDecay = null
    this.previewEnding = false
    const presentation = buildDecayPresentation(this.peakDecay, {
      ending: this.ending,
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
      eventDensity: base.eventDensity,
      lightingScale: presentation.lightingScale,
      decay: presentation.decay,
    }

    this.floor.lights.setProfile(presentation.lightingProfile)
    this.floor.lights.setGlobalIntensityScale(presentation.lightingScale)
    this.floor.materials.setDecay(presentation.decay)
    this.floor.corridor.serviceBay.setDecay(presentation.decay)
    this.floor.corridor.details.setDecay(presentation.decay)
    this.floor.lab.apply(presentation.decay, presentation.ending)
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

import { describe, expect, it } from 'vitest'
import { buildUniversityFloor } from '../../world/UniversityFloorBuilder'
import { AtmosphereDirector } from './AtmosphereDirector'
import { decayForFloor, materialVariantFromDecay } from './DecayProfiles'

describe('AtmosphereDirector', () => {
  it('applies profiles and materials from progress', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    atmo.syncFromProgress({
      logicalFloor: 8,
      highestNarrativeStage: 8,
      incorrectCount: 0,
    })
    expect(atmo.getProfile()).toBe('PRISTINE')
    expect(floor.materials.getVariant()).toBe('PRISTINE')
    expect(floor.materials.getDecay()).toBeCloseTo(0, 5)

    atmo.syncFromProgress({
      logicalFloor: 5,
      highestNarrativeStage: 5,
      incorrectCount: 0,
    })
    expect(atmo.getProfile()).toBe('ABANDONED')
    expect(floor.materials.getVariant()).toBe('ABANDONED')
    expect(floor.materials.getDecay()).toBeCloseTo(decayForFloor(5), 5)

    atmo.syncFromProgress({
      logicalFloor: 2,
      highestNarrativeStage: 2,
      incorrectCount: 0,
    })
    expect(atmo.getProfile()).toBe('DETERIORATED')
    expect(floor.materials.getDecay()).toBeCloseTo(decayForFloor(2), 5)

    atmo.syncFromProgress({
      logicalFloor: 0,
      highestNarrativeStage: 1,
      incorrectCount: 0,
      ending: true,
    })
    expect(atmo.getProfile()).toBe('FINAL_SILENCE')
    floor.dispose()
  })

  it('keeps tension bounded under failures', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    atmo.syncFromProgress({
      logicalFloor: 7,
      highestNarrativeStage: 7,
      incorrectCount: 100,
    })
    const t = atmo.getTension()
    expect(t.eventDensity).toBeLessThanOrEqual(0.85)
    expect(t.lightingScale).toBeGreaterThanOrEqual(0.5)
    floor.dispose()
  })

  it('persists decay when logical floor resets to 8', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    atmo.syncFromProgress({
      logicalFloor: 4,
      highestNarrativeStage: 4,
      incorrectCount: 1,
    })
    expect(atmo.getProfile()).toBe('ABANDONED')
    const peak = atmo.getPeakDecay()
    expect(peak).toBeCloseTo(decayForFloor(4), 5)

    atmo.syncFromProgress({
      logicalFloor: 8,
      highestNarrativeStage: 4,
      incorrectCount: 3,
    })
    expect(atmo.getPeakDecay()).toBeCloseTo(peak, 5)
    expect(atmo.getProfile()).toBe('ABANDONED')
    expect(floor.materials.getDecay()).toBeCloseTo(peak, 5)
    expect(floor.materials.getVariant()).toBe(
      materialVariantFromDecay(peak),
    )
    floor.dispose()
  })

  it('differentiates adjacent floors within the same band', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    atmo.syncFromProgress({
      logicalFloor: 7,
      highestNarrativeStage: 7,
      incorrectCount: 0,
    })
    const d7 = floor.materials.getDecay()
    const color7 = floor.materials.wallPaint.color.clone()

    atmo.syncFromProgress({
      logicalFloor: 6,
      highestNarrativeStage: 6,
      incorrectCount: 0,
    })
    const d6 = floor.materials.getDecay()
    const color6 = floor.materials.wallPaint.color.clone()

    expect(d6).toBeGreaterThan(d7)
    expect(color6.r + color6.g + color6.b).toBeLessThan(
      color7.r + color7.g + color7.b,
    )
    expect(floor.materials.getVariant()).toBe('NEGLECTED')
    floor.dispose()
  })

  it('DEV previewFloor does not mutate peakDecay; restore returns production', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    atmo.syncFromProgress({
      logicalFloor: 6,
      highestNarrativeStage: 6,
      incorrectCount: 0,
    })
    const peak = atmo.getPeakDecay()
    atmo.previewFloor(1)
    expect(floor.materials.getDecay()).toBeCloseTo(1, 5)
    expect(atmo.getPeakDecay()).toBeCloseTo(peak, 5)
    atmo.restoreProduction()
    expect(floor.materials.getDecay()).toBeCloseTo(peak, 5)
    floor.dispose()
  })

  it('applies lightingScale to the light registry', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    atmo.syncFromProgress({
      logicalFloor: 3,
      highestNarrativeStage: 3,
      incorrectCount: 0,
    })
    expect(floor.lights.getGlobalIntensityScale()).toBeLessThan(1)
    expect(atmo.getTension().lightingScale).toBe(
      floor.lights.getGlobalIntensityScale(),
    )
    floor.dispose()
  })

  it('reset restores pristine materials and clears peak decay', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    atmo.syncFromProgress({
      logicalFloor: 2,
      highestNarrativeStage: 2,
      incorrectCount: 2,
    })
    atmo.previewFloor(1)
    atmo.reset()
    expect(atmo.getPeakDecay()).toBe(0)
    expect(floor.materials.getVariant()).toBe('PRISTINE')
    expect(floor.materials.getDecay()).toBeCloseTo(0, 5)
    expect(floor.decayDetails.getOpacity()).toBe(0)
    floor.dispose()
  })
})

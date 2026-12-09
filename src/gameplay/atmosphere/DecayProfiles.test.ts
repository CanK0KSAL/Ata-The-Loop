import { describe, expect, it } from 'vitest'
import {
  buildDecayPresentation,
  decayForFloor,
  FLOOR_DECAY,
  materialVariantFromDecay,
  peakDecayFromNarrativeStage,
} from './DecayProfiles'

describe('DecayProfiles', () => {
  it('defines monotonic artistic decay across floors 8→1', () => {
    expect(FLOOR_DECAY[8]).toBe(0)
    expect(FLOOR_DECAY[1]).toBe(1)
    for (let f = 8; f > 1; f -= 1) {
      expect(decayForFloor(f - 1)).toBeGreaterThan(decayForFloor(f))
    }
  })

  it('maps narrative stages to peak decay without using Floor 0 ending value', () => {
    expect(peakDecayFromNarrativeStage(8)).toBe(0)
    expect(peakDecayFromNarrativeStage(4)).toBe(0.5)
    expect(peakDecayFromNarrativeStage(1)).toBe(1)
  })

  it('maps decay bands to material variants', () => {
    expect(materialVariantFromDecay(0)).toBe('PRISTINE')
    expect(materialVariantFromDecay(0.15)).toBe('NEGLECTED')
    expect(materialVariantFromDecay(0.35)).toBe('ABANDONED')
    expect(materialVariantFromDecay(0.8)).toBe('DETERIORATED')
  })

  it('builds ending presentation as FINAL_SILENCE without max damage maps', () => {
    const ending = buildDecayPresentation(decayForFloor(0), { ending: true })
    expect(ending.atmosphereProfile).toBe('FINAL_SILENCE')
    expect(ending.ending).toBe(true)
    expect(ending.decay).toBeLessThan(1)
  })
})

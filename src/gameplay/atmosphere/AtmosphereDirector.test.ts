import { describe, expect, it } from 'vitest'
import { buildUniversityFloor } from '../../world/UniversityFloorBuilder'
import { AtmosphereDirector } from './AtmosphereDirector'

describe('AtmosphereDirector', () => {
  it('applies profiles from progress', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    atmo.syncFromProgress(8, 0)
    expect(atmo.getProfile()).toBe('PRISTINE')
    atmo.syncFromProgress(5, 0)
    expect(atmo.getProfile()).toBe('ABANDONED')
    atmo.syncFromProgress(2, 0)
    expect(atmo.getProfile()).toBe('DETERIORATED')
    atmo.syncFromProgress(0, 0)
    expect(atmo.getProfile()).toBe('FINAL_SILENCE')
  })

  it('keeps tension bounded under failures', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    atmo.syncFromProgress(7, 100)
    const t = atmo.getTension()
    expect(t.eventDensity).toBeLessThanOrEqual(0.85)
    expect(t.lightingScale).toBeGreaterThanOrEqual(0.5)
  })

  it('failure does not erase deterioration when floor resets', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    atmo.syncFromProgress(4, 1)
    expect(atmo.getProfile()).toBe('ABANDONED')
    // Floor reset to 8 with incorrect streak still applies neglected-or-worse.
    atmo.syncFromProgress(8, 3)
    expect(atmo.getProfile()).toBe('NEGLECTED')
  })
})

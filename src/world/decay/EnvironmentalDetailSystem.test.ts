import { describe, expect, it } from 'vitest'
import { buildCorridorPlan, mergeFloorConfig } from '../FloorConfig'
import { EntityRegistry } from '../EntityRegistry'
import { buildDecayDetailLayer } from './DecayDetailLayer'
import {
  activeDetailIds,
  buildEnvironmentalDetailCatalog,
  countActiveDetails,
} from './EnvironmentalDetailCatalog'
import { decayForFloor } from '../../gameplay/atmosphere/DecayProfiles'
import { buildUniversityFloor } from '../UniversityFloorBuilder'
import { AtmosphereDirector } from '../../gameplay/atmosphere/AtmosphereDirector'
import { lookupTextureAsset } from '../materials/TextureManifest'
import { materialVariantFromDecay } from '../materials/DecayBands'

describe('Environmental detail catalog', () => {
  it('defines cumulative stage thresholds for floors 7→1', () => {
    const plan = buildCorridorPlan(mergeFloorConfig())
    const catalog = buildEnvironmentalDetailCatalog(plan, 3.1)
    expect(catalog.length).toBeGreaterThanOrEqual(30)

    const stages = [8, 7, 6, 5, 4, 3, 2, 1] as const
    let previous = -1
    for (const floor of stages) {
      const decay = decayForFloor(floor)
      const count = countActiveDetails(catalog, decay)
      expect(count).toBeGreaterThan(previous)
      previous = count
    }
    expect(countActiveDetails(catalog, 0)).toBe(0)
    expect(countActiveDetails(catalog, 1)).toBe(catalog.length)
  })

  it('keeps earlier details when later stages activate', () => {
    const plan = buildCorridorPlan(mergeFloorConfig())
    const catalog = buildEnvironmentalDetailCatalog(plan, 3.1)
    const at7 = new Set(activeDetailIds(catalog, 0.15))
    const at1 = new Set(activeDetailIds(catalog, 1))
    for (const id of at7) {
      expect(at1.has(id)).toBe(true)
    }
  })
})

describe('DecayDetailLayer presentation', () => {
  it('activates distinct fingerprints across successive floors', () => {
    const plan = buildCorridorPlan(mergeFloorConfig())
    const entities = new EntityRegistry()
    const layer = buildDecayDetailLayer(plan, entities, 3.1)
    const fingerprints: string[] = []
    for (const floor of [8, 7, 6, 5, 4, 3, 2, 1]) {
      layer.setDecay(decayForFloor(floor))
      fingerprints.push(layer.getPresentationFingerprint())
    }
    const unique = new Set(fingerprints)
    expect(unique.size).toBe(8)
    for (let i = 1; i < fingerprints.length; i += 1) {
      expect(fingerprints[i]).not.toBe(fingerprints[i - 1])
      expect(layer.getActiveCount()).toBeGreaterThanOrEqual(0)
    }
    layer.setDecay(1)
    const maxActive = layer.getActiveCount()
    expect(maxActive).toBe(layer.getCatalogSize())
    layer.setDecay(0)
    expect(layer.getActiveCount()).toBe(0)
    layer.dispose()
  })
})

describe('Floor-by-floor production presentation', () => {
  it('applies distinct material maps, variants, and detail counts', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    const rows: Array<{
      floor: number
      decay: number
      variant: string
      albedo: string | null
      details: number
      fingerprint: string
    }> = []

    for (const stage of [8, 7, 6, 5, 4, 3, 2, 1]) {
      atmo.syncFromProgress({
        logicalFloor: stage,
        highestNarrativeStage: stage,
        incorrectCount: 0,
      })
      const decay = floor.materials.getDecay()
      const variant = floor.materials.getVariant()
      expect(variant).toBe(materialVariantFromDecay(decay))
      const wallMaps =
        variant === 'DETERIORATED'
          ? 'plaster.damaged.color'
          : variant === 'ABANDONED'
            ? 'plaster.aged.color'
            : 'plaster.color'
      expect(lookupTextureAsset(wallMaps)?.path).toBeTruthy()
      rows.push({
        floor: stage,
        decay,
        variant,
        albedo: lookupTextureAsset(wallMaps)?.path ?? null,
        details: floor.decayDetails.getActiveCount(),
        fingerprint: floor.decayDetails.getPresentationFingerprint(),
      })
    }

    // Adjacent floors must not collapse into identical presentation.
    for (let i = 1; i < rows.length; i += 1) {
      expect(rows[i]!.details).toBeGreaterThan(rows[i - 1]!.details)
      expect(rows[i]!.fingerprint).not.toBe(rows[i - 1]!.fingerprint)
      expect(rows[i]!.decay).toBeGreaterThan(rows[i - 1]!.decay)
    }

    expect(rows[0]!.variant).toBe('PRISTINE')
    expect(rows[0]!.details).toBe(0)
    expect(rows[1]!.variant).toBe('NEGLECTED') // floor 7
    expect(rows[2]!.variant).toBe('NEGLECTED') // floor 6
    expect(rows[3]!.variant).toBe('ABANDONED') // floor 5
    expect(rows[6]!.variant).toBe('DETERIORATED') // floor 2
    expect(rows[7]!.variant).toBe('DETERIORATED') // floor 1

    // Floor 7 vs 6 share band but differ in details + continuous decay.
    expect(rows[1]!.albedo).toBe(rows[2]!.albedo)
    expect(rows[1]!.details).toBeLessThan(rows[2]!.details)

    // Aged albedo appears at Floor 5; damaged at Floor 3.
    expect(rows[3]!.albedo).toContain('PaintedPlaster014')
    expect(rows[5]!.albedo).toContain('PaintedPlaster010')

    atmo.reset()
    expect(floor.materials.getVariant()).toBe('PRISTINE')
    expect(floor.decayDetails.getActiveCount()).toBe(0)
    floor.dispose()
  })

  it('persists details after logical floor reset and clears on atmosphere reset', () => {
    const floor = buildUniversityFloor()
    const atmo = new AtmosphereDirector(floor)
    atmo.syncFromProgress({
      logicalFloor: 2,
      highestNarrativeStage: 2,
      incorrectCount: 1,
    })
    const peakDetails = floor.decayDetails.getActiveCount()
    expect(peakDetails).toBeGreaterThan(10)
    atmo.syncFromProgress({
      logicalFloor: 8,
      highestNarrativeStage: 2,
      incorrectCount: 2,
    })
    expect(floor.decayDetails.getActiveCount()).toBe(peakDetails)
    expect(floor.materials.getVariant()).toBe('DETERIORATED')
    atmo.reset()
    expect(floor.decayDetails.getActiveCount()).toBe(0)
    floor.dispose()
  })
})

import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import {
  MATERIAL_DEFINITIONS,
  REQUIRED_LEGACY_SLOTS,
  getMaterialDefinition,
  validateMaterialDefinition,
} from './MaterialManifest'
import {
  availableTextureAssets,
  lookupTextureAsset,
  resolveTextureUrl,
  TEXTURE_MANIFEST,
} from './TextureManifest'
import {
  applyBoxPhysicalUVs,
  computeUvScale,
  expectedFaceUvExtents,
  readFaceUvMax,
} from './SurfaceMapping'
import { TextureLibrary } from './TextureLibrary'
import { createWorldMaterials } from '../WorldMaterials'
import { NoColorSpace, SRGBColorSpace } from 'three'

describe('Material definitions', () => {
  it('provides all required legacy slots plus stairConcrete', () => {
    const ids = new Set(MATERIAL_DEFINITIONS.map((d) => d.id))
    for (const slot of REQUIRED_LEGACY_SLOTS) {
      expect(ids.has(slot)).toBe(true)
    }
    expect(ids.has('stairConcrete')).toBe(true)
  })

  it('validates material parameter ranges', () => {
    for (const def of MATERIAL_DEFINITIONS) {
      expect(validateMaterialDefinition(def)).toEqual([])
      if (def.physicalTileSize) {
        expect(def.physicalTileSize.widthMeters).toBeGreaterThan(0)
        expect(def.physicalTileSize.heightMeters).toBeGreaterThan(0)
      }
    }
  })
})

describe('Texture manifest & URLs', () => {
  it('marks file assets available with relative paths', () => {
    const available = availableTextureAssets()
    expect(available.length).toBeGreaterThanOrEqual(18)
    for (const asset of available) {
      expect(asset.path).toBeTruthy()
      expect(asset.path!.startsWith('assets/textures/')).toBe(true)
      expect(asset.license).toMatch(/CC0/i)
    }
  })

  it('resolves URLs with Vite base (GitHub Pages safe)', () => {
    const url = resolveTextureUrl(
      'assets/textures/architecture/PaintedPlaster017_Color.jpg',
    )
    expect(
      url.includes('assets/textures/architecture/PaintedPlaster017_Color.jpg'),
    ).toBe(true)
    expect(url.startsWith('http://') || url.startsWith('/') || url.startsWith('./')).toBe(
      true,
    )
  })

  it('looks up assets and distinguishes color vs data roles', () => {
    const albedo = lookupTextureAsset('plaster.color')!
    const normal = lookupTextureAsset('plaster.normal')!
    expect(albedo.isColorData).toBe(true)
    expect(normal.isColorData).toBe(false)
    expect(TEXTURE_MANIFEST.length).toBeGreaterThan(10)
  })

  it('maps pristine walls to neutral PaintedPlaster017, not red PaintedPlaster001', () => {
    const pristine = lookupTextureAsset('plaster.color')!
    const aged = lookupTextureAsset('plaster.aged.color')!
    expect(pristine.path).toContain('PaintedPlaster017')
    expect(pristine.path).not.toContain('PaintedPlaster001')
    expect(pristine.sourceUrl).toContain('PaintedPlaster017')
    expect(aged.path).toContain('PaintedPlaster014')
    expect(aged.path).not.toContain('PaintedPlaster017')
    expect(aged.sourceUrl).toContain('PaintedPlaster014')
  })

  it('keeps pristine, aged, and damaged plaster map refs explicitly separated', () => {
    const wall = getMaterialDefinition('wallPaint')!
    expect(wall.maps?.albedo).toBe('plaster.color')
    expect(wall.variantMaps?.ABANDONED?.albedo).toBe('plaster.aged.color')
    expect(wall.variantMaps?.DETERIORATED?.albedo).toBe('plaster.damaged.color')
    expect(wall.variantMaps?.NEGLECTED).toBeUndefined()
    expect(wall.variantMaps?.PRISTINE).toBeUndefined()
    expect(lookupTextureAsset('plaster.damaged.color')?.path).toContain(
      'PaintedPlaster010',
    )
  })
})

describe('Physical UV scale', () => {
  it('scales UVs for different wall sizes consistently', () => {
    const tile = { widthMeters: 2, heightMeters: 2 }
    expect(computeUvScale(2, 2)).toBeCloseTo(1)
    expect(computeUvScale(8, 2)).toBeCloseTo(4)
    expect(computeUvScale(10, 2)).toBeCloseTo(5)

    const short = new BoxGeometry(2, 3, 0.2)
    applyBoxPhysicalUVs(short, 2, 3, 0.2, tile)
    const shortZ = readFaceUvMax(short, 4) // +Z
    const shortExpected = expectedFaceUvExtents(2, 3, 0.2, tile, '+z')
    expect(shortZ.u).toBeCloseTo(shortExpected.u, 5)
    expect(shortZ.v).toBeCloseTo(shortExpected.v, 5)

    const long = new BoxGeometry(8, 3, 0.2)
    applyBoxPhysicalUVs(long, 8, 3, 0.2, tile)
    const longZ = readFaceUvMax(long, 4)
    expect(longZ.u).toBeCloseTo(4, 5)
    expect(longZ.v).toBeCloseTo(1.5, 5)
  })

  it('does not mutate shared texture.repeat when scaling geometry', () => {
    const lib = new TextureLibrary(null)
    const materials = createWorldMaterials({
      textures: lib,
      ownsTextureLibrary: true,
    })
    const repeatBefore = {
      x: materials.wallPaint.map?.repeat.x ?? 1,
      y: materials.wallPaint.map?.repeat.y ?? 1,
    }
    const geo = new BoxGeometry(10, 3.2, 0.2)
    applyBoxPhysicalUVs(geo, 10, 3.2, 0.2, materials.wallPaint.userData.physicalTileSize)
    expect(materials.wallPaint.map?.repeat.x ?? 1).toBe(repeatBefore.x)
    expect(materials.wallPaint.map?.repeat.y ?? 1).toBe(repeatBefore.y)
    materials.dispose()
  })

  it('covers floor, ceiling, tread and vertical wood extents', () => {
    const floorTile = { widthMeters: 2, heightMeters: 2 }
    const floor = new BoxGeometry(12, 0.2, 8)
    applyBoxPhysicalUVs(floor, 12, 0.2, 8, floorTile)
    const floorTop = readFaceUvMax(floor, 2) // +Y
    expect(floorTop.u).toBeCloseTo(6, 5)
    expect(floorTop.v).toBeCloseTo(4, 5)

    const ceilingTile = { widthMeters: 3.85, heightMeters: 3.85 }
    const ceiling = new BoxGeometry(6, 0.1, 6)
    applyBoxPhysicalUVs(ceiling, 6, 0.1, 6, ceilingTile)
    const c = readFaceUvMax(ceiling, 2)
    expect(c.u).toBeCloseTo(6 / 3.85, 5)

    const tread = new BoxGeometry(1.7, 0.045, 0.28)
    applyBoxPhysicalUVs(tread, 1.7, 0.045, 0.28, floorTile)
    const treadTop = readFaceUvMax(tread, 2)
    expect(treadTop.u).toBeCloseTo(1.7 / 2, 5)

    const wood = new BoxGeometry(0.04, 2.1, 0.9)
    applyBoxPhysicalUVs(wood, 0.04, 2.1, 0.9, { widthMeters: 2, heightMeters: 2 })
    const woodFace = readFaceUvMax(wood, 0) // +X vertical panel
    expect(woodFace.v).toBeCloseTo(2.1 / 2, 5)
  })
})

describe('Texture / material lifecycle', () => {
  it('uses procedural fallbacks without DOM loader and configures color spaces', () => {
    const lib = new TextureLibrary(null)
    const albedo = lib.getOrProcedural('plaster.color')
    const normal = lib.getOrProcedural('plaster.normal')
    expect(albedo.colorSpace).toBe(SRGBColorSpace)
    expect(normal.colorSpace).toBe(NoColorSpace)
    expect(lib.getState('plaster.color')).toBe('procedural')
    lib.dispose()
  })

  it('variant switching does not accumulate materials unbounded', () => {
    const lib = new TextureLibrary(null)
    const materials = createWorldMaterials({
      textures: lib,
      ownsTextureLibrary: true,
    })
    const sequence: Array<'PRISTINE' | 'NEGLECTED' | 'ABANDONED' | 'DETERIORATED'> = [
      'PRISTINE',
      'NEGLECTED',
      'ABANDONED',
      'DETERIORATED',
      'PRISTINE',
    ]
    // Warm all variant map refs once (bounded cache growth).
    for (const v of sequence) {
      materials.setVariant(v)
    }
    const warmed = (materials.getDebug().textures as { cached: number }).cached
    for (let i = 0; i < 20; i += 1) {
      for (const v of sequence) {
        materials.setVariant(v)
      }
    }
    const after = materials.getDebug()
    expect(after.slots).toBe(MATERIAL_DEFINITIONS.length)
    expect((after.textures as { cached: number }).cached).toBe(warmed)
    expect(materials.getVariant()).toBe('PRISTINE')
    expect(materials.screen.emissiveIntensity).toBeGreaterThan(0)
    materials.dispose()
  })

  it('createWorldMaterials exposes legacy slots used by builders', () => {
    const materials = createWorldMaterials({ ownsTextureLibrary: true })
    expect(materials.wallPaint).toBeTruthy()
    expect(materials.floor.map || materials.floor.color).toBeTruthy()
    expect(materials.stairConcrete).toBeTruthy()
    expect(materials.corkBoard).toBeTruthy()
    expect(materials.screen).not.toBe(materials.plasticDark)
    materials.dispose()
  })

  it('defaults to PRISTINE and restore-equivalent setVariant clears abandoned preview', () => {
    const materials = createWorldMaterials({ ownsTextureLibrary: true })
    expect(materials.getVariant()).toBe('PRISTINE')
    materials.setVariant('ABANDONED')
    expect(materials.getVariant()).toBe('ABANDONED')
    expect(materials.wallPaint.userData.materialVariant).toBe('ABANDONED')
    materials.setVariant('PRISTINE')
    expect(materials.getVariant()).toBe('PRISTINE')
    expect(materials.wallPaint.userData.materialVariant).toBe('PRISTINE')
    materials.dispose()
  })

  it('setDecay applies continuous intensity and discrete variant bands', () => {
    const materials = createWorldMaterials({ ownsTextureLibrary: true })
    materials.setDecay(0)
    expect(materials.getVariant()).toBe('PRISTINE')
    const pristine = materials.wallPaint.color.clone()
    materials.setDecay(0.25)
    expect(materials.getVariant()).toBe('NEGLECTED')
    materials.setDecay(0.5)
    expect(materials.getVariant()).toBe('ABANDONED')
    const mid = materials.wallPaint.color.clone()
    materials.setDecay(1)
    expect(materials.getVariant()).toBe('DETERIORATED')
    const max = materials.wallPaint.color.clone()
    expect(mid.r + mid.g + mid.b).toBeLessThan(pristine.r + pristine.g + pristine.b)
    expect(max.r + max.g + max.b).toBeLessThan(mid.r + mid.g + mid.b)
    materials.dispose()
  })
})

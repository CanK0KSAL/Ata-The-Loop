import type { MeshStandardMaterial } from 'three'
import {
  buildAllMaterials,
  applyDecayToMaterial,
} from './materials/MaterialFactory'
import { MATERIAL_DEFINITIONS, getMaterialDefinition } from './materials/MaterialManifest'
import type { MaterialSlotId, MaterialVariantId } from './materials/MaterialTypes'
import { materialVariantFromDecay } from './materials/DecayBands'
import {
  TextureLibrary,
  getSharedTextureLibrary,
} from './materials/TextureLibrary'

export type { MaterialVariantId, MaterialSlotId }

/**
 * Shared PBR materials for the university world.
 * Phase 2.1: backed by TextureLibrary + MaterialManifest; legacy slot API preserved.
 */
export interface WorldMaterialLibrary {
  wornPlaster: MeshStandardMaterial
  wallPaint: MeshStandardMaterial
  /** Muted lower-wall band (dado / skirting zone). */
  wallDado: MeshStandardMaterial
  baseboard: MeshStandardMaterial
  floor: MeshStandardMaterial
  ceiling: MeshStandardMaterial
  ceilingFrame: MeshStandardMaterial
  woodLaminate: MeshStandardMaterial
  woodDark: MeshStandardMaterial
  metalPainted: MeshStandardMaterial
  metalDark: MeshStandardMaterial
  plastic: MeshStandardMaterial
  plasticDark: MeshStandardMaterial
  screen: MeshStandardMaterial
  glass: MeshStandardMaterial
  exteriorNight: MeshStandardMaterial
  whiteboard: MeshStandardMaterial
  fixtureHousing: MeshStandardMaterial
  fixtureGlow: MeshStandardMaterial
  signPlate: MeshStandardMaterial
  /** Stair treads / landings — distinct from corridor terrazzo. */
  stairConcrete: MeshStandardMaterial
  /** Noticeboard cork / fabric backing (scalar). */
  corkBoard: MeshStandardMaterial
  /** Active visual variant (production + DEV). */
  getVariant: () => MaterialVariantId
  /** Continuous environmental decay 0–1 currently applied to shared slots. */
  getDecay: () => number
  /** Switch architectural material variants without reallocating slot objects. */
  setVariant: (variant: MaterialVariantId) => void
  /**
   * Production environmental decay — picks variant maps + continuous scalars.
   * Does not recreate materials or reload textures.
   */
  setDecay: (decay: number) => void
  getTextureLibrary: () => TextureLibrary
  getDebug: () => Record<string, unknown>
  dispose: () => void
}

export interface CreateWorldMaterialsOptions {
  textures?: TextureLibrary
  variant?: MaterialVariantId
  /** When true, dispose shared texture library with materials (tests). Default false. */
  ownsTextureLibrary?: boolean
}

/**
 * Create the shared material library.
 * Prefer awaiting TextureLibrary.preloadAvailable() before gameplay for file maps.
 * Headless tests / missing assets use seeded procedural fallbacks automatically.
 */
export function createWorldMaterials(
  options: CreateWorldMaterialsOptions = {},
): WorldMaterialLibrary {
  const ownsLibrary = options.ownsTextureLibrary ?? false
  const textures = options.textures ?? getSharedTextureLibrary()
  let variant: MaterialVariantId = options.variant ?? 'PRISTINE'
  let decay = 0
  const built = buildAllMaterials(textures, variant)

  // Keep the high-contrast flaking plaster on irregular affected areas only.
  const wornPlaster = built.wallPaint.clone()
  const surfaces = MATERIAL_DEFINITIONS.map(def =>
    def.id === 'wallPaint' || def.id === 'wallDado' ? { ...def, variantMaps: undefined } : def,
  )
  const applyDecay = (nextDecay: number): void => {
    decay = Math.min(1, Math.max(0, nextDecay))
    variant = materialVariantFromDecay(decay)
    applyDecayToMaterial(wornPlaster, getMaterialDefinition('wallPaint')!, textures, variant, decay)
    for (const def of surfaces) {
      applyDecayToMaterial(built[def.id], def, textures, variant, decay)
    }
  }

  const setVariant = (next: MaterialVariantId): void => {
    // DEV discrete preview — map to band anchors so maps refresh after preload.
    const anchor =
      next === 'PRISTINE'
        ? 0
        : next === 'NEGLECTED'
          ? 0.2
          : next === 'ABANDONED'
            ? 0.45
            : 0.85
    applyDecay(anchor)
    variant = next
    for (const def of MATERIAL_DEFINITIONS) {
      built[def.id].userData.materialVariant = next
    }
  }

  const setDecay = (next: number): void => {
    applyDecay(next)
  }

  return {
    wornPlaster,
    wallPaint: built.wallPaint,
    wallDado: built.wallDado,
    baseboard: built.baseboard,
    floor: built.floor,
    ceiling: built.ceiling,
    ceilingFrame: built.ceilingFrame,
    woodLaminate: built.woodLaminate,
    woodDark: built.woodDark,
    metalPainted: built.metalPainted,
    metalDark: built.metalDark,
    plastic: built.plastic,
    plasticDark: built.plasticDark,
    screen: built.screen,
    glass: built.glass,
    exteriorNight: built.exteriorNight,
    whiteboard: built.whiteboard,
    fixtureHousing: built.fixtureHousing,
    fixtureGlow: built.fixtureGlow,
    signPlate: built.signPlate,
    stairConcrete: built.stairConcrete,
    corkBoard: built.corkBoard,
    getVariant: () => variant,
    getDecay: () => decay,
    setVariant,
    setDecay,
    getTextureLibrary: () => textures,
    getDebug: () => ({
      variant,
      decay,
      slots: Object.keys(built).length,
      definitions: MATERIAL_DEFINITIONS.length,
      textures: textures.getDebug(),
    }),
    dispose: () => {
      wornPlaster.dispose()
      for (const def of MATERIAL_DEFINITIONS) {
        built[def.id].dispose()
      }
      if (ownsLibrary) {
        textures.dispose()
      }
      // Shared textures survive world rebuild / restart unless ownsLibrary.
    },
  }
}

export { getMaterialDefinition, MATERIAL_DEFINITIONS }
export {
  getSharedTextureLibrary,
  resetSharedTextureLibrary,
  TextureLibrary,
} from './materials/TextureLibrary'
export {
  applyBoxPhysicalUVs,
  createPhysicalBoxGeometry,
  applyMeshPhysicalUVsFromMaterial,
} from './materials/SurfaceMapping'
export type { MaterialDecayContract } from './materials/MaterialTypes'

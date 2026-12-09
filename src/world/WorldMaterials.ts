import type { MeshStandardMaterial } from 'three'
import { buildAllMaterials, applyVariantToMaterial } from './materials/MaterialFactory'
import { MATERIAL_DEFINITIONS, getMaterialDefinition } from './materials/MaterialManifest'
import type { MaterialSlotId, MaterialVariantId } from './materials/MaterialTypes'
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
  /** Active visual variant (DEV / future atmosphere). */
  getVariant: () => MaterialVariantId
  /** Switch architectural material variants without reallocating slot objects. */
  setVariant: (variant: MaterialVariantId) => void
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
  const built = buildAllMaterials(textures, variant)

  const applyVariant = (next: MaterialVariantId): void => {
    variant = next
    for (const def of MATERIAL_DEFINITIONS) {
      applyVariantToMaterial(built[def.id], def, textures, next)
    }
  }

  const setVariant = (next: MaterialVariantId): void => {
    // Always re-apply so post-preload texture refresh works when variant unchanged.
    applyVariant(next)
  }

  return {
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
    setVariant,
    getTextureLibrary: () => textures,
    getDebug: () => ({
      variant,
      slots: Object.keys(built).length,
      definitions: MATERIAL_DEFINITIONS.length,
      textures: textures.getDebug(),
    }),
    dispose: () => {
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

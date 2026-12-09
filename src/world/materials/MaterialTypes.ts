import type { ColorRepresentation } from 'three'

/** Legacy WorldMaterials slot ids (Phase 1 compatibility). */
export type MaterialSlotId =
  | 'wallPaint'
  | 'wallDado'
  | 'baseboard'
  | 'floor'
  | 'ceiling'
  | 'ceilingFrame'
  | 'woodLaminate'
  | 'woodDark'
  | 'metalPainted'
  | 'metalDark'
  | 'plastic'
  | 'plasticDark'
  | 'screen'
  | 'glass'
  | 'exteriorNight'
  | 'whiteboard'
  | 'fixtureHousing'
  | 'fixtureGlow'
  | 'signPlate'
  | 'stairConcrete'
  | 'corkBoard'

export type SurfaceCategory =
  | 'paint'
  | 'flooring'
  | 'ceiling'
  | 'wood'
  | 'metal'
  | 'plastic'
  | 'glass'
  | 'emissive'
  | 'concrete'
  | 'signage'

export type TextureMapRole =
  | 'albedo'
  | 'normal'
  | 'roughness'
  | 'metalness'
  | 'ao'
  | 'height'

export type TextureAvailability =
  | 'available'
  | 'procedural'
  | 'deferred'
  | 'missing'

/** Decay / visual variant group (Phase 2.1 preview; full progression in 2.5). */
export type MaterialVariantId =
  | 'PRISTINE'
  | 'NEGLECTED'
  | 'ABANDONED'
  | 'DETERIORATED'

export type TextureAssetId = string

export interface PhysicalTileSize {
  /** Horizontal coverage of one seamless repeat, metres. */
  widthMeters: number
  /** Vertical coverage of one seamless repeat, metres. */
  heightMeters: number
}

export interface TextureAssetDefinition {
  id: TextureAssetId
  /** Path relative to Vite `base` (e.g. `assets/textures/...`). */
  path: string | null
  role: TextureMapRole
  /** True for albedo/emissive color data; false for normal/roughness/metalness/ao/height. */
  isColorData: boolean
  availability: TextureAvailability
  resolution?: number
  physicalCoverageMeters?: number
  wrap: 'repeat' | 'clamp'
  attribution?: string
  license?: string
  sourceUrl?: string
  notes?: string
}

export interface MaterialMapRefs {
  albedo?: TextureAssetId
  normal?: TextureAssetId
  roughness?: TextureAssetId
  metalness?: TextureAssetId
  ao?: TextureAssetId
  height?: TextureAssetId
}

export interface MaterialDefinition {
  id: MaterialSlotId
  category: SurfaceCategory
  baseColor: ColorRepresentation
  roughness: number
  metalness: number
  maps?: MaterialMapRefs
  /** Per-variant map overrides (optional). */
  variantMaps?: Partial<Record<MaterialVariantId, MaterialMapRefs>>
  /** Scalar tweaks applied per variant when maps are absent or as multipliers. */
  variantScalars?: Partial<
    Record<
      MaterialVariantId,
      {
        colorMultiplier?: number
        roughnessAdd?: number
        metalnessAdd?: number
      }
    >
  >
  normalStrength?: number
  physicalTileSize?: PhysicalTileSize
  transparent?: boolean
  opacity?: number
  emissive?: ColorRepresentation
  emissiveIntensity?: number
  depthWrite?: boolean
}

export interface MaterialDecayContract {
  /** Active material variant band. */
  variant: MaterialVariantId
  /** 0–1 environmental decay currently presented. */
  decay: number
  /** Session peak decay (monotonic until restart). */
  peakDecay?: number
  /** True when a DEV environment preview is active. */
  previewActive?: boolean
}

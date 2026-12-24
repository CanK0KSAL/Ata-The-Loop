import {
  Color,
  MeshStandardMaterial,
  type Texture,
} from 'three'
import { MATERIAL_DEFINITIONS } from './MaterialManifest'
import type {
  MaterialDefinition,
  MaterialMapRefs,
  MaterialSlotId,
  MaterialVariantId,
} from './MaterialTypes'
import type { TextureLibrary } from './TextureLibrary'

export interface BuiltMaterialSet {
  materials: Record<MaterialSlotId, MeshStandardMaterial>
  ownedTextures: Texture[]
}

function resolveMaps(
  def: MaterialDefinition,
  variant: MaterialVariantId,
): MaterialMapRefs | undefined {
  return def.variantMaps?.[variant] ?? def.maps
}

function applyScalars(
  mat: MeshStandardMaterial,
  def: MaterialDefinition,
  variant: MaterialVariantId,
  baseColor: Color,
): void {
  const scalars = def.variantScalars?.[variant]
  if (!scalars) {
    mat.color.copy(baseColor)
    mat.roughness = def.roughness
    mat.metalness = def.metalness
    return
  }
  const mult = scalars.colorMultiplier ?? 1
  mat.color.setRGB(
    baseColor.r * mult,
    baseColor.g * mult,
    baseColor.b * mult,
  )
  mat.roughness = clamp01(def.roughness + (scalars.roughnessAdd ?? 0))
  mat.metalness = clamp01(def.metalness + (scalars.metalnessAdd ?? 0))
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v))
}

function assignMaps(
  mat: MeshStandardMaterial,
  maps: MaterialMapRefs | undefined,
  textures: TextureLibrary,
  normalStrength: number,
): void {
  const before = [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]
  mat.map = null
  mat.normalMap = null
  mat.roughnessMap = null
  mat.metalnessMap = null
  mat.aoMap = null
  mat.normalScale.set(1, 1)

  if (!maps) {
    if (before.some(Boolean)) mat.needsUpdate = true
    return
  }
  if (maps.albedo) {
    mat.map = textures.getOrProcedural(maps.albedo)
  }
  if (maps.normal) {
    mat.normalMap = textures.getOrProcedural(maps.normal)
    mat.normalScale.set(normalStrength, normalStrength)
  }
  if (maps.roughness) {
    mat.roughnessMap = textures.getOrProcedural(maps.roughness)
  }
  if (maps.metalness) {
    mat.metalnessMap = textures.getOrProcedural(maps.metalness)
  }
  // AO deferred — requires uv2 on geometry.
  if (before[0] !== mat.map || before[1] !== mat.normalMap ||
      before[2] !== mat.roughnessMap || before[3] !== mat.metalnessMap) mat.needsUpdate = true
}

/**
 * Build a MeshStandardMaterial from a definition + texture library + variant.
 */
export function buildMaterial(
  def: MaterialDefinition,
  textures: TextureLibrary,
  variant: MaterialVariantId = 'PRISTINE',
): MeshStandardMaterial {
  const baseColor = new Color(def.baseColor)
  const mat = new MeshStandardMaterial({
    color: baseColor,
    roughness: def.roughness,
    metalness: def.metalness,
    transparent: def.transparent ?? false,
    opacity: def.opacity ?? 1,
    depthWrite: def.depthWrite ?? true,
  })
  if (def.emissive !== undefined) {
    mat.emissive = new Color(def.emissive)
    mat.emissiveIntensity = def.emissiveIntensity ?? 1
  }

  applyScalars(mat, def, variant, baseColor)
  assignMaps(
    mat,
    resolveMaps(def, variant),
    textures,
    def.normalStrength ?? 0.5,
  )

  mat.userData.materialSlotId = def.id
  mat.userData.surfaceCategory = def.category
  mat.userData.physicalTileSize = def.physicalTileSize
    ? { ...def.physicalTileSize }
    : undefined
  mat.userData.materialVariant = variant
  mat.name = `mat.${def.id}.${variant}`
  return mat
}

export function applyVariantToMaterial(
  mat: MeshStandardMaterial,
  def: MaterialDefinition,
  textures: TextureLibrary,
  variant: MaterialVariantId,
): void {
  applyDecayToMaterial(mat, def, textures, variant, variantDecayAnchor(variant))
}

/** Continuous 0–1 decay on top of discrete variant maps (per-floor differentiation). */
export function applyDecayToMaterial(
  mat: MeshStandardMaterial,
  def: MaterialDefinition,
  textures: TextureLibrary,
  variant: MaterialVariantId,
  decay: number,
): void {
  const baseColor = new Color(def.baseColor)
  applyScalars(mat, def, variant, baseColor)
  assignMaps(
    mat,
    resolveMaps(def, variant),
    textures,
    def.normalStrength ?? 0.5,
  )

  const d = clamp01(decay)
  const cat = categoryDecayFactors(def.category)
  // Continuous darken / roughen so Floor 7 ≠ Floor 6 within the same band.
  const colorMult = 1 - d * cat.darken
  mat.color.multiplyScalar(colorMult)
  mat.roughness = clamp01(mat.roughness + d * cat.roughness)
  mat.metalness = clamp01(mat.metalness + d * cat.metalness)
  if (mat.normalMap && cat.normalBoost !== 0) {
    const n = (def.normalStrength ?? 0.5) * (1 + d * cat.normalBoost)
    mat.normalScale.set(n, n)
  }
  if (def.emissive !== undefined && mat.emissiveIntensity !== undefined) {
    mat.emissiveIntensity = Math.max(
      0.05,
      (def.emissiveIntensity ?? 1) * (1 - d * 0.35),
    )
  }

  mat.userData.materialVariant = variant
  mat.userData.decay = d
  mat.name = `mat.${def.id}.${variant}.d${d.toFixed(2)}`
}

function variantDecayAnchor(variant: MaterialVariantId): number {
  switch (variant) {
    case 'PRISTINE':
      return 0
    case 'NEGLECTED':
      return 0.2
    case 'ABANDONED':
      return 0.45
    case 'DETERIORATED':
      return 0.85
    default:
      return 0
  }
}

function categoryDecayFactors(category: string): {
  darken: number
  roughness: number
  metalness: number
  normalBoost: number
} {
  switch (category) {
    case 'paint':
      return { darken: 0.32, roughness: 0.2, metalness: 0, normalBoost: 0.25 }
    case 'flooring':
      return { darken: 0.24, roughness: 0.26, metalness: 0, normalBoost: 0.15 }
    case 'ceiling':
      return { darken: 0.3, roughness: 0.16, metalness: 0, normalBoost: 0.1 }
    case 'wood':
      return { darken: 0.22, roughness: 0.22, metalness: 0, normalBoost: 0.28 }
    case 'metal':
      return { darken: 0.18, roughness: 0.28, metalness: -0.28, normalBoost: 0.2 }
    case 'plastic':
      return { darken: 0.2, roughness: 0.18, metalness: 0, normalBoost: 0 }
    case 'concrete':
      return { darken: 0.22, roughness: 0.14, metalness: 0, normalBoost: 0.15 }
    case 'glass':
      return { darken: 0.08, roughness: 0.25, metalness: 0, normalBoost: 0 }
    case 'emissive':
      return { darken: 0.05, roughness: 0.05, metalness: 0, normalBoost: 0 }
    case 'signage':
      return { darken: 0.06, roughness: 0.08, metalness: 0, normalBoost: 0 }
    default:
      return { darken: 0.1, roughness: 0.1, metalness: 0, normalBoost: 0 }
  }
}

export function buildAllMaterials(
  textures: TextureLibrary,
  variant: MaterialVariantId = 'PRISTINE',
): Record<MaterialSlotId, MeshStandardMaterial> {
  const out = {} as Record<MaterialSlotId, MeshStandardMaterial>
  for (const def of MATERIAL_DEFINITIONS) {
    out[def.id] = buildMaterial(def, textures, variant)
  }
  return out
}

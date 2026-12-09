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
  mat.map = null
  mat.normalMap = null
  mat.roughnessMap = null
  mat.metalnessMap = null
  mat.aoMap = null
  mat.normalScale.set(1, 1)

  if (!maps) {
    mat.needsUpdate = true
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
  mat.needsUpdate = true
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
  const baseColor = new Color(def.baseColor)
  applyScalars(mat, def, variant, baseColor)
  assignMaps(
    mat,
    resolveMaps(def, variant),
    textures,
    def.normalStrength ?? 0.5,
  )
  mat.userData.materialVariant = variant
  mat.name = `mat.${def.id}.${variant}`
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

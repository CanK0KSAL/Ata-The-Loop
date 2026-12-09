import type { MaterialDefinition, MaterialSlotId } from './MaterialTypes'

/**
 * Typed material definitions for architectural surfaces.
 * Map refs point into TextureManifest; scalar properties remain authoritative fallbacks.
 */
export const MATERIAL_DEFINITIONS: MaterialDefinition[] = [
  {
    id: 'wallPaint',
    category: 'paint',
    // Soft institutional off-white — albedo map is already neutral gray-white.
    baseColor: '#e6e2da',
    roughness: 0.9,
    metalness: 0.02,
    normalStrength: 0.28,
    physicalTileSize: { widthMeters: 2, heightMeters: 2 },
    maps: {
      albedo: 'plaster.color',
      normal: 'plaster.normal',
      roughness: 'plaster.roughness',
    },
    variantMaps: {
      // NEGLECTED keeps pristine maps + stronger scalars (wear without full aged albedo).
      ABANDONED: {
        albedo: 'plaster.aged.color',
        normal: 'plaster.aged.normal',
        roughness: 'plaster.aged.roughness',
      },
      DETERIORATED: {
        albedo: 'plaster.damaged.color',
        normal: 'plaster.damaged.normal',
        roughness: 'plaster.damaged.roughness',
      },
    },
    variantScalars: {
      NEGLECTED: { colorMultiplier: 0.9, roughnessAdd: 0.06 },
      ABANDONED: { colorMultiplier: 0.88, roughnessAdd: 0.08 },
      DETERIORATED: { colorMultiplier: 0.8, roughnessAdd: 0.12 },
    },
  },
  {
    id: 'wallDado',
    category: 'paint',
    // Slightly darker muted beige-gray dado band.
    baseColor: '#c8c2b8',
    roughness: 0.88,
    metalness: 0.03,
    normalStrength: 0.22,
    physicalTileSize: { widthMeters: 2, heightMeters: 2 },
    maps: {
      albedo: 'plaster.color',
      normal: 'plaster.normal',
      roughness: 'plaster.roughness',
    },
    variantMaps: {
      ABANDONED: {
        albedo: 'plaster.aged.color',
        normal: 'plaster.aged.normal',
        roughness: 'plaster.aged.roughness',
      },
      DETERIORATED: {
        albedo: 'plaster.damaged.color',
        normal: 'plaster.damaged.normal',
        roughness: 'plaster.damaged.roughness',
      },
    },
    variantScalars: {
      NEGLECTED: { colorMultiplier: 0.88, roughnessAdd: 0.06 },
      ABANDONED: { colorMultiplier: 0.84, roughnessAdd: 0.08 },
      DETERIORATED: { colorMultiplier: 0.76, roughnessAdd: 0.12 },
    },
  },
  {
    id: 'baseboard',
    category: 'paint',
    baseColor: '#5a5854',
    roughness: 0.74,
    metalness: 0.05,
    physicalTileSize: { widthMeters: 1, heightMeters: 1 },
    variantScalars: {
      NEGLECTED: { roughnessAdd: 0.05 },
      ABANDONED: { colorMultiplier: 0.9, roughnessAdd: 0.08 },
      DETERIORATED: { colorMultiplier: 0.82, roughnessAdd: 0.1 },
    },
  },
  {
    id: 'floor',
    category: 'flooring',
    baseColor: '#b0aaa2',
    roughness: 0.82,
    metalness: 0.03,
    normalStrength: 0.4,
    physicalTileSize: { widthMeters: 1.4, heightMeters: 1.4 },
    maps: {
      albedo: 'terrazzo.color',
      normal: 'terrazzo.normal',
      roughness: 'terrazzo.roughness',
    },
    variantScalars: {
      NEGLECTED: { colorMultiplier: 0.95, roughnessAdd: 0.04 },
      ABANDONED: { colorMultiplier: 0.88, roughnessAdd: 0.08 },
      DETERIORATED: { colorMultiplier: 0.8, roughnessAdd: 0.12 },
    },
  },
  {
    id: 'stairConcrete',
    category: 'concrete',
    baseColor: '#8a857c',
    roughness: 0.88,
    metalness: 0.03,
    normalStrength: 0.5,
    physicalTileSize: { widthMeters: 2, heightMeters: 2 },
    maps: {
      albedo: 'concrete.color',
      normal: 'concrete.normal',
      roughness: 'concrete.roughness',
    },
    variantScalars: {
      NEGLECTED: { roughnessAdd: 0.03 },
      ABANDONED: { colorMultiplier: 0.9, roughnessAdd: 0.06 },
      DETERIORATED: { colorMultiplier: 0.82, roughnessAdd: 0.1 },
    },
  },
  {
    id: 'ceiling',
    category: 'ceiling',
    baseColor: '#e4e1da',
    roughness: 0.96,
    metalness: 0,
    normalStrength: 0.28,
    physicalTileSize: { widthMeters: 3.85, heightMeters: 3.85 },
    maps: {
      albedo: 'ceiling.color',
      normal: 'ceiling.normal',
      roughness: 'ceiling.roughness',
    },
    variantScalars: {
      NEGLECTED: { colorMultiplier: 0.96, roughnessAdd: 0.02 },
      ABANDONED: { colorMultiplier: 0.9, roughnessAdd: 0.05 },
      DETERIORATED: { colorMultiplier: 0.82, roughnessAdd: 0.08 },
    },
  },
  {
    id: 'ceilingFrame',
    category: 'metal',
    baseColor: '#8a867e',
    roughness: 0.7,
    metalness: 0.1,
    physicalTileSize: { widthMeters: 1, heightMeters: 1 },
  },
  {
    id: 'woodLaminate',
    category: 'wood',
    // WoodFloor043 has plank seams — keep normal restrained for desks/doors.
    baseColor: '#a07c5c',
    roughness: 0.62,
    metalness: 0.02,
    normalStrength: 0.28,
    physicalTileSize: { widthMeters: 2.5, heightMeters: 2.5 },
    maps: {
      albedo: 'wood.color',
      normal: 'wood.normal',
      roughness: 'wood.roughness',
    },
    variantScalars: {
      NEGLECTED: { roughnessAdd: 0.05 },
      ABANDONED: { colorMultiplier: 0.9, roughnessAdd: 0.08 },
      DETERIORATED: { colorMultiplier: 0.82, roughnessAdd: 0.12 },
    },
  },
  {
    id: 'woodDark',
    category: 'wood',
    baseColor: '#6a4e3a',
    roughness: 0.68,
    metalness: 0.03,
    normalStrength: 0.22,
    physicalTileSize: { widthMeters: 2.5, heightMeters: 2.5 },
    maps: {
      albedo: 'wood.color',
      normal: 'wood.normal',
      roughness: 'wood.roughness',
    },
    variantScalars: {
      NEGLECTED: { roughnessAdd: 0.04 },
      ABANDONED: { colorMultiplier: 0.88, roughnessAdd: 0.07 },
      DETERIORATED: { colorMultiplier: 0.8, roughnessAdd: 0.1 },
    },
  },
  {
    id: 'metalPainted',
    category: 'metal',
    // Institutional painted metal — dielectric paint over substrate.
    baseColor: '#8a9098',
    roughness: 0.62,
    metalness: 0.14,
    normalStrength: 0.22,
    physicalTileSize: { widthMeters: 1, heightMeters: 1 },
    maps: {
      albedo: 'metal.color',
      normal: 'metal.normal',
      roughness: 'metal.roughness',
    },
    variantScalars: {
      NEGLECTED: { roughnessAdd: 0.05 },
      ABANDONED: { colorMultiplier: 0.9, roughnessAdd: 0.08, metalnessAdd: -0.04 },
      DETERIORATED: { colorMultiplier: 0.82, roughnessAdd: 0.12, metalnessAdd: -0.06 },
    },
  },
  {
    id: 'metalDark',
    category: 'metal',
    baseColor: '#3a3e44',
    roughness: 0.48,
    metalness: 0.55,
    normalStrength: 0.28,
    physicalTileSize: { widthMeters: 1, heightMeters: 1 },
    maps: {
      albedo: 'metal.color',
      normal: 'metal.normal',
      roughness: 'metal.roughness',
      metalness: 'metal.metalness',
    },
    variantScalars: {
      ABANDONED: { roughnessAdd: 0.1, metalnessAdd: -0.08 },
      DETERIORATED: { roughnessAdd: 0.15, metalnessAdd: -0.12 },
    },
  },
  {
    id: 'corkBoard',
    category: 'plastic',
    // Scalar cork/fabric backing for noticeboards (no photo cork pack yet).
    baseColor: '#c4a574',
    roughness: 0.92,
    metalness: 0.02,
    physicalTileSize: { widthMeters: 1, heightMeters: 1 },
    variantScalars: {
      NEGLECTED: { colorMultiplier: 0.94, roughnessAdd: 0.03 },
      ABANDONED: { colorMultiplier: 0.88, roughnessAdd: 0.06 },
      DETERIORATED: { colorMultiplier: 0.8, roughnessAdd: 0.1 },
    },
  },
  {
    id: 'plastic',
    category: 'plastic',
    baseColor: '#a8abb0',
    roughness: 0.55,
    metalness: 0.05,
    physicalTileSize: { widthMeters: 1, heightMeters: 1 },
    variantScalars: {
      NEGLECTED: { roughnessAdd: 0.05 },
      ABANDONED: { colorMultiplier: 0.92, roughnessAdd: 0.08 },
      DETERIORATED: { colorMultiplier: 0.85, roughnessAdd: 0.12 },
    },
  },
  {
    id: 'plasticDark',
    category: 'plastic',
    baseColor: '#2b2e33',
    roughness: 0.55,
    metalness: 0.08,
    physicalTileSize: { widthMeters: 1, heightMeters: 1 },
    variantScalars: {
      ABANDONED: { roughnessAdd: 0.08 },
      DETERIORATED: { roughnessAdd: 0.12, colorMultiplier: 0.9 },
    },
  },
  {
    id: 'screen',
    category: 'emissive',
    baseColor: '#0b0d10',
    roughness: 0.35,
    metalness: 0.2,
    emissive: '#101820',
    emissiveIntensity: 0.12,
  },
  {
    id: 'glass',
    category: 'glass',
    baseColor: '#9eb6c8',
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  },
  {
    id: 'exteriorNight',
    category: 'emissive',
    baseColor: '#05070b',
    roughness: 1,
    metalness: 0,
    emissive: '#05070b',
    emissiveIntensity: 1,
  },
  {
    id: 'whiteboard',
    category: 'plastic',
    baseColor: '#e8eaec',
    roughness: 0.42,
    metalness: 0.04,
  },
  {
    id: 'fixtureHousing',
    category: 'metal',
    baseColor: '#9e9890',
    roughness: 0.6,
    metalness: 0.18,
  },
  {
    id: 'fixtureGlow',
    category: 'emissive',
    baseColor: '#e8e2d2',
    roughness: 0.85,
    metalness: 0,
    emissive: '#d8c9a0',
    emissiveIntensity: 0.35,
  },
  {
    id: 'signPlate',
    category: 'signage',
    baseColor: '#d8d4cc',
    roughness: 0.72,
    metalness: 0.05,
  },
]

export const REQUIRED_LEGACY_SLOTS: MaterialSlotId[] = [
  'wallPaint',
  'wallDado',
  'baseboard',
  'floor',
  'ceiling',
  'ceilingFrame',
  'woodLaminate',
  'woodDark',
  'metalPainted',
  'metalDark',
  'plastic',
  'plasticDark',
  'screen',
  'glass',
  'exteriorNight',
  'whiteboard',
  'fixtureHousing',
  'fixtureGlow',
  'signPlate',
  'corkBoard',
]

export function getMaterialDefinition(
  id: MaterialSlotId,
): MaterialDefinition | undefined {
  return MATERIAL_DEFINITIONS.find((d) => d.id === id)
}

export function validateMaterialDefinition(def: MaterialDefinition): string[] {
  const errors: string[] = []
  if (def.roughness < 0 || def.roughness > 1) {
    errors.push(`${def.id}: roughness out of range`)
  }
  if (def.metalness < 0 || def.metalness > 1) {
    errors.push(`${def.id}: metalness out of range`)
  }
  if (def.physicalTileSize) {
    if (def.physicalTileSize.widthMeters <= 0 || def.physicalTileSize.heightMeters <= 0) {
      errors.push(`${def.id}: invalid physicalTileSize`)
    }
  }
  if (def.opacity !== undefined && (def.opacity < 0 || def.opacity > 1)) {
    errors.push(`${def.id}: opacity out of range`)
  }
  return errors
}

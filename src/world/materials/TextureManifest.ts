import type { TextureAssetDefinition } from './MaterialTypes'

/**
 * Data-driven texture catalogue.
 * Paths are relative to Vite `base` (`./`) for GitHub Pages compatibility.
 */
export const TEXTURE_MANIFEST: TextureAssetDefinition[] = [
  // --- Painted plaster (pristine walls) — ambientCG PaintedPlaster017 CC0 ---
  // Neutral off-white painted plaster. Do NOT use PaintedPlaster001 (red).
  {
    id: 'plaster.color',
    path: 'assets/textures/architecture/PaintedPlaster017_Color.jpg',
    role: 'albedo',
    isColorData: true,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=PaintedPlaster017',
    attribution: 'ambientCG / Lennart Demes',
  },
  {
    id: 'plaster.normal',
    path: 'assets/textures/architecture/PaintedPlaster017_NormalGL.jpg',
    role: 'normal',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=PaintedPlaster017',
  },
  {
    id: 'plaster.roughness',
    path: 'assets/textures/architecture/PaintedPlaster017_Roughness.jpg',
    role: 'roughness',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=PaintedPlaster017',
  },

  // --- Aged plaster (abandonment) — PaintedPlaster014 CC0 (muted gray) ---
  {
    id: 'plaster.aged.color',
    path: 'assets/textures/decay/PaintedPlaster014_Color.jpg',
    role: 'albedo',
    isColorData: true,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=PaintedPlaster014',
  },
  {
    id: 'plaster.aged.normal',
    path: 'assets/textures/decay/PaintedPlaster014_NormalGL.jpg',
    role: 'normal',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=PaintedPlaster014',
  },
  {
    id: 'plaster.aged.roughness',
    path: 'assets/textures/decay/PaintedPlaster014_Roughness.jpg',
    role: 'roughness',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=PaintedPlaster014',
  },

  // --- Damaged plaster (deterioration+) — PaintedPlaster010 CC0 (dirtier beige-gray) ---
  {
    id: 'plaster.damaged.color',
    path: 'assets/textures/decay/PaintedPlaster010_Color.jpg',
    role: 'albedo',
    isColorData: true,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=PaintedPlaster010',
  },
  {
    id: 'plaster.damaged.normal',
    path: 'assets/textures/decay/PaintedPlaster010_NormalGL.jpg',
    role: 'normal',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=PaintedPlaster010',
  },
  {
    id: 'plaster.damaged.roughness',
    path: 'assets/textures/decay/PaintedPlaster010_Roughness.jpg',
    role: 'roughness',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=PaintedPlaster010',
  },

  // --- Terrazzo floor ---
  {
    id: 'terrazzo.color',
    path: 'assets/textures/flooring/Terrazzo001_Color.jpg',
    role: 'albedo',
    isColorData: true,
    availability: 'available',
    resolution: 1024,
    // Smaller coverage → finer aggregate appearance in corridors.
    physicalCoverageMeters: 1.4,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=Terrazzo001',
  },
  {
    id: 'terrazzo.normal',
    path: 'assets/textures/flooring/Terrazzo001_NormalGL.jpg',
    role: 'normal',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 1.4,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=Terrazzo001',
  },
  {
    id: 'terrazzo.roughness',
    path: 'assets/textures/flooring/Terrazzo001_Roughness.jpg',
    role: 'roughness',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 1.4,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=Terrazzo001',
  },

  // --- Office acoustic ceiling (~3.85 m per ambientCG) ---
  {
    id: 'ceiling.color',
    path: 'assets/textures/ceilings/OfficeCeiling001_Color.jpg',
    role: 'albedo',
    isColorData: true,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 3.85,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=OfficeCeiling001',
  },
  {
    id: 'ceiling.normal',
    path: 'assets/textures/ceilings/OfficeCeiling001_NormalGL.jpg',
    role: 'normal',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 3.85,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=OfficeCeiling001',
  },
  {
    id: 'ceiling.roughness',
    path: 'assets/textures/ceilings/OfficeCeiling001_Roughness.jpg',
    role: 'roughness',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 3.85,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=OfficeCeiling001',
  },

  // --- Wood laminate ---
  {
    id: 'wood.color',
    path: 'assets/textures/wood/WoodFloor043_Color.jpg',
    role: 'albedo',
    isColorData: true,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=WoodFloor043',
  },
  {
    id: 'wood.normal',
    path: 'assets/textures/wood/WoodFloor043_NormalGL.jpg',
    role: 'normal',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=WoodFloor043',
  },
  {
    id: 'wood.roughness',
    path: 'assets/textures/wood/WoodFloor043_Roughness.jpg',
    role: 'roughness',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=WoodFloor043',
  },

  // --- Stair concrete ---
  {
    id: 'concrete.color',
    path: 'assets/textures/architecture/Concrete033_Color.jpg',
    role: 'albedo',
    isColorData: true,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=Concrete033',
  },
  {
    id: 'concrete.normal',
    path: 'assets/textures/architecture/Concrete033_NormalGL.jpg',
    role: 'normal',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=Concrete033',
  },
  {
    id: 'concrete.roughness',
    path: 'assets/textures/architecture/Concrete033_Roughness.jpg',
    role: 'roughness',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 2,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=Concrete033',
  },

  // --- Metal ---
  {
    id: 'metal.color',
    path: 'assets/textures/metal/Metal006_Color.jpg',
    role: 'albedo',
    isColorData: true,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 1,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=Metal006',
  },
  {
    id: 'metal.normal',
    path: 'assets/textures/metal/Metal006_NormalGL.jpg',
    role: 'normal',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 1,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=Metal006',
  },
  {
    id: 'metal.roughness',
    path: 'assets/textures/metal/Metal006_Roughness.jpg',
    role: 'roughness',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 1,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=Metal006',
  },
  {
    id: 'metal.metalness',
    path: 'assets/textures/metal/Metal006_Metalness.jpg',
    role: 'metalness',
    isColorData: false,
    availability: 'available',
    resolution: 1024,
    physicalCoverageMeters: 1,
    wrap: 'repeat',
    license: 'CC0 1.0',
    sourceUrl: 'https://ambientcg.com/view?id=Metal006',
  },
]

export function lookupTextureAsset(
  id: string,
): TextureAssetDefinition | undefined {
  return TEXTURE_MANIFEST.find((e) => e.id === id)
}

export function availableTextureAssets(): TextureAssetDefinition[] {
  return TEXTURE_MANIFEST.filter((e) => e.availability === 'available' && e.path)
}

/** Resolve asset path with Vite base for GitHub Pages project sites. */
export function resolveTextureUrl(relativePath: string): string {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
      ? String(import.meta.env.BASE_URL)
      : './'
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  const normalizedPath = relativePath.replace(/^\.\//, '').replace(/^\//, '')
  return `${normalizedBase}${normalizedPath}`
}

# Material System (Phase 2.1 / 2.1.1 / 2.2)

## Architecture

```text
WorldMaterials.ts          ← facade (createWorldMaterials)
materials/
  MaterialTypes.ts         ← slots, variants, contracts
  MaterialManifest.ts      ← PBR definitions + physical tile sizes
  TextureManifest.ts       ← asset catalogue + Vite-base URL resolver
  TextureLibrary.ts        ← load / cache / procedural fallback
  MaterialFactory.ts       ← MeshStandardMaterial + continuous decay blend
  DecayBands.ts            ← decay → discrete variant mapping
  SurfaceMapping.ts        ← physical UV scaling on geometry
```

## Production decay API

```ts
materials.setDecay(0.5)   // maps + continuous scalars; picks ABANDONED band
materials.getDecay()
materials.setVariant('PRISTINE') // DEV band helper (anchor intensities)
```

`AtmosphereDirector` owns when production decay is applied. See `docs/ENVIRONMENTAL_DECAY.md`.

## Texture loading

1. `getSharedTextureLibrary().preloadAvailable()` loads file-backed maps once.
2. `Game.ensureMaterialsLoaded()` refreshes maps after preload via `setDecay(current)`.
3. Failed / headless loads keep seeded procedural fallbacks.

## Color space

| Map role | Three.js colorSpace |
| --- | --- |
| Albedo / color | `SRGBColorSpace` |
| Normal / roughness / metalness / AO | `NoColorSpace` |

## Variants

| Variant | Wall albedo | Intent |
| --- | --- | --- |
| PRISTINE | PaintedPlaster017 | In-use university (Floor 8) |
| NEGLECTED | 017 + stronger scalars | Wear / neglect (Floors 7–6) |
| ABANDONED | PaintedPlaster014 + scalars | Abandonment (Floors 5–4) |
| DETERIORATED | PaintedPlaster010 + scalars | Severe aging (Floors 3–1) |

Continuous decay differentiates floors that share a band (e.g. Floor 7 vs 6).

## Localized overlays

`src/world/decay/DecayDetailLayer.ts` — deterministic non-colliding stains; not per-wall unique textures.

## Asset budget

- 25 JPG maps @ 1K (added PaintedPlaster010 Color/Normal/Roughness)
- Families: plaster 017, aged 014, damaged 010, terrazzo, ceiling, wood, concrete, metal

## Limitations

- Full peeling / mold atlases deferred.
- WoodFloor043 plank seams remain a laminate compromise.
- AO unused (no uv2).
- No displacement.

# Material System (Phase 2.1 / 2.1.1)

## Architecture

```text
WorldMaterials.ts          ← compatibility facade (createWorldMaterials)
materials/
  MaterialTypes.ts         ← slots, variants, contracts
  MaterialManifest.ts      ← PBR definitions + physical tile sizes
  TextureManifest.ts       ← asset catalogue + Vite-base URL resolver
  TextureLibrary.ts        ← load / cache / procedural fallback
  MaterialFactory.ts       ← MeshStandardMaterial construction + variants
  SurfaceMapping.ts        ← physical UV scaling on geometry
```

`createWorldMaterials()` remains the builder entry point. All Phase 1 slot names are preserved; `stairConcrete` and `corkBoard` are Phase 2 additions.

## Texture loading

1. `getSharedTextureLibrary().preloadAvailable()` loads file-backed maps once.
2. `Game.ensureMaterialsLoaded()` runs on boot and again before Start.
3. After preload, `setVariant(current)` refreshes material map references.
4. Failed or headless loads keep **seeded procedural** fallbacks — gameplay continues.

Texture URLs use `import.meta.env.BASE_URL` + relative `assets/textures/...` so GitHub Pages project sites resolve correctly (`./` base).

## Color space

| Map role | Three.js colorSpace |
| --- | --- |
| Albedo / color | `SRGBColorSpace` |
| Normal / roughness / metalness / AO | `NoColorSpace` |

Normal maps use ambientCG **NormalGL** (OpenGL) convention — matching Three.js defaults. No channel inversion.

## Physical UV scale

Shared textures keep `repeat = (1,1)`. Mesh `BoxGeometry` UVs are scaled by face size ÷ tile size (`applyBoxPhysicalUVs`). This avoids cross-mesh mutation of shared `Texture.repeat`.

Design tile sizes (metres):

| Surface | Tile |
| --- | --- |
| Painted plaster | 2 × 2 |
| Terrazzo floor | 1.4 × 1.4 |
| Office ceiling | 3.85 × 3.85 (ambientCG) |
| Wood laminate | 2.5 × 2.5 |
| Concrete / metal | 2 × 2 / 1 × 1 |

## Variants

`PRISTINE | NEGLECTED | ABANDONED | DETERIORATED`

| Variant | Wall albedo | Intent |
| --- | --- | --- |
| PRISTINE | PaintedPlaster017 (neutral) | In-use university |
| NEGLECTED | Same as pristine + mild scalars | Poor maintenance |
| ABANDONED | PaintedPlaster014 + scalars | Unused / aged |
| DETERIORATED | PaintedPlaster014 + stronger scalars | Severe aging preview |

**Phase 2.1.1 correction:** PaintedPlaster001 (red) must never be assigned to pristine walls. A white color multiplier cannot remove red pigmentation from an albedo map.

DEV: `window.__ATA_DEV__.materials.preview('ABANDONED')` etc. Does not score routes or change narrative. `restore()` / `restart()` return PRISTINE materials. Atmosphere does **not** auto-apply variants in production yet.

## Atmosphere contract

`AtmosphereDirector.getMaterialDecayContract()` exposes `{ variant, decay }` for Phase 2.5. Production still applies **lighting only**.

**Known issue (deferred):** wrong-route floor reset to 8 can select a cleaner atmosphere profile. Intended final design is persistent bounded deterioration.

## Ownership

| Resource | Owner |
| --- | --- |
| File / procedural textures | Shared `TextureLibrary` (survives world rebuild) |
| Slot materials | `WorldMaterialLibrary` (disposed with floor) |
| Dynamic canvas (signs, notices, monitors) | Entity-specific — not replaced by architectural maps |
| Anomaly monitor screens | Independent materials — not shared slots |

## Anomaly / signage compatibility

Architectural variant switches must not replace `screen`, noticeboard papers, or floor-sign `MeshBasicMaterial` text maps. Floor plaques remain driven by `setLogicalFloorLabel`.

## Asset budget (Phase 2.1.1)

- 22 JPG maps @ 1K (same count; plaster family swapped)
- ~16–17 MB compressed on disk (verify with `Get-ChildItem`)
- Families: plaster (017), aged plaster (014), terrazzo, ceiling, wood, concrete, metal

## Limitations

- Not a lighting pass (Phase 2.2).
- Not full corridor decoration (2.3) or furniture GLB (2.4).
- Decay not yet persistent in production gameplay (2.5).
- Some prop meshes still use default BoxGeometry UVs.
- AO maps unused (no uv2 channel yet).
- No displacement (would disagree with collision).
- WoodFloor043 plank seams remain a compromise for laminate until a dedicated desk wood is licensed.

# Asset Credits

All third-party assets used in **ATA: The Loop** must be listed here with source and license.

## Original project content

| Asset | Source | License | Notes |
| --- | --- | --- | --- |
| Procedural geometry / furniture | This project | Original | Under `src/world/` |
| Dynamic canvas signs / noticeboards / clock faces | This project | Original | Runtime-generated |
| Seeded procedural material fallbacks | This project | Original | Headless / missing-map fallbacks |
| Favicon | This project | Original | `public/favicon.svg` |

## Third-party PBR textures (Phase 2.1 / 2.1.1)

All listed packs are **CC0 1.0** from [ambientCG](https://ambientcg.com/) (Lennart Demes). Attribution is not required under CC0; listed for provenance.

Local files are 1K JPG Color / NormalGL / Roughness (Metalness for Metal006 only). Displacement, AO, DX normals, and USD/blend sidecars were **not** redistributed.

| Asset | Source URL | Local path prefix | Maps included | Role / notes |
| --- | --- | --- | --- | --- |
| PaintedPlaster017 | https://ambientcg.com/view?id=PaintedPlaster017 | `public/assets/textures/architecture/PaintedPlaster017_*` | Color, NormalGL, Roughness | **Pristine** institutional walls (neutral off-white). Replaces unsuitable red PaintedPlaster001. |
| PaintedPlaster014 | https://ambientcg.com/view?id=PaintedPlaster014 | `public/assets/textures/decay/PaintedPlaster014_*` | Color, NormalGL, Roughness | **Abandonment** walls (muted gray). Floors 5–4 band. |
| PaintedPlaster010 | https://ambientcg.com/view?id=PaintedPlaster010 | `public/assets/textures/decay/PaintedPlaster010_*` | Color, NormalGL, Roughness | **Deterioration+** walls (dirtier beige-gray). Floors 3–1 band. |
| Terrazzo001 | https://ambientcg.com/view?id=Terrazzo001 | `public/assets/textures/flooring/Terrazzo001_*` | Color, NormalGL, Roughness | Corridor flooring; physical tile ~1.4 m |
| OfficeCeiling001 | https://ambientcg.com/view?id=OfficeCeiling001 | `public/assets/textures/ceilings/OfficeCeiling001_*` | Color, NormalGL, Roughness | Acoustic panel ceiling (~3.85 m) |
| WoodFloor043 | https://ambientcg.com/view?id=WoodFloor043 | `public/assets/textures/wood/WoodFloor043_*` | Color, NormalGL, Roughness | Desk/door laminate stand-in; restrained normals |
| Concrete033 | https://ambientcg.com/view?id=Concrete033 | `public/assets/textures/architecture/Concrete033_*` | Color, NormalGL, Roughness | Stair treads / landings |
| Metal006 | https://ambientcg.com/view?id=Metal006 | `public/assets/textures/metal/Metal006_*` | Color, NormalGL, Roughness, Metalness | Frames, rails, fixtures |

### Removed from active ship (Phase 2.1.1)

| Asset | Reason |
| --- | --- |
| PaintedPlaster001 | Albedo is strongly red (~RGB 201,62,51). Unsuitable for pristine university walls. Not redistributed. |

### Phase 2.2 / 2.2.2 localized decay overlays

| Asset | Source | License | Notes |
| --- | --- | --- | --- |
| Procedural scuff / drip / peel / dust / paper / grime / ceiling / corrosion masks | This project | Original | Runtime `CanvasTexture` via `DetailTextures.ts` |
| Cumulative environmental detail meshes | This project | Original | Data-driven catalog in `EnvironmentalDetailCatalog.ts` |

License text: https://creativecommons.org/publicdomain/zero/1.0/

## Audio (Phase 1.8+)

No licensed recordings are bundled. See `docs/AUDIO_DISCOVERY.md`.

## Libraries (runtime)

| Library | License | Notes |
| --- | --- | --- |
| [three](https://threejs.org/) | MIT | 3D rendering |
| Vite / TypeScript tooling | MIT | Build and type-checking |

## Rules for adding assets

1. Prefer original content created for this project.
2. Verify the license **before** downloading or committing.
3. Record source URL, author, license, local filename, maps, and modifications here.
4. Do not use assets that forbid redistribution or have unclear rights.
5. Prefer CC0; document CC BY attribution when used.
6. Verify **artistic suitability** separately from license (albedo appearance, scale, seams).

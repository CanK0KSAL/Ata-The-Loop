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

## Service corridor models (Phase 2.6)

Both downloads are [Poly Haven CC0 assets](https://polyhaven.com/license). The source glTF buffers and images were checked against the provider's file hashes. Each local GLB embeds the 1K JPEG base colour, tangent normal and packed AO/roughness/metalness maps. The red channel also supplies glTF occlusion. No remote requests are needed during play.

| Model and creator | Local file | In-game use and changes |
| --- | --- | --- |
| [Utility Box 02](https://polyhaven.com/a/utility_box_02) by James Ray Cock | `public/models/utility_box_02.glb` (2,028,064 bytes) | R-2 distribution recess opposite ATA-206. Packed the 6,268-triangle export into a GLB, centred it on the wall mount and applied a uniform 0.88 scale at runtime. |
| [Modular Industrial Pipes 01](https://polyhaven.com/a/modular_industrial_pipes_01) by Jorge Camacho | `public/models/industrial_pipe_02.glb` (2,121,696 bytes) | Retained the 648-triangle pipe 02 module, removed the kit layout and unused parts, packed as GLB. Two full-scale risers share geometry and material behind the access covers. Reduced metallic response for the unprobed recess. |

The fitted grid, horizontal service lines, valve, cable tray, mounts and fallback fittings are original procedural geometry. The straight runs match the corridor bays and avoid shipping the rest of the modular kit.

## Waiting area · Phase 2.7

[Security Camera 01](https://polyhaven.com/a/security_camera_01) by Alexander Otterbeck (model and textures) and Yann Kervran (rigging), [Poly Haven CC0](https://polyhaven.com/license). Local file `public/models/security_camera_01.glb` (1,756,432 bytes). Verified the 1K glTF, buffer and image hashes against the provider metadata. Packed the static camera as one 13,569-triangle mesh. Removed the redundant glass primitive and unused data. Embedded the diffuse, OpenGL normal and ARM JPEGs, sharing ARM for occlusion. The socket checks metre-scale extents, centres the model and adjusts metalness. It retains a procedural fallback on failure.

The vending cabinet, locker bank, door fittings, security desk, wall keys, phone and office chair are original procedural geometry.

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

# Asset Credits

All third-party assets used in **ATA: The Loop** must be listed here with source and license.

## Current assets (Phase 1.1)

| Asset | Source | License | Notes |
| --- | --- | --- | --- |
| Procedural test room geometry | Created for this project | Original | Development fixture in `src/world/TestRoom.ts` |
| Classroom prototype geometry | Created for this project | Original | Architecture + furniture factories under `src/world/` |
| Procedural floor/ceiling/sign/clock textures | Created for this project | Original | Canvas/Data textures in `WorldMaterials` / classroom props |
| Neutral materials / lights | Created for this project | Original | Three.js built-in materials and lights only |
| Favicon | Created for this project | Original | Simple SVG mark in `public/favicon.svg` |

No external 3D models, textures, fonts, or audio files are included through Phase 1.8.

### Audio (Phase 1.8)

No licensed recordings are bundled. `AudioManifest` entries are unavailable placeholders. Future additions under `public/assets/audio/` must be listed here with source, author, license, and attribution before commit. See `docs/AUDIO_DISCOVERY.md`.

## Libraries (runtime)

| Library | License | Notes |
| --- | --- | --- |
| [three](https://threejs.org/) | MIT | 3D rendering |
| Vite / TypeScript tooling | MIT | Build and type-checking (dev/build time) |

## Rules for adding assets

1. Prefer original content created for this project.
2. If using external assets, verify the license **before** downloading or committing.
3. Record source URL, author, license name, and any required attribution in this file.
4. Do not use assets that forbid redistribution, commercial use (if needed later), or require unclear/ unpaid licenses unless explicitly approved.
5. Keep filenames and folder structure documented when assets are added under `public/` or `src/assets/`.

# ATA: The Loop

Browser-based first-person psychological horror game set inside the ATA university building in Warsaw.

Built with **Three.js**, **TypeScript** (strict mode), and **Vite**.

## Requirements

- Node.js 20+ (LTS recommended)
- A modern desktop browser with WebGL support

## Installation

```bash
npm install
```

## Development

```bash
npm run dev
```

Open the URL printed in the terminal (usually `http://localhost:5173`).

## Controls

| Input | Action |
| --- | --- |
| Enter (start screen) | Begin and capture the mouse |
| Mouse | Look around |
| W / A / S / D | Walk |
| Left Shift | Sprint |
| E | Interact (doors) |
| ESC | Pause and release the mouse |
| Resume | Re-capture the mouse and continue |
| F3 (development only) | Toggle collision debug overlays |
| F4 (development only) | Cycle lighting profiles |
| F5 (development only) | Toggle manual access to A for inspection |
| F6 (development only) | Teleport to arrival staircase |
| F7 (development only) | Teleport to descent staircase |
| F8 (development only) | Toggle testing HUD (journey / doors / encounters) |

## Current playable space

**Phase 2.7 · University architecture** — Find a way out of the building.

- Wake in ATA-204, follow the corridor to Staircase B and descend. The first flight leads from Floor 8 to Floor 7.
- Each further descent takes you one floor closer to Floor 0. Staircase A closes behind you once you clear the doorway.
- Encounters are optional. The previous anomaly puzzle and wrong-route reset have been retired.
- Encounters include The Audience (chairs), Still Working (monitors), The Missing Room (sealed doorway), The Watcher (unobserved corridor chair), You Heard It (whiteboard accusations), Behind You (damp footprints and corridor lights), They're All Open (classroom and archive doors)
- The [43.8 m route](docs/FLOOR_PLAN.svg) connects the waiting area, labs, archives and security office across three turns. ATA-206 has a glazed door. Stair B has a normally open fire door.
- The 10.8 m corridor section at ATA-204 and ATA-206 changes from a maintained hallway to an exposed service passage over eight descents. Full restart restores the original architecture.
- DEV testing HUD (F8) for journey inspection — never shipped in production
- Internal-thought subtitles; atmosphere profiles; audio infrastructure (silent until assets)
- See `docs/GAMEPLAY_SYSTEM.md`, `docs/ANOMALY_SYSTEM.md`, `docs/ENVIRONMENTAL_DECAY.md`, `docs/DEV_TESTING_HUD.md`

## Tests

```bash
npm test
```

## Production build

```bash
npm run build
npm run preview
```

## GitHub Pages

Vite `base` is `./` for relative asset paths on GitHub Pages project sites.

## Project structure

```text
src/
  core/Game.ts
  gameplay/
    session/ GameSession
    loop/ progression/ anomalies/ narrative/
    atmosphere/ encounters/ audio/
  player/ physics/ world/ ui/
docs/
  GAMEPLAY_SYSTEM.md ANOMALY_SYSTEM.md NARRATIVE_SYSTEM.md
  ATMOSPHERE_SYSTEM.md AUDIO_SYSTEM.md AUDIO_DISCOVERY.md
  LOOP_SYSTEM.md FLOOR.md STAIRCASES.md …
```

## Current status

See the [floor guide](docs/FLOOR.md), [performance checks](docs/DEV_TESTING_HUD.md) and [model credits](ASSET_CREDITS.md).

- PBR materials + CC0 ambientCG textures + physical UV scaling; see `docs/MATERIAL_SYSTEM.md`
- DEV: `__ATA_DEV__.materials.preview('ABANDONED')` etc.
- Automated tests do **not** establish photorealism or artistic acceptance

Authored floor pacing, narrative scenes and final endings remain future work.

## License

Project source code: to be decided by the author.

Third-party assets must be original or properly licensed. See `ASSET_CREDITS.md`.

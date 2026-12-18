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
| F5 (development only) | Cycle stair access (prologue / loop / dev) |
| F6 (development only) | Teleport to arrival staircase |
| F7 (development only) | Teleport to descent staircase |
| F8 (development only) | Toggle testing HUD (answers / anomaly clues) |

## Current playable space

Default world: **university floor prototype** with Phase **1.8** gameplay.

- ATA-204 awakening → corridor → Stair B → spatial loop → observation attempts
- Entry-relative FORWARD/RETURN decisions; Floor 8→0; anomalies; noticeboard story
- Strong anomalies: The Audience (chairs), Still Working (monitors; teaching), The Missing Room (sealed doorway), The Watcher (unobserved corridor chair), You Heard It (whiteboard accusations), Behind You (corridor lights), They're All Open (classroom and archive doors)
- Progressive environmental decay (persistent across wrong routes; PRISTINE on full restart)
- DEV testing HUD (F8) for anomaly/route inspection — never shipped in production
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

Phase **2.1 — Material & Texture Foundation** is implemented (pending **manual visual** acceptance).

- Week 1 gameplay remains: bidirectional loop, Floor 8→0, anomalies, narrative, thoughts
- PBR materials + CC0 ambientCG textures + physical UV scaling; see `docs/MATERIAL_SYSTEM.md`
- DEV: `__ATA_DEV__.materials.preview('ABANDONED')` etc.
- Automated tests do **not** establish photorealism or artistic acceptance

Next: Phase 2.2 lighting. Deferred: full decay art pass, sound library, final ending.

## License

Project source code: to be decided by the author.

Third-party assets must be original or properly licensed. See `ASSET_CREDITS.md`.

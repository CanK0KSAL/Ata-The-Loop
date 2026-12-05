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

## Current playable space

Default world: **university floor prototype** (Phase 1.6).

- ATA-204 start classroom → L-shaped corridor → ATA-206
- Waiting-area landmarks, locked side rooms, atmospheric lighting profiles
- Two opposite-end straight enclosed staircases (arrival west / descent south)
- Prologue: arrival fire door locked; descent stairs open
- See `docs/FLOOR.md` and `docs/STAIRCASES.md`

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
  player/
  physics/
    CollisionWorld.ts
    WalkSurface.ts
    ...
  world/
    UniversityFloorBuilder.ts
    CorridorBuilder.ts
    FloorConfig.ts
    architecture/StaircaseBuilder.ts
    architecture/StaircaseConfig.ts
    lighting/
    triggers/
    props/
    ...
  ui/
docs/
  FLOOR.md
  STAIRCASES.md
  CLASSROOM.md
  COLLISION.md
  GAME_DESIGN.md
  ROADMAP.md
```

## Current status

Phase **1.7 — Seamless Spatial Loop System** is complete for this milestone.

- Prologue ATA-204 → corridor → Stair B → concealed transfer → Stair A vestibule → same corridor
- Modular `gameplay/loop` controller; directional crossing; no classroom respawn on loops
- Staircase/ceiling baseline from 1.6.4 retained; clock unchanged at 23:47

Still deferred: anomaly judgment (1.8), floor countdown, audio, horror events.  
Automated tests do **not** replace manual visual acceptance. See `docs/LOOP_SYSTEM.md`.

## License

Project source code: to be decided by the author.

Third-party assets must be original or properly licensed. See `ASSET_CREDITS.md`.

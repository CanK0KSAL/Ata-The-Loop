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
| ESC | Pause and release the mouse |
| Resume | Re-capture the mouse and continue |
| F3 (development only) | Toggle collision debug overlays |

## Current playable space

Default world: **university computer classroom prototype** (Phase 1.4).

- Configurable layout (see `docs/CLASSROOM.md`)
- 12 student workstations + instructor area
- Exit door into a temporary vestibule
- Not an exact ATA reconstruction yet — dimensions are tunable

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
  world/
    UniversityFloorBuilder.ts
    CorridorBuilder.ts
    FloorConfig.ts
    ClassroomBuilder.ts
    SecondaryClassroomBuilder.ts
    EntityRegistry.ts
    lighting/
    triggers/
    props/
    architecture/
    furniture/
    TestRoom.ts
  ui/
docs/
  FLOOR.md
  CLASSROOM.md
  COLLISION.md
  GAME_DESIGN.md
  ROADMAP.md
```

## Current status

Phase **1.5.1 — Corridor Redesign & Atmospheric Lighting Correction** is complete for this milestone.

- Spacious L-corridor (~3.4 m / ~30 m) with waiting / classroom / quiet / stair sections
- ACESFilmic lighting + muted materials (no blown-out white walls)
- DEV **F4** cycles NORMAL / UNEASY / NIGHTMARE; **F3** collision debug
- No flashlight

Still deferred: staircases / loop teleport (1.6+), anomalies, audio, horror events.

## License

Project source code: to be decided by the author.

Third-party assets must be original or properly licensed. See `ASSET_CREDITS.md`.

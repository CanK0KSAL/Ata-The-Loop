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

Start the local development server:

```bash
npm run dev
```

Then open the URL printed in the terminal (usually `http://localhost:5173`).

## Production build

Type-check and build static assets:

```bash
npm run build
```

Preview the production build locally:

```bash
npm run preview
```

## GitHub Pages

The Vite `base` option is set to `./` so built asset paths remain relative and work on GitHub Pages project sites.

## Project structure (Phase 1.1)

```text
src/
  main.ts              # Application entry — bootstraps the Game
  style.css            # Fullscreen layout + start screen styles
  core/
    Game.ts            # Renderer, scene, camera, resize, render loop
  world/
    TestRoom.ts        # Temporary indoor test environment
  ui/
    StartScreen.ts     # Minimal HTML start overlay
docs/
  GAME_DESIGN.md       # Concept and design constraints
  ROADMAP.md           # Development phases
ASSET_CREDITS.md       # Asset licenses and attributions
```

## Current status

Phase **1.1 — Project Foundation** is in progress:

- Three.js renderer, scene, and camera
- Delta-time render loop with window resize handling
- Temporary indoor test room
- Minimal start screen

Player movement, anomalies, audio, and the full university map are intentionally not implemented yet.

## License

Project source code: to be decided by the author.

Third-party assets must be original or properly licensed. See `ASSET_CREDITS.md`.

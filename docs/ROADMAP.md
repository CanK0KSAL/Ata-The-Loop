# Development Roadmap

Work proceeds one milestone at a time. Do not implement later-phase features early.

## Phase 1 — Foundation & Locomotion

**Goal:** Stable Three.js project with first-person movement inside a temporary indoor space.

### 1.1 Project Foundation (current)

- Remove Vite demo content
- WebGL renderer, scene, camera
- Modular `Game` class and delta-time render loop
- Window resize handling
- Temporary indoor test room (floor, ceiling, walls, lighting)
- Minimal start screen
- Project documentation and Cursor rules
- GitHub Pages-ready relative asset paths

### 1.2 Player Movement (next)

- Pointer lock first-person look
- WASD locomotion with collision against room bounds
- Sensible walking speed and eye height
- Pause / unlock handling

### 1.3 Interaction & Polish Baseline

- Basic interaction raycast hook
- Frame-time safety / performance baseline for integrated GPUs

## Phase 2 — University Environment

**Goal:** Replace the test box with a believable ATA-inspired interior route suitable for looping.

- Modular corridor / lobby geometry
- Neutral PBR-friendly materials and props (licensed or original)
- Lighting pass for indoor mood
- Collision meshes aligned with visible geometry
- Loop transition point (e.g. door / stair / corridor return)

## Phase 3 — Anomalies & Loop Gameplay

**Goal:** Make the loop meaningful through detectable environmental changes.

- Anomaly definition format and spawn rules
- Subtle vs. overt anomaly categories
- Loop success / failure evaluation
- Escalation across repeated loops
- Minimal UI feedback without breaking immersion

## Phase 4 — Atmosphere, Audio & Release

**Goal:** Ship a polished playable build on GitHub Pages.

- Ambient and event audio (Web Audio / Three.js Audio)
- Horror event timing and pacing pass
- Start / end flow and credits
- Performance and accessibility pass (desktop)
- Final documentation and asset credit verification
- Public GitHub Pages deployment

## Explicit deferrals

Until their phase begins, do **not** implement:

- Player movement (before 1.2)
- Full ATA map (before Phase 2)
- Anomaly system (before Phase 3)
- Audio / advanced horror events (before Phase 4)

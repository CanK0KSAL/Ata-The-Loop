# Development Roadmap

Work proceeds one milestone at a time. Do not implement later-phase features early.

## Phase 1 — Foundation & Locomotion

### 1.1 Project Foundation (done)

### 1.2 Player Movement (done)

### 1.3 Collision System (done)

### 1.4 University Classroom Builder (done)

- Configurable classroom prototype as default playable world
- Architecture + furniture factories with shared materials
- Collision proxies registered with `CollisionWorld`
- Entity registry for future anomaly targeting
- Temporary vestibule beyond classroom exit
- `TestRoom` retained as a development fixture

### 1.4.1 Classroom Gameplay Refinement (done)

- Configurable spawn near first student row + documented look yaw (`0` → instructor / −Z)
- Hinged door pivot, E interact, prompt, collision sync, safe-close API
- Independent monitor screen materials; chair collision refresh on entity reset
- Exit-route tests through open doorway into vestibule

### 1.5 University Corridor & Floor Progression Foundation (done)

- Floor-level builder with L-shaped corridor
- Second accessible classroom + locked side rooms
- Stair connection anchors (blocked; no stair geometry yet)
- Door access modes (interactive / locked / scripted APIs)
- Lighting profile foundation (NORMAL / UNEASY / NIGHTMARE)
- Entity aliases, trigger zones, floor indicator — progression hooks only

### 1.5.1 Corridor Redesign & Atmospheric Lighting Correction (done)

- Wider coherent corridor (~3.4 m, ~30 m walk) with landmark sections
- ACESFilmic tone mapping + muted materials; overexposure fix
- Readable two-sided signage; waiting-area props
- Refined lighting profiles + DEV **F4** cycle

### 1.5.2 Environment Bug Fixes & Signage Refinement (done)

- ATA-206 doorway architectural gap (was sealed by south wall slab)
- Open-door leaf solid at rest poses; mid-swing AABB compromise documented
- Flush sign mounting + fitted text textures; noticeboard content; clock 23:47 API

### 1.6 Stair Connections & Loop Teleport Hooks (next)

- Staircase geometry or convincing transitions at west/east anchors
- Floor-change / loop teleport plumbing (not full anomaly logic)

## Phase 2 — University Environment Expansion

- Broader ATA-inspired interior route suitable for looping
- Stronger lighting mood pass across floor states
- Encounter scripting foundation

## Phase 3 — Anomalies & Loop Gameplay

- Anomaly definition format using entity ids
- Loop evaluation and escalation
- Restore / mutate object states via `EntityRegistry`

## Phase 4 — Atmosphere, Audio & Release

- Audio, pacing, credits, GitHub Pages release polish

## Explicit deferrals

Until their phase begins, do **not** implement:

- Full corridor network (before 1.5+)
- Staircases / looping floors (before Phase 2)
- Anomaly gameplay / audio / horror events (before Phase 3–4)

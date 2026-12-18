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

### 1.6 Staircase System & Loop-Ready Floor Connections (done)

- Opposite-end switchback staircases (arrival west / descent south)
- Walk-surface stair locomotion + railing / well collision
- Prologue fire-door access + DEV F5–F7 inspection controls
- Transition anchors / triggers (no teleport yet)
- See `docs/STAIRCASES.md`

### 1.6.1 Staircase Geometry, Connectivity & Traversal Fix (superseded)

- Elevation model and recovery fixes retained; switchback geometry abandoned in 1.6.2

### 1.6.2 Staircase Rebuild & Architectural Simplification (superseded)

- Straight enclosed flights retained; stringer / east-wall / turn / fake-route issues fixed in 1.6.3

### 1.6.3 Definitive Staircase Repair & Traversal Validation (done)

- Removed oversized stringer; stepped supports under each tread
- Shared `StaircaseProfile` for visible + walk + samples
- Raycast tread visibility tests; real locomotion route harness (no mid-route teleports)
- EW east terminal wall; turn stub opens through `wall.right`
- Walk-surface-first landing transitions; fire-door opening + infill
- See `docs/STAIRCASES.md`

### 1.6.4 Final Staircase Ceiling & Architectural Cleanup (done)

- Continuous corridor / sloped flight / far / turn ceilings (no stepped floating slabs)
- Thin AA flight ceiling proxies for collision; lights mounted to underside
- Ceiling raycast + headroom tests; terminal seal documented as non-interactive
- See `docs/STAIRCASES.md`

### 1.7 Seamless Spatial Loop System (done)

- Prologue → LOOP_ACTIVE; B turn stub → A corridor vestibule forward transfer
- Directional plane crossing, destination validation, trigger rearming
- Typed `LoopTransitionEvent`; emergency recovery kept separate
- Real locomotion integration routes; see `docs/LOOP_SYSTEM.md`

### 1.8 Core Gameplay, Psychological Horror Foundation & Narrative (done — Week 1 close pending manual acceptance)

- Bidirectional loop + entry-relative FORWARD/RETURN scoring
- Floor 8→0 progression, onboarding, anomalies, noticeboards, thoughts
- Atmosphere profiles, encounter scheduler, audio/footstep infrastructure
- Floor 0 ending + restart; see `docs/GAMEPLAY_SYSTEM.md`

### 1.8.1 Player Onboarding, Dynamic Floor Signage & Clarity (done — corrective)

- Logical floor drives all physical floor plaques (both stair approaches)
- Clearer contextual internal thoughts + pause-menu rules reminder
- Teaching anomaly: obvious open ATA-206 door (`the_uninvited`)

## Phase 2 — Visual Transformation (Week 2)

### 2.1 Material & Texture Foundation (accepted baseline)

- PBR material architecture + texture manifest/cache
- Physical UV scaling; CC0 ambientCG 1K maps for high-visibility surfaces
- See `docs/MATERIAL_SYSTEM.md`

### 2.1.1 Material quality audit & navigation clarity (accepted)

- Neutral pristine walls (PaintedPlaster017); decay preview PaintedPlaster014
- Stairwell A/B navigation clarity

### 2.2 Progressive environmental decay (done — pending manual visual acceptance)

- Floor-driven persistent decay integrated with GameSession / AtmosphereDirector
- Continuous material degradation + localized stain overlays
- Wrong-route floor reset preserves peak decay; full restart restores PRISTINE
- DEV `__ATA_DEV__.environment.previewFloor(n)`
- See `docs/ENVIRONMENTAL_DECAY.md`

### 2.2.1 Developer testing HUD (done — pending manual acceptance)

- DEV-only F8 answer overlay: anomaly clue, correct route, decay, recoveries
- `__ATA_DEV__.anomaly.apply(id)` for current-attempt inspection without scoring
- See `docs/DEV_TESTING_HUD.md`

### 2.2.2 Definitive floor-by-floor environmental art (done — pending manual visual acceptance)

- Cumulative stage-gated environmental details (wear → end)
- Third wall albedo band (PaintedPlaster010) for deterioration+
- Distinct presentation fingerprints across Floors 8→1
- See `docs/ENVIRONMENTAL_DECAY.md`

### 2.3 Strong visual and environmental anomalies (in progress)

#### 2.3.1 The Audience (implemented — pending manual visual acceptance)

- Anomaly id `the_audience`: ATA-204 + ATA-206 student chairs face their doorways (one coordinated event)
- Both classroom doors open as presentation aids; chairs remain the primary clue
- Eligible via persistent decay band (~Floors 7–3); atomic restore syncs transforms + colliders
- DEV: `__ATA_DEV__.anomaly.apply('the_audience')`

#### 2.3.2 Still Working (implemented — pending manual visual acceptance)

- Anomaly id `still_working`: ATA-204 + ATA-206 student monitors activate without people
- Proximity bank cascade via EncounterDirector; both doors open
- Replaces `the_uninvited` as the guaranteed teaching anomaly
- DEV: `__ATA_DEV__.anomaly.apply('still_working')`

#### 2.3.2.1 Still Working timing / choreography fix (implemented — pending manual review)

- All monitors start dark; open doors are the pre-activation clue
- ~2.0 m doorway lane trigger (no through-wall / early corridor fire)
- Slow staggered per-monitor timeline (~3.8 s/room); independent room state machines
- Teaching thought deferred until first monitor lights

#### 2.3.3 The Missing Room (implemented — pending manual visual acceptance)

- Anomaly id `the_missing_room`: one classroom doorway sealed by a solid wall insert
- Targets ATA-204 or ATA-206 (one per attempt); occupancy-safe; real collider
- Eligible ~Floors 5–1 via persistent decay; DEV target selection supported
- DEV: `__ATA_DEV__.anomaly.apply('the_missing_room', { target: 'classroom.start' })`

#### 2.3.4 The Watcher (implemented — pending manual visual acceptance)

- Anomaly id `the_watcher`: lone corridor chair (`anomaly.the_watcher.chair`) reacts when unobserved
- First change: rotate to face recorded player position; optional second: safe approach (~1.1 m)
- Observation FOV + occlusion utility; hysteresis; max two authored changes; silent (audio hooks ready)
- Eligible ~Floors 5–1 via persistent decay (≥0.34); does not remove classroom chairs
- DEV: `__ATA_DEV__.anomaly.apply('the_watcher')`

#### 2.3.5 You Heard It (implemented — pending manual visual acceptance)

- Anomaly id `you_heard_it`: ATA-204 / ATA-206 whiteboard handwriting (one coordinated anomaly)
- Messages `YOU HEARD IT.` / `YOU KNEW.`; anomaly-owned CanvasTexture overlays; doors open for discoverability
- Eligible ~Floors 5–1 via persistent decay (≥0.34); optional discovery thought
- DEV: `__ATA_DEV__.anomaly.apply('you_heard_it')`

#### 2.3.6 Behind You (implemented — pending manual visual acceptance)

- Anomaly id `behind_you`: localized fluorescent failures behind movement (both entry sides)
- One initial dark fixture + warning / power-loss / failing events (soft mode skips full-off on late floors)
- Fixture-level overrides; independent tube darkening; L-route projection; navigation-safe
- Eligible ~Floors 5–1 via persistent decay (≥0.34)
- DEV: `__ATA_DEV__.anomaly.apply('behind_you')`

#### 2.3.7 They're All Open (implemented, pending manual acceptance)

- Five hinged doors, including three furnished archive cupboards, participate from either stair.
- Seeded closures respond to movement and observation. One open cupboard preserves evidence.
- Directed leaves retain collision throughout the swing and defer unsafe restoration.
- [Manual evaluation and F8 diagnostics](DEV_TESTING_HUD.md#theyre-all-open)

### 2.4 Observation integrity and session reliability (complete)

Safe restoration, rotated door collision, movement and audio synchronization, pause, restart and ending cleanup.

### 2.5 The Descent (pending manual acceptance)

[One-way progression](GAMEPLAY_SYSTEM.md) supersedes the earlier observation and scoring design. A is arrival only. B repeats Floor 8 once and then leads down to Floor 0. The entry-relative rules in earlier milestone notes are historical.

### 2.6 Authored Horror Progression (future)

## Later content milestones

- Licensed horror sound library + sound-driven encounters
- Final narrative pacing / exit scene
- Release polish

## Explicit deferrals

Do not claim photorealism or manual visual acceptance after automated passes.

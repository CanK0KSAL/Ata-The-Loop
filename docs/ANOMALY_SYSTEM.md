# Anomaly System

## Baseline vs anomaly

The floor baseline combines the shared geometry, narrative stage, persistent environmental decay and lighting. Each encounter temporarily changes that baseline. Restoring an anomaly must **not** wipe noticeboard story, peak decay, or architectural materials.

## Visit lifecycle

1. B transfers the player to A and the session commits the visit.
2. Cancel scheduled actions, restore the old encounter and normalize classroom and cupboard doors.
3. Apply the new floor signs, narrative stage, noticeboards and environmental presentation.
4. Set arrival side A before selecting an encounter. The first arrival on Floor 7 features Still Working. Floor 0 skips selection.

Encounter state and player attention have no effect on progression. The existing attempt IDs used for timers now follow visit IDs.

## Catalogue (current)

| ID | Target | Normal | Anomalous | Notes |
| --- | --- | --- | --- | --- |
| `still_working` | ATA-204 + ATA-206 student monitors (24) | Dim idle screens | Cascading activation + soft fill lights; both doors open | Introductory encounter (2.3.2); proximity banks; eligible ~decay 0.14–0.66; atomic restore |
| `the_uninvited` | `classroom.second.door.main` | Closed | Forced open | Legacy door cue |
| `the_audience` | ATA-204 + ATA-206 student chairs (24 total) | Face whiteboards | All face their room doorways (+ both doors open) | Phase 2.3.1; one encounter across both rooms; eligible ~decay 0.14–0.66; desks unchanged; atomic rollback |
| `the_missing_room` | ATA-204 **or** ATA-206 doorway (one/attempt) | Accessible classroom | Open door → solid wall insert + collider | Phase 2.3.3; spatial; eligible ~decay ≥0.34 (Floors 5–1); occupancy-safe; atomic rollback |
| `the_watcher` | Corridor chair `anomaly.the_watcher.chair` | Empty corridor (no lone chair) | Chair appears; rotates / optionally approaches while unobserved | Phase 2.3.4; scripted/observation-reactive; eligible ~decay ≥0.34; evidence persists |
| `you_heard_it` | ATA-204 + ATA-206 whiteboards | Clean boards | Accusatory handwriting overlays; both doors open | Phase 2.3.5; visual; eligible ~decay ≥0.34; one coordinated anomaly |
| `behind_you` | Corridor lights and floor | Normal corridor pools | Light fails behind you and wet tracks follow | Scripted, eligible at decay ≥0.34 |
| `theyre_all_open` | ATA-204, ATA-206, cupboards 208, 210 and 212 | Interactive classrooms and locked cupboards | Five open doors, selective closures and a cupboard left ajar | Scripted, eligible at decay ≥0.35 |
| `time_is_wrong` | corridor clock | Baseline 23:47 | 03:17 | Easy visual; no audio |
| `impossible_change` | `floor.sign.main` | Visible plaque | Sign hidden | Easy; approach-dependent |
| `occupied_room` | ATA-206 whiteboard | Default yaw | Rotated +0.4 rad | Subtle; room entry helps |
| `closing_door` | ATA-206 door + encounter flag | Closed | Open + proximity slam | Medium; needs approach |

## Phase 2.2 compatibility

Decay materials and stains do not change anomaly truth. Anomaly restore leaves peakDecay intact (covered by integration tests).

Late-stage deterioration can make some visual clues harder (darker walls / dimmer secondary lights). Plaques and notice text remain MeshBasic / high-contrast where possible.

`the_audience` mutates chair transforms/colliders in **both** ATA-204 and ATA-206 as a single attempt anomaly. Restore returns every chair + both door presentation states and must preserve material decay / detail state.

### Still Working (2.3.2)

- **ID:** `still_working` — one encounter for both classrooms.
- **Monitors:** `classroom.monitor.01`–`12` (ATA-204), `classroom.second.monitor.01`–`12` (ATA-206). Each screen uses an independent `MeshStandardMaterial` clone from `ComputerFactory`.
- **Normal appearance:** dark panel `#0b0d10`, emissive `#101820` @ 0.12.
- **Active appearance:** muted desktop tint + shared procedural texture, emissive pale blue-gray @ ~0.92; one soft fill `PointLight` per room (no shadows).
- **Choreography (2.3.2.1):** apply → open both doors → **all screens stay dark (WAITING)**. Valid doorway approach (~2.0 m, corridor/room lane, not through walls) starts an independent per-room timeline: T+0.4 first monitor → staggered row fills (1→4→8→12) → ACTIVE ~4.0 s. Approaching one room never starts the other. Screens stay on until attempt ends.
- On Floor 7 the first monitor activation can trigger `still_working.who`.
- **Audio hooks (no-op until assets):** `still_working.first_monitor`, `.bank`, `.fan`, `.keyboard`.
- **Does not** change chair orientations (separate from `the_audience`).

## Eligibility hooks

Optional `canApply` / `isEligible` on catalogue entries:

- `canApply` — hard prerequisites (entities exist). Failure → never apply, never mark active.
- `isEligible` — stage/decay band for **random** selection. DEV `applySpecific` may bypass eligibility but not `canApply`.

### The Missing Room (2.3.3)

- **ID:** `the_missing_room` — one encounter; one target classroom per attempt.
- **Targets:** `classroom.start` (ATA-204, preferred) or `classroom.second` (ATA-206).
- **Presentation:** Door forced open + scripted access; anomaly-owned wall insert just inside the doorway (shared `wallPaint`, physical UVs); real `collision:missing_room.insert`.
- **Safety:** Rejects apply if the player occupies the target (explicit DEV target never silently swaps).
- **Thought:** Optional `I was just in there.` near ATA-204 sealed door (once).
- **Restore:** Remove collider + mesh geometry; restore captured door open/closed + access/lock.

### The Watcher (2.3.4)

- **ID:** `the_watcher` — one encounter; one anomaly-owned corridor chair.
- **Entity:** `anomaly.the_watcher.chair` / collider `collision:anomaly.the_watcher.chair` via `ChairFactory` (local +Z forward).
- **Initial placement:** Authored EW corridor poses (primary near classroom-section centreline, offset clear of the waiting bench). Occupancy-safe alternate poses.
- **Initial orientation:** Sideways to corridor travel (±Z facing) so the later turn is unmistakable.
- **Evidence:** The lone chair itself is already anomalous; orientation / approach reinforce it. Chair remains until attempt restore.
- **Observation:** `ObservationQuery` — FOV cone (vertical FOV + aspect), expanded potential pad, unobserved margin, multi-point samples, structural occlusion rays (throttled in encounter; fresh check before each transform).
- **Hysteresis:** ~0.45 s sustained observation; ~0.75 s sustained look-away; ≥~2 m separation before changes.
- **State machine:** `WAITING_FOR_FIRST_OBSERVATION` → … → `FIRST_CHANGE_APPLIED` → … → optional `SECOND_CHANGE_APPLIED` / `COMPLETE` / `CANCELLED`.
- **First change:** Instant yaw toward recorded player XZ while confidently unobserved (no visible interpolation).
- **Second change:** Optional ~1.1 m approach toward recorded player if destination is safe, in-corridor, ≥2 m from player, and unobserved; otherwise skipped.
- **Intensity cap:** At most one rotation + one position change per attempt.
- **Eligibility:** `canApply` (valid unoccupied spawn); `isEligible` when applied decay ≥ 0.34.
- **Audio:** Silent; optional hooks `onOrientationChange` / `onPositionChange` for a later pass.
- **Restore:** Remove chair mesh + collider + entity registration; clear encounter state. Does not touch classroom furniture or peak decay.

### You Heard It (2.3.5)

- **ID:** `you_heard_it` — one encounter for both classrooms.
- **Boards:** `classroom.whiteboard` (ATA-204 Group → `.surface` mesh 3.6×1.4) and `classroom.second.whiteboard` (ATA-206 Mesh 3.2×1.3). Alias `classroom.start.whiteboard` maps to the same ATA-204 object.
- **Messages:** ATA-204 `YOU HEARD IT.` · ATA-206 `YOU KNEW.` — anomaly-owned transparent handwriting planes (FrontSide, inset, z-offset), not shared-material edits.
- **Doors:** Both classroom doors opened as presentation aids; staircase doors untouched. Restore uses safe slam when the leaf would hit the player.
- **Thought (optional):** `you_heard_it.know` — “How would anyone know that?” once after approaching a written board (not on apply).
- **Eligibility:** `canApply` (both boards + doors + surfaces); `isEligible` when applied decay ≥ 0.34.
- **Restore:** Dispose overlay meshes / materials / textures; restore door presentation; leave baseline whiteboard materials and decay intact.

### Behind You

- **ID:** `behind_you` — movement-reactive localized fluorescent failures (not total darkness).
- **Fixtures:** `corridor.light.01`–`10` with PointLights `*.point`; groups `light.corridor` / `light.corridor.secondary`.
- **Override model:** `effective = base × profile × atmosphere × fixtureOverride` via `LightGroupRegistry.setFixtureOverride`.
- **Visual tubes:** private `fixtureGlow` material clones (shared library material never mutated).
- **Route:** 43.8 m from A through the lobby, link and laboratory hall to B. Fixtures and steps use cumulative `s` across three turns.
- One primary in the long hall starts dark. After 1.25 m of travel, a pool ahead can dim and recover before a fixture behind reacts. The initial light returns as a rear light dies. Late decay, NIGHTMARE and sparse lighting restore it during the warning and skip the blackout.
- A staggered trail follows the local tangent and narrows around turns. Stop, turn back and hold the view for a second. The last step waits until the whole sole is in frame and unobstructed. The newest three prints darken and remain until the attempt ends.
- Turning corrections are allowed. A net retreat of 0.42 m cancels the last step. Looking away alone cannot restart the gait. Walk farther into the hall to resume it.
- Return travel, classrooms and the security office suspend pursuit. Stair lights stay protected. Cancellation releases the tread texture, geometry, private materials and owned overrides.
- `setBehindYouAudioHooks` accepts `onFootfall(worldPosition)` alongside the existing fixture cues. Footsteps can continue after the electrical sequence ends.
- **Eligibility:** decay ≥ 0.34; `canApply` requires enough baseline-lit non-protected fixtures.

### They're All Open (2.3.7)

All five leaves must be available and clear to open. The encounter captures their poses, animation targets, access, locks and collider registration before applying the seeded angles. A failed application rolls back. Descending B restores the saved state even if the player never saw a door move.

1. **PASS** waits for travel beyond the first selected doorway and a short delay before the leaf accelerates shut.
2. **WATCH** looks for a different visible, unobstructed leaf. It drifts inward, holds, then closes. If the player passes ATA-206 without seeing a suitable leaf, the encounter can skip this beat.
3. **LAST** reserves ATA-206 for a slight movement and a longer pause before closure. One normally locked archive cupboard stays open through completion.

The approach selects 208 from A or 212 from B. Cupboard 210 stays as evidence. Security and stair doors are excluded. The attempt salt varies the angles, delays and motion durations. Manual classroom interaction takes priority. A blocked motion receives two delayed retries before the encounter retires that beat. Removing the anomaly cancels its clock and restores each saved door state when the swing is clear.

The optional `getAllOpen(floor).onCue` hook receives a cue, door ID and world position. Cues are `door_drift`, `door_hesitation`, `door_slam`, `door_impact` and `final_door_closure`. The ordinary door audio binding tracks directed and pending-restoration states silently. This milestone adds no playback or dialogue.

## API

- `beginAttempt()`, `restoreActive()`, `forceNormalNext()`, `forceAnomaly(id)`, `applySpecific(id)` (DEV/tests)

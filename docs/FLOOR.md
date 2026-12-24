# University floor · Phase 2.7

[Open the dimensioned floor plan](FLOOR_PLAN.svg). World +X points east, +Z south. The origin is the centre of ATA-204. The playable floor is reused for every visit. The prologue starts at (0, 0.25) inside ATA-204 and joins the route near its middle. Later arrivals cross the west landing.

## Circulation

`buildCorridorPlan` in `src/world/FloorConfig.ts` defines the ordered route, four connected hall rectangles, door and room anchors and Watcher candidates. The builder, collision surfaces, encounter distance projection and walking tests use this plan. From A to B the centreline is **43.80 m**, up from 28 m. Stair flights and classroom aisles are excluded.

| Run | Start → end (x, z) in metres | Length | Clear width before fittings |
| --- | --- | ---: | ---: |
| Student waiting | (−16.40, 1.18) → (−7.35, 1.18) | 9.05 | 4.40 |
| Blind link | (−7.35, 1.18) → (−7.35, 6.88) | 5.70 | 2.80 |
| Teaching corridor | (−7.35, 6.88) → (8.30, 6.88) | 15.65 | 3.40 |
| Archives to B | (8.30, 6.88) → (8.30, 20.28) | 13.40 | 3.40 |

Eye-level structural rays along the first three runs meet walls after 10.45, 7.40 and 17.35 m. The final axis looks down an open stair to its far wall at 22.60 m. A direct ray from A to B hits the waiting room wall at 3.60 m. The opposed piers in the 10.8 m service section leave 2.30 m clear. The structural ceiling is at 3.10 m, with suspended grids at 2.845 m and 2.69 m.

## Rooms and thresholds

- Waiting has a bench, clock, noticeboard, lockers, drinks machine, camera and the 208 records cupboard. The blind link leads to the labs. The east turn leads past 210, 212, security and the ventilation cabinet.
- ATA-204 (8 × 10 m) has a solid door at (0, 5). ATA-206 (6.4 × 8 m) opens at (2.8, 8.58). Its door has a 235 × 770 mm glazed cutout centred at 1.53 m. The four timber sections and metal beads share the hinge. The whole leaf remains solid to the player. A Missing Room insert blocks the view.
- The security office spans X 10.18–14.03 and Z 13.28–17.08. Its inward leaf at Z 14.33 leaves room to turn west of the desk. Use E from either side. The desk, swivel chair and filing cabinet have collision proxies. `security.door.main`, `security.desk`, `security.chair`, `security.phone`, `security.keyboard`, `security.monitor.01`, `security.monitor.02`, `security.document`, `security.keypanel`, `security.cabinet` and `security.light` are stable anchors. The displays are static.
- Each stair has two 1.80 m landings, a 5.60 m run and a 2.20 m turn. The safe corridor-side landing centres are (−17.39, 1.18) and (8.30, 21.27). The B transfer plane at (10.41, −3.40, 28.85) leads to A at (−17.12, 0, 1.18). A closes after safe exit. The normally open [B fire door](STAIRCASES.md) can be gated by a visit owner.

## Rendering

The scene checks the camera against each opening before rendering. It projects conservative horizontal bounds for desks, chairs and computers, leaving individual encounter flags intact. Interior views retain all workstations. Oblique views outside the closed 206 aperture and views behind the lobby turn skip hidden furniture. The office desk group is suppressed behind its closed door. Bounds allow some overdraw near thresholds. There are no per-prop scene raycasts or glass refraction.

Static fittings share draw calls by finish and visibility lifetime. The office has one ceiling light. The corridor uses ten supported fixtures, with a cooler classroom run and warmer waiting and service lights. See [production deterioration](ENVIRONMENTAL_DECAY.md), [asset sources](../ASSET_CREDITS.md) and [renderer diagnostics](DEV_TESTING_HUD.md).

The three archive cupboards use real openings through the wall and dado, with headers, floors, ceilings, side walls and backs. The full-width lower cabinets prevent entry behind the shelving. Their doors normally stay locked. They're All Open can move the leaves without changing stair access.

## Door collision

Manual and directed doors retain a solid leaf throughout the swing. Diagonal poses use an oriented collision box. See [door sweep safety](COLLISION.md#directed-doors).

After a successful loop, `GameSession` cancels the old encounter, restores its temporary state and restores the authored classroom and cupboard defaults before selecting another anomaly. The loop separately owns the stair access. Narrative progress and deterioration persist. Full restart returns to the prologue spawn, resets both stair access and ordinary doors, and clears deterioration. A blocked restore waits at the current solid pose until the swing clears. A door awaiting restoration cannot be captured by a new encounter.

### ATA-206 doorway fix (1.5.2)

Root cause: `corridor.wall.ew.south.west` was a continuous slab from the west end to the NS junction, sealing the ATA-206 opening. The wall is now segmented with a real door gap + header.

## Lighting profiles

`LightGroupRegistry` + `LightingProfiles`:

| Profile | Intent |
| --- | --- |
| NORMAL | Late-night university, navigable, no blown whites |
| UNEASY | Dimmer, less uniform, still comfortable |
| NIGHTMARE | Much darker; secondary fixtures off; route still readable |

### DEV control

In development builds, press **F4** to cycle `NORMAL → UNEASY → NIGHTMARE`.  
(**F3** still toggles collision debug.)  
(**F5–F7** stair access / teleports — see `docs/STAIRCASES.md`.)

AtmosphereDirector selects the production presentation after each descent.

## Landmark entity ids (examples)

- `floor.sign.main`
- `corridor.sign.ata204` / `corridor.sign.ata206`
- `corridor.noticeboard.01`–`03`
- `corridor.bench.01`, `corridor.clock.01`, `corridor.bin.01`, `corridor.extinguisher.01`
- `corridor.light.01`…
- `classroom.start.*` aliases, `classroom.second.*`
- `room.locked.0N.door`
- `floor.stair.west` / `east` (aliases `arrival` / `descent`)
- `staircase.arrival.firedoor`, `staircase.descent.firedoor`, `staircase.*.light.01`, `staircase.*.sign`
- `trigger.stair.arrival` / `trigger.stair.descent` (location metadata only)

## Deferred

Authored story gates, external sound and final narrative scenes.

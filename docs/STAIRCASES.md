# Staircases (Phase 1.6.4)

Straight **enclosed** single-flight staircases. Shared `buildStaircaseProfile` drives visible geometry, supports, walk surfaces, handrails, ceilings, and route samples.

## Layout

| Stair | Role | Attach | Elevations (corridor Y = 0) |
| --- | --- | --- | --- |
| **A** west | Arrival only | `corridor-at-bottom` | Corridor **0** → upper **+3.4** |
| **B** south stub | Descent only | `corridor-at-top` | Corridor **0** → lower **−3.4** |

Both instances share `buildStaircase` / `StaircaseConfig`.

## Dimensions

| Parameter | Value |
| --- | --- |
| Clear width | **1.8 m** |
| Rise | **3.4 m** (20 × 0.17) |
| Tread depth | **0.28 m** |
| Flight run | **5.6 m** (20 × 0.28) |
| Landings | ≥ **1.8 m** deep |
| Turn stub | ~2.2 m enclosed 90° beyond far landing |
| Headroom | **2.5 m** |
| Handrail height | **0.92 m** above walking surface |

## Visible vs collision

| Layer | Purpose |
| --- | --- |
| Individual tread / riser meshes | **Visible only** — never registered as colliders |
| Stepped supports under each tread | Visual structure — tops ≤ tread underside |
| Continuous ceiling (flat + sloped + flat) | **Visible**; flight slope is visual-only |
| Thin AA ceiling proxies along flight | **Collision only** — invisible overlapping plates |
| `WalkSurface` ramp + landing flats | **Collision only** — invisible in gameplay |
| Landing / wall AABBs | Solid structure (landings use walk surfaces, not thick floor AABBs) |

**Removed (1.6.3):** oversized rectangular `structure.stringer` that covered the flight.  
**Removed (1.6.4):** five disconnected stepped `ceiling.flight.0N` slabs (floating platforms / black seams).

F3 still shows collider AABBs (not the cosmetic treads).

## Ceiling

| Segment | Construction |
| --- | --- |
| Corridor landing | Horizontal slab, underside = corridorY + **2.5 m** |
| Flight | One continuous sloped slab from profile rise/run (`hypot` length, midpoint, `atan2` rotation) |
| Far landing | Horizontal slab, underside = farY + **2.5 m** |
| Turn stub | Horizontal at far landing headroom |

Sloped mesh is **not** registered as a collider (rotated AABB would seal the well). Headroom proxies are thin overlapping AA boxes on the underside.

## Turn stub / terminal seal

- Opening is cut in **`wall.right`** (+X), segmented around the pedestrian bay.
- **`wall.far`** is fully sealed.
- Continuous floor / walls / ceiling.
- **`terminal.seal`** is a **decorative structural panel**, not a `DoorController` door. It does not open. It closes the unfinished stub so the world is not exposed.
- Preferred loop route (Phase 1.7) uses the reachable `hiddenTransition` anchor inside the stub — not classroom recovery and not a player-operated door every loop.
- Emergency recovery remains separate from intentional loop transitions.

## Entrances

- Structural entrance wall with left / right / header slabs
- Opening ≈ 1.8–1.9 m × 2.4 m
- **A:** fire door (`fireDoorWidth` × `fireDoorHeight`) + structural side/header **infill** inside the opening
- **B** has a normally open 1.10 × 2.15 m hinged fire door, a panic bar and a green exit plate. Both sides use E. A current visit owner can call `blockDescent(token, reason)` to lock the door and veto the transfer. If the player already crossed into B the route out stays usable. Closure waits until the doorway and sweep are clear. A valid release restores the open pose automatically, deferring while the capsule touches the leaf. Old release callbacks cannot clear another visit's gate. No production story gate is scheduled.

## Corridor seal

Main EW east terminal wall: `corridor.wall.ew.east` at `ewMaxX + wallThickness/2`, spanning `ewNorthZ`–`ewSouthZ`. Does not block the south turn into the NS quiet wing.

## Recovery

`worldMinY = lowestValidY − 1.5` ≈ **−4.9**  
Lowest valid walk (B far landing) = **−3.4**  
Valid traversal must produce **zero** recovery events.  
Diagnostics: feet before recover, active walk surface, grounded, destination (`CollisionWorld.getLastRecoveryDiagnostic` / `__ATA_GAME__`).

## Spatial loop (Phase 2.5)

- Prologue: wake in ATA-204 once; locked fire door on A; walk corridor → descend B.
- Forward transfer: B turn stub (`y≈−3.4`) → A corridor vestibule (`y=0`); fire door opens.
- `terminal.seal` stays beyond the activation plane (non-interactive).
- A closes and locks after safe exit. Its corridor-side recovery checkpoint remains accessible.
- See `docs/LOOP_SYSTEM.md`.

## Clock

Canvas circular dial on `CircleGeometry` (no square plate). Baseline **23:47**. Unchanged in 1.6.3.

## DEV

| Key | Action |
| --- | --- |
| F5 | Toggle manual A access without enabling reverse progression |
| F6 / F7 | Teleport to A / B corridor landings |
| F3 / F4 | Collision / lighting |

## Testing

Route tests use `traverseRoute` / `walkToWaypoint` — one spawn, then real locomotion only (no mid-route teleports). Raycast tests validate visible tread tops for both orientations.

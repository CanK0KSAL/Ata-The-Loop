# University Floor Prototype (Phase 1.5)

Default playable world: a **single prototype floor** connecting the start computer classroom to a corridor network and a second accessible lecture room.

This is foundation geometry for future loop / anomaly / encounter systems — **not** final horror content.

## Implemented now

| System | Status |
| --- | --- |
| Start computer classroom (Phase 1.4/1.4.1) | Embedded, vestibule removed |
| L-shaped corridor (~24 m walk target, 2.6 m wide) | Yes |
| Second accessible classroom (`ATA-206`) | Yes |
| Locked inaccessible side rooms | Yes (stubs + locked doors) |
| Stair connection anchors | Yes (`floor.stair.west` / `east`) — **blocked**, no stairs yet |
| Door access modes | `interactive` / `locked` / `scripted` APIs |
| Lighting profiles | `NORMAL` (default), `UNEASY`, `NIGHTMARE` foundation |
| Entity + trigger registries | Addressable ids + inactive trigger volumes |
| Flashlight | **Not** implemented (by design) |

## Layout (classroom origin)

- **Start room** at origin; exit door on **+Z** into the corridor.
- **East–west corridor** flush with the classroom south face, with a **north–south bend** so the full floor is not visible at once.
- **Second classroom** south of the east spur; door faces back into the corridor.
- **West / east stair anchors** sealed with temporary blocker walls for Phase 1.6.

Walking path: wake in ATA-204 → aisle → corridor → explore bend / locked doors / floor sign → optionally enter ATA-206.

## Door collision compromise

Solid leaf AABBs are registered **only while nearly closed**. Open doorways do not keep a fat rotated AABB.

Closing refuses / aborts if the player overlaps the **closed doorway** volume or the **current swinging leaf** AABB. Visual leaf may still pass through the capsule briefly; physics will not. Same rules from both sides of the door.

## Lighting

`LightGroupRegistry` + `LightingProfiles`:

- Groups: `light.ambient`, `light.hemi`, `light.classroom.start`, `light.classroom.second`, `light.corridor`
- Default profile: **NORMAL** (navigable, no pitch black)
- Profiles scale group intensities for future floor-state mood (uneasy → nightmare)

No flashlight. Oppressive mood comes from balance, not blindness.

## Progression readiness (not gameplay yet)

- Configurable `floorLabel` / `floorName` (`floor.sign.main`)
- Stable ids for lights, noticeboards, whiteboards, doors, stairs
- Trigger zones registered but inactive (`trigger.*`)
- Door API: open / close / lock / unlock / slam / restoreDefaultState

## Deferred

Stair geometry, loop teleport, anomaly decisions, audio, horror scripting, characters, blood/whiteboard horror text.

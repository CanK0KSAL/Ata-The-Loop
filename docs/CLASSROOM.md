# Classroom Prototype (Phase 1.4 / 1.4.1)

The default playable environment is a **configurable university computer classroom**.

This is a prototype layout for development and future ATA tuning — **not** an exact reconstruction of a photographed ATA room.

## Default dimensions (metres)

| Property | Default |
| --- | --- |
| Interior width (X) | 8.0 |
| Interior length (Z) | 10.0 |
| Ceiling height (Y) | 3.1 |
| Wall thickness | 0.18 |
| Door | 1.0 × 2.1 |
| Windows | 4 on the east wall |
| Student desks | 1.20 × 0.65 × 0.75 |
| Layout | 3 rows × 4 desks + instructor station |
| Centre aisle | 1.4 wide |

Override via `mergeClassroomConfig({ ... })` / `buildClassroom({ ... })`.

## Layout

- **South wall (+Z):** exit door into a temporary vestibule/landing (full corridor in Phase 1.5)
- **North wall (−Z):** whiteboard, projector, instructor desk
- **East wall (+X):** four window openings with night exterior + radiators
- **West wall (−X):** solid painted wall with clock / outlets

## Player spawn (Phase 1.4.1)

The player is a student who has fallen asleep at a workstation.

Defaults (`ClassroomConfig`):

| Knob | Default | Meaning |
| --- | --- | --- |
| `spawnFeetX/Y/Z` | `0 / 0 / 0.25` | Capsule feet in the **centre aisle** near the **first student row**, clear of desks/chairs |
| `spawnYawRadians` | `0` | Look toward **−Z** (instructor / whiteboard) |
| `doorInteractDistance` | `2.25` | Max eye–door distance for E / prompt |

Yaw `0` faces the instructor. Yaw `Math.PI` faces the exit (+Z). Documentation and `Game` use the same convention.

From spawn, walk the centre aisle **toward +Z** to reach the rear exit.

## Door interaction

- Hinged leaf (`DoorFactory` + `DoorController`) rotates about the side pivot, not the leaf centre.
- Handles are visible on both sides.
- **E** toggles the focused door while looking at it within `doorInteractDistance`.
- A small bottom-centre prompt appears when a door is focusable.
- Leaf collision is registered only near the closed pose; when open the leaf AABB is removed so the doorway stays walkable (no permanent fat AABB block).
- Closing is refused (or aborted mid-animation) if the player capsule occupies the closed doorway volume.
- Scripted helpers: `open()`, `close(player)`, `toggle(player)`, `slamClosed(player)` — no horror/audio events yet.

## Materials & entities

- Monitor **screens** use cloned materials so one workstation can change independently.
- Geometry and non-screen materials remain shared where independence is unnecessary.
- `EntityRegistry` stores original transforms; chair entities link to their collision proxies so `reset()` / `refreshCollision()` updates AABB bounds.

## Configuration entry points

- `src/world/ClassroomConfig.ts` — dimensions, spawn, door interact distance
- `src/world/ClassroomBuilder.ts` — assembly
- `src/world/architecture/DoorFactory.ts` — hinged door mesh
- `src/world/interaction/DoorController.ts` — motion + collision sync API
- `src/world/interaction/DoorInteraction.ts` — look/proximity + E
- Factories under `src/world/architecture/` and `src/world/furniture/`
- Materials in `src/world/WorldMaterials.ts`
- Anomaly-ready ids via `EntityRegistry`

## Collision

Structural meshes and furniture **proxies** register with `CollisionWorld`. Door **frames** are always solid; the **leaf** proxy is managed by `DoorController`. Small props (keyboards, outlets, glass) are visual-only.

## Floor integration (Phase 1.5)

When embedded in `buildUniversityFloor()`:

- Vestibule is omitted; the south door opens directly into the corridor
- Fill lights are owned by the floor `LightGroupRegistry`
- Aliases such as `classroom.start.door.main` / `classroom.start.whiteboard` are registered

Standalone `buildClassroom()` still builds a vestibule for isolated classroom tests.

## Development fixture

`createTestRoom()` from Phase 1.3 remains available for collision experiments, but is no longer the default world loaded by `Game`.

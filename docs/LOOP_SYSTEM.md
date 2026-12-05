# Spatial Loop System (Phase 1.7 / 1.8)

## Overview

ATA: The Loop’s impossible-space illusion: after descending Staircase B, a concealed directional transition places the player in Staircase A’s corridor vestibule so they re-enter the same university corridor. The classroom is only the **prologue** spawn — never the loop destination.

```text
PROLOGUE:  ATA-204 → corridor → Stair B ↓ → turn stub ══╗
                                                       ║ concealed transfer
LOOP:      corridor ← Stair A vestibule ←──────────────╝
           └──────────→ Stair B ↓ → … (repeat)
```

## State machine

| Stage | Meaning |
| --- | --- |
| `PROLOGUE` | Fire door A locked; intentional count 0; spawn ATA-204 |
| `LOOP_ACTIVE` | After first successful forward transfer; A fire door unlocked/open |

Pause/resume does **not** reset loop state. `Game.restartGameplay()` / `LoopController.resetToPrologue()` restores prologue.

## Forward route (implemented)

1. Descend B to lower landing (`y ≈ −3.4`).
2. Enter +X turn stub.
3. Cross activation plane (before `terminal.seal`).
4. Map into A corridor landing (`y = 0`), facing into the main corridor (+X).
5. Walk out through the open fire door into the corridor.

**Perceived vertical descent per forward loop:** ≈ **3.4 m** (one B flight).  
No second full flight is required after the transfer.

### Frames (derived live from floor geometry)

| Frame | Role | Ground Y | Forward |
| --- | --- | --- | --- |
| `loop.source.descent.turn` | B turn stub plane | `farSafe.y` (−3.4) | Into stub (world +X) |
| `loop.dest.arrival.corridor` | A vestibule | `0` | Out to corridor (world +X) |

Exact world origins are built by `buildLoopRouteFrames()` — inspect `__ATA_GAME__.getDebugInfo().loop`.

## Terminal seal

`*.terminal.seal` remains a **non-interactive structural panel** beyond the activation plane. It does not open and is not required for the loop. It only blocks unfinished void past the transition.

## Mapping

- Preserve lateral offset, relative yaw, pitch, horizontal velocity basis.
- Preserve ground-relative height (clamped); sample destination walk surface.
- `PlayerController.relocateForLoop` settles without zeroing mapped velocity.
- No fade / overlay / cutscene.

## Activation

Swept segment–plane crossing (`detectForwardCrossing`): previous signed distance &lt; 0, current ≥ 0, within lateral/vertical bounds. No E key.

After success: disarm → require leaving source region → rearm. Secondary cooldown ≈ 0.35 s.

## Destination validation

`CollisionWorld.isPositionSafe` + walk-surface sample. Failure: no counter bump, no prologue completion, DEV reason string — never classroom recovery as a stand-in.

## Emergency recovery (separate)

Intentional loop ≠ recovery. Recovery still uses `worldMinY ≈ −4.9`. After `LOOP_ACTIVE`, recovery checkpoint prefers A corridor safe.

## Return route (Phase 1.8 — shipped)

Complementary mapping using the same `mapPoseAcrossFrames` maths:

| Frame | Role | Ground Y | Forward |
| --- | --- | --- | --- |
| `loop.source.arrival.return` | Into A vestibule from corridor | `0` | Toward stair (−corridor exit) |
| `loop.dest.descent.corridor` | B corridor landing | `0` | Out into NS wing |

Return is enabled after the first successful intentional transfer. Logical FORWARD/RETURN depends on **entry side** (see `docs/GAMEPLAY_SYSTEM.md`), not permanent A/B labels.

### Door presentation status

Preferred natural door-mediated concealment was investigated. **Reliable visual concealment without compromising the accepted remap was not claimed this milestone.** The working coordinate remap remains the transition. Opening/closing doors never scores; only plane crossing scores. Documented limitation: short remap can still feel abrupt.

## DEV

| API | Notes |
| --- | --- |
| `__ATA_GAME__.getDebugInfo().loop` / `.session` | Loop + progression/anomaly/narrative |
| `__ATA_DEV__` | Seed / force anomaly / preview / restart |
| F6 / F7 | External reposition → `notifyExternalReposition()` (not counted) |

## Tests

- Pure frame maths: `LoopTransition.test.ts`
- Controller arming / reject / reset: `LoopController.test.ts`
- Real locomotion routes: `LoopIntegration.test.ts`
- Full gameplay routes: `GameplayIntegration.test.ts`

## Known limitations

- Transition remains instantaneous coordinate remap (no wormhole mesh / fade).
- Door-mediated presentation deferred pending reliable occlusion architecture.
- Concealment relies on matching materials/lighting in short stubs; manual visual check required.

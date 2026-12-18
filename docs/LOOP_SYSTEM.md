# Spatial Loop System (Phase 2.5)

## Overview

ATA: The Loop’s impossible-space illusion: after descending Staircase B, a concealed directional transition places the player in Staircase A’s corridor vestibule so they re-enter the same university corridor. The classroom is only the **prologue** spawn — never the loop destination.

```text
PROLOGUE:  ATA-204 → corridor → Stair B ↓ → turn stub ══╗
                                                       ║ concealed transfer
LOOP:      corridor ← Stair A vestibule ←──────────────╝
           └──────────→ Stair B ↓ → … (repeat)
```

## Descent from B

A has no transition source. Only a successful physical crossing of B increments the transfer number. The first transfer establishes the repetition. See [the journey model](GAMEPLAY_SYSTEM.md).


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

A crossing disarms the trigger. A sample at least 0.2 m back on the approach side rearms it. Successful transfers also start a 0.35 s cooldown. Repositioning and recovery rebase the sample.

## Destination validation

`CollisionWorld.isPositionSafe` + walk-surface sample. Failure: no counter bump, no prologue completion, DEV reason string — never classroom recovery as a stand-in.

## Arrival and recovery

The fire door starts locked. Validation samples the landing with the open leaf, then restores its exact previous pose before committing. A successful transfer opens A under scripted control. E is inactive until the door has shut and reports Locked.

The exit plane is the corridor face of the entrance wall. The player centre must pass it by the capsule radius plus 8 cm. The whole swing must be clear before closure. Each animation step retains rotated collision and checks the swept segment. Moving back into the threshold interrupts closure. The latch engages only on full closure and can emit the optional onArrivalLocked hook.

Emergency recovery uses the classroom spawn in the prologue. After a transfer the checkpoint lies on the corridor centreline beyond the door reach, capsule radius and 10 cm of clearance. It remains accessible with A locked. Recovery cannot advance the visit.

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
- Concealment relies on matching materials/lighting in short stubs; manual visual check required.

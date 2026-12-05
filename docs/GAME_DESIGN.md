# ATA: The Loop — Game Design

## Concept

**ATA: The Loop** is a browser-based first-person psychological horror game set inside the ATA university building in Warsaw at night.

The player is a student who fell asleep in a computer classroom and woke up late. After leaving the room and trying to go downstairs, they keep returning to the same floor.

The experience draws structural inspiration from looping observation horror (*The Exit 8*, *P.T.*) but must remain original in environment, story, events, and implementation.

## What the game is / is not

| Is | Is not |
| --- | --- |
| Anomaly detection + environmental storytelling | Combat / weapons |
| Psychological atmosphere with occasional scripted encounters | Puzzle-heavy escape room |
| Player-driven observation of what feels “wrong” | Pure walking simulator |
| Sparse protagonist reactions on **major** events only | Constant voiced narration of every anomaly |
| Progressive oppressive lighting (still navigable) | Flashlight / pitch-black maze |

## Core fantasy

You are alone in a familiar university interior that no longer behaves reliably. Corridors repeat. Details drift. The building feels like it remembers you.

## Intended loop (future phases)

1. Inspect the current floor.
2. Decide whether it contains an anomaly.
3. If normal → continue downstairs.
4. If abnormal → turn back.
5. Survive increasingly disturbing psychological events.
6. Reach Floor 0 and leave the building.

**Phase 1.7 implements the spatial loop only** (B→A concealed transfer, repeatable corridor).  
Anomaly judgment / correct-route scoring remains Phase 1.8+.

## Design pillars

1. **Observation over combat** — no weapons, killing, or combat systems.
2. **Familiar becoming wrong** — realistic university spaces that slowly break expectation.
3. **Player notices anomalies** — the game should not spoil subtle changes via protagonist commentary.
4. **Gradual dread** — lighting and space feel more hostile over time before explicit set pieces.
5. **Original implementation** — mechanics and narrative must not copy other games beat-for-beat.

## Player experience

- First-person desktop browser gameplay
- Keyboard + mouse (WASD, sprint, look, **E** for doors)
- Short, replayable loop runs rather than a large open world
- Psychological unease through environmental anomalies, not jump-scare spam

## Setting

- Location: ATA university building, Warsaw
- Visual tone: contemporary realistic interior (no retro/pixel style)
- Scale: focused interior routes suitable for a looping horror vignette

## Non-goals

- Multiplayer
- Backend / accounts / database
- Combat, inventory shooters, or action combat loops
- Mobile-first controls (desktop browser is the target)
- Flashlight system

## Technology constraints

- Three.js + TypeScript + Vite
- Modular front-end architecture
- GitHub Pages deployment
- Performance-friendly on integrated laptop GPUs
- Original or properly licensed assets only

## Locomotion (Phase 1.2)

- Eye height: 1.70 m — Walk 2.4 m/s — Sprint 4.2 m/s — FOV 75°
- Subtle procedural head bob (cosmetic only)

## Collision (Phase 1.3)

Capsule 1.80 m × 0.30 m radius against `CollisionWorld` AABBs. See `docs/COLLISION.md`.

## Classroom (Phase 1.4 / 1.4.1)

Configurable computer classroom start room. Spawn near the first student row, look yaw `0` toward the instructor (−Z). Hinged door with E interact. See `docs/CLASSROOM.md`.

## University floor (Phase 1.5 / 1.5.1)

Default world is a full prototype floor: start classroom → spacious corridor (with bend and landmarks) → second classroom, locked rooms, stair anchors, lighting profiles, entity/trigger readiness. See `docs/FLOOR.md`.

Night lighting uses ACESFilmic tone mapping and profile-driven intensities. The environment should feel like a university late at night — navigable, slightly worn, increasingly oppressive across profiles — never a bright showroom and never pitch black.

## Current milestone note

Phase **1.5.1** corridor redesign and lighting correction is complete. Still deferred: staircases / loop teleport (1.6+), anomaly gameplay, audio, horror event scripting.

# Gameplay System (Phase 1.8)

## Overview

Phase 1.8 establishes the complete Week 1 gameplay foundation: session flow, floor progression, entry-relative route decisions, natural onboarding, Floor 0 completion, and restart.

Orchestration lives in `src/gameplay/session/GameSession.ts`. `Game.ts` owns rendering, input lock, and UI shells.

## Session UI states

| State | Meaning |
| --- | --- |
| `START_SCREEN` | Before Enter |
| `PLAYING` | Active gameplay |
| `PAUSED` | Orthogonal pause (pointer unlock) |
| `VICTORY` | Floor 0 reached; ending screen |

Progression phases (inside `ProgressionController`): `PROLOGUE` → `ONBOARDING` → `OBSERVATION` → `FINAL_SEQUENCE` → `VICTORY`.

## Progression rules

- Start Floor **8**. Classroom awakening once per session.
- First intentional spatial loop = **onboarding** (unscored, floor stays 8).
- Scored attempts:
  - No anomaly → **FORWARD** correct, **RETURN** incorrect
  - Anomaly present → **RETURN** correct, **FORWARD** incorrect
- Correct → `floor = floor - 1`
- Incorrect → `floor = 8` (never respawn ATA-204)
- Floor **0** → final sequence / victory

Wrong decisions reset **progression floor only**. Narrative stage, delivered thoughts, and atmosphere deterioration persist until full restart.

## Entry-relative routes

Physical planes are not permanently FORWARD/RETURN:

| Entry side | B→A (`forward`) | A→B (`return`) |
| --- | --- | --- |
| A | FORWARD | RETURN |
| B | RETURN | FORWARD |

See `docs/LOOP_SYSTEM.md` for spatial mapping.

## Physical floor signage (Phase 1.8.1)

Authoritative logical floor drives canvas plaques via `setLogicalFloorLabel`:

| Entity | Location |
| --- | --- |
| `floor.sign.main` | Corridor near arrival (A / west) |
| `floor.sign.descent` | Corridor near descent (B / south) |
| `staircase.arrival.sign` | Inside arrival vestibule |
| `staircase.descent.sign` | Inside descent vestibule |

All four stay synchronized. Floor label changes are **not** anomalies.

## Onboarding (no instructional noticeboard)

1. Wake in ATA-204 — internal thoughts only.
2. Descend B → first impossible loop.
3. Thoughts: back here + still eighth floor (sign feedback).
4. First scored attempt: **normal** (discover floor decrement → Floor 7).
5. Second scored attempt: teaching anomaly (`still_working` — empty classrooms, monitors activate) + “Those computers were off / turn back” thought.
6. First incorrect → “Eight again?” + full rules clarification.
7. Pause menu keeps a short optional rules reminder.

After teaching, correct answers are no longer narrated.

## Restart

`Game.restartGameplay()` / `GameSession.restart()` restores progression, narrative, atmosphere, anomalies, encounters, audio, thoughts, and prologue loop state; player returns to ATA-204 spawn.

## DEV

`window.__ATA_GAME__.getDebugInfo()` and `window.__ATA_DEV__` expose seed, force normal/anomaly, atmosphere/thought preview, restart. DEV actions do not score decisions.

## Known limitations

- Door-mediated loop presentation deferred; coordinate remap remains the transition (see LOOP_SYSTEM).
- No licensed horror audio yet — systems degrade silently.
- Atmosphere is lighting/profile based; full material decay is Week 2.

# Anomaly System (Phase 1.8)

## Baseline vs anomaly

**Observation baseline** = canonical world + current narrative state + current atmosphere profile.

Attempt-specific anomalies layer on top. Restoring an anomaly must **not** wipe noticeboard story or atmosphere lighting.

Ordinary darkness, story documents, and permanent deterioration are **not** scored anomalies.

## Lifecycle

`AnomalyDirector` selects at most one decision-relevant anomaly per observation attempt, applies it, then restores on successful boundary / restart.

Restore covers entity visibility/transforms, door slam/open, clock time, and encounter flags.

## Selection defaults

- Seeded Mulberry32 RNG
- First scored attempt: normal
- Second: guaranteed teaching anomaly
- Later: ~55% anomaly chance with consecutive normal/anomaly caps
- Recent-id avoidance; `requiresAudio` excluded until assets exist

## Catalogue (Week 1)

| ID | Evidence |
| --- | --- |
| `the_uninvited` | ATA-206 door open (**teaching**) |
| `time_is_wrong` | Corridor clock → 03:17 |
| `impossible_change` | Main corridor floor sign hidden (not a floor-number change) |
| `occupied_room` | Second classroom whiteboard rotated |
| `closing_door` | Open door + proximity slam encounter |

Logical floor plaque updates are baseline progression, never scored anomalies.

## API

- `beginAttempt()`, `restoreActive()`, `forceNormalNext()`, `forceAnomaly(id)`, `applySpecific(id)` (DEV/tests)

# The Descent · Phase 2.5

Daniel wakes in ATA-204 and needs to get out. Walk through the classroom door, follow the corridor to B and descend to the turn at the bottom. The same building reappears beyond A. The first repetition is ordinary. On later visits the player can investigate disturbances or walk past them.

**Logical journey**  8 → 8 → 7 → 6 → 5 → 4 → 3 → 2 → 1 → 0

Phase 2.5 retires entry-relative route decisions, anomaly scoring, failure counters and the Floor 8 penalty. Opening a door, noticing an encounter and returning up an unfinished descent have no effect on progression.

## Session flow

- `PROLOGUE` starts with visit 0, A locked and B open.
- `DESCENT` begins on visit 1 with the repeated Floor 8. Visits 2–9 each complete one floor of descent. The physical transfer number is the visit ID. The controller rejects skipped or repeated IDs.
- `VICTORY` begins at Floor 0. No new encounter starts. Play Again and Menu reset the whole session, including encounter work, temporary ownership, gates, recovery, thoughts, lighting and decay. Preferences survive.
- Pause freezes simulation, including door motion, scheduled actions and subtitles. The temporary final thought can play over the ending screen.

[LoopController](LOOP_SYSTEM.md) validates and relocates before notifying GameSession. The session rebases footsteps, commits the visit, cancels the old encounter, restores snapshots and normalizes ordinary doors. The loop retains ownership of A. Signs, stage, noticeboards and atmosphere are synchronized before selection. AnomalyDirector alone reports the active encounter. The ordinary first repetition is followed by Still Working, then the existing seeded selection with ordinary visits and decay eligibility. DEV overrides remain available.

## Future authored gates

B has no entrance door. The default is open on every playable visit. No physical barrier or mandatory scene is active yet. Capture the visit token when the encounter starts, before scheduling work.

```ts
const visit = progression.getVisitToken()
const release = progression.blockDescent(visit, 'archive-projector')
// Call on either completion or cancellation.
release?.()
```

A stale token, occupied gate, blank reason or completed journey returns null. A release only affects its own gate. Restart invalidates tokens even when the new visit number matches. A blocked crossing leaves B navigable. Step back more than 20 cm and cross again after release. Future scenes must communicate the block through the environment before the player reaches the lower landing. F8 shows the current reason.

## Physical floor signage

The session passes each logical floor to `setLogicalFloorLabel` to update the canvas plaques.

| Entity | Location |
| --- | --- |
| `floor.sign.main` | Corridor near arrival (A / west) |
| `floor.sign.descent` | Corridor near descent (B / south) |
| `staircase.arrival.sign` | Inside arrival vestibule |
| `staircase.descent.sign` | Inside descent vestibule |

All four labels stay synchronized.

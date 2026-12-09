# Anomaly System

## Baseline vs anomaly

**Observation baseline** = canonical world geometry  
+ persistent narrative stage  
+ **persistent environmental decay**  
+ atmosphere / lighting presentation.

Attempt-specific anomalies layer on top. Restoring an anomaly must **not** wipe noticeboard story, peak decay, or architectural materials.

Ordinary darkness, story documents, aged walls, and permanent deterioration are **not** scored anomalies.

## Lifecycle (observation boundary)

1. Remove previous attempt-specific anomaly  
2. Cancel previous encounter resources  
3. Resolve progression result (already scored)  
4. Update persistent narrative / peak decay  
5. Apply environmental baseline (`materials.setDecay`, stains, lights)  
6. Apply narrative noticeboards  
7. Select / apply new attempt anomaly  
8. Spatial transition already completed by `LoopController`

## Catalogue (current)

| ID | Target | Normal | Anomalous | Notes |
| --- | --- | --- | --- | --- |
| `the_uninvited` | `classroom.second.door.main` | Closed | Forced open | Teaching; obvious from corridor |
| `the_audience` | ATA-204 + ATA-206 student chairs (24 total) | Face whiteboards | All face their room doorways (+ both doors open) | Phase 2.3.1; one anomaly / one decision; eligible ~decay 0.14–0.66; desks unchanged; atomic rollback |
| `time_is_wrong` | corridor clock | Baseline 23:47 | 03:17 | Easy visual; no audio |
| `impossible_change` | `floor.sign.main` | Visible plaque | Sign hidden | Easy; approach-dependent |
| `occupied_room` | ATA-206 whiteboard | Default yaw | Rotated +0.4 rad | Subtle; room entry helps |
| `closing_door` | ATA-206 door + encounter flag | Closed | Open + proximity slam | Medium; needs approach |

## Phase 2.2 compatibility

Decay materials and stains do not change anomaly truth. Anomaly restore leaves peakDecay intact (covered by integration tests).

Late-stage deterioration can make some visual clues harder (darker walls / dimmer secondary lights). Plaques and notice text remain MeshBasic / high-contrast where possible.

`the_audience` mutates chair transforms/colliders in **both** ATA-204 and ATA-206 as a single attempt anomaly. Restore returns every chair + both door presentation states and must preserve material decay / detail state.

## Eligibility hooks

Optional `canApply` / `isEligible` on catalogue entries:

- `canApply` — hard prerequisites (entities exist). Failure → never apply, never mark active.
- `isEligible` — stage/decay band for **random** selection. DEV `applySpecific` may bypass eligibility but not `canApply`.

## Remaining Phase 2.3 candidates (not implemented yet)

- Unexpected multi-monitor activation (`still_working`)
- Impossible solid wall behind a classroom door (`the_missing_room`)
- Chair orientation change when unobserved (`the_watcher`)
- Player-directed whiteboard writing (`you_heard_it`)
- Sequential lights reacting to movement (`behind_you`)
- Multi-door open state (`they_are_all_open`)

Weak catalogue entries will be rebalanced as stronger replacements land.

## API

- `beginAttempt()`, `restoreActive()`, `forceNormalNext()`, `forceAnomaly(id)`, `applySpecific(id)` (DEV/tests)

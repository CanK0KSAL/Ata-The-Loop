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
| `time_is_wrong` | corridor clock | Baseline 23:47 | 03:17 | Easy visual; no audio |
| `impossible_change` | `floor.sign.main` | Visible plaque | Sign hidden | Easy; approach-dependent |
| `occupied_room` | ATA-206 whiteboard | Default yaw | Rotated +0.4 rad | Subtle; room entry helps |
| `closing_door` | ATA-206 door + encounter flag | Closed | Open + proximity slam | Medium; needs approach |

## Phase 2.2 compatibility

Decay materials and stains do not change anomaly truth. Anomaly restore leaves peakDecay intact (covered by integration tests).

Late-stage deterioration can make some visual clues harder (darker walls / dimmer secondary lights). Plaques and notice text remain MeshBasic / high-contrast where possible.

## Recommendations for Phase 2.3 (not implemented now)

- All classroom chairs facing the doorway  
- Unexpected multi-monitor activation  
- Impossible solid wall behind a classroom door  
- Chair orientation change when unobserved  
- Player-directed whiteboard writing  
- Sequential lights reacting to movement  

Current catalogue is too subtle for mid/late floors; prioritize large-silhouette spatial contradictions over small prop tweaks.

## API

- `beginAttempt()`, `restoreActive()`, `forceNormalNext()`, `forceAnomaly(id)`, `applySpecific(id)` (DEV/tests)

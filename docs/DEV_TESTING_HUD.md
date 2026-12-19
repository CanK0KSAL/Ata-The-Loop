# Developer Testing HUD (Phase 2.6)

DEV-only upper-left journey overlay for rapid gameplay and visual inspection.

## Production safety

- Constructed only when `import.meta.env.DEV` is true.
- Never mounted in production builds.
- Not exposed through pause menu, subtitles, or player settings.
- `pointer-events: none` — does not steal mouse look or door interaction.

## Toggle

| Input | Action |
| --- | --- |
| **F8** | Show / hide testing HUD (default: shown in local DEV) |

```js
__ATA_DEV__.hud.toggle()
__ATA_DEV__.hud.snapshot()
__ATA_DEV__.performance()
```

The performance snapshot reports the last rendered frame's draw calls and triangles, resident geometry and texture counts, service architecture state and model load status. Compare the same camera and door positions. A closed opaque classroom door hides the workstation group only from outside that room. Any hinge movement restores it. F3 shows the permanent service collision proxies.

## Displayed fields

Live values from `GameSession.getDevInspectionSnapshot()`:

- Phase, narrative stage, logical floor, visit ID and completed descents
- B availability, named gate reason and trigger readiness
- A motion and lock state, pending door restorations and emergency recoveries
- Encounter ID, target, clues and encounter-specific diagnostics
- Atmosphere, material variant, active details, preview flag, applied and peak decay

F5 toggles manual access to A. Returning to scripted control inside A allows safe exit. F6 and F7 rebase the player and footstep samples. Only walking through the lower B boundary can advance the journey.

## Anomaly inspection commands

```js
__ATA_DEV__.anomaly.list()
__ATA_DEV__.anomaly.active()
__ATA_DEV__.anomaly.apply('time_is_wrong')  // current attempt
__ATA_DEV__.anomaly.apply('the_audience')   // ATA-204 + ATA-206 chairs face doorways
__ATA_DEV__.anomaly.apply('still_working')  // empty classrooms: monitors activate
__ATA_DEV__.anomaly.apply('the_missing_room')
__ATA_DEV__.anomaly.apply('the_missing_room', { target: 'classroom.start' })
__ATA_DEV__.anomaly.apply('the_missing_room', { target: 'classroom.second' })
__ATA_DEV__.anomaly.apply('the_watcher')    // lone corridor chair (observation-reactive)
__ATA_DEV__.anomaly.apply('you_heard_it')   // ATA-204 / ATA-206 accusatory whiteboard writing
__ATA_DEV__.anomaly.apply('behind_you')     // walk down the hall, stop and look back
__ATA_DEV__.anomaly.apply('theyre_all_open') // start clear of all five door swings
__ATA_DEV__.anomaly.apply(null)             // normal baseline
__ATA_DEV__.forceAnomaly('time_is_wrong')   // queue next beginAttempt
__ATA_DEV__.forceNormal()                   // queue next beginAttempt normal
```

Explicit `the_missing_room` targets reject (no silent substitute) if you are standing inside that classroom.

When `the_audience` is active, F8 shows:

```text
ANOMALY: The Audience
TARGETS: ATA-204 and ATA-206
CLUE: All student chairs face their room entrances
DIAG: ATA-204: 12 chairs; ATA-206: 12 chairs
```

When `still_working` is active, F8 shows live per-room diagnostics:

```text
ANOMALY: Still Working
TARGETS: ATA-204 and ATA-206
CLUE: Computer monitors activate in empty classrooms
DIAG: ATA-204: 0/12 (WAITING, …) · ATA-206: 1/12 (ACTIVATING, stage 1, t=0.4s, prox=1, lane=1) | pending:k
```

`__ATA_DEV__.anomaly.apply('still_working')` arms WAITING rooms only — it does not skip the approach choreography.

When `the_missing_room` is active, F8 shows the live target (ATA-204 or ATA-206) and insert/collider/door diagnostics.

When `the_watcher` is active, F8 shows live encounter diagnostics:

```text
ANOMALY: The Watcher
TARGETS: Corridor chair (classroom-section-center)
CLUE: A lone chair in the corridor changes when unobserved
PHASE: WAITING_FOR_FIRST_LOOK_AWAY
OBSERVED: No
POTENTIALLY VISIBLE: No
OCCLUDED: No
LOOK-AWAY TIME: 0.40s
DISTANCE: 3.20m
ROTATION CHANGE: pending
POSITION CHANGE: pending
COLLIDER: Active
```

`the_watcher` rejects apply if every authored spawn is player-occupied (no teleport).

When `you_heard_it` is active, F8 shows:

```text
ANOMALY: You Heard It
TARGETS: ATA-204 and ATA-206 whiteboards
CLUE: Both classrooms contain accusatory writing
DIAG: layers=2 msgs=YOU HEARD IT. / YOU KNEW. thought=0
```

When `behind_you` is active, F8 shows the lighting phase, entry side, route distance, footfall count, gaze state and fixture overrides. Walk 8–10 m from A, stop, turn back and hold for a second. The footfall count should increase once and stay fixed until you turn away and advance.

### They're All Open

Stand in the corridor, away from the doorways. Run the first two commands together. Repeat with Floor 1 after clearing the anomaly.

```js
__ATA_DEV__.environment.previewFloor(4)
__ATA_DEV__.anomaly.apply('theyre_all_open')
```

Walk past an open doorway and look along the hall. Watch a second door drift and hesitate. Check ATA-206 last. F8 shows the arrival stair, participating IDs, beat, movement phase, door counts, pending target, obstruction and surviving evidence. One locked cupboard should remain ajar. Descend B to check that no directed motion survives the transfer.

Clear the anomaly while standing in an open classroom threshold. The leaf should wait until the player steps clear. Restore the environment when finished.

```js
__ATA_DEV__.anomaly.apply(null)
__ATA_DEV__.environment.restore()
```

## Environment previews (no progression change)

```js
__ATA_DEV__.environment.previewFloor(8)  // 0%
__ATA_DEV__.environment.previewFloor(6)  // 25%
__ATA_DEV__.environment.previewFloor(4)  // 50%
__ATA_DEV__.environment.previewFloor(2)  // 80%
__ATA_DEV__.environment.previewFloor(1)  // 100%
__ATA_DEV__.environment.restore()
__ATA_DEV__.environment.peakDecay()
```

## Other DEV helpers

```js
__ATA_DEV__.preparePlaythrough({ seed: 1 })
__ATA_DEV__.restart()
__ATA_DEV__.help()
__ATA_DEV__.snapshot()
```

F3–F7 shortcuts remain: collision debug, lighting, stair access, stair teleports.

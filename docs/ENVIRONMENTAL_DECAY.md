# Environmental Decay (Phase 2.2 / 2.2.2)

## Why Phase 2.2 looked flat on most floors

Root causes (confirmed in code):

1. **Single albedo cliff at ~0.32** — `materialVariantFromDecay` kept PaintedPlaster017 until decay ≥ 0.32 (Floor 5), then swapped to PaintedPlaster014. Floors 7–6 shared the same maps; Floors 4–1 shared the same aged maps.
2. **Lighting cliff at the same threshold** — UNEASY profile only from ABANDONED onward.
3. **Detail layer was opacity-ramped circular stains** — twelve similar blobs whose only difference was opacity, not cumulative authored content.
4. **Continuous scalars alone** were too subtle under corridor lighting to read as distinct stages.

Phase 2.2.2 keeps Floor 8 pristine and adds **cumulative stage-gated geometry + a third wall albedo band**.

## Floor decay parameters

Phase 2.7 keeps PaintedPlaster017 on the main paint and dado across all floors. Scalar wear and lighting remain continuous. Only local masks by pipe leaks and wall returns use the aged and damaged plaster maps. The waiting hall and south wing use a higher suspended grid. At 0.50 a longer strip opens under the cable ladder. At 0.65 further separated wall areas fail. At 0.80 the ceiling opens across the route, while door signs and walking surfaces stay in place.

| Floor | Decay | Material band | Local plaster | Env details |
| --- | --- | --- | --- | --- |
| 8 | 0.00 | PRISTINE | PaintedPlaster017 | 0 |
| 7 | 0.15 | NEGLECTED | 017 + wear scalars | Wear: baseboard dirt, door scuffs, floor marks |
| 6 | 0.25 | NEGLECTED | 017 + stronger scalars | + moisture drips, ceiling discolor, bench dust |
| 5 | 0.35 | ABANDONED | PaintedPlaster014 | + paper debris, corner dust |
| 4 | 0.50 | ABANDONED | 014 + stronger | + peeling paint, threshold dust, more paper |
| 3 | 0.65 | DETERIORATED | PaintedPlaster010 | + damaged ceiling panels, corrosion, large damp |
| 2 | 0.80 | DETERIORATED | 010 + heavier | + heavy peel, debris clusters, fixture aging |
| 1 | 1.00 | DETERIORATED | 010 max | + end-stage wall/ceiling/damp extras |
| 0 | ending | restrained | ending contract | not max-damage |

## Architecture

```text
AtmosphereDirector.applyPresentation
  → materials.setDecay(decay)          // maps + continuous scalars
  → corridor.serviceBay.setDecay(decay)
  → corridor.details.setDecay(decay)
  → decayDetails.setDecay(decay)       // cumulative catalog visibility
  → lights profile + lightingScale
```

Catalog: `EnvironmentalDetailCatalog.ts` — stable IDs, `minDecay`, reusable instances.  
Textures: procedural masks in `DetailTextures.ts` (non-circular scuff/drip/peel/…).

## Service corridor (Phase 2.6)

The east–west hall at ATA-204 and ATA-206 uses one permanent frame, backed by the existing slab. The suspended grid is 2.69 m high. The opposed piers leave 2.30 m between structural faces. Permanent collision proxies cover the piers, beams and both service recesses. Changing a preview never changes the collision world.

| Production decay | Physical state |
| --- | --- |
| Below 0.35 | Occupied. Complete ceiling, closed riser covers, two grilles and three supported lights. |
| 0.35 to below 0.80 | Neglected. A failed coupling exposes a pipe run, one panel sags, and damp tracks reach the floor. |
| 0.80 and above | Service. Most infill and both covers are gone. The slab, risers, cable tray, heating valve and hangers are exposed. |

`AtmosphereDirector` applies the same presentation to production, preview, restore and restart. Preview does not advance the visit. Fixtures 04–06 retain their IDs for Behind You. ServiceModels loads the camera and two service GLBs once per floor build and releases shared resources when that build is disposed. Failed or incompatible models leave the built-in fittings visible.

## Persistence

Floor 8 starts pristine. Only committed descents advance the baseline.
Full restart / `atmosphere.reset()` → PRISTINE, 0 details.

## DEV

```js
__ATA_DEV__.environment.previewFloor(8) // … through 1
__ATA_DEV__.environment.restore()
__ATA_DEV__.hud.snapshot()  // VARIANT, DECAY, DETAILS n/m
```

F8 testing HUD shows active detail counts and material variant.

## Phase 2.3 anomaly status

| Candidate | Status | Notes |
| --- | --- | --- |
| THE AUDIENCE (`the_audience`) | **Implemented (2.3.1)** | ATA-204 + ATA-206 (24 chairs) face their doorways; collider sync; decay preserved |
| STILL WORKING (`still_working`) | **Implemented (2.3.2)** | ATA-204 + ATA-206 (24 monitors) activate; screen mats only; decay preserved |
| THE MISSING ROOM (`the_missing_room`) | **Implemented (2.3.3)** | One classroom doorway sealed; insert uses shared `wallPaint` (tracks decay) |
| THE WATCHER (`the_watcher`) | **Implemented (2.3.4)** | Anomaly-owned corridor chair; shared chair materials track decay |
| YOU HEARD IT (`you_heard_it`) | **Implemented (2.3.5)** | Overlay writing only; shared whiteboard material / decay unchanged |
| BEHIND YOU (`behind_you`) | **Implemented (2.3.6)** | Fixture overrides only; does not re-enable profile-disabled lights |
| THEY'RE ALL OPEN (`theyre_all_open`) | **Implemented (2.3.7)** | Directed classroom and archive doors retain their original sweep and restoration rules |

## Interrupted routines (Phase 2.8)

The atmosphere director applies the same deterministic poses in play and in previews. Starting on 7, a shifted keyboard and moisture interrupt the clean baseline. On 6 a locker stands ajar, a page drops and the bench moves. On 5 the drinks display dies, the chair shifts and the service grille comes off. On 4 an unfinished repair lies beside the active leak. On 3 the bench has been dragged aside, the noticeboard is off its fixings, lockers hang at different angles and the receiver is off the hook. On 2 exposed runs, cable loops, a loose rail and an open drawer complete the service level.

On 1 the ATA-206 rails, stiles and selected room finishes use independent materials. The existing lab light and local guide fixtures retain profile and encounter multipliers. Door state, the glass sightline, screens and the missing-room insert keep their existing owners. Ending and restart restore the original surfaces. Locker, bench, drawer, board and chair poses refresh their registered collision bounds. Loose papers and cables use static batches outside the walking envelope.

## Limitations

- Procedural masks, not photoreal peel atlases.
- Furniture dust is approximate world placement, not per-desk UV paint.
- The revised lighting and suspended ceiling cover only the classroom section.
- Artistic acceptance requires desktop comparison of Floors 8→1.

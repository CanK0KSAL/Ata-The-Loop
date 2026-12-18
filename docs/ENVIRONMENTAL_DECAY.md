# Environmental Decay (Phase 2.2 / 2.2.2)

## Why Phase 2.2 looked flat on most floors

Root causes (confirmed in code):

1. **Single albedo cliff at ~0.32** — `materialVariantFromDecay` kept PaintedPlaster017 until decay ≥ 0.32 (Floor 5), then swapped to PaintedPlaster014. Floors 7–6 shared the same maps; Floors 4–1 shared the same aged maps.
2. **Lighting cliff at the same threshold** — UNEASY profile only from ABANDONED onward.
3. **Detail layer was opacity-ramped circular stains** — twelve similar blobs whose only difference was opacity, not cumulative authored content.
4. **Continuous scalars alone** were too subtle under corridor lighting to read as distinct stages.

Phase 2.2.2 keeps Floor 8 pristine and adds **cumulative stage-gated geometry + a third wall albedo band**.

## Floor decay parameters

| Floor | Decay | Material band | Wall albedo | Env details |
| --- | --- | --- | --- | --- |
| 8 | 0.00 | PRISTINE | PaintedPlaster017 | 0 |
| 7 | 0.15 | NEGLECTED | 017 + wear scalars | Wear: baseboard dirt, door scuffs, floor marks |
| 6 | 0.25 | NEGLECTED | 017 + stronger scalars | + moisture drips, ceiling discolor, bench dust |
| 5 | 0.35 | ABANDONED | PaintedPlaster014 | + paper debris, corner dust |
| 4 | 0.50 | ABANDONED | 014 + stronger | + peeling paint, desk dust, more paper |
| 3 | 0.65 | DETERIORATED | PaintedPlaster010 | + damaged ceiling panels, corrosion, large damp |
| 2 | 0.80 | DETERIORATED | 010 + heavier | + heavy peel, debris clusters, fixture aging |
| 1 | 1.00 | DETERIORATED | 010 max | + end-stage wall/ceiling/damp extras |
| 0 | ending | restrained | ending contract | not max-damage |

## Architecture

```text
AtmosphereDirector.applyPresentation
  → materials.setDecay(decay)          // maps + continuous scalars
  → decayDetails.setDecay(decay)       // cumulative catalog visibility
  → lights profile + lightingScale
```

Catalog: `EnvironmentalDetailCatalog.ts` — stable IDs, `minDecay`, reusable instances.  
Textures: procedural masks in `DetailTextures.ts` (non-circular scuff/drip/peel/…).

## Persistence

Both visits to Floor 8 are pristine. Only committed descents advance the baseline.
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
| THEY ARE ALL OPEN | Not yet | Multi-door encounter timing |

## Limitations

- Procedural masks, not photoreal peel atlases.
- Furniture dust is approximate world placement, not per-desk UV paint.
- Lighting overhaul still Phase 2.4.
- Artistic acceptance requires desktop comparison of Floors 8→1.

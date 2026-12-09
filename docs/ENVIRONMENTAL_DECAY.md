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

Wrong route → Floor 8 plaques, peakDecay kept, details stay.  
Full restart / `atmosphere.reset()` → PRISTINE, 0 details.

## DEV

```js
__ATA_DEV__.environment.previewFloor(8) // … through 1
__ATA_DEV__.environment.restore()
__ATA_DEV__.hud.snapshot()  // VARIANT, DECAY, DETAILS n/m
```

F8 testing HUD shows active detail counts and material variant.

## Phase 2.3 anomaly candidates (assessment only)

| Candidate | Entities / APIs | Collision | Visibility | Notes |
| --- | --- | --- | --- | --- |
| THE AUDIENCE | Classroom chair meshes in builders; need addressable chair IDs | None if rotate in place | Both entries if ATA-206 open / visible through door | Requires chair entity IDs (may need registry work) |
| STILL WORKING | Monitor `screen` materials; classroom PC groups | None | Room approach | Easy; emissive spike on existing screens |
| THE MISSING ROOM | Door + wall segment; CollisionWorld register/remove | **High** — must seal walk + restore | Corridor face-on | Hardest; temporary collider + hide room |
| THE WATCHER | Single chair entity + player LOS / behind-camera check | None | Timing-sensitive | Needs observation helper |
| YOU HEARD IT | Whiteboard canvas / text texture API | None | Classroom entry | Strong silhouette; good teaching replacement |
| BEHIND YOU | LightGroupRegistry setGroupEnabled | None | Whole floor | Must not be confused with baseline decay dimming |
| THEY ARE ALL OPEN | DoorController open/slam on multiple doors | Door leaf colliders | Corridor | EncounterDirector timing |

Do not implement these in 2.2.2. Keep current catalogue until 2.3 acceptance.

## Limitations

- Procedural masks, not photoreal peel atlases.
- Furniture dust is approximate world placement, not per-desk UV paint.
- Lighting overhaul still Phase 2.4.
- Artistic acceptance requires desktop comparison of Floors 8→1.

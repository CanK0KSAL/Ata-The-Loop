# Atmosphere System

## Profiles

| Profile | Typical decay band | Lighting profile |
| --- | --- | --- |
| PRISTINE | ~0.00 | NORMAL |
| NEGLECTED | ~0.15–0.30 | NORMAL |
| ABANDONED | ~0.32–0.55 | UNEASY |
| DETERIORATED | ~0.58–1.00 | UNEASY |
| FINAL_SILENCE | Floor 0 ending | NIGHTMARE |

Profiles are derived from **persistent peak decay**, not from the logical floor plaque alone.

## Tension (actively integrated)

| Parameter | Used in production? |
| --- | --- |
| `decay` | Yes — drives materials + detail overlays |
| `lightingScale` | Yes — `LightGroupRegistry.setGlobalIntensityScale` |
| `eventDensity` | Stored; encounter density hooks remain limited |
| `ambientGain` | Stored; dedicated ambient audio bus deferred |

Incorrect decisions bump event density / slightly reduce lightingScale within hard caps. Failures never infinitely darken the world.

## Production decay (Phase 2.2)

`AtmosphereDirector.syncFromProgress({ logicalFloor, highestNarrativeStage, incorrectCount, ending })`:

1. Raises monotonic `peakDecay` from narrative stage / floor.
2. Applies material decay via `WorldMaterialLibrary.setDecay`.
3. Sets localized stain opacity.
4. Selects lighting profile + applies `lightingScale`.

Wrong-route floor reset to 8 **does not** erase peakDecay.

See `docs/ENVIRONMENTAL_DECAY.md`.

## DEV

- `__ATA_DEV__.environment.previewFloor(n)` / `restore()` / `state()`
- `__ATA_DEV__.previewAtmosphere('ABANDONED')` (profile preview)
- `__ATA_DEV__.materials.*` (material-band helpers)

## Scope

- Week 1: lighting + tension state
- Phase 2.1: material variant foundation
- Phase 2.2: production persistent environmental decay
- Phase 2.4: lighting / shadow overhaul

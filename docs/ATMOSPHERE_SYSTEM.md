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

## Fixture-level overrides (Phase 2.3.6)

`LightGroupRegistry` supports attempt-scoped per-light multipliers used by **Behind You**:

`effective intensity = base × profile group scale × atmosphere scale × fixture override`

- Profile / atmosphere / group enable flags remain the environmental baseline.
- Anomaly overrides never re-enable profile-disabled groups (e.g. `light.corridor.secondary` under NIGHTMARE).
- `clearFixtureOverrides()` on anomaly restore returns the **current** baseline — not a hardcoded NORMAL capture.
- Visible fluorescent tubes use private material clones; shared `fixtureGlow` is not mutated.

## Scope

- Week 1: lighting + tension state
- Phase 2.1: material variant foundation
- Phase 2.2: production persistent environmental decay
- Phase 2.3.6: fixture-level attempt overrides (Behind You)
- Phase 2.4: lighting / shadow overhaul

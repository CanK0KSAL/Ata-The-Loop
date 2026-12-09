# Atmosphere System

## Profiles

| Profile | Typical floor band | Lighting profile |
| --- | --- | --- |
| PRISTINE | 8 | NORMAL |
| NEGLECTED | 6–7 (or failures at 8) | NORMAL |
| ABANDONED | 4–5 | UNEASY |
| DETERIORATED | 1–3 | UNEASY |
| FINAL_SILENCE | 0 | NIGHTMARE |

## Tension

Bounded parameters: ambient gain, event density, lighting scale, decay. Incorrect decisions bump unease slightly but never infinitely. Quiet moments remain possible.

Atmosphere is independent of attempt anomalies.

## Material decay contract (Phase 2.1)

`getMaterialDecayContract()` returns `{ variant, decay }` for future material integration.

**Production behaviour in 2.1:** lighting profile selection only. Material variants are DEV-previewable (`__ATA_DEV__.materials`) and are **not** automatically driven by atmosphere yet (Phase 2.5).

**Known limitation:** `syncFromProgress` can return to a cleaner profile when an incorrect decision resets the logical floor to 8. Intended final design is persistent, bounded environmental deterioration that does not automatically disappear after one wrong route.

## Scope

- Week 1: lighting + tension state
- Phase 2.1: material variant foundation + contract
- Phase 2.5: production persistent decay art pass

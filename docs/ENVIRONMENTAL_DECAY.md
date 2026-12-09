# Environmental Decay (Phase 2.2)

## Why decay was invisible before

Phase 2.1 created material variants (`PRISTINE` → `DETERIORATED`) and a DEV preview API, but **production gameplay never called `materials.setVariant` / `setDecay`**. `AtmosphereDirector` only switched lighting profiles, and `syncFromProgress` used the **logical floor**, so a wrong decision that reset plaques to Floor 8 could also return a cleaner atmosphere band.

## Production integration

```text
GameSession (observation boundary)
  → NarrativeDirector (persistent highest stage)
  → AtmosphereDirector.syncFromProgress({ logicalFloor, highestNarrativeStage, … })
       → peakDecay = max(previous, stageDecay, floorDecay)   // monotonic
       → materials.setDecay(peakDecay)
       → decayDetails.setOpacity(…)
       → lights.setProfile + setGlobalIntensityScale(lightingScale)
```

Decay is part of the **observation baseline**, not a scored anomaly.

## Floor parameters

| Floor | Decay | Typical look |
| --- | --- | --- |
| 8 | 0.00 | Accepted pristine university |
| 7 | 0.15 | Early neglect |
| 6 | 0.25 | Early neglect (darker than 7) |
| 5 | 0.35 | Abandonment begins |
| 4 | 0.50 | Clear unused interior |
| 3 | 0.65 | Distinct deterioration |
| 2 | 0.80 | Heavy aging |
| 1 | 1.00 | Maximum intended decay |
| 0 | ending | `FINAL_SILENCE` — restrained, not max-damage |

Adjacent floors that share a discrete material band still differ via **continuous scalar blends** (color / roughness / metalness / normal strength) and **localized stain opacity**.

## Persistent decay

Incorrect route → logical floor 8, narrative stage kept, **peakDecay kept**.

Full restart / Play Again → peakDecay 0, PRISTINE materials, stains hidden.

## Localized detail

`DecayDetailLayer` places a bounded set of non-colliding dirt / damp / ceiling stain meshes with deterministic world positions. Opacity ramps with decay; individual stains appear at fixed thresholds.

## DEV commands

```js
__ATA_DEV__.environment.previewFloor(8)
__ATA_DEV__.environment.previewFloor(4)
__ATA_DEV__.environment.previewFloor(1)
__ATA_DEV__.environment.restore()
__ATA_DEV__.environment.state()
__ATA_DEV__.environment.peakDecay()
__ATA_DEV__.restart()
```

Material-only band compare (lighting unchanged by materials API):

```js
__ATA_DEV__.materials.pristine()
__ATA_DEV__.materials.abandoned()
__ATA_DEV__.materials.restore() // restores production environment, not always pristine
```

Previews do not score routes, unlock narrative, or raise peakDecay.

## Limitations

- Not a full peeling-paint / mold art pass (Phase 2.5 furniture/architecture polish).
- No dedicated photographic dirt atlases yet — stains are procedural canvas textures.
- Major lighting/shadow overhaul is Phase 2.4.
- Stronger anomalies are Phase 2.3.
- Floor 0 authored exit environment remains temporary victory UI.

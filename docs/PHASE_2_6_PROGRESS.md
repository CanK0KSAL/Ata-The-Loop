# Phase 2.6 · Classroom corridor benchmark

This reference covers the 10.8 m service section between ATA-204 and ATA-206. See [Environmental decay](ENVIRONMENTAL_DECAY.md) for the production states and [Asset credits](../ASSET_CREDITS.md) for the local models.

## Reproducing the comparison

Use the playable university scene with both classroom doors closed, no active encounter, a 1280 × 720 drawing buffer, a 75° vertical field of view and a 1.70 m eye height. The baseline uses the eight-descent progression with the original corridor and classroom rendering. The second measurement includes visibility culling, the service architecture and both loaded GLBs.

| View | World position (x, y, z) | Look direction before normalization (x, y, z) |
| --- | --- | --- |
| A · Eastbound | (−6.15, 1.70, 6.94) | (1, 0.095, −0.065) |
| B · Westbound | (5.75, 1.70, 6.98) | (−1, 0.09, 0.015) |
| Detail · Distribution board | (0.08, 1.70, 7.99) | (2.52, 0.38, −2.6) |

Use `__ATA_DEV__.environment.previewFloor(n)` in order 8, 4, 1. Check views A, B and Detail on each floor. Floor 8 uses NORMAL lighting. Floors 4 and 1 use UNEASY. Read `__ATA_DEV__.performance()` after rendering each view. Finish with `__ATA_DEV__.environment.restore()`.

## Chromium measurements

The arrows show the original hall followed by the Phase 2.6 implementation. Geometry and texture counts reflect resources resident in the renderer and depend on prior views. They do not measure bytes or frame rate.

| Floor / view | Calls before → after | Triangles | Geometries | Textures |
| --- | --- | --- | --- | --- |
| 8 A | 818 → 345 | 14538 → 20768 | 250 → 275 | 32 → 36 |
| 8 B | 652 → 345 | 11530 → 21356 | 417 → 442 | 41 → 45 |
| 4 A | 846 → 376 | 14674 → 20900 | 431 → 460 | 51 → 57 |
| 4 B | 680 → 376 | 11646 → 21468 | 437 → 466 | 51 → 57 |
| 1 A | 868 → 398 | 14818 → 22420 | 448 → 482 | 55 → 64 |
| 1 B | 700 → 396 | 11766 → 22964 | 453 → 487 | 55 → 64 |

## Visibility and resource checks

- Opening ATA-204 or ATA-206 individually from a doorway view restored 267 or 260 workstation draws respectively. With both doors fully open, view A measured 843, 874 and 896 calls on Floors 8, 4 and 1.
- The service-level close-ups submitted one distribution box and two instances of the shared riser. With the covers in place, the risers are hidden.
- A separate fixed-camera test cycled through the three previews and restored the occupied floor three times. Each restore returned to 405 geometries and 57 textures.
- The captures used software WebGL. Check frame time with both doors open and dark recess visibility on the intended hardware.

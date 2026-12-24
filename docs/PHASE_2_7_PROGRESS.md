# Phase 2.7 · Architecture and validation

## Connected floor

FloorConfig now supplies four hall rectangles and five route points. From A (−16.4,1.18) turn at (−7.35,1.18), (−7.35,6.88) and (8.3,6.88), then B (8.3,20.28). Widths are 4.4/2.8/3.4/3.4 m. CorridorBuilder and UniversityFloorBuilder build the waiting hall, link, archive cutouts and 3.85 × 3.8 m office shell. The existing staircase B now has a normally open fire door, synchronized with visit gates in GameSession and ProgressionController.

## Encounters, security, glass, fittings and decay

Adapted corridorRoute, behindYou/Trail, theWatcher and theyreAllOpen to the plan. Seven encounter suites plus materials passed 125/125. DoorFactory and SecondaryClassroomBuilder now build a real aperture in 206. UniversityFloorBuilder projects workstation bounds against the opening. The solid door at 204 is unchanged. UniversityDetails adds the security workstation, key panel, storage, lockers, vending, suspended grid and cable ladder. ServiceModels loads the 1.76 MB CC0 camera from public/models. All three models loaded in Chromium. WorldMaterials keeps damaged maps local. AtmosphereDirector drives both architectural layers. Game and FrameWindow expose DEV-only timing.

## Verification

- Inspected production scene captures from Chromium at 1280 × 720, eye height 1.70 m and 75° vertical FOV. Added the duty roster, wiring and B turn marker, resolved overlapping stair reveals and corrected the office desk clearance. The first open-door to desk gap of about 0.50 m trapped the 0.60 m capsule. The revised gap is about 0.88 m. The walk in and out now passes.
- UniversityLayout, GameplayIntegration, ServiceBay and FrameWindow tests cover route, real wall rays, open and glazed views, offsets, office, late gates, resources and sampling. Door B blocks actual movement. Touching the locked leaf when released defers reopening until the capsule backs away. A delayed gate leaves an exit from the stair.
- Fixed disposal of replaced paper and pin geometry in CorridorProps while retaining the shared pin material. Renderer geometry had increased by four at each restart. After the fix three 8/4/1 preview and restart cycles gave 528 geometries and 76 textures each. All seven DEV overrides applied and cleared. Mesh draw callbacks confirmed each GLB. Eight images compared pixel-identically against forced full furniture, including oblique glazing and open doorways.
- The Phase 2.6 baseline is recorded in [the earlier comparison](PHASE_2_6_PROGRESS.md). Same A and B eye positions and directions. A is eastbound at (−6.15, 1.70, 6.94) along (1, 0.095, −0.065), B westbound at (5.75, 1.70, 6.98) along (−1, 0.09, 0.015). Counters depend on earlier views. These software-rendered comparisons leave laptop FPS unverified.

| Floor / view | Closed calls 2.6 → 2.7 | Triangles | Geometries | Textures | Both labs open, calls |
| --- | --- | --- | --- | --- | --- |
| 8 A | 345 → 367 | 20768 → 33990 | 275 → 325 | 36 → 41 | 843 → 449 |
| 8 B | 345 → 361 | 21356 → 52461 | 442 → 464 | 45 → 55 | — |
| 4 A | 376 → 399 | 20900 → 33790 | 460 → 484 | 57 → 68 | 874 → 481 |
| 4 B | 376 → 393 | 21468 → 52575 | 466 → 490 | 57 → 68 | — |
| 1 A | 398 → 427 | 22420 → 32720 | 482 → 510 | 64 → 75 | 896 → 509 |
| 1 B | 396 → 414 | 22964 → 51471 | 487 → 514 | 64 → 77 | — |

New views measured 520 calls at A landing, 176 facing the vending machine, 378 through glass, 117 at the desk and 142 at B. The westbound view submits the higher-poly camera even when obscured by walls. No full-scene occlusion pass. Floor previews preserve the actual visit sign.

Full validation passed with TypeScript, 330/330 tests in 32 isolated files, Vite production build and git diff --check. Vite reports an 889.36 kB main chunk. Production output includes all three GLBs.

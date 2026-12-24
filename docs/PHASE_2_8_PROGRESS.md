# Phase 2.8 · Rendering and environmental presentation

## Rendering

Profiled the real scene under Chromium ANGLE Vulkan SwiftShader, AA on, 1280 × 720, using deferred EXT_disjoint_timer_query_webgl2 queries. All 20 point sources entered the shader even with disabled intensities. 21 anisotropic textures and 32.1 M resident texture texels in the inspected scene. A diagnostic reduction of filtering to 1x, then 10 lights, then 0.75 scale reduced execution time. A shader branch experiment was slower and discarded. Scene matrix update ~0.26 ms, door focus ~0.013 ms and portal test below 0.001 ms in a warm microbenchmark.

Implemented fixed quality budgets with pause and DEV controls, 16 participating point slots across lobby and stair sightlines, geometry culling beyond turns, modal rendering throttle, reduced HUD and raycast work, map invalidation on actual changes, menu shader preparation and frame percentiles. TypeScript and material/frame tests passed.

## Matched captures and timing

A is the accepted 2.7 snapshot, B combines that environment with the rendering changes, C adds the final art. The matched repeat used a fresh page for each pass, models loaded, DEV HUD hidden, identical order, CSS and drawing buffer 1280 × 720, DPR 1 and native AA. A uses its original settings. B and C use Balanced. The script runs the actual gameplay update at a fixed 1/60 s step with lock simulated and restores the camera aim before each render. Render captures are separate from timing.

Each warm value is the median of the final four of seven frames. Frame measures the interval between animation callbacks. GPU measures asynchronous elapsed WebGL work on the software backend. Sim and submit measure main-thread update and renderer submission. First measures submission on entry to that view, including first use of any new resources. Times are milliseconds. Light counts show point slots / emitting points. Texture and geometry counters reflect resources encountered up to that view. No hardware FPS inference or reliable tail estimate is possible from this short diagnostic.

| View | Pass | Frame | GPU | Sim | Submit | Calls | Triangles | Lights | Tex | Geo | First |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| wait8 | A | 662 | 735 | 0.4 | 2.2 | 170 | 19202 | 20/20 | 25 | 169 | 1421 |
| wait8 | B | 436 | 404 | 0.2 | 2.3 | 170 | 19202 | 16/16 | 25 | 169 | 578 |
| wait8 | C | 455 | 422 | 0.15 | 1.6 | 180 | 19586 | 16/16 | 25 | 179 | 648 |
| hall8 | A | 1304 | 1305 | 0.2 | 3.7 | 367 | 33990 | 20/20 | 45 | 430 | 242 |
| hall8 | B | 943 | 928 | 0.25 | 3.4 | 310 | 33336 | 16/16 | 43 | 403 | 165 |
| hall8 | C | 859 | 876 | 0.15 | 30.3 | 317 | 33516 | 16/16 | 43 | 420 | 173 |
| hall4 | A | 1216 | 1273 | 0.2 | 4.5 | 399 | 33790 | 20/20 | 58 | 450 | 489 |
| hall4 | B | 915 | 936 | 0.2 | 4.3 | 342 | 33136 | 16/16 | 56 | 423 | 420 |
| hall4 | C | 933 | 922 | 0.3 | 7.5 | 351 | 33766 | 16/16 | 56 | 443 | 431 |
| hall1 | A | 1922 | 1840 | 0.3 | 12.4 | 427 | 32720 | 20/20 | 65 | 470 | 202 |
| hall1 | B | 929 | 955 | 0.15 | 5.6 | 370 | 32066 | 16/16 | 63 | 443 | 134 |
| hall1 | C | 994 | 972 | 0.15 | 5.3 | 384 | 33602 | 16/16 | 64 | 468 | 188 |
| office1 | A | 615 | 560 | 0.25 | 2.9 | 109 | 13826 | 20/20 | 64 | 500 | 6 |
| office1 | B | 389 | 362 | 0.2 | 2.1 | 109 | 13826 | 16/16 | 62 | 473 | 6 |
| office1 | C | 364 | 324 | 0.25 | 2.1 | 118 | 14632 | 16/16 | 63 | 500 | 5 |
| open | A | 1321 | 1267 | 0.15 | 6.4 | 509 | 34456 | 20/20 | 66 | 504 | 10 |
| open | B | 1047 | 1012 | 0.15 | 5.4 | 452 | 33802 | 16/16 | 64 | 477 | 7 |
| open | C | 989 | 934 | 0.1 | 5.3 | 466 | 35338 | 16/16 | 65 | 504 | 9 |
| behind | A | 1236 | 1156 | 0.3 | 4.1 | 313 | 32202 | 20/19 | 66 | 504 | 7 |
| behind | B | 1035 | 970 | 0.3 | 4.1 | 298 | 32042 | 16/15 | 64 | 477 | 5 |
| behind | C | 902 | 885 | 0.25 | 3.2 | 305 | 32276 | 16/15 | 65 | 504 | 5 |
| all | A | 1306 | 1264 | 0.3 | 5 | 481 | 35526 | 20/20 | 66 | 504 | 7 |
| all | B | 1037 | 948 | 0.2 | 5.4 | 424 | 34872 | 16/16 | 64 | 477 | 6 |
| all | C | 1026 | 972 | 0.2 | 4.6 | 433 | 35502 | 16/16 | 65 | 504 | 6 |
| wing1 | A | 881 | 870 | 0.15 | 3.3 | 276 | 21560 | 20/20 | 65 | 518 | 4 |
| wing1 | B | 759 | 652 | 0.2 | 3.7 | 276 | 21560 | 16/16 | 65 | 518 | 6 |
| wing1 | C | 658 | 610 | 0.2 | 3.6 | 287 | 22442 | 16/16 | 66 | 545 | 6 |

The largest direct costs in this renderer were filtering, light evaluation and pixel coverage. In the separate diagnostic run, after switching to 1× filtering, warm WebGL queries were 534–608 ms, then 305–382 ms at ten points and 240–266 ms after also scaling to 75%. Ten lights were only a diagnostic. The retained budget keeps sightlines through the labs and avoids changing variant counts. On the final hall1 camera Performance used a 960 × 540 buffer at the same CSS size, with a 628 ms warm frame interval. Some submission spikes remain, particularly on first exposure to surfaces and in the hall8 sample. The software renderer lacks KHR_parallel_shader_compile. Use the 120-frame check in DEV_TESTING_HUD.md on the actual laptop for frame tails.

Camera height 1.70 m, vertical FOV 75°, aim offsets relative to the camera. The open view uses both classrooms. The office door is open for office1. The DEV preview keeps logical progression and signs unchanged.

| Capture | Floor | X, Z | Aim offset | State |
| --- | ---: | --- | --- | --- |
| wait8 | 8 | -10.3, 2.38 | -2.36, -0.4, -3.1 | normal |
| hall8 | 8 | -6.15, 6.94 | 1, 0.095, -0.065 | normal |
| hall4 | 4 | -6.15, 6.94 | 1, 0.095, -0.065 | normal |
| hall1 | 1 | -6.15, 6.94 | 1, 0.095, -0.065 | normal |
| office1 | 1 | 10.94, 15.92 | 1.9, -0.45, -1.67 | office |
| open | 1 | -6.15, 6.94 | 1, 0.095, -0.065 | open |
| behind | 4 | -2.55, 7.36 | 1, -0.18, -0.07 | behind_you |
| all | 4 | -6.15, 6.94 | 1, 0.095, -0.065 | theyre_all_open |
| wing1 | 1 | 8.05, 7.29 | 0, 0.03, 1 | normal |

A- and C- JPEG pairs include wait8, wait5, wait3, wait1, hall8, hall4, hall1, lab1, office1 and wing1. P- captures use Performance. The visual pass led to clearer turn signage, local fixture adjustments, inset locker rims and shelf contact, a curved receiver lead and lighter keyboard caps. The glass view and open doorway retain desks and screens. Dark recesses remain intentional. See ENVIRONMENTAL_DECAY.md for stage ownership.

## Resource checks

The matched repeat started the first camera with 5 cached programs in A and 12 in B and C. First-view submission fell from 1421 to 648 ms in C. The menu prepares variants after the shared assets resolve. This comparison includes upload and scheduling costs and does not isolate compilation time. On 1200 additional idle gameplay updates without rendering, Chromium heap sampling attributed about 1.30 MB of allocations, including 0.56 MB under door focus. Live JS heap varied from 45.0 to 45.7 MB. This sample excludes render submission and moving encounters.

Three browser cycles covered previews 8 through 0, seven encounter applications and restorations, Play Again, Menu and all quality settings. Each ended at 66 textures, 516 geometries, 12 programs and 256 colliders. Behind You retained 16 point slots with 15 emitting in the test view. At 1920 × 1080 CSS and DPR 2, the drawing buffers measured 960 × 540, 1280 × 720 and 2560 × 1440. AA stayed enabled.

The separate GameSession traversal covers eight real transfers and restart. Additional tests exercise collision resynchronization, lateral routes, lab finish isolation, the seven encounter restorations and repeated previews.

TypeScript and the isolated single-worker suite passed (338 tests in 34 files). Production build passed with a bundle size warning for 913.87 kB of JS before gzip. The whitespace check passed. Hardware frame pacing on the target laptop remains unverified.

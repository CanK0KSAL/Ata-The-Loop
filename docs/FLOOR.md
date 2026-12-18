# University Floor Prototype (Phase 1.5–1.6)

Default playable world: a **single prototype floor** connecting the start computer classroom to a corridor network, a second lecture room, and two opposite-end staircases.

This is foundation geometry for future loop / anomaly / encounter systems — **not** final horror content.

## Implemented now

| System | Status |
| --- | --- |
| Start computer classroom (ATA-204) | Embedded, vestibule removed |
| Spacious L-shaped corridor (~3.4 m wide, ~30 m walk) | Yes (1.5.1 redesign) |
| Second accessible classroom (ATA-206) | Yes |
| Locked archive cupboards | 208, 210 and 212 have finished recesses and solid shelving |
| Straight enclosed staircases at opposite ends | Yes (Phase 1.6.3) — see `docs/STAIRCASES.md` |
| EW east terminal wall (void seal) | Yes (`corridor.wall.ew.east`) |
| Prologue / loop / dev stair access modes | Yes (fire door on arrival) |
| Loop transition anchors | Metadata only — no teleport yet |
| Door access modes | `interactive` / `locked` / `scripted` APIs |
| Lighting profiles | `NORMAL` (default), `UNEASY`, `NIGHTMARE` |
| Tone mapping | ACESFilmic + profile exposure |
| Entity + trigger registries | Addressable ids + inactive trigger volumes |
| Flashlight | **Not** implemented (by design) |

## Layout (classroom origin)

- **Start room** at origin; exit door on **+Z** into the corridor.
- **Main EW hallway** (~3.4 m clear width) with sections:
  - **A Classroom area** — ATA-204 / ATA-206, room signs, noticeboards
  - **B Waiting area** — bench, clock, bin, extinguisher, info plaque
  - **C Quiet wing** — south bend, fewer fixtures, LOS break
  - **D Staircase connections** — arrival (west) and descent (south)
- **Staircase A (arrival / return)** — west end; straight flight corridor **0 → +3.4**; fire door in wall (prologue)
- **Staircase B (descent / forward)** — short south stub; straight flight corridor **0 → −3.4**; open entrance

Walking path: wake in ATA-204 → corridor → waiting landmarks → ATA-206 optional → short quiet stub → descent stairs. Anomaly return path uses arrival stairs (after Phase 1.7 unlocks them).

## Overexposure root cause (1.5.1)

Blown-out near-white walls were caused by a combination of:

1. **No tone mapping** (linear output) with many overlapping high-intensity `PointLight`s (36–55)
2. **Near-white wall albedo** (`#e6e2da`) plus strong ambient/hemi fill
3. **High emissive fixture materials** (`emissiveIntensity` ≈ 1.1)

### Fixes applied

- `ACESFilmicToneMapping` + per-profile `toneMappingExposure`
- Muted wall / dado / floor / ceiling albedos; softer fixture emissive
- Lower ambient/hemi; corridor point lights ~7.5–10 with limited range
- Classroom banks reduced (~12–14)
- Secondary corridor fixtures can shut off in **NIGHTMARE**
- Stair fixtures on `light.stair` / `light.stair.secondary`

The three north-wall cupboards use real openings through the wall and dado, with headers, floors, ceilings, side walls and backs. The full-width lower cabinets prevent entry behind the shelving. Their doors normally stay locked. They're All Open can move the leaves without changing stair access.

## Door collision

Manual and directed doors retain a solid leaf throughout the swing. Diagonal poses use an oriented collision box. See [door sweep safety](COLLISION.md#directed-doors).

After a successful loop, `GameSession` cancels the old encounter, restores its temporary state and restores the authored classroom and cupboard defaults before selecting another anomaly. The loop separately owns the stair access. Narrative progress and deterioration persist. Full restart returns to the prologue spawn, resets both stair access and ordinary doors, and clears deterioration. A blocked restore waits at the current solid pose until the swing clears. A door awaiting restoration cannot be captured by a new encounter.

### ATA-206 doorway fix (1.5.2)

Root cause: `corridor.wall.ew.south.west` was a continuous slab from the west end to the NS junction, sealing the ATA-206 opening. The wall is now segmented with a real door gap + header.

## Lighting profiles

`LightGroupRegistry` + `LightingProfiles`:

| Profile | Intent |
| --- | --- |
| NORMAL | Late-night university, navigable, no blown whites |
| UNEASY | Dimmer, less uniform, still comfortable |
| NIGHTMARE | Much darker; secondary fixtures off; route still readable |

### DEV control

In development builds, press **F4** to cycle `NORMAL → UNEASY → NIGHTMARE`.  
(**F3** still toggles collision debug.)  
(**F5–F7** stair access / teleports — see `docs/STAIRCASES.md`.)

No flashlight. No automatic profile progression yet.

## Landmark entity ids (examples)

- `floor.sign.main`
- `corridor.sign.ata204` / `corridor.sign.ata206`
- `corridor.noticeboard.01`–`03`
- `corridor.bench.01`, `corridor.clock.01`, `corridor.bin.01`, `corridor.extinguisher.01`
- `corridor.light.01`…
- `classroom.start.*` aliases, `classroom.second.*`
- `room.locked.0N.door`
- `floor.stair.west` / `east` (aliases `arrival` / `descent`)
- `staircase.arrival.firedoor`, `staircase.*.light.01`, `staircase.*.sign`
- `trigger.stair.arrival` / `return` / `forward`

## Deferred

Loop teleport, floor progression, anomaly decisions, audio, horror scripting, characters, final PBR art (Phase 1.7+).

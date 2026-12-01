# University Floor Prototype (Phase 1.5 / 1.5.1)

Default playable world: a **single prototype floor** connecting the start computer classroom to a corridor network and a second accessible lecture room.

This is foundation geometry for future loop / anomaly / encounter systems — **not** final horror content.

## Implemented now

| System | Status |
| --- | --- |
| Start computer classroom (ATA-204) | Embedded, vestibule removed |
| Spacious L-shaped corridor (~3.4 m wide, ~30 m walk) | Yes (1.5.1 redesign) |
| Second accessible classroom (ATA-206) | Yes |
| Locked inaccessible side rooms | Yes (stubs + locked doors) |
| Stair connection anchors | Yes (`floor.stair.west` / `east`) — **blocked**, no stairs yet |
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
  - **D Staircase approaches** — floor sign, directional signs, recessed blockers
- **West / east stair anchors** sealed until Phase 1.6.

Walking path: wake in ATA-204 → corridor → waiting landmarks → ATA-206 optional → quiet corner → stair approaches.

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

## Door collision (Phase 1.5.2)

Leaf AABBs are registered when **nearly closed** or **nearly fully open**.

At ±90° the rotated leaf AABB stays thin (axis swap), so the open panel is solid without sealing the doorway. Mid-swing the leaf collider is removed to avoid a fat diagonal AABB choking the opening — that mid-swing gap is the remaining documented limitation.

Closing refuses / aborts if the player overlaps the closed doorway or current leaf volume.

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

No flashlight. No automatic profile progression yet.

## Landmark entity ids (examples)

- `floor.sign.main`
- `corridor.sign.ata204` / `corridor.sign.ata206`
- `corridor.noticeboard.01`–`03`
- `corridor.bench.01`, `corridor.clock.01`, `corridor.bin.01`, `corridor.extinguisher.01`
- `corridor.light.01`…
- `classroom.start.*` aliases, `classroom.second.*`
- `room.locked.0N.door`, `floor.stair.west` / `east`

## Deferred

Stair geometry, loop teleport, anomaly decisions, audio, horror scripting, characters, final PBR art (Phase 2).

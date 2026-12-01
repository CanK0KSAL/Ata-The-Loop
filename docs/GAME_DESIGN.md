# ATA: The Loop — Game Design

## Concept

**ATA: The Loop** is a browser-based first-person psychological horror game set inside the ATA university building in Warsaw.

The player walks through a looping indoor environment and must notice subtle (and later unsettling) changes between passes. The experience is inspired by the looping spatial structure of *The Exit 8* and the oppressive atmosphere of *P.T.*, but the environment, story, and gameplay events are original.

## Core fantasy

You are alone in a familiar university interior that no longer behaves reliably. Corridors repeat. Details drift. The building feels like it remembers you.

## Design pillars

1. **Observation over combat** — no weapons, killing, or combat systems.
2. **Familiar becoming wrong** — realistic university spaces that slowly break expectation.
3. **Loop-driven tension** — repetition is the main structure; anomalies reward attention.
4. **Atmosphere first** — lighting, sound (later), pacing, and spatial layout carry the horror.
5. **Original implementation** — mechanics and narrative must not copy other games beat-for-beat.

## Player experience

- First-person desktop browser gameplay
- Keyboard and mouse controls (to be implemented in a later milestone)
- Short, replayable loop runs rather than a large open world
- Psychological unease through environmental anomalies, not jump-scare spam

## Setting

- Location: ATA university building, Warsaw
- Visual tone: contemporary realistic interior (no retro/pixel style)
- Scale: focused interior routes suitable for a looping horror vignette

## Non-goals

- Multiplayer
- Backend / accounts / database
- Combat, inventory shooters, or action combat loops
- Mobile-first controls (desktop browser is the target)

## Technology constraints

- Three.js + TypeScript + Vite
- Modular front-end architecture
- GitHub Pages deployment
- Performance-friendly on integrated laptop GPUs
- Original or properly licensed assets only

## Current milestone note

Phase 1.1 only establishes the technical foundation and a temporary sealed test room. The full building layout, player locomotion, anomaly system, and audio are deferred to later phases described in `docs/ROADMAP.md`.

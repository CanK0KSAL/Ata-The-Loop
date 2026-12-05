# ATA: The Loop — Game Design

## Concept

**ATA: The Loop** is a browser-based first-person psychological horror game set inside the ATA university building in Warsaw at night.

The player is a student who fell asleep in a computer classroom and woke up late. After leaving the room and trying to go downstairs, they keep returning to the same impossible floor.

Observation mechanics structure play. Psychological horror — isolation, uncertainty, guilt — is the experience.

Creative references (*P.T.*, *The Exit 8*) inform feel only. Characters, layouts, and events must remain original.

## Narrative premise (developer-facing)

At some point in the past, late at night in the university, the protagonist heard sounds suggesting a woman nearby was suffering. He recognized something was wrong, chose not to investigate, rationalized inaction, and waited for the sounds to stop.

The precise incident remains unresolved. He did not murder her; the story is knowledge, denial, and guilt. The looping building confronts what he refused to acknowledge. Whether the space is supernatural, psychological, or memory stays ambiguous.

**Thematic principle (never shown as a slogan):** He heard someone who needed help. He chose not to listen. Now he is trapped somewhere nobody can hear him.

All narrative content is fictional.

## What the game is / is not

| Is | Is not |
| --- | --- |
| Observation + environmental storytelling | Puzzle escape room / spot-the-difference grind |
| Psychological atmosphere, unseen threats | Jump-scare spam / combat / weapons |
| Sparse internal-thought subtitles | TTS / constant VO narration |
| Progressive oppressive but navigable lighting | Flashlight / pitch-black maze |
| Persistent story across wrong-route resets | Arcade lives / health / score |

## Core loop (Phase 1.8)

1. Wake in ATA-204 (prologue).
2. Experience the first impossible spatial loop (onboarding).
3. Observe the corridor for unnatural deviations (vs narrative/atmosphere baseline).
4. Normal → continue FORWARD; anomaly → RETURN the way you entered.
5. Correct decisions descend logical floors 8→0; incorrect returns floor to 8.
6. Reach Floor 0 for a minimal functional ending; Play Again / Menu.

## Design pillars

1. Observation over combat.
2. Familiar becoming wrong.
3. Fair distinction: story/atmosphere vs attempt anomaly.
4. Absence can frighten more than spectacle.
5. Original implementation.

## Technology constraints

Three.js + TypeScript + Vite; modular architecture; GitHub Pages (`base: './'`); laptop-GPU friendly; original or licensed assets only.

## Related docs

`GAMEPLAY_SYSTEM.md`, `ANOMALY_SYSTEM.md`, `NARRATIVE_SYSTEM.md`, `ATMOSPHERE_SYSTEM.md`, `AUDIO_SYSTEM.md`, `AUDIO_DISCOVERY.md`, `LOOP_SYSTEM.md`, `FLOOR.md`, `STAIRCASES.md`

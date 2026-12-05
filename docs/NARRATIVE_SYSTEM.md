# Narrative System (Phase 1.8)

## Premise (developer-facing — not shown as a slogan)

The protagonist heard someone in distress in the university late at night and chose not to investigate. The looping building confronts that knowledge, inaction, denial, and guilt. Whether the space is supernatural, psychological, or memory remains ambiguous.

All incidents and documents are **fictional**. Do not use real student/staff names or claim a real ATA incident.

## Persistence

`NarrativeDirector` tracks `highestStage` (8 → 1). Wrong-route floor resets do **not** erase stage unlocks or delivered one-time thoughts. Full session restart clears narrative.

## Noticeboards

Existing corridor noticeboards receive stage-based content via canvas textures (`NoticeboardContent`). Stages 8→1 move from ordinary lab notices to fragmentary personal statements (see `narrativeContent.ts`).

## Internal thoughts

`ThoughtController` + `SubtitleOverlay`: bottom-center italic subtitles, queue/priority, pause-aware, once-per-session/stage. No TTS, no speaker labels, no constant commentary. Route answers are never spoilered during scored observation.

## Final thought

`I heard you.` triggers in the Floor 0 final sequence once narrative context is unlocked.

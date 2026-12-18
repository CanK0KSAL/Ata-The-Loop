# Narrative System (Phase 2.5)

## Premise (developer-facing — not shown as a slogan)

Daniel reconstructs the night he left Anna behind. Each descent undermines his false statement that the building was empty. See [Game Design](GAME_DESIGN.md) for the developer premise.

All incidents and documents are **fictional**. Do not use real student/staff names or claim a real ATA incident.

## Persistence

`NarrativeDirector` tracks `highestStage` (8 → 1). A committed descent unlocks the stage for the new floor. Full restart clears narrative history.

## Noticeboards

Existing corridor noticeboards receive stage-based content via canvas textures (`NoticeboardContent`). Stages 8→1 move from ordinary lab notices to fragmentary personal statements (see `narrativeContent.ts`).

## Internal thoughts

`ThoughtController` + `SubtitleOverlay`: bottom-center italic subtitles, queue/priority, pause-aware, once-per-session/stage. No TTS, no speaker labels, no constant commentary. Daniel notices the repeated eighth floor once. Still Working can prompt “Who’s using them?” when a monitor activates. Leaving the floor clears unfinished thoughts. The pause reminder reads “Find a way out of the building.”

## Final thought

`I heard you.` triggers in the Floor 0 final sequence once narrative context is unlocked.

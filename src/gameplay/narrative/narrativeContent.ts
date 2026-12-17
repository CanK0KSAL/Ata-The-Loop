import type { NoticeboardContent } from '../../world/props/CorridorProps'

export type NarrativeStage = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

export interface ThoughtDef {
  id: string
  text: string
  /** Minimum unlocked stage (8 = earliest). */
  minStage: NarrativeStage
  once: 'session' | 'stage'
  durationMs: number
}

export const THOUGHTS: ThoughtDef[] = [
  {
    id: 'wake.fell_asleep',
    text: 'Fuck... I fell asleep again.',
    minStage: 8,
    once: 'session',
    durationMs: 3200,
  },
  {
    id: 'wake.go_home',
    text: 'I need to get home.',
    minStage: 8,
    once: 'session',
    durationMs: 2600,
  },
  {
    id: 'loop.first',
    text: 'How the fuck am I back here?',
    minStage: 8,
    once: 'session',
    durationMs: 3800,
  },
  {
    id: 'loop.still_eight',
    text: 'Still the eighth floor? I just went down.',
    minStage: 8,
    once: 'session',
    durationMs: 4200,
  },
  {
    id: 'teach.anomaly',
    text: 'Those computers were off.\nI should turn back.',
    minStage: 8,
    once: 'session',
    durationMs: 4500,
  },
  {
    id: 'still_working.who',
    text: "Who's using them?",
    minStage: 8,
    once: 'session',
    durationMs: 2800,
  },
  {
    id: 'missing_room.memory',
    text: 'I was just in there.',
    minStage: 8,
    once: 'session',
    durationMs: 3200,
  },
  {
    id: 'you_heard_it.know',
    text: 'How would anyone know that?',
    minStage: 8,
    once: 'session',
    durationMs: 3200,
  },
  {
    id: 'success.return',
    text: 'It worked...',
    minStage: 8,
    once: 'session',
    durationMs: 2800,
  },
  {
    id: 'success.forward',
    text: 'The floor number dropped. Keep going.',
    minStage: 8,
    once: 'session',
    durationMs: 4000,
  },
  {
    id: 'fail.eight_again',
    text: 'Eight again? What am I missing?',
    minStage: 8,
    once: 'session',
    durationMs: 3800,
  },
  {
    id: 'rules.clarification',
    text: 'If something feels wrong, I need to turn back.\nOtherwise, I keep going.\nI have to reach the ground floor.',
    minStage: 8,
    once: 'session',
    durationMs: 7500,
  },
  {
    id: 'uncertainty.someone',
    text: 'Is someone still here?',
    minStage: 7,
    once: 'stage',
    durationMs: 2800,
  },
  {
    id: 'memory.heard',
    text: "I've heard this before.",
    minStage: 6,
    once: 'stage',
    durationMs: 2800,
  },
  {
    id: 'denial.not',
    text: "No. That's not what happened.",
    minStage: 5,
    once: 'stage',
    durationMs: 2800,
  },
  {
    id: 'defence.didnt_know',
    text: "I didn't know what was happening.",
    minStage: 4,
    once: 'stage',
    durationMs: 3000,
  },
  {
    id: 'admit.knew',
    text: 'I knew something was wrong.',
    minStage: 3,
    once: 'stage',
    durationMs: 3000,
  },
  {
    id: 'guilt.business',
    text: 'I kept telling myself it was none of my business.',
    minStage: 2,
    once: 'stage',
    durationMs: 3400,
  },
  {
    id: 'regret.could',
    text: 'I could have done something.',
    minStage: 1,
    once: 'stage',
    durationMs: 3000,
  },
  {
    id: 'final.heard_you',
    text: 'I heard you.',
    minStage: 1,
    once: 'session',
    durationMs: 4000,
  },
]

/** Optional pause-menu clarification (not a permanent HUD). */
export const PAUSE_RULES_TEXT =
  'If the floor feels normal, keep going downstairs.\n' +
  'If something unnatural has changed, turn back the way you came.\n' +
  'Reach the ground floor.'

export function noticeboardForStage(stage: NarrativeStage): NoticeboardContent {
  switch (stage) {
    case 8:
      return {
        papers: [
          {
            title: 'Laboratory Schedule',
            body: 'Laboratory access hours have been extended\nuntil midnight for exam week.',
          },
        ],
      }
    case 7:
      return {
        papers: [
          {
            title: 'After-Hours Notice',
            body: 'Students are reminded to report unusual\nincidents after normal operating hours.',
          },
        ],
      }
    case 6:
      return {
        papers: [
          {
            title: 'Request for Information',
            body: 'Anyone present in the building that evening\nis asked to come forward.',
          },
        ],
      }
    case 5:
      return {
        papers: [
          {
            title: 'Statement Extract',
            body: 'I heard something, but I couldn\'t tell\nwhat it was.',
          },
        ],
      }
    case 4:
      return {
        papers: [
          {
            title: 'Supplementary Statement',
            body: 'Did you believe someone was in distress?',
          },
        ],
      }
    case 3:
      return {
        papers: [
          {
            title: 'Contradiction',
            body: 'You knew it wasn\'t normal.',
          },
        ],
      }
    case 2:
      return {
        papers: [
          {
            title: 'Memory',
            body: 'You waited for the noise to stop.',
          },
        ],
      }
    case 1:
    default:
      return {
        papers: [
          {
            title: 'Admission',
            body: 'It stopped. You went back to work.',
          },
        ],
      }
  }
}

/** Map logical floor (8→0) to narrative stage (8→1). Floor 0 uses stage 1. */
export function stageFromFloor(floor: number): NarrativeStage {
  const s = Math.min(8, Math.max(1, floor === 0 ? 1 : floor))
  return s as NarrativeStage
}

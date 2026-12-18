import type { AnomalyDefinition } from './AnomalyDefinition'
import { ALL_OPEN_ID, applyAllOpen, canApplyAllOpen, restoreAllOpen } from './theyreAllOpen'
import {
  applyTheAudience,
  canApplyTheAudience,
  isTheAudienceEligible,
  restoreTheAudience,
  THE_AUDIENCE_ID,
} from './theAudience'
import {
  applyStillWorking,
  canApplyStillWorking,
  isStillWorkingEligible,
  restoreStillWorking,
  STILL_WORKING_ID,
} from './stillWorking'
import {
  applyTheMissingRoom,
  canApplyTheMissingRoom,
  isTheMissingRoomEligible,
  restoreTheMissingRoom,
  THE_MISSING_ROOM_ID,
} from './theMissingRoom'
import {
  applyTheWatcher,
  canApplyTheWatcher,
  isTheWatcherEligible,
  restoreTheWatcher,
  THE_WATCHER_ID,
} from './theWatcher'
import {
  applyYouHeardIt,
  canApplyYouHeardIt,
  isYouHeardItEligible,
  restoreYouHeardIt,
  YOU_HEARD_IT_ID,
} from './youHeardIt'
import {
  applyBehindYou,
  canApplyBehindYou,
  isBehindYouEligible,
  restoreBehindYou,
  BEHIND_YOU_ID,
} from './behindYou'

function findDoor(ctx: { doors: { build: { entityId: string } }[] }, id: string) {
  return ctx.doors.find((d) => d.build.entityId === id) as
    | import('../../world/interaction/DoorController').DoorController
    | undefined
}

export const ANOMALY_CATALOGUE: AnomalyDefinition[] = [
  {
    // Teaching anomaly: empty classrooms with monitors activating.
    id: STILL_WORKING_ID,
    category: 'scripted',
    difficulty: 'teaching',
    requiresAudio: false,
    canApply: canApplyStillWorking,
    isEligible: isStillWorkingEligible,
    apply(ctx) {
      // Choreography starts WAITING; teaching hint is armed by GameSession.
      if (!applyStillWorking(ctx)) {
        throw new Error('still_working prerequisites failed')
      }
    },
    restore(ctx) {
      restoreStillWorking(ctx)
    },
  },
  {
    // Former teaching door-open; retained as a weak catalogue entry.
    id: 'the_uninvited',
    canApply: (ctx) => !!findDoor(ctx, 'classroom.second.door.main')?.canStageOpen(ctx.player),
    category: 'door',
    difficulty: 'easy',
    requiresAudio: false,
    apply(ctx) {
      findDoor(ctx, 'classroom.second.door.main')?.open(true)
    },
    restore(ctx) {
      findDoor(ctx, 'classroom.second.door.main')?.restoreDefaultState(ctx.player)
    },
  },
  {
    id: THE_AUDIENCE_ID,
    category: 'visual',
    difficulty: 'medium',
    requiresAudio: false,
    canApply: canApplyTheAudience,
    isEligible: isTheAudienceEligible,
    apply(ctx) {
      if (!applyTheAudience(ctx)) {
        throw new Error('the_audience prerequisites failed')
      }
    },
    restore(ctx) {
      restoreTheAudience(ctx)
    },
  },
  {
    id: THE_MISSING_ROOM_ID,
    category: 'spatial',
    difficulty: 'medium',
    requiresAudio: false,
    canApply: canApplyTheMissingRoom,
    isEligible: isTheMissingRoomEligible,
    apply(ctx) {
      if (!applyTheMissingRoom(ctx)) {
        throw new Error('the_missing_room prerequisites failed')
      }
    },
    restore(ctx) {
      restoreTheMissingRoom(ctx)
    },
  },
  {
    id: THE_WATCHER_ID,
    category: 'scripted',
    difficulty: 'medium',
    requiresAudio: false,
    canApply: canApplyTheWatcher,
    isEligible: isTheWatcherEligible,
    apply(ctx) {
      if (!applyTheWatcher(ctx)) {
        throw new Error('the_watcher prerequisites failed')
      }
    },
    restore(ctx) {
      restoreTheWatcher(ctx)
    },
  },
  {
    id: YOU_HEARD_IT_ID,
    category: 'visual',
    difficulty: 'medium',
    requiresAudio: false,
    canApply: canApplyYouHeardIt,
    isEligible: isYouHeardItEligible,
    apply(ctx) {
      if (!applyYouHeardIt(ctx)) {
        throw new Error('you_heard_it prerequisites failed')
      }
    },
    restore(ctx) {
      restoreYouHeardIt(ctx)
    },
  },
  {
    id: BEHIND_YOU_ID,
    category: 'scripted',
    difficulty: 'medium',
    requiresAudio: false,
    canApply: canApplyBehindYou,
    isEligible: isBehindYouEligible,
    apply(ctx) {
      if (!applyBehindYou(ctx, ctx.entrySide ?? 'A')) {
        throw new Error('behind_you prerequisites failed')
      }
    },
    restore(ctx) {
      restoreBehindYou(ctx)
    },
  },
  {
    id: ALL_OPEN_ID,
    category: 'scripted',
    difficulty: 'medium',
    requiresAudio: false,
    canApply: canApplyAllOpen,
    isEligible: (ctx) => ctx.floor.materials.getDecay() >= 0.35,
    apply: applyAllOpen,
    restore: (ctx) => restoreAllOpen(ctx.floor),
  },
  {
    id: 'time_is_wrong',
    category: 'visual',
    difficulty: 'easy',
    requiresAudio: false,
    apply(ctx) {
      ctx.floor.propApis.clock?.setTime(3, 17)
    },
    restore(ctx) {
      ctx.floor.propApis.clock?.restoreTime()
    },
  },
  {
    id: 'impossible_change',
    category: 'landmark',
    difficulty: 'easy',
    requiresAudio: false,
    apply(ctx) {
      const sign = ctx.floor.entities.get('floor.sign.main')
      if (sign) {
        sign.visible = false
      }
    },
    restore(ctx) {
      const sign = ctx.floor.entities.get('floor.sign.main')
      if (sign) {
        sign.visible = true
      }
    },
  },
  {
    id: 'occupied_room',
    category: 'room',
    difficulty: 'medium',
    requiresAudio: false,
    apply(ctx) {
      const board =
        ctx.floor.entities.get('classroom.second.whiteboard') ??
        ctx.floor.entities.get('classroom.start.whiteboard')
      if (board) {
        board.userData._anomalyYaw = board.rotation.y
        board.rotation.y += 0.4
        board.updateMatrixWorld(true)
      }
    },
    restore(ctx) {
      const board =
        ctx.floor.entities.get('classroom.second.whiteboard') ??
        ctx.floor.entities.get('classroom.start.whiteboard')
      if (board && typeof board.userData._anomalyYaw === 'number') {
        board.rotation.y = board.userData._anomalyYaw
        delete board.userData._anomalyYaw
        board.updateMatrixWorld(true)
      }
    },
  },
  {
    id: 'closing_door',
    canApply: (ctx) => !!findDoor(ctx, 'classroom.second.door.main')?.canStageOpen(ctx.player),
    category: 'door',
    difficulty: 'medium',
    requiresAudio: false,
    apply(ctx) {
      findDoor(ctx, 'classroom.second.door.main')?.open(true)
      ctx.floor.group.userData._closingDoorAnomaly = true
    },
    restore(ctx) {
      ctx.floor.group.userData._closingDoorAnomaly = false
      findDoor(ctx, 'classroom.second.door.main')?.restoreDefaultState(ctx.player)
    },
  },
]

/**
 * Explicit prologue / active-loop state for Phase 1.7.
 */

export type LoopStage = 'PROLOGUE' | 'LOOP_ACTIVE'

export type LoopDirection = 'forward' | 'return'

export interface LoopStateSnapshot {
  stage: LoopStage
  prologueComplete: boolean
  forwardTransitionCount: number
  returnTransitionCount: number
  intentionalTransitionCount: number
  lastTransitionId: string | null
  lastDirection: LoopDirection | null
  lastSourceId: string | null
  lastDestinationId: string | null
  lastRejectedReason: string | null
  forwardTriggerArmed: boolean
}

export function createInitialLoopState(): LoopStateSnapshot {
  return {
    stage: 'PROLOGUE',
    prologueComplete: false,
    forwardTransitionCount: 0,
    returnTransitionCount: 0,
    intentionalTransitionCount: 0,
    lastTransitionId: null,
    lastDirection: null,
    lastSourceId: null,
    lastDestinationId: null,
    lastRejectedReason: null,
    forwardTriggerArmed: true,
  }
}

export type LoopTransitionEvent = {
  transitionId: string
  direction: LoopDirection
  iteration: number
  previousState: LoopStateSnapshot
  currentState: LoopStateSnapshot
  sourceId: string
  destinationId: string
}

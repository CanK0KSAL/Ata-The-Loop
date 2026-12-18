export interface LoopStateSnapshot {
  intentionalTransitionCount: number
  lastTransitionId: string | null
  lastSourceId: string | null
  lastDestinationId: string | null
  lastRejectedReason: string | null
  forwardTriggerArmed: boolean
}

export function createInitialLoopState(): LoopStateSnapshot {
  return {
    intentionalTransitionCount: 0,
    lastTransitionId: null,
    lastSourceId: null,
    lastDestinationId: null,
    lastRejectedReason: null,
    forwardTriggerArmed: true,
  }
}

export type LoopTransitionEvent = {
  transitionId: string
  iteration: number
  previousState: LoopStateSnapshot
  currentState: LoopStateSnapshot
  sourceId: string
  destinationId: string
}

import type { StairSide } from '../loop/LoopConfig'
import type { LoopDirection } from '../loop/LoopState'

/** Physical transition identity (which plane was crossed). */
export type PhysicalRoute = 'B_TO_A' | 'A_TO_B'

export type DecisionKind = 'FORWARD' | 'RETURN'

/**
 * Entry-relative semantics (Phase 1.8):
 * Entered from A → A=RETURN, B=FORWARD
 * Entered from B → B=RETURN, A=FORWARD
 */
export function physicalToDecision(
  physical: PhysicalRoute,
  entrySide: StairSide | null,
): DecisionKind {
  // Prologue / first arrival: treat B_TO_A as FORWARD.
  if (entrySide === null) {
    return physical === 'B_TO_A' ? 'FORWARD' : 'RETURN'
  }
  if (entrySide === 'A') {
    return physical === 'B_TO_A' ? 'FORWARD' : 'RETURN'
  }
  // Entered from B
  return physical === 'B_TO_A' ? 'RETURN' : 'FORWARD'
}

export function loopDirectionToPhysical(
  direction: LoopDirection,
): PhysicalRoute {
  return direction === 'forward' ? 'B_TO_A' : 'A_TO_B'
}

export function nextEntrySide(physical: PhysicalRoute): StairSide {
  return physical === 'B_TO_A' ? 'A' : 'B'
}

export function evaluateDecision(
  decision: DecisionKind,
  anomalyPresent: boolean,
): 'correct' | 'incorrect' {
  if (!anomalyPresent) {
    return decision === 'FORWARD' ? 'correct' : 'incorrect'
  }
  return decision === 'RETURN' ? 'correct' : 'incorrect'
}

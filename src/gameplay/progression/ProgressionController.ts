import type { StairSide } from '../loop/LoopConfig'
import {
  evaluateDecision,
  loopDirectionToPhysical,
  nextEntrySide,
  physicalToDecision,
  type DecisionKind,
} from './RouteDecision'
import type { LoopDirection } from '../loop/LoopState'

export type ProgressionPhase =
  | 'PROLOGUE'
  | 'ONBOARDING'
  | 'OBSERVATION'
  | 'FINAL_SEQUENCE'
  | 'VICTORY'

export interface AttemptState {
  id: number
  anomalyPresent: boolean
  anomalyId: string | null
  scored: boolean
}

export interface ProgressionSnapshot {
  phase: ProgressionPhase
  floor: number
  attemptId: number
  entrySide: StairSide | null
  correctCount: number
  incorrectCount: number
  anomalyPresent: boolean
  anomalyId: string | null
  /** True after the current attempt has already been scored. */
  attemptScored: boolean
  lastDecision: DecisionKind | null
  lastResult: 'correct' | 'incorrect' | 'unscored' | null
  onboardingComplete: boolean
}

export class ProgressionController {
  private phase: ProgressionPhase = 'PROLOGUE'
  private floor = 8
  private attemptId = 0
  private entrySide: StairSide | null = null
  private correctCount = 0
  private incorrectCount = 0
  private onboardingComplete = false
  private attempt: AttemptState = {
    id: 0,
    anomalyPresent: false,
    anomalyId: null,
    scored: false,
  }
  private lastDecision: DecisionKind | null = null
  private lastResult: 'correct' | 'incorrect' | 'unscored' | null = null

  getSnapshot(): ProgressionSnapshot {
    return {
      phase: this.phase,
      floor: this.floor,
      attemptId: this.attempt.id,
      entrySide: this.entrySide,
      correctCount: this.correctCount,
      incorrectCount: this.incorrectCount,
      anomalyPresent: this.attempt.anomalyPresent,
      anomalyId: this.attempt.anomalyId,
      attemptScored: this.attempt.scored,
      lastDecision: this.lastDecision,
      lastResult: this.lastResult,
      onboardingComplete: this.onboardingComplete,
    }
  }

  reset(): void {
    this.phase = 'PROLOGUE'
    this.floor = 8
    this.attemptId = 0
    this.entrySide = null
    this.correctCount = 0
    this.incorrectCount = 0
    this.onboardingComplete = false
    this.attempt = { id: 0, anomalyPresent: false, anomalyId: null, scored: false }
    this.lastDecision = null
    this.lastResult = null
  }

  /** First B→A: onboarding, floor stays 8. Attempt setup follows via beginAttempt. */
  completeOnboarding(arrivalEntrySide: StairSide): void {
    this.onboardingComplete = true
    this.phase = 'OBSERVATION'
    this.entrySide = arrivalEntrySide
  }

  beginAttempt(anomalyPresent: boolean, anomalyId: string | null): void {
    this.attemptId += 1
    this.attempt = {
      id: this.attemptId,
      anomalyPresent,
      anomalyId,
      scored: false,
    }
    if (this.phase === 'PROLOGUE' && this.onboardingComplete) {
      this.phase = 'OBSERVATION'
    }
  }

  setCurrentAnomaly(anomalyPresent: boolean, anomalyId: string | null): void {
    this.attempt.anomalyPresent = anomalyPresent
    this.attempt.anomalyId = anomalyId
  }

  /**
   * Score a completed physical transition.
   * Returns null if duplicate / not in observation scoring.
   */
  scoreTransition(direction: LoopDirection): {
    decision: DecisionKind
    result: 'correct' | 'incorrect' | 'unscored'
    floor: number
    victory: boolean
  } | null {
    const physical = loopDirectionToPhysical(direction)

    // First transfer: onboarding, unscored.
    if (!this.onboardingComplete) {
      this.completeOnboarding(nextEntrySide(physical))
      this.lastDecision = physicalToDecision(physical, null)
      this.lastResult = 'unscored'
      return {
        decision: this.lastDecision,
        result: 'unscored',
        floor: this.floor,
        victory: false,
      }
    }

    if (this.phase === 'FINAL_SEQUENCE' || this.phase === 'VICTORY') {
      return null
    }

    if (this.attempt.scored) {
      return null
    }

    const decision = physicalToDecision(physical, this.entrySide)
    const result = evaluateDecision(decision, this.attempt.anomalyPresent)
    this.attempt.scored = true
    this.lastDecision = decision
    this.lastResult = result

    if (result === 'correct') {
      this.correctCount += 1
      this.floor = Math.max(0, this.floor - 1)
    } else {
      this.incorrectCount += 1
      this.floor = 8
    }

    this.entrySide = nextEntrySide(physical)

    if (this.floor === 0 && result === 'correct') {
      this.phase = 'FINAL_SEQUENCE'
      return { decision, result, floor: 0, victory: true }
    }

    return { decision, result, floor: this.floor, victory: false }
  }

  markVictory(): void {
    this.setCurrentAnomaly(false, null)
    this.phase = 'VICTORY'
  }

  setPhase(phase: ProgressionPhase): void {
    this.phase = phase
  }
}

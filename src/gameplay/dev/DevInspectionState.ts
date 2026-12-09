/**
 * Pure derivation of DEV testing HUD fields from authoritative gameplay state.
 * Never randomizes — callers pass live GameSession / director snapshots.
 */
import type { StairSide } from '../loop/LoopConfig'
import type { ProgressionSnapshot } from '../progression/ProgressionController'
import { getAnomalyInspectionMeta } from './anomalyInspectionMeta'

export type CorrectDecisionKind = 'FORWARD' | 'RETURN'

export interface CorrectRouteInfo {
  /** Logical correct decision for the current observation attempt. */
  decision: CorrectDecisionKind
  /** Physical stairwell that implements that decision. */
  stairwell: StairSide
  /** Short physical meaning of that stairwell. */
  physicalNote: string
  /** Single-line HUD summary, e.g. "RETURN — STAIRWELL A". */
  summary: string
}

export interface DevInspectionSnapshot {
  phase: string
  narrativeStage: number
  logicalFloor: number
  attemptId: number
  anomalyPresent: boolean
  anomalyId: string | null
  anomalyDisplayName: string
  anomalyTarget: string
  anomalyClue: string
  /** Optional DEV diagnostics (chair counts, etc.). */
  anomalyDiagnostics: string | null
  entrySide: StairSide | null
  /** Null during unscored prologue — no scored answer yet. */
  correctRoute: CorrectRouteInfo | null
  prologueHint: string | null
  scoringArmed: boolean
  forwardTriggerArmed: boolean
  returnTriggerArmed: boolean
  atmosphereProfile: string
  appliedDecay: number
  peakDecay: number
  materialVariant: string
  activeDetailCount: number
  catalogDetailCount: number
  environmentPreviewActive: boolean
  correctCount: number
  incorrectCount: number
  recoveryCount: number
  lastDecision: string | null
  lastResult: string | null
}

export interface DevInspectionInput {
  progression: ProgressionSnapshot
  narrativeStage: number
  atmosphereProfile: string
  appliedDecay: number
  peakDecay: number
  materialVariant: string
  activeDetailCount: number
  catalogDetailCount: number
  environmentPreviewActive: boolean
  recoveryCount: number
  forwardTriggerArmed: boolean
  returnTriggerArmed: boolean
}

/** Stairwell A = arrival / upper; B = descent / lower. */
export function stairwellPhysicalNote(side: StairSide): string {
  return side === 'A' ? 'upper flight / arrival' : 'lower flight / descent'
}

/**
 * Entry-relative mapping:
 * Entered from A → RETURN=A, FORWARD=B
 * Entered from B → RETURN=B, FORWARD=A
 */
export function stairwellForDecision(
  entrySide: StairSide,
  decision: CorrectDecisionKind,
): StairSide {
  if (entrySide === 'A') {
    return decision === 'RETURN' ? 'A' : 'B'
  }
  return decision === 'RETURN' ? 'B' : 'A'
}

export function deriveCorrectRoute(
  entrySide: StairSide,
  anomalyPresent: boolean,
): CorrectRouteInfo {
  const decision: CorrectDecisionKind = anomalyPresent ? 'RETURN' : 'FORWARD'
  const stairwell = stairwellForDecision(entrySide, decision)
  const physicalNote = stairwellPhysicalNote(stairwell)
  return {
    decision,
    stairwell,
    physicalNote,
    summary: `${decision} — STAIRWELL ${stairwell}`,
  }
}

export function buildDevInspectionSnapshot(
  input: DevInspectionInput,
): DevInspectionSnapshot {
  const prog = input.progression
  const meta = getAnomalyInspectionMeta(prog.anomalyId)
  const prologue = !prog.onboardingComplete
  const observationReady =
    prog.onboardingComplete &&
    prog.phase !== 'VICTORY' &&
    prog.phase !== 'FINAL_SEQUENCE'

  let correctRoute: CorrectRouteInfo | null = null
  let prologueHint: string | null = null

  if (prologue) {
    prologueHint = 'PROLOGUE — UNLOCKED DESCENT ROUTE B'
  } else if (observationReady && prog.entrySide) {
    // Only show a scored answer when an observation attempt context exists.
    // attemptId 0 before first beginAttempt after onboarding is still valid once
    // prepareNextObservation has run (attemptId >= 1).
    if (prog.attemptId > 0 || prog.phase === 'OBSERVATION') {
      correctRoute = deriveCorrectRoute(prog.entrySide, prog.anomalyPresent)
    }
  }

  const scoringArmed =
    observationReady &&
    prog.attemptId > 0 &&
    !prog.attemptScored &&
    (input.forwardTriggerArmed || input.returnTriggerArmed)

  return {
    phase: prog.phase,
    narrativeStage: input.narrativeStage,
    logicalFloor: prog.floor,
    attemptId: prog.attemptId,
    anomalyPresent: prog.anomalyPresent,
    anomalyId: prog.anomalyId,
    anomalyDisplayName: prog.anomalyPresent
      ? (meta?.displayName ?? prog.anomalyId ?? 'UNKNOWN')
      : 'NONE',
    anomalyTarget: prog.anomalyPresent
      ? (meta?.target ?? '(unknown)')
      : '—',
    anomalyClue: prog.anomalyPresent
      ? (meta?.clue ?? '(unknown)')
      : 'No anomaly — baseline observation',
    anomalyDiagnostics: prog.anomalyPresent
      ? (meta?.diagnostics ?? null)
      : null,
    entrySide: prog.entrySide,
    correctRoute,
    prologueHint,
    scoringArmed,
    forwardTriggerArmed: input.forwardTriggerArmed,
    returnTriggerArmed: input.returnTriggerArmed,
    atmosphereProfile: input.atmosphereProfile,
    appliedDecay: input.appliedDecay,
    peakDecay: input.peakDecay,
    materialVariant: input.materialVariant,
    activeDetailCount: input.activeDetailCount,
    catalogDetailCount: input.catalogDetailCount,
    environmentPreviewActive: input.environmentPreviewActive,
    correctCount: prog.correctCount,
    incorrectCount: prog.incorrectCount,
    recoveryCount: input.recoveryCount,
    lastDecision: prog.lastDecision,
    lastResult: prog.lastResult,
  }
}

/** Format snapshot into compact HUD lines (upper-left overlay). */
export function formatDevInspectionLines(
  snap: DevInspectionSnapshot,
): string[] {
  const lines: string[] = []
  if (snap.environmentPreviewActive) {
    lines.push('*** ENVIRONMENT PREVIEW ACTIVE ***')
  }
  lines.push(`STAGE: ${snap.narrativeStage}  PHASE: ${snap.phase}`)
  lines.push(`FLOOR: ${snap.logicalFloor}  ATTEMPT: ${snap.attemptId}`)

  if (snap.anomalyPresent && snap.anomalyId) {
    lines.push(`ANOMALY: ${snap.anomalyDisplayName}`)
    lines.push(`ID: ${snap.anomalyId}`)
    lines.push(`TARGETS: ${snap.anomalyTarget}`)
    lines.push(`CLUE: ${snap.anomalyClue}`)
    if (snap.anomalyDiagnostics) {
      for (const diagLine of snap.anomalyDiagnostics.split('\n')) {
        if (diagLine.startsWith('PHASE:') || diagLine.startsWith('OBSERVED:')) {
          lines.push(diagLine)
        } else if (
          diagLine.startsWith('POTENTIALLY ') ||
          diagLine.startsWith('OCCLUDED:') ||
          diagLine.startsWith('LOOK-AWAY') ||
          diagLine.startsWith('DISTANCE:') ||
          diagLine.startsWith('ROTATION ') ||
          diagLine.startsWith('POSITION ') ||
          diagLine.startsWith('COLLIDER:')
        ) {
          lines.push(diagLine)
        } else {
          lines.push(`DIAG: ${diagLine}`)
        }
      }
    }
  } else {
    lines.push('ANOMALY: NONE')
    lines.push(`CLUE: ${snap.anomalyClue}`)
  }

  if (snap.prologueHint) {
    lines.push(snap.prologueHint)
    lines.push('SCORED ANSWER: (not yet — complete first descent)')
  } else {
    lines.push(
      `ENTRY: ${snap.entrySide ? `Stairwell ${snap.entrySide}` : '—'}`,
    )
    if (snap.correctRoute) {
      lines.push(`CORRECT ROUTE: ${snap.correctRoute.summary}`)
      lines.push(`PHYSICAL: ${snap.correctRoute.physicalNote}`)
    } else {
      lines.push('CORRECT ROUTE: (awaiting observation attempt)')
    }
  }

  lines.push(
    `SCORING ARMED: ${snap.scoringArmed ? 'YES' : 'NO'}  (F=${snap.forwardTriggerArmed ? '1' : '0'} R=${snap.returnTriggerArmed ? '1' : '0'})`,
  )
  lines.push(`ATMO: ${snap.atmosphereProfile}`)
  lines.push(`VARIANT: ${snap.materialVariant}`)
  lines.push(
    `DECAY: ${Math.round(snap.appliedDecay * 100)}%  PEAK: ${Math.round(snap.peakDecay * 100)}%`,
  )
  lines.push(
    `DETAILS: ${snap.activeDetailCount}/${snap.catalogDetailCount} active`,
  )
  lines.push(
    `CORRECT: ${snap.correctCount}  INCORRECT: ${snap.incorrectCount}`,
  )
  lines.push(`RECOVERIES: ${snap.recoveryCount}`)
  if (snap.lastResult) {
    lines.push(`LAST: ${snap.lastDecision ?? '—'} → ${snap.lastResult}`)
  }
  return lines
}

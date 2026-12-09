import { describe, expect, it } from 'vitest'
import {
  buildDevInspectionSnapshot,
  deriveCorrectRoute,
  formatDevInspectionLines,
  stairwellForDecision,
} from './DevInspectionState'
import type { ProgressionSnapshot } from '../progression/ProgressionController'

function baseProg(
  overrides: Partial<ProgressionSnapshot> = {},
): ProgressionSnapshot {
  return {
    phase: 'OBSERVATION',
    floor: 6,
    attemptId: 2,
    entrySide: 'A',
    correctCount: 2,
    incorrectCount: 0,
    anomalyPresent: false,
    anomalyId: null,
    attemptScored: false,
    lastDecision: 'FORWARD',
    lastResult: 'correct',
    onboardingComplete: true,
    ...overrides,
  }
}

function insp(
  progression: ProgressionSnapshot,
  extra: Partial<{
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
  }> = {},
) {
  return buildDevInspectionSnapshot({
    progression,
    narrativeStage: 6,
    atmosphereProfile: 'NEGLECTED',
    appliedDecay: 0.25,
    peakDecay: 0.25,
    materialVariant: 'NEGLECTED',
    activeDetailCount: 5,
    catalogDetailCount: 40,
    environmentPreviewActive: false,
    recoveryCount: 0,
    forwardTriggerArmed: true,
    returnTriggerArmed: true,
    ...extra,
  })
}

describe('DevInspectionState route derivation', () => {
  it('maps entry A: RETURN=A, FORWARD=B', () => {
    expect(stairwellForDecision('A', 'RETURN')).toBe('A')
    expect(stairwellForDecision('A', 'FORWARD')).toBe('B')
    expect(deriveCorrectRoute('A', false).summary).toBe(
      'FORWARD — STAIRWELL B',
    )
    expect(deriveCorrectRoute('A', true).summary).toBe('RETURN — STAIRWELL A')
  })

  it('maps entry B: RETURN=B, FORWARD=A', () => {
    expect(stairwellForDecision('B', 'RETURN')).toBe('B')
    expect(stairwellForDecision('B', 'FORWARD')).toBe('A')
    expect(deriveCorrectRoute('B', false).summary).toBe(
      'FORWARD — STAIRWELL A',
    )
    expect(deriveCorrectRoute('B', true).summary).toBe('RETURN — STAIRWELL B')
  })

  it('shows prologue hint without scored answer', () => {
    const snap = insp(
      baseProg({
        phase: 'PROLOGUE',
        onboardingComplete: false,
        entrySide: null,
        attemptId: 0,
        floor: 8,
        lastResult: null,
        lastDecision: null,
      }),
      {
        narrativeStage: 8,
        atmosphereProfile: 'PRISTINE',
        appliedDecay: 0,
        peakDecay: 0,
        materialVariant: 'PRISTINE',
        activeDetailCount: 0,
        forwardTriggerArmed: true,
        returnTriggerArmed: false,
      },
    )
    expect(snap.prologueHint).toMatch(/PROLOGUE.*ROUTE B/i)
    expect(snap.correctRoute).toBeNull()
    const text = formatDevInspectionLines(snap).join('\n')
    expect(text).toContain('PROLOGUE')
    expect(text).not.toContain('CORRECT ROUTE: FORWARD')
  })

  it('normal attempt shows FORWARD destination from entry', () => {
    const snap = insp(
      baseProg({
        entrySide: 'A',
        anomalyPresent: false,
        anomalyId: null,
      }),
    )
    expect(snap.anomalyPresent).toBe(false)
    expect(snap.anomalyDisplayName).toBe('NONE')
    expect(snap.correctRoute?.summary).toBe('FORWARD — STAIRWELL B')
    expect(snap.scoringArmed).toBe(true)
    expect(formatDevInspectionLines(snap).join('\n')).toMatch(/DETAILS:/)
  })

  it('anomalous attempt shows RETURN to entry stairwell', () => {
    const snap = insp(
      baseProg({
        entrySide: 'B',
        anomalyPresent: true,
        anomalyId: 'time_is_wrong',
      }),
      {
        narrativeStage: 5,
        atmosphereProfile: 'ABANDONED',
        appliedDecay: 0.35,
        peakDecay: 0.35,
        materialVariant: 'ABANDONED',
        recoveryCount: 1,
      },
    )
    expect(snap.anomalyId).toBe('time_is_wrong')
    expect(snap.anomalyClue).toMatch(/03:17/)
    expect(snap.anomalyTarget).toMatch(/clock/i)
    expect(snap.correctRoute?.summary).toBe('RETURN — STAIRWELL B')
    expect(snap.recoveryCount).toBe(1)
  })

  it('marks environment preview separately from peak decay', () => {
    const snap = insp(baseProg({ floor: 8 }), {
      narrativeStage: 8,
      atmosphereProfile: 'DETERIORATED',
      appliedDecay: 1,
      peakDecay: 0,
      materialVariant: 'DETERIORATED',
      environmentPreviewActive: true,
    })
    expect(snap.environmentPreviewActive).toBe(true)
    expect(snap.peakDecay).toBe(0)
    expect(formatDevInspectionLines(snap)[0]).toMatch(/PREVIEW/)
  })

  it('disables scoring armed when attempt already scored', () => {
    const snap = insp(baseProg({ attemptScored: true }))
    expect(snap.scoringArmed).toBe(false)
  })
})

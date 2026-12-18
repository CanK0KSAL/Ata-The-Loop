import { describe, expect, it } from 'vitest'
import { buildDevInspectionSnapshot, formatDevInspectionLines } from './DevInspectionState'
import { ProgressionController } from '../progression/ProgressionController'

function inspect(p: ProgressionController, anomalyId: string | null = null) {
  return buildDevInspectionSnapshot({
    progression: p.getSnapshot(), anomalyId, narrativeStage: 8, atmosphereProfile: 'PRISTINE',
    appliedDecay: 0, peakDecay: 0, materialVariant: 'PRISTINE', activeDetailCount: 0,
    catalogDetailCount: 40, environmentPreviewActive: false, recoveryCount: 1,
    forwardTriggerArmed: true, arrivalDoorState: 'closed', arrivalLocked: true, pendingRestores: 1,
  })
}

describe('DEV journey inspection', () => {
  it('distinguishes the repetition, arrival lock, gate and pending cleanup', () => {
    const p = new ProgressionController()
    const text = () => formatDevInspectionLines(inspect(p)).join('\n')
    expect(text()).toContain('PROLOGUE')
    expect(text()).toContain('REPETITION: PENDING')
    expect(text()).toContain('A: closed  LOCKED')
    expect(text()).toContain('PENDING RESTORES: 1')
    expect(text()).toContain('B: OPEN')
    p.commitDescent(1)
    p.blockDescent(p.getVisitToken(), 'projector')
    expect(text()).toContain('REPETITION: DONE')
    expect(text()).toContain('B: projector')
    expect(text()).not.toMatch(/SCOR|ANSWER|CORRECT ROUTE/)
  })

  it('keeps encounter clues independent of progression and preview independent of peak', () => {
    const p = new ProgressionController()
    expect(inspect(p).anomalyDisplayName).toBe('NONE')
    const snap = inspect(p, 'time_is_wrong')
    expect(snap.anomalyClue).toMatch(/03:17/)
    expect(snap.anomalyTarget).toMatch(/clock/i)
    expect(snap.recoveryCount).toBe(1)
    expect(snap.descentAvailable).toBe(true)
    const preview = { ...snap, environmentPreviewActive: true, appliedDecay: 1 }
    expect(formatDevInspectionLines(preview)[0]).toMatch(/PREVIEW/)
    expect(preview.peakDecay).toBe(0)
  })
})

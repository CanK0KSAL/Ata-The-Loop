import { describe, expect, it } from 'vitest'
import { ProgressionController } from './ProgressionController'
import {
  evaluateDecision,
  physicalToDecision,
  nextEntrySide,
} from './RouteDecision'

describe('RouteDecision', () => {
  it('maps entry-relative forward/return (entered from A)', () => {
    expect(physicalToDecision('B_TO_A', 'A')).toBe('FORWARD')
    expect(physicalToDecision('A_TO_B', 'A')).toBe('RETURN')
  })

  it('maps entry-relative forward/return (entered from B)', () => {
    expect(physicalToDecision('B_TO_A', 'B')).toBe('RETURN')
    expect(physicalToDecision('A_TO_B', 'B')).toBe('FORWARD')
  })

  it('evaluates truth table', () => {
    expect(evaluateDecision('FORWARD', false)).toBe('correct')
    expect(evaluateDecision('RETURN', false)).toBe('incorrect')
    expect(evaluateDecision('RETURN', true)).toBe('correct')
    expect(evaluateDecision('FORWARD', true)).toBe('incorrect')
  })

  it('tracks next entry side', () => {
    expect(nextEntrySide('B_TO_A')).toBe('A')
    expect(nextEntrySide('A_TO_B')).toBe('B')
  })
})

describe('ProgressionController', () => {
  it('prologue loop does not decrement floor', () => {
    const p = new ProgressionController()
    const r = p.scoreTransition('forward')
    expect(r?.result).toBe('unscored')
    expect(r?.floor).toBe(8)
    expect(p.getSnapshot().onboardingComplete).toBe(true)
    expect(p.getSnapshot().entrySide).toBe('A')
  })

  it('correct forward decrements once', () => {
    const p = new ProgressionController()
    p.scoreTransition('forward')
    p.beginAttempt(false, null)
    const r = p.scoreTransition('forward')
    expect(r?.result).toBe('correct')
    expect(r?.floor).toBe(7)
    expect(p.getSnapshot().correctCount).toBe(1)
  })

  it('wrong decision resets to 8', () => {
    const p = new ProgressionController()
    p.scoreTransition('forward')
    p.beginAttempt(false, null)
    p.scoreTransition('forward') // 7
    p.beginAttempt(false, null)
    const r = p.scoreTransition('return')
    expect(r?.result).toBe('incorrect')
    expect(r?.floor).toBe(8)
    expect(p.getSnapshot().incorrectCount).toBe(1)
  })

  it('anomaly return is correct', () => {
    const p = new ProgressionController()
    p.scoreTransition('forward')
    p.beginAttempt(true, 'time_is_wrong')
    const r = p.scoreTransition('return')
    expect(r?.decision).toBe('RETURN')
    expect(r?.result).toBe('correct')
    expect(r?.floor).toBe(7)
  })

  it('rejects duplicate attempt score', () => {
    const p = new ProgressionController()
    p.scoreTransition('forward')
    p.beginAttempt(false, null)
    expect(p.scoreTransition('forward')).not.toBeNull()
    expect(p.scoreTransition('forward')).toBeNull()
  })

  it('reaches floor 0 after eight correct scored decisions', () => {
    const p = new ProgressionController()
    p.scoreTransition('forward')
    for (let i = 0; i < 8; i += 1) {
      p.beginAttempt(false, null)
      // Alternate entry: after B_TO_A entry is A; forward is B_TO_A
      // After A_TO_B entry is B; forward is A_TO_B
      const snap = p.getSnapshot()
      const dir = snap.entrySide === 'A' ? 'forward' : 'return'
      const r = p.scoreTransition(dir)
      expect(r?.result).toBe('correct')
    }
    expect(p.getSnapshot().floor).toBe(0)
    expect(p.getSnapshot().phase).toBe('FINAL_SEQUENCE')
  })
})

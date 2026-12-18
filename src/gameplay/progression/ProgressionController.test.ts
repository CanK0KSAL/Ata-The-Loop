import { describe, expect, it } from 'vitest'
import { ProgressionController } from './ProgressionController'

describe('The descent', () => {
  it('starts in ATA-204, repeats once and completes after eight more crossings', () => {
    const p = new ProgressionController()
    expect(p.getSnapshot()).toEqual({
      phase: 'PROLOGUE', floor: 8, visitId: 0, repetitionComplete: false,
      completedDescents: 0, descentAvailable: true, blockReason: null,
    })
    const floors = [p.getSnapshot().floor]
    for (let i = 1; i <= 9; i++) {
      const visit = p.commitDescent(i)!
      expect(visit.visitId).toBe(i)
      expect(visit.repetitionComplete).toBe(true)
      expect(visit.completedDescents).toBe(i - 1)
      floors.push(visit.floor)
      expect(p.commitDescent(i)).toBeNull()
      expect(p.getSnapshot()).toEqual(visit)
    }
    expect(floors).toEqual([8, 8, 7, 6, 5, 4, 3, 2, 1, 0])
    expect(p.getSnapshot()).toMatchObject({ phase: 'VICTORY', descentAvailable: false })
    expect(p.commitDescent(10)).toBeNull()
    expect(p.blockDescent(p.getVisitToken(), 'late')).toBeNull()
    p.reset()
    expect(p.commitDescent(1)?.floor).toBe(8)
  })

  it('rejects skipped transfers and isolates named owners and stale callbacks', () => {
    const p = new ProgressionController()
    expect(p.commitDescent(2)).toBeNull()
    const first = p.getVisitToken()
    const release = p.blockDescent(first, 'classroom')!
    expect(p.canDescend()).toBe(false)
    expect(p.commitDescent(1)).toBeNull()
    expect(p.blockDescent(first, 'other')).toBeNull()
    release()
    const cancel = p.blockDescent(first, 'evidence')!
    release()
    expect(p.getSnapshot().blockReason).toBe('evidence')
    cancel()
    expect(p.commitDescent(1)?.descentAvailable).toBe(true)
    expect(p.blockDescent(first, 'stale')).toBeNull()
    p.blockDescent(p.getVisitToken(), 'new visit')
    cancel()
    expect(p.getSnapshot().blockReason).toBe('new visit')
  })

  it('invalidates pending acquisition and release even on replay of the same visit', () => {
    const p = new ProgressionController()
    const stale = p.getVisitToken()
    const old = p.blockDescent(stale, 'old')!
    p.reset()
    expect(p.canDescend()).toBe(true)
    expect(p.blockDescent(stale, 'old')).toBeNull()
    p.blockDescent(p.getVisitToken(), 'new')
    old()
    expect(p.getSnapshot().blockReason).toBe('new')
  })
})

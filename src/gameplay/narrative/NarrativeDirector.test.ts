import { describe, expect, it } from 'vitest'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { ThoughtController } from './ThoughtController'
import { NarrativeDirector } from './NarrativeDirector'
import { noticeboardForStage } from './narrativeContent'

function mockPresenter() {
  const shown: string[] = []
  return {
    shown,
    presenter: {
      show(text: string) {
        shown.push(text)
      },
      hide() {},
      setEnabled() {},
    },
  }
}

describe('NarrativeDirector', () => {
  it('unlocks deeper stages and preserves them after wrong-route reset', () => {
    const floor = buildUniversityFloor()
    registerUniversityFloorColliders(new CollisionWorld(), floor)
    const { presenter } = mockPresenter()
    const thoughts = new ThoughtController(presenter)
    const narrative = new NarrativeDirector(floor, thoughts)

    narrative.syncFromFloor(5, false)
    expect(narrative.getHighestStage()).toBe(5)

    narrative.syncFromFloor(8, true)
    expect(narrative.getHighestStage()).toBe(5)

    const content = noticeboardForStage(5)
    expect(content.papers[0]?.title).toContain('Statement')
  })

  it('one-time thoughts do not repeat', () => {
    const { presenter, shown } = mockPresenter()
    const thoughts = new ThoughtController(presenter)
    expect(thoughts.tryTrigger('wake.fell_asleep', 10)).toBe(true)
    thoughts.update(0.016)
    expect(shown.length).toBe(1)
    thoughts.update(5)
    expect(thoughts.tryTrigger('wake.fell_asleep', 10)).toBe(false)
  })

  it('restart clears narrative history', () => {
    const floor = buildUniversityFloor()
    const { presenter } = mockPresenter()
    const thoughts = new ThoughtController(presenter)
    const narrative = new NarrativeDirector(floor, thoughts)
    narrative.syncFromFloor(3, false)
    thoughts.tryTrigger('admit.knew', 2)
    thoughts.update(0.01)
    thoughts.update(5)
    narrative.reset()
    thoughts.reset()
    expect(narrative.getHighestStage()).toBe(8)
    expect(thoughts.getDeliveredIds()).toEqual([])
  })

  it('noticeboard content matches story stage', () => {
    expect(noticeboardForStage(8).papers[0]?.body).toMatch(/midnight/i)
    expect(noticeboardForStage(1).papers[0]?.body).toMatch(/went back to work/i)
  })
})

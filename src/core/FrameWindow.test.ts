import { expect, it } from 'vitest'
import { FrameWindow } from './FrameWindow'

it('bounds active frame history and skips paused, hidden or suspended time', () => {
  const frames = new FrameWindow()
  expect(frames.snapshot().fps).toBeNull()
  frames.sample(1,true)
  frames.sample(20,false)
  frames.sample(1300,true)
  frames.sample(1320,true)
  frames.sample(6200,true)
  expect(frames.snapshot()).toEqual({ samples: 1, fps: 50, averageMs: 20, p50Ms: 20, p95Ms: 20, p99Ms: 20 })
  for (let i=1;i<=130;i++) frames.sample(6200+i*16,true)
  expect(frames.snapshot()).toEqual({ samples: 120, fps: 62.5, averageMs: 16, p50Ms: 16, p95Ms: 16, p99Ms: 16 })
})

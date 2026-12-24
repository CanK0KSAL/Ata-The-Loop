import { afterEach, expect, it, vi } from 'vitest'
import { presets, readQuality, renderScale, saveQuality, type Quality } from './Quality'
import { FrameWindow } from './FrameWindow'

afterEach(() => vi.unstubAllGlobals())

it('keeps graphics choices local and tolerates blocked or corrupt storage', () => {
  const values = new Map<string,string>()
  const localStorage = { getItem: values.get.bind(values), setItem: values.set.bind(values) }
  vi.stubGlobal('window',{ localStorage })
  expect(readQuality()).toBe('balanced')
  saveQuality('high')
  expect(readQuality()).toBe('high')
  for (const key of values.keys()) values.set(key,'constructor')
  expect(readQuality()).toBe('balanced')
  vi.stubGlobal('window',{ get localStorage() { throw new Error('blocked') } })
  expect(readQuality()).toBe('balanced')
  expect(() => saveQuality('performance')).not.toThrow()
})

it('bounds both dimensions by DPR and total pixels without changing aspect', () => {
  for (const id of Object.keys(presets) as Quality[]) {
    for (const [w,h,dpr] of [[1280,720,1],[1440,900,2],[800,1800,3],[3840,2160,2],[3440,1440,1.25]]) {
      const ratio = renderScale(id,w,h,dpr)
      expect(ratio).toBeLessThanOrEqual(Math.min(dpr,presets[id].maxDpr))
      expect(Math.floor(w*ratio)*Math.floor(h*ratio)).toBeLessThanOrEqual(presets[id].pixels)
    }
  }
  expect(renderScale('performance',1280,720,2)).toBe(0.75)
  expect(renderScale('balanced',1280,720,2)).toBe(1)
  expect(renderScale('high',1280,720,2)).toBe(2)
})

it('separates median and tail intervals and resets after changing graphics', () => {
  const frames = new FrameWindow()
  let t = 0
  frames.sample(t,true)
  for (let i=1;i<=100;i++) frames.sample(t+=i,true)
  expect(frames.snapshot()).toMatchObject({p50Ms:50,p95Ms:95,p99Ms:99})
  frames.reset()
  frames.sample(5100,true)
  expect(frames.snapshot()).toMatchObject({samples:0,p99Ms:null})
})

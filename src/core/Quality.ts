export const presets = {
  performance: { maxDpr: 0.75, pixels: 960 * 540, anisotropy: 1 },
  balanced: { maxDpr: 1, pixels: 1280 * 720, anisotropy: 1 },
  high: { maxDpr: 2, pixels: 2560 * 1440, anisotropy: 8 },
} as const
export type Quality = keyof typeof presets
const key = 'ata.render.quality'

export function isQuality(value: unknown): value is Quality {
  return typeof value === 'string' && Object.hasOwn(presets, value)
}

export function readQuality(): Quality {
  try {
    const saved = window.localStorage.getItem(key)
    if (isQuality(saved)) return saved
  } catch { /* Storage can be blocked even in a first-party tab. */ }
  return 'balanced'
}

export function saveQuality(value: Quality): void {
  try { window.localStorage.setItem(key, value) } catch { /* Keep this session's selection. */ }
}

/** CSS stays native. The ratio applies only to the 3D drawing buffer. */
export function renderScale(quality: Quality, width: number, height: number, dpr: number): number {
  const { maxDpr, pixels } = presets[quality]
  return Math.min(dpr > 0 ? dpr : 1, maxDpr, Math.sqrt(pixels / (Math.max(1,width) * Math.max(1,height))))
}

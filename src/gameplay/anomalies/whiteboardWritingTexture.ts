/**
 * Deterministic procedural whiteboard handwriting for You Heard It.
 * Browser: CanvasTexture. Node/headless: tiny DataTexture fallback (not visual QA).
 */
import {
  CanvasTexture,
  DataTexture,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  type Texture,
} from 'three'

export interface HandwritingTextureOptions {
  text: string
  /** Longest axis preference (px). */
  width?: number
  height?: number
  /** Deterministic salt mixed into the glyph jitter seed. */
  seed?: number
}

export interface HandwritingTextureResult {
  texture: Texture
  width: number
  height: number
  /** False when running without a document canvas (tests). */
  usesCanvas: boolean
}

function hashSeed(text: string, salt: number): number {
  let h = salt >>> 0
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x9e3779b1)
  }
  return h >>> 0
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (t >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function drawResidue(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rng: () => number,
): void {
  ctx.globalAlpha = 0.08
  for (let i = 0; i < 18; i += 1) {
    const x = rng() * width
    const y = rng() * height
    const w = 8 + rng() * 40
    const h = 2 + rng() * 6
    ctx.fillStyle = rng() > 0.5 ? '#6a6358' : '#4a453c'
    ctx.fillRect(x, y, w, h)
  }
  ctx.globalAlpha = 1
}

function drawHandwrittenLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  rng: () => number,
): void {
  const chars = [...text]
  const marginX = width * 0.08
  const usable = width - marginX * 2
  const baseSize = Math.min(height * 0.42, usable / Math.max(chars.length * 0.62, 1))
  const baseline = height * 0.56
  let x = marginX

  // Estimate advance so the block stays centered-ish without looking typeset.
  const advances: number[] = chars.map((ch) => {
    if (ch === ' ') {
      return baseSize * 0.35
    }
    if (ch === '.') {
      return baseSize * 0.28
    }
    return baseSize * (0.58 + rng() * 0.12)
  })
  const total = advances.reduce((a, b) => a + b, 0)
  if (total < usable) {
    x += (usable - total) * 0.5
  }

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i]!
    const advance = advances[i]!
    if (ch === ' ') {
      x += advance
      continue
    }

    const size = baseSize * (0.92 + rng() * 0.16)
    const angle = (rng() - 0.5) * 0.12
    const yJitter = (rng() - 0.5) * size * 0.08
    const weight = 600 + Math.floor(rng() * 300)

    ctx.save()
    ctx.translate(x + advance * 0.45, baseline + yJitter)
    ctx.rotate(angle)
    ctx.font = `${weight} ${Math.floor(size)}px "Segoe UI", "Arial", sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    // Dark charcoal with restrained brown undertone — no emissive red.
    ctx.fillStyle = rng() > 0.35 ? '#1c1712' : '#241c16'
    ctx.globalAlpha = 0.88 + rng() * 0.1
    ctx.fillText(ch, 0, 0)
    // Slight second pass for uneven stroke weight.
    if (rng() > 0.55 && ch !== '.') {
      ctx.globalAlpha = 0.35
      ctx.lineWidth = 1 + rng() * 1.5
      ctx.strokeStyle = '#2a2218'
      ctx.strokeText(ch, (rng() - 0.5) * 1.2, (rng() - 0.5) * 1.2)
    }
    ctx.restore()
    x += advance
  }
}

/**
 * Build a transparent handwriting texture. Deterministic for a given text+seed.
 */
export function createWhiteboardHandwritingTexture(
  options: HandwritingTextureOptions,
): HandwritingTextureResult {
  const width = Math.max(64, options.width ?? 1024)
  const height = Math.max(32, options.height ?? 512)
  const seed = hashSeed(options.text, options.seed ?? 0xe41d17)
  const rng = mulberry32(seed)

  if (typeof document === 'undefined') {
    // Test-compatible fallback — not a visual validation of handwriting.
    const data = new Uint8Array(4)
    data[3] = 0
    const texture = new DataTexture(data, 1, 1, RGBAFormat, UnsignedByteType)
    texture.needsUpdate = true
    texture.colorSpace = SRGBColorSpace
    return { texture, width: 1, height: 1, usesCanvas: false }
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, width, height)
  drawResidue(ctx, width, height, rng)
  drawHandwrittenLine(ctx, options.text.toUpperCase(), width, height, rng)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true
  texture.anisotropy = 4
  return { texture, width, height, usesCanvas: true }
}

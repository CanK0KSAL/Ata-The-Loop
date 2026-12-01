import { CanvasTexture, SRGBColorSpace } from 'three'

export interface TextFitOptions {
  text: string
  width: number
  height: number
  padding?: number
  maxFontSize?: number
  minFontSize?: number
  fillStyle?: string
  background?: string
  align?: CanvasTextAlign
  baseline?: CanvasTextBaseline
  lineHeight?: number
  fontFamily?: string
  fontWeight?: string
}

export interface TextFitResult {
  texture: CanvasTexture
  fontSize: number
  lines: string[]
}

/**
 * Measure-and-fit multiline text into a canvas without overflow or stretch.
 */
export function createFittedTextTexture(options: TextFitOptions): TextFitResult {
  const width = Math.max(8, Math.floor(options.width))
  const height = Math.max(8, Math.floor(options.height))
  const padding = options.padding ?? Math.max(6, Math.floor(Math.min(width, height) * 0.08))
  const maxFont = options.maxFontSize ?? Math.floor(height * 0.45)
  const minFont = options.minFontSize ?? 10
  const fillStyle = options.fillStyle ?? '#f0ece4'
  const background = options.background ?? '#1c1c1c'
  const align = options.align ?? 'center'
  const baseline = options.baseline ?? 'middle'
  const fontFamily = options.fontFamily ?? 'sans-serif'
  const fontWeight = options.fontWeight ?? 'bold'
  const lineHeightFactor = options.lineHeight ?? 1.2

  if (typeof document === 'undefined') {
    const canvas = { width: 1, height: 1 } as HTMLCanvasElement
    return {
      texture: new CanvasTexture(canvas),
      fontSize: minFont,
      lines: options.text.split('\n'),
    }
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const maxTextWidth = width - padding * 2
  const maxTextHeight = height - padding * 2

  let fontSize = maxFont
  let lines: string[] = []

  while (fontSize >= minFont) {
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`
    lines = wrapText(ctx, options.text, maxTextWidth)
    const blockHeight = lines.length * fontSize * lineHeightFactor
    const widest = lines.reduce(
      (max, line) => Math.max(max, ctx.measureText(line).width),
      0,
    )
    if (widest <= maxTextWidth && blockHeight <= maxTextHeight) {
      break
    }
    fontSize -= 1
  }

  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = fillStyle
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`
  ctx.textAlign = align
  ctx.textBaseline = baseline

  const blockHeight = lines.length * fontSize * lineHeightFactor
  const startY =
    baseline === 'middle'
      ? height / 2 - blockHeight / 2 + (fontSize * lineHeightFactor) / 2
      : padding + fontSize

  const x =
    align === 'left' ? padding : align === 'right' ? width - padding : width / 2

  lines.forEach((line, index) => {
    const y = startY + index * fontSize * lineHeightFactor
    ctx.fillText(line, x, y)
  })

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true
  return { texture, fontSize, lines }
}

/** Pure wrap helper for unit tests (no DOM required when ctx is mocked). */
export function wrapText(
  ctx: { measureText: (text: string) => { width: number } },
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.replace(/\r/g, '').split('\n')
  const lines: string[] = []

  for (const paragraph of paragraphs) {
    if (paragraph.trim() === '') {
      lines.push('')
      continue
    }
    const words = paragraph.split(/\s+/)
    let current = words[0] ?? ''
    for (let i = 1; i < words.length; i += 1) {
      const trial = `${current} ${words[i]}`
      if (ctx.measureText(trial).width <= maxWidth) {
        current = trial
      } else {
        lines.push(current)
        current = words[i]
      }
    }
    lines.push(current)
  }

  return lines
}

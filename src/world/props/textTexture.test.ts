import { describe, expect, it } from 'vitest'
import { createFittedTextTexture, wrapText } from './textTexture'

describe('textTexture', () => {
  it('wraps words to respect max width', () => {
    const ctx = {
      measureText: (text: string) => ({ width: text.length * 10 }),
    }
    const lines = wrapText(ctx, 'Hello there friend', 50)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join(' ')).toContain('Hello')
  })

  it('fits text without producing empty output', () => {
    const result = createFittedTextTexture({
      text: 'STAIRWELL B · EXIT / LOWER ←',
      width: 512,
      height: 128,
      padding: 16,
      maxFontSize: 64,
      minFontSize: 12,
      background: '#143528',
      fillStyle: '#b7e0c8',
    })
    expect(result.fontSize).toBeGreaterThanOrEqual(12)
    expect(result.lines.length).toBeGreaterThan(0)
    expect(result.texture).toBeTruthy()
  })
})

/**
 * Procedural detail masks for environmental decay (Phase 2.2.2).
 * Intentionally non-circular / varied to avoid repeated blob patterns.
 */
import { CanvasTexture, SRGBColorSpace } from 'three'

export type DetailTextureKind =
  | 'scuff'
  | 'drip'
  | 'peel'
  | 'dust'
  | 'paper'
  | 'grime'
  | 'ceilingPatch'
  | 'corrosion'

function makeCanvas(size = 128): {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
} {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, size, size)
  return { canvas, ctx }
}

function toTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

export function createDetailTexture(kind: DetailTextureKind): CanvasTexture {
  const { canvas, ctx } = makeCanvas(128)
  const s = 128

  switch (kind) {
    case 'scuff': {
      ctx.fillStyle = 'rgba(55, 48, 40, 0.0)'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = 'rgba(50, 44, 36, 0.55)'
      ctx.lineWidth = 3
      for (let i = 0; i < 7; i += 1) {
        ctx.beginPath()
        ctx.moveTo(10 + i * 14, 90 - i * 6)
        ctx.quadraticCurveTo(40 + i * 8, 40 + (i % 3) * 10, 110 - i * 5, 20 + i * 8)
        ctx.stroke()
      }
      ctx.fillStyle = 'rgba(40, 36, 30, 0.28)'
      ctx.beginPath()
      ctx.moveTo(20, 100)
      ctx.lineTo(70, 85)
      ctx.lineTo(95, 110)
      ctx.lineTo(30, 120)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'drip': {
      const g = ctx.createLinearGradient(64, 0, 64, 128)
      g.addColorStop(0, 'rgba(60, 72, 78, 0.55)')
      g.addColorStop(0.35, 'rgba(50, 60, 64, 0.35)')
      g.addColorStop(1, 'rgba(40, 45, 48, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(40, 0)
      ctx.lineTo(88, 0)
      ctx.quadraticCurveTo(78, 70, 70, 128)
      ctx.quadraticCurveTo(55, 90, 48, 50)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = 'rgba(45, 55, 58, 0.4)'
      ctx.beginPath()
      ctx.ellipse(62, 110, 14, 10, 0, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'peel': {
      ctx.fillStyle = 'rgba(210, 205, 195, 0.15)'
      ctx.fillRect(18, 22, 90, 85)
      ctx.fillStyle = 'rgba(90, 82, 70, 0.55)'
      ctx.beginPath()
      ctx.moveTo(22, 30)
      ctx.lineTo(95, 26)
      ctx.lineTo(100, 70)
      ctx.lineTo(85, 100)
      ctx.lineTo(30, 95)
      ctx.lineTo(18, 55)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = 'rgba(160, 150, 135, 0.45)'
      ctx.beginPath()
      ctx.moveTo(40, 40)
      ctx.lineTo(75, 35)
      ctx.lineTo(70, 75)
      ctx.lineTo(38, 78)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'dust': {
      for (let i = 0; i < 120; i += 1) {
        const x = (i * 47) % s
        const y = (i * 29) % s
        const a = 0.08 + (i % 5) * 0.03
        ctx.fillStyle = `rgba(180, 170, 150, ${a})`
        ctx.fillRect(x, y, 2 + (i % 3), 1 + (i % 2))
      }
      break
    }
    case 'paper': {
      ctx.fillStyle = '#e8e2d4'
      ctx.fillRect(16, 20, 96, 88)
      ctx.strokeStyle = 'rgba(40, 40, 40, 0.35)'
      ctx.strokeRect(16, 20, 96, 88)
      ctx.fillStyle = 'rgba(30, 30, 30, 0.55)'
      ctx.font = '10px sans-serif'
      ctx.fillText('NOTICE', 28, 42)
      ctx.fillStyle = 'rgba(30, 30, 30, 0.35)'
      for (let y = 55; y < 95; y += 8) {
        ctx.fillRect(28, y, 70 - (y % 16), 2)
      }
      break
    }
    case 'grime': {
      for (let i = 0; i < 30; i += 1) {
        const x = (i * 19) % s
        const y = 70 + ((i * 13) % 50)
        const w = 20 + (i % 7) * 4
        const h = 8 + (i % 4) * 3
        ctx.fillStyle = `rgba(45, 40, 34, ${0.18 + (i % 4) * 0.06})`
        ctx.fillRect(x, y, w, h)
      }
      break
    }
    case 'ceilingPatch': {
      ctx.fillStyle = 'rgba(120, 110, 90, 0.5)'
      ctx.fillRect(20, 25, 88, 78)
      ctx.fillStyle = 'rgba(70, 65, 55, 0.45)'
      ctx.beginPath()
      ctx.ellipse(64, 55, 35, 28, 0.2, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(50, 55, 50, 0.35)'
      ctx.beginPath()
      ctx.ellipse(50, 70, 18, 22, -0.3, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'corrosion': {
      for (let i = 0; i < 25; i += 1) {
        const x = 20 + (i * 17) % 90
        const y = 20 + (i * 23) % 90
        const r = 4 + (i % 6)
        ctx.fillStyle = `rgba(${110 + (i % 40)}, ${70 + (i % 20)}, 40, ${0.35 + (i % 3) * 0.1})`
        ctx.beginPath()
        ctx.ellipse(x, y, r, r * 0.7, i * 0.2, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    default:
      break
  }

  return toTexture(canvas)
}

export function createAllDetailTextures(): Record<DetailTextureKind, CanvasTexture> {
  return {
    scuff: createDetailTexture('scuff'),
    drip: createDetailTexture('drip'),
    peel: createDetailTexture('peel'),
    dust: createDetailTexture('dust'),
    paper: createDetailTexture('paper'),
    grime: createDetailTexture('grime'),
    ceilingPatch: createDetailTexture('ceilingPatch'),
    corrosion: createDetailTexture('corrosion'),
  }
}

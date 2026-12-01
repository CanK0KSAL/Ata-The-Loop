import {
  CanvasTexture,
  Color,
  DataTexture,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three'

export interface WorldMaterialLibrary {
  wallPaint: MeshStandardMaterial
  /** Muted lower-wall band (dado / skirting zone). */
  wallDado: MeshStandardMaterial
  baseboard: MeshStandardMaterial
  floor: MeshStandardMaterial
  ceiling: MeshStandardMaterial
  ceilingFrame: MeshStandardMaterial
  woodLaminate: MeshStandardMaterial
  woodDark: MeshStandardMaterial
  metalPainted: MeshStandardMaterial
  metalDark: MeshStandardMaterial
  plastic: MeshStandardMaterial
  plasticDark: MeshStandardMaterial
  screen: MeshStandardMaterial
  glass: MeshStandardMaterial
  exteriorNight: MeshStandardMaterial
  whiteboard: MeshStandardMaterial
  fixtureHousing: MeshStandardMaterial
  fixtureGlow: MeshStandardMaterial
  signPlate: MeshStandardMaterial
  dispose: () => void
}

function makeFallbackTexture(rgb: [number, number, number]): DataTexture {
  const data = new Uint8Array([rgb[0], rgb[1], rgb[2], 255])
  const texture = new DataTexture(data, 1, 1)
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

function makeCanvasTexture(
  paint: (ctx: CanvasRenderingContext2D, size: number) => void,
  size = 128,
): Texture {
  if (typeof document === 'undefined') {
    return makeFallbackTexture([180, 175, 165])
  }

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return makeFallbackTexture([180, 175, 165])
  }
  paint(ctx, size)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.anisotropy = 4
  return texture
}

function floorTexture(): Texture {
  const texture = makeCanvasTexture((ctx, size) => {
    ctx.fillStyle = '#7a7468'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 900; i += 1) {
      const shade = 100 + Math.floor(Math.random() * 40)
      ctx.fillStyle = `rgba(${shade}, ${shade - 8}, ${shade - 16}, 0.18)`
      ctx.fillRect(
        Math.random() * size,
        Math.random() * size,
        1 + Math.random() * 2,
        1 + Math.random() * 2,
      )
    }
    ctx.strokeStyle = 'rgba(60, 55, 48, 0.25)'
    ctx.lineWidth = 1
    for (let x = 0; x < size; x += size / 4) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, size)
      ctx.stroke()
    }
  }, 256)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.repeat.set(8, 10)
  return texture
}

function ceilingTexture(): Texture {
  const texture = makeCanvasTexture((ctx, size) => {
    ctx.fillStyle = '#d8d4cc'
    ctx.fillRect(0, 0, size, size)
    ctx.strokeStyle = 'rgba(150, 146, 138, 0.7)'
    ctx.lineWidth = 2
    const step = size / 2
    for (let x = 0; x <= size; x += step) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, size)
      ctx.stroke()
    }
    for (let y = 0; y <= size; y += step) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(size, y)
      ctx.stroke()
    }
  }, 128)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.repeat.set(10, 12)
  return texture
}

/**
 * Shared PBR materials for the classroom prototype.
 * Factories should reuse these instances rather than allocating per mesh.
 */
export function createWorldMaterials(): WorldMaterialLibrary {
  const floorMap = floorTexture()
  const ceilingMap = ceilingTexture()

  // Warm muted plaster — not near-white (was a major overexposure contributor).
  const wallPaint = new MeshStandardMaterial({
    color: new Color('#b9b0a3'),
    roughness: 0.94,
    metalness: 0.02,
  })
  const wallDado = new MeshStandardMaterial({
    color: new Color('#9a9186'),
    roughness: 0.9,
    metalness: 0.03,
  })
  const baseboard = new MeshStandardMaterial({
    color: new Color('#6f675c'),
    roughness: 0.72,
    metalness: 0.05,
  })
  const floor = new MeshStandardMaterial({
    map: floorMap,
    color: new Color('#8f8678'),
    roughness: 0.82,
    metalness: 0.04,
  })
  const ceiling = new MeshStandardMaterial({
    map: ceilingMap,
    color: new Color('#cfc8bc'),
    roughness: 0.96,
    metalness: 0.0,
  })
  const ceilingFrame = new MeshStandardMaterial({
    color: new Color('#8a847a'),
    roughness: 0.68,
    metalness: 0.12,
  })
  const woodLaminate = new MeshStandardMaterial({
    color: new Color('#9a7354'),
    roughness: 0.58,
    metalness: 0.02,
  })
  const woodDark = new MeshStandardMaterial({
    color: new Color('#5c4030'),
    roughness: 0.62,
    metalness: 0.03,
  })
  const metalPainted = new MeshStandardMaterial({
    color: new Color('#7a8088'),
    roughness: 0.5,
    metalness: 0.5,
  })
  const metalDark = new MeshStandardMaterial({
    color: new Color('#2e3136'),
    roughness: 0.42,
    metalness: 0.62,
  })
  const plastic = new MeshStandardMaterial({
    color: new Color('#a8abb0'),
    roughness: 0.55,
    metalness: 0.05,
  })
  const plasticDark = new MeshStandardMaterial({
    color: new Color('#2b2e33'),
    roughness: 0.55,
    metalness: 0.08,
  })
  const screen = new MeshStandardMaterial({
    color: new Color('#0b0d10'),
    roughness: 0.35,
    metalness: 0.2,
    emissive: new Color('#101820'),
    emissiveIntensity: 0.12,
  })
  const glass = new MeshStandardMaterial({
    color: new Color('#9eb6c8'),
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  })
  const exteriorNight = new MeshStandardMaterial({
    color: new Color('#05070b'),
    roughness: 1,
    metalness: 0,
    emissive: new Color('#05070b'),
  })
  const whiteboard = new MeshStandardMaterial({
    color: new Color('#e8eaec'),
    roughness: 0.42,
    metalness: 0.04,
  })
  const fixtureHousing = new MeshStandardMaterial({
    color: new Color('#9e9890'),
    roughness: 0.6,
    metalness: 0.18,
  })
  // Soft glow only — high emissive previously washed ceilings/walls.
  const fixtureGlow = new MeshStandardMaterial({
    color: new Color('#e8e2d2'),
    emissive: new Color('#d8c9a0'),
    emissiveIntensity: 0.35,
    roughness: 0.85,
    metalness: 0,
  })
  const signPlate = new MeshStandardMaterial({
    color: new Color('#d8d4cc'),
    roughness: 0.72,
    metalness: 0.05,
  })

  return {
    wallPaint,
    wallDado,
    baseboard,
    floor,
    ceiling,
    ceilingFrame,
    woodLaminate,
    woodDark,
    metalPainted,
    metalDark,
    plastic,
    plasticDark,
    screen,
    glass,
    exteriorNight,
    whiteboard,
    fixtureHousing,
    fixtureGlow,
    signPlate,
    dispose: () => {
      floorMap.dispose()
      ceilingMap.dispose()
      wallPaint.dispose()
      wallDado.dispose()
      baseboard.dispose()
      floor.dispose()
      ceiling.dispose()
      ceilingFrame.dispose()
      woodLaminate.dispose()
      woodDark.dispose()
      metalPainted.dispose()
      metalDark.dispose()
      plastic.dispose()
      plasticDark.dispose()
      screen.dispose()
      glass.dispose()
      exteriorNight.dispose()
      whiteboard.dispose()
      fixtureHousing.dispose()
      fixtureGlow.dispose()
      signPlate.dispose()
    },
  }
}

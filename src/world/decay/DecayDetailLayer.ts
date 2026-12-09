/**
 * Deterministic localized dirt / moisture decals (Phase 2.2).
 * Non-colliding, fixed placements — opacity driven by persistent decay.
 */
import {
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three'
import type { EntityRegistry } from '../EntityRegistry'
import type { CorridorPlan } from '../FloorConfig'

export interface DecayDetailLayer {
  group: Group
  setOpacity: (opacity: number) => void
  getOpacity: () => number
  getMeshCount: () => number
  dispose: () => void
}

interface StainSpec {
  id: string
  x: number
  y: number
  z: number
  rotY: number
  w: number
  h: number
  /** 0–1 threshold — appears when decay opacity exceeds this. */
  appearAt: number
  kind: 'damp' | 'dirt' | 'ceiling'
}

function createStainTexture(kind: 'damp' | 'dirt' | 'ceiling'): CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, size, size)

  if (kind === 'ceiling') {
    const g = ctx.createRadialGradient(64, 40, 8, 64, 55, 70)
    g.addColorStop(0, 'rgba(90, 85, 70, 0.55)')
    g.addColorStop(0.45, 'rgba(70, 68, 58, 0.35)')
    g.addColorStop(1, 'rgba(40, 40, 35, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  } else if (kind === 'damp') {
    const g = ctx.createRadialGradient(50, 30, 5, 60, 70, 75)
    g.addColorStop(0, 'rgba(55, 70, 75, 0.5)')
    g.addColorStop(0.5, 'rgba(45, 55, 58, 0.28)')
    g.addColorStop(1, 'rgba(30, 30, 30, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  } else {
    for (let i = 0; i < 40; i += 1) {
      const x = (i * 37) % size
      const y = (i * 53) % size
      const r = 4 + (i % 5)
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, `rgba(40, 36, 30, ${0.25 + (i % 3) * 0.05})`)
      g.addColorStop(1, 'rgba(20, 18, 15, 0)')
      ctx.fillStyle = g
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
  }

  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/**
 * Build a bounded set of wall/ceiling stain meshes for the L-corridor shell.
 * Headless tests (no document) get an empty layer that still accepts opacity.
 */
export function buildDecayDetailLayer(
  plan: CorridorPlan,
  entities: EntityRegistry,
  ceilingHeight: number,
): DecayDetailLayer {
  const group = new Group()
  group.name = 'DecayDetailLayer'
  const materials: MeshStandardMaterial[] = []
  const meshes: Mesh[] = []
  let currentOpacity = 0

  const hasDom =
    typeof document !== 'undefined' && typeof document.createElement === 'function'

  if (!hasDom) {
    return {
      group,
      setOpacity: (opacity: number) => {
        currentOpacity = Math.min(1, Math.max(0, opacity))
      },
      getOpacity: () => currentOpacity,
      getMeshCount: () => 0,
      dispose: () => {},
    }
  }

  const dirtTex = createStainTexture('dirt')
  const dampTex = createStainTexture('damp')
  const ceilingTex = createStainTexture('ceiling')

  const {
    ewNorthZ,
    ewSouthZ,
    ewMinX,
    ewMaxX,
    nsWestX,
    nsEastX,
    nsNorthZ,
    nsSouthZ,
  } = plan

  const stains: StainSpec[] = [
    {
      id: 'decay.stain.corridor.base.01',
      x: ewMinX + 4.2,
      y: 0.55,
      z: ewSouthZ - 0.03,
      rotY: Math.PI,
      w: 1.4,
      h: 0.9,
      appearAt: 0.12,
      kind: 'dirt',
    },
    {
      id: 'decay.stain.corridor.base.02',
      x: ewMinX + 9.5,
      y: 0.45,
      z: ewNorthZ + 0.03,
      rotY: 0,
      w: 1.1,
      h: 0.7,
      appearAt: 0.2,
      kind: 'dirt',
    },
    {
      id: 'decay.stain.corridor.damp.01',
      x: ewMaxX - 3.2,
      y: 1.6,
      z: ewSouthZ - 0.03,
      rotY: Math.PI,
      w: 1.6,
      h: 1.8,
      appearAt: 0.35,
      kind: 'damp',
    },
    {
      id: 'decay.stain.corridor.damp.02',
      x: nsWestX + 0.03,
      y: 1.4,
      z: nsCenter(nsNorthZ, nsSouthZ),
      rotY: Math.PI / 2,
      w: 1.3,
      h: 1.5,
      appearAt: 0.4,
      kind: 'damp',
    },
    {
      id: 'decay.stain.corridor.damp.03',
      x: nsEastX - 0.03,
      y: 1.8,
      z: nsSouthZ - 2.0,
      rotY: -Math.PI / 2,
      w: 1.5,
      h: 2.0,
      appearAt: 0.55,
      kind: 'damp',
    },
    {
      id: 'decay.stain.waiting.dirt.01',
      x: ewMinX + 2.0,
      y: 0.4,
      z: ewNorthZ + 0.03,
      rotY: 0,
      w: 1.8,
      h: 0.65,
      appearAt: 0.18,
      kind: 'dirt',
    },
    {
      id: 'decay.stain.ceiling.01',
      x: (ewMinX + ewMaxX) * 0.35,
      y: ceilingHeight - 0.04,
      z: (ewNorthZ + ewSouthZ) * 0.5,
      rotY: 0,
      w: 2.4,
      h: 1.8,
      appearAt: 0.3,
      kind: 'ceiling',
    },
    {
      id: 'decay.stain.ceiling.02',
      x: (nsWestX + nsEastX) * 0.5,
      y: ceilingHeight - 0.04,
      z: nsSouthZ - 3.5,
      rotY: 0,
      w: 2.0,
      h: 2.0,
      appearAt: 0.5,
      kind: 'ceiling',
    },
    {
      id: 'decay.stain.ceiling.03',
      x: ewMinX + 7.0,
      y: ceilingHeight - 0.04,
      z: (ewNorthZ + ewSouthZ) * 0.5,
      rotY: Math.PI / 5,
      w: 1.6,
      h: 1.4,
      appearAt: 0.7,
      kind: 'ceiling',
    },
    {
      id: 'decay.stain.door.wear.01',
      x: plan.secondClassroomDoorX,
      y: 0.7,
      z: ewSouthZ - 0.03,
      rotY: Math.PI,
      w: 0.9,
      h: 1.1,
      appearAt: 0.25,
      kind: 'dirt',
    },
    {
      id: 'decay.stain.stair.a.01',
      x: ewMinX + 1.2,
      y: 1.2,
      z: ewSouthZ - 0.03,
      rotY: Math.PI,
      w: 1.2,
      h: 1.4,
      appearAt: 0.45,
      kind: 'damp',
    },
    {
      id: 'decay.stain.stair.b.01',
      x: nsWestX + 0.03,
      y: 1.5,
      z: nsSouthZ - 1.2,
      rotY: Math.PI / 2,
      w: 1.4,
      h: 1.6,
      appearAt: 0.6,
      kind: 'damp',
    },
  ]

  for (const spec of stains) {
    const map =
      spec.kind === 'ceiling'
        ? ceilingTex
        : spec.kind === 'damp'
          ? dampTex
          : dirtTex
    const mat = new MeshStandardMaterial({
      map,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
      roughness: 0.95,
      metalness: 0,
      color: 0xffffff,
    })
    materials.push(mat)
    const mesh = new Mesh(new PlaneGeometry(spec.w, spec.h), mat)
    mesh.name = spec.id
    mesh.position.set(spec.x, spec.y, spec.z)
    mesh.rotation.y = spec.rotY
    if (spec.kind === 'ceiling') {
      mesh.rotation.x = -Math.PI / 2
    }
    mesh.renderOrder = 2
    mesh.userData.appearAt = spec.appearAt
    mesh.userData.decayDetail = true
    mesh.visible = false
    group.add(mesh)
    meshes.push(mesh)
    entities.register(spec.id, mesh)
  }

  const setOpacity = (opacity: number) => {
    currentOpacity = Math.min(1, Math.max(0, opacity))
    for (const mesh of meshes) {
      const appearAt = Number(mesh.userData.appearAt) || 0
      const local = Math.min(
        1,
        Math.max(0, (currentOpacity - appearAt) / Math.max(0.15, 1 - appearAt)),
      )
      const mat = mesh.material as MeshStandardMaterial
      mat.opacity = local * 0.72
      mesh.visible = mat.opacity > 0.02
    }
  }

  return {
    group,
    setOpacity,
    getOpacity: () => currentOpacity,
    getMeshCount: () => meshes.length,
    dispose: () => {
      for (const mesh of meshes) {
        mesh.geometry.dispose()
      }
      for (const mat of materials) {
        mat.dispose()
      }
      dirtTex.dispose()
      dampTex.dispose()
      ceilingTex.dispose()
    },
  }
}

function nsCenter(a: number, b: number): number {
  return (a + b) * 0.5
}

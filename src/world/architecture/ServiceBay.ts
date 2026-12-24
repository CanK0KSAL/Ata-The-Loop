import {
  BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, TorusGeometry, type Material, type Object3D, type Texture,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CorridorPlan, FloorConfig } from '../FloorConfig'
import type { WorldMaterialLibrary } from '../WorldMaterials'
import { applyBoxPhysicalUVs } from '../materials/SurfaceMapping'
import { createFittedTextTexture } from '../props/textTexture'
import { loadServiceModels } from './ServiceModels'

const pitch = 0.6
const bays = 18
const length = pitch * bays
const halfPi = Math.PI / 2

/** Static pieces with one visibility lifetime share a draw per finish. */
export class Assembly extends Group {
  private parts = new Map<Material, BufferGeometry[]>()

  part(mat: Material, geo: BufferGeometry, x: number, y: number, z: number) {
    const pieces = this.parts.get(mat) ?? []
    pieces.push(geo.translate(x, y, z))
    this.parts.set(mat, pieces)
  }

  box(mat: Material, w: number, h: number, d: number, x: number, y: number, z: number) {
    const geo = new BoxGeometry(w, h, d)
    if (mat.userData.physicalTileSize) applyBoxPhysicalUVs(geo, w, h, d, mat.userData.physicalTileSize)
    this.part(mat, geo, x, y, z)
  }

  rod(mat: Material, r: number, size: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z') {
    const geo = new CylinderGeometry(r, r, size, 12)
    if (axis === 'x') geo.rotateZ(halfPi)
    if (axis === 'z') geo.rotateX(halfPi)
    this.part(mat, geo, x, y, z)
  }

  bake() {
    for (const [mat, pieces] of this.parts) {
      this.add(new Mesh(mergeGeometries(pieces), mat))
      for (const piece of pieces) piece.dispose()
    }
    this.parts.clear()
  }
}

export function buildServiceBay(
  plan: CorridorPlan, config: FloorConfig, m: WorldMaterialLibrary, collisions: Object3D[],
) {
  // Local X runs east, Z across the hall. ATA-206 is at station 8.0.
  const start = plan.secondClassroomDoorX - 8
  const depth = plan.ewSouthZ - plan.ewNorthZ
  const slab = config.ceilingHeight
  const soffit = slab - 0.41
  const root = new Group()
  root.name = 'corridor.service'
  root.position.set(start, 0, plan.ewNorthZ)
  const batches: Assembly[] = []
  function batch(name: string, parent: Group = root) {
    const group = new Assembly()
    group.name = 'service.' + name
    batches.push(group)
    parent.add(group)
    return group
  }
  const frame = batch('fixed')
  const intact = batch('leakPanels')
  const infill = batch('infill')
  const damp = batch('leak')
  const mechanical = batch('serviceLevel')
  const cover = batch('riserCovers')
  const grille = batch('accessGrille')
  const owned: Material[] = []
  const maps: Texture[] = []
  function finish(color: number, roughness = 0.72, metalness = 0.05) {
    const mat = new MeshStandardMaterial({ color, roughness, metalness })
    owned.push(mat)
    return mat
  }
  const enamel = finish(0x70938e, 0.49)
  const trim = finish(0x344947, 0.4, 0.24)
  const zinc = finish(0x96a19f, 0.48, 0.5)
  const porcelain = finish(0xd5d6c9, 0.56)
  const shadow = finish(0x202827)
  const copper = finish(0x956346, 0.48, 0.5)
  const oxide = finish(0x963c26, 0.55, 0.25)
  const insulation = finish(0x43575c, 0.58, 0.18)
  const tile = finish(0xbfc6bf, 0.91)
  const cavity = finish(0x545754, 0.95)

  // A soft contact gradient under the trim grounds the piers without shadow maps.
  const contact = new MeshBasicMaterial({ color: 0x080d0c, transparent: true, vertexColors: true, depthWrite: false })
  owned.push(contact)
  function skirtingShadow(x: number, z: number, width: number, angle: number) {
    const plane = new PlaneGeometry(width, 0.21)
    plane.setAttribute('color', new Float32BufferAttribute([
      1, 1, 1, 0.58, 1, 1, 1, 0.58, 1, 1, 1, 0, 1, 1, 1, 0,
    ], 4))
    plane.translate(0, -0.105, 0).rotateX(-halfPi).rotateY(angle)
    frame.part(contact, plane, x, 0.0007, z)
  }

  function proxy(id: string, x: number, width: number, z: number, d: number, h = soffit, bottom = 0) {
    const mesh = new Mesh(new BoxGeometry(width, h, d), shadow)
    mesh.position.set(x, bottom + h / 2, z)
    mesh.visible = false
    mesh.name = 'corridor.wall.service.' + id
    root.add(mesh)
    collisions.push(mesh)
  }

  function plaque(text: string, w: number, h: number, x: number, y: number, z: number) {
    const { texture } = createFittedTextTexture({
      width: 512, height: Math.round(512 * h / w), text, maxFontSize: 64,
      background: '#203c3d', fillStyle: '#e5ece5', padding: 14,
    })
    maps.push(texture)
    const plate = finish(0xffffff)
    plate.map = texture
    frame.part(plate, new PlaneGeometry(w, h), x, y, z)
  }

  // A pair of framed openings flanks the laboratory. The narrower western
  // chase carries water, the deeper eastern reveal houses the switchgear.
  const piers = [
    { x: 0.52, w: 0.46, d: 0.48 }, { x: 2.13, w: 0.44, d: 0.48 },
    { x: 6.84, w: 0.48, d: 0.64 }, { x: 9.16, w: 0.48, d: 0.64 },
  ]
  function pier(x: number, w: number, d: number, south = false) {
    const z = south ? depth - d / 2 : d / 2
    proxy((south ? 'pier.south.' : 'pier.north.') + x, x, w, z, d)
    skirtingShadow(x, south ? depth - d : d, w + 0.032, south ? Math.PI : 0)
    for (const sign of [-1, 1]) skirtingShadow(x + sign * w / 2, z, d, sign * halfPi)
    frame.box(m.wallPaint, w, soffit, d, x, soffit / 2, z)
    frame.box(enamel, w + 0.012, 1.02, d + 0.012, x, 0.51, z)
    frame.box(trim, w + 0.032, 0.095, d + 0.032, x, 0.05, z)
    frame.box(trim, w + 0.04, 0.068, d + 0.04, x, 1.02, z)
    frame.box(zinc, w + 0.045, 0.011, d + 0.045, x, 1.054, z)
    for (const sign of [-1, 1]) {
      frame.box(zinc, 0.024, 1.13, 0.024, x + sign * (w / 2 - 0.006), 1.62,
        z + (south ? -1 : 1) * (d / 2 - 0.006))
    }
  }
  for (const p of piers) pier(p.x, p.w, p.d)
  pier(6.84, 0.48, 0.46, true)
  // End baffles close the plenum. A cross-beam compresses the threshold.
  for (const x of [0.05, length - 0.05, 6.84]) {
    const width = x === 6.84 ? 0.48 : 0.1
    const base = x === 6.84 ? soffit - 0.24 : soffit - 0.07
    frame.box(m.stairConcrete, width, slab - base, depth, x, (slab + base) / 2, depth / 2)
    frame.box(trim, width + 0.012, 0.024, depth, x, base, depth / 2)
    proxy('beam.' + x, x, width, depth / 2, depth, slab - base, base)
  }

  // Dado, kick plate and two-piece impact rail stop at the actual door jambs.
  function rail(a: number, b: number, south = false) {
    const face = (d: number) => south ? depth - d : d
    const x = (a + b) / 2
    skirtingShadow(x, face(0.02), b - a, south ? Math.PI : 0)
    for (let seam = a + 1.2; seam < b - 0.05; seam += 1.2) {
      frame.box(trim, 0.005, 0.88, 0.003, seam, 0.53, face(0.014))
    }
    frame.box(enamel, b - a, 0.975, 0.012, x, 0.5, face(0.008))
    frame.box(trim, b - a, 0.095, 0.024, x, 0.05, face(0.014))
    frame.box(trim, b - a, 0.082, 0.034, x, 1.008, face(0.021))
    frame.box(zinc, b - a, 0.012, 0.04, x, 1.05, face(0.024))
    frame.box(porcelain, b - a, 0.035, 0.012, x, 1.009, face(0.04))
    for (let i = a + 0.45; i < b - 0.08; i += 0.9) {
      frame.rod(trim, 0.006, 0.005, i, 1.008, face(0.046), 'z')
    }
  }
  const jamb = config.doorWidth / 2 + 0.09
  const door204 = -start
  rail(0, 0.29)
  rail(2.35, door204 - jamb)
  rail(door204 + jamb, 6.6)
  rail(9.4, length)
  rail(0, 6.6, true)
  rail(7.08, 8 - jamb, true)
  rail(8 + jamb, length, true)

  // Recessed electrical distribution board. Mount all replacements on the
  // same backplate, with the same conservative collision envelope.
  frame.box(shadow, 1.84, soffit, 0.045, 8, soffit / 2, 0.025)
  frame.box(m.stairConcrete, 1.79, 2.32, 0.05, 8, 1.175, 0.067)
  frame.box(trim, 1.84, 0.18, 0.57, 8, 0.09, 0.285)
  frame.box(trim, 1.84, 0.28, 0.58, 8, soffit - 0.14, 0.29)
  frame.box(zinc, 1.84, 0.032, 0.61, 8, 2.4, 0.305)
  plaque('ROZDZIELNIA   /   R-2', 0.82, 0.123, 8, 2.545, 0.582)
  const cabinet = new Group()
  cabinet.position.set(7.78, 1.385, 0.29)
  root.add(cabinet)
  const spare = batch('enclosureFallback', cabinet)
  spare.box(trim, 0.81, 0.99, 0.36, 0, 0, 0)
  spare.box(enamel, 0.77, 0.95, 0.02, 0, 0, 0.185)
  spare.box(zinc, 0.038, 0.18, 0.03, 0.29, 0, 0.21)
  for (let i = 0; i < 7; i++) spare.box(shadow, 0.31, 0.012, 0.01, -0.15, -0.36 + i * 0.024, 0.2)
  proxy('distribution', 8, 1.84, 0.285, 0.57)
  for (const x of [7.54, 7.64, 7.74, 7.84, 8.47, 8.55, 8.63]) {
    for (const [a, b] of x < 8 ? [[0.18, 0.91], [1.86, 2.42]] : [[0.18, 2.42]]) {
      frame.rod(x < 8 ? zinc : insulation, 0.026, b - a, x, (a + b) / 2, 0.19, 'y')
      for (const y of [a + 0.08, b - 0.08]) frame.rod(trim, 0.034, 0.034, x, y, 0.19, 'y')
    }
  }
  for (const y of [0.52, 1.04, 1.75, 2.19]) frame.box(zinc, 0.4, 0.038, 0.15, 8.55, y, 0.163)

  // Twin flanged risers behind two removable access panels.
  const chase = 1.33
  proxy('riser', chase, 1.16, 0.225, 0.45)
  frame.box(cavity, 1.16, soffit, 0.04, chase, soffit / 2, 0.021)
  frame.box(trim, 1.16, 0.16, 0.46, chase, 0.08, 0.23)
  frame.box(trim, 1.16, 0.14, 0.46, chase, 2.34, 0.23)
  const risers = new Group()
  risers.name = 'service.risers'
  risers.position.set(chase, 1.22, 0.21)
  root.add(risers)
  const pipeFallback = batch('pipeFallback', risers)
  for (const sign of [-1, 1]) {
    const x = chase + sign * 0.13
    pipeFallback.rod(insulation, 0.075, 1.955, sign * 0.13, 0, 0, 'y')
    for (const [a, b] of [[0.16, 0.26], [2.19, slab]]) {
      frame.rod(insulation, 0.075, b - a, x, (a + b) / 2, 0.21, 'y')
    }
    for (const y of [0.25, 2.2]) frame.rod(zinc, 0.104, 0.06, x, y, 0.21, 'y')
    cover.box(zinc, 0.568, 2.12, 0.04, chase + sign * 0.29, 1.213, 0.42)
    cover.box(porcelain, 0.54, 2.09, 0.025, chase + sign * 0.29, 1.213, 0.45)
    cover.rod(trim, 0.021, 0.018, chase + sign * 0.056, 1.17, 0.47, 'z')
    for (const y of [0.38, 1.92]) cover.rod(trim, 0.013, 0.09, chase + sign * 0.555, y, 0.46, 'y')
    for (let i = 0; i < 8; i++) cover.box(trim, 0.36, 0.009, 0.008, chase + sign * 0.29, 0.34 + i * 0.025, 0.465)
  }
  frame.box(shadow, 1.16, 0.27, 0.04, chase, 2.55, 0.025)
  for (const sign of [-1,1]) frame.rod(copper,0.036,0.27,chase+0.29*sign,2.55,0.24,'y')
  for (let i = 0; i < 9; i++) grille.box(zinc, 1.12, 0.012, 0.045, chase, 2.43 + i * 0.029, 0.44)
  const models = loadServiceModels(cabinet, risers)

  // The original opaque slab remains the roof. An uninterrupted grid supports
  // both surviving tiles and the independently powered luminaires.
  frame.box(cavity, length - 0.2, 0.022, depth, length / 2, slab - 0.012, depth / 2)
  const row = depth / 6
  for (let j = 0; j <= 6; j++) {
    frame.box(zinc, length, 0.033, 0.021, length / 2, soffit, j * row)
  }
  for (let i = 0; i <= bays; i++) {
    frame.box(zinc, 0.021, 0.033, depth, i * pitch, soffit, depth / 2)
    if (i % 3 === 1) {
      for (const z of [row, depth - row]) frame.rod(zinc, 0.006, slab - soffit, i * pitch, (soffit + slab) / 2, z, 'y')
    }
    if (i === bays) break
    for (let j = 0; j < 6; j++) {
      const x = (i + 0.5) * pitch
      const z = (j + 0.5) * row
      if ((i === 6 && j === 4) || (i === 14 && j === 1)) {
        frame.box(shadow, 0.58, 0.045, row - 0.02, x, soffit + 0.012, z)
        for (let k = 0; k < 15; k++) frame.box(porcelain, 0.49, 0.012, 0.014, x, soffit - 0.016, z + (k - 7) * 0.032)
        continue
      }
      const leak = (i === 4 && j === 1) || (i === 5 && j === 1)
      const remains = i === 0 || i === bays - 1 || (j === 5 && i < 7) || (j >= 3 && i >= 14)
      const layer = leak ? intact : remains ? frame : infill
      layer.box(tile, pitch - 0.012, 0.026, row - 0.012, x, soffit + 0.014, z)
    }
  }
  // The return line soaked one panel. Its east edge still rests on the runner.
  const sag = batch('sag')
  const displaced = new BoxGeometry(pitch - 0.016, 0.026, row - 0.024)
  displaced.translate(-0.292, 0, 0).rotateZ(0.39)
  sag.part(finish(0x90876a, 0.97), displaced, pitch * 6, soffit - 0.006, row * 1.5)

  // Fire sleeves at the cross-beam. Main and return cross above the grid,
  // parallel to the lamps. Insulated runs and a small copper branch.
  for (const [z, r, mat] of [[0.79, 0.087, insulation], [1.046, 0.057, zinc], [0.59, 0.028, copper]] as const) {
    const y = soffit + 0.184
    frame.rod(mat, r, length - 0.16, length / 2, y, z, 'x')
    for (const x of [0.13, 1.6, 2.98, 3.05, 4.93, 6.56, 7.12, 8.82, 10.64]) {
      frame.rod(x === 3.05 ? oxide : zinc, r + 0.015, 0.047, x, y, z, 'x')
    }
  }
  for (const x of [1.6, 3, 4.93, 8.82]) {
    frame.box(zinc, 0.045, 0.04, 0.8, x, soffit + 0.076, 0.84)
    for (const z of [0.46, 1.21]) frame.rod(zinc, 0.01, 0.33, x, slab - 0.17, z, 'y')
  }
  for (const z of [depth - 1.08, depth - 0.63]) frame.box(zinc, length - 0.18, 0.094, 0.018, length / 2, soffit + 0.18, z)
  for (let i = 0; i < 40; i++) frame.box(zinc, 0.035, 0.018, 0.45, 0.18 + i * 0.267, soffit + 0.14, depth - 0.855)
  for (let i = 0; i < 6; i++) frame.rod(i === 2 ? oxide : shadow, 0.026, length - 0.19, length / 2, soffit + 0.175, depth - 1 + i * 0.059, 'x')

  // A low secondary heating circuit enters from the west riser on the
  // service floors. Downturned ends pass through wall escutcheons.
  for (const y of [2.29, 2.465]) {
    mechanical.rod(copper, 0.045, 3.9, 4.3, y, 0.155, 'x')
    mechanical.part(copper, new TorusGeometry(0.13, 0.045, 10, 12, halfPi).rotateX(halfPi), 6.25, y, 0.025)
    mechanical.rod(zinc, 0.067, 0.05, 6.38, y, 0.025, 'z')
    for (const x of [2.43, 3.57, 5.94]) {
      mechanical.rod(zinc, 0.056, 0.048, x, y, 0.155, 'x')
      mechanical.box(trim, 0.04, 0.06, 0.16, x, y, 0.08)
    }
  }
  const vx = 3.22
  mechanical.rod(zinc, 0.08, 0.18, vx, 2.29, 0.155, 'x')
  mechanical.rod(zinc, 0.028, 0.2, vx, 2.29, 0.26, 'z')
  mechanical.part(oxide, new TorusGeometry(0.125, 0.014, 8, 24), vx, 2.29, 0.36)
  for (let i = 0; i < 3; i++) mechanical.part(oxide, new BoxGeometry(0.235, 0.014, 0.013).rotateZ(i * Math.PI / 3), vx, 2.29, 0.36)

  // Capillary staining is concentrated under the failed return coupling.
  if (typeof document !== 'undefined') {
    // A broad tide line around the point of impact, narrowing towards the wall.
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const ctx = canvas.getContext('2d')!
    ctx.beginPath()
    for (let i = 0; i <= 160; i++) {
      const t = i * Math.PI / 80
      const r = 95 + 9 * Math.sin(3 * t) + 6 * Math.cos(7 * t) + 3 * Math.sin(17 * t) + 2 * Math.cos(37 * t)
      ctx.lineTo(128 + r * Math.cos(t), 128 + r * Math.sin(t))
    }
    ctx.closePath()
    ctx.fillStyle = 'rgba(255,255,255,0.42)'
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.fill()
    const puddle = finish(0x343f3b, 0.09, 0.08)
    puddle.map = new CanvasTexture(canvas)
    maps.push(puddle.map)
    puddle.transparent = true
    puddle.depthWrite = false
    damp.part(puddle, new PlaneGeometry(1.63, 1.03).rotateX(-halfPi), 3.05, 0.001, 0.82)

    // Thin rust trails originate at the access door seam and the soaked wall crown.
    const trails = document.createElement('canvas')
    trails.width = trails.height = 256
    const paint = trails.getContext('2d')!
    for (let x = 5; x < 251; x++) {
      const flow = Math.sin(x * 0.053) ** 4
      const length = 22 + 105 * flow + 48 * Math.cos(x * 0.18) ** 4 + (x * 41 % 73)
      const fade = paint.createLinearGradient(0, 0, 0, length)
      fade.addColorStop(0, 'rgba(255,255,255,0.65)')
      fade.addColorStop(0.18, 'rgba(255,255,255,0.33)')
      fade.addColorStop(1, 'rgba(255,255,255,0)')
      paint.globalAlpha = Math.sin(x * Math.PI / 256) * (0.32 + (x * 23 % 31) / 46)
      paint.fillStyle = fade
      paint.fillRect(x, 0, 2, length)
    }
    const stain = finish(0x56391e, 0.83, 0)
    stain.map = new CanvasTexture(trails)
    maps.push(stain.map)
    stain.transparent = true
    stain.depthWrite = false
    damp.part(stain, new PlaneGeometry(1.17, 1.61), 3.02, soffit - 0.807, 0.008)
    sag.part(stain, new PlaneGeometry(0.49, 0.72), 1.62, 1.893, 0.464)
    sag.part(stain, new PlaneGeometry(0.35, 0.16), 1.04, 0.25, 0.464)
  }
  function mountFixture(worldX: number, worldZ: number) {
    const x = worldX - start
    const z = worldZ - plan.ewNorthZ
    frame.box(shadow, 1.42, 0.048, 0.3, x, soffit - 0.04, z)
    for (const end of [-0.62, 0.62]) {
      frame.rod(zinc, 0.014, slab - soffit, x + end, (soffit + slab) / 2, z, 'y')
      frame.box(porcelain, 0.048, 0.073, 0.26, x + end, soffit - 0.095, z)
    }
    for (let i = -5; i <= 5; i++) frame.box(zinc, 0.009, 0.025, 0.205, x + i * 0.105, soffit - 0.14, z)
  }

  let state = 'occupied'
  function setDecay(decay: number) {
    const leak = decay >= 0.35
    const service = decay >= 0.8
    state = service ? 'service' : leak ? 'neglected' : 'occupied'
    intact.visible = !leak
    damp.visible = leak
    infill.visible = !service
    cover.visible = !service
    grille.visible = !leak
    damp.children.forEach(child => { if (child instanceof Mesh) child.material.opacity = decay >= 0.5 ? 1 : 0.63 })
    risers.visible = service
    sag.visible = leak && !service
    mechanical.visible = service
    enamel.color.setHex(0x70938e).lerp(trim.color, decay * 0.68)
    tile.color.setHex(0xbfc6bf).lerp(cavity.color, decay * 0.61)
    porcelain.color.setHex(0xd5d6c9).lerp(cavity.color, decay * 0.94)
  }
  setDecay(0)
  return {
    root, start, end: start + length, soffit, setDecay, mountFixture,
    get state() { return state },
    ready: models.ready, status: models.status,
    bake() { for (const group of batches) group.bake() },
    dispose() {
      models.dispose()
      root.traverse((object) => { if (object instanceof Mesh) object.geometry.dispose() })
      for (const material of owned) material.dispose()
      for (const texture of maps) texture.dispose()
    },
  }
}

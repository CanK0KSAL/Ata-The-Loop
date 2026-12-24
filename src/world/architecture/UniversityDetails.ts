import {
  BoxGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, PointLight,
  type Object3D, type Texture,
} from 'three'
import type { CorridorBuildOptions } from '../CorridorBuilder'
import { createFittedTextTexture } from '../props/textTexture'
import { Assembly } from './ServiceBay'

/** Independently culled bays. Only static parts sharing a finish are batched. */
export function furnishUniversity(options: CorridorBuildOptions, parent: Group, collisions: Object3D[]) {
  const { materials: m, plan: p, entities, config } = options
  const { office: o } = p
  const root = new Group()
  parent.add(root)
  const batches: Assembly[] = []
  const finishes: MeshStandardMaterial[] = []
  const maps: Texture[] = []
  const half = Math.PI / 2
  function paint(color: number, metalness = 0.1, roughness = 0.58, emissive = 0) {
    const mat = new MeshStandardMaterial({ color, roughness, metalness, emissive })
    finishes.push(mat)
    return mat
  }
  const sea = paint(0x567977), putty = paint(0xb7b9af), ink = paint(0x1e292f)
  const steel = paint(0x929c9c, 0.45), brass = paint(0x99703f, 0.3)
  const dark = m.metalDark, paper = paint(0xe4ddca, 0, 0.88)
  const light = paint(0xd0e5df, 0.02, 0.42, 0x667772)
  function batch(id: string, x = 0, y = 0, z = 0, yaw = 0, owner: Group = root) {
    const b = new Assembly()
    b.name = id
    b.position.set(x, y, z)
    b.rotation.y = yaw
    owner.add(b)
    if (id) entities.register(id, b)
    batches.push(b)
    return b
  }
  function block(b: Assembly, w: number, h: number, d: number, y = h / 2, z = 0) {
    const proxy = new Mesh(new BoxGeometry(w, h, d), dark)
    proxy.name = b.name + '.solid'
    proxy.position.set(0, y, z)
    proxy.visible = false
    b.add(proxy)
    collisions.push(proxy)
  }
  function legend(b: Assembly, text: string, width: number, height: number, x: number, y: number, z: number,
    bg = '#173737', fg = '#e2e8de') {
    const { texture } = createFittedTextTexture({ text, width: 768, height: Math.round(768 * height / width),
      background: bg, fillStyle: fg, padding: 10, maxFontSize: 85 })
    maps.push(texture)
    const mat = paint(0xffffff)
    mat.map = texture
    mat.emissiveMap = texture
    mat.emissive.setScalar(0.13)
    b.box(dark, width + 0.026, height + 0.025, 0.044, x, y, z - 0.024)
    b.part(mat, new PlaneGeometry(width, height), x, y, z)
  }

  // Security office. Local +Z points toward the operator seated at the desk.
  const office = new Group()
  office.position.set(o.x1 - 1.21, 0, o.z0 + 0.81)
  root.add(office)
  const desk = batch('security.desk', 0, 0, 0, 0, office)
  block(desk, 1.92, 0.765, 0.88)
  desk.box(m.woodLaminate, 1.92, 0.05, 0.88, 0, 0.74, 0)
  desk.box(ink, 1.87, 0.41, 0.045, 0, 0.49, -0.389)
  for (const x of [-0.88,0.88]) desk.box(sea, 0.062, 0.72, 0.79, x, 0.36, 0)
  const screens: MeshStandardMaterial[] = []
  for (const sign of [-1, 1]) {
    const panel = batch('security.monitor.0' + (sign < 0 ? 1 : 2), 0.065 + sign * 0.313,
      0.765, -0.175, -sign * 0.19, office)
    panel.box(ink, 0.254, 0.018, 0.174, 0, 0.009, 0)
    panel.box(dark, 0.052, 0.31, 0.048, 0, 0.16, -0.028)
    panel.box(ink, 0.61, 0.38, 0.062, 0, 0.35, 0)
    const screen = paint(0x0d1d23, 0.24, 0.2, 0x13292d)
    screens.push(screen)
    panel.part(screen, new PlaneGeometry(0.578, 0.339), 0, 0.354, 0.032)
    panel.box(light, 0.008, 0.003, 0.002, 0.26, 0.171, 0.032)
  }
  const keyboard = batch('security.keyboard', 0, 0.765, 0.212, -0.076, office)
  keyboard.box(dark, 0.465, 0.017, 0.15, 0, 0.009, 0)
  for (let i = 0; i < 75; i++) keyboard.box(ink, 0.025, 0.011, 0.022, i % 15 * 0.029 - 0.203, 0.021, Math.floor(i / 15) * 0.028 - 0.056)
  const phone = batch('security.phone', -0.77, 0.765, 0.093, 0.24, office)
  phone.box(putty, 0.238, 0.063, 0.245, 0, 0.033, 0)
  phone.box(ink, 0.127, 0.005, 0.048, 0.033, 0.067, -0.077)
  for (let i = 0; i < 12; i++) phone.box(dark, 0.029, 0.013, 0.023, i % 3 * 0.04, 0.07, Math.floor(i / 3) * 0.034 - 0.014)
  phone.box(dark, 0.048, 0.04, 0.224, -0.081, 0.117, 0)
  for (const z of [-0.103, 0.103]) phone.rod(ink, 0.039, 0.07, -0.081, 0.1, z, 'y')
  const doc = batch('security.document', 0.753, 0.77, 0.18, -0.32, office)
  doc.box(brass, 0.244, 0.01, 0.335, 0, 0, 0)
  doc.box(paper, 0.21, 0.004, 0.297, 0, 0.008, 0)
  doc.box(steel, 0.088, 0.012, 0.035, 0, 0.018, -0.137)
  for (let j = 0; j < 12; j++) doc.box(ink, 0.155 - j % 3 * 0.018, 0.001, 0.002, -0.005, 0.011, -0.084 + j * 0.014)
  const chair = batch('security.chair', 0.176, 0, 0.99, -0.42, office)
  block(chair, 0.65, 1.04, 0.66)
  chair.rod(steel, 0.04, 0.41, 0, 0.26, 0, 'y')
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 0.4
    chair.part(dark, new BoxGeometry(0.044,0.036,0.31).translate(0,0,0.15).rotateY(angle),0,0.087,0)
    chair.rod(ink, 0.037, 0.078, Math.sin(angle)*0.28, 0.039, Math.cos(angle)*0.28, 'y')
  }
  chair.box(ink, 0.49, 0.099, 0.45, 0, 0.476, 0)
  chair.box(dark, 0.073, 0.42, 0.058, 0, 0.636, 0.233)
  chair.part(ink, new BoxGeometry(0.46,0.42,0.083).rotateX(0.12),0,0.85,0.236)
  for (const x of [-0.268,0.268]) {
    chair.box(dark,0.032,0.2,0.06,x,0.554,0)
    chair.box(ink,0.057,0.04,0.297,x,0.666,0)
  }
  // Duty roster above the consoles, with a conduit run and paired sockets.
  const roster = batch('security.roster', 0, 1.77, -0.78, 0, office)
  roster.box(steel, 1.36, 0.78, 0.057, 0, 0, 0)
  roster.box(m.corkBoard, 1.29, 0.72, 0.018, 0, 0, 0.032)
  legend(roster, 'OCHRONA    /    DYŻURY', 0.85, 0.108, -0.153, 0.259, 0.068)
  for (let i=0; i<4; i++) {
    const x = (i-1.5)*0.303
    roster.box(i === 3 ? putty : paper, 0.258, 0.377, 0.004, x, -0.066, 0.046)
    roster.box(i === 2 ? brass : sea, 0.206, 0.038, 0.004, x, 0.066, 0.051)
    for (let j=0; j<9; j++) {
      roster.box(steel, 0.208, 0.004, 0.003, x, 0.01-j*0.026, 0.05)
      roster.box(ink, 0.027 + 0.012*((i+j)%5), 0.006, 0.003, x-0.058, 0.02-j*0.026, 0.05)
    }
    roster.rod(ink, 0.008, 0.013, x, 0.1, 0.052, 'z')
  }
  desk.box(putty, 3.84, 0.11, 0.069, -0.715, 0.94, -0.773)
  desk.box(putty, 0.061, config.ceilingHeight-1, 0.06, 1.12, config.ceilingHeight/2+0.5, -0.773)
  for (const x of [-0.71, 0.82]) {
    desk.box(paper, 0.186, 0.091, 0.019, x, 0.94, -0.73)
    for (const side of [-1,1]) desk.rod(ink, 0.028, 0.018, x+side*0.042, 0.94, -0.718, 'z')
    desk.rod(ink, 0.008, 0.5, x-0.042, 0.69, -0.708, 'y')
  }
  const keys = batch('security.keypanel', o.x1 - 0.04, 1.62, o.z0 + 2.25, -half)
  keys.box(sea, 1.08, 0.81, 0.068, 0, 0, 0)
  keys.box(putty, 0.989, 0.702, 0.02, 0, 0, 0.039)
  for (let i = 0; i < 24; i++) {
    const x = (i%8 - 3.5) * 0.12, y = 0.261 - Math.floor(i / 8) * 0.218
    keys.box(paper, 0.079, 0.038, 0.007, x, y, 0.054)
    keys.rod(dark, 0.008, 0.042, x, y - 0.04, 0.065, 'z')
    if (i % 5 === 1) continue
    keys.rod(brass,0.018,0.008,x,y - 0.055,0.078,'z')
    keys.box(brass,0.01,0.06,0.007,x,y - 0.091,0.078)
    keys.box(i%4 ? sea : ink,0.035,0.055,0.012,x+0.02,y-0.084,0.081)
  }
  const shelf = batch('security.cabinet',o.x0+0.92,0,o.z1-0.26,Math.PI)
  block(shelf,1.42,1.29,0.5)
  shelf.box(ink,1.42,1.29,0.5,0,0.645,0)
  for (let j=0;j<4;j++) {
    shelf.box(putty,1.37,0.292,0.024,0,0.18+j*0.31,0.252)
    shelf.box(steel,0.24,0.035,0.052,0,0.2+j*0.31,0.281)
  }
  const sign = batch('security.sign',p.nsEastX-0.026,0,o.doorZ+1.04,-half)
  legend(sign,'OCHRONA\nSECURITY',0.71,0.26,0,1.67,0.012)
  const lum = batch('security.light',o.x1-1.92,config.ceilingHeight-0.055,o.z0+1.68)
  lum.box(steel,1.31,0.11,0.36,0,0,0)
  lum.box(light,1.22,0.022,0.28,0,-0.063,0)
  const lamp = new PointLight(0xffe6c1, 12, 4.8, 2)
  lamp.position.y = -0.3
  lum.add(lamp)
  options.onLightCreated?.({ groupId: 'light.corridor', light: lamp, baseIntensity: 12 })

  for(const b of batches) b.bake()
  return {
    office,
    dispose() {
      root.traverse(obj => { if (obj instanceof Mesh) obj.geometry.dispose() })
      for (const mat of finishes) mat.dispose()
      for (const map of maps) map.dispose()
    },
  }
}

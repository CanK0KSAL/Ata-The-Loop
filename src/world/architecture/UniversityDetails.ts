import { buildInterruption } from './Interruption'
import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, TubeGeometry, Vector3, Group, Mesh, MeshStandardMaterial, PlaneGeometry, PointLight,
  type Object3D, type Texture,
} from 'three'
import type { CorridorBuildOptions } from '../CorridorBuilder'
import { createFittedTextTexture } from '../props/textTexture'
import { Assembly } from './ServiceBay'
import { loadCamera } from './ServiceModels'

/** Independently culled bays. Only static parts sharing a finish are batched. */
export function furnishUniversity(options: CorridorBuildOptions, parent: Group, collisions: Object3D[]) {
  const { materials: m, plan: p, entities, config } = options
  const { office: o, waiting: a } = p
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
  function block(b: Assembly, w: number, h: number, d: number, y = h / 2, z = 0, x = 0) {
    const proxy = new Mesh(new BoxGeometry(w, h, d), dark)
    proxy.name = b.name + '.solid'
    proxy.position.set(x, y, z)
    entities.linkCollider(b.name, 'collision:' + proxy.name)
    proxy.userData.oriented = true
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
    return mat
  }

  // The left bank of student lockers ends just before the drinks machine.
  const bank = batch('waiting.lockers', a.x0 + 1.94, 0, a.z0 + 0.265)
  // A hollow carcass with three independently hinged doors. Other fronts
  // share the original batch. The leaf proxies move with their hinges.
  bank.box(ink, 2.4, 0.07, 0.45, 0, 0.035, 0)
  bank.box(sea, 2.46, 1.91, 0.035, 0, 1, -0.24)
  for (let i=0; i<=6; i++) bank.box(ink,0.017,1.91,0.51,(i-3)*0.406,1,0)
  for (const y of [0.07,1.023,1.94]) bank.box(ink,2.46,0.037,0.51,0,y,0)
  block(bank, 2.46, 1.96, 0.56)
  const leaves: Assembly[] = []
  for (let col = 0; col < 6; col++) {
    for (let row = 0; row < 2; row++) {
      const centre = (col - 2.5) * 0.406
      const height = 0.56 + row * 0.927
      const hinged = (col === 1 && row === 0) || (col === 3 && row === 1) || (col === 5 && row === 0)
      const face = hinged ? batch('waiting.locker.' + col, centre-0.1985,height,0.261,0,bank) : bank
      const x = hinged ? 0.1985 : centre, y = hinged ? 0 : height, z = hinged ? 0 : 0.261
      face.box((col+row)%4===1 ? sea : putty,0.397,0.918,0.023,x,y,z)
      for (let j=0;j<5;j++) face.box(ink,0.215,0.009,0.006,x,y+0.29+j*0.024,z+0.013)
      face.box(ink,0.063,0.148,0.016,x+0.125,y-0.06,z+0.018)
      face.rod(steel,0.018,0.01,x+0.125,y-0.016,z+0.029,'z')
      for (const sign of [-1,1]) face.rod(steel,0.01,0.055,x-0.19,y+sign*0.31,z+0.012,'y')
      face.box(steel,0.12,0.048,0.01,x,y+0.157,z+0.015)
      face.box(putty,0.1,0.032,0.006,x,y+0.157,z+0.021)
      if (hinged) {
        leaves.push(face)
        for (const edge of [-1,1]) face.box(steel,0.013,0.905,0.021,x+edge*0.187,0,-0.021)
        block(face,0.397,0.918,0.036,0,0,0.1985)
        for (let i=0;i<3;i++) bank.box(i===2 ? sea : paper,0.25,0.035,0.26,
          centre-0.045+i*0.021,(row ? 1.059 : 0.106)+i*0.035,0.07)
      }
    }
  }
  const vend = batch('waiting.vending', a.x0 + 4.05, 0, a.z0 + 0.44)
  block(vend, 1.18, 1.96, 0.9)
  vend.box(ink, 1.16, 1.88, 0.69, 0, 1.02, -0.084)
  vend.box(dark, 0.85, 1.22, 0.024, -0.123, 1.11, 0.27)
  vend.box(sea, 0.26, 1.83, 0.16, 0.438, 1.02, 0.342)
  for (const x of [-0.55, 0.29]) vend.box(steel, 0.045, 1.24, 0.15, x, 1.12, 0.346)
  vend.box(ink, 0.86, 0.41, 0.16, -0.13, 0.3, 0.34)
  vend.box(dark, 0.68, 0.17, 0.012, -0.13, 0.3, 0.422)
  vend.box(steel, 0.67, 0.083, 0.026, -0.13, 0.35, 0.432)
  vend.box(ink, 0.86, 0.23, 0.16, -0.13, 1.84, 0.34)
  const vendingLight = paint(0xd0e5df,0.02,0.42,0x829e97)
  const vendTitle = legend(vend, 'NAPOJE    /    24 H', 0.74, 0.135, -0.13, 1.84, 0.447)
  vend.box(vendingLight, 0.79, 0.023, 0.12, -0.13, 1.718, 0.35)
  const labels = [paint(0x844a39, 0.2), paint(0x7d995b), paint(0x487685), brass]
  for (let j = 0; j < 5; j++) {
    const y = 0.54 + 0.236 * j
    vend.box(steel, 0.82, 0.03, 0.15, -0.13, y, 0.35)
    for (let i = 0; i < 7; i++) {
      if ((i + j * 5) % 13 === 2) continue
      const x = -0.46 + i * 0.11
      vend.rod(labels[(j + Math.floor(i / 3)) % 4], 0.043, 0.16, x, y + 0.098, 0.346, 'y')
      vend.rod(putty, 0.044, 0.026, x, y + 0.117, 0.346, 'y')
      vend.rod(steel, 0.038, 0.012, x, y + 0.181, 0.346, 'y')
    }
  }
  vend.box(m.glass, 0.793, 1.185, 0.006, -0.13, 1.117, 0.424)
  vend.box(ink, 0.19, 0.42, 0.034, 0.44, 1.31, 0.431)
  vend.box(vendingLight, 0.139, 0.055, 0.01, 0.44, 1.463, 0.45)
  for (let i = 0; i < 12; i++) vend.box(steel, 0.031, 0.023, 0.009,
    0.395 + i % 3 * 0.045, 1.38 - Math.floor(i / 3) * 0.039, 0.454)
  vend.box(dark, 0.127, 0.02, 0.022, 0.44, 1.16, 0.451)
  for (const x of [-0.48, 0.48]) for (const z of [-0.315, 0.315]) vend.rod(dark, 0.05, 0.12, x, 0.06, z, 'y')

  const camera = new Group()
  camera.position.set(p.route[1].x, 2.51, a.z0 + 0.278)
  root.add(camera)
  entities.register('waiting.camera', camera)
  const fallback = batch('', 0, 0, 0, 0, camera)
  fallback.box(steel, 0.13, 0.19, 0.034, 0, -0.07, -0.26)
  fallback.rod(dark, 0.022, 0.24, 0, -0.118, -0.14, 'z')
  fallback.rod(dark, 0.022, 0.12, 0, -0.068, -0.02, 'y')
  fallback.box(putty, 0.162, 0.14, 0.36, 0, 0.035, 0.01)
  fallback.rod(ink, 0.059, 0.065, 0, 0.035, 0.2, 'z')
  fallback.rod(m.glass, 0.044, 0.012, 0, 0.035, 0.238, 'z')
  const cameraModel = loadCamera(camera)
  const directory = batch('waiting.directory', a.x1 - 0.028, 0, p.route[0].z, -half)
  legend(directory, 'ATA   /   204 – 212    →\nOCHRONA   ·   B    →', 1.38, 0.48, 0, 1.66, 0.012)
  const turn = batch('link.direction', p.route[1].x, 0, p.ewSouthZ - 0.031, Math.PI)
  legend(turn, '←   LABORATORIA    /    B', 1.44, 0.21, 0, 1.85, 0.012).emissive.setScalar(0.25)
  const bend = batch('link.exit.B',p.nsEastX-0.028,0,p.route[3].z,-half)
  legend(bend,'OCHRONA   /   B    →',1.18,0.205,0,1.53,0.012)
  const access = batch('classroom.second.reader', p.secondClassroomDoorX + 0.72, 0, p.ewSouthZ - 0.033, Math.PI)
  access.box(ink, 0.104, 0.172, 0.055, 0, 1.31, 0)
  access.box(light, 0.056, 0.008, 0.003, 0, 1.36, 0.029)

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
  for (let i = 0; i < 75; i++) keyboard.box(steel, 0.025, 0.011, 0.022, i % 15 * 0.029 - 0.203, 0.021, Math.floor(i / 15) * 0.028 - 0.056)
  const phone = batch('security.phone', -0.77, 0.765, 0.093, 0.24, office)
  phone.box(putty, 0.238, 0.063, 0.245, 0, 0.033, 0)
  phone.box(ink, 0.127, 0.005, 0.048, 0.033, 0.067, -0.077)
  for (let i = 0; i < 12; i++) phone.box(dark, 0.029, 0.013, 0.023, i % 3 * 0.04, 0.07, Math.floor(i / 3) * 0.034 - 0.014)
  const receiver = batch('security.receiver',-0.081,0.1,0,0,phone)
  receiver.box(putty,0.048,0.04,0.224,0,0.017,0)
  for (const z of [-0.103,0.103]) receiver.rod(putty,0.039,0.07,0,0,z,'y')
  const cord = batch('security.cord',0,0,0,0,phone)
  const flex = new CatmullRomCurve3([
    new Vector3(0.11,0.027,-0.085), new Vector3(0.19,0.009,-0.145),
    new Vector3(0.24,0.008,-0.094), new Vector3(0.172,0.008,0.086),
    new Vector3(0.217,0.008,0.183), new Vector3(0.285,0.016,0.11),
  ])
  cord.part(ink,new TubeGeometry(flex,20,0.006,5,false),0,0,0)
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
  const drawer = batch('security.drawer',0,0,0,0,shelf)
  block(drawer,1.37,0.292,0.24,1.11,0.14)
  drawer.box(steel,1.32,0.245,0.22,0,1.098,0.133)
  for (let j=0;j<4;j++) {
    const unit = j===3 ? drawer : shelf
    unit.box(putty,1.37,0.292,0.024,0,0.18+j*0.31,0.252)
    unit.box(steel,0.24,0.035,0.052,0,0.2+j*0.31,0.281)
  }
  const sign = batch('security.sign',p.nsEastX-0.026,0,o.doorZ+1.04,-half)
  legend(sign,'OCHRONA\nSECURITY',0.71,0.26,0,1.67,0.012)
  const lum = batch('security.light',o.x1-1.92,config.ceilingHeight-0.055,o.z0+1.68)
  lum.box(steel,1.31,0.11,0.36,0,0,0)
  lum.box(light,1.22,0.022,0.28,0,-0.063,0)
  const lamp = new PointLight(0xffe6c1, 12, 4.8, 2)
  lamp.name = 'security.light.point'
  lamp.position.y = -0.3
  lum.add(lamp)
  options.onLightCreated?.({ groupId: 'light.corridor', light: lamp, baseIntensity: 12 })

  const hall = batch('corridor.finishes')
  const removable = batch('corridor.intact.trim')
  function rail(side: 'N'|'E'|'S'|'W', fixed: number, start: number, end: number) {
    const horizontal = side === 'N' || side === 'S'
    const sign = side === 'N' || side === 'W' ? 1 : -1
    const mid = (start + end) / 2
    for (const [mat, y, height, d] of [[sea,0.495,0.99,0.014],[ink,0.053,0.102,0.032],
      [dark,1.012,0.072,0.043],[steel,1.052,0.012,0.045]] as const) {
      const centre = fixed + sign * d/2
      const owner = fixed === a.z1 && start === a.x0+3.28 && y > 1 ? removable : hall
      owner.box(mat, horizontal ? end-start : d, height, horizontal ? d : end-start,
        horizontal ? mid : centre,y,horizontal ? centre : mid)
    }
  }
  const bayStart = p.secondClassroomDoorX - 8, bayEnd = bayStart + 10.8
  rail('S',a.z1,a.x0,a.x0+3.28)
  rail('S',a.z1,a.x0+3.28,a.x0+4.49)
  rail('S',a.z1,a.x0+4.49,p.link.x0)
  rail('E',a.x1,a.z0,p.ewNorthZ)
  rail('W',p.link.x0,a.z1,p.ewSouthZ)
  rail('N',a.z0,a.x0,p.archives[0].x-0.58)
  rail('N',a.z0,p.archives[0].x+0.58,a.x1)
  rail('S',p.ewSouthZ,p.ewMinX,bayStart)
  rail('S',p.ewSouthZ,bayEnd,p.nsWestX)
  rail('N',p.ewNorthZ,bayEnd,p.ewMaxX)
  rail('N',p.ewNorthZ,p.link.x1,bayStart)
  rail('E',p.nsEastX,p.ewNorthZ,p.archives[1].z-0.58)
  rail('E',p.nsEastX,p.archives[1].z+0.58,p.archives[2].z-0.58)
  rail('E',p.nsEastX,p.archives[2].z+0.58,o.doorZ-0.58)
  rail('E',p.nsEastX,o.doorZ+0.58,p.nsSouthZ)
  rail('W',p.nsWestX,p.ewSouthZ,p.nsSouthZ)
  const service = batch('corridor.quiet.plant',p.nsWestX+0.235,0,o.doorZ+1.57,half)
  block(service, 1.64, 2.64, 0.47)
  service.box(ink,1.64,2.64,0.47,0,1.32,0)
  for(const sign of [-1,1]) {
    service.box(sea,0.793,2.32,0.034,sign*0.405,1.3,0.231)
    for(let i=0;i<9;i++) service.box(dark,0.62,0.018,0.009,sign*0.405,2.14+i*0.03,0.251)
    service.box(steel,0.023,0.21,0.05,sign*0.075,1.19,0.26)
    service.rod(steel,0.061,0.49,sign*0.46,2.855,0,'y')
  }
  legend(service,'WENTYLACJA   /   03',0.61,0.09,-0.41,1.7,0.276)
  const exit = batch('corridor.exit.B',p.route[3].x,0,p.nsSouthZ-0.053,Math.PI)
  legend(exit,'WYJŚCIE    ↓    B',1.22,0.22,0,2.58,0.012,'#14523c')
  // Folded metal reveals cover the join between the two stair shells and the
  // plaster returns. Keep the whole frame clear of the hinge and panic bar.
  for (const [i, point] of [p.route[0],p.route[4]].entries()) {
    const reveal = batch(i ? 'descent.reveal' : 'arrival.reveal',point.x,0,point.z,i ? Math.PI : half)
    for (const sign of [-1,1]) {
      reveal.box(steel,0.42,2.38,0.042,sign*0.807,1.19,0.007)
      reveal.box(ink,0.041,2.38,0.054,sign*1.022,1.19,0.01)
      reveal.box(dark,0.42,0.16,0.022,sign*0.807,0.08,0.032)
    }
    reveal.box(steel,1.2,0.181,0.042,0,2.29,0.007)
    reveal.box(ink,2.1,0.358,0.05,0,2.555,0.011)
  }
  const cover = batch('corridor.plenum.tiles')
  const late = batch('corridor.plenum.remnants')
  // An open cable ladder above the quiet wing; matching runners over the wider lobby.
  const ceiling = config.ceilingHeight
  const grid = ceiling - 0.255
  for (const r of p.halls) {
    const spans = r.name === 'ew' ? [[r.x0,bayStart],[bayEnd,r.x1]] : [[r.x0,r.x1]]
    for (const [a,b] of spans) {
      const nx = Math.ceil((b-a)/0.67), nz = Math.ceil((r.z1-r.z0)/0.67)
      const dx = (b-a)/nx, dz = (r.z1-r.z0)/nz
      for (let i=0;i<=nx;i++) hall.box(steel,0.029,0.026,r.z1-r.z0,a+i*dx,grid,(r.z0+r.z1)/2)
      for (let j=0;j<=nz;j++) hall.box(steel,b-a,0.026,0.029,(a+b)/2,grid,r.z0+j*dz)
      for (let i=0;i<nx;i++) for (let j=0;j<nz;j++) {
        const tiles = r.name === 'ns' && i >= 1 && i <= 2 && j >= 4 ? cover
          : j === 0 || (i === nx-1 && j%4 !== 0) ? hall : late
        tiles.box(putty,dx-0.012,0.026,dz-0.012,a+(i+0.5)*dx,grid+0.014,r.z0+(j+0.5)*dz)
      }
      for (const x of [a+0.26,b-0.26]) for(let z=r.z0+0.25;z<r.z1;z+=1.24) {
        hall.rod(steel,0.009,ceiling-grid,x,(grid+ceiling)/2,z,'y')
      }
    }
  }
  const trayX=p.nsWestX+1.08
  for (const x of [trayX-0.28,trayX+0.28]) hall.box(steel,0.022,0.081,p.nsSouthZ-p.ewNorthZ,x,grid+0.147,(p.nsSouthZ+p.ewNorthZ)/2)
  for (let i=0;i<6;i++) hall.rod(i === 3 ? brass : ink,0.032,p.nsSouthZ-p.ewNorthZ,trayX-0.19+i*0.074,grid+0.153,(p.nsSouthZ+p.ewNorthZ)/2,'z')
  for(let z=p.ewNorthZ+0.13;z<p.nsSouthZ;z+=0.32) hall.box(steel,0.56,0.021,0.032,trayX,grid+0.112,z)
  for(const i of [1,2,3,7,8,9,10]){
    const fixture = entities.require('corridor.light.' + String(i).padStart(2,'0'))
    hall.part(ink,new BoxGeometry(1.41,0.055,0.275).rotateY(fixture.rotation.y),
      fixture.position.x,grid-0.031,fixture.position.z)
    for (const end of [-0.57,0.57]) hall.rod(steel,0.013,ceiling-grid,
      fixture.position.x+end*Math.cos(fixture.rotation.y),grid+0.1275,
      fixture.position.z-end*Math.sin(fixture.rotation.y),'y')
  }

  // Localized patches share the floor's actual physical-scale maps. Each mask
  // has an independent ragged silhouette and a source at a joint or chase.
  const patches = batch('corridor.plaster.loss')
  const severe = batch('corridor.plaster.failure')
  const masks: MeshStandardMaterial[] = []
  if (typeof document !== 'undefined') {
    function loss(owner: Assembly, x: number, z: number, y: number, yaw: number, size: number, seed: number) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 256
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#000'
      ctx.fillRect(0,0,256,256)
      let n = seed
      const rand = () => ((n = (Math.imul(n,1664525)+1013904223)>>>0)/4294967296)
      for (let i=0;i<360;i++) {
        const v=rand(), u=(rand()+rand()-1)*(0.24+v*0.15)
        const r=1+rand()**3*19
        ctx.fillStyle = i%6 ? '#fff' : '#aaa'
        ctx.beginPath()
        ctx.ellipse(128+u*240+17*Math.sin(v*6+seed),28+v*193,r*0.85,r,rand()*3,0,Math.PI*2)
        ctx.fill()
      }
      const mat = paint(0xaca694,0,0.94)
      mat.alphaMap = new CanvasTexture(canvas)
      mat.alphaTest = 0.5
      maps.push(mat.alphaMap)
      masks.push(mat)
      const plane = new PlaneGeometry(size,size).rotateY(yaw)
      owner.part(mat,plane,x,y,z)
    }
    loss(patches,bayStart+3.03,p.ewNorthZ+0.007,1.91,0,1.52,12)
    loss(patches,p.nsWestX+0.009,o.doorZ+0.4,1.86,half,1.6,39)
    loss(severe,p.link.x0+0.009,p.route[2].z,1.79,half,1.87,57)
    loss(severe,p.nsEastX-0.01,p.route[2].z+0.87,1.88,-half,1.52,2)
    loss(severe,a.x1-0.01,a.z0+0.88,1.89,-half,1.55,7)
  }
  const evidence = buildInterruption(options, root)
  for(const b of batches) b.bake()
  const files = entities.require('archive.212.files')
  const bench = entities.require('corridor.bench.01')
  const board = entities.require('corridor.noticeboard.03')
  const benchHome = bench.position.clone(), boardHome = board.position.clone()
  const keyboardHome = keyboard.position.clone()
  function pose(item: Object3D, x: number, y: number, z: number, yaw: number) {
    if (item.position.x === x && item.position.y === y && item.position.z === z && item.rotation.y === yaw) return
    item.position.set(x,y,z)
    item.rotation.y = yaw
    item.updateWorldMatrix(true,true)
    entities.refreshCollision(item.name)
  }

  function applyDisorder(d: number) {
    const neglect = d >= 0.15, rush = d >= 0.25, vacant = d >= 0.35
    const interrupted = d >= 0.65, stripped = d >= 0.8
    for (const [i, leaf] of leaves.entries()) {
      const angle = i===1 ? (interrupted ? 1.37 : rush ? 0.74 : 0) : interrupted ? (i===0 ? 0.51 : 1.19) : 0
      pose(leaf,leaf.position.x,leaf.position.y,leaf.position.z,angle ? -angle : 0)
    }
    files.position.z = interrupted ? 0.115 : 0
    files.rotation.y = interrupted ? -0.085 : 0
    const pull = interrupted ? 1 : rush ? 0.26 : 0
    pose(bench,benchHome.x + pull*0.62,0,benchHome.z-pull*0.345,Math.PI-pull*0.17)
    pose(board,boardHome.x,interrupted ? -0.92 : 0,boardHome.z+(interrupted ? 0.67 : 0),half)
    keyboard.rotation.y = neglect ? -0.17 : -0.076
    keyboard.position.x = keyboardHome.x - (interrupted ? 0.077 : 0)
    pose(chair, interrupted ? -0.12 : 0.176,0,interrupted ? 1.99 : vacant ? 1.33 : 0.99,
      interrupted ? 0.89 : vacant ? -0.65 : -0.42)
    receiver.position.set(interrupted ? 0.338 : -0.081,interrupted ? 0.035 : 0.1, interrupted ? 0.022 : 0)
    receiver.rotation.y = interrupted ? -0.54 : 0
    cord.visible = interrupted
    pose(drawer,0,0,stripped ? 0.22 : 0,0)
    vendingLight.emissiveIntensity = vacant ? 0 : 1
    vendingLight.color.setHex(vacant ? 0x263230 : 0xd0e5df)
    vendTitle.color.setScalar(vacant ? 0.18 : 1)
    vendTitle.emissiveIntensity = vacant ? 0 : 1
    evidence.setDecay(d)
  }

  function setDecay(decay: number) {
    applyDisorder(decay)
    removable.visible = decay < 0.8
    cover.visible = decay < 0.5
    late.visible = decay < 0.8
    patches.visible = decay >= 0.35
    severe.visible = decay >= 0.65
    for (const mat of masks) {
      if (mat.map === m.wornPlaster.map && mat.normalMap === m.wornPlaster.normalMap) continue
      mat.map = m.wornPlaster.map
      mat.normalMap = m.wornPlaster.normalMap
      mat.needsUpdate = true
    }
    sea.color.setHex(0x567977).lerp(ink.color,decay*0.56)
    putty.color.setHex(0xb7b9af).lerp(ink.color,decay*0.44)
    for (const screen of screens) screen.emissiveIntensity = decay > 0.6 ? 0 : 1
  }
  setDecay(0)
  return {
    setDecay, cameraModel, office,
    dispose() {
      evidence.dispose()
      cameraModel.dispose()
      root.traverse(obj => { if (obj instanceof Mesh) obj.geometry.dispose() })
      for (const mat of finishes) mat.dispose()
      for (const map of maps) map.dispose()
    },
  }
}

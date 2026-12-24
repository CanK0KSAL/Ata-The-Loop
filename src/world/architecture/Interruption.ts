import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, Group, MeshStandardMaterial,
  PlaneGeometry, SRGBColorSpace, TubeGeometry, Vector3,
} from 'three'
import type { CorridorBuildOptions } from '../CorridorBuilder'
import { Assembly } from './ServiceBay'

/** One shared, unlettered copy sheet. No narrative text or per-frame noise. */
function copyPaper() {
  const mat = new MeshStandardMaterial({ color: 0xc3b99f, roughness: 0.96 })
  if (typeof document === 'undefined') return mat
  const page = document.createElement('canvas')
  page.width = 128
  page.height = 192
  const c = page.getContext('2d')!
  const edge = c.createLinearGradient(0,0,85,192)
  edge.addColorStop(0,'#bbb69e')
  edge.addColorStop(0.65,'#fbf8ee')
  edge.addColorStop(1,'#afa28b')
  c.fillStyle = edge
  c.fillRect(0,0,128,192)
  c.fillStyle = '#46565b'
  c.fillRect(13,17,74,6)
  c.fillRect(96,17,19,6)
  for (let i=0;i<20;i++) {
    if (i===4 || i===12) continue
    c.fillStyle = i===5 ? '#647878' : '#88867a'
    c.fillRect(13,33+i*7,98-(i*29%21),i===5 ? 4 : 1)
  }
  mat.map = new CanvasTexture(page)
  mat.map.colorSpace = SRGBColorSpace
  return mat
}

export function buildInterruption(options: CorridorBuildOptions, root: Group) {
  const { plan: p, materials: m, entities } = options
  const paper = copyPaper()
  const oxide = new MeshStandardMaterial({ color: 0x844831, roughness: 0.92 })
  const steel = m.metalPainted, cable = m.plasticDark
  const groups: { batch: Assembly, onset: number }[] = []
  function layer(id: string, onset: number) {
    const batch = new Assembly()
    entities.register('decay.' + id,batch)
    root.add(batch)
    groups.push({ batch, onset })
    return batch
  }
  function sheet(group: Assembly,x:number,z:number,yaw:number,y=0.005) {
    const geo = new PlaneGeometry(0.213,0.301,2,2).rotateX(-Math.PI/2)
    const v = geo.getAttribute('position')
    v.setY(0,0.013)
    v.setY(5,0.004)
    geo.computeVertexNormals()
    group.part(paper,geo.rotateY(yaw),x,y,z)
  }
  function wire(group: Assembly, coords: number[][], r=0.013) {
    const path = new CatmullRomCurve3(coords.map(([x,y,z])=>new Vector3(x,y,z)))
    group.part(cable,new TubeGeometry(path,15,r,5,false),0,0,0)
  }

  const a = p.waiting
  const lost = layer('dropped',0.25)
  sheet(lost,a.x0+2.42,a.z0+1.41,-0.41)
  const scatter = layer('scatter',0.35)
  sheet(scatter,a.x0+2.27,a.z0+1.11,0.57)
  sheet(scatter,a.x0+1.81,a.z0+1.24,0.15)
  sheet(scatter,p.link.x0+0.58,a.z1+1.03,-0.92)
  // Two loose pages leading from the fallen notice board toward records.
  const interrupted = layer('interrupted',0.65)
  const board = entities.require('corridor.noticeboard.03').position
  const x = p.nsWestX+0.009
  for (const dz of [-0.48,0.48]) for (const dy of [1.01,1.68]) {
    interrupted.rod(oxide,0.032,0.02,x,dy,board.z+dz,'x')
    interrupted.rod(steel,0.01,0.055,x+0.019,dy,board.z+dz,'x')
  }
  sheet(interrupted,x+0.39,board.z+0.76,0.29)
  sheet(interrupted,x+0.65,board.z+0.36,-0.55)
  sheet(interrupted,p.nsEastX-0.77,p.archives[2].z+0.28,0.72)
  sheet(interrupted,a.x0+3.03,a.z0+0.82,0.67)
  sheet(interrupted,a.x0+3.23,a.z0+1.08,-0.45)

  // A repair left unfinished at the coupling, outside the footstep lane.
  const repair = layer('repair',0.5)
  const rx = p.secondClassroomDoorX-5.01, rz = p.ewNorthZ
  const soffit = options.config.ceilingHeight-0.41
  wire(repair,[[rx-0.31,soffit+0.15,rz+0.8],[rx-0.16,soffit-0.29,rz+0.81],
    [rx+0.12,soffit-0.36,rz+0.84],[rx+0.21,soffit+0.15,rz+0.92]])
  repair.rod(oxide,0.085,0.036,rx,0.02,rz+0.32,'y')
  for(const z of [0.26,0.34,0.41]) repair.rod(steel,0.023,0.13,rx+0.2+z/2,0.025,rz+z,'x')
  repair.box(oxide,0.53,0.025,0.23,rx-0.12,0.014,rz+0.49)
  repair.box(cable,0.46,0.019,0.19,rx-0.12,0.032,rz+0.49)
  for (let i=0;i<4;i++) repair.rod(steel,0.009,0.21,rx-0.11,0.05,rz+0.43+0.036*i,'x')

  // Loose cable loops terminate inside open tray sections. Keep head clearance.
  const stripped = layer('stripped',0.8)
  const tray = p.nsWestX+1.08
  for(const z of [p.office.doorZ-1.6,p.nsSouthZ-2.57]) {
    wire(stripped,[[tray,3,z-0.4],[tray-0.14,2.38,z-0.07],[tray+0.05,2.27,z+0.15],
      [tray+0.23,2.5,z+0.35],[tray+0.18,3,z+0.55]],0.018)
  }
  const linkZ = p.link.z0+0.74
  wire(stripped,[[p.link.x0+0.26,3,linkZ],[p.link.x0+0.32,2.34,linkZ+0.2],
    [p.link.x0+0.52,2.26,linkZ+0.45],[p.link.x0+0.62,3,linkZ+0.76]])
  const loose = p.route[0].x+3.9
  stripped.part(steel,new BoxGeometry(1.11,0.044,0.026).rotateZ(-0.49),loose,0.767,a.z1-0.045)
  for (let i=0;i<3;i++) stripped.rod(oxide,0.021,0.04,loose-0.43+0.4*i,1.02,a.z1-0.021,'z')
  const office = layer('deskPapers',0.65)
  const desk = p.office
  sheet(office,desk.x1-0.94,desk.z0+1.01,-0.6,0.77)
  sheet(office,desk.x1-0.78,desk.z0+1.06,0.43,0.779)
  sheet(office,desk.x1-1.97,desk.z0+1.63,-0.7)
  sheet(office,desk.x1-2.08,desk.z0+1.84,0.25,0.016)
  for(const {batch} of groups) batch.bake()
  return {
    setDecay(d: number) {
      for (const {batch,onset} of groups) batch.visible = d >= onset
      paper.color.setHex(d >= 0.8 ? 0x9e9277 : 0xc3b99f)
    },
    dispose() {
      paper.map?.dispose()
      paper.dispose()
      oxide.dispose()
    },
  }
}

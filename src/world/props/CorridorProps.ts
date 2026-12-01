import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Object3D,
} from 'three'
import type { WorldMaterialLibrary } from '../WorldMaterials'

/** Wall-mounted noticeboard with ordinary night-time notices. */
export function createNoticeboard(
  materials: WorldMaterialLibrary,
  entityId: string,
  width = 1.4,
  height = 0.95,
): { group: Group; collisionMeshes: Object3D[] } {
  const group = new Group()
  group.name = entityId

  const board = new Mesh(
    new BoxGeometry(width, height, 0.04),
    materials.woodDark,
  )
  board.position.set(0, height / 2 + 0.9, 0)
  board.name = `${entityId}.board`

  const frame = new Mesh(
    new BoxGeometry(width + 0.06, height + 0.06, 0.02),
    materials.metalPainted,
  )
  frame.position.set(0, board.position.y, -0.01)
  frame.name = `${entityId}.frame`

  const paperMat = materials.signPlate.clone()
  paperMat.roughness = 0.85
  const paper = new Mesh(
    new PlaneGeometry(width * 0.42, height * 0.35),
    paperMat,
  )
  paper.position.set(-width * 0.22, board.position.y + 0.12, 0.025)
  paper.name = `${entityId}.paper.a`

  const paperB = paper.clone()
  paperB.position.set(width * 0.2, board.position.y - 0.08, 0.025)
  paperB.name = `${entityId}.paper.b`

  const collider = new Mesh(
    new BoxGeometry(width + 0.08, height + 0.1, 0.12),
    materials.woodDark,
  )
  collider.visible = false
  collider.position.copy(board.position)
  collider.name = `${entityId}.collider`
  collider.userData.entityId = entityId

  group.add(frame, board, paper, paperB, collider)
  return { group, collisionMeshes: [collider] }
}

/** Simple corridor bench / waiting seat. */
export function createCorridorBench(
  materials: WorldMaterialLibrary,
  entityId: string,
  width = 1.6,
): { group: Group; collisionMeshes: Object3D[] } {
  const group = new Group()
  group.name = entityId

  const seat = new Mesh(
    new BoxGeometry(width, 0.08, 0.42),
    materials.woodLaminate,
  )
  seat.position.set(0, 0.42, 0)
  seat.name = `${entityId}.seat`

  const back = new Mesh(
    new BoxGeometry(width, 0.36, 0.06),
    materials.woodDark,
  )
  back.position.set(0, 0.62, -0.18)
  back.name = `${entityId}.back`

  const legGeo = new BoxGeometry(0.06, 0.4, 0.06)
  const legs: Mesh[] = []
  for (const [lx, lz] of [
    [-width / 2 + 0.1, -0.14],
    [width / 2 - 0.1, -0.14],
    [-width / 2 + 0.1, 0.14],
    [width / 2 - 0.1, 0.14],
  ] as Array<[number, number]>) {
    const leg = new Mesh(legGeo, materials.metalPainted)
    leg.position.set(lx, 0.2, lz)
    legs.push(leg)
  }

  const collider = new Mesh(
    new BoxGeometry(width + 0.05, 0.85, 0.5),
    materials.woodLaminate,
  )
  collider.visible = false
  collider.position.set(0, 0.42, 0)
  collider.name = `${entityId}.collider`
  collider.userData.entityId = entityId

  group.add(seat, back, ...legs, collider)
  return { group, collisionMeshes: [collider] }
}

/** Floor / landing indicator plaque — readable from both approaches. */
export function createFloorIndicator(
  materials: WorldMaterialLibrary,
  entityId: string,
  floorLabel: string,
): Group {
  const group = new Group()
  group.name = entityId

  const plate = new Mesh(
    new BoxGeometry(0.55, 0.7, 0.04),
    materials.metalPainted,
  )
  plate.position.set(0, 1.55, 0)
  plate.name = `${entityId}.plate`

  const labelMat = materials.signPlate.clone()
  labelMat.map = makeFloorLabelTexture(floorLabel)
  labelMat.roughness = 0.8
  labelMat.needsUpdate = true

  const label = new Mesh(new PlaneGeometry(0.42, 0.5), labelMat)
  label.position.set(0, 1.55, 0.025)
  label.name = `${entityId}.label`

  const labelBack = label.clone()
  labelBack.position.z = -0.025
  labelBack.rotation.y = Math.PI
  labelBack.name = `${entityId}.label.back`

  group.add(plate, label, labelBack)
  group.userData.floorLabel = floorLabel
  return group
}

/**
 * Directional strip sign with faces on both sides
 * (avoids blank-rear readability failures).
 */
export function createDirectionalSign(
  materials: WorldMaterialLibrary,
  entityId: string,
  text: string,
  options: { reverseBackText?: boolean } = {},
): Group {
  const group = new Group()
  group.name = entityId

  const plate = new Mesh(
    new BoxGeometry(0.95, 0.24, 0.04),
    materials.metalDark,
  )
  plate.position.set(0, 2.2, 0)
  plate.name = `${entityId}.plate`

  const mat = materials.signPlate.clone()
  mat.map = makeTextTexture(text, '#143528', '#b7e0c8', 256, 96)
  mat.roughness = 0.78
  mat.needsUpdate = true

  const face = new Mesh(new PlaneGeometry(0.88, 0.18), mat)
  face.position.set(0, 2.2, 0.025)
  face.name = `${entityId}.face`

  const backText = options.reverseBackText ? reverseArrows(text) : text
  const backMat = materials.signPlate.clone()
  backMat.map = makeTextTexture(backText, '#143528', '#b7e0c8', 256, 96)
  backMat.roughness = 0.78
  backMat.needsUpdate = true
  const back = new Mesh(new PlaneGeometry(0.88, 0.18), backMat)
  back.position.set(0, 2.2, -0.025)
  back.rotation.y = Math.PI
  back.name = `${entityId}.face.back`

  group.add(plate, face, back)
  return group
}

export function createWallSwitch(
  materials: WorldMaterialLibrary,
  entityId: string,
): Group {
  const group = new Group()
  group.name = entityId
  const plate = new Mesh(
    new BoxGeometry(0.08, 0.12, 0.02),
    materials.plastic,
  )
  plate.position.set(0, 1.15, 0)
  const toggle = new Mesh(
    new BoxGeometry(0.025, 0.04, 0.02),
    materials.plasticDark,
  )
  toggle.position.set(0, 1.15, 0.015)
  group.add(plate, toggle)
  return group
}

export function createInfoPlaque(
  materials: WorldMaterialLibrary,
  entityId: string,
  title = 'ATA Building\nQuiet hours after 22:00',
): Group {
  const group = new Group()
  group.name = entityId
  const plate = new Mesh(
    new BoxGeometry(0.42, 0.32, 0.03),
    materials.metalPainted,
  )
  plate.position.set(0, 1.45, 0)

  const mat = materials.signPlate.clone()
  mat.map = makeTextTexture(title, '#2a2a2a', '#e8e4dc', 256, 192)
  mat.roughness = 0.8
  mat.needsUpdate = true
  const face = new Mesh(new PlaneGeometry(0.36, 0.26), mat)
  face.position.set(0, 1.45, 0.02)
  group.add(plate, face)
  return group
}

export function createRoomNumberSign(
  materials: WorldMaterialLibrary,
  entityId: string,
  number: string,
): Group {
  const group = new Group()
  group.name = entityId
  const plate = new Mesh(
    new BoxGeometry(0.42, 0.2, 0.03),
    materials.metalPainted,
  )
  plate.position.set(0, 2.15, 0)

  const mat = materials.signPlate.clone()
  mat.map = makeTextTexture(number, '#1c1c1c', '#f0ece4', 256, 128)
  mat.roughness = 0.8
  mat.needsUpdate = true
  const face = new Mesh(new PlaneGeometry(0.36, 0.14), mat)
  face.position.set(0, 2.15, 0.02)
  group.add(plate, face)
  group.userData.roomNumber = number
  return group
}

export function createWasteBin(
  materials: WorldMaterialLibrary,
  entityId: string,
): { group: Group; collisionMeshes: Object3D[] } {
  const group = new Group()
  group.name = entityId
  const body = new Mesh(
    new CylinderGeometry(0.14, 0.16, 0.42, 12),
    materials.metalPainted,
  )
  body.position.y = 0.21
  const rim = new Mesh(
    new CylinderGeometry(0.15, 0.15, 0.04, 12),
    materials.metalDark,
  )
  rim.position.y = 0.42
  const collider = new Mesh(
    new BoxGeometry(0.36, 0.45, 0.36),
    materials.metalPainted,
  )
  collider.visible = false
  collider.position.y = 0.22
  collider.name = `${entityId}.collider`
  collider.userData.entityId = entityId
  group.add(body, rim, collider)
  return { group, collisionMeshes: [collider] }
}

export function createFireExtinguisher(
  materials: WorldMaterialLibrary,
  entityId: string,
): { group: Group; collisionMeshes: Object3D[] } {
  const group = new Group()
  group.name = entityId
  const bodyMat = new MeshStandardMaterial({
    color: new Color('#8b1e1e'),
    roughness: 0.55,
    metalness: 0.08,
  })
  const body = new Mesh(
    new CylinderGeometry(0.07, 0.08, 0.45, 10),
    bodyMat,
  )
  body.position.set(0, 0.55, 0)
  const head = new Mesh(
    new BoxGeometry(0.08, 0.08, 0.1),
    materials.metalPainted,
  )
  head.position.set(0, 0.8, 0.02)
  const hose = new Mesh(
    new CylinderGeometry(0.015, 0.015, 0.18, 6),
    materials.metalDark,
  )
  hose.rotation.z = Math.PI / 3
  hose.position.set(0.08, 0.78, 0.04)
  const collider = new Mesh(
    new BoxGeometry(0.22, 0.95, 0.22),
    materials.plasticDark,
  )
  collider.visible = false
  collider.position.set(0, 0.48, 0)
  collider.name = `${entityId}.collider`
  collider.userData.entityId = entityId
  group.add(body, head, hose, collider)
  return { group, collisionMeshes: [collider] }
}

export function createCorridorClock(
  materials: WorldMaterialLibrary,
  entityId: string,
  hours = 23,
  minutes = 51,
): Group {
  const group = new Group()
  group.name = entityId
  const face = new Mesh(
    new CylinderGeometry(0.2, 0.2, 0.04, 24),
    materials.signPlate,
  )
  face.rotation.x = Math.PI / 2
  face.position.set(0, 2.35, 0)

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#ece8e0'
      ctx.beginPath()
      ctx.arc(64, 64, 60, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#333'
      ctx.lineWidth = 3
      ctx.stroke()
      const h = hours % 12
      const minuteAngle = (minutes / 60) * Math.PI * 2 - Math.PI / 2
      const hourAngle = ((h + minutes / 60) / 12) * Math.PI * 2 - Math.PI / 2
      ctx.strokeStyle = '#111'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(64, 64)
      ctx.lineTo(64 + Math.cos(hourAngle) * 28, 64 + Math.sin(hourAngle) * 28)
      ctx.stroke()
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(64, 64)
      ctx.lineTo(64 + Math.cos(minuteAngle) * 42, 64 + Math.sin(minuteAngle) * 42)
      ctx.stroke()
      const texture = new CanvasTexture(canvas)
      texture.colorSpace = SRGBColorSpace
      const mat = materials.signPlate.clone()
      mat.map = texture
      mat.roughness = 0.75
      mat.needsUpdate = true
      face.material = mat
    }
  }

  const rim = new Mesh(
    new CylinderGeometry(0.22, 0.22, 0.05, 24),
    materials.metalDark,
  )
  rim.rotation.x = Math.PI / 2
  rim.position.set(0, 2.35, -0.01)
  group.add(rim, face)
  group.userData.clockHours = hours
  group.userData.clockMinutes = minutes
  return group
}

function reverseArrows(text: string): string {
  return text.replace(/←/g, '«').replace(/→/g, '»').replace(/«/g, '→').replace(/»/g, '←')
}

function makeFloorLabelTexture(label: string): CanvasTexture {
  return makeTextTexture(`FLOOR\n${label}`, '#1a1a1a', '#e8e8e8', 256, 256)
}

function makeTextTexture(
  text: string,
  bg: string,
  fg: string,
  width = 256,
  height = 256,
): CanvasTexture {
  if (typeof document === 'undefined') {
    const canvas = { width: 1, height: 1 } as HTMLCanvasElement
    return new CanvasTexture(canvas)
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = fg
  const fontSize = Math.min(44, Math.floor(height / (text.split('\n').length + 0.5)))
  ctx.font = `bold ${fontSize}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const lines = text.split('\n')
  lines.forEach((line, i) => {
    ctx.fillText(
      line,
      width / 2,
      height / 2 + (i - (lines.length - 1) / 2) * (fontSize + 8),
    )
  })
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

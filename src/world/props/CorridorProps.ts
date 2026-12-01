import {
  BoxGeometry,
  CanvasTexture,
  Group,
  Mesh,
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

  const paper = new Mesh(
    new PlaneGeometry(width * 0.42, height * 0.35),
    materials.signPlate,
  )
  paper.position.set(-width * 0.22, board.position.y + 0.12, 0.025)
  paper.name = `${entityId}.paper.a`

  const paperB = paper.clone()
  paperB.position.set(width * 0.2, board.position.y - 0.08, 0.025)
  paperB.name = `${entityId}.paper.b`

  const collider = new Mesh(
    new BoxGeometry(width + 0.08, height + 0.1, 0.1),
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

/** Floor / landing indicator plaque. */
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
  labelMat.needsUpdate = true

  const label = new Mesh(new PlaneGeometry(0.42, 0.5), labelMat)
  label.position.set(0, 1.55, 0.025)
  label.name = `${entityId}.label`

  group.add(plate, label)
  group.userData.floorLabel = floorLabel
  return group
}

/** Exit / direction strip sign. */
export function createDirectionalSign(
  materials: WorldMaterialLibrary,
  entityId: string,
  text: string,
): Group {
  const group = new Group()
  group.name = entityId

  const plate = new Mesh(
    new BoxGeometry(0.9, 0.22, 0.03),
    materials.metalDark,
  )
  plate.position.set(0, 2.35, 0)
  plate.name = `${entityId}.plate`

  const mat = materials.signPlate.clone()
  mat.map = makeTextTexture(text, '#143528', '#b7e0c8')
  mat.needsUpdate = true

  const face = new Mesh(new PlaneGeometry(0.82, 0.16), mat)
  face.position.set(0, 2.35, 0.02)
  face.name = `${entityId}.face`

  group.add(plate, face)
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
): Group {
  const group = new Group()
  group.name = entityId
  const plate = new Mesh(
    new BoxGeometry(0.35, 0.22, 0.02),
    materials.metalPainted,
  )
  plate.position.set(0, 1.4, 0)
  group.add(plate)
  return group
}

function makeFloorLabelTexture(label: string): CanvasTexture {
  return makeTextTexture(`FLOOR\n${label}`, '#222', '#e8e8e8')
}

function makeTextTexture(
  text: string,
  bg: string,
  fg: string,
): CanvasTexture {
  if (typeof document === 'undefined') {
    const canvas = {
      width: 1,
      height: 1,
    } as HTMLCanvasElement
    return new CanvasTexture(canvas)
  }
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 256, 256)
  ctx.fillStyle = fg
  ctx.font = 'bold 48px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const lines = text.split('\n')
  lines.forEach((line, i) => {
    ctx.fillText(line, 128, 128 + (i - (lines.length - 1) / 2) * 56)
  })
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Object3D,
} from 'three'
import type { WorldMaterialLibrary } from '../WorldMaterials'
import { createFittedTextTexture } from './textTexture'

export interface NoticeboardContent {
  papers: Array<{
    title: string
    body: string
    paperColor?: string
    inkColor?: string
  }>
}

const DEFAULT_NOTICE_CONTENT: NoticeboardContent = {
  papers: [
    {
      title: 'Examination Schedule',
      body: 'Winter session\n10–21 Dec\nHall A / Lab 204',
      paperColor: '#f4f0e6',
      inkColor: '#1a1a1a',
    },
    {
      title: 'Computer Laboratory Rules',
      body: 'No food or drinks\nLock workstations\nQuiet after 22:00',
      paperColor: '#eef2f6',
      inkColor: '#1a1a1a',
    },
  ],
}

/** Wall-mounted noticeboard with ordinary university announcements. */
export function createNoticeboard(
  materials: WorldMaterialLibrary,
  entityId: string,
  width = 1.4,
  height = 0.95,
  content: NoticeboardContent = DEFAULT_NOTICE_CONTENT,
): { group: Group; collisionMeshes: Object3D[]; setContent: (c: NoticeboardContent) => void; restoreContent: () => void } {
  const group = new Group()
  group.name = entityId
  const mount = new Group()
  mount.name = `${entityId}.mount`
  mount.position.y = 1.35

  const board = new Mesh(
    new BoxGeometry(width, height, 0.04),
    materials.corkBoard,
  )
  board.position.set(0, 0, 0)
  board.name = `${entityId}.board`

  const frame = new Mesh(
    new BoxGeometry(width + 0.06, height + 0.06, 0.02),
    materials.metalPainted,
  )
  frame.position.set(0, 0, -0.01)
  frame.name = `${entityId}.frame`

  const paperMeshes: Mesh[] = []
  const paperLayouts = [
    { x: -width * 0.22, y: height * 0.12, w: width * 0.42, h: height * 0.38 },
    { x: width * 0.2, y: -height * 0.1, w: width * 0.4, h: height * 0.36 },
  ]

  const baseline = structuredCloneContent(content)

  const applyContent = (next: NoticeboardContent) => {
    while (paperMeshes.length > 0) {
      const mesh = paperMeshes.pop()!
      mount.remove(mesh)
      mesh.geometry.dispose()
      // Pins borrow the floor finish. Only the paper owns a material and map.
      if (mesh.material !== materials.metalDark) disposeMeshMaterial(mesh)
    }
    next.papers.slice(0, 2).forEach((paper, index) => {
      const layout = paperLayouts[index]
      const fitted = createFittedTextTexture({
        text: `${paper.title}\n\n${paper.body}`,
        width: 512,
        height: 512,
        padding: 28,
        maxFontSize: 42,
        minFontSize: 16,
        background: paper.paperColor ?? '#f2eee4',
        fillStyle: paper.inkColor ?? '#1a1a1a',
        fontWeight: '600',
      })
      const mat = new MeshStandardMaterial({
        map: fitted.texture,
        roughness: 0.88,
        metalness: 0.02,
        color: new Color('#ffffff'),
      })
      const mesh = new Mesh(new PlaneGeometry(layout.w, layout.h), mat)
      mesh.position.set(layout.x, layout.y, 0.025)
      mesh.name = `${entityId}.paper.${index === 0 ? 'a' : 'b'}`
      const pin = new Mesh(
        new CylinderGeometry(0.012, 0.012, 0.02, 8),
        materials.metalDark,
      )
      pin.rotation.x = Math.PI / 2
      pin.position.set(layout.x, layout.y + layout.h * 0.42, 0.035)
      pin.name = `${entityId}.pin.${index === 0 ? 'a' : 'b'}`
      mount.add(mesh, pin)
      paperMeshes.push(mesh, pin)
    })
    group.userData.noticeContent = structuredCloneContent(next)
  }

  applyContent(content)

  const collider = new Mesh(
    new BoxGeometry(width + 0.08, height + 0.1, 0.12),
    materials.woodDark,
  )
  collider.visible = false
  collider.position.set(0, 1.35, 0)
  collider.name = `${entityId}.collider`
  collider.userData.entityId = entityId

  mount.add(frame, board)
  group.add(mount, collider)

  return {
    group,
    collisionMeshes: [collider],
    setContent: (c) => applyContent(c),
    restoreContent: () => applyContent(baseline),
  }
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

export interface FloorIndicatorApi {
  group: Group
  setFloorLabel: (floorLabel: string) => void
  getFloorLabel: () => string
  /** Presentation text drawn on the plaque (for tests). */
  getDisplayText: () => string
}

/** Wall-mounted floor indicator — flush plaque, not a hallway obstruction. */
export function createFloorIndicator(
  materials: WorldMaterialLibrary,
  entityId: string,
  floorLabel: string,
): FloorIndicatorApi {
  const group = new Group()
  group.name = entityId

  const plate = new Mesh(
    new BoxGeometry(0.5, 0.62, 0.03),
    materials.metalPainted,
  )
  plate.position.set(0, 1.55, 0)
  plate.name = `${entityId}.plate`

  // Unlit face — readable under all lighting profiles without glare.
  const labelMat = new MeshBasicMaterial()
  const label = new Mesh(new PlaneGeometry(0.4, 0.5), labelMat)
  label.position.set(0, 1.55, 0.018)
  label.name = `${entityId}.label`

  group.add(plate, label)

  let currentLabel = ''
  let displayText = ''

  const setFloorLabel = (next: string) => {
    const normalized = String(next)
    if (normalized === currentLabel && labelMat.map) {
      return
    }
    const fitted = createFittedTextTexture({
      text: `FLOOR\n${normalized}`,
      width: 256,
      height: 320,
      padding: 24,
      maxFontSize: 64,
      minFontSize: 22,
      background: '#222222',
      fillStyle: '#ece8e0',
    })
    const previous = labelMat.map
    labelMat.map = fitted.texture
    labelMat.needsUpdate = true
    previous?.dispose()
    currentLabel = normalized
    displayText = `FLOOR\n${normalized}`
    group.userData.floorLabel = normalized
    group.userData.displayText = displayText
  }

  setFloorLabel(floorLabel)

  group.userData.setFloorLabel = setFloorLabel
  group.userData.getFloorLabel = () => currentLabel

  return {
    group,
    setFloorLabel,
    getFloorLabel: () => currentLabel,
    getDisplayText: () => displayText,
  }
}

/** Directional strip sign with fitted text on both faces. */
export function createDirectionalSign(
  materials: WorldMaterialLibrary,
  entityId: string,
  text: string,
): Group {
  const group = new Group()
  group.name = entityId

  const plate = new Mesh(
    new BoxGeometry(1.05, 0.28, 0.04),
    materials.metalDark,
  )
  plate.position.set(0, 2.25, 0)
  plate.name = `${entityId}.plate`

  const fitted = createFittedTextTexture({
    text,
    width: 512,
    height: 128,
    padding: 18,
    maxFontSize: 48,
    minFontSize: 18,
    background: '#143528',
    fillStyle: '#b7e0c8',
  })
  const mat = new MeshBasicMaterial({ map: fitted.texture })
  const face = new Mesh(new PlaneGeometry(0.96, 0.2), mat)
  face.position.set(0, 2.25, 0.025)
  face.name = `${entityId}.face`

  const back = face.clone()
  back.position.z = -0.025
  back.rotation.y = Math.PI
  back.name = `${entityId}.face.back`

  group.add(plate, face, back)
  group.userData.signText = text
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
    new BoxGeometry(0.48, 0.36, 0.03),
    materials.metalPainted,
  )
  plate.position.set(0, 1.45, 0)

  const fitted = createFittedTextTexture({
    text: title,
    width: 384,
    height: 288,
    padding: 22,
    maxFontSize: 36,
    minFontSize: 14,
    background: '#2a2a2a',
    fillStyle: '#e8e4dc',
  })
  const face = new Mesh(
    new PlaneGeometry(0.4, 0.28),
    new MeshBasicMaterial({ map: fitted.texture }),
  )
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
    new BoxGeometry(0.48, 0.22, 0.03),
    materials.metalPainted,
  )
  plate.position.set(0, 2.2, 0)

  const fitted = createFittedTextTexture({
    text: number,
    width: 384,
    height: 160,
    padding: 20,
    maxFontSize: 56,
    minFontSize: 18,
    background: '#1c1c1c',
    fillStyle: '#f0ece4',
  })
  const face = new Mesh(
    new PlaneGeometry(0.4, 0.15),
    new MeshBasicMaterial({ map: fitted.texture }),
  )
  face.position.set(0, 2.2, 0.02)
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

export interface CorridorClockHandle {
  group: Group
  setTime: (hours: number, minutes: number) => void
  getTime: () => { hours: number; minutes: number }
  restoreTime: () => void
  /** Hand angles in degrees clockwise from 12 (for tests). */
  getHandAnglesDegrees: () => { hour: number; minute: number }
}

/**
 * Simple circular wall clock (canvas dial + CircleGeometry).
 *
 * Mount convention: group.rotation.y = π on the corridor south wall so local
 * +Z faces into the corridor. Do not rotate the group to “fix” the texture.
 *
 * Default 23:47 → minute 282°, hour 353.5° (clockwise from 12).
 */
export function createCorridorClock(
  materials: WorldMaterialLibrary,
  entityId: string,
  hours = 23,
  minutes = 47,
): CorridorClockHandle {
  const group = new Group()
  group.name = entityId
  const baseline = { hours, minutes }
  const faceY = 2.35
  const radius = 0.22

  // Circular metal housing (cylinder end faces the corridor).
  const rim = new Mesh(
    new CylinderGeometry(radius + 0.02, radius + 0.02, 0.035, 48),
    materials.metalDark,
  )
  rim.rotation.x = Math.PI / 2
  rim.position.set(0, faceY, -0.01)
  rim.name = `${entityId}.rim`

  // Circular face only — no square plane that can leak outside the dial.
  const face = new Mesh(
    new CircleGeometry(radius, 64),
    new MeshBasicMaterial({ color: '#ece8e0' }),
  )
  face.position.set(0, faceY, 0.012)
  face.name = `${entityId}.face`

  const handAnglesDegrees = (h: number, m: number) => ({
    minute: (m / 60) * 360,
    hour: (((h % 12) + m / 60) / 12) * 360,
  })

  const applyFace = (h: number, m: number) => {
    const prev = face.material as MeshBasicMaterial
    prev.map?.dispose()
    prev.dispose()
    const angles = handAnglesDegrees(h, m)
    const texture = paintClockFace(angles.hour, angles.minute)
    face.material = new MeshBasicMaterial({ map: texture })
    group.userData.clockHours = h
    group.userData.clockMinutes = m
    group.userData.handAnglesDegrees = angles
  }

  applyFace(hours, minutes)
  group.add(rim, face)

  return {
    group,
    setTime: (h, m) => applyFace(((h % 24) + 24) % 24, ((m % 60) + 60) % 60),
    getTime: () => ({
      hours: group.userData.clockHours as number,
      minutes: group.userData.clockMinutes as number,
    }),
    restoreTime: () => applyFace(baseline.hours, baseline.minutes),
    getHandAnglesDegrees: () =>
      (group.userData.handAnglesDegrees as { hour: number; minute: number }) ??
      handAnglesDegrees(
        group.userData.clockHours as number,
        group.userData.clockMinutes as number,
      ),
  }
}

/**
 * Paint a circular dial. Transparent outside the circle so no square plate shows.
 * Hands are drawn from the centre toward their tip only (not bidirectional).
 */
function paintClockFace(
  hourAngleDeg: number,
  minuteAngleDeg: number,
): CanvasTexture {
  if (typeof document === 'undefined') {
    return new CanvasTexture({ width: 1, height: 1 } as HTMLCanvasElement)
  }
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const cx = size / 2
  const cy = size / 2
  const r = size * 0.48

  ctx.clearRect(0, 0, size, size)
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = '#ece8e0'
  ctx.fill()
  ctx.strokeStyle = '#2a2a2a'
  ctx.lineWidth = size * 0.012
  ctx.stroke()

  for (let i = 0; i < 60; i += 1) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2
    const outer = r * 0.92
    const inner = i % 5 === 0 ? r * 0.78 : r * 0.86
    ctx.strokeStyle = i % 5 === 0 ? '#111' : '#666'
    ctx.lineWidth = i % 5 === 0 ? size * 0.008 : size * 0.003
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer)
    ctx.stroke()
  }

  ctx.fillStyle = '#111'
  ctx.font = `bold ${Math.round(size * 0.08)}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let n = 1; n <= 12; n += 1) {
    const a = (n / 12) * Math.PI * 2 - Math.PI / 2
    ctx.fillText(
      String(n),
      cx + Math.cos(a) * r * 0.62,
      cy + Math.sin(a) * r * 0.62,
    )
  }

  // Angles are clockwise from 12; canvas uses math angles from +X, so convert.
  const toCanvas = (degClockwiseFrom12: number) =>
    ((degClockwiseFrom12 - 90) * Math.PI) / 180

  const drawHand = (
    deg: number,
    length: number,
    width: number,
    color: string,
  ) => {
    const a = toCanvas(deg)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(a) * length, cy + Math.sin(a) * length)
    ctx.stroke()
  }

  drawHand(hourAngleDeg, r * 0.48, size * 0.018, '#1a1a1a')
  drawHand(minuteAngleDeg, r * 0.72, size * 0.01, '#333')

  ctx.fillStyle = '#111'
  ctx.beginPath()
  ctx.arc(cx, cy, size * 0.018, 0, Math.PI * 2)
  ctx.fill()

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.flipY = true
  texture.needsUpdate = true
  return texture
}

function structuredCloneContent(content: NoticeboardContent): NoticeboardContent {
  return {
    papers: content.papers.map((p) => ({ ...p })),
  }
}

function disposeMeshMaterial(mesh: Mesh): void {
  const material = mesh.material
  if (Array.isArray(material)) {
    material.forEach((m) => {
      const map = (m as MeshStandardMaterial).map
      map?.dispose()
      m.dispose()
    })
  } else if (material) {
    const map = (material as MeshStandardMaterial).map
    map?.dispose()
    material.dispose()
  }
}

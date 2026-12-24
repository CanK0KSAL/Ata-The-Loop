import {
  Color,
  DataTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Raycaster,
  Vector3,
  type Intersection,
} from 'three'
import type { AnomalyContext } from './AnomalyDefinition'
import { sampleRoute, type CorridorRoute } from './corridorRoute'

const dry = new Color(0x504839)
const wet = new Color(0x796f5b)
const strides = [0.69, 0.76, 0.72, 0.62, 0.78]
const soleWidth = 0.165
const soleLength = 0.35
const settleTime = 0.18

// A worn sole in damp dust. Break up both the outer edge and the chevrons so
// the impression reads as residue, even at grazing angles under a bright tube.
function makeTread(): DataTexture {
  const width = 64
  const height = 144
  const pixels = new Uint8Array(width * height * 4)
  let seed = 41
  for (let i = 0; i < width * height; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const grit = seed / 4294967296
    const x = ((i % width) + 0.5) / width * 2 - 1
    const y = (Math.floor(i / width) + 0.5) / height
    const toe = Math.hypot((x + 0.09 * y) / 0.83, (y - 0.68) / 0.29)
    const heel = Math.hypot((x - 0.06) / 0.69, (y - 0.19) / 0.155)
    const arch = Math.hypot((x - 0.42) / 0.28, (y - 0.41) / 0.22)
    // Broad patches of uneven pressure, with much finer broken moisture beads.
    const moisture = Math.sin(17 * x + 24 * y) * Math.sin(43 * y - 5 * x)
    const edge = Math.min(toe, heel, arch) + moisture * 0.06 + (grit - 0.5) * 0.13
    const rib = (y * 17 + Math.abs(x) * 1.4) % 1
    const groove = edge < 0.86 && (rib < 0.23 || Math.abs(x) < 0.045)
    const pressure = 1 - MathUtils.smoothstep(edge, 0.91, 1.14)
    const alpha = pressure * (groove ? 0.43 : 1) * (0.81 + grit * 0.19)
    const rim = MathUtils.smoothstep(edge, 0.73, 0.94)
    const bead = rib > 0.23 && rib < 0.34 ? 0.48 : 0
    const sheen = Math.round(255 * Math.max(rim, bead, 0.035) *
      (0.63 + 0.22 * moisture + 0.15 * grit))
    pixels.set([sheen, sheen, sheen, Math.round(255 * alpha)], i * 4)
  }
  const texture = new DataTexture(pixels, width, height)
  texture.generateMipmaps = true
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

/** A second gait, offset from the player's line. Only the last few steps stay wet. */
export class BehindYouTrail {
  readonly group = new Group()
  private readonly tread = makeTread()
  private readonly plane = new PlaneGeometry(soleWidth, soleLength)
  private readonly tangent = new Vector3()
  private readonly candidate = new Vector3()
  private readonly sample = new Vector3()
  private readonly projected = new Vector3()
  private readonly raycaster = new Raycaster()
  private readonly hits: Intersection[] = []
  private readonly marks = Array.from({ length: 8 }, () => {
    const material = new MeshBasicMaterial({
      map: this.tread, color: 0x090806, transparent: true, depthWrite: false,
    })
    const mesh = new Mesh(this.plane, material)
    mesh.renderOrder = 3
    mesh.visible = false
    this.group.add(mesh)
    return { mesh, age: Infinity, index: -1, fade: 0 }
  })
  private lastS: number | null = null
  private wait = 0
  private hesitation = 0
  private canAnswer = false
  private readonly offset: number
  private readonly delay: number
  steps = 0
  watched = false

  constructor(salt: number) {
    this.group.name = 'behind_you.trail'
    this.offset = salt % 2 ? -0.42 : 0.42
    this.delay = 0.52 + (salt % 7) * 0.073
  }

  /** Check the intended world pose without touching a still-visible pool slot. */
  private isStepVisible(ctx: AnomalyContext, angle: number): boolean {
    const camera = ctx.camera
    if (!camera) return false
    const { raycaster, hits } = this
    const { origin, direction } = raycaster.ray
    camera.getWorldPosition(origin)
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    // Centre and four corners must all clear the viewport and solid geometry.
    for (let i = 0; i < 5; i++) {
      const x = i === 0 ? 0 : (i & 1 ? 1 : -1) * soleWidth / 2
      const y = i === 0 ? 0 : (i <= 2 ? 1 : -1) * soleLength / 2
      const point = this.sample.copy(this.candidate)
      point.x += x * cos - y * sin
      point.z -= x * sin + y * cos
      const ndc = this.projected.copy(point).project(camera)
      if (ndc.z < -1 || ndc.z > 1 || Math.abs(ndc.x) > 0.92 || Math.abs(ndc.y) > 0.92) {
        return false
      }
      direction.subVectors(point, origin)
      raycaster.far = direction.length() - 0.015
      direction.normalize()
      hits.length = 0
      raycaster.intersectObjects(ctx.floor.collisionMeshes, false, hits)
      if (hits.length) return false
      for (const door of ctx.doors) {
        raycaster.intersectObject(door.build.doorCollider, false, hits)
        if (hits.length) return false
      }
    }
    return true
  }

  update(
    ctx: AnomalyContext,
    route: CorridorRoute, s: number, direction: number, dt: number,
    advancing: boolean, lookingBack: boolean, inCorridor: boolean,
    onStep?: (position: Vector3) => void,
  ): void {
    for (const mark of this.marks) {
      if (!mark.mesh.visible) continue
      mark.age += dt
      const drying = MathUtils.smoothstep(mark.age, 0.38, 5)
      mark.mesh.material.color.lerpColors(wet, dry, drying)
      // Only superseded tracks fade out. Even after a long stop, replacing
      // one of the last three leaves a gradual fade instead of a hard cut.
      if (this.steps - mark.index > 3 && mark.age > 3.5) mark.fade += dt
      mark.mesh.material.opacity = MathUtils.smoothstep(mark.age, 0, 0.16) *
        (1 - 0.12 * drying) * (1 - MathUtils.smoothstep(mark.fade, 0, 4.5))
      mark.mesh.visible = mark.fade < 4.5
    }

    this.watched = lookingBack
    if (!inCorridor) {
      this.canAnswer = false
      this.hesitation = 0
      return
    }
    // One foot was already in the air. Holding the stare never buys a second step.
    if (lookingBack && this.canAnswer) {
      this.hesitation += dt
      if (this.hesitation < this.delay - settleTime) return
    } else {
      this.hesitation = 0
      if (!advancing || lookingBack) return
      this.wait -= dt
      if (this.wait > 0) return
    }

    const stride = strides[this.steps % strides.length]!
    // At 1.7 m eye height and 75° vertical FOV, the nearest visible floor
    // is 2.22 m away. Leave room for one full stride and the toe.
    const gap = Math.max(3.6, 4.35 - this.steps * 0.14)
    const target = s - direction * gap
    const next = this.lastS === null ? target : this.lastS + direction * stride
    // After a long stare or detour, let it reappear out of sight, never teleport
    // a print down a corridor the player is watching.
    const at = !lookingBack && direction * (target - next) > 2 ? target : next
    if (at < 0.8 || at > route.totalLength - 0.8 ||
        direction * (s - at) < (lookingBack ? 2.2 : gap) - 1e-6) return

    const foot = this.steps % 2 ? 1 : -1
    const lane = this.offset + foot * 0.105
    const mark = this.marks[this.steps % this.marks.length]!
    const { mesh } = mark
    const axis = this.tangent
    sampleRoute(route, at, this.candidate, axis)
    let nearest = Infinity
    for (const corner of route.points) nearest = Math.min(nearest, corner.distanceTo(this.candidate))
    const inset = lane * MathUtils.smoothstep(nearest, 0, 1.5)
    this.candidate.x -= axis.z * inset
    this.candidate.z += axis.x * inset
    this.candidate.y = 0.016
    const angle = Math.atan2(-axis.x * direction, -axis.z * direction) - foot * 0.08
    if (lookingBack) {
      if (!this.isStepVisible(ctx, angle)) {
        // Keep the anticipation, but require a short clear view before landing.
        this.hesitation = this.delay - settleTime
        return
      }
      if (this.hesitation < this.delay) return
    }
    mesh.position.copy(this.candidate)
    mesh.rotation.set(-Math.PI / 2, 0, angle)
    mesh.scale.x = foot
    mesh.visible = true
    mesh.material.opacity = 0
    mark.age = 0
    mark.index = this.steps
    mark.fade = 0
    this.lastS = at
    this.steps++
    this.wait = this.steps % 5 === 0 ? 0.46 : 0.18
    this.canAnswer = !lookingBack
    onStep?.(mesh.position.clone())
  }

  dispose(): void {
    this.group.removeFromParent()
    for (const mark of this.marks) mark.mesh.material.dispose()
    this.plane.dispose()
    this.tread.dispose()
  }
}

import { MathUtils, Raycaster, Vector3 } from 'three'
import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import type { DoorController, DoorSnapshot } from '../../world/interaction/DoorController'
import type { AnomalyContext } from './AnomalyDefinition'
import { buildCorridorRoute, projectOntoCorridorRoute } from './corridorRoute'
import { evaluateObservation } from '../observation/ObservationQuery'

export const ALL_OPEN_ID = 'theyre_all_open'
const classroom = 'classroom.door.main'
const last = 'classroom.second.door.main'
const records = ['room.locked.01.door', 'room.locked.02.door', 'room.locked.03.door']
const ids = [...records, classroom, last]

type Cue = 'door_drift' | 'door_hesitation' | 'door_slam' | 'door_impact' | 'final_door_closure'
export type DoorCueHook = (cue: Cue, doorId: string, position: Vector3) => void
type Beat = 'PASS' | 'WATCH' | 'LAST' | 'COMPLETE'
type Phase = 'WAIT' | 'DRIFT' | 'HOLD' | 'SLAM' | 'DONE'
interface Leaf {
  id: string
  door: DoorController
  saved: DoorSnapshot
  s: number
  angle: number
}

function participants(ctx: AnomalyContext): DoorController[] {
  const doors: DoorController[] = []
  for (const id of ids) {
    const door = ctx.doors.find((d) => d.build.entityId === id)
    if (!door || !door.canStageOpen(ctx.player) ||
        ctx.floor.entities.get(id) !== door.build.doorLeaf) return []
    doors.push(door)
  }
  return doors
}

export function canApplyAllOpen(ctx: AnomalyContext): boolean {
  return participants(ctx).length === ids.length
}

const active = new WeakMap<UniversityFloorBuild, OpenDoors>()

export function getAllOpen(floor: UniversityFloorBuild): OpenDoors | undefined {
  return active.get(floor)
}

export function restoreAllOpen(floor: UniversityFloorBuild): void {
  const run = active.get(floor)
  if (!run) return
  active.delete(floor)
  run.onCue = null
  for (const leaf of run.leaves) leaf.door.restoreSnapshot(leaf.saved, run.player)
}

export function applyAllOpen(ctx: AnomalyContext): void {
  const doors = participants(ctx)
  if (doors.length !== ids.length || active.has(ctx.floor)) throw new Error('Door unavailable')
  const run = new OpenDoors(ctx, doors)
  try {
    for (const leaf of run.leaves) {
      if (!leaf.door.sweepClear(ctx.player, leaf.angle)) throw new Error('Occupied swing')
      leaf.door.directPose(leaf.angle)
    }
    active.set(ctx.floor, run)
  } catch (error) {
    for (const leaf of run.leaves) leaf.door.restoreSnapshot(leaf.saved, ctx.player)
    throw error
  }
}

/** One clock and one moving leaf. No callbacks survive an observation attempt. */
class OpenDoors {
  readonly leaves: Leaf[]
  readonly player: AnomalyContext['player']
  readonly entry: 'A' | 'B'
  readonly first: Leaf
  readonly evidence: Leaf
  readonly final: Leaf
  private readonly route
  private readonly raycaster = new Raycaster()
  private readonly point = new Vector3()
  private readonly delay: number
  private readonly drift: number
  private readonly hold: number
  private readonly rush: number
  private readonly inspect: number
  private lastS: number
  private travel = 0
  private elapsed = 0
  private seen = 0
  private afterPass = 0
  private retry = 0
  private failures = 0
  private startAngle = 0
  private candidate?: Leaf
  target?: Leaf
  beat: Beat = 'PASS'
  phase: Phase = 'WAIT'
  onCue: DoorCueHook | null = null

  constructor(ctx: AnomalyContext, doors: DoorController[]) {
    this.player = ctx.player
    this.entry = ctx.entrySide ?? 'A'
    this.route = buildCorridorRoute(ctx.floor.config)
    const feet = ctx.player.getFeetPosition()
    this.lastS = projectOntoCorridorRoute(this.route, feet.x, feet.z).s
    let seed = (ctx.selectionSalt ?? 0) ^ 0x37ad9c
    const roll = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    const angles = [65 + roll() * 14, 35 + roll() * 12, 57 + roll() * 21,
      82 + roll() * 7, 85 + roll() * 5]
    this.leaves = doors.map((door, i) => {
      const { x, z } = door.build.group.getWorldPosition(this.point)
      return {
        door, id: door.build.entityId, saved: door.snapshot(),
        angle: door.getOpenAngle() * angles[i]! / 90,
        s: projectOntoCorridorRoute(this.route, x, z).s,
      }
    })
    // Pass the first records cupboard on this approach. Keep the centre
    // cupboard as evidence and reserve ATA-206 for the last closure.
    const archives = this.leaves.filter(l => records.includes(l.id)).sort((a, b) => a.s - b.s)
    this.first = this.entry === 'A' ? archives[0] : archives[2]
    this.evidence = archives[1]
    const final = this.leaves.find(l => l.id === last)!
    this.final = final
    this.delay = 0.38 + roll() * 0.56
    this.inspect = 0.16 + roll() * 0.24
    this.drift = 1.15 + roll() * 0.81
    this.hold = 0.36 + roll() * 0.52
    this.rush = 0.31 + roll() * 0.16
  }

  private emit(cue: Cue, leaf: Leaf): void {
    if (this.onCue) this.onCue(cue, leaf.id, leaf.door.build.doorLeaf.getWorldPosition(new Vector3()))
  }

  private visible(ctx: AnomalyContext, leaf: Leaf): boolean {
    const camera = ctx.camera
    if (!camera || !leaf.door.isDirected()) return false
    const { doorLeaf, width } = leaf.door.build
    const point = doorLeaf.localToWorld(this.point.set(width * 0.26, 0.15, 0))
    camera.updateWorldMatrix(true, false)
    const ndc = point.clone().project(camera)
    if (ndc.z < -1 || ndc.z > 1 || Math.abs(ndc.x) > 0.91 || Math.abs(ndc.y) > 0.9) return false
    const observed = evaluateObservation(camera, [point], {
      raycaster: this.raycaster, occluders: ctx.floor.collisionMeshes,
    })
    return observed.confidentlyVisible && observed.distance < 10 &&
      !this.leaves.some((other) => other !== leaf &&
        this.raycaster.intersectObject(other.door.build.doorCollider, false).length > 0)
  }

  private advance(): void {
    this.beat = this.beat === 'PASS' ? 'WATCH' : this.beat === 'WATCH' ? 'LAST' : 'COMPLETE'
    this.phase = this.beat === 'COMPLETE' ? 'DONE' : 'WAIT'
    this.elapsed = this.seen = this.failures = this.retry = 0
    this.target = this.candidate = undefined
  }

  private wait(ctx: AnomalyContext, s: number, dt: number): void {
    const sign = this.entry === 'A' ? 1 : -1
    if (this.beat === 'PASS') {
      if (this.travel < 1.6 || this.elapsed < 1.2 || sign * (s - this.first.s) < 0.85) return
      this.afterPass += dt
      if (this.afterPass < this.delay) return
      this.target = this.first
    } else if (this.beat === 'WATCH') {
      // The door just inspected stays put. Let a different leaf, in sight
      // beyond it, begin to drift. Never spend the watched beat off camera.
      if (this.elapsed < 0.46) return
      const visible = this.leaves.filter((leaf) => leaf !== this.first &&
        leaf !== this.evidence && leaf !== this.final && this.visible(ctx, leaf))
      const next = visible.sort((a, b) => Math.abs(a.s - s) - Math.abs(b.s - s))[0]
      if (next !== this.candidate) this.seen = 0
      this.candidate = next
      if (!next) {
        if (this.elapsed > 6 && sign * (s - this.final.s) > 1) this.advance()
        return
      }
      this.seen += dt
      if (this.seen < this.inspect) return
      this.target = next
    } else {
      if (this.elapsed < 1.2 + this.hold) return
      const passed = sign * (s - this.final.s) > 0.8
      if (!passed && !this.visible(ctx, this.final)) return
      this.target = this.final
    }
    this.elapsed = 0
  }

  update(ctx: AnomalyContext, delta: number): void {
    if (this.beat === 'COMPLETE' || delta <= 0) return
    const dt = Math.min(delta, 0.1)
    const feet = this.player.getFeetPosition(this.point)
    const { s, inCorridor } = projectOntoCorridorRoute(this.route, feet.x, feet.z)
    const forward = (s - this.lastS) * (this.entry === 'A' ? 1 : -1)
    this.lastS = s
    if (!this.target) {
      if (!inCorridor || Math.abs(feet.y) > 0.45) return
      this.travel += MathUtils.clamp(forward, 0, 0.5)
      this.elapsed += dt
      this.wait(ctx, s, dt)
      return
    }
    const leaf = this.target
    const door = leaf.door
    if (!door.isDirected()) return this.advance()
    if (this.retry > 0) {
      this.retry -= dt
      return
    }
    // Reserve the entire remaining arc, then recheck on every moving frame.
    // A player entering it wins. Two delayed retries, then retire this beat.
    if (!door.sweepClear(this.player, 0)) {
      if (++this.failures > 2) {
        door.directPose(door.getAngle())
        this.advance()
      } else {
        this.retry = 0.72
      }
      return
    }
    if (this.phase === 'WAIT') {
      if (this.beat === 'WATCH' && !this.visible(ctx, leaf)) {
        this.target = this.candidate = undefined
        this.seen = 0
        return
      }
      this.phase = this.beat === 'PASS' ? 'SLAM' : 'DRIFT'
      this.startAngle = door.getAngle()
      this.emit(this.phase === 'SLAM' ? 'door_slam' : 'door_drift', leaf)
    }
    this.elapsed += dt
    const final = this.beat === 'LAST'
    if (this.phase === 'DRIFT') {
      const t = Math.min(1, this.elapsed / (final ? 0.78 : this.drift))
      const fraction = MathUtils.smoothstep(t, 0, 1) * (final ? 0.095 : 0.44)
      door.directPose(this.startAngle * (1 - fraction), true)
      if (t >= 1) {
        this.phase = 'HOLD'
        this.elapsed = 0
        this.emit('door_hesitation', leaf)
      }
    } else if (this.phase === 'HOLD') {
      if (this.elapsed < this.hold + (final ? 0.95 : 0)) return
      this.phase = 'SLAM'
      this.startAngle = door.getAngle()
      this.elapsed = 0
      this.emit('door_slam', leaf)
    } else {
      const duration = this.rush * (this.beat === 'PASS' ? 1.42 : final ? 1 : 0.82)
      const t = Math.min(1, this.elapsed / duration)
      door.directPose(this.startAngle * (1 - t * t), t < 1)
      if (t >= 1) {
        this.emit(final ? 'final_door_closure' : 'door_impact', leaf)
        this.advance()
      }
    }
  }

  diagnostics(): string {
    const closed = this.leaves.filter((l) => l.door.isClosed()).length
    const moving = this.leaves.filter((l) => l.door.isAnimating()).length
    const pending = this.target ?? this.candidate ??
      (this.beat === 'PASS' ? this.first : this.beat === 'LAST' ? this.final : null)
    return [
      `ENTRY ${this.entry} | ${this.beat} / ${this.phase}`,
      this.leaves.map((l) => l.id).join(', '),
      `CLOSED ${closed} / OPEN ${this.leaves.length - closed - moving} / MOVING ${moving}`,
      `PENDING ${pending?.id ?? '—'} | BLOCKED ${this.retry > 0 ? 'yes' : 'no'}`,
      `EVIDENCE ${this.evidence.id} ${Math.round(Math.abs(MathUtils.radToDeg(this.evidence.door.getAngle())))}°`,
    ].join('\n')
  }
}

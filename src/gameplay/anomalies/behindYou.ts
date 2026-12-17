/** A sag ahead, a failure behind, and another gait in the dust. */
import { BehindYouTrail } from './behindYouTrail'
import {
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PointLight,
  Vector3,
  type Light,
} from 'three'
import type { AnomalyContext } from './AnomalyDefinition'
import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import type { PlayerCollider } from '../../physics/PlayerCollider'
import type { StairSide } from '../loop/LoopConfig'
import {
  buildCorridorRoute,
  clampRouteS,
  projectOntoCorridorRoute,
  type CorridorRoute,
} from './corridorRoute'

export const BEHIND_YOU_ID = 'behind_you'
export const BEHIND_YOU_MIN_DECAY = 0.34

export type BehindYouPhase =
  | 'WAITING'
  | 'ARMED'
  | 'FOLLOWING'
  | 'STOPPED'
  | 'COMPLETE'
  | 'CANCELLED'

export type BehindYouEventKind = 'warning' | 'power_loss' | 'failing'

/** Metres of valid forward corridor travel before the first reactive event. */
export const BEHIND_YOU_ARM_DISTANCE = 1.25
/** Fixture must be this far behind the player before it is eligible. */
export const BEHIND_YOU_TRAIL_DISTANCE = 1.4
/** Minimum forward metres between authored events. */
export const BEHIND_YOU_EVENT_MOVE_GAP = 2.2
/** Minimum seconds between authored events. */
export const BEHIND_YOU_EVENT_TIME_GAP = 0.85
/** Minimum longitudinal speed (m/s), independent of render rate. */
export const BEHIND_YOU_MOVE_EPSILON = 0.05
const RETREAT_METRES = 0.42

/** Warning: total duration (dim + hesitation + recover). */
export const BEHIND_YOU_WARNING_SECONDS = 0.75
export const BEHIND_YOU_WARNING_DIP = 0.22
/** Power-loss transition duration before staying off. */
export const BEHIND_YOU_POWER_LOSS_SECONDS = 0.28
/** Failing transition duration before weak settle. */
export const BEHIND_YOU_FAILING_SECONDS = 0.32
/** Final failing intensity as a fraction of environmental baseline. */
export const BEHIND_YOU_FAILING_SETTLE = 0.32
/** Soften choreography when applied decay exceeds this. */
export const BEHIND_YOU_SOFT_DECAY = 0.72

const USERDATA_KEY = '_behindYou'
const CORRIDOR_LIGHT_COUNT = 10

export type BehindYouAudioHooks = {
  onFootfall?: (worldPosition: Vector3) => void
  onArmed?: () => void
  /** Fluorescent warning flicker (recovers). */
  onFluorescentWarning?: (fixtureId: string, worldPosition: Vector3) => void
  /** Full electrical power loss. */
  onFixturePowerLoss?: (fixtureId: string, worldPosition: Vector3) => void
  /** Weak failing fluorescent settle. */
  onFailingFluorescent?: (fixtureId: string, worldPosition: Vector3) => void
  onSequenceComplete?: () => void
}

export interface CorridorFixtureInfo {
  id: string
  index: number
  groupId: 'light.corridor' | 'light.corridor.secondary'
  secondary: boolean
  position: Vector3
  routeS: number
  light: PointLight
  fixture: Object3D
  glowMesh: Mesh | null
  /** True when baseline (profile × atmosphere, no anomaly) would illuminate. */
  baselineLit: boolean
  protectedNav: boolean
}

interface GlowVisualSnapshot {
  mesh: Mesh
  originalMaterial: MeshStandardMaterial
  cloneMaterial: MeshStandardMaterial
}

interface PendingEvent {
  kind: BehindYouEventKind
  lead: CorridorFixtureInfo | null
  leadTime: number
  fixtureId: string
  elapsed: number
  duration: number
}

interface BehindYouRuntime {
  phase: BehindYouPhase
  route: CorridorRoute
  trail: BehindYouTrail
  salt: number
  previousOverrides: Map<PointLight, number | null>
  fixtures: CorridorFixtureInfo[]
  initialEvidenceIds: string[]
  /** Fixtures fully off (initial evidence + at most one reactive power-loss). */
  extinguishedIds: string[]
  /** Fixtures settled at weak failing intensity. */
  failingIds: string[]
  /** Fixtures that completed a recovered warning. */
  warnedIds: string[]
  protectedIds: string[]
  eventPlan: BehindYouEventKind[]
  eventsCompleted: number
  usedEventFixtureIds: string[]
  glowVisuals: Map<string, GlowVisualSnapshot>
  entrySide: StairSide
  furthestForwardS: number
  armedDistance: number
  distanceSinceEvent: number
  eventCooldown: number
  pending: PendingEvent | null
  lastFeetX: number
  lastFeetZ: number
  lastRouteS: number
  turnAnchorS: number
  horizontalSpeed: number
  validCorridorMovement: boolean
  returningTowardEntry: boolean
  softMode: boolean
  cancelled: boolean
  audioHooks: BehindYouAudioHooks | null
}

export interface BehindYouDiagnostics {
  anomalyId: string
  phase: BehindYouPhase | '—'
  entrySide: StairSide | '—'
  routeS: number
  furthestForwardS: number
  horizontalSpeed: number
  validCorridorMovement: boolean
  baselineUsable: number
  softMode: boolean
  eventPlan: string
  eventsCompleted: number
  initialEvidenceIds: string[]
  extinguishedIds: string[]
  failingIds: string[]
  warnedIds: string[]
  nextEvent: string | '—'
  nextEligible: string | '—'
  protectedIds: string[]
  pending: string | '—'
  steps: number
  watched: boolean
  overrideCount: number
}

const scratchFeet = new Vector3()
const scratchLook = new Vector3()
const scratchPos = new Vector3()

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function corridorFixtureIds(): string[] {
  return Array.from(
    { length: CORRIDOR_LIGHT_COUNT },
    (_, i) => `corridor.light.${pad(i + 1)}`,
  )
}

function findGlowMesh(
  fixture: Object3D,
  sharedGlow: MeshStandardMaterial,
): Mesh | null {
  let found: Mesh | null = null
  fixture.traverse((obj) => {
    if (found) {
      return
    }
    const mesh = obj as Mesh
    if (!mesh.isMesh) {
      return
    }
    if (mesh.material === sharedGlow) {
      found = mesh
    }
  })
  return found
}

function computeBaselineLit(
  floor: UniversityFloorBuild,
  light: Light,
  groupId: string,
): boolean {
  const entry = floor.lights.getEntryForLight(light)
  if (!entry || !entry.enabled) {
    return false
  }
  const profile = floor.lights.getProfile()
  if (profile.disabledGroups.includes(groupId)) {
    return false
  }
  const scale = profile.groupScales[groupId] ?? 1
  if (scale <= 0.001) {
    return false
  }
  const global = floor.lights.getGlobalIntensityScale()
  const secondaryBias = groupId.includes('secondary')
    ? Math.min(1, global * 0.92)
    : global
  return entry.baseIntensity * scale * secondaryBias > 0.05
}

export function listCorridorFixtures(
  floor: UniversityFloorBuild,
): CorridorFixtureInfo[] {
  const route = buildCorridorRoute(floor.config)
  const sharedGlow = floor.materials.fixtureGlow
  const out: CorridorFixtureInfo[] = []

  for (let i = 0; i < CORRIDOR_LIGHT_COUNT; i += 1) {
    const id = `corridor.light.${pad(i + 1)}`
    const fixture = floor.entities.get(id)
    const lightObj = floor.lights.findLightByName(`${id}.point`)
    if (!fixture || !(lightObj instanceof PointLight)) {
      continue
    }
    const entry = floor.lights.getEntryForLight(lightObj)
    const groupId = (entry?.groupId ?? 'light.corridor') as
      | 'light.corridor'
      | 'light.corridor.secondary'
    const secondary = groupId === 'light.corridor.secondary'
    const position = new Vector3()
    fixture.getWorldPosition(position)
    // The secondary beyond the B stair projects onto the endpoint.
    // It isn't a pool in the walkable corridor.
    position.y = 0
    const proj = projectOntoCorridorRoute(route, position.x, position.z)
    const protectedNav = i === 0 || i === CORRIDOR_LIGHT_COUNT - 1
    out.push({
      id,
      index: i,
      groupId,
      secondary,
      position,
      routeS: proj.s,
      light: lightObj,
      fixture,
      glowMesh: findGlowMesh(fixture, sharedGlow),
      baselineLit: proj.inCorridor && computeBaselineLit(floor, lightObj, groupId),
      protectedNav,
    })
  }

  out.sort((a, b) => a.routeS - b.routeS)
  return out
}

export function canApplyBehindYou(ctx: AnomalyContext): boolean {
  const fixtures = listCorridorFixtures(ctx.floor)
  if (fixtures.length < 8) {
    return false
  }
  const usable = fixtures.filter((f) => f.baselineLit && !f.protectedNav)
  return usable.length >= 3
}

export function isBehindYouEligible(ctx: AnomalyContext): boolean {
  if (!canApplyBehindYou(ctx)) {
    return false
  }
  const decay = ctx.floor.materials.getDecay()
  return decay >= BEHIND_YOU_MIN_DECAY && decay <= 1.0
}

/** Start with one dead primary in the middle of the long hall. */
function pickInitialEvidence(fixtures: CorridorFixtureInfo[], side: StairSide): string | null {
  // Use the middle of the long hall, biased away from the arrival. The median
  // fixture by count sits at the bend because the B landing is densely lit.
  const straight = fixtures.filter((fx) => fx.position.z === fixtures[0]!.position.z)
  const mid = MathUtils.lerp(
    straight[0]!.routeS, straight.at(-1)!.routeS, side === 'A' ? 0.62 : 0.48,
  )
  const candidates = fixtures
    .filter((f) => f.baselineLit && !f.protectedNav && !f.secondary)
    .sort((a, b) => Math.abs(a.routeS - mid) - Math.abs(b.routeS - mid))
  return candidates[0]?.id ?? null
}

function shouldUseSoftMode(
  floor: UniversityFloorBuild,
  fixtures: CorridorFixtureInfo[],
): boolean {
  const decay = floor.materials.getDecay()
  const usable = fixtures.filter((f) => f.baselineLit && !f.protectedNav).length
  const nightmare = floor.lights.getProfile().id === 'NIGHTMARE'
  return decay >= BEHIND_YOU_SOFT_DECAY || usable < 5 || nightmare
}

/** Authored event order — soft baselines skip the full power-loss. */
export function buildBehindYouEventPlan(softMode: boolean): BehindYouEventKind[] {
  if (softMode) {
    return ['warning', 'failing']
  }
  return ['warning', 'power_loss', 'failing']
}

function ensureGlowClone(
  runtime: BehindYouRuntime,
  fixture: CorridorFixtureInfo,
): GlowVisualSnapshot | null {
  if (!fixture.glowMesh) {
    return null
  }
  let visual = runtime.glowVisuals.get(fixture.id)
  if (!visual) {
    const original = fixture.glowMesh.material as MeshStandardMaterial
    const clone = original.clone()
    fixture.glowMesh.material = clone
    visual = {
      mesh: fixture.glowMesh,
      originalMaterial: original,
      cloneMaterial: clone,
    }
    runtime.glowVisuals.set(fixture.id, visual)
  }
  return visual
}

function applyGlowMul(visual: GlowVisualSnapshot, litMul: number): void {
  const keep = Math.min(1, Math.max(0, litMul))
  const { cloneMaterial: tube, originalMaterial: base } = visual
  tube.color.copy(base.color).multiplyScalar(0.08 + keep * 0.92)
  tube.emissive.copy(base.emissive)
  tube.emissiveIntensity = base.emissiveIntensity * keep * keep
}

function setFixtureLit(
  ctx: AnomalyContext,
  runtime: BehindYouRuntime,
  fixture: CorridorFixtureInfo,
  litMul: number,
): void {
  const lights = ctx.floor.lights
  if (!runtime.previousOverrides.has(fixture.light)) {
    runtime.previousOverrides.set(fixture.light, lights.getFixtureOverride(fixture.light))
  }
  lights.setFixtureOverride(fixture.light, litMul * (runtime.previousOverrides.get(fixture.light) ?? 1))
  const visual = ensureGlowClone(runtime, fixture)
  if (visual) {
    applyGlowMul(visual, litMul)
  }
}

function clearFixtureOverride(
  ctx: AnomalyContext,
  runtime: BehindYouRuntime,
  fixture: CorridorFixtureInfo,
): void {
  ctx.floor.lights.setFixtureOverride(fixture.light, runtime.previousOverrides.get(fixture.light) ?? null)
  runtime.previousOverrides.delete(fixture.light)
  const visual = runtime.glowVisuals.get(fixture.id)
  if (visual) {
    visual.mesh.material = visual.originalMaterial
    visual.cloneMaterial.dispose()
    runtime.glowVisuals.delete(fixture.id)
  }
}

function emitPositional(
  fixture: CorridorFixtureInfo,
  hook?: (fixtureId: string, worldPosition: Vector3) => void,
): void {
  if (!hook) {
    return
  }
  fixture.fixture.getWorldPosition(scratchPos)
  hook(fixture.id, scratchPos.clone())
}

function extinguishImmediate(
  ctx: AnomalyContext,
  runtime: BehindYouRuntime,
  fixture: CorridorFixtureInfo,
  emitPowerLoss: boolean,
): void {
  setFixtureLit(ctx, runtime, fixture, 0)
  if (!runtime.extinguishedIds.includes(fixture.id)) {
    runtime.extinguishedIds.push(fixture.id)
  }
  if (emitPowerLoss) {
    emitPositional(fixture, runtime.audioHooks?.onFixturePowerLoss)
  }
}

/**
 * Sample intensity for in-flight authored transitions (no strobing).
 * Returns override multiplier in [0, 1].
 */
export function sampleEventIntensity(
  kind: BehindYouEventKind,
  t: number,
): number {
  const u = Math.min(1, Math.max(0, t))
  if (kind === 'warning') {
    // Dim → brief hold → recover to baseline.
    if (u < 0.33) {
      const p = u / 0.33
      return 1 - p * (1 - BEHIND_YOU_WARNING_DIP)
    }
    if (u < 0.55) {
      return BEHIND_YOU_WARNING_DIP
    }
    const p = (u - 0.55) / 0.45
    return BEHIND_YOU_WARNING_DIP + p * (1 - BEHIND_YOU_WARNING_DIP)
  }
  if (kind === 'power_loss') {
    // Staggered descent: 1 → 0.45 → 0.18 → 0 (not full-bright flashes).
    if (u < 0.35) {
      return 1 - (u / 0.35) * 0.55
    }
    if (u < 0.7) {
      return 0.45 - ((u - 0.35) / 0.35) * 0.27
    }
    return Math.max(0, 0.18 * (1 - (u - 0.7) / 0.3))
  }
  // Failing: dip then settle weak.
  if (u < 0.55) {
    const p = u / 0.55
    return 1 - p * (1 - 0.18)
  }
  const p = (u - 0.55) / 0.45
  return 0.18 + p * (BEHIND_YOU_FAILING_SETTLE - 0.18)
}

function eventDuration(kind: BehindYouEventKind): number {
  if (kind === 'warning') {
    return BEHIND_YOU_WARNING_SECONDS
  }
  if (kind === 'power_loss') {
    return BEHIND_YOU_POWER_LOSS_SECONDS
  }
  return BEHIND_YOU_FAILING_SECONDS
}

export function getBehindYouRuntime(
  floor: UniversityFloorBuild,
): BehindYouRuntime | null {
  return (floor.group.userData[USERDATA_KEY] as BehindYouRuntime | undefined) ?? null
}

export function applyBehindYou(
  ctx: AnomalyContext,
  entrySide: StairSide | null = 'A',
): boolean {
  if (getBehindYouRuntime(ctx.floor)) {
    restoreBehindYou(ctx)
  }
  if (!canApplyBehindYou(ctx)) {
    return false
  }

  const route = buildCorridorRoute(ctx.floor.config)
  const fixtures = listCorridorFixtures(ctx.floor)
  const side: StairSide = entrySide === 'B' ? 'B' : 'A'
  const initialId = pickInitialEvidence(fixtures, side)
  if (!initialId) {
    return false
  }

  const softMode = shouldUseSoftMode(ctx.floor, fixtures)
  const eventPlan = buildBehindYouEventPlan(softMode)
  const protectedIds = fixtures.filter((f) => f.protectedNav).map((f) => f.id)
  const feet = ctx.player.getFeetPosition(scratchFeet)
  const proj = projectOntoCorridorRoute(route, feet.x, feet.z)

  const salt = ctx.selectionSalt ?? 0
  const runtime: BehindYouRuntime = {
    salt,
    trail: new BehindYouTrail(salt),
    previousOverrides: new Map(),
    phase: 'WAITING',
    route,
    fixtures,
    initialEvidenceIds: [initialId],
    extinguishedIds: [],
    failingIds: [],
    warnedIds: [],
    protectedIds,
    eventPlan,
    eventsCompleted: 0,
    usedEventFixtureIds: [],
    glowVisuals: new Map(),
    entrySide: side,
    furthestForwardS: proj.s,
    armedDistance: 0,
    distanceSinceEvent: 0,
    eventCooldown: 0,
    pending: null,
    lastFeetX: feet.x,
    lastFeetZ: feet.z,
    lastRouteS: proj.s,
    turnAnchorS: proj.s,
    horizontalSpeed: 0,
    validCorridorMovement: false,
    returningTowardEntry: false,
    softMode,
    cancelled: false,
    audioHooks: null,
  }

  try {
    const fx = fixtures.find((f) => f.id === initialId)
    if (!fx) {
      return false
    }
    ctx.floor.group.userData[USERDATA_KEY] = runtime
    ctx.floor.group.add(runtime.trail.group)
    extinguishImmediate(ctx, runtime, fx, false)
    runtime.phase = 'ARMED'
    return true
  } catch {
    restoreBehindYou(ctx)
    return false
  }
}

function restoreGlowVisuals(runtime: BehindYouRuntime): void {
  for (const visual of runtime.glowVisuals.values()) {
    visual.mesh.material = visual.originalMaterial
    visual.cloneMaterial.dispose()
  }
  runtime.glowVisuals.clear()
}

export function restoreBehindYou(ctx: AnomalyContext): void {
  const runtime = getBehindYouRuntime(ctx.floor)
  if (!runtime) return
  cancelBehindYouEncounter(ctx.floor)
  delete ctx.floor.group.userData[USERDATA_KEY]
}

export function cancelBehindYouEncounter(floor: UniversityFloorBuild): void {
  const runtime = getBehindYouRuntime(floor)
  if (!runtime || runtime.cancelled) return
  runtime.phase = 'CANCELLED'
  runtime.cancelled = true
  runtime.pending = null
  runtime.audioHooks = null
  runtime.trail.dispose()
  restoreGlowVisuals(runtime)
  for (const [light, previous] of runtime.previousOverrides) {
    floor.lights.setFixtureOverride(light, previous)
  }
  runtime.previousOverrides.clear()
}

export function setBehindYouAudioHooks(
  floor: UniversityFloorBuild,
  hooks: BehindYouAudioHooks | null,
): void {
  const runtime = getBehindYouRuntime(floor)
  if (runtime) {
    runtime.audioHooks = hooks
  }
}

function forwardDelta(
  entrySide: StairSide,
  prevS: number,
  nextS: number,
): number {
  return entrySide === 'A' ? nextS - prevS : prevS - nextS
}

function isBehindPlayer(
  entrySide: StairSide,
  fixtureS: number,
  playerS: number,
  trail: number,
): boolean {
  if (entrySide === 'A') {
    return fixtureS < playerS - trail
  }
  return fixtureS > playerS + trail
}

function isFixtureConsumed(
  runtime: BehindYouRuntime,
  id: string,
): boolean {
  return (
    runtime.initialEvidenceIds.includes(id) ||
    runtime.usedEventFixtureIds.includes(id) ||
    runtime.extinguishedIds.includes(id) ||
    runtime.failingIds.includes(id)
  )
}

function nextEligibleFixture(
  runtime: BehindYouRuntime,
  playerS: number,
): CorridorFixtureInfo | null {
  let best: CorridorFixtureInfo | null = null
  for (const fx of runtime.fixtures) {
    if (fx.protectedNav || !fx.baselineLit) {
      continue
    }
    if (isFixtureConsumed(runtime, fx.id)) {
      continue
    }
    if (
      !isBehindPlayer(
        runtime.entrySide,
        fx.routeS,
        playerS,
        BEHIND_YOU_TRAIL_DISTANCE,
      )
    ) {
      continue
    }
    // Keep the bend navigable from either landing.
    if (runtime.eventPlan[runtime.eventsCompleted] === 'power_loss' &&
        Math.abs(fx.routeS - runtime.route.segmentLengths[0]!) < 2) continue
    // Never collapse consecutive pools. Leave a working tube between losses.
    if (runtime.eventsCompleted > 0 && runtime.fixtures.some((dark) =>
      runtime.extinguishedIds.includes(dark.id) && Math.abs(fx.routeS - dark.routeS) < 4
    )) continue
    if (!best) {
      best = fx
      continue
    }
    if (runtime.entrySide === 'A') {
      if (fx.routeS > best.routeS) {
        best = fx
      }
    } else if (fx.routeS < best.routeS) {
      best = fx
    }
  }
  return best
}

function completePendingEvent(
  ctx: AnomalyContext,
  runtime: BehindYouRuntime,
  fixture: CorridorFixtureInfo,
  kind: BehindYouEventKind,
): void {
  if (kind === 'warning') {
    clearFixtureOverride(ctx, runtime, fixture)
    if (!runtime.warnedIds.includes(fixture.id)) {
      runtime.warnedIds.push(fixture.id)
    }
    emitPositional(fixture, runtime.audioHooks?.onFluorescentWarning)
  } else if (kind === 'power_loss') {
    extinguishImmediate(ctx, runtime, fixture, true)
  } else {
    setFixtureLit(ctx, runtime, fixture, runtime.softMode ? 0.72 : BEHIND_YOU_FAILING_SETTLE)
    if (!runtime.failingIds.includes(fixture.id)) {
      runtime.failingIds.push(fixture.id)
    }
    emitPositional(fixture, runtime.audioHooks?.onFailingFluorescent)
  }

  if (!runtime.usedEventFixtureIds.includes(fixture.id)) {
    runtime.usedEventFixtureIds.push(fixture.id)
  }
  runtime.eventsCompleted += 1
  runtime.distanceSinceEvent = 0
  runtime.eventCooldown = BEHIND_YOU_EVENT_TIME_GAP
  runtime.pending = null

  if (runtime.eventsCompleted >= runtime.eventPlan.length) {
    runtime.phase = 'COMPLETE'
    runtime.audioHooks?.onSequenceComplete?.()
  }
}

function tickPending(
  ctx: AnomalyContext,
  runtime: BehindYouRuntime,
  dt: number,
): void {
  if (!runtime.pending) {
    return
  }
  const event = runtime.pending
  event.elapsed += dt
  const rearStart = event.leadTime * 0.78
  const duration = rearStart + event.duration
  // The pool in sight gives way first. It comes back just as the real
  // disturbance reaches the light behind the player's shoulders.
  if (event.lead) {
    const u = event.elapsed / event.leadTime
    if (u < 1) {
      const sag = MathUtils.smoothstep(u, 0, 0.46) * (1 - MathUtils.smoothstep(u, 0.58, 1))
      setFixtureLit(ctx, runtime, event.lead, 1 - sag * (runtime.softMode ? 0.28 : 0.58))
    } else {
      clearFixtureOverride(ctx, runtime, event.lead)
      event.lead = null
    }
  }
  // Transfer the outage instead of leaving a growing black stretch. On a
  // sparse floor the very first disturbance gives the central pool back.
  if (event.kind === (runtime.softMode ? 'warning' : 'power_loss')) {
    const initial = runtime.fixtures.find((fx) => fx.id === runtime.initialEvidenceIds[0])!
    const progress = event.elapsed / duration
    if (progress < 1) {
      setFixtureLit(ctx, runtime, initial, MathUtils.smoothstep(progress, 0.12, 1))
    } else {
      clearFixtureOverride(ctx, runtime, initial)
      runtime.extinguishedIds = runtime.extinguishedIds.filter((id) => id !== initial.id)
    }
  }
  const elapsed = event.elapsed - rearStart
  if (elapsed < 0) return
  const fx = runtime.fixtures.find((f) => f.id === event.fixtureId)
  if (!fx) {
    runtime.pending = null
    return
  }
  const t = event.elapsed >= duration ? 1 : elapsed / event.duration
  const sampled = sampleEventIntensity(event.kind, MathUtils.smoothstep(t, 0, 1))
  const mul = runtime.softMode ? 1 - (1 - sampled) * 0.41 : sampled
  if (t >= 1) {
    completePendingEvent(ctx, runtime, fx, event.kind)
  } else {
    setFixtureLit(ctx, runtime, fx, mul)
  }
}

/**
 * Attempt-scoped encounter tick. entrySide should come from progression.
 */
export function updateBehindYouEncounter(
  ctx: AnomalyContext,
  player: PlayerCollider,
  deltaSeconds: number,
  entrySide: StairSide | null,
): void {
  const runtime = getBehindYouRuntime(ctx.floor)
  if (!runtime || runtime.cancelled) {
    return
  }
  if (deltaSeconds <= 0) return
  if (entrySide) runtime.entrySide = entrySide
  const dt = deltaSeconds
  const feet = player.getFeetPosition(scratchFeet)
  const moved = Math.hypot(feet.x - runtime.lastFeetX, feet.z - runtime.lastFeetZ)
  runtime.horizontalSpeed = moved / dt
  const proj = projectOntoCorridorRoute(runtime.route, feet.x, feet.z)
  const routeS = clampRouteS(runtime.route, proj.s)
  const inCorridor = proj.inCorridor && proj.lateral < 2 && Math.abs(feet.y) < 0.45
  const direction = runtime.entrySide === 'A' ? 1 : -1
  const fwd = forwardDelta(runtime.entrySide, runtime.lastRouteS, routeS)
  const walking = inCorridor && moved < 1.5 && Math.abs(fwd) > dt * BEHIND_YOU_MOVE_EPSILON
  runtime.validCorridorMovement = walking
  runtime.lastFeetX = feet.x
  runtime.lastFeetZ = feet.z
  runtime.lastRouteS = routeS
  // Measure net travel from the most recent turning point. Corrections
  // neither accumulate as retreat nor restart pursuit on the way back.
  const travel = direction * (routeS - runtime.turnAnchorS)
  const alongHeading = runtime.returningTowardEntry ? -travel : travel
  if (!inCorridor || moved >= 1.5 || alongHeading >= 0) {
    runtime.turnAnchorS = routeS
  } else if (alongHeading <= -RETREAT_METRES) {
    runtime.returningTowardEntry = !runtime.returningTowardEntry
    runtime.turnAnchorS = routeS
  }

  const look = ctx.camera?.getWorldDirection(scratchLook)
  const facing = look ? direction * (proj.segmentIndex === 0 ? look.x : look.z) : 1
  const watching = facing < (runtime.trail.watched ? -0.24 : -0.58)
  const advancing = walking && fwd > 0 && !runtime.returningTowardEntry
  if (advancing) {
    runtime.furthestForwardS = direction > 0
      ? Math.max(runtime.furthestForwardS, routeS)
      : Math.min(runtime.furthestForwardS, routeS)
    runtime.distanceSinceEvent += Math.min(fwd, moved)
  }

  // The electrical sequence can finish halfway down the hall. The footsteps
  // keep following until the player turns back or leaves the corridor.
  if (runtime.armedDistance >= BEHIND_YOU_ARM_DISTANCE) {
    runtime.trail.update(ctx, runtime.route, routeS, direction, dt, advancing, watching,
      inCorridor && !runtime.returningTowardEntry, runtime.audioHooks?.onFootfall)
  }

  // Always finish an in-flight individual transition cleanly.
  tickPending(ctx, runtime, dt)

  if (runtime.eventCooldown > 0) {
    runtime.eventCooldown = Math.max(0, runtime.eventCooldown - dt)
  }

  if (runtime.cancelled || runtime.phase === 'COMPLETE') return
  if (!advancing || watching) {
    if (runtime.phase === 'FOLLOWING') runtime.phase = 'STOPPED'
    return
  }

  if (runtime.phase === 'ARMED' || runtime.phase === 'WAITING') {
    runtime.armedDistance += Math.min(fwd, moved)
    if (runtime.armedDistance >= BEHIND_YOU_ARM_DISTANCE) {
      runtime.phase = 'FOLLOWING'
      runtime.audioHooks?.onArmed?.()
    }
  }

  if (runtime.phase === 'STOPPED') {
    runtime.phase = 'FOLLOWING'
  }

  if (
    runtime.phase === 'FOLLOWING' &&
    !runtime.pending &&
    runtime.eventCooldown <= 0 &&
    runtime.eventsCompleted < runtime.eventPlan.length &&
    (runtime.eventsCompleted === 0 ||
      runtime.distanceSinceEvent >= BEHIND_YOU_EVENT_MOVE_GAP)
  ) {
    const kind = runtime.eventPlan[runtime.eventsCompleted]!
    const eligible = nextEligibleFixture(runtime, routeS)
    if (eligible) {
      const lead = runtime.fixtures.find((fx) => {
        const ahead = direction * (fx.routeS - routeS)
        return ahead > 2.4 && ahead < 7.5 && fx.baselineLit &&
          !fx.protectedNav && !isFixtureConsumed(runtime, fx.id)
      })
      runtime.pending = {
        kind,
        lead: lead ?? null,
        leadTime: lead ? 0.65 + ((runtime.salt + runtime.eventsCompleted * 5) % 8) * 0.08 : 0,
        fixtureId: eligible.id,
        elapsed: 0,
        duration: eventDuration(kind),
      }
    }
  }
}

export function getBehindYouDiagnostics(
  floor: UniversityFloorBuild,
  player?: PlayerCollider,
): BehindYouDiagnostics {
  const runtime = getBehindYouRuntime(floor)
  if (!runtime) {
    return {
      anomalyId: BEHIND_YOU_ID,
      phase: '—',
      entrySide: '—',
      routeS: 0,
      furthestForwardS: 0,
      horizontalSpeed: 0,
      validCorridorMovement: false,
      baselineUsable: 0,
      softMode: false,
      eventPlan: '—',
      eventsCompleted: 0,
      initialEvidenceIds: [],
      extinguishedIds: [],
      failingIds: [],
      warnedIds: [],
      nextEvent: '—',
      nextEligible: '—',
      protectedIds: [],
      pending: '—',
      steps: 0,
      watched: false,
      overrideCount: floor.lights.getFixtureOverrideCount(),
    }
  }
  let routeS = runtime.lastRouteS
  if (player) {
    const feet = player.getFeetPosition(scratchFeet)
    routeS = projectOntoCorridorRoute(runtime.route, feet.x, feet.z).s
  }
  const next = nextEligibleFixture(runtime, routeS)
  const nextEvent =
    runtime.eventsCompleted < runtime.eventPlan.length
      ? runtime.eventPlan[runtime.eventsCompleted]!
      : '—'
  return {
    anomalyId: BEHIND_YOU_ID,
    phase: runtime.phase,
    entrySide: runtime.entrySide,
    routeS,
    furthestForwardS: runtime.furthestForwardS,
    horizontalSpeed: runtime.horizontalSpeed,
    validCorridorMovement: runtime.validCorridorMovement,
    baselineUsable: runtime.fixtures.filter((f) => f.baselineLit).length,
    softMode: runtime.softMode,
    eventPlan: runtime.eventPlan.join('→'),
    eventsCompleted: runtime.eventsCompleted,
    initialEvidenceIds: [...runtime.initialEvidenceIds],
    extinguishedIds: [...runtime.extinguishedIds],
    failingIds: [...runtime.failingIds],
    warnedIds: [...runtime.warnedIds],
    nextEvent,
    nextEligible: next?.id ?? '—',
    protectedIds: [...runtime.protectedIds],
    pending: runtime.pending
      ? `${runtime.pending.kind}:${runtime.pending.fixtureId}`
      : '—',
    steps: runtime.trail.steps,
    watched: runtime.trail.watched,
    overrideCount: floor.lights.getFixtureOverrideCount(),
  }
}

export function formatBehindYouDiagnostics(
  floor: UniversityFloorBuild,
  player?: PlayerCollider,
): string {
  const d = getBehindYouDiagnostics(floor, player)
  return [
    `PHASE: ${d.phase}`,
    `ENTRY: ${d.entrySide}`,
    `ROUTE S: ${d.routeS.toFixed(2)}m`,
    `FURTHEST: ${d.furthestForwardS.toFixed(2)}m`,
    `SPEED: ${d.horizontalSpeed.toFixed(2)}m/s`,
    `CORRIDOR MOVE: ${d.validCorridorMovement ? 'Yes' : 'No'}`,
    `FOOTFALLS: ${d.steps} / WATCHED: ${d.watched ? 'Yes' : 'No'}`,
    `SOFT: ${d.softMode ? 'Yes' : 'No'}`,
    `EVENTS: ${d.eventsCompleted}/${d.eventPlan}`,
    `NEXT EVENT: ${d.nextEvent}`,
    `BASELINE USABLE: ${d.baselineUsable}`,
    `INITIAL: ${d.initialEvidenceIds.join(',') || '—'}`,
    `OFF: ${d.extinguishedIds.join(',') || '—'}`,
    `FAILING: ${d.failingIds.join(',') || '—'}`,
    `WARNED: ${d.warnedIds.join(',') || '—'}`,
    `NEXT FIXTURE: ${d.nextEligible}`,
    `PROTECTED: ${d.protectedIds.join(',') || '—'}`,
    `PENDING: ${d.pending}`,
    `OVERRIDES: ${d.overrideCount}`,
  ].join('\n')
}

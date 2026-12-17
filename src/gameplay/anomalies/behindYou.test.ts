import { describe, expect, it } from 'vitest'
import { Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Vector3 } from 'three'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import { CollisionWorld, createInvisibleBoxMesh } from '../../physics/CollisionWorld'
import { buildDecayPresentation, decayForFloor } from '../atmosphere/DecayProfiles'
import { DoorController } from '../../world/interaction/DoorController'
import { PlayerCollider } from '../../physics/PlayerCollider'
import { AnomalyDirector } from './AnomalyDirector'
import { ANOMALY_CATALOGUE } from './anomalyCatalogue'
import { evaluateDecision } from '../progression/RouteDecision'
import { EncounterDirector } from '../encounters/EncounterDirector'
import { THE_AUDIENCE_ID } from './theAudience'
import { STILL_WORKING_ID } from './stillWorking'
import { THE_MISSING_ROOM_ID } from './theMissingRoom'
import { THE_WATCHER_ID } from './theWatcher'
import { YOU_HEARD_IT_ID } from './youHeardIt'
import { getAnomalyInspectionMeta } from '../dev/anomalyInspectionMeta'
import {
  buildCorridorRoute,
  projectOntoCorridorRoute,
} from './corridorRoute'
import {
  applyBehindYou,
  BEHIND_YOU_ARM_DISTANCE,
  BEHIND_YOU_EVENT_MOVE_GAP,
  BEHIND_YOU_FAILING_SETTLE,
  BEHIND_YOU_ID,
  BEHIND_YOU_MIN_DECAY,
  BEHIND_YOU_WARNING_SECONDS,
  buildBehindYouEventPlan,
  canApplyBehindYou,
  corridorFixtureIds,
  getBehindYouDiagnostics,
  getBehindYouRuntime,
  isBehindYouEligible,
  listCorridorFixtures,
  restoreBehindYou,
  sampleEventIntensity,
  setBehindYouAudioHooks,
  updateBehindYouEncounter,
} from './behindYou'

function setup(playerFeet?: Vector3) {
  const floor = buildUniversityFloor()
  floor.group.updateMatrixWorld(true)
  const world = new CollisionWorld()
  registerUniversityFloorColliders(world, floor)
  world.resetRecoveryCount()
  const doors = floor.doors.map(
    (spec) =>
      new DoorController(spec.build, world, {
        access: spec.access,
        locked: spec.locked,
        openAngle: spec.openAngle,
      }),
  )
  const player = new PlayerCollider()
  const spawn = playerFeet ?? new Vector3(-12, 0, 6.88)
  player.setFeetPosition(spawn.x, spawn.y, spawn.z)
  const ctx = { floor, world, doors, player, entrySide: 'A' as const }
  const director = new AnomalyDirector(ctx, 42)
  return { ...ctx, director }
}

function walkEast(
  ctx: ReturnType<typeof setup>,
  meters: number,
  dt = 1 / 30,
): void {
  const speed = 2.4
  let remaining = meters
  while (remaining > 0) {
    const step = Math.min(speed * dt, remaining)
    const feet = ctx.player.getFeetPosition()
    ctx.player.setFeetPosition(feet.x + step, 0, feet.z)
    updateBehindYouEncounter(ctx, ctx.player, dt, 'A')
    remaining -= step
  }
}

/** Walk far enough with time for arming + three authored events. */
function walkThroughEvents(ctx: ReturnType<typeof setup>): void {
  const dt = 1 / 20
  for (let i = 0; i < 360; i += 1) {
    const feet = ctx.player.getFeetPosition()
    // Stay on EW centreline until the bend, then continue.
    const x = Math.min(8.5, feet.x + 2.4 * dt)
    const z = x >= 8.2 ? feet.z + 2.0 * dt : 6.88
    ctx.player.setFeetPosition(x, 0, Math.min(z, 11.5))
    updateBehindYouEncounter(ctx, ctx.player, dt, 'A')
    if (getBehindYouRuntime(ctx.floor)?.phase === 'COMPLETE') {
      break
    }
  }
}

function turnBack(floorNumber = 4) {
  const ctx = setup()
  const profile = buildDecayPresentation(decayForFloor(floorNumber))
  ctx.floor.materials.setDecay(profile.decay)
  ctx.floor.lights.setProfile(profile.lightingProfile)
  ctx.floor.lights.setGlobalIntensityScale(profile.lightingScale)
  applyBehindYou(ctx)
  walkEast(ctx, 10)
  const camera = new PerspectiveCamera(75, 16 / 9, 0.1, 120)
  const view = { ...ctx, camera }
  const runtime = getBehindYouRuntime(ctx.floor)!
  const before = runtime.trail.steps
  const tick = (frames: number, dx = 0, pitch = 0) => {
    for (let i = 0; i < frames; i++) {
      const { x, z } = ctx.player.getFeetPosition()
      ctx.player.setFeetPosition(x + dx, 0, z)
      camera.position.set(x + dx, 1.7, z)
      camera.lookAt(x + dx - 1, 1.7 + Math.tan(pitch * Math.PI / 180), z)
      updateBehindYouEncounter(view, ctx.player, 1 / 60, 'A')
    }
  }
  return { ctx, runtime, before, tick, camera }
}

describe('Behind You (behind_you)', () => {
  it('tolerates repeated four-centimetre corrections while turning', () => {
    const { ctx, runtime, before, tick } = turnBack()
    for (let i = 0; i < 12; i++) {
      tick(1, -0.04)
      tick(1, 0.04)
    }
    tick(1, -0.04)
    tick(90)
    expect(runtime.returningTowardEntry).toBe(false)
    expect(runtime.trail.steps).toBe(before + 1)
    restoreBehindYou(ctx)
    ctx.floor.dispose()
  })

  it('cancels the answer on sustained retreat and ignores a small forward correction', () => {
    const { ctx, runtime, before, tick } = turnBack()
    tick(10, -0.04)
    expect(runtime.returningTowardEntry).toBe(false)
    tick(1, -0.04)
    expect(runtime.returningTowardEntry).toBe(true)
    tick(1, 0.04)
    tick(100)
    expect(runtime.returningTowardEntry).toBe(true)
    expect(runtime.trail.steps).toBe(before)
    restoreBehindYou(ctx)
    ctx.floor.dispose()
  })

  it('holds the same print through upward gaze, viewport clipping and structural occlusion', () => {
    const { ctx, runtime, before, tick, camera } = turnBack()
    const positions = runtime.trail.group.children.map((mesh) => mesh.position.clone())
    tick(80, 0, 12)
    expect(runtime.trail.steps).toBe(before)
    // Clip the lower viewport so the toe is inside the bottom safety margin.
    camera.setViewOffset(1600, 900, 0, 0, 1600, 750)
    tick(60)
    expect(runtime.trail.steps).toBe(before)
    camera.clearViewOffset()
    const wall = createInvisibleBoxMesh(0.1, 3, 3, -3, 1.5, 6.88)
    ctx.floor.collisionMeshes.push(wall)
    tick(60)
    expect(runtime.trail.steps).toBe(before)
    expect(runtime.trail.group.children.map((mesh) => mesh.position)).toEqual(positions)
    ctx.floor.collisionMeshes.pop()
    wall.geometry.dispose()
    wall.material.dispose()
    tick(5)
    expect(runtime.trail.steps).toBe(before)
    tick(30)
    expect(runtime.trail.steps).toBe(before + 1)
    restoreBehindYou(ctx)
    ctx.floor.dispose()
  })

  it.each([1, 4])('retains three drying prints on Floor %i and disposes all trail resources once', (stage) => {
    const { ctx, runtime, before, tick } = turnBack(stage)
    const marks = runtime.trail.group.children as Mesh<PlaneGeometry, MeshBasicMaterial>[]
    const last = marks[before % marks.length]!
    tick(48)
    expect(runtime.trail.steps).toBe(before + 1)
    const fresh = last.material.color.r
    tick(720)
    expect(marks.filter((m) => m.visible && m.material.opacity > 0.5)).toHaveLength(3)
    expect(last.material.color.r).toBeLessThan(fresh)
    expect(last.visible).toBe(true)
    expect(marks).toHaveLength(8)
    const resources = [last.geometry, last.material.map!, ...marks.map((m) => m.material)]
    const disposed: unknown[] = []
    for (const resource of resources) {
      resource.addEventListener('dispose', () => disposed.push(resource))
    }
    restoreBehindYou(ctx)
    restoreBehindYou(ctx)
    expect(new Set(disposed).size).toBe(resources.length)
    expect(disposed).toHaveLength(resources.length)
    expect(runtime.trail.group.parent).toBeNull()
    expect(getBehindYouRuntime(ctx.floor)).toBeNull()
    expect(ctx.floor.lights.getFixtureOverrideCount()).toBe(0)
    expect(ctx.floor.materials.getDecay()).toBe(decayForFloor(stage))
    ctx.floor.dispose()
  })

  it('lets one more step land during a sustained look back, then waits for fresh travel', () => {
    const ctx = setup()
    const camera = new PerspectiveCamera(75, 16 / 9, 0.1, 120)
    camera.lookAt(1, 0, 0)
    const encounters = new EncounterDirector(ctx.floor, () => ctx.doors)
    encounters.bindCamera(camera)
    encounters.bindWorld(ctx.world)
    encounters.setEntrySide('A')
    applyBehindYou(ctx)
    const steps: Vector3[] = []
    setBehindYouAudioHooks(ctx.floor, { onFootfall: (p) => steps.push(p) })
    walkEast(ctx, 10, 1 / 240)
    const before = steps.length
    expect(before).toBeGreaterThan(3)
    camera.position.copy(ctx.player.getFeetPosition())
    camera.position.y = 1.7
    camera.lookAt(-3, 1.7, 6.88)
    const tick = (frames: number) => {
      for (let i = 0; i < frames; i++) encounters.update(1 / 60, ctx.player)
    }
    tick(20)
    expect(steps).toHaveLength(before)
    encounters.pause()
    tick(120)
    expect(steps).toHaveLength(before)
    encounters.resume()
    tick(180)
    expect(steps).toHaveLength(before + 1)
    expect(steps.at(-1)!.x).toBeGreaterThan(steps.at(-2)!.x)
    expect(steps.at(-1)!.x).toBeLessThan(ctx.player.getFeetPosition().x - 2.5)
    camera.lookAt(-1, 1.7, 6.88)
    tick(30)
    camera.lookAt(-3, 1.7, 6.88)
    tick(100)
    expect(steps).toHaveLength(before + 1)
    camera.lookAt(-1, 1.7, 6.88)
    walkEast(ctx, 3)
    expect(steps.length).toBeGreaterThan(before + 1)
    restoreBehindYou(ctx)
    ctx.floor.dispose()
  })

  it('follows B around the elbow and gives back the central light on sparse floors', () => {
    const ctx = setup(new Vector3(8.3, 0, 11.6))
    ctx.floor.lights.setProfile('NIGHTMARE')
    ctx.floor.materials.setDecay(0.9)
    applyBehindYou(ctx, 'B')
    const runtime = getBehindYouRuntime(ctx.floor)!
    const steps: number[] = []
    setBehindYouAudioHooks(ctx.floor, {
      onFootfall: (p) => {
        const projected = projectOntoCorridorRoute(runtime.route, p.x, p.z)
        expect(projected.inCorridor).toBe(true)
        steps.push(projected.s)
      },
    })
    for (let i = 1; i <= 570; i++) {
      const metres = i * 0.04
      ctx.player.setFeetPosition(8.3 - Math.max(0, metres - 4.72), 0, Math.max(6.88, 11.6 - metres))
      updateBehindYouEncounter(ctx, ctx.player, 1 / 60, 'B')
    }
    expect(steps.length).toBeGreaterThan(10)
    expect(steps.every((s, i) => !i || s < steps[i - 1]!)).toBe(true)
    expect(runtime.phase).toBe('COMPLETE')
    expect(runtime.extinguishedIds).toEqual([])
    expect(runtime.trail.group.children).toHaveLength(8)
    for (const fx of runtime.fixtures) {
      if (fx.protectedNav || fx.secondary || runtime.initialEvidenceIds.includes(fx.id)) {
        expect(ctx.floor.lights.getFixtureOverride(fx.light)).toBeNull()
      }
    }
    restoreBehindYou(ctx)
    expect(ctx.floor.materials.getDecay()).toBeCloseTo(0.9)
    ctx.floor.dispose()
  })

  it('cancels a visible lead-in without disturbing unrelated overrides or shared materials', () => {
    const ctx = setup()
    const other = listCorridorFixtures(ctx.floor)[0]!.light
    ctx.floor.lights.setFixtureOverride(other, 0.8)
    applyBehindYou(ctx)
    walkEast(ctx, 4.9)
    const runtime = getBehindYouRuntime(ctx.floor)!
    const lead = runtime.pending!.lead!
    expect(lead.routeS).toBeGreaterThan(runtime.lastRouteS)
    expect(ctx.floor.lights.getFixtureOverride(lead.light)).toBeLessThan(1)
    expect(lead.glowMesh!.material).not.toBe(ctx.floor.materials.fixtureGlow)
    new EncounterDirector(ctx.floor, () => ctx.doors).cancelAttempt()
    expect(runtime.trail.group.parent).toBeNull()
    expect(runtime.pending).toBeNull()
    expect(lead.glowMesh!.material).toBe(ctx.floor.materials.fixtureGlow)
    restoreBehindYou(ctx)
    restoreBehindYou(ctx)
    expect(ctx.floor.lights.getFixtureOverrideCount()).toBe(1)
    expect(ctx.floor.lights.getFixtureOverride(other)).toBe(0.8)
    ctx.floor.dispose()
  })

  it('is registered as a scripted medium anomaly', () => {
    const def = ANOMALY_CATALOGUE.find((a) => a.id === BEHIND_YOU_ID)
    expect(def?.category).toBe('scripted')
    expect(def?.difficulty).toBe('medium')
    expect(getAnomalyInspectionMeta(BEHIND_YOU_ID)?.displayName).toBe(
      'Behind You',
    )
  })

  it('resolves ten corridor fixtures with PointLights and glow meshes', () => {
    const ctx = setup()
    expect(corridorFixtureIds()).toHaveLength(10)
    const fixtures = listCorridorFixtures(ctx.floor)
    expect(fixtures.length).toBe(10)
    for (const fx of fixtures) {
      expect(fx.light.name).toBe(`${fx.id}.point`)
      expect(fx.glowMesh).not.toBeNull()
    }
    expect(fixtures.filter((f) => f.secondary)).toHaveLength(3)
    ctx.floor.dispose()
  })

  it('orders fixtures along the L-shaped route', () => {
    const ctx = setup()
    const route = buildCorridorRoute(ctx.floor.config)
    const fixtures = listCorridorFixtures(ctx.floor)
    for (let i = 1; i < fixtures.length; i += 1) {
      expect(fixtures[i]!.routeS).toBeGreaterThanOrEqual(fixtures[i - 1]!.routeS)
    }
    expect(fixtures[0]!.position.x).toBeLessThan(-10)
    expect(fixtures[fixtures.length - 1]!.position.z).toBeGreaterThan(
      route.plan.nsNorthZ,
    )
    expect(projectOntoCorridorRoute(route, 0, 0).inCorridor).toBe(false)
    ctx.floor.dispose()
  })

  it('eligibility uses applied decay >= 0.34', () => {
    const ctx = setup()
    ctx.floor.materials.setDecay(0.2)
    expect(isBehindYouEligible(ctx)).toBe(false)
    ctx.floor.materials.setDecay(BEHIND_YOU_MIN_DECAY)
    expect(isBehindYouEligible(ctx)).toBe(true)
    expect(canApplyBehindYou(ctx)).toBe(true)
    ctx.floor.dispose()
  })

  it('applies exactly one initial evidence fixture without mutating shared glow', () => {
    const ctx = setup()
    const sharedUuid = ctx.floor.materials.fixtureGlow.uuid
    expect(applyBehindYou(ctx, 'A')).toBe(true)
    const runtime = getBehindYouRuntime(ctx.floor)!
    expect(runtime.initialEvidenceIds).toHaveLength(1)
    expect(runtime.extinguishedIds).toEqual(runtime.initialEvidenceIds)
    const fx = runtime.fixtures.find(
      (f) => f.id === runtime.initialEvidenceIds[0],
    )!
    expect(fx.light.intensity).toBe(0)
    expect(fx.secondary).toBe(false)
    expect(fx.protectedNav).toBe(false)
    expect(ctx.floor.materials.fixtureGlow.uuid).toBe(sharedUuid)
    ctx.floor.dispose()
  })

  it('plans warning→power_loss→failing normally and softens late floors', () => {
    expect(buildBehindYouEventPlan(false)).toEqual([
      'warning',
      'power_loss',
      'failing',
    ])
    expect(buildBehindYouEventPlan(true)).toEqual(['warning', 'failing'])

    const ctx = setup()
    ctx.floor.materials.setDecay(0.9)
    ctx.floor.lights.setProfile('NIGHTMARE')
    applyBehindYou(ctx, 'A')
    expect(getBehindYouRuntime(ctx.floor)!.softMode).toBe(true)
    expect(getBehindYouRuntime(ctx.floor)!.eventPlan).toEqual([
      'warning',
      'failing',
    ])
    ctx.floor.dispose()
  })

  it('warning recovers; power-loss stays off; failing settles weak', () => {
    expect(sampleEventIntensity('warning', 0)).toBeCloseTo(1, 5)
    expect(sampleEventIntensity('warning', 0.4)).toBeLessThan(0.35)
    expect(sampleEventIntensity('warning', 1)).toBeCloseTo(1, 5)
    expect(sampleEventIntensity('power_loss', 1)).toBe(0)
    expect(sampleEventIntensity('failing', 1)).toBeCloseTo(
      BEHIND_YOU_FAILING_SETTLE,
      5,
    )

    const ctx = setup(new Vector3(-11.5, 0, 6.88))
    applyBehindYou(ctx, 'A')
    walkThroughEvents(ctx)
    const runtime = getBehindYouRuntime(ctx.floor)!
    expect(runtime.eventsCompleted).toBe(runtime.eventPlan.length)
    expect(runtime.phase).toBe('COMPLETE')

    // Warning recovered — override cleared (not permanently off).
    expect(runtime.warnedIds.length).toBe(1)
    const warned = runtime.fixtures.find((f) => f.id === runtime.warnedIds[0])!
    expect(ctx.floor.lights.getFixtureOverride(warned.light)).toBeNull()
    expect(warned.light.intensity).toBeGreaterThan(0)

    // At most one reactive full-off beyond initial evidence.
    const reactiveOff = runtime.extinguishedIds.filter(
      (id) => !runtime.initialEvidenceIds.includes(id),
    )
    if (runtime.eventPlan.includes('power_loss')) {
      expect(reactiveOff).toHaveLength(1)
      const lost = runtime.fixtures.find((f) => f.id === reactiveOff[0])!
      expect(lost.light.intensity).toBe(0)
    } else {
      expect(reactiveOff).toHaveLength(0)
    }

    expect(runtime.failingIds).toHaveLength(1)
    const failing = runtime.fixtures.find((f) => f.id === runtime.failingIds[0])!
    expect(ctx.floor.lights.getFixtureOverride(failing.light)).toBeCloseTo(
      BEHIND_YOU_FAILING_SETTLE,
      5,
    )

    // Total fully-off fixtures ≤ 2 (initial + optional power-loss).
    expect(runtime.extinguishedIds.length).toBeLessThanOrEqual(2)
    void BEHIND_YOU_WARNING_SECONDS
    void BEHIND_YOU_EVENT_MOVE_GAP
    ctx.floor.dispose()
  })

  it('does not start events while standing still', () => {
    const ctx = setup(new Vector3(-11, 0, 6.88))
    applyBehindYou(ctx, 'A')
    walkEast(ctx, BEHIND_YOU_ARM_DISTANCE + 0.4)
    const mid = getBehindYouRuntime(ctx.floor)!
    const completed = mid.eventsCompleted
    for (let i = 0; i < 60; i += 1) {
      updateBehindYouEncounter(ctx, ctx.player, 0.1, 'A')
    }
    const after = getBehindYouRuntime(ctx.floor)!
    expect(after.eventsCompleted).toBeLessThanOrEqual(completed + 1) // pending may finish
    expect(after.pending).toBeNull()
    ctx.floor.dispose()
  })

  it('does not start reverse pursuit when returning toward entry', () => {
    const ctx = setup(new Vector3(-11, 0, 6.88))
    applyBehindYou(ctx, 'A')
    walkEast(ctx, 10)
    const afterForward = getBehindYouRuntime(ctx.floor)!.eventsCompleted
    for (let i = 0; i < 120; i += 1) {
      const feet = ctx.player.getFeetPosition()
      ctx.player.setFeetPosition(feet.x - 0.12, 0, 6.88)
      updateBehindYouEncounter(ctx, ctx.player, 0.05, 'A')
    }
    const runtime = getBehindYouRuntime(ctx.floor)!
    expect(runtime.returningTowardEntry).toBe(true)
    expect(runtime.eventsCompleted).toBeLessThanOrEqual(afterForward + 1)
    ctx.floor.dispose()
  })

  it('suspends new events inside a classroom', () => {
    const ctx = setup(new Vector3(-2, 0, 6.88))
    applyBehindYou(ctx, 'A')
    walkEast(ctx, 3)
    const before = getBehindYouRuntime(ctx.floor)!.eventsCompleted
    ctx.player.setFeetPosition(0, 0, 1)
    for (let i = 0; i < 40; i += 1) {
      updateBehindYouEncounter(ctx, ctx.player, 0.1, 'A')
    }
    expect(getBehindYouRuntime(ctx.floor)!.validCorridorMovement).toBe(false)
    expect(getBehindYouRuntime(ctx.floor)!.eventsCompleted).toBeLessThanOrEqual(
      before + 1,
    )
    ctx.floor.dispose()
  })

  it('pause freezes encounter progression', () => {
    const ctx = setup(new Vector3(-11.5, 0, 6.88))
    const encounters = new EncounterDirector(ctx.floor, () => ctx.doors)
    encounters.bindWorld(ctx.world)
    encounters.setEntrySide('A')
    applyBehindYou(ctx, 'A')
    for (let i = 0; i < 40; i += 1) {
      const feet = ctx.player.getFeetPosition()
      ctx.player.setFeetPosition(feet.x + 0.08, 0, 6.88)
      encounters.update(0.05, ctx.player)
    }
    encounters.pause()
    const paused = getBehindYouRuntime(ctx.floor)!.eventsCompleted
    for (let i = 0; i < 80; i += 1) {
      const feet = ctx.player.getFeetPosition()
      ctx.player.setFeetPosition(feet.x + 0.1, 0, 6.88)
      encounters.update(0.05, ctx.player)
    }
    expect(getBehindYouRuntime(ctx.floor)!.eventsCompleted).toBe(paused)
    encounters.resume()
    ctx.floor.dispose()
  })

  it('restores overrides; profile reapply keeps layering until clear', () => {
    const ctx = setup()
    applyBehindYou(ctx, 'A')
    const evidence = getBehindYouRuntime(ctx.floor)!.fixtures.find(
      (f) => f.id === getBehindYouRuntime(ctx.floor)!.initialEvidenceIds[0],
    )!.light
    expect(evidence.intensity).toBe(0)
    ctx.floor.lights.setProfile('UNEASY')
    expect(evidence.intensity).toBe(0)
    restoreBehindYou(ctx)
    expect(getBehindYouRuntime(ctx.floor)).toBeNull()
    expect(ctx.floor.lights.getFixtureOverrideCount()).toBe(0)
    expect(ctx.floor.lights.getProfile().id).toBe('UNEASY')
    restoreBehindYou(ctx)
    ctx.floor.dispose()
  })

  it('does not use secondary fixtures as initial evidence under NIGHTMARE', () => {
    const ctx = setup()
    ctx.floor.lights.setProfile('NIGHTMARE')
    const secondaries = listCorridorFixtures(ctx.floor).filter((f) => f.secondary)
    expect(secondaries.every((f) => !f.baselineLit)).toBe(true)
    applyBehindYou(ctx, 'A')
    const id = getBehindYouRuntime(ctx.floor)!.initialEvidenceIds[0]!
    const fx = getBehindYouRuntime(ctx.floor)!.fixtures.find((f) => f.id === id)!
    expect(fx.secondary).toBe(false)
    expect(fx.baselineLit).toBe(true)
    ctx.floor.dispose()
  })

  it('survives compatibility cycles without leftover overrides', () => {
    const ctx = setup(new Vector3(-8, 0, 6.88))
    ctx.floor.materials.setDecay(0.5)
    for (const id of [
      BEHIND_YOU_ID,
      THE_AUDIENCE_ID,
      STILL_WORKING_ID,
      THE_MISSING_ROOM_ID,
      THE_WATCHER_ID,
      YOU_HEARD_IT_ID,
      null,
    ] as const) {
      expect(ctx.director.applySpecific(id).present).toBe(id !== null)
      if (id !== BEHIND_YOU_ID) {
        expect(getBehindYouRuntime(ctx.floor)).toBeNull()
        expect(ctx.floor.lights.getFixtureOverrideCount()).toBe(0)
      }
    }
    expect(ctx.floor.materials.getDecay()).toBeCloseTo(0.5, 5)
    ctx.floor.dispose()
  })

  it('repeated apply/restore stays bounded', () => {
    const ctx = setup()
    const lightCount = ctx.floor.lights.getLightsInGroup('light.corridor').length
    for (let i = 0; i < 4; i += 1) {
      expect(applyBehindYou(ctx, 'A')).toBe(true)
      restoreBehindYou(ctx)
      expect(ctx.floor.lights.getFixtureOverrideCount()).toBe(0)
    }
    expect(ctx.floor.lights.getLightsInGroup('light.corridor').length).toBe(
      lightCount,
    )
    ctx.floor.dispose()
  })

  it('scores RETURN when active; normal attempts remain possible', () => {
    expect(evaluateDecision('RETURN', true)).toBe('correct')
    expect(evaluateDecision('FORWARD', false)).toBe('correct')
    const ctx = setup()
    ctx.director.forceNormalNext()
    expect(ctx.director.beginAttempt().present).toBe(false)
    ctx.floor.dispose()
  })

  it('supports B→A entry direction', () => {
    const ctx = setup(new Vector3(8.2, 0, 11))
    applyBehindYou(ctx, 'B')
    expect(getBehindYouRuntime(ctx.floor)!.entrySide).toBe('B')
    for (let i = 0; i < 150; i += 1) {
      const feet = ctx.player.getFeetPosition()
      ctx.player.setFeetPosition(feet.x, 0, feet.z - 0.1)
      updateBehindYouEncounter(ctx, ctx.player, 0.05, 'B')
    }
    expect(getBehindYouDiagnostics(ctx.floor, ctx.player).entrySide).toBe('B')
    ctx.floor.dispose()
  })

  it('exposes refined diagnostics fields', () => {
    const ctx = setup()
    applyBehindYou(ctx, 'A')
    const d = getBehindYouDiagnostics(ctx.floor, ctx.player)
    expect(d.initialEvidenceIds).toHaveLength(1)
    expect(d.eventPlan).toContain('warning')
    expect(d.protectedIds).toHaveLength(2)
    ctx.floor.dispose()
  })
})

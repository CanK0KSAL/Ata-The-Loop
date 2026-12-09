import { describe, expect, it } from 'vitest'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { DoorController } from '../../world/interaction/DoorController'
import { PlayerCollider } from '../../physics/PlayerCollider'
import { AnomalyDirector } from './AnomalyDirector'
import { ANOMALY_CATALOGUE } from './anomalyCatalogue'

function setup() {
  const floor = buildUniversityFloor()
  floor.group.updateMatrixWorld(true)
  const world = new CollisionWorld()
  registerUniversityFloorColliders(world, floor)
  const doors = floor.doors.map(
    (spec) =>
      new DoorController(spec.build, world, {
        access: spec.access,
        locked: spec.locked,
        openAngle: spec.openAngle,
      }),
  )
  const player = new PlayerCollider()
  player.setFeetPosition(floor.spawnFeet.x, floor.spawnFeet.y, floor.spawnFeet.z)
  const director = new AnomalyDirector({ floor, world, doors, player }, 42)
  return { floor, world, doors, player, director }
}

describe('AnomalyDirector', () => {
  it('first scored attempt is normal, second is teaching', () => {
    const { director } = setup()
    const first = director.beginAttempt()
    expect(first.present).toBe(false)
    expect(first.teaching).toBe(false)
    const second = director.beginAttempt()
    expect(second.present).toBe(true)
    expect(second.teaching).toBe(true)
    expect(second.id).toBe(director.getTeachingAnomalyId())
    expect(second.id).toBe('still_working')
  })

  it('applies and restores attempt-specific state', () => {
    const { director, floor } = setup()
    director.forceAnomaly('impossible_change')
    const r = director.beginAttempt()
    expect(r.id).toBe('impossible_change')
    expect(floor.entities.get('floor.sign.main')?.visible).toBe(false)
    director.restoreActive()
    expect(floor.entities.get('floor.sign.main')?.visible).toBe(true)
  })

  it('deterministic selection with seed', () => {
    const a = setup()
    const b = setup()
    a.director.beginAttempt()
    b.director.beginAttempt()
    a.director.beginAttempt()
    b.director.beginAttempt()
    a.director.setSeed(99)
    b.director.setSeed(99)
    const idsA: string[] = []
    const idsB: string[] = []
    for (let i = 0; i < 6; i += 1) {
      idsA.push(a.director.beginAttempt().id ?? 'none')
      idsB.push(b.director.beginAttempt().id ?? 'none')
    }
    expect(idsA).toEqual(idsB)
  })

  it('excludes audio-required anomalies from available pool', () => {
    const { director } = setup()
    expect(director.getAvailable().every((a) => !a.requiresAudio)).toBe(true)
    expect(ANOMALY_CATALOGUE.length).toBeGreaterThanOrEqual(5)
    expect(ANOMALY_CATALOGUE.some((a) => a.id === 'the_audience')).toBe(true)
  })

  it('applySpecific respects canApply and does not mark failed anomalies active', () => {
    const { director } = setup()
    const miss = director.applySpecific('missing_anomaly_xyz')
    expect(miss.present).toBe(false)
    expect(director.getActiveId()).toBeNull()
  })

  it('forceNormal skips anomaly', () => {
    const { director } = setup()
    director.beginAttempt()
    director.forceNormalNext()
    expect(director.beginAttempt().present).toBe(false)
  })
})

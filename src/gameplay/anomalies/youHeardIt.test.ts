import { describe, expect, it } from 'vitest'
import { Group, Mesh, Vector3 } from 'three'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { DoorController } from '../../world/interaction/DoorController'
import { PlayerCollider } from '../../physics/PlayerCollider'
import { AnomalyDirector } from './AnomalyDirector'
import { ANOMALY_CATALOGUE } from './anomalyCatalogue'
import { evaluateDecision } from '../progression/RouteDecision'
import { THE_AUDIENCE_ID } from './theAudience'
import { STILL_WORKING_ID } from './stillWorking'
import { THE_MISSING_ROOM_ID } from './theMissingRoom'
import { THE_WATCHER_ID } from './theWatcher'
import { getAnomalyInspectionMeta } from '../dev/anomalyInspectionMeta'
import { EncounterDirector } from '../encounters/EncounterDirector'
import {
  applyYouHeardIt,
  canApplyYouHeardIt,
  getBoardColliderObject,
  getYouHeardItDiagnostics,
  getYouHeardItState,
  isYouHeardItEligible,
  listResolvedYouHeardItBoards,
  readBoardFaceSize,
  resolveBoardEntity,
  resolveWhiteboardSurface,
  restoreYouHeardIt,
  updateYouHeardItEncounter,
  YOU_HEARD_IT_ID,
  YOU_HEARD_IT_MIN_DECAY,
  YOU_HEARD_IT_ROOMS,
} from './youHeardIt'
import { createWhiteboardHandwritingTexture } from './whiteboardWritingTexture'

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
  const spawn = playerFeet ?? new Vector3(0, 0, 8)
  player.setFeetPosition(spawn.x, spawn.y, spawn.z)
  const ctx = { floor, world, doors, player }
  const director = new AnomalyDirector(ctx, 42)
  return { ...ctx, director }
}

describe('You Heard It (you_heard_it)', () => {
  it('is registered as a visual medium anomaly', () => {
    const def = ANOMALY_CATALOGUE.find((a) => a.id === YOU_HEARD_IT_ID)
    expect(def?.category).toBe('visual')
    expect(def?.difficulty).toBe('medium')
    expect(getAnomalyInspectionMeta(YOU_HEARD_IT_ID)?.displayName).toBe(
      'You Heard It',
    )
    expect(getAnomalyInspectionMeta(YOU_HEARD_IT_ID)?.target).toMatch(
      /ATA-204 and ATA-206/,
    )
  })

  it('resolves ATA-204 Group surface and ATA-206 Mesh surface distinctly', () => {
    const { floor } = setup()
    const ata204 = floor.entities.require('classroom.whiteboard')
    expect(ata204).toBeInstanceOf(Group)
    const surface204 = resolveWhiteboardSurface(ata204)
    expect(surface204).toBeInstanceOf(Mesh)
    expect(surface204?.name).toBe('classroom.whiteboard.surface')

    const ata206 = floor.entities.require('classroom.second.whiteboard')
    expect(ata206).toBeInstanceOf(Mesh)
    const surface206 = resolveWhiteboardSurface(ata206)
    expect(surface206).toBe(ata206)

    const alias = floor.entities.get('classroom.start.whiteboard')
    expect(alias).toBe(ata204)

    const resolved = listResolvedYouHeardItBoards(floor)
    expect(resolved).toHaveLength(2)
    expect(new Set(resolved.map((r) => r.entity)).size).toBe(2)
    floor.dispose()
  })

  it('rejects when a board or door is missing', () => {
    const ctx = setup()
    expect(canApplyYouHeardIt(ctx)).toBe(true)
    ctx.floor.entities.unregister('classroom.second.whiteboard')
    expect(canApplyYouHeardIt(ctx)).toBe(false)
    ctx.floor.dispose()
  })

  it('eligibility uses applied decay >= 0.34', () => {
    const ctx = setup()
    ctx.floor.materials.setDecay(0.2)
    expect(isYouHeardItEligible(ctx)).toBe(false)
    ctx.floor.materials.setDecay(YOU_HEARD_IT_MIN_DECAY)
    expect(isYouHeardItEligible(ctx)).toBe(true)
    ctx.floor.dispose()
  })

  it('creates exactly two writing layers with authored messages', () => {
    const ctx = setup()
    expect(applyYouHeardIt(ctx)).toBe(true)
    const state = getYouHeardItState(ctx.floor)!
    expect(state.layers).toHaveLength(2)
    expect(state.layers.map((l) => l.message).sort()).toEqual([
      'YOU HEARD IT.',
      'YOU KNEW.',
    ].sort())

    for (const layer of state.layers) {
      expect(layer.overlay.parent).toBe(layer.parent)
      expect(layer.overlay.position.z).toBeGreaterThan(0)
      const size = readBoardFaceSize(layer.parent as Mesh)
      expect(layer.boardWidth).toBeCloseTo(size.width, 5)
      expect(layer.boardHeight).toBeCloseTo(size.height, 5)
    }

    const room204 = YOU_HEARD_IT_ROOMS[0]!
    const room206 = YOU_HEARD_IT_ROOMS[1]!
    expect(state.layers.find((l) => l.boardId === room204.boardId)?.message).toBe(
      'YOU HEARD IT.',
    )
    expect(state.layers.find((l) => l.boardId === room206.boardId)?.message).toBe(
      'YOU KNEW.',
    )
    ctx.floor.dispose()
  })

  it('keeps existing board colliders unchanged', () => {
    const ctx = setup()
    const c204 = getBoardColliderObject(ctx.floor, YOU_HEARD_IT_ROOMS[0]!)!
    const c206 = getBoardColliderObject(ctx.floor, YOU_HEARD_IT_ROOMS[1]!)!
    const p204 = c204.position.clone()
    const p206 = c206.position.clone()
    const s204 = c204.scale.clone()
    const s206 = c206.scale.clone()
    applyYouHeardIt(ctx)
    expect(c204.position.equals(p204)).toBe(true)
    expect(c206.position.equals(p206)).toBe(true)
    expect(c204.scale.equals(s204)).toBe(true)
    expect(c206.scale.equals(s206)).toBe(true)
    restoreYouHeardIt(ctx)
    expect(c204.position.equals(p204)).toBe(true)
    expect(c206.position.equals(p206)).toBe(true)
    ctx.floor.dispose()
  })

  it('opens both classroom doors and leaves stair doors alone', () => {
    const ctx = setup()
    const classroomDoors = YOU_HEARD_IT_ROOMS.map(
      (r) => ctx.doors.find((d) => d.build.entityId === r.doorId)!,
    )
    for (const door of classroomDoors) {
      if (!door.isClosed()) {
        door.forceClosed()
      }
    }
    const stair = ctx.doors.find(
      (d) => d.build.entityId === 'staircase.arrival.firedoor',
    )
    const stairWasLocked = stair?.isLocked()
    applyYouHeardIt(ctx)
    for (const door of classroomDoors) {
      expect(door.isOpen()).toBe(true)
    }
    if (stair) {
      expect(stair.isLocked()).toBe(stairWasLocked)
    }
    restoreYouHeardIt(ctx)
    for (const door of classroomDoors) {
      expect(door.isClosed()).toBe(true)
    }
    ctx.floor.dispose()
  })

  it('restores idempotently and disposes anomaly-owned resources', () => {
    const ctx = setup()
    const sharedMat = ctx.floor.materials.whiteboard
    const uuid = sharedMat.uuid
    applyYouHeardIt(ctx)
    const state = getYouHeardItState(ctx.floor)!
    const textures = state.layers.map((l) => l.texture)
    restoreYouHeardIt(ctx)
    expect(getYouHeardItState(ctx.floor)).toBeUndefined()
    restoreYouHeardIt(ctx) // idempotent
    for (const room of YOU_HEARD_IT_ROOMS) {
      const entity = resolveBoardEntity(ctx.floor, room)!
      const surface = resolveWhiteboardSurface(entity)!
      let overlays = 0
      surface.traverse((o) => {
        if (o.name.startsWith('anomaly.you_heard_it.writing.')) {
          overlays += 1
        }
      })
      expect(overlays).toBe(0)
    }
    expect(ctx.floor.materials.whiteboard.uuid).toBe(uuid)
    expect(textures.every((t) => t.source !== undefined)).toBe(true)
    void textures
    ctx.floor.dispose()
  })

  it('survives compatibility cycles without leftover writing', () => {
    const ctx = setup()
    ctx.floor.materials.setDecay(0.5)
    const ids = [
      YOU_HEARD_IT_ID,
      THE_AUDIENCE_ID,
      STILL_WORKING_ID,
      THE_MISSING_ROOM_ID,
      THE_WATCHER_ID,
      null,
    ] as const
    for (const id of ids) {
      const result = ctx.director.applySpecific(id)
      if (id) {
        expect(result.present).toBe(true)
      } else {
        expect(result.present).toBe(false)
      }
      if (id !== YOU_HEARD_IT_ID) {
        expect(getYouHeardItState(ctx.floor)).toBeUndefined()
      }
    }
    expect(ctx.floor.materials.getDecay()).toBeCloseTo(0.5, 5)
    expect(ctx.world.getRecoveryCount()).toBe(0)
    ctx.floor.dispose()
  })

  it('repeated apply/restore does not grow writing layers', () => {
    const ctx = setup()
    for (let i = 0; i < 5; i += 1) {
      expect(applyYouHeardIt(ctx)).toBe(true)
      expect(getYouHeardItDiagnostics(ctx.floor).writingLayers).toBe(2)
      restoreYouHeardIt(ctx)
      expect(getYouHeardItState(ctx.floor)).toBeUndefined()
    }
    ctx.floor.dispose()
  })

  it('scores RETURN when active and keeps normal FORWARD correct', () => {
    expect(evaluateDecision('RETURN', true)).toBe('correct')
    expect(evaluateDecision('FORWARD', true)).toBe('incorrect')
    expect(evaluateDecision('FORWARD', false)).toBe('correct')
  })

  it('DEV applySpecific does not require eligibility decay', () => {
    const ctx = setup()
    ctx.floor.materials.setDecay(0.05)
    expect(isYouHeardItEligible(ctx)).toBe(false)
    expect(ctx.director.applySpecific(YOU_HEARD_IT_ID).present).toBe(true)
    expect(getYouHeardItState(ctx.floor)?.layers.length).toBe(2)
    ctx.floor.dispose()
  })

  it('fires discovery thought once when approaching a board', () => {
    const ctx = setup(new Vector3(0, 0, 8))
    applyYouHeardIt(ctx)
    const encounters = new EncounterDirector(ctx.floor, () => ctx.doors)
    encounters.bindWorld(ctx.world)
    let thoughts = 0
    encounters.setYouHeardItHooks({
      onDiscoveryThought: () => {
        thoughts += 1
      },
    })

    // Still in corridor — no discovery yet.
    expect(updateYouHeardItEncounter(ctx, ctx.player)).toBe(false)
    encounters.update(0.1, ctx.player)
    expect(thoughts).toBe(0)

    // Enter ATA-204 near the whiteboard (board at −Z end).
    ctx.player.setFeetPosition(0, 0, -3.5)
    expect(updateYouHeardItEncounter(ctx, ctx.player)).toBe(true)
    expect(updateYouHeardItEncounter(ctx, ctx.player)).toBe(false)
    ctx.floor.dispose()
  })

  it('handwriting texture factory is deterministic and headless-safe', () => {
    const a = createWhiteboardHandwritingTexture({
      text: 'YOU HEARD IT.',
      seed: 1,
    })
    const b = createWhiteboardHandwritingTexture({
      text: 'YOU HEARD IT.',
      seed: 1,
    })
    expect(a.usesCanvas).toBe(false) // vitest/node
    expect(a.width).toBe(b.width)
    a.texture.dispose()
    b.texture.dispose()
  })

  it('forceNormalNext still allows a normal observation attempt', () => {
    const ctx = setup()
    ctx.director.forceNormalNext()
    const result = ctx.director.beginAttempt()
    expect(result.present).toBe(false)
    expect(result.id).toBeNull()
    ctx.floor.dispose()
  })
})

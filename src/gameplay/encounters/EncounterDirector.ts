import { Vector3, type PerspectiveCamera } from 'three'
import type { DoorController } from '../../world/interaction/DoorController'
import type { PlayerCollider } from '../../physics/PlayerCollider'
import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import type { CollisionWorld } from '../../physics/CollisionWorld'
import {
  getStillWorkingDiagnostics,
  getStillWorkingState,
  updateStillWorkingEncounter,
} from '../anomalies/stillWorking'
import {
  getMissingRoomState,
  updateMissingRoomEncounter,
} from '../anomalies/theMissingRoom'
import {
  cancelTheWatcherEncounter,
  getWatcherDiagnostics,
  getWatcherRuntime,
  updateTheWatcherEncounter,
} from '../anomalies/theWatcher'
import {
  cancelYouHeardItEncounter,
  getYouHeardItDiagnostics,
  getYouHeardItState,
  updateYouHeardItEncounter,
} from '../anomalies/youHeardIt'
import {
  cancelBehindYouEncounter,
  getBehindYouDiagnostics,
  getBehindYouRuntime,
  updateBehindYouEncounter,
} from '../anomalies/behindYou'
import type { AnomalyContext } from '../anomalies/AnomalyDefinition'
import { getAllOpen, restoreAllOpen } from '../anomalies/theyreAllOpen'
import type { StairSide } from '../loop/LoopConfig'

interface ScheduledAction {
  id: string
  remaining: number
  attemptId: number
  run: () => void
}

export type StillWorkingEncounterUiHook = {
  onRoomTriggered?: (roomLabel: string, isSecondRoom: boolean) => void
  onFirstMonitorActivated?: (roomLabel: string) => void
}

export type MissingRoomEncounterUiHook = {
  onMemoryThought?: () => void
}

export type YouHeardItEncounterUiHook = {
  onDiscoveryThought?: () => void
}

/**
 * Lightweight gameplay-time encounter scheduler.
 * Owns attempt-scoped delayed actions (closing_door slam, still_working banks).
 */
export class EncounterDirector {
  private actions: ScheduledAction[] = []
  private fired = new Set<string>()
  private paused = false
  private attemptId = 0
  private readonly scratch = new Vector3()
  private stillWorkingHooks: StillWorkingEncounterUiHook | null = null
  private missingRoomHooks: MissingRoomEncounterUiHook | null = null
  private youHeardItHooks: YouHeardItEncounterUiHook | null = null

  private readonly floor: UniversityFloorBuild
  private readonly getDoors: () => DoorController[]
  private world: CollisionWorld | null = null
  private camera: PerspectiveCamera | null = null
  private playerRef: PlayerCollider | null = null
  private entrySide: StairSide | null = null

  constructor(
    floor: UniversityFloorBuild,
    getDoors: () => DoorController[],
  ) {
    this.floor = floor
    this.getDoors = getDoors
  }

  /** Optional collision world for anomaly context helpers. */
  bindWorld(world: CollisionWorld): void {
    this.world = world
  }

  /** Live camera for observation-reactive anomalies (The Watcher). */
  bindCamera(camera: PerspectiveCamera): void {
    this.camera = camera
  }

  /** Observation entry side for Behind You directionality. */
  setEntrySide(side: StairSide | null): void {
    this.entrySide = side
  }

  setStillWorkingHooks(hooks: StillWorkingEncounterUiHook | null): void {
    this.stillWorkingHooks = hooks
  }

  setMissingRoomHooks(hooks: MissingRoomEncounterUiHook | null): void {
    this.missingRoomHooks = hooks
  }

  setYouHeardItHooks(hooks: YouHeardItEncounterUiHook | null): void {
    this.youHeardItHooks = hooks
  }

  /** @deprecated use setStillWorkingHooks */
  setThoughtHook(
    hook: ((roomLabel: string, isSecondRoom: boolean) => void) | null,
  ): void {
    this.stillWorkingHooks = hook
      ? { onRoomTriggered: hook }
      : null
  }

  setAttemptId(id: number): void {
    this.attemptId = id
  }

  getAttemptId(): number {
    return this.attemptId
  }

  pause(): void {
    this.paused = true
  }

  resume(): void {
    this.paused = false
  }

  cancelAttempt(): void {
    this.actions = this.actions.filter((a) => a.attemptId !== this.attemptId)
    // Drop once-keys for this attempt so a replaced DEV anomaly can reschedule.
    const prefix = `still_working_${this.attemptId}_`
    const closing = `closing_door_${this.attemptId}`
    for (const key of [...this.fired]) {
      if (key.startsWith(prefix) || key === closing) {
        this.fired.delete(key)
      }
    }
    cancelTheWatcherEncounter(this.floor)
    cancelYouHeardItEncounter(this.floor)
    cancelBehindYouEncounter(this.floor)
    restoreAllOpen(this.floor)
  }

  reset(): void {
    restoreAllOpen(this.floor)
    this.actions.length = 0
    this.fired.clear()
    this.attemptId = 0
    this.entrySide = null
    this.playerRef = null
    this.paused = false
  }

  schedule(
    id: string,
    delaySeconds: number,
    run: () => void,
    onceKey?: string,
  ): void {
    if (onceKey && this.fired.has(onceKey)) {
      return
    }
    if (onceKey) {
      this.fired.add(onceKey)
    }
    this.actions.push({
      id,
      remaining: delaySeconds,
      attemptId: this.attemptId,
      run,
    })
  }

  private anomalyContext(player: PlayerCollider): AnomalyContext | null {
    if (!this.world) {
      return null
    }
    return {
      floor: this.floor,
      world: this.world,
      doors: this.getDoors(),
      player,
      camera: this.camera,
      entrySide: this.entrySide,
    }
  }

  update(deltaSeconds: number, player: PlayerCollider): void {
    this.playerRef = player
    if (this.paused) {
      return
    }

    // Closing-door anomaly: approach ATA-206 → slam.
    if (this.floor.group.userData._closingDoorAnomaly) {
      const door = this.getDoors().find(
        (d) => d.build.entityId === 'classroom.second.door.main',
      )
      if (door && !door.isClosed()) {
        const feet = player.getFeetPosition(this.scratch)
        const opening = this.floor.corridor.openings.secondClassroomDoor
        const dist = Math.hypot(feet.x - opening.x, feet.z - opening.z)
        if (dist < 2.4) {
          this.schedule(
            'closing_door_slam',
            0.05,
            () => {
              door.slamClosed(player)
            },
            `closing_door_${this.attemptId}`,
          )
        }
      }
    }

    // Still Working — per-classroom proximity cascades (independent).
    if (getStillWorkingState(this.floor)) {
      const ctx = this.anomalyContext(player)
      if (ctx) {
        updateStillWorkingEncounter(
          ctx,
          player,
          {
            schedule: (id, delay, run, onceKey) =>
              this.schedule(id, delay, run, onceKey),
            attemptId: this.attemptId,
          },
          this.stillWorkingHooks ?? undefined,
          deltaSeconds,
        )
      }
    }

    // The Missing Room — sparse ATA-204 memory thought near the sealed door.
    if (getMissingRoomState(this.floor)) {
      const ctx = this.anomalyContext(player)
      if (ctx) {
        updateMissingRoomEncounter(ctx, () => {
          this.missingRoomHooks?.onMemoryThought?.()
        })
      }
    }

    // The Watcher — unobserved chair orientation / approach.
    if (getWatcherRuntime(this.floor)) {
      const ctx = this.anomalyContext(player)
      if (ctx) {
        updateTheWatcherEncounter(ctx, player, this.camera, deltaSeconds)
      }
    }

    // You Heard It — sparse discovery thought near written boards.
    if (getYouHeardItState(this.floor)) {
      const ctx = this.anomalyContext(player)
      if (ctx && updateYouHeardItEncounter(ctx, player)) {
        this.youHeardItHooks?.onDiscoveryThought?.()
      }
    }

    // Behind You — corridor lights extinguish behind valid movement.
    if (getBehindYouRuntime(this.floor)) {
      const ctx = this.anomalyContext(player)
      if (ctx) {
        updateBehindYouEncounter(ctx, player, deltaSeconds, this.entrySide)
      }
    }

    const openDoors = getAllOpen(this.floor)
    if (openDoors) {
      const ctx = this.anomalyContext(player)
      if (ctx) openDoors.update(ctx, deltaSeconds)
    }

    const next: ScheduledAction[] = []
    for (const action of this.actions) {
      if (action.attemptId !== this.attemptId) {
        continue
      }
      action.remaining -= deltaSeconds
      if (action.remaining <= 0) {
        action.run()
      } else {
        next.push(action)
      }
    }
    this.actions = next
  }

  getDebug(): Record<string, unknown> {
    const still = getStillWorkingState(this.floor)
      ? getStillWorkingDiagnostics(this.floor)
      : null
    const watcher = getWatcherRuntime(this.floor)
      ? getWatcherDiagnostics(this.floor, this.playerRef ?? undefined)
      : null
    const youHeard = getYouHeardItState(this.floor)
      ? getYouHeardItDiagnostics(this.floor)
      : null
    const behind = getBehindYouRuntime(this.floor)
      ? getBehindYouDiagnostics(this.floor, this.playerRef ?? undefined)
      : null
    return {
      queued: this.actions.map((a) => a.id),
      fired: [...this.fired],
      paused: this.paused,
      attemptId: this.attemptId,
      stillWorking: still,
      theWatcher: watcher,
      youHeardIt: youHeard,
      behindYou: behind,
      theyreAllOpen: getAllOpen(this.floor)?.diagnostics() ?? null,
      playerPresent: this.playerRef !== null,
    }
  }
}

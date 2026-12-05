import { Vector3 } from 'three'
import type { DoorController } from '../../world/interaction/DoorController'
import type { PlayerCollider } from '../../physics/PlayerCollider'
import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'

interface ScheduledAction {
  id: string
  remaining: number
  attemptId: number
  run: () => void
}

/**
 * Lightweight gameplay-time encounter scheduler.
 * Initial encounter: proximity door slam for closing_door anomaly.
 */
export class EncounterDirector {
  private actions: ScheduledAction[] = []
  private fired = new Set<string>()
  private paused = false
  private attemptId = 0
  private readonly scratch = new Vector3()

  private readonly floor: UniversityFloorBuild
  private readonly getDoors: () => DoorController[]

  constructor(
    floor: UniversityFloorBuild,
    getDoors: () => DoorController[],
  ) {
    this.floor = floor
    this.getDoors = getDoors
  }

  setAttemptId(id: number): void {
    this.attemptId = id
  }

  pause(): void {
    this.paused = true
  }

  resume(): void {
    this.paused = false
  }

  cancelAttempt(): void {
    this.actions = this.actions.filter((a) => a.attemptId !== this.attemptId)
  }

  reset(): void {
    this.actions.length = 0
    this.fired.clear()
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

  update(deltaSeconds: number, player: PlayerCollider): void {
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
    return {
      queued: this.actions.map((a) => a.id),
      fired: [...this.fired],
    }
  }
}

import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import {
  noticeboardForStage,
  stageFromFloor,
  type NarrativeStage,
} from './narrativeContent'
import type { ThoughtController } from './ThoughtController'
import type { DecisionKind } from '../progression/RouteDecision'

/**
 * Persistent story development — survives wrong-route floor resets.
 * Onboarding thoughts are separate from deeper guilt beats.
 */
export class NarrativeDirector {
  private highestStage: NarrativeStage = 8
  private boardsApplied = false
  private firstCorrectDone = false
  private firstIncorrectDone = false
  private teachingHintDone = false

  private readonly floor: UniversityFloorBuild
  private readonly thoughts: ThoughtController

  constructor(floor: UniversityFloorBuild, thoughts: ThoughtController) {
    this.floor = floor
    this.thoughts = thoughts
  }

  reset(): void {
    this.highestStage = 8
    this.boardsApplied = false
    this.firstCorrectDone = false
    this.firstIncorrectDone = false
    this.teachingHintDone = false
    this.applyNoticeboards()
    this.thoughts.setHighestStage(8)
  }

  getHighestStage(): NarrativeStage {
    return this.highestStage
  }

  /** Call after progression floor changes (uses logical floor, not resets upward). */
  syncFromFloor(logicalFloor: number, floorReset: boolean): void {
    const stage = stageFromFloor(logicalFloor)
    if (!floorReset) {
      if (stage < this.highestStage) {
        this.highestStage = stage
      }
    }
    this.thoughts.setHighestStage(this.highestStage)
    this.applyNoticeboards()
  }

  unlockStage(stage: NarrativeStage): void {
    if (stage < this.highestStage) {
      this.highestStage = stage
      this.thoughts.setHighestStage(this.highestStage)
      this.applyNoticeboards()
    }
  }

  onPrologueStart(): void {
    this.thoughts.tryTrigger('wake.fell_asleep', 20)
    this.thoughts.tryTrigger('wake.go_home', 10)
  }

  onFirstLoop(): void {
    this.thoughts.tryTrigger('loop.first', 30)
    this.thoughts.tryTrigger('loop.still_eight', 25)
    // Full rules wait until teaching / failure — avoid spoiling before observation.
  }

  onTeachingAnomaly(): void {
    if (this.teachingHintDone) {
      return
    }
    this.teachingHintDone = true
    this.thoughts.tryTrigger('teach.anomaly', 40)
  }

  onScoredDecision(
    result: 'correct' | 'incorrect',
    decision: DecisionKind,
    floor: number,
    incorrectCount: number,
  ): void {
    const wasIncorrect = result === 'incorrect'
    this.syncFromFloor(floor, wasIncorrect)

    if (result === 'correct' && !this.firstCorrectDone) {
      this.firstCorrectDone = true
      if (decision === 'RETURN') {
        this.thoughts.tryTrigger('success.return', 35)
      } else {
        this.thoughts.tryTrigger('success.forward', 35)
      }
    }

    if (result === 'incorrect' && !this.firstIncorrectDone) {
      this.firstIncorrectDone = true
      this.thoughts.tryTrigger('fail.eight_again', 36)
      this.thoughts.tryTrigger('rules.clarification', 34)
    } else if (incorrectCount >= 2) {
      this.thoughts.tryTrigger('rules.clarification', 34)
    }

    // Deeper story beats only after the player has left the pure teaching band.
    if (this.highestStage <= 6) {
      this.thoughts.tryTrigger('uncertainty.someone', 2)
    }
    if (this.highestStage <= 6) {
      this.thoughts.tryTrigger('memory.heard', 2)
    }
    if (this.highestStage <= 5) {
      this.thoughts.tryTrigger('denial.not', 2)
    }
    if (this.highestStage <= 4) {
      this.thoughts.tryTrigger('defence.didnt_know', 2)
    }
    if (this.highestStage <= 3) {
      this.thoughts.tryTrigger('admit.knew', 2)
    }
    if (this.highestStage <= 2) {
      this.thoughts.tryTrigger('guilt.business', 2)
    }
    if (this.highestStage <= 1) {
      this.thoughts.tryTrigger('regret.could', 2)
    }
  }

  /** @deprecated prefer onScoredDecision */
  onFloorChanged(floor: number, wasIncorrect: boolean): void {
    this.syncFromFloor(floor, wasIncorrect)
  }

  onFinalSequence(): void {
    this.unlockStage(1)
    this.thoughts.tryTrigger('final.heard_you', 50)
  }

  applyNoticeboards(): void {
    const content = noticeboardForStage(this.highestStage)
    for (const board of this.floor.propApis.noticeboards) {
      board.setContent(content)
    }
    this.boardsApplied = true
  }

  getDebug(): Record<string, unknown> {
    return {
      highestStage: this.highestStage,
      boardsApplied: this.boardsApplied,
      deliveredThoughts: this.thoughts.getDeliveredIds(),
      firstCorrectDone: this.firstCorrectDone,
      firstIncorrectDone: this.firstIncorrectDone,
      teachingHintDone: this.teachingHintDone,
    }
  }
}

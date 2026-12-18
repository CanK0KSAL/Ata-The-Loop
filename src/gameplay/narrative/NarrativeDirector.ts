import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import {
  noticeboardForStage,
  stageFromFloor,
  type NarrativeStage,
} from './narrativeContent'
import type { ThoughtController } from './ThoughtController'

export class NarrativeDirector {
  private highestStage: NarrativeStage = 8
  private boardsApplied = false

  private readonly floor: UniversityFloorBuild
  private readonly thoughts: ThoughtController

  constructor(floor: UniversityFloorBuild, thoughts: ThoughtController) {
    this.floor = floor
    this.thoughts = thoughts
  }

  reset(): void {
    this.highestStage = 8
    this.boardsApplied = false
    this.applyNoticeboards()
    this.thoughts.setHighestStage(8)
  }

  getHighestStage(): NarrativeStage {
    return this.highestStage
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
  }

  onDescent(floor: number): void {
    this.unlockStage(stageFromFloor(floor))
    // Only queue the current floor's beat. A quick descent can interrupt it.
    switch (floor) {
      case 6:
        this.thoughts.tryTrigger('uncertainty.someone', 2)
        this.thoughts.tryTrigger('memory.heard', 2)
        break
      case 5:
        this.thoughts.tryTrigger('denial.not', 2)
        break
      case 4:
        this.thoughts.tryTrigger('defence.didnt_know', 2)
        break
      case 3:
        this.thoughts.tryTrigger('admit.knew', 2)
        break
      case 2:
        this.thoughts.tryTrigger('guilt.business', 2)
        break
      case 1:
        this.thoughts.tryTrigger('regret.could', 2)
        break
    }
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
    }
  }
}

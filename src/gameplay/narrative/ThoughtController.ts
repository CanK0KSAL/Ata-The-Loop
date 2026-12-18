import { THOUGHTS, type NarrativeStage } from './narrativeContent'

export interface ThoughtPresenter {
  show(text: string): void
  hide(): void
  setEnabled(enabled: boolean): void
}

interface QueuedThought {
  id: string
  text: string
  durationMs: number
  priority: number
}

/**
 * Internal-thought subtitles — deliberate silence device, not missing VO.
 */
export class ThoughtController {
  private readonly delivered = new Set<string>()
  private queue: QueuedThought[] = []
  private active: QueuedThought | null = null
  private remainingMs = 0
  private paused = false
  private enabled = true
  private highestStage: NarrativeStage = 8

  private readonly presenter: ThoughtPresenter

  constructor(presenter: ThoughtPresenter) {
    this.presenter = presenter
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    this.presenter.setEnabled(enabled)
    if (!enabled) {
      this.clearVisual()
    }
  }

  setHighestStage(stage: NarrativeStage): void {
    this.highestStage = stage
  }

  reset(): void {
    this.delivered.clear()
    this.clearPending()
    this.highestStage = 8
    this.paused = false
  }

  /** End in-flight presentation without losing delivery history or preferences. */
  clearPending(): void {
    this.queue.length = 0
    this.clearVisual()
  }

  pause(): void {
    this.paused = true
  }

  resume(): void {
    this.paused = false
  }

  tryTrigger(id: string, priority = 0): boolean {
    const def = THOUGHTS.find((t) => t.id === id)
    if (!def) {
      return false
    }
    // Stage unlock: thought available when narrative has reached at least as deep as minStage
    // (lower number = deeper). highestStage tracks deepest unlocked (1 = deepest).
    if (this.highestStage > def.minStage) {
      return false
    }
    if (this.delivered.has(def.id)) {
      return false
    }
    if (this.active?.id === def.id || this.queue.some((q) => q.id === def.id)) {
      return false
    }
    this.queue.push({
      id: def.id,
      text: def.text,
      durationMs: def.durationMs,
      priority,
    })
    this.queue.sort((a, b) => b.priority - a.priority)
    return true
  }

  /** Peek active / queued ids for tests (order of upcoming delivery). */
  getPendingIds(): string[] {
    const ids: string[] = []
    if (this.active) {
      ids.push(this.active.id)
    }
    for (const q of this.queue) {
      ids.push(q.id)
    }
    return ids
  }

  update(deltaSeconds: number): void {
    if (this.paused || !this.enabled) {
      return
    }
    if (this.active) {
      this.remainingMs -= deltaSeconds * 1000
      if (this.remainingMs <= 0) {
        this.delivered.add(this.active.id)
        this.clearVisual()
      }
      return
    }
    const next = this.queue.shift()
    if (!next) {
      return
    }
    this.active = next
    this.remainingMs = next.durationMs
    this.presenter.show(next.text)
  }

  getDeliveredIds(): string[] {
    return [...this.delivered]
  }

  private clearVisual(): void {
    this.active = null
    this.remainingMs = 0
    this.presenter.hide()
  }
}

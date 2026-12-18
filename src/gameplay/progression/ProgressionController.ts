export interface ProgressionSnapshot {
  phase: 'PROLOGUE' | 'DESCENT' | 'VICTORY'
  floor: number
  visitId: number
  repetitionComplete: boolean
  completedDescents: number
  descentAvailable: boolean
  blockReason: string | null
}

const START_FLOOR = 8

/** The physical loop numbers successful transfers from one, including the repetition. */
export class ProgressionController {
  private visitId = 0
  private visitToken = Symbol()
  private gate: { reason: string } | null = null

  getSnapshot(): ProgressionSnapshot {
    const completedDescents = Math.max(0, this.visitId - 1)
    const floor = START_FLOOR - completedDescents
    return {
      phase: this.visitId === 0 ? 'PROLOGUE' : floor === 0 ? 'VICTORY' : 'DESCENT',
      floor,
      visitId: this.visitId,
      repetitionComplete: this.visitId > 0,
      completedDescents,
      descentAvailable: this.canDescend(),
      blockReason: this.gate?.reason ?? null,
    }
  }

  canDescend(): boolean {
    return this.visitId <= START_FLOOR && !this.gate
  }

  /** Capture at encounter start. Even the same floor on a replay has a new token. */
  getVisitToken(): symbol {
    return this.visitToken
  }

  /** One named owner per visit. Use the same release function on completion or cancellation. */
  blockDescent(visit: symbol, reason: string): (() => void) | null {
    if (visit !== this.visitToken || !this.canDescend() || !reason.trim()) return null
    const gate = { reason }
    this.gate = gate
    return () => {
      if (this.gate === gate) this.gate = null
    }
  }

  commitDescent(iteration: number): ProgressionSnapshot | null {
    if (iteration !== this.visitId + 1 || !this.canDescend()) return null
    this.visitId = iteration
    this.visitToken = Symbol()
    return this.getSnapshot()
  }

  reset(): void {
    this.visitId = 0
    this.visitToken = Symbol()
    this.gate = null
  }
}

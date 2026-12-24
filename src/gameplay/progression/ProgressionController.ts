export interface ProgressionSnapshot {
  phase: 'PROLOGUE' | 'DESCENT' | 'VICTORY'
  floor: number
  visitId: number
  completedDescents: number
  descentAvailable: boolean
  blockReason: string | null
}

const START_FLOOR = 8

/** The physical loop numbers successful transfers from one. */
export class ProgressionController {
  private readonly gateChanged?: (blocked: boolean) => void

  constructor(gateChanged?: (blocked: boolean) => void) { this.gateChanged = gateChanged }

  private visitId = 0
  private visitToken = Symbol()
  private gate: { reason: string } | null = null

  getSnapshot(): ProgressionSnapshot {
    const completedDescents = this.visitId
    const floor = START_FLOOR - completedDescents
    return {
      phase: this.visitId === 0 ? 'PROLOGUE' : floor === 0 ? 'VICTORY' : 'DESCENT',
      floor,
      visitId: this.visitId,
      completedDescents,
      descentAvailable: this.canDescend(),
      blockReason: this.gate?.reason ?? null,
    }
  }

  canDescend(): boolean {
    return this.visitId < START_FLOOR && !this.gate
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
    this.gateChanged?.(true)
    return () => {
      if (this.gate !== gate) return
      this.gate = null
      this.gateChanged?.(false)
    }
  }

  commitDescent(iteration: number): ProgressionSnapshot | null {
    if (iteration !== this.visitId + 1 || !this.canDescend()) return null
    this.visitId = iteration
    this.visitToken = Symbol()
    return this.getSnapshot()
  }

  reset(): void {
    if (this.gate) this.gateChanged?.(false)
    this.visitId = 0
    this.visitToken = Symbol()
    this.gate = null
  }
}

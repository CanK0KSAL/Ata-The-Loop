import { ANOMALY_CATALOGUE } from './anomalyCatalogue'
import type {
  AnomalyContext,
  AnomalyDefinition,
  AnomalyDevApplyOptions,
} from './AnomalyDefinition'

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Exactly 0 or 1 decision-relevant anomaly per observation attempt.
 */
export class AnomalyDirector {
  private active: AnomalyDefinition | null = null
  private recent: string[] = []
  private rng: () => number
  private forcedId: string | null = null
  private forceNormal = false
  private teachingDone = false
  private scoredAttemptsStarted = 0
  private consecutiveNormal = 0
  private consecutiveAnomaly = 0
  private selectionSalt = 0

  private readonly ctx: AnomalyContext

  constructor(ctx: AnomalyContext, seed = 0xa7a17) {
    this.ctx = ctx
    this.rng = mulberry32(seed)
  }

  private nextSelectionSalt(): number {
    this.selectionSalt =
      (this.selectionSalt + 1 + Math.floor(this.rng() * 97)) >>> 0
    this.ctx.selectionSalt = this.selectionSalt
    return this.selectionSalt
  }

  setSeed(seed: number): void {
    this.rng = mulberry32(seed)
  }

  forceNormalNext(): void {
    this.forceNormal = true
    this.forcedId = null
  }

  forceAnomaly(id: string): void {
    this.forcedId = id
    this.forceNormal = false
  }

  clearForce(): void {
    this.forcedId = null
    this.forceNormal = false
  }

  /**
   * Replace the active anomaly on the current attempt (DEV/tests).
   * Does not advance selection counters.
   * Optional `options.target` selects classroom for multi-target anomalies.
   */
  applySpecific(
    id: string | null,
    options?: AnomalyDevApplyOptions,
  ): {
    present: boolean
    id: string | null
    teaching: boolean
    rejectedReason?: string
  } {
    this.restoreActive()
    this.ctx.devApplyOptions = undefined
    if (id === null) {
      return { present: false, id: null, teaching: false }
    }
    const chosen = ANOMALY_CATALOGUE.find((a) => a.id === id) ?? null
    if (!chosen) {
      return { present: false, id: null, teaching: false }
    }
    this.ctx.devApplyOptions = options
    this.nextSelectionSalt()
    // DEV may force past isEligible, but never past hard canApply failures.
    if (chosen.canApply && !chosen.canApply(this.ctx)) {
      const reason =
        options?.target && id === 'the_missing_room'
          ? `target ${options.target} unavailable or occupied`
          : 'canApply failed'
      this.ctx.devApplyOptions = undefined
      return {
        present: false,
        id: null,
        teaching: false,
        rejectedReason: reason,
      }
    }
    try {
      chosen.apply(this.ctx)
    } catch {
      this.ctx.devApplyOptions = undefined
      return { present: false, id: null, teaching: false }
    }
    this.ctx.devApplyOptions = undefined
    this.active = chosen
    return {
      present: true,
      id: chosen.id,
      teaching: chosen.difficulty === 'teaching',
    }
  }

  getTeachingAnomalyId(): string | null {
    return ANOMALY_CATALOGUE.find((a) => a.difficulty === 'teaching')?.id ?? null
  }

  getActiveId(): string | null {
    return this.active?.id ?? null
  }

  getContext(): AnomalyContext {
    return this.ctx
  }

  getAvailable(): AnomalyDefinition[] {
    return ANOMALY_CATALOGUE.filter(
      (a) =>
        !a.requiresAudio &&
        (!a.canApply || a.canApply(this.ctx)) &&
        (!a.isEligible || a.isEligible(this.ctx)),
    )
  }

  restoreActive(): void {
    if (!this.active) {
      return
    }
    this.active.restore(this.ctx)
    this.active = null
  }

  /**
   * Select and apply for a new observation attempt.
   * Returns whether an anomaly is present.
   */
  beginAttempt(options: { teaching?: boolean } = {}): {
    present: boolean
    id: string | null
    teaching: boolean
  } {
    this.restoreActive()
    this.scoredAttemptsStarted += 1

    let chosen: AnomalyDefinition | null = null
    let asTeaching = false
    const available = this.getAvailable().filter(
      (a) => !this.recent.includes(a.id) || this.recent.length >= availableCap(),
    )

    if (this.forceNormal) {
      chosen = null
      this.forceNormal = false
    } else if (this.forcedId) {
      const forced =
        ANOMALY_CATALOGUE.find((a) => a.id === this.forcedId) ?? null
      this.forcedId = null
      // Forced IDs bypass isEligible but still require canApply.
      if (forced && (!forced.canApply || forced.canApply(this.ctx))) {
        chosen = forced
      }
    } else if (options.teaching) {
      chosen =
        ANOMALY_CATALOGUE.find((a) => a.difficulty === 'teaching') ??
        available[0] ??
        null
      this.teachingDone = true
      asTeaching = true
    } else if (this.scoredAttemptsStarted === 1) {
      // First scored observation: normal baseline (discover floor decrement).
      chosen = null
    } else if (!this.teachingDone) {
      // Second scored attempt: guaranteed obvious teaching anomaly.
      chosen =
        ANOMALY_CATALOGUE.find((a) => a.difficulty === 'teaching') ??
        available[0] ??
        null
      this.teachingDone = true
      asTeaching = true
    } else {
      const wantAnomaly =
        this.consecutiveNormal >= 2
          ? true
          : this.consecutiveAnomaly >= 2
            ? false
            : this.rng() < 0.55
      if (wantAnomaly && available.length > 0) {
        const idx = Math.floor(this.rng() * available.length)
        chosen = available[idx] ?? null
      }
    }

    if (chosen) {
      if (chosen.canApply && !chosen.canApply(this.ctx)) {
        chosen = null
      }
    }

    if (chosen) {
      this.ctx.devApplyOptions = undefined
      this.nextSelectionSalt()
      try {
        chosen.apply(this.ctx)
      } catch {
        chosen = null
      }
    }

    if (chosen) {
      this.active = chosen
      this.recent = [...this.recent.filter((id) => id !== chosen!.id), chosen.id].slice(
        -4,
      )
      this.consecutiveAnomaly += 1
      this.consecutiveNormal = 0
      return {
        present: true,
        id: chosen.id,
        teaching: asTeaching || chosen.difficulty === 'teaching',
      }
    }

    this.consecutiveNormal += 1
    this.consecutiveAnomaly = 0
    return { present: false, id: null, teaching: false }
  }

  reset(): void {
    this.restoreActive()
    this.recent = []
    this.teachingDone = false
    this.scoredAttemptsStarted = 0
    this.consecutiveNormal = 0
    this.consecutiveAnomaly = 0
    this.clearForce()
  }

  getDebug(): Record<string, unknown> {
    return {
      active: this.active?.id ?? null,
      recent: [...this.recent],
      teachingDone: this.teachingDone,
    }
  }
}

function availableCap(): number {
  return Math.max(1, ANOMALY_CATALOGUE.filter((a) => !a.requiresAudio).length - 1)
}

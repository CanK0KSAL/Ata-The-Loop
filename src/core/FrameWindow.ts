/** DEV only. Sorting is deferred until the console requests a snapshot. */
export class FrameWindow {
  private readonly durations = new Float64Array(120)
  private previous: number | undefined
  private count = 0
  private next = 0

  reset() {
    this.previous = undefined
    this.count = this.next = 0
  }

  sample(now: number, active: boolean) {
    const start = this.previous
    this.previous = active ? now : undefined
    if (!active || start === undefined || now <= start || now - start > 2000) return
    this.durations[this.next] = now - start
    this.next = (this.next + 1) % this.durations.length
    this.count = Math.min(this.durations.length, this.count + 1)
  }

  snapshot() {
    const samples = this.count
    if (!samples) return { samples, fps: null, averageMs: null, p50Ms: null, p95Ms: null, p99Ms: null }
    const sorted = this.durations.slice(0, samples).sort()
    const averageMs = sorted.reduce((sum, dt) => sum + dt, 0) / samples
    const rank = (p: number) => sorted[Math.ceil(samples * p) - 1]
    return { samples, fps: 1000 / averageMs, averageMs, p50Ms: rank(0.5), p95Ms: rank(0.95), p99Ms: rank(0.99) }
  }
}

/**
 * Observation baseline = canonical world + narrative + persistent decay + atmosphere.
 * Attempt anomalies layer on top and must restore without wiping baseline.
 */
export interface WorldBaselineSnapshot {
  narrativeStage: number
  atmosphereProfile: string
  lightingProfile: string
  /** Persistent environmental decay 0–1 (survives wrong-route floor reset). */
  peakDecay: number
}

export function describeBaseline(
  narrativeStage: number,
  atmosphereProfile: string,
  lightingProfile: string,
  peakDecay = 0,
): WorldBaselineSnapshot {
  return { narrativeStage, atmosphereProfile, lightingProfile, peakDecay }
}

/**
 * Observation baseline = canonical world + narrative + atmosphere.
 * Attempt anomalies layer on top and must restore without wiping baseline.
 */
export interface WorldBaselineSnapshot {
  narrativeStage: number
  atmosphereProfile: string
  lightingProfile: string
}

export function describeBaseline(
  narrativeStage: number,
  atmosphereProfile: string,
  lightingProfile: string,
): WorldBaselineSnapshot {
  return { narrativeStage, atmosphereProfile, lightingProfile }
}

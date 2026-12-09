export type AtmosphereProfileId =
  | 'PRISTINE'
  | 'NEGLECTED'
  | 'ABANDONED'
  | 'DETERIORATED'
  | 'FINAL_SILENCE'

export interface TensionState {
  ambientGain: number
  eventDensity: number
  lightingScale: number
  decay: number
}

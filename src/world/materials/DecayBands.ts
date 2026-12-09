import type { MaterialVariantId } from './MaterialTypes'

/** Map continuous decay 0–1 onto discrete material variant bands. */
export function materialVariantFromDecay(decay: number): MaterialVariantId {
  if (decay <= 0.02) {
    return 'PRISTINE'
  }
  if (decay < 0.32) {
    return 'NEGLECTED'
  }
  if (decay < 0.58) {
    return 'ABANDONED'
  }
  return 'DETERIORATED'
}

export type AudioCategory =
  | 'ambience'
  | 'environment'
  | 'interaction'
  | 'horror'
  | 'footstep'

export interface AudioAssetEntry {
  id: string
  path: string | null
  category: AudioCategory
  available: boolean
  gain: number
  positional: boolean
  loop: boolean
  refDistance?: number
  attribution?: string
}

/**
 * Data-driven manifest. Paths are relative to Vite `base`.
 * No assets are bundled in Week 1 — entries mark availability false.
 */
export const AUDIO_MANIFEST: AudioAssetEntry[] = [
  {
    id: 'ambience.corridor',
    path: null,
    category: 'ambience',
    available: false,
    gain: 0.3,
    positional: false,
    loop: true,
  },
  {
    id: 'door.open',
    path: null,
    category: 'interaction',
    available: false,
    gain: 0.5,
    positional: true,
    loop: false,
    refDistance: 2,
  },
  {
    id: 'door.close',
    path: null,
    category: 'interaction',
    available: false,
    gain: 0.5,
    positional: true,
    loop: false,
  },
  {
    id: 'footstep.concrete',
    path: null,
    category: 'footstep',
    available: false,
    gain: 0.25,
    positional: false,
    loop: false,
  },
]

export function lookupAudio(id: string): AudioAssetEntry | undefined {
  return AUDIO_MANIFEST.find((e) => e.id === id)
}

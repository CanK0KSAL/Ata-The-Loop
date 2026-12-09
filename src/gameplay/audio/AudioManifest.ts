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
  // Still Working — future licensed SFX (safe no-op until available).
  {
    id: 'still_working.first_monitor',
    path: null,
    category: 'horror',
    available: false,
    gain: 0.35,
    positional: true,
    loop: false,
    refDistance: 4,
  },
  {
    id: 'still_working.bank',
    path: null,
    category: 'horror',
    available: false,
    gain: 0.25,
    positional: true,
    loop: false,
    refDistance: 5,
  },
  {
    id: 'still_working.fan',
    path: null,
    category: 'ambience',
    available: false,
    gain: 0.2,
    positional: true,
    loop: true,
    refDistance: 6,
  },
  {
    id: 'still_working.keyboard',
    path: null,
    category: 'horror',
    available: false,
    gain: 0.2,
    positional: true,
    loop: false,
    refDistance: 4,
  },
]

export function lookupAudio(id: string): AudioAssetEntry | undefined {
  return AUDIO_MANIFEST.find((e) => e.id === id)
}

import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from 'three'
import {
  availableTextureAssets,
  lookupTextureAsset,
  resolveTextureUrl,
  TEXTURE_MANIFEST,
} from './TextureManifest'
import type { TextureAssetDefinition, TextureAssetId } from './MaterialTypes'

export type TextureLoadState = 'idle' | 'loading' | 'loaded' | 'failed' | 'procedural'

interface CacheEntry {
  texture: Texture
  state: TextureLoadState
  def: TextureAssetDefinition
  refCount: number
  owned: boolean
}

/**
 * Shared texture cache. Deduplicates loads; owns disposal of loaded/procedural maps.
 * Does not mutate Texture.repeat per-mesh — use SurfaceMapping UVs instead.
 */
export class TextureLibrary {
  private readonly cache = new Map<TextureAssetId, CacheEntry>()
  private readonly loader: TextureLoader | null
  private loadPromise: Promise<void> | null = null
  private maxAnisotropy = 4

  constructor(loader?: TextureLoader | null) {
    this.loader =
      loader === undefined
        ? typeof document !== 'undefined'
          ? new TextureLoader()
          : null
        : loader
  }

  setMaxAnisotropy(value: number): void {
    const next = Math.max(1, value)
    if (this.maxAnisotropy === next) return
    this.maxAnisotropy = next
    for (const { texture, state } of this.cache.values()) {
      if (state !== 'loaded' || texture.anisotropy === next) continue
      texture.anisotropy = next
      texture.needsUpdate = true
    }
  }

  getState(id: TextureAssetId): TextureLoadState {
    return this.cache.get(id)?.state ?? 'idle'
  }

  get(id: TextureAssetId): Texture | null {
    return this.cache.get(id)?.texture ?? null
  }

  getOrProcedural(id: TextureAssetId): Texture {
    const existing = this.cache.get(id)
    if (existing) {
      return existing.texture
    }
    const def = lookupTextureAsset(id)
    if (!def) {
      return this.createProceduralFallback(id, {
        id,
        path: null,
        role: 'albedo',
        isColorData: true,
        availability: 'procedural',
        wrap: 'repeat',
      })
    }
    return this.createProceduralFallback(id, def)
  }

  /**
   * Preload all available file-backed textures. Safe to call multiple times.
   * Failed assets keep procedural fallbacks — never rejects.
   */
  async preloadAvailable(): Promise<void> {
    if (this.loadPromise) {
      return this.loadPromise
    }
    this.loadPromise = this.loadAllInternal()
    try {
      await this.loadPromise
    } finally {
      // Allow retry after full failure batch if desired.
    }
  }

  private async loadAllInternal(): Promise<void> {
    const assets = availableTextureAssets()
    await Promise.all(assets.map((a) => this.loadOne(a)))
  }

  private async loadOne(def: TextureAssetDefinition): Promise<void> {
    if (this.cache.has(def.id) && this.cache.get(def.id)!.state === 'loaded') {
      return
    }
    if (!def.path || !this.loader) {
      this.createProceduralFallback(def.id, def)
      return
    }

    const url = resolveTextureUrl(def.path)
    this.cache.set(def.id, {
      texture: this.createProceduralFallback(def.id, def, false),
      state: 'loading',
      def,
      refCount: 1,
      owned: true,
    })

    try {
      const texture = await new Promise<Texture>((resolve, reject) => {
        this.loader!.load(url, resolve, undefined, reject)
      })
      this.configureTexture(texture, def)
      const previous = this.cache.get(def.id)
      if (previous?.owned && previous.state !== 'loaded') {
        previous.texture.dispose()
      }
      this.cache.set(def.id, {
        texture,
        state: 'loaded',
        def,
        refCount: 1,
        owned: true,
      })
    } catch {
      // Keep procedural fallback already installed.
      const entry = this.cache.get(def.id)
      if (entry) {
        entry.state = 'failed'
      } else {
        this.createProceduralFallback(def.id, def)
        const e = this.cache.get(def.id)
        if (e) {
          e.state = 'failed'
        }
      }
    }
  }

  private configureTexture(texture: Texture, def: TextureAssetDefinition): void {
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    texture.generateMipmaps = true
    texture.minFilter = LinearMipmapLinearFilter
    texture.magFilter = LinearFilter
    texture.anisotropy = this.maxAnisotropy
    texture.colorSpace = def.isColorData ? SRGBColorSpace : NoColorSpace
    // Keep repeat at 1,1 — physical scale via mesh UVs.
    texture.repeat.set(1, 1)
    texture.needsUpdate = true
  }

  private createProceduralFallback(
    id: TextureAssetId,
    def: TextureAssetDefinition,
    store = true,
  ): Texture {
    const seed = hashId(id)
    const texture =
      def.role === 'normal'
        ? makeSeededNormal(seed)
        : def.role === 'roughness' || def.role === 'metalness' || def.role === 'ao'
          ? makeSeededScalar(seed, def.role === 'metalness' ? 40 : 160)
          : makeSeededAlbedo(seed, def.role)

    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    texture.repeat.set(1, 1)
    if (def.isColorData) {
      texture.colorSpace = SRGBColorSpace
    }
    texture.needsUpdate = true

    if (store) {
      this.cache.set(id, {
        texture,
        state: 'procedural',
        def,
        refCount: 1,
        owned: true,
      })
    }
    return texture
  }

  getDebug(): Record<string, unknown> {
    const entries: Record<string, string> = {}
    for (const [id, e] of this.cache) {
      entries[id] = e.state
    }
    return {
      cached: this.cache.size,
      manifest: TEXTURE_MANIFEST.length,
      available: availableTextureAssets().length,
      entries,
      failed: [...this.cache.values()].filter((e) => e.state === 'failed').map((e) => e.def.id),
      loaded: [...this.cache.values()].filter((e) => e.state === 'loaded').map((e) => e.def.id),
    }
  }

  dispose(): void {
    for (const entry of this.cache.values()) {
      if (entry.owned) {
        entry.texture.dispose()
      }
    }
    this.cache.clear()
    this.loadPromise = null
  }
}

function hashId(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function makeSeededAlbedo(seed: number, _role: string): Texture {
  if (typeof document === 'undefined') {
    const data = new Uint8Array([180, 175, 165, 255])
    const t = new DataTexture(data, 1, 1)
    t.colorSpace = SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rng = mulberry32(seed)
  ctx.fillStyle = '#b8b0a4'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 400; i += 1) {
    const s = 140 + Math.floor(rng() * 50)
    ctx.fillStyle = `rgba(${s},${s - 6},${s - 14},0.12)`
    ctx.fillRect(rng() * size, rng() * size, 1 + rng() * 2, 1 + rng() * 2)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function makeSeededNormal(seed: number): Texture {
  if (typeof document === 'undefined') {
    const data = new Uint8Array([128, 128, 255, 255])
    const t = new DataTexture(data, 1, 1)
    t.needsUpdate = true
    return t
  }
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rng = mulberry32(seed ^ 0x9e3779b9)
  const img = ctx.createImageData(size, size)
  for (let i = 0; i < size * size; i += 1) {
    const o = i * 4
    const nx = 128 + Math.floor((rng() - 0.5) * 12)
    const ny = 128 + Math.floor((rng() - 0.5) * 12)
    img.data[o] = nx
    img.data[o + 1] = ny
    img.data[o + 2] = 255
    img.data[o + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return new CanvasTexture(canvas)
}

function makeSeededScalar(seed: number, base: number): Texture {
  if (typeof document === 'undefined') {
    const data = new Uint8Array([base, base, base, 255])
    const t = new DataTexture(data, 1, 1)
    t.needsUpdate = true
    return t
  }
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rng = mulberry32(seed ^ 0x85ebca6b)
  const img = ctx.createImageData(size, size)
  for (let i = 0; i < size * size; i += 1) {
    const o = i * 4
    const v = Math.max(0, Math.min(255, base + Math.floor((rng() - 0.5) * 30)))
    img.data[o] = v
    img.data[o + 1] = v
    img.data[o + 2] = v
    img.data[o + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return new CanvasTexture(canvas)
}

/** Singleton used by Game for shared preload across restarts of the world. */
let sharedLibrary: TextureLibrary | null = null

export function getSharedTextureLibrary(): TextureLibrary {
  if (!sharedLibrary) {
    sharedLibrary = new TextureLibrary()
  }
  return sharedLibrary
}

export function resetSharedTextureLibrary(): void {
  sharedLibrary?.dispose()
  sharedLibrary = null
}

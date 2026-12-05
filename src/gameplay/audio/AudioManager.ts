import { lookupAudio, type AudioAssetEntry } from './AudioManifest'

export type AudioChannel = 'MASTER' | 'AMBIENCE' | 'SFX' | 'MUSIC'

export interface AudioBackend {
  resume(): Promise<void>
  suspend(): Promise<void>
  playOneShot(entry: AudioAssetEntry, channel: AudioChannel, gain: number): void
  stopAll(): void
  dispose(): void
}

/** Silent backend — used when assets are unavailable or WebAudio fails. */
export class SilentAudioBackend implements AudioBackend {
  async resume(): Promise<void> {
    /* no-op */
  }
  async suspend(): Promise<void> {
    /* no-op */
  }
  playOneShot(): void {
    /* no-op */
  }
  stopAll(): void {
    /* no-op */
  }
  dispose(): void {
    /* no-op */
  }
}

/**
 * Native Web Audio skeleton. Plays nothing until manifest paths are available.
 */
export class WebAudioBackend implements AudioBackend {
  private ctx: AudioContext | null = null
  private readonly gains = new Map<AudioChannel, GainNode>()
  private master: GainNode | null = null
  private failed = false

  private ensure(): AudioContext | null {
    if (this.failed) {
      return null
    }
    if (this.ctx) {
      return this.ctx
    }
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext
      this.ctx = new Ctx()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.8
      this.master.connect(this.ctx.destination)
      for (const ch of ['AMBIENCE', 'SFX', 'MUSIC'] as AudioChannel[]) {
        const g = this.ctx.createGain()
        g.gain.value = ch === 'AMBIENCE' ? 0.4 : 0.7
        g.connect(this.master)
        this.gains.set(ch, g)
      }
      this.gains.set('MASTER', this.master)
      return this.ctx
    } catch {
      this.failed = true
      return null
    }
  }

  async resume(): Promise<void> {
    const ctx = this.ensure()
    if (ctx?.state === 'suspended') {
      try {
        await ctx.resume()
      } catch {
        this.failed = true
      }
    }
  }

  async suspend(): Promise<void> {
    if (this.ctx?.state === 'running') {
      try {
        await this.ctx.suspend()
      } catch {
        /* ignore */
      }
    }
  }

  playOneShot(entry: AudioAssetEntry, channel: AudioChannel, gain: number): void {
    if (!entry.available || !entry.path) {
      return
    }
    // Asset loading deferred until licensed files exist.
    void channel
    void gain
  }

  setChannelGain(channel: AudioChannel, value: number): void {
    const g = this.gains.get(channel)
    if (g) {
      g.gain.value = Math.min(1, Math.max(0, value))
    }
  }

  stopAll(): void {
    /* one-shots are fire-and-forget until buffers exist */
  }

  dispose(): void {
    void this.ctx?.close()
    this.ctx = null
    this.gains.clear()
    this.master = null
  }

  didFail(): boolean {
    return this.failed
  }
}

export class AudioManager {
  private backend: AudioBackend
  private readonly web = new WebAudioBackend()
  private master = 0.8
  private sfx = 0.7
  private ambience = 0.4
  private started = false

  constructor(backend?: AudioBackend) {
    this.backend = backend ?? this.web
  }

  async startFromUserGesture(): Promise<void> {
    this.started = true
    try {
      await this.backend.resume()
    } catch {
      this.backend = new SilentAudioBackend()
    }
  }

  async pause(): Promise<void> {
    await this.backend.suspend()
  }

  async resume(): Promise<void> {
    if (this.started) {
      await this.backend.resume()
    }
  }

  play(id: string, channel: AudioChannel = 'SFX'): void {
    const entry = lookupAudio(id)
    if (!entry?.available) {
      return
    }
    const gain =
      channel === 'AMBIENCE' ? this.ambience : this.sfx
    this.backend.playOneShot(entry, channel, gain * this.master)
  }

  setMaster(v: number): void {
    this.master = clamp01(v)
    this.web.setChannelGain('MASTER', this.master)
  }

  setSfx(v: number): void {
    this.sfx = clamp01(v)
    this.web.setChannelGain('SFX', this.sfx)
  }

  setAmbience(v: number): void {
    this.ambience = clamp01(v)
    this.web.setChannelGain('AMBIENCE', this.ambience)
  }

  stopAll(): void {
    this.backend.stopAll()
  }

  reset(): void {
    this.backend.stopAll()
  }

  dispose(): void {
    this.backend.dispose()
  }

  getDebug(): Record<string, unknown> {
    return {
      started: this.started,
      master: this.master,
      sfx: this.sfx,
      ambience: this.ambience,
      backendFailed: this.web.didFail(),
    }
  }
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v))
}

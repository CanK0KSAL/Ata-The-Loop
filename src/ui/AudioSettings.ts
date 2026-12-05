/**
 * Minimal volume / subtitle toggles for the pause overlay.
 */
export class AudioSettings {
  private master = 0.8
  private sfx = 0.7
  private ambience = 0.4
  private subtitles = true
  private captions = false
  private readonly onChangeHandlers: Array<() => void> = []

  constructor() {
    let root = document.getElementById('audio-settings')
    if (!(root instanceof HTMLElement)) {
      root = document.createElement('div')
      root.id = 'audio-settings'
      root.className = 'audio-settings'
      root.innerHTML = `
        <label class="audio-settings__row">Master <input id="set-master" type="range" min="0" max="100" value="80" /></label>
        <label class="audio-settings__row">Effects <input id="set-sfx" type="range" min="0" max="100" value="70" /></label>
        <label class="audio-settings__row">Ambience <input id="set-ambience" type="range" min="0" max="100" value="40" /></label>
        <label class="audio-settings__row"><input id="set-subtitles" type="checkbox" checked /> Subtitles</label>
        <label class="audio-settings__row"><input id="set-captions" type="checkbox" /> Sound captions</label>
      `
      const pause = document.getElementById('pause-overlay')
      pause?.appendChild(root)
    }
    this.bind('set-master', (v) => {
      this.master = v / 100
      this.emit()
    })
    this.bind('set-sfx', (v) => {
      this.sfx = v / 100
      this.emit()
    })
    this.bind('set-ambience', (v) => {
      this.ambience = v / 100
      this.emit()
    })
    const sub = document.getElementById('set-subtitles')
    if (sub instanceof HTMLInputElement) {
      sub.addEventListener('change', () => {
        this.subtitles = sub.checked
        this.emit()
      })
    }
    const cap = document.getElementById('set-captions')
    if (cap instanceof HTMLInputElement) {
      cap.addEventListener('change', () => {
        this.captions = cap.checked
        this.emit()
      })
    }
  }

  onChange(handler: () => void): void {
    this.onChangeHandlers.push(handler)
  }

  getMaster(): number {
    return this.master
  }

  getSfx(): number {
    return this.sfx
  }

  getAmbience(): number {
    return this.ambience
  }

  subtitlesEnabled(): boolean {
    return this.subtitles
  }

  captionsEnabled(): boolean {
    return this.captions
  }

  dispose(): void {
    this.onChangeHandlers.length = 0
  }

  private bind(id: string, fn: (v: number) => void): void {
    const el = document.getElementById(id)
    if (el instanceof HTMLInputElement) {
      el.addEventListener('input', () => fn(Number(el.value)))
    }
  }

  private emit(): void {
    for (const h of this.onChangeHandlers) {
      h()
    }
  }
}

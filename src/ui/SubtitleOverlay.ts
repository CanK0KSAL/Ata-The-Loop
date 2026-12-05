/**
 * Bottom-center internal-thought subtitles (not missing voice-over UI).
 */
export class SubtitleOverlay {
  private readonly root: HTMLElement
  private readonly textEl: HTMLElement
  private enabled = true

  constructor() {
    let root = document.getElementById('subtitle-overlay')
    if (!(root instanceof HTMLElement)) {
      root = document.createElement('div')
      root.id = 'subtitle-overlay'
      root.className = 'subtitle-overlay subtitle-overlay--hidden'
      root.setAttribute('aria-live', 'polite')
      const text = document.createElement('p')
      text.className = 'subtitle-overlay__text'
      root.appendChild(text)
      document.getElementById('app')?.appendChild(root)
    }
    this.root = root
    const textEl = this.root.querySelector('.subtitle-overlay__text')
    if (!(textEl instanceof HTMLElement)) {
      const p = document.createElement('p')
      p.className = 'subtitle-overlay__text'
      this.root.appendChild(p)
      this.textEl = p
    } else {
      this.textEl = textEl
    }
  }

  show(text: string): void {
    if (!this.enabled) {
      return
    }
    // Preserve intentional line breaks for multi-line onboarding thoughts.
    this.textEl.textContent = text
    this.textEl.style.whiteSpace = text.includes('\n') ? 'pre-line' : 'normal'
    this.root.classList.remove('subtitle-overlay--hidden')
  }

  hide(): void {
    this.root.classList.add('subtitle-overlay--hidden')
    this.textEl.textContent = ''
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (!enabled) {
      this.hide()
    }
  }

  isEnabled(): boolean {
    return this.enabled
  }

  dispose(): void {
    this.hide()
  }
}

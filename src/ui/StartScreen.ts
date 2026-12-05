/**
 * Minimal HTML overlay for the development build entry point.
 * Kept outside the WebGL scene so UI work stays independent of rendering.
 */
export class StartScreen {
  private readonly root: HTMLElement
  private readonly button: HTMLButtonElement
  private readonly onStartHandlers: Array<() => void> = []
  private readonly handleClick: () => void
  private readonly handleKeyDown: (event: KeyboardEvent) => void

  constructor() {
    const root = document.getElementById('start-screen')
    const button = document.getElementById('start-button')

    if (!(root instanceof HTMLElement)) {
      throw new Error('Missing #start-screen element in index.html')
    }

    if (!(button instanceof HTMLButtonElement)) {
      throw new Error('Missing #start-button element in index.html')
    }

    this.root = root
    this.button = button

    this.handleClick = () => {
      this.hide()
    }

    this.handleKeyDown = (event: KeyboardEvent) => {
      if (!this.isVisible()) {
        return
      }

      if (event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault()
        this.hide()
      }
    }

    this.button.addEventListener('click', this.handleClick)
    window.addEventListener('keydown', this.handleKeyDown)
  }

  onStart(handler: () => void): void {
    this.onStartHandlers.push(handler)
  }

  isVisible(): boolean {
    return !this.root.classList.contains('start-screen--hidden')
  }

  show(): void {
    this.root.classList.remove('start-screen--hidden')
  }

  hide(): void {
    if (!this.isVisible()) {
      return
    }

    this.root.classList.add('start-screen--hidden')

    for (const handler of this.onStartHandlers) {
      handler()
    }
  }

  dispose(): void {
    this.button.removeEventListener('click', this.handleClick)
    window.removeEventListener('keydown', this.handleKeyDown)
    this.onStartHandlers.length = 0
  }
}

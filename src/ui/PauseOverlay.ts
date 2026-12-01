/**
 * Minimal pause overlay shown when pointer lock is released after gameplay starts.
 */
export class PauseOverlay {
  private readonly root: HTMLElement
  private readonly button: HTMLButtonElement
  private readonly onResumeHandlers: Array<() => void> = []
  private readonly handleClick: () => void

  constructor() {
    const root = document.getElementById('pause-overlay')
    const button = document.getElementById('resume-button')

    if (!(root instanceof HTMLElement)) {
      throw new Error('Missing #pause-overlay element in index.html')
    }

    if (!(button instanceof HTMLButtonElement)) {
      throw new Error('Missing #resume-button element in index.html')
    }

    this.root = root
    this.button = button

    this.handleClick = () => {
      for (const handler of this.onResumeHandlers) {
        handler()
      }
    }

    this.button.addEventListener('click', this.handleClick)
  }

  onResume(handler: () => void): void {
    this.onResumeHandlers.push(handler)
  }

  show(): void {
    this.root.classList.remove('pause-overlay--hidden')
  }

  hide(): void {
    this.root.classList.add('pause-overlay--hidden')
  }

  isVisible(): boolean {
    return !this.root.classList.contains('pause-overlay--hidden')
  }

  dispose(): void {
    this.button.removeEventListener('click', this.handleClick)
    this.onResumeHandlers.length = 0
  }
}

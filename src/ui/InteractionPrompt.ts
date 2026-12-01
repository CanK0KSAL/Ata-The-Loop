/**
 * Minimal bottom-centre contextual prompt for door interactions.
 */
export class InteractionPrompt {
  private readonly root: HTMLElement

  constructor() {
    let root = document.getElementById('interaction-prompt')
    if (!(root instanceof HTMLElement)) {
      root = document.createElement('div')
      root.id = 'interaction-prompt'
      root.className = 'interaction-prompt interaction-prompt--hidden'
      root.setAttribute('aria-live', 'polite')
      document.getElementById('app')?.appendChild(root)
    }
    this.root = root
    this.hide()
  }

  show(text: string): void {
    this.root.textContent = text
    this.root.classList.remove('interaction-prompt--hidden')
  }

  hide(): void {
    this.root.textContent = ''
    this.root.classList.add('interaction-prompt--hidden')
  }

  dispose(): void {
    this.hide()
  }
}

/**
 * Minimal Floor-0 completion presentation.
 */
export class EndingScreen {
  private readonly root: HTMLElement
  private readonly playAgain: HTMLButtonElement
  private readonly menu: HTMLButtonElement
  private readonly onPlayAgain: Array<() => void> = []
  private readonly onMenu: Array<() => void> = []
  private readonly handlePlayAgain: () => void
  private readonly handleMenu: () => void

  constructor() {
    let root = document.getElementById('ending-screen')
    if (!(root instanceof HTMLElement)) {
      root = document.createElement('div')
      root.id = 'ending-screen'
      root.className = 'ending-screen ending-screen--hidden'
      root.innerHTML = `
        <p class="ending-screen__title">Ground floor</p>
        <p class="ending-screen__body">You reached Floor 0. The building is quiet.</p>
        <div class="ending-screen__actions">
          <button type="button" id="ending-play-again" class="start-screen__button">Play Again</button>
          <button type="button" id="ending-menu" class="start-screen__button">Return to Menu</button>
        </div>
      `
      document.getElementById('app')?.appendChild(root)
    }
    this.root = root
    const playAgain = document.getElementById('ending-play-again')
    const menu = document.getElementById('ending-menu')
    if (!(playAgain instanceof HTMLButtonElement) || !(menu instanceof HTMLButtonElement)) {
      throw new Error('Ending screen buttons missing')
    }
    this.playAgain = playAgain
    this.menu = menu
    this.handlePlayAgain = () => {
      for (const h of this.onPlayAgain) {
        h()
      }
    }
    this.handleMenu = () => {
      for (const h of this.onMenu) {
        h()
      }
    }
    this.playAgain.addEventListener('click', this.handlePlayAgain)
    this.menu.addEventListener('click', this.handleMenu)
  }

  onPlayAgainClick(handler: () => void): void {
    this.onPlayAgain.push(handler)
  }

  onMenuClick(handler: () => void): void {
    this.onMenu.push(handler)
  }

  show(): void {
    this.root.classList.remove('ending-screen--hidden')
  }

  hide(): void {
    this.root.classList.add('ending-screen--hidden')
  }

  isVisible(): boolean {
    return !this.root.classList.contains('ending-screen--hidden')
  }

  dispose(): void {
    this.playAgain.removeEventListener('click', this.handlePlayAgain)
    this.menu.removeEventListener('click', this.handleMenu)
    this.onPlayAgain.length = 0
    this.onMenu.length = 0
  }
}

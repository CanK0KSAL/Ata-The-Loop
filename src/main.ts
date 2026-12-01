import './style.css'
import { Game } from './core/Game'

function bootstrap(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')

  if (!canvas) {
    throw new Error('Missing #game-canvas element in index.html')
  }

  const game = new Game(canvas)
  game.start()

  if (import.meta.env.DEV) {
    ;(window as Window & { __ATA_GAME__?: Game }).__ATA_GAME__ = game
  }

  // Expose a dispose hook for hot-reload cleanup during development.
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      game.dispose()
      if (import.meta.env.DEV) {
        delete (window as Window & { __ATA_GAME__?: Game }).__ATA_GAME__
      }
    })
  }
}

bootstrap()

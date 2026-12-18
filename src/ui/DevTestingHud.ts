/**
 * DEV-only journey and encounter overlay (upper-left). Never constructed in production builds.
 */
import {
  formatDevInspectionLines,
  type DevInspectionSnapshot,
} from '../gameplay/dev/DevInspectionState'

export class DevTestingHud {
  private readonly root: HTMLElement
  private readonly pre: HTMLElement
  private visible = true

  constructor() {
    let root = document.getElementById('dev-testing-hud')
    if (!(root instanceof HTMLElement)) {
      root = document.createElement('div')
      root.id = 'dev-testing-hud'
      root.className = 'dev-testing-hud'
      root.setAttribute('aria-hidden', 'true')
      const pre = document.createElement('pre')
      pre.className = 'dev-testing-hud__pre'
      root.appendChild(pre)
      document.getElementById('app')?.appendChild(root)
    }
    this.root = root
    const pre = this.root.querySelector('.dev-testing-hud__pre')
    if (!(pre instanceof HTMLElement)) {
      const created = document.createElement('pre')
      created.className = 'dev-testing-hud__pre'
      this.root.appendChild(created)
      this.pre = created
    } else {
      this.pre = pre
    }
    this.applyVisibility()
  }

  setVisible(visible: boolean): void {
    this.visible = visible
    this.applyVisibility()
  }

  toggle(): boolean {
    this.setVisible(!this.visible)
    return this.visible
  }

  isVisible(): boolean {
    return this.visible
  }

  render(snapshot: DevInspectionSnapshot): void {
    if (!this.visible) {
      return
    }
    const lines = formatDevInspectionLines(snapshot)
    this.pre.textContent = lines.join('\n')
  }

  clear(): void {
    this.pre.textContent = ''
  }

  dispose(): void {
    this.clear()
    this.root.classList.add('dev-testing-hud--hidden')
  }

  private applyVisibility(): void {
    if (this.visible) {
      this.root.classList.remove('dev-testing-hud--hidden')
    } else {
      this.root.classList.add('dev-testing-hud--hidden')
    }
  }
}

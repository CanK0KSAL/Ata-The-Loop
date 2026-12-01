import {
  AmbientLight,
  Clock,
  Color,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three'
import { createTestRoom } from '../world/TestRoom'
import { StartScreen } from '../ui/StartScreen'

/**
 * Owns the Three.js lifecycle for Phase 1.1:
 * renderer, scene, camera, resize handling, and the delta-time render loop.
 *
 * Future systems (player controls, anomalies, audio) should plug into this
 * class rather than living in main.ts.
 */
export class Game {
  private readonly canvas: HTMLCanvasElement
  private readonly renderer: WebGLRenderer
  private readonly scene: Scene
  private readonly camera: PerspectiveCamera
  private readonly clock: Clock
  private readonly startScreen: StartScreen

  private animationFrameId: number | null = null
  private running = false

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.clock = new Clock(false)

    this.renderer = new WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setClearColor(new Color(0x1a1a1c))
    this.renderer.shadowMap.enabled = false

    this.scene = new Scene()
    this.scene.background = new Color(0x1a1a1c)

    this.camera = new PerspectiveCamera(70, 1, 0.1, 100)
    // Approximate standing eye height in a first-person indoor space.
    this.camera.position.set(0, 1.6, 2.5)
    this.camera.lookAt(0, 1.4, 0)

    this.startScreen = new StartScreen()
    this.startScreen.onStart(() => {
      // Placeholder hook for later phases (pointer lock, audio resume, etc.).
    })

    this.buildScene()
    this.handleResize = this.handleResize.bind(this)
  }

  start(): void {
    if (this.running) {
      return
    }

    this.running = true
    this.handleResize()
    window.addEventListener('resize', this.handleResize)
    this.clock.start()
    this.tick()
  }

  stop(): void {
    if (!this.running) {
      return
    }

    this.running = false
    window.removeEventListener('resize', this.handleResize)

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId)
      this.animationFrameId = null
    }

    this.clock.stop()
  }

  dispose(): void {
    this.stop()
    this.startScreen.dispose()
    this.renderer.dispose()
  }

  /** Development helper for manual verification — not used by gameplay. */
  getDebugInfo(): {
    running: boolean
    sceneObjects: number
    drawCalls: number
    triangles: number
    canvasSize: { width: number; height: number }
  } {
    return {
      running: this.running,
      sceneObjects: this.scene.children.length,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      canvasSize: {
        width: this.canvas.width,
        height: this.canvas.height,
      },
    }
  }

  private buildScene(): void {
    const ambient = new AmbientLight(0xc8c4bc, 0.55)
    this.scene.add(ambient)

    const room = createTestRoom()
    this.scene.add(room)
  }

  private handleResize(): void {
    const width = window.innerWidth
    const height = Math.max(window.innerHeight, 1)

    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
  }

  private tick = (): void => {
    if (!this.running) {
      return
    }

    const deltaSeconds = this.clock.getDelta()
    this.update(deltaSeconds)
    this.renderer.render(this.scene, this.camera)
    this.animationFrameId = requestAnimationFrame(this.tick)
  }

  /**
   * Frame update hook. Delta is measured in seconds.
   * Intentionally empty in Phase 1.1 — later systems update here.
   */
  private update(_deltaSeconds: number): void {
    // Reserved for player movement, anomaly checks, etc.
  }
}

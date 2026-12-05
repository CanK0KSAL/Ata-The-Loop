/**
 * Positional emitter handle for future licensed recordings.
 * Week 1: structural API only — silent without available assets.
 */
export interface SpatialEmitterOptions {
  id: string
  x: number
  y: number
  z: number
  gain?: number
  refDistance?: number
  loop?: boolean
}

export class SpatialEmitter {
  readonly id: string
  x: number
  y: number
  z: number
  gain: number
  refDistance: number
  loop: boolean
  private alive = true

  constructor(options: SpatialEmitterOptions) {
    this.id = options.id
    this.x = options.x
    this.y = options.y
    this.z = options.z
    this.gain = options.gain ?? 1
    this.refDistance = options.refDistance ?? 2
    this.loop = options.loop ?? false
  }

  setPosition(x: number, y: number, z: number): void {
    this.x = x
    this.y = y
    this.z = z
  }

  stop(): void {
    this.alive = false
  }

  isAlive(): boolean {
    return this.alive
  }

  dispose(): void {
    this.alive = false
  }
}

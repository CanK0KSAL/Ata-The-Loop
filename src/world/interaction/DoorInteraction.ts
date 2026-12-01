import { Raycaster, Vector2, Vector3, type Camera, type Object3D } from 'three'
import type { PlayerCollider } from '../../physics/PlayerCollider'
import type { DoorController } from './DoorController'

export interface DoorInteractionOptions {
  /** Max eye-to-door distance for prompts / E interact. */
  interactDistance?: number
}

/**
 * Look-at + proximity door interaction (E).
 * Locked / scripted doors still focus for feedback prompts.
 */
export class DoorInteraction {
  private readonly doors: DoorController[]
  private readonly interactDistance: number
  private readonly raycaster = new Raycaster()
  private readonly ndc = new Vector2(0, 0)
  private readonly eye = new Vector3()
  private readonly doorPoint = new Vector3()

  private focused: DoorController | null = null

  constructor(doors: DoorController[], options: DoorInteractionOptions = {}) {
    this.doors = doors
    this.interactDistance = options.interactDistance ?? 2.25
  }

  getFocusedDoor(): DoorController | null {
    return this.focused
  }

  /**
   * Updates which door (if any) is currently focusable.
   * Returns prompt label or null.
   */
  update(camera: Camera, _player: PlayerCollider): string | null {
    this.focused = null
    this.raycaster.setFromCamera(this.ndc, camera)
    this.eye.setFromMatrixPosition(camera.matrixWorld)

    let best: { door: DoorController; distance: number } | null = null

    for (const door of this.doors) {
      const targets = collectDoorTargets(door.build.doorLeaf)
      const hits = this.raycaster.intersectObjects(targets, true)
      if (hits.length === 0) {
        continue
      }

      const hit = hits[0]
      const distance = hit.distance
      if (distance > this.interactDistance) {
        continue
      }

      door.build.group.getWorldPosition(this.doorPoint)
      const planar = Math.hypot(
        this.doorPoint.x - this.eye.x,
        this.doorPoint.z - this.eye.z,
      )
      if (planar > this.interactDistance + 0.4) {
        continue
      }

      if (!best || distance < best.distance) {
        best = { door, distance }
      }
    }

    this.focused = best?.door ?? null
    return this.focused?.getInteractionPrompt() ?? null
  }

  tryInteract(player: PlayerCollider): boolean {
    if (!this.focused) {
      return false
    }
    return this.focused.toggle(player)
  }
}

function collectDoorTargets(root: Object3D): Object3D[] {
  const targets: Object3D[] = []
  root.traverse((obj) => {
    if ((obj as { isMesh?: boolean }).isMesh) {
      targets.push(obj)
    }
  })
  return targets
}

import {
  Box3,
  Box3Helper,
  Group,
  Mesh,
  type Object3D,
  type Scene,
} from 'three'
import type { CollisionWorld } from './CollisionWorld'
import type { PlayerCollider } from './PlayerCollider'

/**
 * DEV-only wireframe overlays for registered colliders + player capsule AABB.
 * Never enable in production gameplay paths.
 */
export class CollisionDebug {
  private readonly scene: Scene
  private readonly world: CollisionWorld
  private readonly root = new Group()
  private readonly playerHelperRoot = new Group()
  private visible = false
  private playerHelper: Box3Helper | null = null
  private readonly playerBox = new Box3()

  constructor(scene: Scene, world: CollisionWorld) {
    this.scene = scene
    this.world = world
    this.root.name = 'CollisionDebug'
    this.playerHelperRoot.name = 'PlayerColliderDebug'
    this.root.visible = false
    this.playerHelperRoot.visible = false
    this.scene.add(this.root)
    this.scene.add(this.playerHelperRoot)
  }

  isVisible(): boolean {
    return this.visible
  }

  toggle(): void {
    this.setVisible(!this.visible)
  }

  setVisible(visible: boolean): void {
    this.visible = visible
    this.root.visible = visible
    this.playerHelperRoot.visible = visible

    if (visible) {
      this.rebuild()
    }
  }

  rebuild(): void {
    this.clearGroup(this.root)

    for (const id of this.world.getColliderIds()) {
      const object = this.world.getColliderObject(id)
      if (!object) {
        continue
      }
      this.addObjectHelpers(object)
    }
  }

  updatePlayerHelper(player: PlayerCollider): void {
    if (!this.visible) {
      return
    }

    this.playerBox.setFromPoints([player.capsule.start, player.capsule.end])
    this.playerBox.min.x -= player.radius
    this.playerBox.min.y -= player.radius
    this.playerBox.min.z -= player.radius
    this.playerBox.max.x += player.radius
    this.playerBox.max.y += player.radius
    this.playerBox.max.z += player.radius

    if (!this.playerHelper) {
      this.playerHelper = new Box3Helper(this.playerBox, 0x66ff99)
      this.playerHelperRoot.add(this.playerHelper)
    }
  }

  dispose(): void {
    this.clearGroup(this.root)
    this.clearGroup(this.playerHelperRoot)
    this.scene.remove(this.root)
    this.scene.remove(this.playerHelperRoot)
    this.playerHelper = null
  }

  private addObjectHelpers(object: Object3D): void {
    object.updateWorldMatrix(true, true)

    object.traverse((child) => {
      const mesh = child as Mesh
      if (!mesh.isMesh) {
        return
      }

      const box = new Box3().setFromObject(mesh)
      const helper = new Box3Helper(box, 0xff6688)
      this.root.add(helper)
    })
  }

  private clearGroup(group: Group): void {
    while (group.children.length > 0) {
      const child = group.children[0]
      group.remove(child)
      if (child instanceof Box3Helper) {
        child.geometry.dispose()
        // materials on helpers are not always disposable uniformly
      }
    }
  }
}

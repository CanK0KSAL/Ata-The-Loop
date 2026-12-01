import { BoxGeometry, Group, Mesh, type Object3D } from 'three'
import type { WorldMaterialLibrary } from '../WorldMaterials'

const shared = {
  frame: new BoxGeometry(1, 1, 1),
  pane: new BoxGeometry(1, 1, 1),
  exterior: new BoxGeometry(1, 1, 1),
}

export interface WindowBuild {
  group: Group
  /** Collision proxy for the window sill / lower wall remnant only. */
  collisionMeshes: Object3D[]
}

/**
 * Window unit with frame, translucent glass, and dark exterior plane.
 * Does not fill the wall opening — callers leave a hole in wall segments.
 */
export function createWindowUnit(
  width: number,
  height: number,
  materials: WorldMaterialLibrary,
  entityId: string,
): WindowBuild {
  const group = new Group()
  group.name = entityId

  const frameDepth = 0.08
  const frameThickness = 0.05
  const glassDepth = 0.02

  const top = new Mesh(shared.frame, materials.metalPainted)
  top.scale.set(width, frameThickness, frameDepth)
  top.position.set(0, height / 2 - frameThickness / 2, 0)
  top.name = `${entityId}.frame.top`

  const bottom = new Mesh(shared.frame, materials.metalPainted)
  bottom.scale.set(width, frameThickness, frameDepth)
  bottom.position.set(0, -height / 2 + frameThickness / 2, 0)
  bottom.name = `${entityId}.frame.bottom`

  const left = new Mesh(shared.frame, materials.metalPainted)
  left.scale.set(frameThickness, height, frameDepth)
  left.position.set(-width / 2 + frameThickness / 2, 0, 0)
  left.name = `${entityId}.frame.left`

  const right = new Mesh(shared.frame, materials.metalPainted)
  right.scale.set(frameThickness, height, frameDepth)
  right.position.set(width / 2 - frameThickness / 2, 0, 0)
  right.name = `${entityId}.frame.right`

  const mullion = new Mesh(shared.frame, materials.metalPainted)
  mullion.scale.set(frameThickness * 0.8, height - frameThickness * 2, frameDepth * 0.8)
  mullion.position.set(0, 0, 0)
  mullion.name = `${entityId}.frame.mullion`

  const glass = new Mesh(shared.pane, materials.glass)
  glass.scale.set(
    width - frameThickness * 2,
    height - frameThickness * 2,
    glassDepth,
  )
  glass.position.set(0, 0, -0.01)
  glass.name = `${entityId}.glass`

  const exterior = new Mesh(shared.exterior, materials.exteriorNight)
  exterior.scale.set(width - 0.04, height - 0.04, 0.02)
  exterior.position.set(0, 0, -0.06)
  exterior.name = `${entityId}.exterior`

  // Thin sill ledge (also used as a light collision lip).
  const sill = new Mesh(shared.frame, materials.metalPainted)
  sill.scale.set(width + 0.04, 0.04, 0.12)
  sill.position.set(0, -height / 2 - 0.02, 0.02)
  sill.name = `${entityId}.sill`

  group.add(top, bottom, left, right, mullion, glass, exterior, sill)

  return {
    group,
    collisionMeshes: [sill],
  }
}

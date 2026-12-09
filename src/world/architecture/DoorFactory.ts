import { BoxGeometry, CylinderGeometry, Group, Mesh, type Object3D } from 'three'
import type { WorldMaterialLibrary } from '../WorldMaterials'

export type DoorHingeSide = 'left' | 'right'

export interface DoorBuild {
  group: Group
  /** Pivot at the hinge edge — rotate this for open/close. */
  hinge: Group
  /** Visual leaf group (child of hinge). */
  doorLeaf: Group
  /** Collision proxy parented to the hinge so it tracks the leaf. */
  doorCollider: Mesh
  /** Static frame colliders only (always solid). */
  frameCollisionMeshes: Object3D[]
  width: number
  height: number
  hingeSide: DoorHingeSide
  entityId: string
}

export interface CreateDoorOptions {
  entityId?: string
  /** Which vertical edge holds the hinge when viewed from inside the room. */
  hingeSide?: DoorHingeSide
}

/**
 * Classroom door with a true hinge pivot, dual-sided handles,
 * and a leaf collider parented to the hinge.
 */
export function createClassroomDoor(
  width: number,
  height: number,
  materials: WorldMaterialLibrary,
  options: CreateDoorOptions = {},
): DoorBuild {
  const entityId = options.entityId ?? 'classroom.door.main'
  const hingeSide: DoorHingeSide = options.hingeSide ?? 'left'

  const group = new Group()
  group.name = `${entityId}.assembly`

  const frameThickness = 0.07
  const frameDepth = 0.16
  const leafThickness = 0.05
  const leafWidth = width - 0.02
  const leafHeight = height - 0.02

  // Painted institutional metal frames (not wood-floor texture seams).
  const frameTop = new Mesh(
    new BoxGeometry(width + frameThickness * 2, frameThickness, frameDepth),
    materials.metalPainted,
  )
  frameTop.position.set(0, height + frameThickness / 2, 0)
  frameTop.name = `${entityId}.frame.top`

  const frameLeft = new Mesh(
    new BoxGeometry(frameThickness, height, frameDepth),
    materials.metalPainted,
  )
  frameLeft.position.set(-(width / 2 + frameThickness / 2), height / 2, 0)
  frameLeft.name = `${entityId}.frame.left`

  const frameRight = new Mesh(
    new BoxGeometry(frameThickness, height, frameDepth),
    materials.metalPainted,
  )
  frameRight.position.set(width / 2 + frameThickness / 2, height / 2, 0)
  frameRight.name = `${entityId}.frame.right`

  const hinge = new Group()
  hinge.name = `${entityId}.hinge`
  const hingeX = hingeSide === 'left' ? -width / 2 : width / 2
  hinge.position.set(hingeX, 0, 0)

  const doorLeaf = new Group()
  doorLeaf.name = entityId
  // Offset leaf so the hinge edge sits on the pivot.
  const leafCenterX = hingeSide === 'left' ? leafWidth / 2 : -leafWidth / 2
  doorLeaf.position.set(leafCenterX, height / 2, 0)

  const leaf = new Mesh(
    new BoxGeometry(leafWidth, leafHeight, leafThickness),
    materials.woodLaminate,
  )
  leaf.name = `${entityId}.leaf`

  const panel = new Mesh(
    new BoxGeometry(leafWidth * 0.72, leafHeight * 0.55, 0.01),
    materials.woodDark,
  )
  panel.position.set(0, 0.05, leafThickness / 2 + 0.005)
  panel.name = `${entityId}.panel`

  const handleLocalX = hingeSide === 'left' ? leafWidth * 0.35 : -leafWidth * 0.35

  // Interior handle (faces into classroom, −Z side of south door).
  const handlePlateIn = new Mesh(
    new BoxGeometry(0.06, 0.14, 0.01),
    materials.metalPainted,
  )
  handlePlateIn.position.set(handleLocalX, 0, -leafThickness / 2 - 0.01)
  handlePlateIn.name = `${entityId}.handlePlate.inside`

  const handleIn = new Mesh(
    new CylinderGeometry(0.012, 0.012, 0.11, 10),
    materials.metalDark,
  )
  handleIn.rotation.z = Math.PI / 2
  handleIn.position.set(handleLocalX, 0, -leafThickness / 2 - 0.035)
  handleIn.name = `${entityId}.handle.inside`

  // Exterior handle (vestibule / +Z side).
  const handlePlateOut = new Mesh(
    new BoxGeometry(0.06, 0.14, 0.01),
    materials.metalPainted,
  )
  handlePlateOut.position.set(handleLocalX, 0, leafThickness / 2 + 0.01)
  handlePlateOut.name = `${entityId}.handlePlate.outside`

  const handleOut = new Mesh(
    new CylinderGeometry(0.012, 0.012, 0.11, 10),
    materials.metalDark,
  )
  handleOut.rotation.z = Math.PI / 2
  handleOut.position.set(handleLocalX, 0, leafThickness / 2 + 0.035)
  handleOut.name = `${entityId}.handle.outside`

  doorLeaf.add(
    leaf,
    panel,
    handlePlateIn,
    handleIn,
    handlePlateOut,
    handleOut,
  )

  const doorCollider = new Mesh(
    new BoxGeometry(leafWidth, leafHeight, leafThickness + 0.02),
    materials.woodLaminate,
  )
  doorCollider.visible = false
  doorCollider.position.copy(doorLeaf.position)
  doorCollider.name = `${entityId}.collider`
  doorCollider.userData.doorLeafCollider = true

  hinge.add(doorLeaf, doorCollider)
  group.add(frameTop, frameLeft, frameRight, hinge)

  return {
    group,
    hinge,
    doorLeaf,
    doorCollider,
    frameCollisionMeshes: [frameTop, frameLeft, frameRight],
    width,
    height,
    hingeSide,
    entityId,
  }
}

/** Closed-door world AABB helper for tests (axis-aligned, door facing ±Z). */
export function closedDoorLocalAabb(
  width: number,
  height: number,
  leafThickness = 0.05,
): { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number } {
  const halfW = width / 2
  const halfT = (leafThickness + 0.02) / 2
  return {
    minX: -halfW,
    maxX: halfW,
    minY: 0,
    maxY: height,
    minZ: -halfT,
    maxZ: halfT,
  }
}

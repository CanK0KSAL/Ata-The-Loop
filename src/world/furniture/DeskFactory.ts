import { BoxGeometry, CylinderGeometry, Group, Mesh, type Object3D } from 'three'
import type { WorldMaterialLibrary } from '../WorldMaterials'

const geo = {
  top: new BoxGeometry(1, 1, 1),
  apron: new BoxGeometry(1, 1, 1),
  leg: new CylinderGeometry(0.018, 0.02, 1, 8),
  edge: new BoxGeometry(1, 1, 1),
}

export interface DeskBuild {
  group: Group
  collisionMeshes: Object3D[]
}

export function createStudentDesk(
  width: number,
  depth: number,
  height: number,
  materials: WorldMaterialLibrary,
  entityId: string,
): DeskBuild {
  const group = new Group()
  group.name = entityId

  const topThickness = 0.04
  const top = new Mesh(geo.top, materials.woodLaminate)
  top.scale.set(width, topThickness, depth)
  top.position.set(0, height - topThickness / 2, 0)
  top.name = `${entityId}.top`

  const frontEdge = new Mesh(geo.edge, materials.woodDark)
  frontEdge.scale.set(width, 0.02, 0.02)
  frontEdge.position.set(0, height - topThickness - 0.01, depth / 2 - 0.01)
  frontEdge.name = `${entityId}.edge`

  const apron = new Mesh(geo.apron, materials.woodDark)
  apron.scale.set(width - 0.08, 0.08, depth - 0.1)
  apron.position.set(0, height - topThickness - 0.06, 0)
  apron.name = `${entityId}.apron`

  const legInsetX = width / 2 - 0.06
  const legInsetZ = depth / 2 - 0.06
  const legHeight = height - topThickness - 0.02
  const legPositions: Array<[number, number]> = [
    [-legInsetX, -legInsetZ],
    [legInsetX, -legInsetZ],
    [-legInsetX, legInsetZ],
    [legInsetX, legInsetZ],
  ]

  legPositions.forEach(([lx, lz], index) => {
    const leg = new Mesh(geo.leg, materials.metalPainted)
    leg.scale.set(1, legHeight, 1)
    leg.position.set(lx, legHeight / 2, lz)
    leg.name = `${entityId}.leg.${index + 1}`
    group.add(leg)
  })

  group.add(top, frontEdge, apron)

  const collider = new Mesh(
    new BoxGeometry(width, height, depth),
    materials.woodLaminate,
  )
  collider.visible = false
  collider.position.set(0, height / 2, 0)
  collider.name = `${entityId}.collider`
  group.add(collider)

  return { group, collisionMeshes: [collider] }
}

export function createInstructorDesk(
  materials: WorldMaterialLibrary,
  entityId = 'classroom.desk.instructor',
): DeskBuild {
  return createStudentDesk(1.6, 0.75, 0.76, materials, entityId)
}

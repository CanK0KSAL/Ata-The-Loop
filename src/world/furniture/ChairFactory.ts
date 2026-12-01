import { BoxGeometry, CylinderGeometry, Group, Mesh, type Object3D } from 'three'
import type { WorldMaterialLibrary } from '../WorldMaterials'

const geo = {
  seat: new BoxGeometry(1, 1, 1),
  back: new BoxGeometry(1, 1, 1),
  leg: new CylinderGeometry(0.014, 0.016, 1, 8),
  rail: new BoxGeometry(1, 1, 1),
}

export interface ChairBuild {
  group: Group
  collisionMeshes: Object3D[]
}

export function createChair(
  materials: WorldMaterialLibrary,
  entityId: string,
): ChairBuild {
  const group = new Group()
  group.name = entityId

  const seatHeight = 0.46
  const seat = new Mesh(geo.seat, materials.plasticDark)
  seat.scale.set(0.42, 0.04, 0.42)
  seat.position.set(0, seatHeight, 0)
  seat.name = `${entityId}.seat`

  const back = new Mesh(geo.back, materials.plasticDark)
  back.scale.set(0.42, 0.38, 0.04)
  back.position.set(0, seatHeight + 0.22, -0.19)
  back.name = `${entityId}.back`

  const rail = new Mesh(geo.rail, materials.metalPainted)
  rail.scale.set(0.36, 0.02, 0.02)
  rail.position.set(0, seatHeight + 0.08, -0.19)
  rail.name = `${entityId}.rail`

  const legHeight = seatHeight - 0.02
  const legs: Array<[number, number]> = [
    [-0.16, -0.16],
    [0.16, -0.16],
    [-0.16, 0.16],
    [0.16, 0.16],
  ]

  legs.forEach(([lx, lz], index) => {
    const leg = new Mesh(geo.leg, materials.metalPainted)
    leg.scale.set(1, legHeight, 1)
    leg.position.set(lx, legHeight / 2, lz)
    leg.name = `${entityId}.leg.${index + 1}`
    group.add(leg)
  })

  group.add(seat, back, rail)

  const collider = new Mesh(
    new BoxGeometry(0.46, 0.9, 0.48),
    materials.plasticDark,
  )
  collider.visible = false
  collider.position.set(0, 0.45, -0.02)
  collider.name = `${entityId}.collider`
  group.add(collider)

  return { group, collisionMeshes: [collider] }
}

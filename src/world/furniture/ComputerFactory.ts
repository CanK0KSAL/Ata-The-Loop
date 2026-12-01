import { BoxGeometry, CylinderGeometry, Group, Mesh } from 'three'
import type { WorldMaterialLibrary } from '../WorldMaterials'

const geo = {
  bezel: new BoxGeometry(1, 1, 1),
  panel: new BoxGeometry(1, 1, 1),
  stand: new BoxGeometry(1, 1, 1),
  neck: new CylinderGeometry(0.015, 0.018, 1, 10),
  base: new BoxGeometry(1, 1, 1),
  keyboard: new BoxGeometry(1, 1, 1),
  mouse: new BoxGeometry(1, 1, 1),
  tower: new BoxGeometry(1, 1, 1),
}

export interface ComputerBuild {
  group: Group
  monitor: Group
}

export function createComputerWorkstation(
  materials: WorldMaterialLibrary,
  entityIdPrefix: string,
  options: { includeTower?: boolean } = {},
): ComputerBuild {
  const includeTower = options.includeTower ?? true
  const group = new Group()
  group.name = `${entityIdPrefix}.station`

  const monitor = new Group()
  monitor.name = `${entityIdPrefix}`
  monitor.position.set(0, 0.75, -0.08)

  const bezel = new Mesh(geo.bezel, materials.plasticDark)
  bezel.scale.set(0.52, 0.34, 0.03)
  bezel.position.set(0, 0.28, 0)
  bezel.name = `${entityIdPrefix}.bezel`

  // Clone so future anomalies can tint/replace one screen without affecting others.
  const screenMaterial = materials.screen.clone()
  const screen = new Mesh(geo.panel, screenMaterial)
  screen.scale.set(0.46, 0.28, 0.01)
  screen.position.set(0, 0.28, 0.018)
  screen.name = `${entityIdPrefix}.screen`
  screen.userData.independentScreenMaterial = true

  const neck = new Mesh(geo.neck, materials.metalPainted)
  neck.scale.set(1, 0.18, 1)
  neck.position.set(0, 0.09, -0.01)
  neck.name = `${entityIdPrefix}.neck`

  const base = new Mesh(geo.base, materials.plasticDark)
  base.scale.set(0.22, 0.02, 0.16)
  base.position.set(0, 0.01, 0.02)
  base.name = `${entityIdPrefix}.base`

  monitor.add(bezel, screen, neck, base)

  const keyboard = new Mesh(geo.keyboard, materials.plastic)
  keyboard.scale.set(0.42, 0.02, 0.14)
  keyboard.position.set(0, 0.76, 0.16)
  keyboard.name = `${entityIdPrefix.replace('monitor', 'keyboard')}`

  const mouse = new Mesh(geo.mouse, materials.plastic)
  mouse.scale.set(0.06, 0.025, 0.1)
  mouse.position.set(0.28, 0.765, 0.18)
  mouse.name = `${entityIdPrefix.replace('monitor', 'mouse')}`

  group.add(monitor, keyboard, mouse)

  if (includeTower) {
    const tower = new Mesh(geo.tower, materials.plasticDark)
    tower.scale.set(0.18, 0.4, 0.4)
    tower.position.set(-0.55, 0.2, 0)
    tower.name = `${entityIdPrefix.replace('monitor', 'pc')}`
    group.add(tower)
  }

  return { group, monitor }
}

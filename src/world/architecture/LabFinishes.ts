import { Mesh, MeshStandardMaterial, type Group } from 'three'
import type { LightGroupRegistry } from '../lighting/LightGroupRegistry'
import type { WorldMaterialLibrary } from '../WorldMaterials'

/** One island of maintained surfaces. The hinge, monitor materials, boards,
 * insert and interaction state always stay with their respective owners. */
export function labFinishes(room: Group, materials: WorldMaterialLibrary, lights: LightGroupRegistry) {
  const door = new MeshStandardMaterial({ color: 0xb9c7bc, roughness: 0.39, metalness: 0.16 })
  const paint = materials.wallPaint.clone()
  const floor = materials.floor.clone()
  const surfaces: { mesh: Mesh, worn: MeshStandardMaterial, clean: MeshStandardMaterial }[] = []
  room.traverse(mesh => {
    if (!(mesh instanceof Mesh) || !mesh.visible) return
    const clean = /\.door\.main\.(stile|rail)\./.test(mesh.name) ? door
      : mesh.name === 'classroom.second.floor' ? floor
      : mesh.name.startsWith('classroom.second.wall.') ? paint : undefined
    if (clean) surfaces.push({ mesh, worn: mesh.material, clean })
  })
  const bank = lights.findLightByName('classroom.second.light.bank')!
  const entry = lights.getEntryForLight(bank)!
  const normal = entry.baseIntensity
  const tint = bank.color.clone()
  const guides = [
    ['security.light.point', 1.24],
    ['corridor.light.02.point', 1.25],
    ['corridor.light.03.point', 1.35],
  ] as const
  const fixtures = guides.map(([name, gain]) => {
    const fixture = lights.getEntryForLight(lights.findLightByName(name)!)!
    return { fixture, gain, base: fixture.baseIntensity }
  })
  return {
    apply(decay: number, ending: boolean) {
      const preserved = decay >= 1 && !ending
      if (preserved) {
        // Borrow the current textures after preload, without mutating their owner.
        paint.copy(materials.wallPaint)
        paint.color.setHex(0xe4e1d5)
        floor.copy(materials.floor)
        floor.color.setHex(0xe2e1d6)
        floor.roughness = 0.4
        door.emissive.setHex(0x282f2d)
      }
      for (const {mesh,worn,clean} of surfaces) mesh.material = preserved ? clean : worn
      entry.baseIntensity = preserved ? normal * 2.8 : normal
      bank.color.copy(tint)
      if (preserved) bank.color.setHex(0xe6f7fa)
      for (const { fixture, gain, base } of fixtures) {
        fixture.baseIntensity = decay >= 0.65 && !ending ? base * gain : base
      }
      lights.apply()
    },
    dispose() {
      door.dispose()
      paint.dispose()
      floor.dispose()
    },
  }
}

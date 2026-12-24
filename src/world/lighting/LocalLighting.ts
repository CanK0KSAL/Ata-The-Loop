import { PointLight, type Group, type Object3D } from 'three'
import type { CorridorPlan } from '../FloorConfig'

/**
 * A constant shader light count, including when Still Working adds its two
 * small fills. Change render layers only. The registry owns all intensities,
 * including disabled fixtures, behind-you overrides and their restoration.
 */
export function localLighting(root: Group, plan: CorridorPlan) {
  const sources: PointLight[] = []
  root.traverse(node => { if (node instanceof PointLight) sources.push(node) })
  const stair = (side: string) => sources.filter(l => l.name.startsWith('staircase.' + side)).reverse()
  const a = stair('arrival'), b = stair('descent')
  const fixture = (n: number) => sources.find(l => l.name === 'corridor.light.' + String(n).padStart(2,'0') + '.point')!
  // In each zone the nearest lit doorway and everything visible through it
  // remain eligible. Only exchange distant fittings beyond the returns.
  const west = [...b, fixture(10), fixture(9), fixture(8)]
  const middle = [a[0], b[0], a[1], b[1], a[2], b[2]]
  const east = [...a, fixture(1), fixture(2), fixture(3)]
  const end = [...a, fixture(1), b[0], b[1]]
  const fills = new Set<PointLight>()
  function added(event: { child: Object3D }) {
    const child = event.child
    if (child instanceof PointLight && child.userData.stillWorkingTemp) fills.add(child)
  }
  function removed(event: { child: Object3D }) {
    if (event.child instanceof PointLight) fills.delete(event.child)
  }
  root.addEventListener('childadded', added)
  root.addEventListener('childremoved', removed)
  let emitting = 0
  const slots = sources.length - 4
  function select(x: number, z: number, forwardZ: number) {
    const omitted = x < plan.link.x1 ? west : x < plan.nsWestX - 1 ? middle :
      z < plan.ewSouthZ + 0.4 && forwardZ < 0 ? end : east
    let count = 4
    for (const light of fills) if (light.visible) count++
    for (const light of sources) light.layers.enable(0)
    for (let i=0; i<count; i++) omitted[i].layers.disable(0)
    emitting = count - 4
    for (const light of sources) if (light.layers.isEnabled(0) && light.intensity > 0) emitting++
  }
  return {
    select, slots,
    get emitting() { return emitting },
    dispose() {
      root.removeEventListener('childadded', added)
      root.removeEventListener('childremoved', removed)
      for (const light of sources) light.layers.enable(0)
      fills.clear()
    },
  }
}

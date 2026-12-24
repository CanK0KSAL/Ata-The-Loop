import { expect, it } from 'vitest'
import { PointLight } from 'three'
import { buildUniversityFloor } from '../UniversityFloorBuilder'
import { localLighting } from '../lighting/LocalLighting'
import { buildWingVisibility } from '../lighting/WingVisibility'

it('keeps the light count constant across turns, room fills and Behind You blackouts', () => {
  const f = buildUniversityFloor()
  const light = f.lights.findLightByName('corridor.light.05.point')!
  const wings = buildWingVisibility(f)
  const pass = localLighting(f.group,f.corridor.plan)
  const temp = [new PointLight(),new PointLight()]
  f.lights.setFixtureOverride(light,0)
  for (let i=0;i<=2;i++) {
    if (i) {
      temp[i-1].userData.stillWorkingTemp = true
      f.group.add(temp[i-1])
    }
    for (const {x,z} of f.corridor.plan.route) {
      wings(x,z)
      pass.select(x,z,1)
      let count = 0
      f.group.traverseVisible(o=>{ if(o instanceof PointLight && o.layers.isEnabled(0)) count++ })
      expect(count).toBe(16)
      expect(light.intensity).toBe(0)
      expect(light.layers.isEnabled(0)).toBe(true)
    }
  }
  f.group.remove(...temp)
  pass.select(0,6,0)
  expect(pass.emitting).toBe(15)
  pass.dispose()
  f.dispose()
})

import { expect, it, vi } from 'vitest'
import { Box3, Mesh, PointLight, Vector3 } from 'three'
import { AtmosphereDirector } from '../../gameplay/atmosphere/AtmosphereDirector'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { PlayerCollider } from '../../physics/PlayerCollider'
import { traverseRoute } from '../../physics/locomotionHarness'
import { DoorController } from '../interaction/DoorController'
import { buildUniversityFloor, registerUniversityFloorColliders } from '../UniversityFloorBuilder'
import { localLighting } from '../lighting/LocalLighting'
import { buildWingVisibility } from '../lighting/WingVisibility'

it('stages and restores solid props, matching the actual transformed collision bounds', () => {
  const f = buildUniversityFloor()
  const atmo = new AtmosphereDirector(f)
  const world = new CollisionWorld()
  registerUniversityFloorColliders(world,f)
  const ids = ['corridor.bench.01','waiting.locker.3.solid','security.chair.solid',
    'security.drawer.solid','corridor.noticeboard.03'].map(k=>'collision:'+k)
  const boxes = () => ids.map(id=>{
    const mesh = world.getColliderObject(id)!
    mesh.updateWorldMatrix(true,false)
    const {min,max} = new Box3().setFromObject(mesh)
    const bounds = world.getColliderAabb(id)
    expect(bounds).toEqual({minX:min.x,minY:min.y,minZ:min.z,maxX:max.x,maxY:max.y,maxZ:max.z})
    return {...bounds}
  })
  const baseline = boxes()
  const get = (id:string)=>f.entities.require(id)
  const receiver = get('security.receiver').position.clone()
  for (let i=0;i<3;i++) {
    atmo.previewFloor(7)
    expect(boxes()).toEqual(baseline)
    atmo.previewFloor(6)
    expect(get('waiting.locker.3').rotation.y).toBeLessThan(-0.4)
    expect(get('waiting.locker.1').rotation.y).toBe(0)
    expect(get('decay.dropped').visible).toBe(true)
    atmo.previewFloor(5)
    expect(get('decay.scatter').visible).toBe(true)
    expect(get('decay.repair').visible).toBe(false)
    atmo.previewFloor(4)
    expect(get('decay.repair').visible).toBe(true)
    atmo.previewFloor(3)
    expect(get('security.receiver').position.distanceTo(receiver)).toBeGreaterThan(0.35)
    expect(get('waiting.locker.1').rotation.y).toBeLessThan(0)
    atmo.previewFloor(1)
    boxes().forEach((box,i)=>expect(box).not.toEqual(baseline[i]))
    atmo.reset()
    expect(get('security.receiver').position).toEqual(receiver)
    expect(boxes()).toEqual(baseline)
  }
  f.dispose()
})

it('isolates the last 206 finish from 204 and respects the live door and fixture override', () => {
  const f = buildUniversityFloor()
  const atmo = new AtmosphereDirector(f)
  const stile = f.group.getObjectByName('classroom.second.door.main.stile.1') as Mesh
  const leaf = f.group.getObjectByName('classroom.door.main.leaf') as Mesh
  const floor = f.entities.require('classroom.second.floor') as Mesh
  const hinge = f.doors.find(d=>d.build.entityId==='classroom.second.door.main')!.build.hinge
  const light = f.lights.findLightByName('corridor.light.05.point')!
  const original = [stile.material,leaf.material,floor.material]
  f.lights.setFixtureOverride(light,0)
  hinge.rotation.y = 0.52
  atmo.previewFloor(2)
  expect(stile.material).toBe(original[0])
  atmo.previewFloor(1)
  expect(leaf.material).toBe(original[1])
  expect(floor.material).not.toBe(f.materials.floor)
  expect(stile.material).not.toBe(original[0])
  const clean = stile.material
  const dispose = vi.spyOn(clean,'dispose')
  atmo.previewFloor(0)
  expect(stile.material).toBe(original[0])
  atmo.previewFloor(1)
  expect(stile.material).toBe(clean)
  expect(hinge.rotation.y).toBe(0.52)
  expect(light.intensity).toBe(0)
  atmo.reset()
  expect(stile.material).toBe(original[0])
  expect(floor.material).toBe(original[2])
  f.dispose()
  expect(dispose).toHaveBeenCalledOnce()
})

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

it('keeps the lateral route and security office accessible with the final disorder in place', () => {
  const f = buildUniversityFloor()
  const atmo = new AtmosphereDirector(f)
  const world = new CollisionWorld()
  registerUniversityFloorColliders(world,f)
  const doors = f.doors.map(d=>new DoorController(d.build,world,d))
  atmo.previewFloor(1)
  const p = f.corridor.plan
  const office = doors.find(d=>d.build.entityId==='security.door.main')!
  office.open(true)
  for(const off of [-0.62,0.62]) {
    const [,u,v,w] = p.route.map(q=>q.clone().add(new Vector3(off,0,off)))
    const approach = new Vector3(w.x,0,p.office.doorZ)
    const inside = new Vector3(p.office.x0+1.24,0,p.office.doorZ)
    const result = traverseRoute(new PlayerCollider(),world,new Vector3(),{
      routeName:'late service visit',initialSpawn:new Vector3(p.westStairX+1,0,u.z),
      waypoints:[u,v,w,approach,inside,inside.clone().add(new Vector3(0,0,1.33)),inside,approach,
        p.route[4].clone().add(new Vector3(0,0,-0.87)),f.staircases.descent.corridorSafe],
      sprint:true,horizontalTolerance:0.12,
    })
    expect(result.failureMessage??'ok').toBe('ok')
    expect(result.usedIntermediateTeleport).toBe(false)
    expect(result.recoveryCount).toBe(0)
  }
  f.dispose()
})

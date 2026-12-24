import { describe, expect, it, vi } from 'vitest'
import { Group, Mesh, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { PlayerCollider } from '../../physics/PlayerCollider'
import { traverseRoute } from '../../physics/locomotionHarness'
import { buildUniversityFloor, registerUniversityFloorColliders } from '../UniversityFloorBuilder'
import { DoorController } from '../interaction/DoorController'
import { buildCorridorRoute, projectOntoCorridorRoute, sampleRoute } from '../../gameplay/anomalies/corridorRoute'
import { loadCamera } from './ServiceModels'

function setup() {
  const floor = buildUniversityFloor()
  const world = new CollisionWorld()
  floor.group.updateMatrixWorld(true)
  registerUniversityFloorColliders(world, floor)
  const doors = floor.doors.map(spec => new DoorController(spec.build, world, spec))
  const p = floor.corridor.plan
  function walk(points: Vector3[], sprint = false) {
    const result = traverseRoute(new PlayerCollider(), world, new Vector3(), {
      initialSpawn: points[0], waypoints: points.slice(1), sprint,
      routeName: 'full floor', horizontalTolerance: 0.12,
    })
    expect(result.failureMessage ?? 'ok').toBe('ok')
    expect(result.success).toBe(true)
    expect(result.usedIntermediateTeleport).toBe(false)
    expect(world.getRecoveryCount()).toBe(0)
  }
  return { floor, doors, p, walk }
}

describe('University circulation', () => {
  it('connects each leg without passing through a room or stairwell', () => {
    const { floor, p } = setup()
    const route = buildCorridorRoute(floor.config)
    expect(route.totalLength).toBeCloseTo(43.8)
    const point = new Vector3(), tangent = new Vector3()
    for (let i = 0; i <= 438; i++) {
      sampleRoute(route, i / 10, point, tangent)
      const projection = projectOntoCorridorRoute(route, point.x, point.z)
      expect(projection.inCorridor).toBe(true)
      expect(projection.s).toBeCloseTo(i / 10)
    }
    const a = floor.staircases.arrival.build.profile
    const b = floor.staircases.descent.build.profile
    const [west,,,, south] = p.route
    const rooms = [
      { x0: -4, x1: 4, z0: -5, z1: 5 },
      { x0: p.secondClassroomDoorX - 3.2, x1: p.secondClassroomDoorX + 3.2, z0: p.ewSouthZ, z1: p.ewSouthZ + 8 },
      p.office,
      ...p.archives.map(({ x, z, east }) => east
        ? { x0: x, x1: x + 1.1, z0: z - 0.66, z1: z + 0.66 }
        : { x0: x - 0.66, x1: x + 0.66, z0: z - 1.1, z1: z }),
      { x0: west.x - a.wellZ1, x1: west.x, z0: west.z - a.wellW/2, z1: west.z + a.wellW/2 + a.config.turnStubLength },
      { x0: south.x - b.wellW/2, x1: south.x + b.wellW/2 + b.config.turnStubLength, z0: south.z, z1: south.z + b.wellZ1 },
    ]
    for (const [i, r] of rooms.entries()) {
      expect(projectOntoCorridorRoute(route, (r.x0+r.x1)/2, (r.z0+r.z1)/2).inCorridor).toBe(false)
      for (const q of [...rooms.slice(i+1), ...p.halls]) {
        expect(r.x1 <= q.x0 || q.x1 <= r.x0 || r.z1 <= q.z0 || q.z1 <= r.z0).toBe(true)
      }
    }
    floor.dispose()
  })

  it('physically occludes the next zone at all three turns, but leaves the straight runs clear', () => {
    const { floor, p } = setup()
    const walls = floor.collisionMeshes.filter(mesh => mesh.name.includes('wall'))
    const sight = (from: Vector3, to: Vector3) => {
      const ray = new Raycaster(from.clone().setY(1.7), to.clone().sub(from).normalize(), 0.02, from.distanceTo(to)-0.02)
      return ray.intersectObjects(walls, false)
    }
    const [a, u, v, w, b] = p.route
    for (const [from,to] of [[a,b], [a,v], [u,w], [v,b]]) expect(sight(from,to).length).toBeGreaterThan(0)
    for (const [from,to] of [[a,u], [u,v], [v,w], [w,b]]) expect(sight(from,to)).toHaveLength(0)
    floor.dispose()
  })

  it.each([-0.67, 0, 0.67])('walks both directions around all turns at offset %s, including sprint', offset => {
    const { floor, p, walk } = setup()
    const points = p.route.map(q => q.clone().add(new Vector3(offset,0,offset)))
    points[0].x = p.westStairX + 0.9
    points[4].z = p.nsSouthZ - 0.92
    walk([...points, ...points.slice(0,-1).reverse()], offset !== 0)
    floor.dispose()
  })

  it('crosses 206 and security thresholds, turns by the desk and returns to the hall', () => {
    const { floor, p, walk, doors } = setup()
    for (const id of ['security.door.main','classroom.second.door.main']) doors.find(d => d.build.entityId === id)!.open(true)
    const pos = (x: number,z: number) => new Vector3(x,0,z)
    const hall = pos(p.secondClassroomDoorX,p.route[2].z)
    const approach = pos(p.route[3].x,p.office.doorZ)
    const inside = pos(p.office.x0 + 1.24,p.office.doorZ)
    walk([hall, pos(hall.x,p.ewSouthZ + 2.45), hall, p.route[3], approach, inside,
      pos(inside.x,p.office.z1-1.42), inside, approach])
    floor.dispose()
  })

  it('shows real furniture through glass while keeping the surrounding timber opaque', () => {
    const { floor, p } = setup()
    const camera = new PerspectiveCamera(75,16/9,0.03,80)
    const room = floor.group.getObjectByName('ClassroomSecond.workstations')!
    const door = floor.entities.require('classroom.second.door.main')
    const view = (x: number, z: number, dz: number) => {
      camera.position.set(x,1.53,z)
      camera.lookAt(x,1.53,z+dz)
      camera.updateMatrixWorld()
      floor.updateClassroomVisibility(z,camera)
    }
    const x = p.secondClassroomDoorX, z = p.ewSouthZ
    view(x,z-1,1)
    const ray = new Raycaster(camera.position.clone(), new Vector3(0,0,1))
    expect(ray.intersectObject(door)[0].object.name).toMatch(/\.glass$/)
    ray.ray.origin.x += 0.28
    expect(ray.intersectObject(door)[0].object.name).toContain('.stile.')
    for (const d of [1.6,0.85,0.32]) {
      view(x,z-d,1)
      expect(room.visible).toBe(true)
      expect(room.children.some(child => child.visible)).toBe(true)
    }
    view(x,z-1,-1)
    expect(room.visible).toBe(false)
    view(x,z+1,-1)
    expect(room.visible && room.children.every(child => child.visible)).toBe(true)
    floor.dispose()
  })

  it('restores localized plaster and the ceiling without replacing global paint', () => {
    const { floor } = setup()
    const paint = floor.materials.wallPaint.map
    const loss = floor.entities.require('corridor.plaster.loss')
    const tiles = floor.entities.require('corridor.plenum.remnants')
    for (const d of [0.35,0.65,1,0]) {
      floor.materials.setDecay(d)
      floor.corridor.details.setDecay(d)
      expect(floor.materials.wallPaint.map).toBe(paint)
      expect(loss.visible).toBe(d >= 0.35)
      expect(tiles.visible).toBe(d < 0.8)
    }
    floor.dispose()
  })

  it('releases the old sheets and pins on reset without disposing shared metal', () => {
    const { floor } = setup()
    const board = floor.entities.require('corridor.noticeboard.01')
    const paper = board.getObjectByName(board.name + '.paper.a') as Mesh
    const pin = board.getObjectByName(board.name + '.pin.a') as Mesh
    const releasePaper = vi.spyOn(paper.geometry, 'dispose')
    const releasePin = vi.spyOn(pin.geometry, 'dispose')
    const shared = vi.spyOn(floor.materials.metalDark, 'dispose')
    floor.propApis.noticeboards[0].restoreContent()
    expect(releasePaper).toHaveBeenCalledOnce()
    expect(releasePin).toHaveBeenCalledOnce()
    expect(shared).not.toHaveBeenCalled()
    floor.dispose()
  })

  it('disposes late camera loads without replacing the mounted fallback', async () => {
    const mount = new Group().add(new Group())
    const mesh = new Mesh()
    const dispose = vi.spyOn(mesh.geometry,'dispose')
    const camera = loadCamera(mount, async () => new Group().add(mesh))
    camera.dispose()
    await camera.ready
    expect(mount.children[0].visible).toBe(true)
    expect(dispose).toHaveBeenCalledOnce()
  })
})

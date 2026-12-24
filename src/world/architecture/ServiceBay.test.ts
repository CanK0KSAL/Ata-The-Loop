import { describe, expect, it, vi } from 'vitest'
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture, Vector3 } from 'three'
import { listWatcherSpawnPoses } from '../../gameplay/anomalies/theWatcher'
import { AtmosphereDirector } from '../../gameplay/atmosphere/AtmosphereDirector'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { locomotionSettingsFromPlayer, traverseRoute } from '../../physics/locomotionHarness'
import { PlayerCollider } from '../../physics/PlayerCollider'
import { DoorController } from '../interaction/DoorController'
import { buildUniversityFloor, registerUniversityFloorColliders } from '../UniversityFloorBuilder'
import { loadServiceModels } from './ServiceModels'

describe('ATA-204 / ATA-206 service section', () => {
  it('restores production geometry after repeated previews without rebuilding any resources', () => {
    const floor = buildUniversityFloor()
    const atmosphere = new AtmosphereDirector(floor)
    const bay = floor.corridor.serviceBay
    const world = new CollisionWorld()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)
    const ids = world.getColliderIds()
    const resources = () => {
      const inventory: string[] = []
      floor.group.traverse((object) => {
        if (object instanceof Mesh && object.name.startsWith('corridor.wall.service.')) {
          inventory.push(object.uuid)
        }
        if (object.type.endsWith('Light')) inventory.push(object.uuid)
      })
      bay.root.traverse((object) => {
        if (object instanceof Mesh) {
          inventory.push(object.uuid, object.geometry.uuid, object.material.uuid, object.material.map?.uuid)
        }
      })
      return inventory
    }
    const original = resources()
    const layers = () => ['leakPanels', 'sag', 'leak', 'infill', 'riserCovers', 'risers', 'serviceLevel']
      .map((key) => bay.root.getObjectByName('service.' + key)!.visible)
    const occupied = [true, false, false, true, true, false, false]
    const neglected = [false, true, true, true, true, false, false]
    const service = [false, false, true, false, false, true, true]
    expect(layers()).toEqual(occupied)
    atmosphere.syncFromProgress({ logicalFloor: 4, highestNarrativeStage: 4 })
    expect(layers()).toEqual(neglected)
    for (let i = 0; i < 6; i++) {
      atmosphere.previewFloor(1)
      expect(layers()).toEqual(service)
      atmosphere.previewFloor(4)
      expect(layers()).toEqual(neglected)
      atmosphere.previewFloor(8)
      expect(layers()).toEqual(occupied)
      atmosphere.restoreProduction()
      expect(layers()).toEqual(neglected)
    }
    atmosphere.previewFloor(8)
    atmosphere.syncFromProgress({ logicalFloor: 1, highestNarrativeStage: 1 })
    expect(layers()).toEqual(occupied)
    atmosphere.restoreProduction()
    expect(layers()).toEqual(service)
    atmosphere.reset()
    expect(layers()).toEqual(occupied)
    expect(resources()).toEqual(original)
    expect(world.getColliderIds()).toEqual(ids)
    for (const id of ['04', '05', '06']) {
      const fixture = floor.entities.get('corridor.light.' + id)!
      expect(fixture.position.y).toBeCloseTo(bay.soffit - 0.08)
      const point = floor.group.getObjectByName('corridor.light.' + id + '.point')!
      expect(point.position.y).toBeCloseTo(bay.soffit - 0.35)
      expect(point.position.x).toBe(fixture.position.x)
    }
    floor.dispose()
  })

  it('blocks both facing piers and clears Watcher poses, the hall and all five door sweeps', () => {
    const floor = buildUniversityFloor()
    const player = new PlayerCollider()
    const world = new CollisionWorld()
    const bay = floor.corridor.serviceBay
    floor.group.updateMatrixWorld(true)
    const ids = registerUniversityFloorColliders(world, floor)
    const proxies = floor.collisionMeshes.filter((object) => object.name.startsWith('corridor.wall.service.'))
    expect(ids.filter((id) => id.includes('wall.service.'))).toHaveLength(proxies.length)
    const boxes = proxies.map((object) => new Box3().setFromObject(object))
    const z = bay.root.position.z
    const width = floor.config.corridorWidth
    const safe = (x: number, dz: number) => world.isPositionSafe(player, new Vector3(x, 0, z + dz))
    expect(safe(bay.start + 6.84, 0.55)).toBe(false)
    expect(safe(bay.start + 6.84, width - 0.42)).toBe(false)
    for (let x = bay.start; x <= bay.end; x += 0.1) expect(safe(x, width / 2)).toBe(true)
    for (const pose of listWatcherSpawnPoses(floor)) expect(safe(pose.x, pose.z - z)).toBe(true)
    const doors = floor.doors.filter(({ build }) =>
      floor.corridor.lockedDoorIds.includes(build.entityId) || build.entityId.startsWith('classroom.'))
    expect(doors).toHaveLength(5)
    for (const spec of doors) {
      const door = new DoorController(spec.build, world, { access: spec.access, openAngle: spec.openAngle })
      for (let i = 0; i <= 16; i++) {
        door.directPose(door.getOpenAngle() * i / 16)
        spec.build.group.updateMatrixWorld(true)
        const leaf = new Box3().setFromObject(spec.build.doorLeaf)
        expect(boxes.some((box) => box.intersectsBox(leaf)), spec.build.entityId).toBe(false)
      }
    }
    floor.dispose()
  })

  it('walks both sides of the pinch through the bend to B without a detour or recovery', () => {
    const floor = buildUniversityFloor()
    const world = new CollisionWorld()
    floor.group.updateMatrixWorld(true)
    registerUniversityFloorColliders(world, floor)
    for (const spec of floor.doors) {
      new DoorController(spec.build, world, {
        access: spec.access, locked: spec.locked, openAngle: spec.openAngle,
      })
    }
    const bay = floor.corridor.serviceBay
    const b = floor.staircases.descent.corridorSafe
    const middle = bay.root.position.z + floor.config.corridorWidth / 2
    const { walkSpeed } = locomotionSettingsFromPlayer()
    for (const offset of [-0.55, 0, 0.55]) {
      const start = new Vector3(bay.start - 0.3, 0, middle + offset)
      const bend = new Vector3(b.x, 0, start.z)
      const result = traverseRoute(new PlayerCollider(), world, new Vector3(), {
        routeName: 'service bay lane ' + offset,
        initialSpawn: start,
        waypoints: [bend, b],
        horizontalTolerance: 0.12,
      })
      expect(result.success, result.failureMessage).toBe(true)
      expect(result.recoveryCount).toBe(0)
      expect(result.usedIntermediateTeleport).toBe(false)
      const freeWalkTime = (start.distanceTo(bend) + bend.distanceTo(b)) / walkSpeed
      expect(result.totalSeconds).toBeLessThan(freeWalkTime + 1)
    }
    floor.dispose()
  })

  it('keeps individual workstation state through opaque door culling and directed motion', () => {
    const floor = buildUniversityFloor()
    const door = floor.startClassroom.doors[0]
    const stations = floor.startClassroom.group.getObjectByName('ClassroomStart.workstations')!
    const item = floor.entities.require('classroom.chair.instructor')
    expect(stations.getObjectById(item.id)).toBe(item)
    item.visible = false
    const hall = floor.corridor.serviceBay.root.position.z + 1
    floor.updateClassroomVisibility(hall)
    expect(stations.visible).toBe(false)
    door.hinge.rotation.y = 0.02
    floor.updateClassroomVisibility(hall)
    expect(stations.visible).toBe(true)
    door.hinge.rotation.y = 0
    floor.updateClassroomVisibility(floor.spawnFeet.z)
    expect(stations.visible).toBe(true)
    expect(item.visible).toBe(false)
    floor.dispose()
  })
})

function socket() {
  return new Group().add(new Group())
}

describe('local service models', () => {
  it('retains the procedural fittings after a failed request or incompatible dimensions', async () => {
    const cabinet = socket()
    const risers = socket()
    const wrong = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    const dispose = vi.spyOn(wrong.geometry, 'dispose')
    const models = loadServiceModels(cabinet, risers, async (url) => {
      if (url.endsWith('utility_box_02.glb')) throw new Error('offline')
      return new Group().add(wrong)
    })
    await models.ready
    expect(Object.values(models.status)).toEqual(['fallback', 'fallback'])
    expect(cabinet.children[0].visible && risers.children[0].visible).toBe(true)
    expect(dispose).toHaveBeenCalledTimes(1)
    models.dispose()
  })

  it('shares both risers and releases each resource exactly once', async () => {
    const pipe = new Mesh(new BoxGeometry(0.207, 1.955, 0.206), new MeshStandardMaterial({ map: new Texture() }))
    const release = [pipe.geometry, pipe.material, pipe.material.map!].map((item) => vi.spyOn(item, 'dispose'))
    const cabinet = socket()
    const risers = socket()
    const read = vi.fn(async (url: string) => new Group().add(url.endsWith('industrial_pipe_02.glb')
      ? pipe : new Mesh(new BoxGeometry(0.92, 1.12, 0.432), new MeshStandardMaterial())))
    const models = loadServiceModels(cabinet, risers, read)
    await models.ready
    expect(read).toHaveBeenCalledTimes(2)
    expect(Object.values(models.status)).toEqual(['loaded', 'loaded'])
    expect(cabinet.children[0].visible || risers.children[0].visible).toBe(false)
    const twin = risers.children[1].children[1] as Mesh
    expect(twin.geometry).toBe(pipe.geometry)
    expect(twin.material).toBe(pipe.material)
    expect(twin.position.x - pipe.position.x).toBeCloseTo(0.26)
    models.dispose()
    for (const spy of release) expect(spy).toHaveBeenCalledTimes(1)
    expect(risers.children).toHaveLength(1)
  })

  it('disposes late results without attaching to a retired floor', async () => {
    const cabinet = socket()
    const risers = socket()
    const release = vi.fn()
    const models = loadServiceModels(cabinet, risers, async () => {
      const item = new Mesh(new BoxGeometry(0.92, 1.12, 0.432), new MeshStandardMaterial())
      item.geometry.addEventListener('dispose', release)
      return new Group().add(item)
    })
    models.dispose()
    await models.ready
    expect(release).toHaveBeenCalledTimes(2)
    expect(cabinet.children).toHaveLength(1)
    expect(risers.children).toHaveLength(1)
  })
})

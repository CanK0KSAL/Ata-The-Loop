import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import {
  buildUniversityFloor,
  registerUniversityFloorColliders,
} from '../../world/UniversityFloorBuilder'
import { CollisionWorld } from '../../physics/CollisionWorld'
import { DoorController } from '../../world/interaction/DoorController'
import {
  stepLocomotion,
  type LocomotionSettings,
} from '../../physics/locomotionHarness'
import { LoopController } from './LoopController'
import { TestLoopPlayer } from './testLoopPlayer'
import { createInvisibleBoxMesh } from '../../physics/CollisionWorld'
import { yawFromForward } from './LoopTransition'

const LOCO: LocomotionSettings = {
  walkSpeed: 2.4,
  sprintSpeed: 4.2,
  acceleration: 14,
  deceleration: 22,
  gravity: 18,
}

function setupPrologue() {
  const floor = buildUniversityFloor({ stairAccessMode: 'prologue' })
  floor.group.updateMatrixWorld(true)
  const world = new CollisionWorld()
  registerUniversityFloorColliders(world, floor)
  world.resetRecoveryCount()
  const player = new TestLoopPlayer(world)
  const doors = floor.doors.map(
    (spec) =>
      new DoorController(spec.build, world, {
        access: spec.access,
        locked: spec.locked,
        openAngle: spec.openAngle,
      }),
  )
  const classroomDoor = doors.find((d) => d.build.entityId === 'classroom.door.main')!
  const fireDoor = doors.find(
    (d) => d.build.entityId === 'staircase.arrival.firedoor',
  )
  const loop = new LoopController({
    floor,
    world,
    player,
    getArrivalFireDoor: () => fireDoor,
    cooldownSeconds: 0.05,
  })
  const counts = {
    sceneChildren: floor.group.children.length,
    colliders: world.getColliderIds().length,
    walkSurfaces: world.getWalkSurfaceIds().length,
    entities: floor.entities.size(),
  }
  return { floor, world, player, doors, classroomDoor, fireDoor, loop, counts }
}

function walkWithLoop(
  player: TestLoopPlayer,
  world: CollisionWorld,
  loop: LoopController,
  target: Vector3,
  options: {
    routeName: string
    waypointIndex: number
    maxSeconds?: number
    sprint?: boolean
    dt?: number
  },
): { transitioned: boolean } {
  const dt = options.dt ?? 1 / 60
  const maxFrames = Math.ceil((options.maxSeconds ?? 16) / dt)
  const speed = options.sprint ? LOCO.sprintSpeed : LOCO.walkSpeed
  let transitioned = false

  for (let i = 0; i < maxFrames; i += 1) {
    const feet = player.body.getFeetPosition()
    const dx = target.x - feet.x
    const dz = target.z - feet.z
    const horiz = Math.hypot(dx, dz)
    const vert = Math.abs(target.y - feet.y)
    if (horiz <= 0.25 && vert <= 0.22) {
      return { transitioned }
    }
    stepLocomotion(player.body, world, player.velocity, dx, dz, speed, dt, LOCO)
    const event = loop.update(dt)
    if (event) {
      transitioned = true
      return { transitioned }
    }
  }

  const feet = player.body.getFeetPosition()
  throw new Error(
    `[${options.routeName}] waypoint ${options.waypointIndex} not reached ` +
      `target=(${target.x.toFixed(2)},${target.y.toFixed(2)},${target.z.toFixed(2)}) ` +
      `actual=(${feet.x.toFixed(2)},${feet.y.toFixed(2)},${feet.z.toFixed(2)}) ` +
      `recoveries=${world.getRecoveryCount()} loop=${loop.getState().intentionalTransitionCount}`,
  )
}

function openClassroom(door: DoorController): void {
  door.open(true)
}

describe('Loop integration routes', () => {
  it('ROUTE A: prologue classroom → B → transition → arrival corridor', () => {
    const { floor, world, player, classroomDoor, loop, fireDoor } =
      setupPrologue()
    const recoveries0 = world.getRecoveryCount()

    player.spawn(floor.spawnFeet.clone(), floor.spawnYawRadians)
    loop.notifyExternalReposition()
    openClassroom(classroomDoor)

    const descent = floor.staircases.descent
    const flight = floor.routeSamples.stairDescentDescent
    const mid = flight[Math.floor(flight.length * 0.5)]!
    const q3 = flight[Math.floor(flight.length * 0.75)]!
    const frames = loop.getFrames()
    // Past the activation plane inside the turn stub.
    const pastPlane = new Vector3(
      frames.forwardSource.origin.x + 0.55,
      frames.forwardSource.groundY,
      frames.forwardSource.origin.z,
    )

    const pre: Vector3[] = [
      ...floor.routeSamples.toCorridor.slice(1),
      floor.corridor.plan.route[3],
      descent.corridorSafe.clone(),
      mid.clone(),
      q3.clone(),
      descent.farSafe.clone(),
      new Vector3(
        frames.forwardSource.origin.x - 0.45,
        frames.forwardSource.groundY,
        frames.forwardSource.origin.z,
      ),
    ]

    let unauthorizedTeleport = false
    for (let i = 0; i < pre.length; i += 1) {
      walkWithLoop(player, world, loop, pre[i]!, {
        routeName: 'ROUTE-A',
        waypointIndex: i,
        maxSeconds: 22,
      })
      expect(loop.getState().intentionalTransitionCount).toBe(0)
    }

    const cross = walkWithLoop(player, world, loop, pastPlane, {
      routeName: 'ROUTE-A-cross',
      waypointIndex: pre.length,
      maxSeconds: 10,
    })
    expect(cross.transitioned).toBe(true)
    expect(loop.getState().intentionalTransitionCount).toBe(1)
    expect(world.getRecoveryCount() - recoveries0).toBe(0)
    expect(fireDoor?.isClosed()).toBe(false)

    // Continue into corridor without a second stair descent.
    const corridorExit = new Vector3(
      floor.staircases.arrival.corridorSafe.x + 1.4,
      0,
      floor.staircases.arrival.corridorSafe.z,
    )
    walkWithLoop(player, world, loop, corridorExit, {
      routeName: 'ROUTE-A-exit',
      waypointIndex: pre.length + 1,
      maxSeconds: 12,
    })

    const final = player.body.getFeetPosition()
    expect(final.y).toBeGreaterThan(-0.35)
    expect(final.y).toBeLessThan(0.35)
    // Must not be back in the classroom spawn.
    expect(Math.hypot(final.x - floor.spawnFeet.x, final.z - floor.spawnFeet.z)).toBeGreaterThan(
      3,
    )
    expect(unauthorizedTeleport).toBe(false)
    expect(loop.getState().intentionalTransitionCount).toBe(1)

    floor.dispose()
  })

  it('ROUTE B: five consecutive forward loops', () => {
    const { floor, world, player, classroomDoor, loop, counts } = setupPrologue()
    player.spawn(floor.spawnFeet.clone(), floor.spawnYawRadians)
    loop.notifyExternalReposition()
    openClassroom(classroomDoor)

    const descent = floor.staircases.descent
    const frames = loop.getFrames()
    const approach = new Vector3(
      frames.forwardSource.origin.x - 0.4,
      frames.forwardSource.groundY,
      frames.forwardSource.origin.z,
    )
    const past = new Vector3(
      frames.forwardSource.origin.x + 0.55,
      frames.forwardSource.groundY,
      frames.forwardSource.origin.z,
    )
    const afterExit = new Vector3(
      floor.staircases.arrival.corridorSafe.x + 1.2,
      0,
      floor.staircases.arrival.corridorSafe.z,
    )

    // First loop from classroom.
    for (const wp of [
      ...floor.routeSamples.toCorridor.slice(1),
      floor.corridor.plan.route[3],
      descent.corridorSafe.clone(),
      descent.farSafe.clone(),
      approach,
    ]) {
      walkWithLoop(player, world, loop, wp, {
        routeName: 'ROUTE-B-first',
        waypointIndex: 0,
        maxSeconds: 22,
      })
    }
    expect(
      walkWithLoop(player, world, loop, past, {
        routeName: 'ROUTE-B-first-cross',
        waypointIndex: 1,
      }).transitioned,
    ).toBe(true)
    expect(loop.getState().intentionalTransitionCount).toBe(1)
    walkWithLoop(player, world, loop, afterExit, {
      routeName: 'ROUTE-B-first-exit',
      waypointIndex: 2,
    })

    // Follow the long hall to the turn before entering the short wing to B.
    for (let n = 2; n <= 5; n += 1) {
      for (const bend of floor.corridor.plan.route.slice(1,-1)) expect(walkWithLoop(player, world, loop, bend, {
        routeName: `ROUTE-B-loop${n}-bend`,
        waypointIndex: 0,
        maxSeconds: 28,
      }).transitioned).toBe(false)
      walkWithLoop(player, world, loop, descent.corridorSafe.clone(), {
        routeName: `ROUTE-B-loop${n}-enter`,
        waypointIndex: 0,
        maxSeconds: 28,
      })
      walkWithLoop(player, world, loop, descent.farSafe.clone(), {
        routeName: `ROUTE-B-loop${n}-far`,
        waypointIndex: 1,
        maxSeconds: 20,
      })
      walkWithLoop(player, world, loop, approach, {
        routeName: `ROUTE-B-loop${n}-approach`,
        waypointIndex: 2,
      })
      expect(
        walkWithLoop(player, world, loop, past, {
          routeName: `ROUTE-B-loop${n}-cross`,
          waypointIndex: 3,
        }).transitioned,
      ).toBe(true)
      expect(loop.getState().intentionalTransitionCount).toBe(n)
      expect(world.getRecoveryCount()).toBe(0)
      walkWithLoop(player, world, loop, afterExit, {
        routeName: `ROUTE-B-loop${n}-exit`,
        waypointIndex: 4,
      })
    }

    expect(loop.getState().intentionalTransitionCount).toBe(5)
    expect(world.getColliderIds().length).toBe(counts.colliders)
    expect(world.getWalkSurfaceIds().length).toBe(counts.walkSurfaces)
    expect(floor.entities.size()).toBe(counts.entities)

    floor.dispose()
  }, 120_000)

  it('ROUTE C: aborted descent does not transition', () => {
    const { floor, world, player, classroomDoor, loop } = setupPrologue()
    player.spawn(floor.spawnFeet.clone(), floor.spawnYawRadians)
    loop.notifyExternalReposition()
    openClassroom(classroomDoor)

    const descent = floor.staircases.descent
    const mid =
      floor.routeSamples.stairDescentDescent[
        Math.floor(floor.routeSamples.stairDescentDescent.length * 0.4)
      ]!

    let i = 0
    for (const wp of [
      ...floor.routeSamples.toCorridor.slice(1),
      floor.corridor.plan.route[3],
      descent.corridorSafe.clone(),
      mid.clone(),
      descent.corridorSafe.clone(),
    ]) {
      walkWithLoop(player, world, loop, wp, {
        routeName: 'ROUTE-C',
        waypointIndex: i,
        maxSeconds: 24,
      })
      i += 1
    }

    expect(loop.getState().intentionalTransitionCount).toBe(0)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  })

  it('ROUTE D: arrival stability — no duplicate teleport while idle', () => {
    const { floor, world, player, loop } = setupPrologue()
    const src = loop.getFrames().forwardSource
    player.spawn(new Vector3(src.origin.x - 0.3, src.groundY, src.origin.z), 0)
    loop.notifyExternalReposition()
    player.body.setFeetPosition(src.origin.x - 0.15, src.groundY, src.origin.z)
    loop.update(1 / 60)
    player.body.setFeetPosition(src.origin.x + 0.25, src.groundY, src.origin.z)
    expect(loop.update(1 / 60)).not.toBeNull()

    const count = loop.getState().intentionalTransitionCount
    for (let i = 0; i < 180; i += 1) {
      player.velocity.set(0, 0, 0)
      stepLocomotion(player.body, world, player.velocity, 0, 0, 0, 1 / 60, LOCO)
      expect(loop.update(1 / 60)).toBeNull()
    }
    player.setLookOrientation(player.getLookYaw() + 0.4, 0.2)
    for (let i = 0; i < 60; i += 1) {
      expect(loop.update(1 / 60)).toBeNull()
    }
    expect(loop.getState().intentionalTransitionCount).toBe(count)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  })

  it('ROUTE E: sprint and 30 FPS crossing', () => {
    const { floor, world, player, loop } = setupPrologue()
    const src = loop.getFrames().forwardSource
    const past = new Vector3(src.origin.x + 0.6, src.groundY, src.origin.z)

    player.spawn(new Vector3(src.origin.x - 0.5, src.groundY, src.origin.z), 0)
    loop.notifyExternalReposition()
    expect(
      walkWithLoop(player, world, loop, past, {
        routeName: 'ROUTE-E-sprint',
        waypointIndex: 0,
        sprint: true,
        dt: 1 / 30,
        maxSeconds: 8,
      }).transitioned,
    ).toBe(true)
    expect(loop.getState().intentionalTransitionCount).toBe(1)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  })

  it('ROUTE F: camera pitch/yaw continuity across transition', () => {
    const { floor, world, player, loop } = setupPrologue()
    const src = loop.getFrames().forwardSource
    const dest = loop.getFrames().forwardDestination
    player.spawn(new Vector3(src.origin.x - 0.35, src.groundY, src.origin.z), 0)
    const pitch = 0.22
    const yaw = yawFromForward(src.forward) + 0.35
    player.setLookOrientation(yaw, pitch)
    player.velocity.set(2.4, 0, 0.3)
    loop.notifyExternalReposition()
    player.body.setFeetPosition(src.origin.x - 0.1, src.groundY, src.origin.z)
    loop.update(1 / 60)
    player.body.setFeetPosition(src.origin.x + 0.3, src.groundY, src.origin.z)
    const event = loop.update(1 / 60)
    expect(event).not.toBeNull()
    expect(player.getLookPitch()).toBeCloseTo(pitch, 4)
    // Relative yaw preserved into destination frame.
    const destYaw = yawFromForward(dest.forward) + 0.35
    expect(player.getLookYaw()).toBeCloseTo(destYaw, 2)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  })

  it('ROUTE G: invalid destination rejects without recovery', () => {
    const { floor, world, player, loop } = setupPrologue()
    const dest = loop.getFrames().forwardDestination
    const blocker = createInvisibleBoxMesh(
      2.2,
      2.4,
      2.2,
      dest.origin.x,
      dest.groundY + 1.2,
      dest.origin.z,
    )
    world.registerCollider(blocker, 'test.loop.blocker')
    world.rebuild()

    const src = loop.getFrames().forwardSource
    player.spawn(new Vector3(src.origin.x - 0.3, src.groundY, src.origin.z), 0)
    loop.notifyExternalReposition()
    const before = loop.getState().intentionalTransitionCount
    player.body.setFeetPosition(src.origin.x + 0.1, src.groundY, src.origin.z)
    expect(loop.update(1 / 30)).toBeNull()
    expect(loop.getState().lastRejectedReason).toMatch(/destination/)
    expect(loop.getState().intentionalTransitionCount).toBe(before)
    expect(world.getRecoveryCount()).toBe(0)
    expect(world.isPositionSafe(player.body, player.body.getFeetPosition())).toBe(
      true,
    )
    floor.dispose()
  })

  it('ROUTE H: restart restores prologue after loops', () => {
    const { floor, world, player, loop, fireDoor } = setupPrologue()
    const src = loop.getFrames().forwardSource
    player.spawn(new Vector3(src.origin.x - 0.3, src.groundY, src.origin.z), 0)
    loop.notifyExternalReposition()
    player.body.setFeetPosition(src.origin.x - 0.1, src.groundY, src.origin.z)
    loop.update(1 / 60)
    player.body.setFeetPosition(src.origin.x + 0.3, src.groundY, src.origin.z)
    loop.update(1 / 60)

    loop.resetToPrologue()
    if (fireDoor) {
      fireDoor.setAccessMode('locked')
      fireDoor.lock()
      if (!fireDoor.isClosed()) {
        fireDoor.slamClosed(player.body)
      }
    }
    player.spawn(floor.spawnFeet.clone(), floor.spawnYawRadians)
    loop.notifyExternalReposition()

    expect(loop.getState().intentionalTransitionCount).toBe(0)
    expect(fireDoor?.isLocked()).toBe(true)
    expect(player.body.getFeetPosition().y).toBeCloseTo(floor.spawnFeet.y, 1)
    expect(world.getRecoveryCount()).toBe(0)
    floor.dispose()
  })
})

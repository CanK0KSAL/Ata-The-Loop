# Collision System

Phase 1.3 introduces a reusable static collision world for ATA: The Loop.

## Overview

| Piece | Role |
| --- | --- |
| `CollisionWorld` | Registers meshes, syncs world AABBs when dirty, resolves capsule movement |
| `PlayerCollider` | Physical Three.js `Capsule` body (independent from camera head bob) |
| `collisionMath` | Substeps, ground normals, velocity sliding, capsule–AABB tests |
| `CollisionDebug` | DEV-only F3 wireframe overlays |

### Algorithm choice

Three.js `Capsule` + `Octree` triangle queries were evaluated. Resting contact against large box faces was unreliable for this project’s axis-aligned interiors, so **capsule–AABB** collision is used instead:

- Player body: Three.js `Capsule`
- World solids: world-space AABBs derived from registered meshes
- Response: penetration resolution + velocity sliding + fixed substeps

This stays engine-light (no external physics library) and fits corridors, classrooms, furniture boxes, and future door AABBs. Irregular meshes can still be registered; their bounds are conservative AABBs.

## Player body

- Height: **1.80 m**
- Radius: **0.30 m**
- Eye height: **1.70 m** (camera only; bob never feeds into physics)

## How world builders should register geometry

1. Build visual meshes as usual.
2. Keep a list of **solid** meshes (walls, floors, furniture, door meshes, etc.).
3. After adding them to the scene, call:

```ts
scene.updateMatrixWorld(true)

for (const mesh of solidMeshes) {
  collisionWorld.registerCollider(mesh, `level:${mesh.name}`)
}
```

4. When a collider moves later (furniture / closed door leaf):

```ts
collisionWorld.updateCollider('collision:classroom.chair.01')
```

5. To remove (open door leaf — avoid fat rotated AABBs blocking the opening):

```ts
collisionWorld.removeCollider('collision:classroom.door.main')
```

Classroom doors use `DoorController`, which registers the leaf only near the closed pose and removes it while open. Prefer that API over keeping a permanently registered rotating leaf AABB.

Phase 1.5 floor assembly avoids stacking duplicate wall colliders where classroom and corridor meet (corridor north wall only outside the classroom footprint; second classroom omits its door-wall slabs when embedded).

AABB bounds are **not** refreshed every frame. They sync lazily on the next collision query after a register/remove/update.

`EntityRegistry.bindCollisionWorld(world)` plus `colliderId` on `register()` lets chair / furniture resets call `updateCollider` automatically.

## Movement API

```ts
collisionWorld.movePlayer(playerCollider, velocity, deltaSeconds)
collisionWorld.isPositionSafe(playerCollider, feetPosition)
collisionWorld.resetPlayerToSpawn(playerCollider, preferredFeet, velocity)
collisionWorld.teleportPlayer(playerCollider, feetPosition, velocity, {
  resetVelocity: true,
  settle: true,
})
```

`teleportPlayer` is the hook future loop transitions should use. It can preserve camera look (handled by `PlayerController`) while resetting velocity and settling onto the floor.

## Debug

In development builds, press **F3** to toggle collider AABB helpers. Debug overlays are not created in production builds.

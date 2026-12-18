# Collision System

Phase 1.3 introduces a reusable static collision world for ATA: The Loop.

## Overview

| Piece | Role |
| --- | --- |
| `CollisionWorld` | Registers meshes, syncs world AABBs when dirty, resolves capsule movement |
| `WalkSurface` | Continuous height fields for stair flights / ramps |
| `PlayerCollider` | Physical Three.js `Capsule` body (independent from camera head bob) |
| `collisionMath` | Substeps, ground normals, velocity sliding, capsule–AABB tests |
| `CollisionDebug` | DEV-only F3 wireframe overlays |

### Algorithm choice

Three.js `Capsule` + `Octree` triangle queries were evaluated. Resting contact against large box faces was unreliable for this project’s axis-aligned interiors, so **capsule–AABB** collision is used instead:

- Player body: Three.js `Capsule`
- World solids: world-space AABBs derived from registered meshes
- Stair flights **and stair landings**: **walk surfaces** (height sampling) — not thick floor AABBs that create vertical lips at seams
- Response: predict walk height before horizontal resolve, then penetration resolution + velocity sliding + fixed substeps + walk-surface snap
- Landing transitions: `prepareWalkSurfaceElevation` raises/lowers the capsule onto a reachable connected surface before AABB lips are treated as walls
- Step-up uses the **intended** horizontal speed (not the post-resolve zeroed velocity)
- `applyWalkSurface` re-validates support after collision correction before reporting grounded
- Recovery diagnostics: `getLastRecoveryDiagnostic()` (never treat recovery as successful traversal)

This stays engine-light (no external physics library) and fits corridors, classrooms, furniture boxes, doors, and stairwells. Irregular meshes can still be registered; their bounds are conservative AABBs.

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

Manual and directed leaves keep the same collider throughout motion. Axis-aligned poses use the thin world bounds. Diagonal poses use the oriented leaf test. Manual movement checks each angular step, including long frames. A blocked close reverses without a closing impact.

### Directed doors

They're All Open keeps each leaf registered. `CollisionWorld.setOrientedBox` uses the world AABB for the initial overlap check, then tests the upright capsule in the rotated leaf's local coordinates and rotates the contact normal back into world space.

`DoorController.sweepClear` checks the remaining hinge arc and pads each sample for the travel between samples. If the player enters the arc, movement pauses. After two failed retries the encounter abandons that beat. If restoration would cross the player, the controller retains the solid leaf and restores the saved pose and collider registration once the arc clears. No player repositioning is required.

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

### Walk surfaces (Phase 1.6)

```ts
collisionWorld.registerWalkSurface(surface)
collisionWorld.sampleWalkHeight(x, z)
```

Each frame substep, if the player’s XZ lies on a surface and feet are within snap tolerance, feet Y is set to the sampled height and the body is marked grounded. Visible stair treads may remain individual meshes.

### Out-of-world recovery

```ts
collisionWorld.setWorldBounds({ minY: lowestValidY - 1.5 }) // ≈ −4.9 after 1.6.1
collisionWorld.setRecoveryPosition(spawnFeet)
```

`minY` must sit **below** the lowest valid stair landing (descent far landing ≈ −3.4).  
If feet drop below `minY`, `movePlayer` resets to the recovery position and increments a DEV-visible counter. Fix missing geometry first; this is only a safety net — never the loop mechanic.

## Debug

In development builds, press **F3** to toggle collider AABB helpers. Debug overlays are not created in production builds.

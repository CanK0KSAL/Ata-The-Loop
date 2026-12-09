import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  type Mesh,
} from 'three'
import type { PhysicalTileSize } from './MaterialTypes'

export type { PhysicalTileSize }

/**
 * Physical UV scaling via geometry UVs (preferred over mutating shared Texture.repeat).
 *
 * BoxGeometry default UVs cover 0–1 per face. We scale U/V by face_size / tile_size
 * so a 10 m × 3 m wall with a 2 m tile shows ~5 × 1.5 repeats.
 */

/** Face order in Three.js BoxGeometry UV attribute groups: +X -X +Y -Y +Z -Z */
const FACE_DIMS: Array<{ u: 'x' | 'y' | 'z'; v: 'x' | 'y' | 'z' }> = [
  { u: 'z', v: 'y' }, // +X
  { u: 'z', v: 'y' }, // -X
  { u: 'x', v: 'z' }, // +Y
  { u: 'x', v: 'z' }, // -Y
  { u: 'x', v: 'y' }, // +Z
  { u: 'x', v: 'y' }, // -Z
]

export function computeUvScale(
  physicalMeters: number,
  tileMeters: number,
): number {
  if (tileMeters <= 0) {
    return 1
  }
  return Math.max(physicalMeters / tileMeters, 0.05)
}

/**
 * Rebuild BoxGeometry UVs for physical tile coverage.
 * Mutates geometry in place; does not change vertex positions or collision AABB.
 */
export function applyBoxPhysicalUVs(
  geometry: BufferGeometry,
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  tile: PhysicalTileSize,
): void {
  const uvAttr = geometry.getAttribute('uv')
  if (!(uvAttr instanceof BufferAttribute)) {
    return
  }

  const sizes = { x: sizeX, y: sizeY, z: sizeZ }
  // Each face has 4 vertices in BoxGeometry (indexed or non-indexed).
  // Three.js BoxGeometry is non-indexed with 4 verts × 6 faces = 24.
  const vertsPerFace = 4
  for (let face = 0; face < 6; face += 1) {
    const dims = FACE_DIMS[face]!
    const uScale = computeUvScale(sizes[dims.u], tile.widthMeters)
    const vScale = computeUvScale(sizes[dims.v], tile.heightMeters)
    for (let i = 0; i < vertsPerFace; i += 1) {
      const idx = face * vertsPerFace + i
      const u = uvAttr.getX(idx)
      const v = uvAttr.getY(idx)
      // Default UV is 0 or 1 — scale from corner.
      uvAttr.setXY(idx, u * uScale, v * vScale)
    }
  }
  uvAttr.needsUpdate = true
  geometry.userData.physicalTileSize = { ...tile }
  geometry.userData.physicalSize = { x: sizeX, y: sizeY, z: sizeZ }
}

export function createPhysicalBoxGeometry(
  width: number,
  height: number,
  depth: number,
  tile: PhysicalTileSize,
): BoxGeometry {
  const geo = new BoxGeometry(width, height, depth)
  applyBoxPhysicalUVs(geo, width, height, depth, tile)
  return geo
}

/**
 * Apply physical UVs using tile size from material.userData if present.
 */
export function applyMeshPhysicalUVsFromMaterial(
  mesh: Mesh,
  sizeX: number,
  sizeY: number,
  sizeZ: number,
): void {
  const mat = mesh.material
  const materials = Array.isArray(mat) ? mat : [mat]
  for (const m of materials) {
    const tile = m.userData?.physicalTileSize as PhysicalTileSize | undefined
    if (tile) {
      applyBoxPhysicalUVs(mesh.geometry, sizeX, sizeY, sizeZ, tile)
      return
    }
  }
}

/** Expected UV corner scales for tests (max U / max V on +Z face). */
export function expectedFaceUvExtents(
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  tile: PhysicalTileSize,
  face: '+x' | '-x' | '+y' | '-y' | '+z' | '-z' = '+z',
): { u: number; v: number } {
  const map = {
    '+x': FACE_DIMS[0],
    '-x': FACE_DIMS[1],
    '+y': FACE_DIMS[2],
    '-y': FACE_DIMS[3],
    '+z': FACE_DIMS[4],
    '-z': FACE_DIMS[5],
  } as const
  const dims = map[face]!
  const sizes = { x: sizeX, y: sizeY, z: sizeZ }
  return {
    u: computeUvScale(sizes[dims.u], tile.widthMeters),
    v: computeUvScale(sizes[dims.v], tile.heightMeters),
  }
}

/** Read max UV on a face from geometry (for tests). */
export function readFaceUvMax(
  geometry: BufferGeometry,
  faceIndex: number,
): { u: number; v: number } {
  const uvAttr = geometry.getAttribute('uv') as BufferAttribute
  let maxU = 0
  let maxV = 0
  const base = faceIndex * 4
  for (let i = 0; i < 4; i += 1) {
    maxU = Math.max(maxU, uvAttr.getX(base + i))
    maxV = Math.max(maxV, uvAttr.getY(base + i))
  }
  return { u: maxU, v: maxV }
}

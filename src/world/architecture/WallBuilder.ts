import { BoxGeometry, Group, Mesh, type Material, type Object3D } from 'three'
import {
  applyBoxPhysicalUVs,
  type PhysicalTileSize,
} from '../materials/SurfaceMapping'

export interface WallSegmentSpec {
  /** Centre X. */
  x: number
  /** Centre Y. */
  y: number
  /** Centre Z. */
  z: number
  width: number
  height: number
  depth: number
  name: string
}

const DEFAULT_WALL_TILE: PhysicalTileSize = { widthMeters: 2, heightMeters: 2 }

function tileFromMaterial(material: Material): PhysicalTileSize {
  const tile = (material as { userData?: { physicalTileSize?: PhysicalTileSize } })
    .userData?.physicalTileSize
  return tile ?? DEFAULT_WALL_TILE
}

/**
 * Builds solid wall segments. Openings are formed by omitting spans
 * rather than cutting holes in a single slab.
 */
export function buildWallSegments(
  segments: WallSegmentSpec[],
  material: Material,
  parent: Group,
  collisionMeshes: Object3D[],
): Mesh[] {
  const meshes: Mesh[] = []
  const tile = tileFromMaterial(material)

  for (const segment of segments) {
    if (segment.width <= 0.001 || segment.height <= 0.001 || segment.depth <= 0.001) {
      continue
    }

    const geometry = new BoxGeometry(segment.width, segment.height, segment.depth)
    applyBoxPhysicalUVs(
      geometry,
      segment.width,
      segment.height,
      segment.depth,
      tile,
    )
    const mesh = new Mesh(geometry, material)
    mesh.position.set(segment.x, segment.y, segment.z)
    mesh.name = segment.name
    parent.add(mesh)
    collisionMeshes.push(mesh)
    meshes.push(mesh)
  }

  return meshes
}

export function buildBaseboard(
  x: number,
  z: number,
  width: number,
  depth: number,
  material: Material,
  name: string,
): Mesh {
  const tile = tileFromMaterial(material)
  const geometry = new BoxGeometry(width, 0.08, depth)
  applyBoxPhysicalUVs(geometry, width, 0.08, depth, tile)
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, 0.04, z)
  mesh.name = name
  return mesh
}

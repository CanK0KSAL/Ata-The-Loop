import { Box3, Group, Mesh, MeshStandardMaterial, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

type ModelName = 'security_camera_01' | 'utility_box_02' | 'industrial_pipe_02'
type ReadModel = (url: string) => Promise<Group>

function releaseModel(group: Group): void {
  const textures = new Set<Texture>()
  const geometries = new Set<Mesh['geometry']>()
  const materials = new Set<MeshStandardMaterial>()
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return
    geometries.add(object.geometry)
    for (const mat of [object.material].flat()) {
      for (const value of Object.values(mat)) {
        if (value instanceof Texture) textures.add(value)
      }
      materials.add(mat)
    }
  })
  for (const geometry of geometries) geometry.dispose()
  for (const mat of materials) mat.dispose()
  for (const texture of textures) texture.dispose()
}

/** One owner per mounting set, including late arrivals after disposal. */
function modelLoader(read?: ReadModel) {
  let disposed = false
  const status: Partial<Record<ModelName, 'fallback' | 'loaded'>> = {}
  const sources: Group[] = []
  const loader = new GLTFLoader()
  const load = read ?? (async (url) => (await loader.loadAsync(url)).scene)

  async function mount(name: ModelName, parent: Group, expected: Vector3, scale: number) {
    status[name] = 'fallback'
    if (!read && typeof window === 'undefined') return
    let asset: Group | undefined
    try {
      asset = await load(import.meta.env.BASE_URL + 'models/' + name + '.glb')
      const mesh = asset.children[0]
      if (disposed || asset.children.length !== 1 || !(mesh instanceof Mesh) ||
          !(mesh.material instanceof MeshStandardMaterial)) return
      const bounds = new Box3().setFromObject(mesh)
      if (bounds.getSize(new Vector3()).distanceTo(expected) > 0.015) return
      // Centre at the mounting socket. GLTFLoader assigns sRGB only to colour maps.
      mesh.position.sub(bounds.getCenter(new Vector3()))
      asset.scale.setScalar(scale)
      const fallback = parent.children[0]
      if (name === 'security_camera_01') mesh.material.metalness = 0.3
      if (name === 'industrial_pipe_02') {
        // Both pipes share mesh data, maps and a single material.
        // The hall has no reflection probe. Keep paint legible in the recess.
        mesh.material.metalness = 0.36
        const twin = mesh.clone()
        mesh.position.x -= 0.13 / scale
        twin.position.x += 0.13 / scale
        asset.add(twin)
      }
      parent.add(asset)
      fallback.visible = false
      sources.push(asset)
      status[name] = 'loaded'
      asset = undefined
    } catch (error) {
      if (import.meta.env.DEV) console.warn('Using built-in service fittings', name, error)
    } finally {
      if (asset) releaseModel(asset)
    }
  }

  return {
    status, mount,
    dispose() {
      disposed = true
      for (const source of sources) {
        source.removeFromParent()
        releaseModel(source)
      }
      sources.length = 0
    },
  }
}

export function loadServiceModels(cabinet: Group, risers: Group, read?: ReadModel) {
  const { status, mount, dispose } = modelLoader(read)
  const ready = Promise.all([
    mount('utility_box_02', cabinet, new Vector3(0.92, 1.12, 0.432), 0.88),
    mount('industrial_pipe_02', risers, new Vector3(0.207, 1.955, 0.206), 1),
  ])
  return { status, ready, dispose }
}

export function loadCamera(parent: Group, read?: ReadModel) {
  const { status, mount, dispose } = modelLoader(read)
  const ready = mount('security_camera_01', parent, new Vector3(0.16955, 0.28605, 0.55367), 1)
  return { status, ready, dispose }
}

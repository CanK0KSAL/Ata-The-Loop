/**
 * Cumulative environmental detail layer (Phase 2.2.2).
 * Builds once; setDecay toggles visibility — no per-transition mesh allocation.
 */
import {
  BoxGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  type Texture,
} from 'three'
import type { EntityRegistry } from '../EntityRegistry'
import type { CorridorPlan } from '../FloorConfig'
import {
  activeDetailIds,
  buildEnvironmentalDetailCatalog,
  countActiveDetails,
  type EnvironmentalDetailSpec,
} from './EnvironmentalDetailCatalog'
import { createAllDetailTextures, type DetailTextureKind } from './DetailTextures'

export interface DecayDetailLayer {
  group: Group
  /** Primary presentation API — cumulative stage activation. */
  setDecay: (decay: number) => void
  getDecay: () => number
  /** Legacy opacity bridge (maps opacity≈0–1 onto decay for old callers). */
  setOpacity: (opacity: number) => void
  getOpacity: () => number
  getMeshCount: () => number
  getActiveCount: () => number
  getActiveIds: () => string[]
  getCatalogSize: () => number
  /** Stable fingerprint of active detail ids + decay band for stage comparison tests. */
  getPresentationFingerprint: () => string
  dispose: () => void
}

interface BuiltDetail {
  spec: EnvironmentalDetailSpec
  mesh: Mesh
  material: MeshStandardMaterial
}

/**
 * Build the environmental detail layer for the university floor.
 * Headless tests (no document) get a logical catalog without meshes.
 */
export function buildDecayDetailLayer(
  plan: CorridorPlan,
  entities: EntityRegistry,
  ceilingHeight: number,
): DecayDetailLayer {
  const group = new Group()
  group.name = 'DecayDetailLayer'
  const catalog = buildEnvironmentalDetailCatalog(plan, ceilingHeight)
  const built: BuiltDetail[] = []
  let currentDecay = 0
  const ownedTextures: Texture[] = []

  const hasDom =
    typeof document !== 'undefined' && typeof document.createElement === 'function'

  const applyVisibility = () => {
    for (const item of built) {
      const active = currentDecay + 1e-6 >= item.spec.minDecay
      item.mesh.visible = active
      if (item.spec.id === 'env.furniture.dust.bench.01') {
        const seat = entities.get('corridor.bench.01')
        if (seat) {
          item.mesh.position.set(seat.position.x,0.462,seat.position.z)
          item.mesh.rotation.order = 'YXZ'
          item.mesh.rotation.y = seat.rotation.y
        }
      }
      if (active) {
        const extra = Math.min(
          0.25,
          Math.max(0, (currentDecay - item.spec.minDecay) * 0.35),
        )
        item.material.opacity = Math.min(1, item.spec.opacity + extra)
      }
    }
  }

  if (!hasDom) {
    return {
      group,
      setDecay: (decay: number) => {
        currentDecay = Math.min(1, Math.max(0, decay))
      },
      getDecay: () => currentDecay,
      setOpacity: (opacity: number) => {
        currentDecay = Math.min(1, Math.max(0, opacity))
      },
      getOpacity: () => currentDecay,
      getMeshCount: () => 0,
      getActiveCount: () => countActiveDetails(catalog, currentDecay),
      getActiveIds: () => activeDetailIds(catalog, currentDecay),
      getCatalogSize: () => catalog.length,
      getPresentationFingerprint: () =>
        `${currentDecay.toFixed(3)}|${activeDetailIds(catalog, currentDecay).join(',')}`,
      dispose: () => {},
    }
  }

  const textures = createAllDetailTextures()
  for (const tex of Object.values(textures)) {
    ownedTextures.push(tex)
  }

  for (const spec of catalog) {
    const map = textures[spec.texture as DetailTextureKind]
    const mat = new MeshStandardMaterial({
      map,
      color: spec.color ?? 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
      roughness: 0.92,
      metalness: 0.02,
    })
    let mesh: Mesh
    if (spec.kind === 'box' || spec.kind === 'ceilingPanel') {
      const depth = spec.d ?? (spec.kind === 'ceilingPanel' ? 0.02 : 0.02)
      mesh = new Mesh(new BoxGeometry(spec.w, spec.h, depth), mat)
    } else {
      mesh = new Mesh(new PlaneGeometry(spec.w, spec.h), mat)
    }
    mesh.name = spec.id
    mesh.position.set(spec.x, spec.y, spec.z)
    if (spec.rotX) mesh.rotation.x = spec.rotX
    if (spec.rotY) mesh.rotation.y = spec.rotY
    if (spec.rotZ) mesh.rotation.z = spec.rotZ
    mesh.renderOrder = 2
    mesh.visible = false
    mesh.userData.environmentalDetail = true
    mesh.userData.minDecay = spec.minDecay
    mesh.userData.stage = spec.stage
    group.add(mesh)
    entities.register(spec.id, mesh)
    built.push({ spec, mesh, material: mat })
  }

  applyVisibility()

  return {
    group,
    setDecay: (decay: number) => {
      currentDecay = Math.min(1, Math.max(0, decay))
      applyVisibility()
    },
    getDecay: () => currentDecay,
    setOpacity: (opacity: number) => {
      // Bridge: treat opacity as decay for AtmosphereDirector legacy calls.
      currentDecay = Math.min(1, Math.max(0, opacity))
      applyVisibility()
    },
    getOpacity: () => currentDecay,
    getMeshCount: () => built.length,
    getActiveCount: () => countActiveDetails(catalog, currentDecay),
    getActiveIds: () => activeDetailIds(catalog, currentDecay),
    getCatalogSize: () => catalog.length,
    getPresentationFingerprint: () =>
      `${currentDecay.toFixed(3)}|${activeDetailIds(catalog, currentDecay).join(',')}`,
    dispose: () => {
      for (const item of built) {
        item.mesh.geometry.dispose()
        item.material.dispose()
      }
      for (const tex of ownedTextures) {
        tex.dispose()
      }
    },
  }
}

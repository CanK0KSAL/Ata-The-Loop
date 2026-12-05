import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import type { DoorController } from '../../world/interaction/DoorController'
import type { CollisionWorld } from '../../physics/CollisionWorld'
import type { PlayerCollider } from '../../physics/PlayerCollider'

export type AnomalyCategory = 'visual' | 'door' | 'landmark' | 'room'

export interface AnomalyContext {
  floor: UniversityFloorBuild
  world: CollisionWorld
  doors: DoorController[]
  player: PlayerCollider
}

export interface AnomalyDefinition {
  id: string
  category: AnomalyCategory
  difficulty: 'teaching' | 'easy' | 'medium'
  requiresAudio: boolean
  apply: (ctx: AnomalyContext) => void
  restore: (ctx: AnomalyContext) => void
}

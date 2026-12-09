import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import type { DoorController } from '../../world/interaction/DoorController'
import type { CollisionWorld } from '../../physics/CollisionWorld'
import type { PlayerCollider } from '../../physics/PlayerCollider'

export type AnomalyCategory =
  | 'visual'
  | 'door'
  | 'landmark'
  | 'room'
  | 'scripted'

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
  /** When false, exclude from random selection (DEV applySpecific may still force). */
  isEligible?: (ctx: AnomalyContext) => boolean
  /** Hard prerequisites — if false, must not apply or score as active. */
  canApply?: (ctx: AnomalyContext) => boolean
  apply: (ctx: AnomalyContext) => void
  restore: (ctx: AnomalyContext) => void
}

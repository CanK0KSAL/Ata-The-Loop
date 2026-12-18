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
  | 'spatial'

export interface AnomalyDevApplyOptions {
  /** Explicit classroom target for the_missing_room (and similar). */
  target?: 'classroom.start' | 'classroom.second'
}

export interface AnomalyContext {
  floor: UniversityFloorBuild
  world: CollisionWorld
  doors: DoorController[]
  player: PlayerCollider
  /** Live gameplay camera (observation-reactive anomalies). */
  camera?: import('three').PerspectiveCamera | null
  /** Current observation entry side (Behind You direction). */
  entrySide?: import('../loop/LoopConfig').StairSide | null
  /** Deterministic salt for multi-target anomalies (set by AnomalyDirector). */
  selectionSalt?: number
  /** DEV-only apply options for the current applySpecific call. */
  devApplyOptions?: AnomalyDevApplyOptions
}

export interface AnomalyDefinition {
  id: string
  category: AnomalyCategory
  difficulty: 'introductory' | 'easy' | 'medium'
  requiresAudio: boolean
  /** When false, exclude from random selection (DEV applySpecific may still force). */
  isEligible?: (ctx: AnomalyContext) => boolean
  /** Hard prerequisites — if false, must not apply or score as active. */
  canApply?: (ctx: AnomalyContext) => boolean
  apply: (ctx: AnomalyContext) => void
  restore: (ctx: AnomalyContext) => void
}

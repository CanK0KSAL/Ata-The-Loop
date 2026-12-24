import type { CollisionWorld } from '../../physics/CollisionWorld'
import type { Vector3 } from 'three'
import type { DoorController } from '../../world/interaction/DoorController'
import type { UniversityFloorBuild } from '../../world/UniversityFloorBuilder'
import type { LightingProfileId } from '../../world/lighting/LightingProfiles'
import { LoopController, type LoopPlayerHandle } from '../loop/LoopController'
import type { LoopTransitionEvent } from '../loop/LoopState'
import { ProgressionController } from '../progression/ProgressionController'
import { ThoughtController } from '../narrative/ThoughtController'
import { NarrativeDirector } from '../narrative/NarrativeDirector'
import { AtmosphereDirector } from '../atmosphere/AtmosphereDirector'
import { AnomalyDirector } from '../anomalies/AnomalyDirector'
import { getAllOpen } from '../anomalies/theyreAllOpen'
import { formatStillWorkingDiagnostics } from '../anomalies/stillWorking'
import {
  formatMissingRoomDiagnostics,
  getMissingRoomState,
} from '../anomalies/theMissingRoom'
import {
  formatWatcherDiagnostics,
  getWatcherRuntime,
  THE_WATCHER_ID,
} from '../anomalies/theWatcher'
import {
  formatYouHeardItDiagnostics,
  getYouHeardItState,
  YOU_HEARD_IT_ID,
} from '../anomalies/youHeardIt'
import {
  formatBehindYouDiagnostics,
  getBehindYouRuntime,
  BEHIND_YOU_ID,
} from '../anomalies/behindYou'
import type { AnomalyDevApplyOptions } from '../anomalies/AnomalyDefinition'
import { EncounterDirector } from '../encounters/EncounterDirector'
import { AudioManager } from '../audio/AudioManager'
import { FootstepSystem } from '../audio/FootstepSystem'
import { DoorAudioBinding } from '../audio/DoorAudioBinding'
import { describeBaseline } from '../anomalies/WorldBaseline'
import type { ThoughtPresenter } from '../narrative/ThoughtController'
import type { StairSide } from '../loop/LoopConfig'
import {
  buildDevInspectionSnapshot,
  type DevInspectionSnapshot,
} from '../dev/DevInspectionState'

export type SessionUiState =
  | 'START_SCREEN'
  | 'PLAYING'
  | 'PAUSED'
  | 'VICTORY'

interface SessionPlayer extends LoopPlayerHandle {
  resetToSpawn(feet: Vector3): void
  setLookOrientation(yaw: number): void
}

/**
 * Orchestrates progression, narrative, anomalies, atmosphere, encounters, audio.
 */
export class GameSession {
  readonly progression = new ProgressionController((blocked) => {
    this.gateActive = blocked
    if (blocked) this.syncDescentDoor()
    else this.descentDoor?.restoreDefaultState(this.player.getCollider())
  })
  private gateActive = false
  private readonly descentDoor: DoorController | undefined

  private syncDescentDoor(): void {
    const door = this.descentDoor
    if (!door || !this.gateActive) return
    const player = this.player.getCollider()
    // A gate arriving after passage can veto the transfer but must leave an exit.
    const inside = player.getFeetPosition().z >= this.floor.corridor.plan.eastStairZ - player.radius
    if (inside) {
      if (door.isLocked()) door.restoreDefaultState(player)
      return
    }
    if (!door.isLocked()) {
      door.restoreSnapshot({ ...door.snapshot(), state: 'closed', locked: true,
        access: 'locked', angle: 0, target: 0 }, player)
    }
  }
  readonly loop: LoopController
  readonly thoughts: ThoughtController
  readonly narrative: NarrativeDirector
  readonly atmosphere: AtmosphereDirector
  readonly anomalies: AnomalyDirector
  readonly encounters: EncounterDirector
  readonly audio: AudioManager
  readonly footsteps: FootstepSystem
  readonly doorAudio: DoorAudioBinding

  private uiState: SessionUiState = 'START_SCREEN'
  private seed = 0xa7a17
  private readonly arrivalDoor: DoorController | undefined
  private readonly floor: UniversityFloorBuild
  private readonly world: CollisionWorld
  private readonly doors: DoorController[]
  private readonly player: SessionPlayer
  private relocationId = 0

  constructor(
    floor: UniversityFloorBuild,
    world: CollisionWorld,
    player: SessionPlayer,
    doors: DoorController[],
    thoughtPresenter: ThoughtPresenter,
    onLighting?: (id: LightingProfileId) => void,
  ) {
    this.floor = floor
    this.player = player
    this.world = world
    this.doors = doors
    this.descentDoor = doors.find(d => d.build.entityId === 'staircase.descent.firedoor')
    this.arrivalDoor = doors.find((door) => door.build.entityId === 'staircase.arrival.firedoor')
    this.thoughts = new ThoughtController(thoughtPresenter)
    this.narrative = new NarrativeDirector(floor, this.thoughts)
    this.atmosphere = new AtmosphereDirector(floor, onLighting)
    this.anomalies = new AnomalyDirector(
      {
        floor,
        world,
        doors,
        player: player.getCollider(),
        entrySide: null,
      },
      this.seed,
    )
    this.encounters = new EncounterDirector(floor, () => this.doors)
    this.encounters.bindWorld(world)
    this.encounters.setStillWorkingHooks({
      onFirstMonitorActivated: () => {
        this.thoughts.tryTrigger('still_working.who', 8)
      },
    })
    this.encounters.setMissingRoomHooks({
      onMemoryThought: () => {
        this.thoughts.tryTrigger('missing_room.memory', 10)
      },
    })
    this.encounters.setYouHeardItHooks({
      onDiscoveryThought: () => {
        this.thoughts.tryTrigger('you_heard_it.know', 9)
      },
    })
    this.audio = new AudioManager()
    this.footsteps = new FootstepSystem(this.audio)
    this.doorAudio = new DoorAudioBinding(doors, this.audio)

    this.loop = new LoopController({
      floor,
      world,
      player,
      getArrivalFireDoor: () => this.arrivalDoor,
      afterTransition: (event) => this.onLoopTransition(event),
      beforeTransition: () => this.uiState === 'PLAYING' && this.progression.canDescend(),
    })
    this.syncFloorSigns(8)
    this.narrative.applyNoticeboards()
  }

  getUiState(): SessionUiState {
    return this.uiState
  }

  async beginPlay(): Promise<void> {
    if (this.uiState === 'VICTORY') return
    this.uiState = 'PLAYING'
    this.narrative.onPrologueStart()
    await this.audio.startFromUserGesture()
  }

  pause(): void {
    if (this.uiState !== 'PLAYING') return
    this.uiState = 'PAUSED'
    this.thoughts.pause()
    this.encounters.pause()
    void this.audio.pause()
  }

  resume(): void {
    if (this.uiState !== 'PAUSED') return
    this.uiState = 'PLAYING'
    this.thoughts.resume()
    this.encounters.resume()
    void this.audio.resume()
  }

  restart(toMenu = false): void {
    this.encounters.reset()
    this.anomalies.reset()
    this.anomalies.getContext().entrySide = null
    this.progression.reset()
    this.narrative.reset()
    this.atmosphere.reset()
    this.thoughts.reset()
    this.audio.reset()
    this.loop.resetToPrologue()
    this.player.resetToSpawn(this.floor.spawnFeet)
    this.player.setLookOrientation(this.floor.spawnYawRadians)
    this.notifyExternalReposition()
    this.restoreInteractiveBaseline(true)
    this.syncFloorSigns(8)
    this.uiState = toMenu ? 'START_SCREEN' : 'PLAYING'
    if (!toMenu) this.narrative.onPrologueStart()
  }

  /** Apply production environmental baseline from current narrative + progression. */
  applyEnvironmentalBaseline(options?: {
    logicalFloor?: number
    ending?: boolean
  }): void {
    const prog = this.progression.getSnapshot()
    this.atmosphere.syncFromProgress({
      logicalFloor: options?.logicalFloor ?? prog.floor,
      highestNarrativeStage: this.narrative.getHighestStage(),
      ending: options?.ending ?? prog.floor <= 0,
    })
  }

  update(
    deltaSeconds: number,
    player: import('../../physics/PlayerCollider').PlayerCollider,
    horizontalSpeed: number,
    sprinting: boolean,
  ): void {
    if (this.uiState !== 'PLAYING') {
      return
    }
    // Physics can recover the player during movement, before loop detection.
    if (player.relocationId !== this.relocationId) this.notifyExternalReposition()
    this.syncDescentDoor()
    this.loop.update(deltaSeconds)
    if (this.getUiState() !== 'PLAYING') return
    this.encounters.update(deltaSeconds, player)
    this.thoughts.update(deltaSeconds)
    this.footsteps.update(player, horizontalSpeed, sprinting)
    for (const door of this.doors) {
      // The loop advances the fire door and latches it on the closing frame.
      if (door !== this.arrivalDoor) door.update(deltaSeconds, player)
    }
    this.doorAudio.update()
  }

  notifyExternalReposition(): void {
    this.loop.notifyExternalReposition()
    this.rebaseFootsteps()
  }

  private rebaseFootsteps(): void {
    const body = this.player.getCollider()
    this.relocationId = body.relocationId
    this.footsteps.rebase(body)
  }

  private restoreInteractiveBaseline(restart = false): void {
    for (const door of this.doors) {
      // The loop owns the arrival route until a full prologue reset.
      if (!restart && door === this.arrivalDoor) continue
      door.restoreDefaultState(this.player.getCollider())
    }
    this.doorAudio.reset()
  }

  getDebugSnapshot(): Record<string, unknown> {
    const prog = this.progression.getSnapshot()
    const narr = this.narrative.getDebug()
    const atmo = this.atmosphere.getDebug()
    return {
      uiState: this.uiState,
      seed: this.seed,
      progression: prog,
      narrative: narr,
      atmosphere: atmo,
      baseline: describeBaseline(
        Number(narr.highestStage),
        String(atmo.profile),
        this.floor.lights.getProfile().id,
        this.atmosphere.getPeakDecay(),
      ),
      environment: this.atmosphere.getDebug(),
      anomaly: this.anomalies.getDebug(),
      encounters: this.encounters.getDebug(),
      audio: this.audio.getDebug(),
      loop: this.loop.getDebugSnapshot(),
      recoveryCount: this.world.getRecoveryCount(),
      inspection: this.getDevInspectionSnapshot(),
    }
  }

  /** Authoritative DEV HUD snapshot — derived only from live directors. */
  getDevInspectionSnapshot(): DevInspectionSnapshot {
    const prog = this.progression.getSnapshot()
    const anomalyId = this.anomalies.getActiveId()
    const snap = buildDevInspectionSnapshot({
      progression: prog,
      narrativeStage: this.narrative.getHighestStage(),
      atmosphereProfile: this.atmosphere.getProfile(),
      appliedDecay: this.floor.materials.getDecay(),
      peakDecay: this.atmosphere.getPeakDecay(),
      materialVariant: this.floor.materials.getVariant(),
      activeDetailCount: this.floor.decayDetails.getActiveCount(),
      catalogDetailCount: this.floor.decayDetails.getCatalogSize(),
      environmentPreviewActive: this.atmosphere.isPreviewActive(),
      recoveryCount: this.world.getRecoveryCount(),
      forwardTriggerArmed: this.loop.getState().forwardTriggerArmed,
      anomalyId,
      arrivalDoorState: this.arrivalDoor?.getState() ?? 'missing',
      arrivalLocked: this.arrivalDoor?.isLocked() ?? false,
      pendingRestores: this.doors.filter((door) => door.hasPendingRestore()).length,
    })
    if (anomalyId === 'still_working') {
      const enc = this.encounters.getDebug()
      const queued = (enc.queued as string[]).filter((id) =>
        id.startsWith('still_working'),
      )
      snap.anomalyDiagnostics = `${formatStillWorkingDiagnostics(this.floor)} | pending:${queued.length}`
    }
    if (anomalyId === 'the_missing_room') {
      snap.anomalyTarget =
        getMissingRoomState(this.floor)?.label ?? snap.anomalyTarget
      snap.anomalyDiagnostics = formatMissingRoomDiagnostics(
        this.anomalies.getContext(),
      )
    }
    if (anomalyId === THE_WATCHER_ID || getWatcherRuntime(this.floor)) {
      const runtime = getWatcherRuntime(this.floor)
      snap.anomalyTarget = runtime
        ? `Corridor chair (${runtime.spawn.label})`
        : 'Corridor chair'
      snap.anomalyDiagnostics = formatWatcherDiagnostics(
        this.floor,
        this.anomalies.getContext().player,
      )
    }
    if (anomalyId === YOU_HEARD_IT_ID || getYouHeardItState(this.floor)) {
      snap.anomalyTarget = 'ATA-204 and ATA-206 whiteboards'
      snap.anomalyDiagnostics = formatYouHeardItDiagnostics(this.floor)
    }
    if (anomalyId === BEHIND_YOU_ID || getBehindYouRuntime(this.floor)) {
      snap.anomalyTarget = 'Corridor fluorescent fixtures'
      snap.anomalyDiagnostics = formatBehindYouDiagnostics(
        this.floor,
        this.anomalies.getContext().player,
      )
    }
    const openDoors = getAllOpen(this.floor)
    if (openDoors) snap.anomalyDiagnostics = openDoors.diagnostics()
    return snap
  }

  dispose(): void {
    this.audio.dispose()
    this.thoughts.reset()
    this.anomalies.reset()
    this.encounters.reset()
  }

  setSeed(seed: number): void {
    this.seed = seed
    this.anomalies.setSeed(seed)
  }

  forceNormalAttempt(): void {
    this.anomalies.forceNormalNext()
  }

  forceAnomaly(id: string): void {
    this.anomalies.forceAnomaly(id)
  }

  /** DEV/tests: replace the active encounter within this visit. */
  overrideCurrentAnomaly(
    id: string | null,
    options?: AnomalyDevApplyOptions,
  ): {
    present: boolean
    id: string | null
    rejectedReason?: string
  } {
    if (this.uiState === 'VICTORY') {
      return { present: false, id: null, rejectedReason: 'session ended' }
    }
    this.encounters.cancelAttempt()
    return this.anomalies.applySpecific(id, options)
  }

  /** Queue an override for the next visit. */
  queueNormalNextAttempt(): void {
    this.anomalies.forceNormalNext()
  }

  queueAnomalyNextAttempt(id: string): void {
    this.anomalies.forceAnomaly(id)
  }

  private onLoopTransition(event: LoopTransitionEvent): void {
    this.rebaseFootsteps()
    const visit = this.progression.commitDescent(event.iteration)
    if (!visit) return

    // Restore snapshots before normalizing the reusable floor. A already
    // belongs to the validated arrival, including on the final transfer.
    this.encounters.cancelAttempt()
    this.anomalies.restoreActive()
    this.restoreInteractiveBaseline()
    this.thoughts.clearPending()
    this.syncFloorSigns(visit.floor)
    this.narrative.onDescent(visit.floor)
    this.applyEnvironmentalBaseline()

    if (visit.phase === 'VICTORY') {
      this.encounters.reset()
      this.audio.reset()
      this.narrative.onFinalSequence()
      this.uiState = 'VICTORY'
      return
    }

    this.encounters.setAttemptId(visit.visitId)
    this.encounters.setEntrySide('A')
    this.anomalies.getContext().entrySide = 'A'
    this.anomalies.beginAttempt()
  }

  private syncFloorSigns(logicalFloor: number): void {
    this.floor.setLogicalFloorLabel(logicalFloor)
  }
}

export type { StairSide }

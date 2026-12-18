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
import {
  consumeStillWorkingTeachingHint,
  formatStillWorkingDiagnostics,
  setStillWorkingTeachingHintPending,
} from '../anomalies/stillWorking'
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
  readonly progression = new ProgressionController()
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
  private pendingTeachingHint = false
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
    this.thoughts = new ThoughtController(thoughtPresenter)
    this.narrative = new NarrativeDirector(floor, this.thoughts)
    this.atmosphere = new AtmosphereDirector(floor, onLighting)
    this.anomalies = new AnomalyDirector(
      {
        floor,
        world,
        doors,
        player: player.getCollider(),
        entrySide: this.progression.getSnapshot().entrySide,
      },
      this.seed,
    )
    this.encounters = new EncounterDirector(floor, () => this.doors)
    this.encounters.bindWorld(world)
    this.encounters.setStillWorkingHooks({
      onFirstMonitorActivated: () => {
        if (this.pendingTeachingHint) {
          this.pendingTeachingHint = false
          consumeStillWorkingTeachingHint(this.floor)
          this.narrative.onTeachingAnomaly()
        } else if (consumeStillWorkingTeachingHint(this.floor)) {
          this.narrative.onTeachingAnomaly()
        }
        if (!this.thoughts.getDeliveredIds().includes('still_working.who')) {
          this.thoughts.tryTrigger('still_working.who', 8)
        }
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
      getArrivalFireDoor: () =>
        this.doors.find((d) => d.build.entityId === 'staircase.arrival.firedoor'),
      afterTransition: (e) => this.onLoopTransition(e),
      beforeTransition: () => this.uiState !== 'VICTORY' && this.uiState !== 'PAUSED',
      returnEnabled: false,
    })
    this.syncFloorSigns(8)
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
    this.pendingTeachingHint = false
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
    this.narrative.applyNoticeboards()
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
      incorrectCount: prog.incorrectCount,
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
    this.loop.update(deltaSeconds)
    if (this.getUiState() !== 'PLAYING') return
    this.encounters.update(deltaSeconds, player)
    this.thoughts.update(deltaSeconds)
    this.footsteps.update(player, horizontalSpeed, sprinting)
    for (const door of this.doors) door.update(deltaSeconds, player)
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
      if (!restart && door.build.entityId === 'staircase.arrival.firedoor') continue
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
    const loop = this.loop.getDebugSnapshot()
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
      forwardTriggerArmed: Boolean(loop.forwardArmed),
      returnTriggerArmed: Boolean(loop.returnArmed),
    })
    if (prog.anomalyId === 'still_working') {
      const enc = this.encounters.getDebug()
      const queued = (enc.queued as string[]).filter((id) =>
        id.startsWith('still_working'),
      )
      snap.anomalyDiagnostics = `${formatStillWorkingDiagnostics(this.floor)} | pending:${queued.length}`
    }
    if (prog.anomalyId === 'the_missing_room') {
      snap.anomalyTarget =
        getMissingRoomState(this.floor)?.label ?? snap.anomalyTarget
      snap.anomalyDiagnostics = formatMissingRoomDiagnostics(
        this.anomalies.getContext(),
      )
    }
    if (prog.anomalyId === THE_WATCHER_ID || getWatcherRuntime(this.floor)) {
      const runtime = getWatcherRuntime(this.floor)
      snap.anomalyTarget = runtime
        ? `Corridor chair (${runtime.spawn.label})`
        : 'Corridor chair'
      snap.anomalyDiagnostics = formatWatcherDiagnostics(
        this.floor,
        this.anomalies.getContext().player,
      )
    }
    if (prog.anomalyId === YOU_HEARD_IT_ID || getYouHeardItState(this.floor)) {
      snap.anomalyTarget = 'ATA-204 and ATA-206 whiteboards'
      snap.anomalyDiagnostics = formatYouHeardItDiagnostics(this.floor)
    }
    if (prog.anomalyId === BEHIND_YOU_ID || getBehindYouRuntime(this.floor)) {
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

  /** DEV/tests: set current attempt anomaly without scoring or new attempt id. */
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
    this.pendingTeachingHint = false
    this.encounters.cancelAttempt()
    const entrySide = this.progression.getSnapshot().entrySide
    this.encounters.setEntrySide(entrySide)
    this.anomalies.getContext().entrySide = entrySide
    const result = this.anomalies.applySpecific(id, options)
    this.progression.setCurrentAnomaly(result.present, result.id)
    return {
      present: result.present,
      id: result.id,
      rejectedReason: result.rejectedReason,
    }
  }

  /** Queue force for the next prepareNextObservation (after upcoming transition). */
  queueNormalNextAttempt(): void {
    this.anomalies.forceNormalNext()
  }

  queueAnomalyNextAttempt(id: string): void {
    this.anomalies.forceAnomaly(id)
  }

  private onLoopTransition(event: LoopTransitionEvent): void {
    this.rebaseFootsteps()
    const scored = this.progression.scoreTransition(event.direction)

    if (!scored) {
      return
    }

    // Only a committed relocation reaches this boundary. Restore local snapshots
    // before dropping any manual changes made during the previous observation.
    this.pendingTeachingHint = false
    this.encounters.cancelAttempt()
    this.anomalies.restoreActive()
    this.restoreInteractiveBaseline()
    const entrySide = this.progression.getSnapshot().entrySide
    this.encounters.setEntrySide(entrySide)
    this.anomalies.getContext().entrySide = entrySide

    if (scored.result === 'unscored') {
      this.syncFloorSigns(8)
      this.narrative.onFirstLoop()
      this.applyEnvironmentalBaseline({ logicalFloor: 8 })
      this.narrative.applyNoticeboards()
      this.beginNextAttempt()
      return
    }

    this.syncFloorSigns(scored.floor)
    this.narrative.onScoredDecision(
      scored.result,
      scored.decision,
      scored.floor,
      this.progression.getSnapshot().incorrectCount,
    )
    this.applyEnvironmentalBaseline({
      logicalFloor: scored.floor,
      ending: scored.victory,
    })
    this.narrative.applyNoticeboards()

    if (scored.victory) {
      this.encounters.reset()
      this.audio.reset()
      this.thoughts.clearPending()
      this.narrative.onFinalSequence()
      this.progression.markVictory()
      this.uiState = 'VICTORY'
      return
    }

    this.beginNextAttempt()
  }

  private beginNextAttempt(): void {
    const { present, id, teaching } = this.anomalies.beginAttempt()
    this.progression.beginAttempt(present, id)
    this.encounters.setAttemptId(this.progression.getSnapshot().attemptId)
    this.loop.setReturnEnabled(true)
    // Defer teaching thought until the first monitor actually activates.
    this.pendingTeachingHint = Boolean(teaching && present)
    if (this.pendingTeachingHint && id === 'still_working') {
      setStillWorkingTeachingHintPending(this.floor, true)
    }
  }

  private syncFloorSigns(logicalFloor: number): void {
    this.floor.setLogicalFloorLabel(logicalFloor)
  }
}

export type { StairSide }

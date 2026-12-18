import type { ProgressionSnapshot } from '../progression/ProgressionController'
import { getAnomalyInspectionMeta } from './anomalyInspectionMeta'

interface InspectionDetails {
  anomalyId: string | null
  narrativeStage: number
  atmosphereProfile: string
  appliedDecay: number
  peakDecay: number
  materialVariant: string
  activeDetailCount: number
  catalogDetailCount: number
  environmentPreviewActive: boolean
  recoveryCount: number
  forwardTriggerArmed: boolean
  arrivalDoorState: string
  arrivalLocked: boolean
  pendingRestores: number
}

export interface DevInspectionSnapshot extends InspectionDetails, Omit<ProgressionSnapshot, 'floor'> {
  logicalFloor: number
  anomalyPresent: boolean
  anomalyDisplayName: string
  anomalyTarget: string
  anomalyClue: string
  anomalyDiagnostics: string | null
}

export function buildDevInspectionSnapshot(
  { progression, ...details }: InspectionDetails & { progression: ProgressionSnapshot },
): DevInspectionSnapshot {
  const { floor, ...journey } = progression
  const { anomalyId } = details
  const meta = getAnomalyInspectionMeta(anomalyId)
  return {
    ...journey,
    ...details,
    logicalFloor: floor,
    anomalyPresent: anomalyId !== null,
    anomalyDisplayName: meta?.displayName ?? anomalyId ?? 'NONE',
    anomalyTarget: meta?.target ?? '—',
    anomalyClue: meta?.clue ?? 'Ordinary floor',
    anomalyDiagnostics: meta?.diagnostics ?? null,
  }
}

/** Format snapshot into compact HUD lines (upper-left overlay). */
export function formatDevInspectionLines(
  snap: DevInspectionSnapshot,
): string[] {
  const lines: string[] = []
  if (snap.environmentPreviewActive) {
    lines.push('*** ENVIRONMENT PREVIEW ACTIVE ***')
  }
  lines.push(`STAGE: ${snap.narrativeStage}  PHASE: ${snap.phase}`)
  lines.push(`FLOOR: ${snap.logicalFloor}  VISIT: ${snap.visitId}  DESCENTS: ${snap.completedDescents}/8`)
  lines.push(`REPETITION: ${snap.repetitionComplete ? 'DONE' : 'PENDING'}`)
  const access = snap.descentAvailable ? 'OPEN' : snap.blockReason ?? 'COMPLETE'
  lines.push(`B: ${access}  TRIGGER: ${snap.forwardTriggerArmed ? 'ARMED' : 'WAIT'}`)
  lines.push(`A: ${snap.arrivalDoorState}  ${snap.arrivalLocked ? 'LOCKED' : 'UNLOCKED'}`)
  lines.push(`PENDING RESTORES: ${snap.pendingRestores}`)

  if (snap.anomalyPresent && snap.anomalyId) {
    lines.push(`ANOMALY: ${snap.anomalyDisplayName}`)
    lines.push(`ID: ${snap.anomalyId}`)
    lines.push(`TARGETS: ${snap.anomalyTarget}`)
    lines.push(`CLUE: ${snap.anomalyClue}`)
    if (snap.anomalyDiagnostics) {
      const multi = snap.anomalyDiagnostics.includes('\n')
      for (const diagLine of snap.anomalyDiagnostics.split('\n')) {
        if (multi || diagLine.startsWith('PHASE:')) {
          lines.push(diagLine)
        } else {
          lines.push(`DIAG: ${diagLine}`)
        }
      }
    }
  } else {
    lines.push('ANOMALY: NONE')
    lines.push(`CLUE: ${snap.anomalyClue}`)
  }

  lines.push(`ATMO: ${snap.atmosphereProfile}`)
  lines.push(`VARIANT: ${snap.materialVariant}`)
  lines.push(
    `DECAY: ${Math.round(snap.appliedDecay * 100)}%  PEAK: ${Math.round(snap.peakDecay * 100)}%`,
  )
  lines.push(
    `DETAILS: ${snap.activeDetailCount}/${snap.catalogDetailCount} active`,
  )
  lines.push(`RECOVERIES: ${snap.recoveryCount}`)
  return lines
}

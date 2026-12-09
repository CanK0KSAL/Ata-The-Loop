/**
 * DEV-only anomaly inspection metadata.
 * Does not change anomaly behaviour — descriptive only.
 */

export interface AnomalyInspectionMeta {
  id: string
  displayName: string
  target: string
  clue: string
}

const META: Record<string, AnomalyInspectionMeta> = {
  the_uninvited: {
    id: 'the_uninvited',
    displayName: 'The Uninvited',
    target: 'classroom.second.door.main (ATA-206)',
    clue: 'ATA-206 door is already open',
  },
  time_is_wrong: {
    id: 'time_is_wrong',
    displayName: 'Time Is Wrong',
    target: 'corridor.clock.01',
    clue: 'Clock displays 03:17',
  },
  impossible_change: {
    id: 'impossible_change',
    displayName: 'Impossible Change',
    target: 'floor.sign.main',
    clue: 'Main corridor FLOOR plaque is missing',
  },
  occupied_room: {
    id: 'occupied_room',
    displayName: 'Occupied Room',
    target: 'classroom.second.whiteboard',
    clue: 'ATA-206 whiteboard is rotated askew',
  },
  closing_door: {
    id: 'closing_door',
    displayName: 'Closing Door',
    target: 'classroom.second.door.main + proximity slam',
    clue: 'ATA-206 door open; slams when approached',
  },
}

export function getAnomalyInspectionMeta(
  id: string | null | undefined,
): AnomalyInspectionMeta | null {
  if (!id) {
    return null
  }
  return META[id] ?? {
    id,
    displayName: id,
    target: '(unknown target)',
    clue: '(no inspection metadata)',
  }
}

export function listAnomalyInspectionMeta(): AnomalyInspectionMeta[] {
  return Object.values(META)
}

/**
 * DEV-only anomaly inspection metadata.
 * Does not change anomaly behaviour — descriptive only.
 */

export interface AnomalyInspectionMeta {
  id: string
  displayName: string
  target: string
  clue: string
  /** Optional DEV-only detail (e.g. chair counts per room). */
  diagnostics?: string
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
  the_audience: {
    id: 'the_audience',
    displayName: 'The Audience',
    target: 'ATA-204 and ATA-206',
    clue: 'All student chairs face their room entrances',
    diagnostics: 'ATA-204: 12 chairs; ATA-206: 12 chairs',
  },
  still_working: {
    id: 'still_working',
    displayName: 'Still Working',
    target: 'ATA-204 and ATA-206',
    clue: 'Computer monitors activate in empty classrooms',
    diagnostics: 'ATA-204: 12 monitors; ATA-206: 12 monitors',
  },
  the_missing_room: {
    id: 'the_missing_room',
    displayName: 'The Missing Room',
    target: 'ATA-204 or ATA-206 (one per attempt)',
    clue: 'The classroom doorway opens onto a solid wall',
    diagnostics: 'Doorway wall insert + collider',
  },
  the_watcher: {
    id: 'the_watcher',
    displayName: 'The Watcher',
    target: 'Corridor chair (anomaly.the_watcher.chair)',
    clue: 'A lone chair in the corridor changes when unobserved',
    diagnostics: 'Observation-reactive orientation + optional approach',
  },
  you_heard_it: {
    id: 'you_heard_it',
    displayName: 'You Heard It',
    target: 'ATA-204 and ATA-206 whiteboards',
    clue: 'Both classrooms contain accusatory writing',
    diagnostics: 'YOU HEARD IT. / YOU KNEW.',
  },
  theyre_all_open: {
    id: 'theyre_all_open',
    displayName: "They're All Open",
    target: 'ATA-204, ATA-206 and archive cupboards 208, 210, 212',
    clue: 'Normally locked archive doors stand open.',
    diagnostics: 'Door movement and surviving evidence',
  },
  behind_you: {
    id: 'behind_you',
    displayName: 'Behind You',
    target: 'Corridor lights and floor',
    clue: 'Look back and hold still. A wet footprint lands after you stop.',
    diagnostics: 'Light failures, footfalls and gaze',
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

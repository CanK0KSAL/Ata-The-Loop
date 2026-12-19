import { describe, expect, it } from 'vitest'
import { buildUniversityFloor } from '../UniversityFloorBuilder'

describe('ATA-204 / ATA-206 service section', () => {
  it('keeps individual workstation state through opaque door culling and directed motion', () => {
    const floor = buildUniversityFloor()
    const door = floor.startClassroom.doors[0]
    const stations = floor.startClassroom.group.getObjectByName('ClassroomStart.workstations')!
    const item = stations.children[0]
    item.visible = false
    const hall = floor.corridor.openings.classroomDoor.z + 1
    floor.updateClassroomVisibility(hall)
    expect(stations.visible).toBe(false)
    door.hinge.rotation.y = 0.02
    floor.updateClassroomVisibility(hall)
    expect(stations.visible).toBe(true)
    door.hinge.rotation.y = 0
    floor.updateClassroomVisibility(floor.spawnFeet.z)
    expect(stations.visible).toBe(true)
    expect(item.visible).toBe(false)
    floor.dispose()
  })
})

import { Group, PointLight, type Object3D } from 'three'
import type { UniversityFloorBuild } from '../UniversityFloorBuilder'

/** Geometry beyond the two doglegs, with conservative margins for the jambs.
 * Leave doors, their collision/interaction targets and lights independent. */
export function buildWingVisibility(floor: UniversityFloorBuild) {
  const p = floor.corridor.plan
  function stairParts(stair: Group) {
    const shell = new Group()
    const door = floor.doors.find(d => d.build.group.parent === stair)?.build.group
    for (const child of [...stair.children]) {
      if (!(child instanceof PointLight) && child !== door) shell.add(child)
    }
    stair.add(shell)
    return shell
  }
  const a = stairParts(floor.staircases.arrival.build.group)
  const b = stairParts(floor.staircases.descent.build.group)
  const lobby = ['waiting.camera','waiting.lockers','waiting.vending'].map(id => floor.entities.require(id))
  const bay = floor.corridor.serviceBay.root
  const west = p.link.x0, east = p.link.x1
  // Project each fitting's horizontal extent through the south edge of the
  // lobby. A line outside this interval would cross a solid return wall.
  function throughLink(obj: Object3D, x: number, z: number, radius: number) {
    const depth = z - p.waiting.z1
    if (depth <= 0) return true
    const span = z - obj.position.z
    const offset = (obj.position.x - x) * depth
    return offset >= (west - x) * span - radius * Math.hypot(west - x,depth) &&
           offset <= (east - x) * span + radius * Math.hypot(east - x,depth)
  }
  return (x: number, z: number) => {
    a.visible = x <= east + 0.3 && z < p.ewNorthZ + 0.3
    b.visible = x >= p.nsWestX - 1.6
    lobby[0].visible = throughLink(lobby[0],x,z,0.42)
    lobby[1].visible = throughLink(lobby[1],x,z,1.65)
    lobby[2].visible = throughLink(lobby[2],x,z,0.9)
    // The full service bay is behind masonry in the far lobby and stair.
    bay.visible = !(x < p.westStairX + 1.5 && z < p.waiting.z1)
  }
}

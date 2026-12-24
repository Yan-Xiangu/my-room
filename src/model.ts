import type { Texture } from 'three'
import { buildBalcony } from './balcony'
import { buildBath } from './bath'
import { buildComputer } from './computer'
import { furnish } from './furniture'
import { buildFloors } from './floors'
import { buildHall } from './hall'
import { buildLift } from './lift'
import { buildRoof } from './roof'
import { buildRoom } from './room'
import { buildUnits } from './units'
import { span } from './timing'

export function buildModel(display: Texture) {
  const room = span('建模/房间', buildRoom)
  span('建模/电脑', () => buildComputer(room.group, display))
  const things = span('建模/家具', () => furnish(room.group))
  span('建模/阳台', () => buildBalcony(room.group))
  const hall = span('建模/4楼走廊', buildHall)
  const lift = span('建模/电梯', () => buildLift(hall.group))
  const floors = span('建模/1~3楼', () => buildFloors(hall.group))
  return { ...room, ...things, hall, lift, floors, bath: span('建模/浴室', buildBath), units: span('建模/邻居家', buildUnits), roof: span('建模/天台', buildRoof) }
}

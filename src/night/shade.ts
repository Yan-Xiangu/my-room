// 「それ」の体に当たる明かりを、居る場所の灯りから決める
import * as T from 'three'
import { ceilingLamp, deskLamp, elevator, hall, hallLamps, units, where, type Place, type UnitName } from '../layout'
import type { LiftControl } from '../lift'
import { live, shine } from '../state'
import type { Thing } from './thing'

export function shading(lift: LiftControl) {
  const lamps: Partial<Record<Place, [T.Vector3, T.Color, number]>> = Object.fromEntries((Object.keys(units) as UnitName[]).map(n => [n, [units[n].lamps[0].at, new T.Color(units[n].lamps[0].color), units[n].lamps[0].power]]))
  const cabin = new T.Vector3(elevator.x, elevator.h - .1, elevator.z0 + .45), tint = new T.Vector3(), dimly = new T.Vector3(), white = new T.Color(0xffe6c8)
  // bounce は廊下の照り返しに足す分
  return (it: Thing, bounce = 0) => {
    const p = where(it.at.x, it.at.z), power = shine.power.value
    // かごの戸に取り付いている間は、かごの中の灯りが当たる
    if (p === 'hall' && lift.inside && it.at.z > hall.z1 - .6) return it.light(dimly.setScalar(.02 + .03 * power), cabin, tint.set(1, .96, .88).multiplyScalar(1.1 * shine.cab.value))
    if (p === 'hall') {
      const l = hallLamps.reduce((a, b) => Math.abs(b.z - it.at.z) < Math.abs(a.z - it.at.z) ? b : a)
      return it.light(dimly.setScalar((.07 + bounce) * power + .0015), l, tint.set(white.r, white.g, white.b).multiplyScalar(1.5 * power))
    }
    if (p === 'room') {
      const up = live.ceiling.value > .1, k = (up ? 1.3 * live.ceiling.value : .75 * live.lamp.value) * power
      return it.light(dimly.setScalar(.012 + (live.lamp.value * .03 + live.ceiling.value * .1) * power), up ? ceilingLamp : deskLamp, tint.set(1, .85, .66).multiplyScalar(k))
    }
    const [at, color, strong] = lamps[p]!, k = live[p as UnitName].value * power
    it.light(dimly.set(color.r, color.g, color.b).multiplyScalar(.09 * k).addScalar(.001), at, tint.set(color.r, color.g, color.b).multiplyScalar(strong * .3 * k))
  }
}

// 叩かれた戸。音と一緒に板が震え、取っ手が動く
import * as T from 'three'
import { door, privy } from '../layout'
import { storey } from '../lift'
import type { buildModel } from '../model'
import { live } from '../state'

type Due = { lag: number, kick: number, turn?: number }

export function rattling(model: ReturnType<typeof buildModel>, gentle: () => boolean) {
  const doors = [
    { key: 'entry' as const, at: new T.Vector3(-3.2, 1.1, door.z), kick: 0, turn: 0, goal: 0, age: 0, due: [] as Due[] },
    { key: 'privy' as const, at: new T.Vector3(privy.x, 1.1, privy.z), kick: 0, turn: 0, goal: 0, age: 0, due: [] as Due[] },
  ]
  return {
    doors,
    jolt(at: T.Vector3, lag: number, kick: number, turn?: number) {
      const d = storey.floor === 4 && doors.map(d => ({ d, far: d.at.distanceTo(at) })).sort((a, b) => a.far - b.far)[0]
      if (d && d.far < .9) d.d.due.push({ lag, kick, turn })
    },
    shudder(dt: number) {
      for (const d of doors) {
        if (!d.due.length && !d.kick && !d.turn) continue
        d.due = d.due.filter(j => {
          if ((j.lag -= dt) > 0) return true
          d.kick = Math.max(d.kick, j.kick * (gentle() ? .5 : 1))
          d.age = 0
          d.goal = j.turn ?? d.goal
          return false
        })
        d.age += dt
        d.kick = d.kick < .01 ? 0 : T.MathUtils.damp(d.kick, 0, 9, dt)
        d.turn = d.goal || d.turn > .01 ? T.MathUtils.damp(d.turn, d.goal, 26, dt) : 0
        // 開き始めたら、本来の動きに任せる
        if (live[d.key].value > .01) continue
        const push = d.kick * Math.abs(Math.sin(1.2 + d.age * 46))
        if (d.key === 'entry') for (const g of [model.inner, model.hall.outer]) {
          ;(g.userData.live as T.Group).rotation.y = Math.sign(door.swing) * push * .012
          ;(g.userData.lever.userData.live as T.Group).rotation.x = -.62 * d.turn
        } else for (const g of [model.panel, model.bath.panel]) (g.userData.live as T.Group).position.x = privy.x + Math.sign(privy.travel) * push * .009
      }
    },
  }
}

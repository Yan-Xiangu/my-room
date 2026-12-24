// 「それ」の行動。見られている間は動かず、目を離すと近づく。耳で人を探し、隠れ場所の前で聞き耳を立てる
import * as T from 'three'
import { hall, privy, where } from '../layout'
import { live, shine, target, torch } from '../state'
import type { Dread } from './dread'
import type { Nav, Point } from './nav'
import type { Stance, Thing } from './thing'

export type Refuge = 'bath' | 'den'
export type Prey = { at: T.Vector3, loud: number, hidden: Refuge | null, holding: boolean, floor: number }
type Gate = 'entry' | 'privy' | 'gateA' | 'gateW' | 'gateD'
// 隠れ場所の前で、しゃがんで耳を澄ます所
export const listenAt: Record<Refuge, Point> = { bath: [privy.x, 1.72], den: [-5.98, -2.42] }
const stairs: Point = [hall.x0 + .5, 4.1]
const beats: Record<'room' | 'atelier' | 'washitsu' | 'darkroom', Point[]> = {
  room: [[-1.9, .1], [.6, .75], [1.6, -.5]], atelier: [[-1.9, -3.7], [.6, -4]], washitsu: [[-5.7, -2.4], [-6.7, -1.2]], darkroom: [[-5.8, 1.9], [-7, 1.6]],
}
const V = (p: Point, y = 1) => new T.Vector3(p[0], y, p[1])

export function hunter(it: Thing, nav: Nav, noise: Dread, camera: T.PerspectiveCamera, on: { caught(): void, surge(): void, latch(open: boolean, at: T.Vector3): void, left(): void, siege(): boolean, tread(): void }) {
  let mode: 'gone' | 'prowl' | 'chase' | 'listen' | 'leave' | 'puppet' = 'gone', anger = 1, clock = 0, floor = 4
  let path: Point[] = [], aim: Point | null = null, rethink = 0, known = 0, seen = false, stare = 0, strain = 0, linger = 0, force = 0, calm = 0, ears = 0, spotted = false, blind = 0, ajar = 0
  const plan: Point[] = [], last = new T.Vector3(), feet = V([0, 0]), probe = new T.Vector3(), frustum = new T.Frustum(), m = new T.Matrix4()
  const patience: Partial<Record<Gate, number>> = {}
  // 自分の足音を真似るようになったか
  let mimic = false
  const open = (g: Gate) => live[g].value > .35
  const here = (): Point => [it.at.x, it.at.z]

  // 画面に入っていて、間に壁がなく、暗闇でもない
  function watched(eye: T.Vector3) {
    if (blind > 0 || !it.group.visible) return false
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem)
    const far = Math.hypot(it.at.x - eye.x, it.at.z - eye.z)
    if (![it.face, it.chest, probe.copy(it.at).setY(it.at.y + .25)].some(p => frustum.containsPoint(p))) return false
    if (floor === 4 && !nav.clear([eye.x, eye.z], here(), open)) return false
    if (shine.power.value > .3) return true
    const beam = probe.copy(it.chest).sub(eye).normalize().dot(torch.to.value)
    return torch.on.value > .3 && far < 8 && beam > .8
  }
  const muffled = (eye: T.Vector3) => {
    if (floor !== 4) return 0
    return nav.clear([eye.x, eye.z], here(), open) ? 0 : where(eye.x, eye.z) === where(it.at.x, it.at.z) ? .12 : .42
  }
  const look = (stance: Stance, prey: Prey) => {
    const far = it.at.distanceTo(feet.copy(prey.at).setY(0))
    // 目を離すたびに、人の形から外れていく
    it.wear(it.who, T.MathUtils.clamp(1.25 - far / 6 + (mode === 'chase' ? .5 : 0), .22, 1))
    it.pose(stance)
    it.limp = mode === 'chase' ? 0 : .8
    it.look(mode === 'prowl' && !known ? null : camera.position, mode === 'chase' ? .5 : .35)
    it.mouth(mode === 'chase' ? 1 : .55, mode === 'chase' ? .7 : 0)
  }

  function advance(dt: number, speed: number, prey: Prey) {
    const next = path[0]
    if (!next) return true
    const dx = next[0] - it.at.x, dz = next[1] - it.at.z, d = Math.hypot(dx, dz)
    // 閉まった戸の前では、しばらく取っ手を鳴らしてから開ける
    const gate = nav.gate(it.at.x + dx / (d || 1) * .28, it.at.z + dz / (d || 1) * .28)
    if (gate && !open(gate)) {
      if (gate === 'privy' && prey.hidden === 'bath') {
        mode = 'listen'
        linger = ears = 0
        return false
      }
      if (!force) {
        force = patience[gate] ?? (gate === 'entry' ? 7 : gate === 'privy' ? 3 : 1.6)
        ajar = 0
      }
      ajar -= dt
      if (ajar < 0 && gate !== 'entry' || ajar < 0 && force > 0) {
        ajar = 1.5
        noise.handle(it.at.clone().setY(1), muffled(prey.at))
      }
      if ((force -= dt) <= 0) {
        patience[gate] = Math.max(1.4, (patience[gate] ?? (gate === 'entry' ? 7 : 3)) * .6)
        force = 0
        target[gate] = 1
        on.latch(true, it.at.clone().setY(1))
      }
      it.pose('stand')
      return false
    }
    const go = Math.min(d, speed * dt)
    if (d > 1e-4) {
      it.at.x += dx / d * go
      it.at.z += dz / d * go
      const to = Math.atan2(-dx, -dz)
      it.facing += (T.MathUtils.euclideanModulo(to - it.facing + Math.PI, Math.PI * 2) - Math.PI) * Math.min(1, dt * 7)
    }
    if (it.walk(go)) {
      on.tread()
      mimic && mode !== 'chase' ? noise.mine(it.at, muffled(prey.at)) : noise.step(it.at, muffled(prey.at), mode === 'chase' ? 1.1 : .9, it.stance === 'crawl')
    }
    if (d - go < .05) path.shift()
    return !path.length
  }
  const head = (to: Point) => {
    aim = to
    path = nav.path(here(), to) ?? []
    rethink = .45
  }
  const nextGoal = () => {
    const p = plan.shift()
    if (p) return head(p)
    mode = 'leave'
    head(stairs)
  }

  const api = {
    get mode() { return mode },
    get active() { return mode !== 'gone' },
    get watched() { return seen },
    get known() { return known > 0 },
    get floor() { return floor },
    set floor(n: number) { floor = n },
    get ears() { return ears },
    set mimic(on: boolean) { mimic = on },
    // 一瞬だけ目が利かなくなる（灯りが落ちた間）
    dazzle(s: number) { blind = Math.max(blind, s) },
    // 階段を上がってきて、goals を順に見て回る
    come(rage: number, first: ('room' | 'atelier' | 'washitsu' | 'darkroom')[], refuge: Refuge | null, from: Point = stairs) {
      anger = rage
      mode = 'prowl'
      floor = 4
      clock = known = stare = strain = linger = force = calm = ears = 0
      spotted = false
      it.at.set(from[0], 0, from[1])
      it.ceiling = false
      it.group.visible = true
      it.pose('walk', true)
      plan.length = 0
      if (refuge) plan.push(listenAt[refuge])
      for (const p of first) plan.push(...beats[p].slice(0, 1 + Math.min(2, rage)))
      nextGoal()
    },
    // いきなり追ってくる
    rush(rage: number, from: Point | null) {
      if (from) it.at.set(from[0], 0, from[1])
      anger = rage
      mode = 'chase'
      floor = 4
      known = 6
      clock = stare = strain = force = ears = calm = 0
      plan.length = 0
      it.ceiling = false
      it.group.visible = true
      it.pose('crawl')
    },
    puppet() {
      mode = 'puppet'
      path = []
    },
    leave() {
      mode = 'leave'
      known = 0
      head(stairs)
    },
    gone() {
      mode = 'gone'
      it.group.visible = false
      it.ceiling = false
      seen = false
      floor = 4
    },
    muffled, watchedNow: watched,
    update(dt: number, prey: Prey) {
      blind = Math.max(0, blind - dt)
      if (mode === 'gone' || mode === 'puppet') {
        seen = mode === 'puppet' && watched(prey.at)
        return
      }
      clock += dt
      // 隠れて覗いている間は、見られていると気づかない
      seen = !prey.hidden && watched(prey.at)
      if (seen) {
        stare += dt
        strain += dt
        if (!spotted) {
          spotted = true
          if (it.at.distanceTo(prey.at) < 5) noise.sting(.45, it.face)
        }
        // 見続けると灯りがもたない
        if (strain > Math.max(2.4, 5.5 - anger)) {
          strain = 0
          on.surge()
        }
        // 見られている間は、息すら止まる
        return
      }
      strain = Math.max(0, strain - dt * .7)
      const eye: Point = [prey.at.x, prey.at.z], far = Math.hypot(eye[0] - it.at.x, eye[1] - it.at.z), sees = !prey.hidden && prey.floor === 4 && far < 9 && nav.clear(here(), eye, open)
      const hears = prey.floor === 4 && !prey.hidden && prey.loud > .12 && far < 1.5 + prey.loud * (7 + anger)
      if (sees || hears) {
        if (known <= 0 && sees) noise.crack(it.face, 0, 7)
        known = sees ? 5 : Math.max(known, 2.5)
        last.copy(prey.at)
        if (mode !== 'chase' && (sees || far < 5)) mode = 'chase'
      } else known = Math.max(0, known - dt)
      rethink -= dt

      if (mode === 'chase') {
        if (prey.floor !== 4) return this.leave()
        const hiding = prey.hidden ? listenAt[prey.hidden] : null
        if (known <= 0 && !hiding) {
          // 見失ったら、最後に居た辺りを探してから帰る
          mode = 'prowl'
          plan.length = 0
          const room = where(last.x, last.z)
          plan.push([last.x, last.z], ...(room in beats ? beats[room as keyof typeof beats] : []))
          return nextGoal()
        }
        if (rethink <= 0) head(hiding ?? eye)
        look(far > 1.1 || !sees ? 'crawl' : 'reach', prey)
        const there = advance(dt, sees ? 1.75 + anger * .16 : 1.45, prey)
        if (there && hiding && mode === 'chase') {
          mode = 'listen'
          linger = ears = 0
        }
        if (sees && far < .72) return on.caught()
      } else if (mode === 'prowl' || mode === 'leave') {
        look('walk', prey)
        if (advance(dt, mode === 'leave' ? 1 : .72 + anger * .07, prey)) {
          if (mode === 'leave') {
            this.gone()
            return on.left()
          }
          it.pose('stand')
          linger += dt
          // 部屋の真ん中で立ち止まり、ゆっくり見回す
          it.facing += Math.sin(clock * .8) * dt * .9
          const refuge = prey.hidden && aim && Math.hypot(aim[0] - listenAt[prey.hidden][0], aim[1] - listenAt[prey.hidden][1]) < .3
          if (refuge) {
            mode = 'listen'
            linger = ears = 0
          } else if (linger > 1.7) {
            linger = 0
            // 隠れている人の近くに居れば、そこへ寄ってみる
            const spot = prey.hidden && listenAt[prey.hidden]
            if (spot && !calm && where(it.at.x, it.at.z) === where(spot[0], spot[1])) {
              calm = 1
              plan.unshift(spot)
            }
            nextGoal()
          }
        }
        if (clock > 75 && mode === 'prowl') this.leave()
      } else if (mode === 'listen') {
        if (!prey.hidden) {
          mode = 'chase'
          known = 3
          last.copy(prey.at)
          return
        }
        if (prey.hidden === 'bath' && on.siege()) return
        // 被炉の前では床に伏せて、顔を覗き込む
        look(prey.hidden === 'den' ? 'crawl' : 'squat', prey)
        const to = listenAt[prey.hidden], dx = prey.at.x - it.at.x, dz = prey.at.z - it.at.z
        it.at.x = T.MathUtils.damp(it.at.x, to[0], 3, dt)
        it.at.z = T.MathUtils.damp(it.at.z, to[1], 3, dt)
        it.facing = Math.atan2(-dx, -dz)
        // 浴室の戸の前では、一度だけ取っ手を試す
        if (prey.hidden === 'bath' && linger < 2.4 && linger + dt >= 2.4) noise.handle(it.at.clone().setY(1), .15)
        linger += dt
        if (linger > .8) ears += dt * (prey.holding ? -.05 : .3 + anger * .05)
        ears = Math.max(0, ears)
        if (ears > 1) return on.caught()
        if (linger > 6.5 + anger) {
          noise.crack(it.face, .2, 3)
          this.leave()
        }
      }
      it.update(dt, mode === 'chase')
    },
  }
  return api
}
export type Hunter = ReturnType<typeof hunter>

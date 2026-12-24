import * as T from 'three'
import { fridge } from './appliances'
import { post } from './floors'
import { storey, type LiftControl } from './lift'
import type { Chores } from './chores'
import { door, hall, penthouse, privy, roof, room, where } from './layout'
import { beforeChair, type Line, type Reader, type Step } from './reader'
import type { Sound } from './sound'
import { live, target } from './state'
import { seats, type walker } from './walk'
import type { Plumbing } from './water'
import type { Climate } from './weather'

export const habits = { toilet: '去洗手间', bath: '冲个澡', stroll: '走廊散步', balcony: '阳台坐坐', drink: '拿瓶汽水', mail: '下楼取信', roof: '上天台吹风' } as const
export type Habit = keyof typeof habits
type Wait = () => boolean
type Act = Generator<Wait, void, void>

const names = Object.keys(habits) as Habit[], key = 'my-room.daily'
// 座布団と低い机を避けて通る
const round: Step[] = [[.95, .42], [.25, .82]], toBath: Step[] = [...round, [-.22, 1.2], [privy.x, 1.72]], toDoor: Step[] = [...round, [-.95, .74], [-2.1, .05], [-2.68, door.z]]
const toFridge: Step[] = [...round, [-1.3, .92]], toBalcony: Step[] = [[2.62, -.62]]
const out: Step[] = [[3.45, -.62], [4.17, -.08], [4.17, 1], beforeChair]
const back = (path: Step[]): Step[] => path.slice(0, -1).reverse()
const up = new T.Vector3(), knob = new T.Vector3()
// 冷蔵庫の扉の取っ手。開き具合で回る
const handle = () => knob.set(-.45, .88, -.085).applyAxisAngle(T.Object3D.DEFAULT_UP, -1.85 * live.fridge.value).add(up.set(fridge.x + .26, 0, fridge.front + .06))
// 4 階の階段室の扉と、屋上の塔屋の扉
const stairs = { below: new T.Vector3(hall.x0 + .03, 1.0, 4.1 - .32), above: new T.Vector3(penthouse.door.x + .33, roof.y + 1.0, penthouse.z0 - .03) }
const spots = { privy: new T.Vector3(privy.x + .28, 1.02, privy.z - .05), inner: new T.Vector3(door.hinge.x + .08, 1.02, door.z + .34), outer: new T.Vector3(door.hinge.x - .03, 1.02, door.z + .34), glass: new T.Vector3(room.x1, 1.04, -.3), fridge: new T.Vector3(-1.42, 1.05, 1.62) }

// 妹の日課。間を置いて席を立ち、用を済ませて元の場所へ戻る
export function daily(her: Reader, water: Plumbing, own: Chores, sound: Sound, weather: Climate, walk: ReturnType<typeof walker>, elevator: () => LiftControl) {
  let auto = true
  try { auto = localStorage.getItem(key) !== 'off' } catch { /* 保存できない環境では既定値のまま */ }
  let now: Habit | null = null, act: Act | null = null, wait: Wait | null = null, clock = 0, rest = 75, called = false, locked = false, idle = false, chatting = false, reply = 0, last: Habit | null = null
  const eye = new T.Vector3(), listeners: (() => void)[] = []
  const at = () => where(eye.x, eye.z), pause = (s: number): Wait => {
    const end = clock + s
    return () => clock >= end
  }
  // 外から筋書きを入れる口。普段は使わない。still は自動の用事を止め、forget は戸を閉め忘れ、gate は開けた戸口で部屋を振り返って待たせる。errand は 1 階に居る秒数、waiting は戸口で待っている間
  const cue = { still: false, forget: false, errand: 25, waiting: false, gate: null as Wait | null }
  function* threshold(): Act {
    if (!cue.gate) return
    yield* go([[-2.72, .02]], Math.PI * .42)
    cue.waiting = true
    yield cue.gate
    cue.waiting = false
    cue.gate = null
    yield* go([[-2.68, door.z]], -Math.PI / 2)
  }
  // 呼ばれたら切り上げ、話している間は待つ
  const linger = (s: number): Wait => {
    const end = clock + s
    idle = true
    return () => !chatting && !her.line && (called || clock >= end)
  }
  const still: Wait = () => !her.walking, quiet: Wait = () => !her.line
  // 音は、同じ場所か隣に居る時だけ届く
  const near = (play: () => void) => {
    if (storey.floor !== 4) return
    const mine = at()
    if (mine === her.place || mine === 'room' || her.place === 'room' && (mine === 'hall' || mine === 'bath')) play()
  }
  const set = (key: 'privy' | 'entry' | 'door' | 'stall' | 'lid' | 'shower' | 'tap', on: boolean) => {
    if (!!target[key] === on) return
    target[key] = +on
    near(() => key === 'entry' ? sound.latch(on) : key === 'lid' ? sound.lid(on) : key === 'shower' || key === 'tap' ? sound.valve() : sound.slide())
  }
  function* go(path: Step[], end: number | null = null): Act {
    her.go(path, end)
    yield still
  }
  function* open(key: 'privy' | 'entry' | 'door', grip: T.Vector3): Act {
    if (target[key]) return
    her.touch(grip)
    yield pause(.45)
    set(key, true)
    yield () => live[key].value > .86
    her.touch(null)
  }

  // 浴室は、戸を閉めてから開けるまで姿を出さない。先客が居れば引き返す
  function* closet(use: () => Act, done?: Line): Act {
    yield* go([...toBath], 0)
    if (at() !== 'bath') {
      const dark = !target.bath
      target.bath = 1
      yield* open('privy', spots.privy)
      yield* go([[privy.x, 2.95]], Math.PI)
      const until = clock + 10
      yield () => clock > until || at() !== 'bath' && !(at() === 'room' && eye.z > 1.85 && Math.abs(eye.x - privy.x) < .6)
      if (clock <= until) {
        locked = true
        set('privy', false)
        yield () => live.privy.value < .02
        her.hide(true)
        yield pause(2)
        yield* use()
        yield quiet
        her.hide(false)
        set('privy', true)
        yield () => live.privy.value > .86
        locked = false
        if (dark) target.bath = 0
      }
      yield* go([[privy.x, 1.6]])
      if (at() !== 'bath') set('privy', false)
      if (done) her.speak(done)
    }
    yield* go(back(toBath))
  }
  const acts: Record<Habit, () => Act> = {
    toilet: () => closet(function* () {
      set('lid', true)
      yield pause(13)
      near(water.flush)
      yield pause(2.5)
      set('lid', false)
      yield pause(1)
      set('tap', true)
      yield pause(4.5)
      set('tap', false)
      yield pause(2)
    }),
    bath: () => closet(function* () {
      const fan = target.fan
      target.fan = 1
      set('stall', true)
      yield pause(1.6)
      set('stall', false)
      set('shower', true)
      yield pause(42)
      set('shower', false)
      yield pause(2.5)
      set('stall', true)
      yield pause(4)
      set('stall', false)
      yield pause(7)
      target.fan = fan
    }, 'fresh'),
    *stroll() {
      yield* go([...toDoor], -Math.PI / 2)
      const shut = !target.entry
      yield* open('entry', spots.inner)
      yield* threshold()
      const pull = shut && !cue.forget
      yield* go([[-3.9, -.42], [-4.02, .34]], pull ? Math.PI * .8 : null)
      if (pull && at() !== 'room' || pull && eye.x > -2.4) set('entry', false)
      yield pause(.6)
      if (!called) {
        yield* go([[-3.99, 3.45]], 0)
        yield linger(5)
      }
      if (!called) {
        yield* go([[-3.99, -4.1]], Math.PI)
        yield linger(5)
      }
      yield* go([[-4.02, .34]], Math.PI * .75)
      const closed = !target.entry
      yield* open('entry', spots.outer)
      yield* go([[-3.8, -.42], [-2.6, door.z]])
      if (closed && at() === 'room' && eye.x > -2.95) set('entry', false)
      her.speak('home')
      yield* go(back(toDoor))
    },
    // エレベーターで 1 階へ降り、郵便受けの中身を持って上がってくる。下にいる間は姿を出さない
    *mail() {
      const lift = elevator(), { table, held } = own.letters
      yield* go([...toDoor], -Math.PI / 2)
      const shut = !target.entry
      yield* open('entry', spots.inner)
      yield* threshold()
      const pull = shut && !cue.forget
      yield* go([[-3.9, -.42], [-4.02, .34]], pull ? Math.PI * .8 : null)
      if (pull && at() !== 'room' || pull && eye.x > -2.4) set('entry', false)
      yield pause(.4)
      yield* go([[-3.6, 4.55]], 0)
      her.touch(lift.button.clone().setY(1.05))
      yield pause(.5)
      near(sound.click)
      lift.summon(4, -1)
      yield pause(.4)
      her.touch(null)
      // 呼び戻されたら、乗る前ならそのまま帰る
      const here = (): boolean => {
        if (lift.idle && !(lift.car === 4 && lift.opened)) lift.summon(4, -1)
        return lift.car === 4 && lift.opened
      }
      yield () => called || here()
      let got = false
      if (!called) {
        lift.keep(5)
        yield* go([[-4.06, 4.8], [-3.86, 5.55]], Math.PI / 2)
        her.touch(lift.key(1))
        yield pause(.5)
        near(sound.click)
        lift.send(1)
        yield pause(.3)
        her.touch(null)
        yield* go([[-4.09, 5.95]], Math.PI)
        yield () => lift.moving
        her.hide(true)
        yield () => lift.car === 1 && !lift.moving
        yield pause(cue.errand)
        if (post.state === 'box') {
          post.state = 'fetched'
          post.wait = 480
          got = true
        }
        lift.send(4)
        yield () => {
          if (lift.idle && lift.car !== 4) lift.send(4)
          return lift.car === 4 && lift.opened
        }
        if (got) {
          held.visible = true
          her.hold(held)
        }
        her.hide(false)
        lift.keep(4)
        yield* go([[-4.09, 4.75], [-4.0, 3.4]], Math.PI)
      }
      yield* go([[-4.02, .34]], Math.PI * .75)
      const closed = !target.entry
      yield* open('entry', spots.outer)
      yield* go([[-3.8, -.42], [-2.6, door.z]])
      if (closed && at() === 'room' && eye.x > -2.95) set('entry', false)
      her.speak('home')
      if (!got) return yield* go(back(toDoor))
      // 低い机の手前に置いてから戻る
      yield* go([[-2.1, .05], [-.95, .74], [-.42, .5]], Math.PI)
      her.touch(table.getWorldPosition(new T.Vector3()).add(up.set(0, .04, 0)), 'R', true)
      yield pause(.8)
      her.hold(null)
      held.visible = false
      table.visible = own.letters.placed = true
      near(sound.paper)
      her.touch(null)
      yield pause(.4)
      yield* go([[.25, .82], [.95, .42]])
    },
    // 階段で屋上へ上がり、東の手すり壁のそばで風に当たってから戻る。階段の間は姿を出さない
    *roof() {
      yield* go([...toDoor], -Math.PI / 2)
      const shut = !target.entry
      yield* open('entry', spots.inner)
      yield* threshold()
      const pull = shut && !cue.forget
      yield* go([[-3.9, -.42], [-4.02, .34]], pull ? Math.PI * .8 : null)
      if (pull && at() !== 'room' || pull && eye.x > -2.4) set('entry', false)
      yield pause(.4)
      if (!called) {
        yield* go([[-4.0, 3.45], [-4.36, 4.1]], -Math.PI / 2)
        her.touch(stairs.below)
        yield pause(.5)
        near(() => sound.latch(true))
        her.hide(true)
        her.touch(null)
        yield pause(3)
        // 塔屋の扉から出てくる
        her.warp(penthouse.door.x, penthouse.z0 - .3, Math.PI, true)
        her.hide(false)
        yield* go([[-3.6, 2.2], [3.3, .5], [4.02, .4]], Math.PI / 2)
        yield pause(3)
        if (!chatting && !called) her.speak('air')
        yield linger(40)
        yield* go([[3.3, .5], [-3.6, 2.2], [penthouse.door.x, penthouse.z0 - .3]], 0)
        her.touch(stairs.above)
        yield pause(.5)
        her.hide(true)
        her.touch(null)
        yield pause(3)
        her.warp(hall.x0 + .38, 4.1, Math.PI / 2, false)
        near(() => sound.latch(false))
        her.hide(false)
        yield* go([[-4.0, 3.45]], Math.PI)
      }
      yield* go([[-4.02, .34]], Math.PI * .75)
      const closed = !target.entry
      yield* open('entry', spots.outer)
      yield* go([[-3.8, -.42], [-2.6, door.z]])
      if (closed && at() === 'room' && eye.x > -2.95) set('entry', false)
      her.speak('home')
      yield* go(back(toDoor))
    },
    *balcony() {
      yield* go([...toBalcony], Math.PI / 2)
      const shut = !target.door
      yield* open('door', spots.glass)
      yield* go([...out], 1.18)
      her.sit(true)
      yield () => her.perched
      yield pause(3)
      if (!chatting) her.speak('air')
      yield linger(50)
      her.sit(false)
      yield () => !her.busy
      yield* go([...back(out), ...toBalcony])
      if (shut && eye.x < room.x1 - .1) set('door', false)
    },
    *drink() {
      yield* go([...toFridge, [-1.45, 1.13]], 0)
      // 扉の回る範囲の外から取っ手を引き、開き始めたら手を離す
      if (!target.fridge) {
        her.touch(handle())
        yield pause(.55)
        own.fridge()
        yield () => {
          handle()
          return live.fridge.value > .3
        }
        her.touch(null)
      }
      yield () => live.fridge.value > .8
      // 一歩寄って、手前の瓶を握って取り出す
      yield* go([[fridge.x - .02, 1.3]], 0)
      const bottle = own.take()
      if (bottle) {
        her.touch(bottle.getWorldPosition(new T.Vector3()).add(up.set(0, .058, 0)), 'R', true)
        yield pause(.85)
        her.hold(bottle)
        her.touch(null)
        yield pause(.3)
      }
      // 下がってから、開いた扉を左手で押して閉める
      yield* go([[-1.24, .98]], .45)
      her.touch(handle(), 'L')
      yield pause(.5)
      if (target.fridge) own.fridge()
      yield () => {
        handle()
        return live.fridge.value < .55
      }
      her.touch(null)
      yield pause(.5)
      if (bottle) {
        her.uncap()
        yield () => !her.sipping
        yield pause(.4)
        for (let i = 0; i < 2; i++) {
          her.drink()
          yield () => !her.sipping
          yield pause(1.2)
        }
        // 空き瓶はコンロの脇に置く
        yield* go([[-1.58, 1.3]], 0)
        const spot = new T.Vector3(-1.62 - .06 * (2 - own.drinks), .8875 + .058, 1.8)
        her.touch(spot, 'R', true)
        yield pause(.9)
        const empty = her.hold(null)
        if (empty) own.leave(empty, spot.setY(.8875))
        her.touch(null)
        yield pause(.4)
      }
      yield* go([[-1.3, 1], ...back(toFridge)])
    },
  }
  const lead: Record<Habit, Line> = { toilet: 'toilet', bath: 'bath', stroll: 'stroll', balcony: 'balcony', drink: 'thirst', mail: 'rise', roof: 'rise' }
  // 郵便は、届いていて、自分が 4 階に居てエレベーターが空いているときだけ取りに行く
  const free = (name: Habit) => name === 'drink' ? own.drinks > 1 : name === 'balcony' ? weather.chosen === 'clear' && !target.curtain && walk.seat !== seats.balcony
    : name === 'roof' ? weather.chosen === 'clear' && storey.floor >= 4
    : name === 'mail' ? post.state === 'box' && storey.floor === 4 && !elevator().inside && !elevator().moving : name === 'stroll' || at() !== 'bath'

  // 立っていって、開いている戸を閉めてくる
  function* shutting(): Act {
    yield* go([...toDoor], -Math.PI / 2)
    if (target.entry) {
      her.touch(spots.inner)
      yield pause(.45)
      set('entry', false)
      yield pause(.5)
      her.touch(null)
    }
    yield* go(back(toDoor))
  }

  function* run(name: Habit, body: () => Act = acts[name], say: Line | null = lead[name]): Act {
    const read = her.reading
    if (read && !her.rouse(eye)) return
    her.errand = true
    if (say) her.speak(say)
    yield () => her.standing && !her.line
    yield* body()
    yield* go([her.spot], 0)
    if (read) her.rest()
    else her.go([])
    yield () => !her.busy
  }
  const start = (name: Habit) => {
    if (now || her.busy || !free(name)) return false
    now = last = name
    called = false
    act = run(name)
    wait = null
    listeners.forEach(f => f())
    return true
  }

  return {
    listeners, free, start, cue,
    set still(on: boolean) { cue.still = on },
    // 戸を閉めてくる。手が離せなければ false
    shut() {
      if (now || her.busy) return false
      now = 'stroll'
      called = false
      act = run('stroll', shutting, null)
      wait = null
      return true
    },
    get now() { return now },
    get locked() { return locked },
    // ひと息ついていて、呼べば戻ってくる
    get idle() { return idle && !called },
    get auto() { return auto },
    set auto(on: boolean) {
      auto = on
      try { localStorage.setItem(key, on ? 'on' : 'off') } catch { /* 保存しない */ }
    },
    recall() {
      called = true
      her.speak('back')
    },
    knock() {
      sound.knock()
      if (!reply && !her.line) reply = clock + .9
    },
    update(dt: number, viewer: T.Vector3, started: boolean, talking: boolean) {
      clock += dt
      eye.copy(viewer)
      chatting = talking
      if (reply && clock > reply) {
        reply = 0
        if (locked) her.speak(now === 'bath' ? 'wait' : 'occupied')
      }
      if (act) {
        if (wait && !wait()) return
        idle = false
        const step = act.next()
        wait = step.done ? null : step.value
        if (!step.done) return
        act = now = null
        her.errand = false
        rest = 100 + Math.random() * 130
        listeners.forEach(f => f())
      } else if (auto && !cue.still && started && !talking && !her.line && !her.busy && !own.held && (rest -= dt) < 0) {
        const all = names.filter(name => name !== last && free(name))
        if (!all.length || !start(all[Math.floor(Math.random() * all.length)])) rest = 20
      }
    },
  }
}
export type Daily = ReturnType<typeof daily>

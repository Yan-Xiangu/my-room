// 夜。戸の内と外に、妹が一人ずつ居る。訊いて、決める
import * as T from 'three'
import { door, hall, room } from '../layout'
import type { Spot } from '../interact'
import { live, target } from '../state'
import type { Act, Kit, Said } from './kit'
import { chances, kinds, things, type Side } from './memory'

const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const doorAt = V(-3.2, 1.2, door.z), beyond = V(-3.25, 1.25, door.z), lens = V(-3.31, 1.5, door.z)
export const rules = [
  '它听得见走廊里的一切。关上门说的话，它听不见。',
  '它没听见的事，会编一个。她不知道的事，会说不知道。',
  '同一句话别问两遍，另一个听着呢。',
  '天亮之前，只能留下一个。',
]
// 決められるまでの長さ
export const limit = 240

export function doorstep(k: Kit, paper: T.Object3D) {
  const { h, ui, noise, diary, eye } = k, { her, chat, life, sound, walk } = h
  let knocked = false, read = false, busy: Side | '' = '', decided = false, over = false, started = 0
  const free = () => k.phase === 'door' && knocked && read && !decided && !busy && !ui.busy && !k.view
  const left = () => diary.left ? `还能问 ${diary.left} 个问题` : '问题问完了'
  const goal = () => ui.task(`门里门外，只有一个是真的妹妹。${left()}`)

  // 訊く。答えが合っているかどうかは、何も言わない
  const offer = (side: Side, then: (answered: boolean) => void) => {
    const list = kinds.filter(kind => diary.find(kind))
    busy = side
    ui.choose([...list.map(kind => things[kind].ask), side === 'outside' ? '离开猫眼' : '没事'], i => {
      const kind = list[i], said = kind && diary.ask(kind, side)
      if (!said) {
        busy = ''
        return then(false)
      }
      const long = 2 + said.text.length * .16
      k.run((function* (): Act {
        yield k.pause(.5)
        if (side === 'inside') {
          k.murmur(her.face)
          chat.tell(said.text, [], 3.4, long)
        } else {
          k.murmur(doorAt, .2)
          ui.say(`“${said.text}”`, long)
          yield* mouthing(said.text.length * .15)
        }
        yield k.pause(side === 'inside' ? long * .7 : .8)
        // どちらに訊いても、同じくらい不穏なことが起きる
        if (k.random() < .5) k.flicker(2)
        goal()
        busy = ''
        then(true)
      })())
    }, diary.left ? list.flatMap((kind, i) => diary.asked(kind) ? [i] : []) : list.map((_, i) => i))
  }
  function* mouthing(seconds: number): Act {
    for (let t = 0; t < seconds; t += .09) {
      k.it.mouth(0, Math.random() * .45)
      k.it.update(0, false, true)
      yield k.pause(.09)
    }
    k.it.mouth(0, 0)
    k.it.update(0, false, true)
  }
  function* peek(): Act {
    k.view = { eye: lens, yaw: Math.PI / 2, pitch: -.02, fov: 96 }
    ui.peep(true)
    walk.still = true
    yield k.pause(.7)
    let stay = true
    while (stay && !decided) {
      let next = false
      offer('outside', answered => {
        stay = answered && diary.left > 0
        next = true
      })
      yield () => next || decided
    }
    ui.peep(false)
    k.view = null
    walk.still = false
  }

  const spots: Spot[] = [
    { at: V(-2.72, .05, door.z + .05), reach: 1.9, size: .4, show: () => k.phase === 'door' && knocked && !read && !ui.busy, text: () => '捡起门缝里的纸', use: () => {
      sound.paper()
      ui.read('守则', rules, '没有署名。纸是湿的。', () => {
        read = true
        paper.visible = false
        goal()
      })
    } },
    { at: her.face, reach: 2.2, size: .3, tap: true, show: () => free() && !her.walking && !her.line, text: () => '问屋里的妹妹', use: () => offer('inside', () => {}) },
    { at: V(-3.08, 1.5, door.z), reach: 1.4, size: .2, show: free, text: () => '看猫眼，问门外的妹妹', use: () => k.run(peek()) },
    { at: V(-3.08, .82, door.z), reach: 1.6, size: .24, show: free, text: () => '决定让谁留下', use: () => ui.choose(['开门，让门外的进来', '不开门，屋里的才是她', '再想想'], i => {
      if (i < 2) decide(!i)
    }) },
  ]
  const decide = (open: boolean) => {
    decided = true
    k.clear()
    k.run(resolve(open))
  }

  // 妹が散歩に出て、戻ってくる。それから、もう一人が戸を叩く
  function* evening(quick = false): Act {
    yield k.pause(5)
    ui.say('晚饭吃过了。外面下起了雨。', 4)
    yield k.pause(3)
    life.cue.forget = false
    if (!quick) {
      while (!life.start('stroll')) yield k.pause(1)
      yield () => !life.now
      yield k.pause(5)
    }
    // 外の姿は、どちらが本物でも同じ
    k.foe.puppet()
    k.foe.floor = 4
    k.it.wear('sister', 0)
    k.it.at.set(-4.12, 0, door.z)
    k.it.facing = -Math.PI / 2
    k.it.pose('stand', true)
    k.it.look(null, 0)
    k.it.mouth(0)
    k.it.group.visible = true
    k.it.update(0, false, true)
    k.phase = 'door'
    knocked = true
    noise.knock(doorAt, .25)
    yield k.pause(1.4)
    k.says('sister/open', doorAt, { gain: 1.5, muffled: .3 })
    yield k.pause(3.6)
    her.rouse(eye)
    yield () => her.standing
    yield k.pause(.4)
    k.murmur(her.face)
    chat.tell('……门外那个，是谁？')
    yield k.pause(2.6)
    noise.slip(V(-2.9, 0, door.z))
    paper.visible = true
    ui.task('门缝底下塞进来一张纸')
    const w = k.pause(40)
    yield () => read || w()
    started = k.clock
    k.run(pressing())
  }
  // 時間が経つほど、外の声は急き、中の足は近づき、灯りは落ちる。どちらも同じだけ
  const calls: Said[] = ['sister/there', 'sister/cold', 'sister/open', 'sister/why', 'sister/please', 'sister/open', 'sister/why']
  const steps: [number, number][] = [[.95, .42], [.25, .82], [-.6, .78], [-1.35, .35]]
  function* pressing(): Act {
    const beat = limit / 8
    for (let n = 0; n < 7; n++) {
      yield () => k.clock > started + beat * (n + 1) && !busy && !ui.busy && !k.view
      noise.knock(doorAt, .25, 3 + Math.floor(n / 2), 1 + n * .25)
      k.mains = 1 - (n + 1) * .055
      k.flicker(1 + Math.floor(n / 3))
      yield k.pause(1.3)
      k.says(calls[n], doorAt, { gain: 1.4 + n * .08, muffled: .3 })
      yield k.pause(4)
      if (n % 2 === 0 && her.standing) her.go([steps[n / 2]])
      if (n === 5) ui.task('快天亮了。再不决定，门就不归你管了')
    }
    yield () => k.clock > started + limit && !busy && !k.view
    decided = true
    ui.cancel()
    ui.fold()
    k.clear()
    k.run(tooLate())
  }

  // 床に戻る。暗い間に済ませる
  function* toBed(): Act {
    her.go([])
    if (!her.reading) {
      her.warp(her.spot[0], her.spot[1], 0, false)
      her.rest()
    }
    const w = k.pause(6)
    yield () => her.reading || w()
  }
  function* resolve(open: boolean): Act {
    const right = diary.judge(open), kept: Side = open ? 'outside' : 'inside', cat = diary.find('cat')
    ui.task('')
    walk.still = true
    yield k.pause(1)
    // 退けられた方の、最後のひとこと。本物なら、二人しか知らない名前を口にする
    const at = kept === 'inside' ? doorAt : her.face
    if (kept === 'outside') walk.lure = her.face
    yield k.pause(.8)
    if (right) k.says('sister/like', at, { gain: 1.4, muffled: kept === 'inside' ? .25 : 0 })
    else {
      const last = `早知道，就不让你管那只猫叫${things.cat.values[cat?.value ?? 0]}了。`
      k.murmur(at, kept === 'inside' ? .25 : 0)
      ui.say(`“${last}”`, 5)
    }
    yield k.pause(5)
    walk.lure = null
    ui.dark(true, .9)
    yield k.pause(1.2)
    if (open) {
      sound.latch(true)
      for (let i = 0; i < 3; i++) {
        noise.step(V(-1.4 - i * .7, 0, .1 - i * .2), 0, .8)
        yield k.pause(.5)
      }
      for (let i = 0; i < 3; i++) {
        noise.step(V(-3 + i * .7, 0, -.4 + i * .2), 0, .8)
        yield k.pause(.5)
      }
      sound.latch(false)
    }
    yield* toBed()
    k.mains = 1
    ui.dark(false, 1.4)
    walk.still = false
    yield k.pause(1.6)
    yield* right ? chase() : quietly()
  }
  // 当てた。外のそれは、もう妹の真似をしない
  function* chase(): Act {
    k.phase = 'chase'
    ui.task('躲进浴室，关上门')
    for (let i = 0; i < 4; i++) {
      noise.bang(beyond)
      k.quake = .5 + i * .2
      k.flicker(1 + i)
      yield k.pause(1.5 - i * .2)
    }
    sound.latch(true)
    target.entry = 1
    k.it.wear('sister', .8)
    noise.sting(.8, beyond)
    k.foe.rush(1, [-3.95, door.z])
    const least = k.pause(28), most = k.pause(70)
    yield () => k.foe.mode === 'gone' && least() || most()
    if (k.foe.active) {
      k.foe.leave()
      const w = k.pause(14)
      yield () => !k.foe.active || w()
    }
    k.foe.gone()
    yield k.pause(1.5)
    k.phase = 'over'
    over = true
    k.minutes = 29 * 60
    target.night = 0
    ui.task('')
    ui.say('天亮了。', 3)
    yield k.pause(3.6)
    ui.dark(true, 2)
    yield k.pause(1.4)
    k.says('sister/morning', null, { gain: .8 })
    yield k.pause(4)
    yield* k.finish('right')
  }
  // 間違えた。何も起きない。それが一番こわい
  function* quietly(): Act {
    k.phase = 'over'
    over = true
    noise.knock(beyond, .3, 2, .5)
    yield k.pause(1.4)
    k.says('sister/please', beyond, { gain: 1, muffled: .4 })
    yield k.pause(6)
    noise.scratch(V(-3.6, .1, .4), .5, 1)
    yield k.pause(3.5)
    ui.say('门外没有声音了。', 3)
    yield k.pause(3)
    her.speak('back')
    yield () => !her.line
    for (const s of [2.6, 2.2, 3]) {
      yield k.pause(s)
      her.leaf()
    }
    // 頁をめくる音が止む
    yield k.pause(5)
    k.drop(1.6)
    noise.power(false)
    ui.dark(true, .1)
    yield k.pause(1.8)
    k.says('sister/like', eye.clone().addScaledVector(k.ahead.clone().setY(0).normalize(), -.4), { rate: .92, gain: 1.2 })
    yield k.pause(3.4)
    yield* k.finish('wrong')
  }
  // 決めなかった。戸はひとりでに開く
  function* tooLate(): Act {
    k.phase = 'over'
    over = true
    ui.task('')
    walk.still = false
    ui.say('敲门声停了。', 3)
    yield k.pause(2.6)
    noise.power(false)
    k.mains = 0
    k.foe.gone()
    yield k.pause(1.8)
    sound.latch(true)
    target.entry = 1
    yield () => live.entry.value > .9
    yield k.pause(1.6)
    her.hide(true)
    noise.step(V(-3, 0, door.z), 0, 1)
    yield k.pause(.8)
    noise.step(V(room.x0 + 1.4, 0, -.2), 0, 1)
    yield k.pause(1)
    k.says('sister/back', eye.clone().addScaledVector(k.ahead.clone().setY(0).normalize(), -.4), { rate: .94 })
    yield k.pause(2)
    ui.dark(true, .05)
    noise.sting(.9)
    yield k.pause(1.4)
    yield* k.finish('none')
  }
  return {
    evening, spots, decide, goal,
    // もう一度、紙を読む
    reread() {
      if (free()) ui.read('守则', rules, '')
    },
    get state() { return { knocked, read, busy, decided, over, asked: chances - diary.left, passed: started && k.clock - started } },
    // 検査用。残り時間を詰める
    hurry(s: number) { started = k.clock - s },
    west: hall.x1 + .42,
  }
}

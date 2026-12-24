import * as T from 'three'
import type { Line } from './acting'
import type { Place } from './layout'
import type { EventName, Spectacle } from './events'
import type { Residents } from './neighbours'
import type { Painter } from './painter'
import type { Sound } from './sound'
import { live, target } from './state'
import type { Climate, Weather } from './weather'

type Said = [id: Line, text: string]
type Choice = { ask: string, says: Said | (() => Said), more?: Choice[] | (() => Choice[]), show?: () => boolean }

// 401 の画家との会話。台詞の順は、画架に掛かる四枚の絵（units.ts の art）と揃える
const works: { says: Said, more: Choice }[] = [
  { says: ['whale', '鲸鱼。有天傍晚它从楼顶上慢慢游过去，我手边只有这几个颜色，就先记下来了。'],
    more: { ask: '你真的看见了？', says: ['whale2', '你也住这栋楼，难道没看见过？'] } },
  { says: ['planet', '天上忽然多了一颗带环的星星，十来分钟就没了。第二天问了一圈，没有人记得。'],
    more: { ask: '也许是看错了？', says: ['planet2', '对面 406 也记了一笔，时间和我一模一样。'] } },
  { says: ['giant', '雾天，对街站着个很高很高的人，比楼还高出半截。我没敢开窗。'],
    more: { ask: '后来呢？', says: ['giant2', '雾散了，什么都没有。就剩这张画，证明我不是在做梦。'] } },
  { says: ['moon', '海上的月亮。这张是凭空想的，怪东西画多了，总得歇一歇。'],
    more: { ask: '我喜欢这张', says: ['moon2', '那等它干透了，借你挂几天。'] } },
]
const swaps: Said[] = [['swap1', '想看这张？行，我接着补几笔。'], ['swap2', '换得倒勤快。哪张最顺眼？'], ['swap3', '轻一点，边上还没干。']]

// 空の出来事。same は、画架の絵がちょうどそれを描いたものだった時の台詞（works と同じ順）
const signs: Record<EventName, { art: number, says: Said, same: Said, ask: Said }> = {
  whale: { art: 0, says: ['whaleHear', '你听，这声音……又来了。上次听见，我画了那条鲸鱼。'], same: ['whaleSame', '你听……就是它，画架上这一条。它又来了。'],
    ask: ['whaleAsk', '是它。这扇窗是磨砂的，看不清，你快去天台。替我看看肚子是什么颜色。'] },
  planet: { art: 1, says: ['planetHear', '光的颜色不对。这种时候，天上多半多了点什么。'], same: ['planetSame', '光变成画上这个颜色了。你别告诉我，它又升起来了。'],
    ask: ['planetAsk', '带环的那颗，对吧？趁它还在，去外面看一眼，明天就没人承认见过了。'] },
  giant: { art: 2, says: ['giantHear', '这不是雷。雷不会一步一步地走。'], same: ['giantSame', '这脚步声……我正画着他，他就来了？'],
    ask: ['giantAsk', '站着别动，等脚步声过去。我每次都是这么做的，到现在还没出过事。'] },
}
const skies: Partial<Record<Weather, Said>> = {
  rain: ['rain', '下雨了，今天的画又要晾到后天才干。'],
  storm: ['storm', '打雷的日子，窗外总站着点什么。我还是低头画画吧。'],
  snow: ['snow', '下雪了。雪天的光最匀，画什么都好看。'],
  fog: ['fog', '起雾了，正好。看不清的东西，想象起来最省力。'],
}

export function studio(box: HTMLElement, host: Painter, next: Residents, sound: Sound, weather: Climate, show: Spectacle) {
  const words = box.querySelector('p')!, list = box.querySelector('ol')!
  const topics: Choice[] = [
    { ask: '外面那是什么？', says: () => signs[show.now ?? 'whale'].ask, show: () => !!show.now },
    { ask: '这幅画的是什么？', says: () => works[next.canvas].says, more: () => [works[next.canvas].more] },
    { ask: '你见过我妹妹吗？', says: ['sister', '常在走廊碰到，那个头发颜色真好看。哪天有空，我想给她画一张。'], more: [
      { ask: '我帮你问问', says: ['sister2', '说好了啊。她看书的时候最好画，一坐就是半天。'] },
      { ask: '画一张要多久？', says: ['sister3', '快的话一下午。慢的话嘛，你看墙边靠着的那几张，都半年了。'] },
    ] },
    { ask: '对面 406 住的是谁？', says: ['watcher', '一个整天盯着天空的人，来问过我，画上的东西是哪天看见的。最近没怎么碰到。'], more: [
      { ask: '门锁着，进不去', says: ['watcher2', '钥匙好像放在 405 了，那家的柜子上总摆着别人的东西。'], show: () => next.locked },
      { ask: '你们聊得来？', says: ['watcher3', '聊得来。就是每次聊完，晚上都不太敢看窗外。'] },
    ] },
    { ask: '403 有人住吗？', says: ['door403', '有灯，有脚步声，就是没见过人。我往门口放过一张小画，第二天就不见了。'] },
    { ask: '画了一整天了？', says: ['day', '从早上到现在。你一进来我才想起来，午饭还没吃。'], show: () => target.night < .5, more: [
      { ask: '歇一会儿吧', says: ['day2', '再画两笔就歇。这话我一小时前也说过。'] },
    ] },
    { ask: '这么晚还在画？', says: ['night', '晚上安静，手也稳。就是第二天起不来。'], show: () => target.night > .5 },
  ]
  const bye: Choice = { ask: '不打扰你了', says: ['bye', '没事，常来。门带上就好。'] }
  const asked = new Map<Choice, number>(), ear = new T.Vector3()
  let on = false, offered: Choice[] = [], turn = 0, shown = '', text = '', linger = 0

  const say = ([id, line]: Said) => {
    text = `“${line}”`
    host.speak(id)
  }
  // まだ聞いていない話題を先に、次は聞いてから時間の経った順に三つ
  const root = () => [...topics.filter(t => !t.show || t.show()).sort((a, b) => (asked.get(a) ?? 0) - (asked.get(b) ?? 0)).slice(0, 3), bye]
  const offer = (choices: Choice[]) => {
    offered = choices
    list.replaceChildren(...choices.map((c, i) => {
      const li = document.createElement('li'), button = document.createElement('button'), key = document.createElement('kbd')
      key.textContent = String(i + 1)
      button.append(key, c.ask)
      button.addEventListener('click', () => pick(i))
      li.append(button)
      return li
    }))
  }
  const close = () => {
    on = false
    host.attend(false)
    offer([])
  }
  const pick = (i: number) => {
    const c = offered[i]
    if (!c) return
    asked.set(c, ++turn)
    say(typeof c.says === 'function' ? c.says() : c.says)
    if (c === bye) return close()
    const more = (typeof c.more === 'function' ? c.more() : c.more ?? []).filter(m => !m.show || m.show())
    offer(more.length ? more : root())
  }

  // 部屋の出来事への反応。同じ種類の反応は間を空ける
  const spent = new Map<string, number>()
  let clock = 0, here = false, left = -99, met = false, pending: { said: Said, at: number, out: boolean } | null = null, swapped = 0
  const react = (key: string, said: Said, rest = 40, wait = .6, out = false) => {
    if (clock < (spent.get(key) ?? 0)) return
    spent.set(key, clock + rest)
    pending = { said, at: clock + wait, out }
  }
  const was = { canvas: next.canvas, lit: target.atelier, playing: false, event: null as EventName | null, sky: weather.chosen, seated: false }
  let sitting = 0
  function notice(inside: boolean, seated: boolean, dt: number) {
    const now = { canvas: next.canvas, lit: target.atelier, playing: sound.player.playing, event: show.now, sky: weather.chosen, seated }
    if (inside && !here) {
      if (!met) react('hello', ['hello1', '门没锁，随便坐。小心脚下，颜料还没干。'], 0, 1)
      else if (clock - left > 30) react('hello', ['hello2', '又来啦？正好，帮我看看这边是不是太暗。'], 60, .9)
      met = true
    }
    if (!inside && here) left = clock
    here = inside
    if (inside) {
      if (now.canvas !== was.canvas) react('swap', swaps[swapped++ % swaps.length], 12)
      if (now.lit < was.lit) react('dark', ['dark', '哎，灯——我手里还拿着笔呢。'], 20, .5)
      if (now.lit > was.lit && spent.has('dark')) react('lit', ['lit', '好多了，谢谢。'], 20, .7)
      if (now.playing && !was.playing) react('music', ['music', '这首不错，画画正合适。'], 90, 3)
      const sky = now.sky !== was.sky && !now.event && skies[now.sky]
      if (sky) react('sky', sky, 60, 3, true)
      if (now.event && now.event !== was.event) {
        const s = signs[now.event]
        react(now.event, now.canvas === s.art ? s.same : s.says, 90, 6, true)
      }
      // 沙发上坐久了，会被拿来练手
      sitting = seated ? sitting + dt : 0
      if (sitting > 25) react('sketch', ['sketch', '别动，就这个姿势……好了，记住了，下次画进去。'], 600)
    }
    Object.assign(was, now)
  }

  return {
    // 第一夜の間は、出来事への反応を止める
    quiet: false,
    say,
    get on() { return on },
    get offered() { return offered.map(c => c.ask) },
    open() {
      on = true
      pending = null
      host.attend(true)
      say(['open', '嗯？你说。'])
      offer(root())
    },
    close,
    // 会話中のキーを受け取る
    key(code: string) {
      if (!on) return false
      const digit = /^(?:Digit|Numpad)([1-4])$/.exec(code)
      if (digit) pick(+digit[1] - 1)
      else if (code === 'KeyE' && offered.includes(bye)) pick(offered.indexOf(bye))
      else if (code === 'KeyE' || code === 'Escape') close()
      else return false
      return true
    },
    update(dt: number, camera: T.Camera, started: boolean, place: Place, seated: boolean) {
      clock += dt
      const inside = place === 'atelier'
      if (started && !this.quiet) notice(inside, seated, dt)
      if (on && (!inside || camera.position.distanceTo(host.face) > 3.4)) close()
      if (pending) {
        if (!here || clock > pending.at + 8) pending = null
        else if (clock > pending.at && !on && !host.speaking) {
          if (pending.out) host.lookOut(5.5)
          say(pending.said)
          pending = null
        }
      }
      linger = host.speaking && inside ? 1 : Math.max(0, linger - dt)
      camera.worldToLocal(ear.copy(host.face))
      // 廊下で聞く声は、ドア越しにこもる
      const gap = Math.min(1, live.gateA.value)
      sound.painter.mouth(ear, inside ? 1 : .16 + gap * .45, inside ? 1 : gap * .8)
      const now = inside && linger ? text : ''
      if (now !== shown) words.textContent = shown = now
      box.classList.toggle('on', on || !!now)
    },
  }
}
export type Studio = ReturnType<typeof studio>

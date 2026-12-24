import * as T from 'three'
import type { Chores } from './chores'
import type { EventName, Spectacle } from './events'
import lines from './lines.json'
import type { Place } from './layout'
import { storey } from './lift'
import type { Line, Reader } from './reader'
import type { Sound } from './sound'
import { live, target } from './state'
import type { Climate } from './weather'

export type Choice = { ask: string, line?: Line, more?: Choice[], show?: () => boolean, act?: () => void }

const view = new T.Vector3(3.2, 1.5, -.3), omens: Record<EventName, Line> = { whale: 'whale', planet: 'planet', giant: 'giant' }

// 妹との会話。選択肢の進み方と、部屋の出来事への反応
export function talk(box: HTMLElement, her: Reader, own: Chores, sound: Sound, weather: Climate, show: Spectacle) {
  const words = box.querySelector('p')!, list = box.querySelector('ol')!
  const topics: Record<string, Choice> = {
    book: { ask: '在读什么？', line: 'book1', more: [
      { ask: '听着有点瘆人', line: 'book2' },
      { ask: '念一段给我听', line: 'book3', act: () => her.reading && her.leaf() },
    ] },
    soda: { ask: '请你喝瓶汽水', line: 'soda', show: () => own.drinks > 0, act: own.treat },
    school: { ask: '最近学校怎么样？', line: 'school1', more: [
      { ask: '早点睡，就不用靠咖啡了', line: 'school2' },
      { ask: '都在上什么课？', line: 'school3' },
    ] },
    noise: { ask: '楼上是不是有声音？', line: 'noise1', more: [
      { ask: '也许只是水管', line: 'noise2' },
      { ask: '要不要上去看看？', line: 'noise3' },
    ] },
    stretch: { ask: '坐累了吧？', line: 'stretch', show: () => her.standing && !her.errand, act: her.stretch },
    view: { ask: '外面有什么好看的？', line: 'view', show: () => her.standing && !her.errand || her.perched },
    knit: { ask: '这件针织衫是新买的？', line: 'knit1', more: [
      { ask: '挺适合你的', line: 'knit2' },
      { ask: '在哪儿打工？', line: 'knit3' },
    ] },
    food: { ask: '晚饭想吃什么？', line: 'food1', more: [
      { ask: '青椒还是要吃的', line: 'food2' },
      { ask: '那你来做？', line: 'food3' },
    ] },
    door403: { ask: '昨晚你看见什么了吗？', line: 'door403', show: () => target.night > .5 },
    visit: { ask: '今天怎么有空过来？', line: 'visit1', more: [
      { ask: '随时都可以来', line: 'visit2' },
      { ask: '下次先发个消息', line: 'visit3' },
    ] },
  }
  const bye: Choice = { ask: '没什么，你忙吧', line: 'bye' }
  const asked = new Map<Choice, number>()
  let on = false, offered: Choice[] = [], turn = 0, shown = '', linger = 0, aimed: Line | null = null

  // まだ聞いていない話題を先に、次は聞いてから時間の経った順に三つ
  const hidden = new Set<string>(), first: Choice[] = []
  const root = () => [...first.filter(t => !t.show || t.show()), ...Object.entries(topics).filter(([k, t]) => !hidden.has(k) && (!t.show || t.show())).map(([, t]) => t).sort((a, b) => (asked.get(a) ?? 0) - (asked.get(b) ?? 0))].slice(0, 3).concat(bye)
  const offer = (next: Choice[]) => {
    offered = next
    list.replaceChildren(...next.map((c, i) => {
      const li = document.createElement('li'), button = document.createElement('button'), key = document.createElement('kbd')
      key.textContent = String(i + 1)
      button.append(key, c.ask)
      button.addEventListener('click', () => pick(i))
      li.append(button)
      return li
    }))
  }
  const say = (id: Line, look?: T.Vector3) => {
    her.speak(id, look)
    aimed = id
  }
  const pick = (i: number) => {
    const c = offered[i]
    if (!c) return
    const was = offered
    asked.set(c, ++turn)
    c.act?.()
    if (!c.line) {
      if (c.more) offer(c.more)
      else if (offered === was) close()
      return
    }
    say(c.line, c.line === 'view' ? view : undefined)
    if (c === bye) return close()
    offer(c.more ?? root())
  }
  const close = () => {
    on = false
    reach = 3.4
    offer([])
  }
  // 録音の無い言葉。字幕だけを出し、選択肢があれば続けて並べる。reach は声の届く距離
  let told: { text: string, until: number } | null = null, reach = 3.4
  const tell = (text: string, choices: Choice[] = [], far = 3.4, seconds = 1.8 + text.length * .17) => {
    told = { text, until: clock + seconds }
    pending = null
    if (!choices.length) return
    on = true
    reach = far
    offer(choices)
  }

  // 同じ反応は間を空ける
  const spent = new Map<string, number>()
  let clock = 0, quiet = 0, away = 0, here = false, met = false, chatter = 70, dim = false, film = 0
  let pending: { id: Line, look?: T.Vector3, at: number, act?: () => void } | null = null
  const react = (id: Line, { rest = 150, wait = .6, look, act }: { rest?: number, wait?: number, look?: T.Vector3, act?: () => void } = {}) => {
    if (clock < (spent.get(id) ?? 0)) return
    spent.set(id, clock + rest)
    pending = { id, look, at: clock + wait, act }
  }
  const was = { night: target.night, entry: target.entry, door: target.door, sky: weather.chosen, event: show.now, playing: false, held: false }
  const to = new T.Vector3(), ahead = new T.Vector3()
  const facing = (camera: T.Camera) => {
    to.subVectors(her.face, camera.position)
    const far = to.length()
    return far < 3.4 && to.normalize().dot(camera.getWorldDirection(ahead)) > .86
  }

  function notice(place: Place) {
    const inside = place === 'room', gone = clock - away
    if (inside && !here) {
      if (!met) react('hello1', { wait: 1.6, act: her.wave })
      else if (gone > 20) react('hello2', { rest: 60, wait: .8, act: her.wave })
      met = true
    }
    if (!inside && here) away = clock
    here = inside
    const bright = target.ceiling + target.lamp > 0, night = target.night > .5
    const now = { night: target.night, entry: target.entry, door: target.door, sky: weather.chosen, event: show.now, playing: sound.player.playing, held: own.held }
    if (inside) {
      if (now.entry && !was.entry && !her.errand && met && clock > 20) react('leave', { rest: 240, act: her.wave })
      if (now.night && !was.night) react('night', { wait: 1.6 })
      if (night && !bright && !dim && her.reading) react('dark', { rest: 60, wait: 1.2 })
      if (bright && dim && spent.has('dark')) react('light', { rest: 60 })
      if (now.door && !was.door && !her.errand && weather.chosen === 'clear' && !show.now) react('breeze', { wait: 1.8 })
      if (now.sky !== was.sky) {
        if (now.sky === 'snow') react('snow', { wait: 3, look: view })
        if (now.sky === 'rain' || now.sky === 'storm') react('rain', { wait: 3, look: view })
      }
      if (now.event && now.event !== was.event) react(omens[now.event], { rest: 90, wait: 7, look: view })
      if (now.playing && !was.playing) react('music', { wait: 4 })
    }
    dim = night && !bright
    Object.assign(was, now)
  }

  return {
    // 第一夜の間は、出来事への反応もひとりごとも止める
    quiet: false,
    get on() { return on },
    // 筋書きのある一日のための口。hidden は出さない話題、first は先に並べる話題
    hidden, first, tell,
    get offered() { return offered.map(c => c.ask) },
    open(topic?: string) {
      on = true
      pending = null
      if (!topic) {
        say('ask')
        return offer(root())
      }
      offered = [topics[topic]]
      pick(0)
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
    // 妹に向けてシャッターを切った
    snap(camera: T.Camera) {
      if (here && facing(camera)) react('shot', { rest: 40, wait: .9 })
    },
    update(dt: number, camera: T.Camera, started: boolean, place: Place, desk: boolean) {
      clock += dt
      if (started && !this.quiet) notice(place)
      // ほかの階に居る間は声も字幕も届かない
      const far = storey.floor === 4 ? camera.position.distanceTo(her.face) : 99, taking = own.held && here && facing(camera)
      her.pose(taking)
      film = taking ? film + dt : 0
      if (film > .5 && film - dt <= .5) react('pose', { rest: 120, wait: .1 })
      if (on && (far > reach || place !== her.place || desk || her.busy)) close()
      if (pending) {
        const { id, at, look, act } = pending
        if (clock > at + 12 || !here || her.place !== 'room') pending = null
        else if (clock > at && !on && !told && !her.line && !her.busy) {
          pending = null
          say(id, look)
          act?.()
        }
      }
      // 静かな時のひとりごと
      quiet = her.line || told || on || !here || !started || this.quiet ? 0 : quiet + dt
      if (quiet > chatter && her.reading) {
        chatter = 80 + Math.random() * 90
        const all: Line[] = ['idle1', 'idle2', 'idle3', 'idle4'], fresh = all.filter(id => id !== aimed)
        say(fresh[Math.floor(Math.random() * fresh.length)])
      }

      camera.worldToLocal(to.copy(her.face))
      const same = place === her.place, through = her.hidden ? .3 : place === 'bath' || her.place === 'bath' ? live.privy.value : live.entry.value
      sound.mouth(to, far > 50 ? 0 : desk ? .7 : same ? 1 : .12 + Math.min(1, through) * .45)
      if (told && (clock > told.until || her.line)) told = null
      linger = (her.line || told) && far < 8 ? 1 : Math.max(0, linger - dt)
      const text = far < 8 && her.line ? `“${lines[her.line]}”` : far < 8 && told ? `“${told.text}”` : linger ? shown : ''
      if (text !== shown) words.textContent = shown = text
      box.classList.toggle('on', (on || !!text) && !desk)
    },
  }
}
export type Talk = ReturnType<typeof talk>

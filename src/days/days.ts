// 「妹妹今天有点不一样」。昼と夜をつなぎ、電気や息や足音を毎フレーム進める
import * as T from 'three'
import { door, room, where, type Place } from '../layout'
import { storey } from '../lift'
import { rattling } from '../night/doors'
import { dread } from '../night/dread'
import { hunter, type Refuge } from '../night/hunter'
import lines from '../night/lines.json'
import { navigation } from '../night/nav'
import type { House } from '../night/night'
import { page } from '../night/page'
import { flat } from '../night/paper'
import { prints } from '../night/prints'
import { shading } from '../night/shade'
import { thing } from '../night/thing'
import { tracks } from '../night/tracks'
import { loadPainter } from '../painter'
import { moving } from '../parts'
import { loadReader } from '../reader'
import { live, shine, target, torch } from '../state'
import { hour } from '../timing'
import { daytime, type Daytime } from './day'
import { doorstep } from './door'
import type { Act, End, Kit, Wait } from './kit'
import { diary } from './memory'

const { clamp, damp, lerp, smoothstep } = T.MathUtils
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
export const again = 'my-room.days'
// 15:00 から 21:00 まで五分
const noon = 15 * 60, dusk = 21 * 60, lead = '白天和妹妹一起过。到了晚上，门里门外会各有一个她。\n'

export function days(h: House) {
  const { camera, model, sound, walk, use, her, own, film } = h
  let gentle = false
  const { jolt, shudder } = rattling(model, () => gentle)
  const ui = page(), noise = dread(sound, camera, () => gentle, jolt), wet = tracks()
  h.scene.add(wet.group)
  const seed = +(new URLSearchParams(location.search).get('seed') ?? NaN)
  // 検査用。番号ごとに同じ一日になる
  const fixed = (n: number) => () => {
    n = n + 0x6d2b79f5 | 0
    let t = Math.imul(n ^ n >>> 15, 1 | n)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  const random = Number.isNaN(seed) ? Math.random : fixed(seed), book = diary(random)
  let on = false, clock = 0, haste = 1, place: Place = 'room', ending: End | null = null, refuge: Refuge | null = null
  let dip = 0, shown = 1, lit = false, tear = 0, holding = false, lungs = 1, tired = 0, ended = false
  const acts: { act: Act, wait: Wait | null }[] = [], tmp = V(0, 0, 0), swing = V(0, 0, -1)
  const wrap = new T.Group(), letter = moving(wrap, -2.72, .012, door.z + .05)
  letter.rotation.y = .35
  flat(letter, '#4a1512', .21)
  const cast = shading(h.lift)

  const k: Kit = {
    h, ui, noise, diary: book, it: null!, foe: null!, lab: null!, eye: V(0, 0, 0), ahead: V(0, 0, -1),
    get place() { return place }, get clock() { return clock },
    phase: 'day', minutes: noon, pace: 1.2, mains: 1, quake: 0, view: null, indoors: false, random,
    run: act => void acts.push({ act, wait: null }),
    // 今進めている場面だけを残す
    clear: () => void acts.splice(0, acts.length, ...acts.filter(a => a.wait === null)),
    pause(s) {
      const end = clock + s
      return () => clock >= end
    },
    near: (p, far, dot = .8) => k.eye.distanceTo(p) < far && tmp.copy(p).sub(k.eye).normalize().dot(k.ahead) > dot,
    drop(s) {
      dip = Math.max(dip, gentle ? s * 1.6 : s)
      k.foe.dazzle(s)
    },
    flicker(times) {
      if (gentle) return k.drop(.5)
      for (let i = 0; i < times; i++) setTimeout(() => {
        k.drop(.05 + Math.random() * .07)
        noise.buzz(1)
      }, i * 130 + Math.random() * 60)
    },
    murmur: (at, muffled = 0) => void noise.voice('ask', at.clone(), { cut: .36, gain: 1.1, muffled }),
    says(key, at, { quiet = false, ...how } = {}) {
      void noise.voice('night/' + key, at, how).then(long => quiet || ui.say(`“${lines[key]}”`, Math.max(2.2, (long || 3) + .7)))
    },
    finish,
  }
  let day: Daytime
  const night = doorstep(k, letter)

  const ready = (async () => {
    const [sister, painter] = await Promise.all([loadReader(h.look), loadPainter()])
    const it = k.it = thing({ sister, painter })
    h.holder.add(it.group)
    it.group.visible = false
    k.lab = prints(h.renderer, h.scene, it)
    k.foe = hunter(it, navigation(), noise, camera, {
      caught: () => k.run(seize()),
      surge: () => {
        k.drop(.75)
        noise.power(false)
      },
      latch: open => sound.latch(open),
      tread: () => {
        const side = it.side, crawl = it.stance === 'crawl', put = (x: number, z: number) => [it.at.x + x * Math.cos(it.facing) + z * Math.sin(it.facing), it.at.z - x * Math.sin(it.facing) + z * Math.cos(it.facing)] as const
        wet.lay(...put(side * (crawl ? .3 : .1), crawl ? .3 : 0), it.facing, side)
        if (crawl) wet.lay(...put(-side * .28, -.62), it.facing, -side, { hand: true })
      },
      left: () => {},
      siege: () => false,
    })
    h.dress(wrap, 'room')
    h.groups.home.add(wrap)
    await film.prepare(wrap, true)
    letter.visible = false
    it.wear('sister', 1)
    await film.prepare(it.group, true)
    it.group.visible = false
    k.lab.you.visible = wet.group.visible = true
    await film.prepare(k.lab.you, true)
    await film.prepare(wet.group, true)
    k.lab.you.visible = wet.group.visible = false
    await h.settled()
  })()

  // 昼から夜へ。暗転の間に、部屋を夜の支度に替える
  function* nightfall(quick = false): Act {
    ui.dark(true, 1.6)
    yield k.pause(2)
    day.close()
    h.chat.close()
    if (walk.seat) h.stand()
    if (own.held) own.carry()
    if (storey.floor !== 4) h.relay()
    if (sound.player.playing) sound.pause()
    h.chat.quiet = h.visit.quiet = true
    Object.assign(target, { night: 1, lamp: 1, ceiling: 0, curtain: 0, door: 0, entry: 0, privy: 0, stall: 0, tap: 0, shower: 0, sink: 0, stove: 0, oven: 0, fridge: 0, freezer: 0, gateA: 0, gateW: 0, gateD: 0, tv: 0, radio: 0, bath: 1 })
    h.weather.choose('rain')
    k.minutes = 22 * 60
    k.pace = .55
    k.phase = 'dusk'
    k.indoors = true
    ui.start('守则')
    walk.view(-.6, .35, -1.2, -.05)
    yield k.pause(2.4)
    ui.dark(false, 2.4)
    yield* night.evening(quick)
  }
  function* life(): Act {
    k.run(day.script())
    // 呼ばれた用事が片付くまで、日は暮れない
    yield () => k.minutes >= dusk - 1 && day.settled && !h.chat.on && !her.line && storey.floor === 4 && !h.lift.inside || k.minutes >= dusk + 60 && day.settled
    k.clear()
    yield* nightfall()
  }

  function* seize(): Act {
    if (k.phase === 'over') return
    k.phase = 'over'
    k.clear()
    ui.fold()
    ui.cancel()
    ui.task('')
    const { it, foe, eye, ahead } = k
    if (walk.seat) h.stand()
    walk.still = true
    foe.puppet()
    const to = V(it.at.x - eye.x, 0, it.at.z - eye.z)
    if (to.length() > 1.6 || to.length() < .05) to.copy(ahead).setY(0)
    to.normalize()
    it.at.set(eye.x + to.x * .66, 0, eye.z + to.z * .66)
    it.facing = Math.atan2(to.x, to.z)
    it.wear('sister', 1)
    it.pose('reach', true)
    it.mouth(1.3, 1.25)
    it.group.visible = true
    walk.lure = it.face
    noise.sting(1)
    tear = 1
    k.quake = 1.4
    for (const end = clock + .95; clock < end;) {
      it.look(camera.position, (Math.random() - .5) * 1.6)
      it.at.addScaledVector(to, -.012)
      it.update(.2, false, true)
      yield k.pause(.045)
    }
    ui.dark(true, .04)
    foe.gone()
    walk.lure = null
    yield k.pause(1)
    k.says('sister/found', eye.clone().addScaledVector(ahead.clone().setY(0).normalize(), -.4), { rate: .94, gain: .9 })
    yield k.pause(3)
    yield* finish('taken')
  }

  // 結末に添える一枚。右の時だけ、妹が一人で写る
  const epilogue = async (kind: End) => {
    const { it, lab } = k, lone = kind === 'right', groups = [h.groups.home, h.groups.hall], was = groups.map(g => g.visible)
    const from = V(-1.9, 1.7, 1.5), to = V(1.5, .75, -1.1)
    const shot = await lab.shoot(from, to, 58, () => {
      const seen = it.group.visible, all = h.holder.visible, beam = torch.on.value, mine = her.group.visible
      groups.forEach(g => g.visible = true)
      h.holder.visible = true
      her.group.visible = kind === 'right' || kind === 'taken'
      it.group.visible = kind === 'wrong' || kind === 'none'
      if (!lone) {
        torch.on.value = .3
        torch.at.value.copy(from)
        torch.to.value.copy(to).sub(from).normalize()
        lab.place(1.75, .3, -.35)
      }
      if (it.group.visible) {
        it.wear('sister', 1)
        it.at.set(1.3, 0, .15)
        it.facing = Math.atan2(it.at.x - from.x, it.at.z - from.z)
        it.pose('stand', true)
        it.look(from, .35)
        it.mouth(1.1, .3)
        it.light({ x: .0015, y: .0015, z: .0015 }, from, { x: .012, y: .012, z: .012 })
        it.update(0, false, true)
      }
      return () => {
        it.group.visible = seen
        h.holder.visible = all
        her.group.visible = mine
        torch.on.value = beam
        groups.forEach((g, i) => g.visible = was[i])
      }
    }, lone ? .42 : .3)
    return lone ? shot : lab.burn(shot)
  }
  function* finish(kind: End): Act {
    k.phase = 'over'
    ui.task('')
    ui.dark(true, .5)
    yield k.pause(1)
    k.foe.gone()
    // 撮る時の部屋は、灯りの点いた普段の夜か、朝
    k.mains = 1
    if (kind !== 'none') her.hide(false)
    let picture: HTMLCanvasElement | null = null, taken = false
    void epilogue(kind).then(p => picture = p, e => console.error(e)).finally(() => taken = true)
    const late = k.pause(4)
    yield () => taken || late()
    ending = kind
    if (document.pointerLockElement) document.exitPointerLock()
    ui.end({ right: '天亮了', wrong: '留错了人', none: '天亮之前', taken: '你被换掉了' }[kind], {
      right: '早上，妹妹坐在床上看书，问你昨晚在跟谁说话。\n门外的地上只有一摊水。',
      wrong: '门外后来再也没有声音。\n屋里那个又翻了一页书。它翻得很慢，因为它不识字。',
      none: '你没有选。门自己开了，它们都进来了。',
      taken: '早上，“你”给妹妹热了一杯牛奶。\n她觉得有点奇怪：你从来不会忘了关门。',
    }[kind], [`真正的妹妹在${book.real === 'inside' ? '屋里' : '门外'}。`, ...book.notes], picture, () => {
      try { sessionStorage.setItem(again, 'again') } catch { /* 手で選び直せばよい */ }
      location.reload()
    }, () => location.reload())
    ended = true
  }

  return {
    ready, ui,
    get on() { return on },
    get screening() { return false },
    get ending() { return ending },
    get state() { return { phase: k.phase, minutes: k.minutes, clock, place, refuge, ending, ended, foe: k.foe?.mode, real: book.real, events: book.events, replies: book.replies, settled: day?.settled, echoed: day?.echoed, view: !!k.view, ...night.state } },
    // 検査用。時間を早め、場面を飛ばす
    get tools() { return { k, day, night, noise, book, acts, set haste(n: number) { haste = n }, dusk(quick = false) { acts.length = 0; k.run(nightfall(quick)) } } },
    warn(back: () => void) {
      ui.warn(ready, g => {
        walk.calm = gentle = g
        this.start()
      }, back, '妹妹今天有点不一样', lead)
    },
    start() {
      on = true
      h.begin()
      h.show.idle = h.life.still = true
      h.show.stop()
      Object.assign(target, { night: 0, lamp: 0, ceiling: 0, fairy: 1, curtain: 0, door: 0, entry: 0, privy: 0 })
      h.weather.choose('clear')
      hour.now = () => new Date(2026, 0, 1, 0, 0, k.minutes * 60)
      day = daytime(k)
      use.spots.push(...day.spots, ...night.spots)
      use.allow = s => {
        if (day.spots.includes(s) || night.spots.includes(s)) return true
        if (k.phase === 'day') return s.tag !== 'pc'
        // 夜は 402 の中だけ
        return !k.view && !ui.busy && !night.state.decided && !['pc', 'entry', 'sister', 'painter', 'camera', 'bell', 'lift', 'up', 'down', 'floor', 'roof', '403', 'atelier', 'washitsu', 'darkroom', 'easel'].includes(s.tag ?? '')
          || k.phase === 'chase' && s.tag === 'privy'
      }
      if (day.postcards.length) for (const m of day.postcards) h.dress(m.parent as T.Group, 'room')
      walk.view(-2.5, door.z, -Math.PI / 2, -.05)
      ui.dark(true, 0)
      setTimeout(() => ui.dark(false, 2.4), 60)
      h.capture()
      k.run(life())
      void noise.fetch(['ask', ...Object.keys(lines).filter(l => l.startsWith('sister/')).map(l => 'night/' + l)])
    },
    key(code: string) {
      if (!on || ending) return on
      if (ui.key(code)) return true
      if (k.phase === 'day') {
        if (code === 'KeyE' && own.held && !use.current && !walk.seat && !h.chat.on) day.snap()
        return ['KeyT', 'KeyR', 'KeyG'].includes(code)
      }
      if (code === 'Tab') {
        night.reread()
        return true
      }
      if (code === 'KeyF') {
        lit = !lit
        noise.click()
        return true
      }
      if (code === 'Space') {
        if (lungs > .15) holding = true
        return true
      }
      return !!k.view || k.phase === 'over' || ['KeyT', 'KeyR', 'KeyG', 'KeyZ'].includes(code)
    },
    click() {
      if (!on || ending) return on
      return ui.fold()
    },
    release(code: string) {
      if (code !== 'Space' || !holding) return
      holding = false
      if (lungs < .3) noise.gasp()
    },
    expose() {},
    // 追ってくる間、妹はそれを目で追う
    notice(who: 'sister' | 'painter') {
      const { it, foe } = k
      if (!on || who !== 'sister' || k.phase !== 'chase' || !it.group.visible || where(it.at.x, it.at.z) !== her.place) return null
      return tmp.copy(it.face).sub(her.face).setLength(Math.min(1.3, her.face.distanceTo(it.face))).add(her.face)
    },
    look(dt: number) {
      if (!on) return
      if (k.view) {
        camera.position.copy(k.view.eye)
        camera.rotation.set(k.view.pitch + Math.sin(clock * .7) * .004, k.view.yaw, 0, 'YXZ')
        const fov = k.view.fov ?? 62
        if (camera.fov !== fov) {
          camera.fov = fov
          camera.updateProjectionMatrix()
        }
      }
      shudder(dt)
      k.quake = damp(k.quake, 0, 4.5, dt)
      if (k.quake > .01) {
        const q = k.quake * (gentle ? .35 : 1)
        camera.rotateZ(Math.sin(clock * 61) * .018 * q)
        camera.rotateX(Math.sin(clock * 47 + 1) * .014 * q)
        camera.position.x += Math.sin(clock * 53) * .012 * q
      }
      camera.updateMatrixWorld()
    },
    update(dt: number, visible: (place: Place) => boolean) {
      if (!on) return
      const { it, foe, eye } = k, step = dt * haste
      clock += step
      eye.copy(camera.position)
      camera.getWorldDirection(k.ahead)
      place = storey.floor > 4 ? 'roof' : where(eye.x, eye.z)
      if (!ending && !ui.reading && k.phase !== 'over') {
        k.minutes += step * k.pace
        // 決まった話が済むまでは、暮れる手前で待つ
        if (k.phase === 'day' && !day.settled) k.minutes = Math.min(k.minutes, dusk - 2)
        if (k.phase === 'dusk') k.minutes = Math.min(k.minutes, 23 * 60)
        if (k.phase === 'door' || k.phase === 'chase') k.minutes = Math.min(29 * 60 - 1, Math.max(k.minutes, 23 * 60 + night.state.passed * 1.4))
      }
      if (k.phase === 'day') {
        day.update(step)
        // 日が落ちたら、妹が居るうちに灯りを点ける
        if (k.minutes > 18.6 * 60 && !target.night) target.night = target.lamp = 1
      }
      if (k.indoors && !k.view && k.phase !== 'chase' && k.phase !== 'over') walk.pos.x = Math.max(walk.pos.x, night.west)
      refuge = place === 'bath' && storey.floor === 4 && live.privy.value < .2 && !target.privy ? 'bath' : null

      for (const a of [...acts]) {
        if (!acts.includes(a) || a.wait && !a.wait()) continue
        a.wait = null
        const r = a.act.next()
        if (!r.done) a.wait = r.value
        else if (acts.includes(a)) acts.splice(acts.indexOf(a), 1)
      }
      const h24 = Math.floor(k.minutes / 60) % 24, m = Math.floor(k.minutes % 60 / 5) * 5
      ui.clock(ending ? '' : `${h24}:${String(m).padStart(2, '0')}`)
      if (k.phase === 'day') return

      const loud = walk.loud
      tired = damp(tired, loud > .75 ? 1 : 0, loud > .75 ? .35 : .22, dt)
      if (holding) {
        lungs = Math.max(0, lungs - dt / (9 - tired * 3))
        if (!lungs) {
          holding = false
          noise.gasp()
        }
      } else lungs = Math.min(1, lungs + dt / 6)
      ui.lungs(lungs, holding || lungs < .98)
      document.body.classList.toggle('hiding', !!refuge && k.phase === 'chase')

      if (k.phase !== 'over') foe.update(dt, { at: eye, loud, hidden: refuge, holding, floor: storey.floor })
      if (it.group.visible) cast(it)
      wet.update(step, storey.floor === 4)
      h.holder.visible = it.group.visible && visible(where(it.at.x, it.at.z))
      const far = it.group.visible ? it.at.distanceTo(tmp.copy(eye).setY(0)) : 99, hunting = foe.active && foe.mode !== 'puppet', close = hunting ? clamp(1.15 - far / 6.5, 0, 1) : 0
      if (close > .35 && Math.random() < dt * (gentle ? .4 : 2.2) * close) k.drop(.05 + Math.random() * .08)

      dip = Math.max(0, dip - dt)
      const want = dip > 0 ? 0 : k.mains, was = shown
      shown = gentle || want > .5 && shown > .5 ? damp(shown, want, 7, dt) : want
      if (Math.abs(shown - want) < .01) shown = want
      if (shown !== was) {
        shine.power.value = shown
        h.relight()
      }
      swing.lerp(tmp.copy(k.ahead), 1 - Math.exp(-11 * dt)).normalize()
      torch.at.value.copy(eye).add(tmp.set(.12, -.13, 0).applyQuaternion(camera.quaternion))
      torch.to.value.copy(swing)
      torch.on.value = damp(torch.on.value, lit && !k.view ? .92 + Math.sin(clock * 31) * .02 : 0, 26, dt)

      const strain = k.phase === 'door' ? .1 + clamp(night.state.passed / 240, 0, 1) * .3 : 0
      const level = clamp(.1 + strain + (hunting ? .3 : 0) + close * .6, 0, 1)
      noise.update(dt, { level: ending ? 0 : level, close, breath: clamp(.06 + strain + tired * .8 + (hunting ? .3 : 0) + (lungs < .4 ? .4 : 0), 0, 1), holding, at: hunting && it.group.visible && !foe.watched ? it.face : null, muffled: hunting ? foe.muffled(eye) : 0 })
      tear = Math.max(0, tear - dt * 1.3)
      film.tear.value = tear * (gentle ? .3 : 1)
      film.fear.value = damp(film.fear.value, clamp(.25 + level * .6, 0, 1), 2, dt)
    },
    bright(aim: number) {
      if (!on || k.phase === 'day') return aim
      return lerp(torch.on.value > .3 ? 2.1 : 3.2, aim * .78, smoothstep(shine.power.value, 0, 1))
    },
  }
}
export type Days = ReturnType<typeof days>

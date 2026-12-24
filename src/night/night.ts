// 第一夜。時間を進め、場面の順番を決め、普段の部屋に「それ」を放つ
import * as T from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import type { Chores } from '../chores'
import type { Daily } from '../daily'
import type { Spectacle } from '../events'
import { ceilingLamp, deskLamp, door, elevator, hall, hallLamps, mirror as looking, privy, room, screen as monitor, tube, units, where, type Place, type UnitName } from '../layout'
import type { Interactions, Spot } from '../interact'
import { storey, type LiftControl } from '../lift'
import type { buildModel } from '../model'
import { lurk, type Residents } from '../neighbours'
import type { optics } from '../optics'
import { loadPainter, type Painter } from '../painter'
import { at, box, label, mesh, moving, paint, rod, slab } from '../parts'
import { ghost, rolls } from '../pictures'
import { loadReader, type Reader } from '../reader'
import type { Sound } from '../sound'
import { live, shine, target, torch } from '../state'
import type { Studio } from '../studio'
import type { Talk } from '../talk'
import type { Seat, walker } from '../walk'
import { hour } from '../timing'
import type { Climate } from '../weather'
import { asks, dossier, names, other, type Fact, type Who } from './case'
import { dread } from './dread'
import { hunter, type Refuge } from './hunter'
import { rattling } from './doors'
import { navigation } from './nav'
import { page } from './page'
import lines from './lines.json'
import { flat } from './paper'
import { prints } from './prints'
import { shading } from './shade'
import { thing } from './thing'
import { tracks } from './tracks'

type Said = keyof typeof lines

export type House = {
  renderer: WebGPURenderer, scene: T.Scene, camera: T.PerspectiveCamera, model: ReturnType<typeof buildModel>, sound: Sound, walk: ReturnType<typeof walker>, use: Interactions, lift: LiftControl
  her: Reader, host: Painter, chat: Talk, visit: Studio, own: Chores, next: Residents, show: Spectacle, life: Daily, weather: Climate, film: ReturnType<typeof optics>, look: string, holder: T.Group
  // 机の上のモニター。capture で普段の画面に戻る
  screen: { texture: T.CanvasTexture, capture(): Promise<void> }
  groups: Record<'home' | 'hall', T.Group> & Record<UnitName, T.Group>
  // 電気の強さが変わった時に、間接光と影を引き直す
  relight(): void
  // 廊下や浴室の支度が済んだ時
  settled(): Promise<void>
  say(text: string): void
  relay(): void, begin(): void, climb(dir: number): void
  dress(group: T.Group, kind: 'room' | 'hall' | UnitName): void
  sit(seat: Seat): void, stand(): void, capture(): void
}
type Wait = () => boolean
type Act = Generator<Wait, void, void>
type Shot = { who: Who, source: Promise<HTMLCanvasElement>, face: { x: number, y: number, r: number } }

const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const { clamp, damp, lerp, smoothstep } = T.MathUtils
const store = 'my-room.night'
const den: Seat = { eye: V(-6.86, .27, -2.4), yaw: -Math.PI / 2, pitch: .3, fov: 74, exit: [-6.7, -2.4] }
const doorAt = V(-3.2, 1.2, door.z), breakerAt = V(hall.x0 + .07, 1.42, -3.55), lens = V(-3.31, 1.5, door.z), empty = V(hall.x1 - .02, 1.5, 4), feedEye = V(2.72, 2.2, -1.95), feedAim = V(-1.3, .75, 1)
// 1 秒で進む分。23:00 から 5:00 まで、およそ 12 分
const pace = .5, dusk = 23 * 60, dawn = 29 * 60

export function nightfall(h: House) {
  const { camera, model, sound, walk, use, lift, her, host, own, next, film } = h
  let gentle = false
  const ui = page(), noise = dread(sound, camera, () => gentle, (at, lag, kick, turn) => jolt(at, lag, kick, turn)), saved = (() => {
    try { return JSON.parse(localStorage.getItem(store) ?? '{}') as { hide?: Refuge, runs?: number, taken?: number } } catch { return {} }
  })()
  const keep = (part: Partial<typeof saved>) => {
    Object.assign(saved, part)
    try { localStorage.setItem(store, JSON.stringify(saved)) } catch { /* 覚えられなくても遊べる */ }
  }
  const seed = +(new URLSearchParams(location.search).get('seed') ?? NaN)
  // 検査用。番号ごとに同じ夜になる
  const fixed = (n: number) => () => {
    n = n + 0x6d2b79f5 | 0
    let t = Math.imul(n ^ n >>> 15, 1 | n)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  const file = dossier(Number.isNaN(seed) ? Math.random : fixed(seed))

  const wet = tracks()
  h.scene.add(wet.group)
  let it: ReturnType<typeof thing>, nav: ReturnType<typeof navigation>, lab: ReturnType<typeof prints>, foe: ReturnType<typeof hunter>
  let on = false, over = false, clock = 0, minutes = dusk, place: Place = 'room', refuge: Refuge | null = null, caught = 0
  const acts: { act: Act, wait: Wait | null, aside: boolean }[] = [], done = new Set<string>(), eye = V(0, 0, 0), ahead = V(0, 0, 0), tmp = V(0, 0, 0)
  // aside は、部屋を出ても続きを待っている場面。待つ間も、ほかの出来事は起きる
  const run = (act: Act, aside = false) => acts.push({ act, wait: null, aside })
  const pause = (s: number): Wait => {
    const end = clock + s
    return () => clock >= end
  }
  const near = (p: T.Vector3, far: number, dot = .8) => eye.distanceTo(p) < far && tmp.copy(p).sub(eye).normalize().dot(ahead) > dot

  // 電気。mains は元栓、dip は一瞬の落ち込み
  let mains = 1, dip = 0, shown = 1, lit = false, dead = 0, view: { eye: T.Vector3, yaw: number, pitch: number, fov?: number } | null = null
  let lastHunt = 0, holding = false, lungs = 1, tired = 0, busy = '', pending = 0, knocker = false, jam = false, tv = 0, tear = 0, quake = 0, siege = false, rest = 0, coming = false, alarm = 0, lull = 0, scare = false, news = 0, called = 0, lungsHint = 0, tenant = false, screening = false, shown10 = 0, bounce = 0
  let shots: Shot[] = [], behind: Promise<HTMLCanvasElement> | null = null, waiting = false, tray: 'empty' | 'wet' | 'ready' = 'empty', held: { image: HTMLCanvasElement, fact: Fact | null } | null = null, film3 = 3
  const drop = (s: number) => {
    dip = Math.max(dip, gentle ? s * 1.6 : s)
    foe.dazzle(s)
  }
  const { jolt, shudder } = rattling(model, () => gentle)
  const flicker = (times: number) => {
    if (gentle) return drop(.5)
    for (let i = 0; i < times; i++) setTimeout(() => {
      drop(.05 + Math.random() * .07)
      noise.buzz(1)
    }, i * 130 + Math.random() * 60)
  }

  // 張り紙と配電盤
  const wrapDoor = new T.Group(), wrap405 = new T.Group(), panel = new T.Group()
  const letter = moving(wrapDoor, -2.72, .012, door.z + .05), original = moving(wrap405, -7.16, .972, -4.42)
  letter.rotation.y = .35
  original.rotation.y = -.2
  flat(letter, '#4a1512', .21)
  flat(original, '#1d1c1a', .19)
  // 開いたままの配電盤。鉄の箱、中蓋、手書きの札、並んだ遮断器
  const [bx, by, bz] = [hall.x0, 1.42, -3.55], steel = paint(0x9b9e97, .42, .55), black = paint(0x17171a, .38, .1), ivory = paint(0xcfcabb, .55, 0), brass = paint(0x9a7a3c, .35, .8)
  for (const s of [-1, 1]) {
    slab(panel, steel, bx + .055, by, bz + s * .222, .11, .64, .012, .004)
    slab(panel, steel, bx + .055, by + s * .314, bz, .11, .012, .452, .004)
  }
  box(panel, steel, bx + .006, by, bz, .008, .63, .444)
  slab(panel, ivory, bx + .062, by, bz, .006, .6, .42, .002)
  for (const y of [-.28, .28]) for (const z of [-.19, .19]) {
    const m = mesh(panel, new T.CylinderGeometry(.006, .006, .005, 12), brass, bx + .067, by + y, bz + z)
    m.rotation.z = Math.PI / 2
  }
  const plate = (g: T.Object3D, w: number, h: number, x: number, y: number, z: number, draw: (c: CanvasRenderingContext2D) => void, turn = Math.PI / 2) => {
    const m = label(Math.round(w * 2000), Math.round(h * 2000), draw)
    m.roughness = .8
    return mesh(g, new T.PlaneGeometry(w, h), m, x, y, z, 0, turn, 0)
  }
  // 分岐は二段。一つだけ、誰も使っていない部屋の札が貼り直してある
  const taped = ['廊下', '階段', '301', '302', '303', '304', '3F 予備', '401', '402', '403', '405', '406']
  taped.forEach((name, n) => {
    const y = by - .035 - Math.floor(n / 6) * .145, z = bz + .16 - n % 6 * .064
    slab(panel, black, bx + .078, y, z, .032, .078, .05, .003)
    box(panel, paint(0x2c2c31, .5, .1), bx + .096, y, z, .004, .034, .026)
    // 403 だけ落ちたまま
    box(panel, ivory, bx + .104, y + (name === '403' ? -.009 : .009), z, .018, .012, .016, 0, 0, name === '403' ? -.45 : .45)
    plate(panel, .05, .02, bx + .0655, y - .068, z, c => {
      c.fillStyle = name === '403' ? '#d9c98f' : '#efece2'
      c.fillRect(0, 0, 100, 40)
      c.fillStyle = name === '403' ? '#7c1d14' : '#2a2a2c'
      c.font = '26px "Hiragino Sans", sans-serif'
      c.textAlign = 'center'
      c.fillText(name, 50, 30, 92)
    })
  })
  slab(panel, black, bx + .084, by + .15, bz, .044, .17, .12, .005)
  box(panel, paint(0x2c2c31, .5, .1), bx + .107, by + .15, bz, .004, .11, .05)
  plate(panel, .1, .024, bx + .0655, by + .252, bz, c => {
    c.fillStyle = '#efece2'
    c.fillRect(0, 0, 200, 48)
    c.fillStyle = '#2a2a2c'
    c.font = '600 28px "Hiragino Sans", sans-serif'
    c.textAlign = 'center'
    c.fillText('主幹 100A', 100, 34)
  })
  for (const [text, y] of [['入', .216], ['切', .084]] as const) plate(panel, .022, .022, bx + .1066, by + y, bz + .042, c => {
    c.fillStyle = '#17171a'
    c.fillRect(0, 0, 44, 44)
    c.fillStyle = text === '入' ? '#d8d4c8' : '#d0493d'
    c.font = '600 32px "Hiragino Sans", sans-serif'
    c.textAlign = 'center'
    c.fillText(text, 22, 34)
  })
  for (const [z, hex] of [[-.13, 0xb3261e], [-.105, 0xd8d6cd], [-.08, 0x1c1c1e]] as const) rod(panel, paint(hex, .5, 0), bx + .074, by + .31, bz + z, bx + .074, by + .19, bz + z, .0055, 10)
  // 総元の取っ手。軸で上下に倒れる
  const handle = moving(panel, bx + .106, by + .15, bz)
  slab(handle, paint(0xb3261e, .35, .1), .024, 0, 0, .05, .024, .034, .005)
  slab(handle, paint(0xb3261e, .35, .1), .046, 0, 0, .012, .032, .05, .005)
  handle.rotation.z = -.75
  // 開いた扉
  const leaf = at(panel, bx + .112, by, bz + .226, 0)
  leaf.rotation.y = -2.55
  slab(leaf, steel, 0, 0, -.222, .01, .63, .44, .004)
  slab(leaf, black, .007, 0, -.41, .012, .07, .022, .003)
  plate(leaf, .2, .13, -.0062, .12, -.22, c => {
    c.fillStyle = '#e6b81f'
    c.fillRect(0, 0, 400, 260)
    c.fillStyle = '#17171a'
    c.fillRect(14, 14, 372, 232)
    c.fillStyle = '#e6b81f'
    c.font = '700 92px "Hiragino Sans", sans-serif'
    c.textAlign = 'center'
    c.fillText('危険', 200, 122)
    c.font = '600 34px "Hiragino Sans", sans-serif'
    c.fillText('関係者以外さわるな', 200, 196, 350)
  }, -Math.PI / 2)
  plate(leaf, .12, .16, -.0062, -.14, -.2, c => {
    c.fillStyle = '#ece6d4'
    c.fillRect(0, 0, 240, 320)
    c.fillStyle = '#33302b'
    c.font = '24px "Hiragino Mincho ProN", serif'
    ;['点検記録', '10/21 異常なし', '11/18 異常なし', '12/02 403 入', '12/03 403 切', '12/04 403 入', '12/05 403 切', '12/06 誰？'].forEach((t, i) => c.fillText(t, 22, 42 + i * 37))
  }, -Math.PI / 2)

  const ready = (async () => {
    const [sister, painter] = await Promise.all([loadReader(h.look), loadPainter()])
    it = thing({ sister, painter })
    h.holder.add(it.group)
    it.group.visible = false
    nav = navigation()
    lab = prints(h.renderer, h.scene, it)
    foe = hunter(it, nav, noise, camera, {
      caught: () => run(seize()),
      surge: () => {
        drop(.75)
        noise.power(false)
      },
      latch: open => sound.latch(open),
      tread: () => {
        // 這う時は、前に手、後ろに足。体の向きに合わせて置く
        const side = it.side, crawl = it.stance === 'crawl', put = (x: number, z: number) => [it.at.x + x * Math.cos(it.facing) + z * Math.sin(it.facing), it.at.z - x * Math.sin(it.facing) + z * Math.cos(it.facing)] as const
        wet.lay(...put(side * (crawl ? .3 : .1), crawl ? .3 : 0), it.facing, side)
        if (crawl) wet.lay(...put(-side * .28, -.62), it.facing, -side, { hand: true })
      },
      left: () => {
        for (let i = 0; i < 6; i++) setTimeout(() => noise.step(V(hall.x0 + .3, -i * .5, 4.1), .6, .8), i * 520)
      },
      // 初めて浴室に追い込んだ時だけの芝居
      siege: () => {
        if (done.has('siege')) return false
        done.add('siege')
        foe.puppet()
        run(besiege())
        return true
      },
    })
    for (const [g, kind, home] of [[wrapDoor, 'room', h.groups.home], [wrap405, 'washitsu', h.groups.washitsu], [panel, 'hall', h.groups.hall]] as const) {
      h.dress(g, kind)
      home.add(g)
      await film.prepare(g, true)
    }
    letter.visible = panel.visible = false
    it.wear('painter', 1)
    await film.prepare(it.group, true)
    it.wear('sister', 1)
    await film.prepare(it.group, true)
    it.group.visible = false
    lab.you.visible = wet.group.visible = true
    await film.prepare(lab.you, true)
    await film.prepare(wet.group, true)
    lab.you.visible = wet.group.visible = false
    await h.settled()
    // 監視画面の描き方を先に一度通しておく。初めて映る時に止まらないように
    await lab.shoot(feedEye, feedAim, 66, () => {
      const parts = [h.groups.home, h.groups.hall, h.holder, it.group], was = parts.map(g => g.visible)
      for (const g of parts) g.visible = true
      lab.place(1, 1, 0)
      return () => parts.forEach((g, n) => g.visible = was[n])
    })
    const map = ghost(), c = (map.image as HTMLCanvasElement)
    await lab.shade(file.shown, c.getContext('2d')!, c.width, c.height)
    map.needsUpdate = true
  })()

  // ---- 話しかける ----
  const interview = (who: Who) => {
    const list = asks[who], left = list.map((q, n) => ({ q, n }))
    const head = who === 'sister' ? her.face : host.face
    if (who === 'painter') host.attend(true)
    busy = who
    const offer = () => ui.choose([...left.map(({ q, n }) => q.ask + (file.asked(who, n) ? '（问过了）' : '')), '没事'], i => {
      const pick = left[i]
      if (!pick) return close()
      const { odd, again, fresh } = file.answer(who, pick.n), [line, text] = odd ? pick.q.wrong : pick.q.right
      minutes += 5
      if (odd) {
        // 口は動かない。声は背中から来る
        const back = eye.clone().addScaledVector(ahead, -.8)
        void noise.voice((who === 'painter' ? 'painter/' : '') + line, back, { rate: .93, gain: 1.5 })
        ui.say(`“${text}”`, 4)
        setTimeout(() => flicker(2), 900)
      } else if (who === 'sister') her.speak(line as Parameters<Reader['speak']>[0])
      else h.visit.say([line as Parameters<Painter['speak']>[0], text])
      if (again) setTimeout(() => ui.say('和刚才一字不差。', 3), 1200)
      if (fresh && [0, 1, 2].every(n => file.asked(who, n))) learn()
      const w = pause(odd ? 2.6 : 1.5)
      run((function* (): Act {
        yield () => w() && !ui.reading
        if (busy === who && !over && !hunted()) offer()
      })())
    })
    const close = () => {
      busy = ''
      if (who === 'painter') host.attend(false)
      ui.cancel()
    }
    if (who === 'sister') her.speak('ask')
    else h.visit.say(['open', '嗯？你说。'])
    offer()
    run((function* (): Act {
      yield () => busy !== who || eye.distanceTo(head) > 3.2 || hunted() || !mains
      if (busy === who) close()
    })())
  }
  // 誰かと話している間は、ほかの声や案内を重ねない
  const talking = () => !!busy || !!her.line || host.speaking
  // 静かな場面の間は、話すことも決めることもできる
  const hunted = () => foe.active && !scare
  // 手がかりを得るたびに、それが来る
  const learn = () => {
    noise.sting(.16)
    // 次の手がかりを急いで見つけても、控えている来襲は先へ延びない
    pending = Math.min(pending > clock ? pending : Infinity, clock + 16 + Math.random() * 12)
    rest = Math.max(rest, clock + 9)
    if (mains && !knocker && !alarm) ui.task(goal())
  }
  const note = (f: Fact) => {
    if (file.add(f) && f.kind !== 'rule') learn()
  }

  // ---- 声 ----
  // 借りた声で話す。字幕は lines.json。quiet は字幕を出さない
  const says = (key: Said, at: T.Vector3 | null, { quiet = false, ...how }: Parameters<typeof noise.voice>[2] & { quiet?: boolean } = {}) => {
    // 声が鳴り始めてから、言い終わるまで字幕を出す
    void noise.voice('night/' + key, at, how).then(long => quiet || ui.say(`“${lines[key]}”`, Math.max(2.2, (long || 3) + .7)))
  }
  const behindEar = (far = .4) => eye.clone().addScaledVector(ahead.clone().setY(0).normalize(), -far)
  // 話している間、それの口を動かす
  function* mouthing(grin: number): Act {
    const least = clock + .6, most = clock + 6
    let jaw = 0
    while (clock < most && (noise.talking || clock < least)) {
      jaw = lerp(jaw, noise.loud, .6)
      it.mouth(grin, .05 + jaw * .75)
      it.update(0, false, true)
      yield pause(.04)
    }
    it.mouth(grin, .05)
    it.update(0, false, true)
  }

  // ---- 触れる物 ----
  const free = () => on && !over && !ui.busy && !view && !siege, calm = () => free() && !hunted() && !busy
  const spots: (Spot & { night?: boolean })[] = [
    { at: V(-2.72, .05, door.z + .05), reach: 1.9, size: .4, show: () => free() && letter.visible, text: () => '捡起门缝里的纸', use: () => {
      sound.paper()
      ui.read('守则', file.posted, '没有署名。纸是湿的。', () => {
        show(letter, false)
        done.add('letter')
      })
    } },
    { at: V(-7.16, .99, -4.42), reach: 1.7, size: .16, show: () => free(), text: () => '看看柜子上的纸', use: () => {
      sound.paper()
      ui.read('守则', file.original, '背面：“门口那张被换过一条。以这张为准。——405”', () => note({ kind: 'rule' }))
    } },
    { at: V(-3.08, 1.5, door.z), reach: 1.4, size: .2, show: () => free() && storey.floor === 4 && !target.entry, text: () => '看猫眼', use: () => run(peek()) },
    { at: empty, reach: 1.5, size: .22, show: () => free() && tenant && storey.floor === 4, text: () => '看 403 的猫眼', use: () => done.add('looked') },
    { at: V(-3.08, .82, door.z), reach: 1.6, size: .24, show: () => calm() && !target.entry && !knocker && (settled() || minutes > dawn - 45), text: () => '挂上门链，决定不给谁开门', use: decide },
    { at: breakerAt, reach: 1.7, size: .34, show: () => free() && storey.floor === 3 && !mains, text: () => '合上电闸', use: () => done.add('breaker') },
    { at: V(hall.x0 + .02, 1.1, 4.1), reach: 2, size: .6, show: () => free() && !mains && storey.floor === 4, text: () => '走楼梯去 3 楼', use: () => h.climb(-1) },
    { at: V(hall.x0 + .02, 1.1, 4.1), reach: 1.7, size: .5, show: () => free() && jam && storey.floor === 3, text: () => '打开楼梯间的门', use: () => {
      sound.rattle()
      ui.say('门从里面被什么顶住了。')
    } },
    { at: her.face, reach: 2, size: .26, tap: true, show: () => calm() && !own.held && !!mains && !her.busy, text: () => '问妹妹', use: () => interview('sister') },
    { at: host.face, reach: 2, size: .28, tap: true, show: () => calm() && !own.held && !!mains, text: () => '问画家', use: () => interview('painter') },
    { at: V(-7.3, .3, -2.4), reach: 1.8, size: .5, show: () => free() && !walk.seat, text: () => '钻到被炉底下', use: () => {
      h.sit(den)
      sound.paper()
    } },
    { at: V(-7.77, .93, .17), reach: 1.7, size: .3, show: () => free() && !!mains && (tray === 'ready' || tray === 'empty' && (!!shots.length || !!behind)), text: () => tray === 'ready' ? '拿起照片' : '冲洗胶卷', use: () => tray === 'ready' ? lift3() : bathe() },
  ]
  const allow = (s: Spot) => {
    if (spots.includes(s)) return true
    if (!free()) return false
    const { tag } = s
    if (tag === 'mains' || tag === 'tv') return !!mains
    if (tag === 'lift') return lift.inside ? ['去 4 楼', '开门', '关门'].includes(s.text()) : storey.floor === 3 && !!mains
    if (tag === 'camera') return film3 > 0 || own.held
    return !['pc', 'sister', 'painter', 'easel', 'print', 'kotatsu', 'bell', 'up', 'down', 'floor', 'roof', '403'].includes(tag ?? '')
  }
  const show = (g: T.Group, v: boolean) => ((g.userData.live ?? g) as T.Object3D).visible = g.visible = v
  const settled = () => file.sources >= 2 && done.has('outage')

  // ---- 写真 ----
  const subject = (): Shot | null => {
    for (const [who, p, at] of [['sister', her.face, her.place], ['painter', host.face, 'atelier']] as const) {
      const far = eye.distanceTo(p)
      if (at !== place || far > 4.4) continue
      lab.aim(eye, tmp.copy(eye).add(ahead), 46)
      const spot = lab.project(p)
      if (!spot) continue
      // 閃光を焚く。懐中電灯の光を撮る間だけ借りる
      const source = lab.shoot(eye, eye.clone().add(ahead), 46, () => {
        const on = torch.on.value
        torch.on.value = .3
        torch.at.value.copy(eye)
        torch.to.value.copy(ahead)
        return () => { torch.on.value = on }
      }, .34)
      return { who, source, face: { ...spot, r: .13 / far / Math.tan(23 * Math.PI / 180) } }
    }
    return null
  }
  const shoot = () => {
    const s = subject()
    if (!s) return ui.say('镜头里没有人。胶卷只剩 ' + film3 + ' 张，别浪费。')
    waiting = true
    film3--
    minutes += 4
    shots.push(s)
    if (film3 === 2 && !behind) {
      // 自分の背中を撮った、撮った覚えのない一枚
      const back = ahead.clone().setY(0).normalize(), from = eye.clone().setY(1.62)
      // 胸から上が写る近さ
      let far = 1.55
      while (far > .9 && !nav.clear([eye.x, eye.z], [eye.x - back.x * far, eye.z - back.z * far], () => false)) far -= .1
      from.addScaledVector(back, -far)
      const side = V(-back.z, 0, back.x)
      behind = lab.shoot(from.addScaledVector(side, .3).setY(1.58), eye.clone().addScaledVector(side, -.12).setY(1.36), 50, () => {
        lab.place(eye.x, eye.z, walk.yaw)
        it.wear(other(s.who), 1)
        it.at.set(eye.x - back.x * .3 - side.x * .3, 0, eye.z - back.z * .3 - side.z * .3)
        it.facing = walk.yaw
        it.pose('stand', true)
        // 体は背を向けたまま、顔だけがこちらを見ている
        it.look(from, .2)
        it.mouth(1)
        it.light({ x: .025, y: .025, z: .025 }, from, { x: .16, y: .16, z: .16 })
        it.update(0, false, true)
        const was = it.group.visible, all = h.holder.visible
        it.group.visible = h.holder.visible = true
        return () => {
          it.group.visible = was
          h.holder.visible = all
        }
      })
    }
  }
  const bathe = () => {
    const extra = behind
    tray = 'wet'
    minutes += 6
    const s = extra ? null : shots.shift()!, frame = (next.frame + 1) % 4
    run((function* (): Act {
      let image: HTMLCanvasElement | null = null
      if (extra) {
        behind = null
        void extra.then(p => image = lab.burn(p))
      } else void s!.source.then(p => image = lab.burn(p, 944, 688, s!.who === file.fake ? { ...s!.face, r: s!.face.r * 344 } : null))
      yield () => !!image
      const map = rolls(), c = (map.image as HTMLCanvasElement).getContext('2d')!
      c.fillStyle = '#e9e7e1'
      c.fillRect(0, frame * 384, 512, 384)
      c.drawImage(image!, 20, frame * 384 + 20, 472, 344)
      map.needsUpdate = true
      next.print()
      ui.say(extra ? '第一张。你拍的时候，屋里很安静。' : '接着冲下一张。')
      // 薬品に浸かっている間、背中で物音がする
      yield pause(3.4)
      if (extra) noise.crack(V(-5.3, 1.4, 1.9), .2, 2)
      yield pause(3)
      if (extra) noise.step(V(-5.4, 0, 1.9), .1, .7)
      yield () => !next.developing
      held = { image: image!, fact: extra ? null : { kind: 'photo', who: s!.who, odd: s!.who === file.fake } }
      tray = 'ready'
      if (extra) done.add('extra')
    })())
  }
  const lift3 = () => {
    const { image, fact } = held!
    tray = 'empty'
    sound.paper()
    if (fact) return ui.photo(image, fact.kind === 'photo' && fact.odd ? '其他地方都很清楚，只有脸在动。' : '拍得很清楚。', () => note(fact))
    // 自分の背中。見終えて振り向くと、戸口に立っている
    it.wear(it.who, .7)
    target.gateD = 1
    foe.floor = 4
    foe.puppet()
    it.group.visible = true
    it.at.set(-5.9, 0, 2.6)
    it.facing = Math.PI / 2
    it.pose('stand', true)
    it.mouth(1)
    it.look(camera.position, .4)
    it.update(0, false, true)
    noise.sting(.3)
    ui.photo(image, '这一张不是你拍的。', () => {
      run((function* (): Act {
        noise.crack(it.face, 0, 4)
        yield () => foe.watched || clock > 1e9
        noise.sting(1, it.face)
        tear = .6
        quake = .6
        yield pause(1.3)
        // 灯りが落ちた間に、戸口から奥の隅へ回り込む。逃げ道は空き、動き出すまで少し間がある
        drop(.6)
        yield pause(.3)
        const [x, z] = place === 'darkroom' && eye.x < -5.9 ? [[-7.9, 2.4], [-7.9, 1.3]].sort((a, b) => Math.hypot(b[0] - eye.x, b[1] - eye.z) - Math.hypot(a[0] - eye.x, a[1] - eye.z))[0] : [-7, 2.3]
        it.at.set(x, 0, z)
        it.facing = Math.atan2(x - eye.x, z - eye.z)
        it.pose('squat', true)
        it.look(camera.position, .8)
        it.update(0, false, true)
        yield pause(.35)
        ui.say('跑。', 1.8)
        for (let i = 0; i < 4; i++) {
          noise.crack(it.face, 0, 3 + i)
          yield pause(.5)
        }
        foe.rush(2, null)
        pending = 0
      })())
      const give = pause(3)
      run((function* (): Act {
        yield give
        if (foe.mode === 'puppet' && !foe.watched) walk.lure = it.face
        yield pause(.7)
        walk.lure = null
      })())
    })
  }

  // ---- 場面 ----
  function* evening(): Act {
    yield pause(1.5)
    void noise.fetch(Object.keys(lines).map(k => 'night/' + k))
    ui.say(saved.hide && saved.runs ? `上一次，你躲在${saved.hide === 'bath' ? '浴室' : '被炉底下'}。它还记得。` : '第一夜。', 4)
    yield pause(5)
    noise.slip(V(-2.9, 0, door.z))
    show(letter, true)
    ui.task('门缝底下塞进来一张纸')
    yield () => done.has('letter')
    ui.task('天亮前弄清楚：妹妹和 401 的画家，谁不是人')
    yield pause(5)
    yield () => !talking()
    ui.say('问话；用书架上的相机拍照，去 406 冲洗；看 405 的电视。两种线索对得上，才算数。', 8)
    yield pause(20)
    const late = pause(75)
    yield () => (place === 'room' && !ui.busy && !walk.seat && !foe.active && !own.held && !target.entry || late()) && !talking()
    if (place === 'room' && !target.entry) yield* caller()
    done.add('caller')
    ui.task(goal())
  }

  // 猫眼。寝台に居るはずの妹の声が、外からする
  function* caller(): Act {
    foe.puppet()
    it.wear('sister', .15)
    it.at.set(-4.12, 0, door.z)
    it.facing = -Math.PI / 2
    it.pose('stand', true)
    it.look(null, 0)
    it.mouth(0)
    it.group.visible = true
    it.update(0, false, true)
    knocker = true
    noise.knock(doorAt, .25)
    yield pause(1.4)
    void noise.voice('home', doorAt, { rate: .97, gain: 1.5, muffled: .3 })
    ui.say('“我回来啦。”', 3)
    ui.task('有人在门外。从猫眼看看')
    for (let i = 0; i < 4 && !done.has('peeked'); i++) {
      const w = pause(9)
      yield () => done.has('peeked') || w()
      if (done.has('peeked')) break
      noise.knock(doorAt, .25, 3 + i, 1 + i * .3)
      yield pause(1.2 + i * .25)
      // 妹は部屋の中に居る。それなのに
      says((['sister/open', 'sister/there', her.place === 'room' ? 'sister/inside' : 'sister/why', 'sister/why'] as const)[i], doorAt, { rate: 1 - i * .04, gain: 1.6, muffled: .3 })
    }
    if (done.has('peeked')) yield () => !view
    else noise.scratch(doorAt, .2)
    knocker = false
    foe.gone()
    for (let i = 0; i < 7; i++) {
      noise.step(V(-3.99, 0, door.z + i * .6), .4, 1 - i * .1)
      yield pause(.5)
    }
    ui.task(goal())
  }
  function* peek(): Act {
    const mine = knocker
    view = { eye: lens, yaw: Math.PI / 2, pitch: -.02, fov: 96 }
    ui.peep(true)
    walk.still = true
    if (mine) {
      yield pause(1.1)
      // 覗いていることを、向こうは知っている
      says('sister/look', doorAt, { gain: 1.5, muffled: .2 })
      yield* mouthing(0)
      yield pause(.7)
      drop(.32)
      noise.buzz(1)
      yield pause(.16)
      it.wear('sister', .86)
      it.at.set(-3.79, 0, door.z + .015)
      it.pose('peer', true)
      it.look(lens, .12)
      it.mouth(1.1, .1)
      it.update(0, false, true)
      yield pause(.2)
      noise.sting(1)
      quake = .5
      yield pause(1.7)
      it.mouth(1.2, .9)
      noise.page(V(2.2, .9, -1.7))
      yield pause(.9)
      done.add('peeked')
    } else {
      const w = pause(6)
      let out = false
      yield pause(.4)
      const off = (e: KeyboardEvent) => out ||= e.code === 'KeyE'
      addEventListener('keydown', off)
      yield () => out || w()
      removeEventListener('keydown', off)
    }
    ui.peep(false)
    view = null
    walk.still = false
    if (!mine) return
    walk.lure = her.face
    yield pause(1)
    walk.lure = null
    her.speak('giant')
  }

  // 停電。3 階の配電盤まで行き、エレベーターで戻る
  function* outage(): Act {
    noise.buzz(1)
    flicker(6)
    yield pause(1.4)
    noise.power(false)
    mains = 0
    target.tv = target.radio = 0
    if (sound.player.playing) sound.pause()
    foe.gone()
    if (busy) ui.cancel()
    busy = ''
    yield pause(1.6)
    lit = true
    noise.click()
    if (place === 'room') her.speak('dark')
    else if (place === 'atelier') h.visit.say(['dark', '哎，灯——我手里还拿着笔呢。'])
    ui.task('整栋楼停电了。走楼梯去 3 楼，合上电闸')
    yield () => storey.floor === 3
    show(panel, true)
    foe.puppet()
    // 廊下を進むほど近づく物音。先に電源へ着いたら待たせない
    const heard = (z: number) => () => eye.z < z || done.has('breaker')
    yield heard(2.2)
    noise.step(V(-4, 0, 3.9), 0, .8)
    const second = pause(.7)
    yield () => second() || done.has('breaker')
    noise.step(V(-4, 0, 3.6), 0, .8)
    yield heard(.2)
    noise.knock(V(hall.x1, 1.1, door.z), .3, 2, .8)
    yield heard(-1.6)
    void noise.voice('hello2', V(-4, 1.4, 3.6), { rate: .72, gain: .8, muffled: .15, back: true })
    yield () => done.has('breaker')
    noise.power(true)
    sound.latch(true)
    const live3 = (handle.userData.live ?? handle) as T.Group
    live3.rotation.z = .75
    mains = 1
    jam = true
    lit = false
    lift.park(1)
    lift.pace = 4.6
    ui.task('坐电梯回 4 楼')
    const nudge = pause(24)
    yield () => lift.moving || nudge()
    // 灯りが落ちるたびに、廊下の奥の人が近づく
    const from = clock, trip = 16.8
    it.wear(file.fake, .1)
    it.at.set(-3.99, 0, -4.35)
    it.facing = Math.PI
    foe.floor = 3
    let opened = 0, inside = false, k = 0
    // 戸が閉まる間、縁に掛けた指は戸と一緒に動き、挟まる寸前に引っ込む
    const clutch = () => {
      if (!lift.inside || !it.group.visible || it.at.z < hall.z1 - .6) return
      const half = elevator.w / 2 * live.lift.value
      it.grip = { at: V(elevator.x, 1.38, elevator.z0 + .05 - .3 * (1 - smoothstep(half, .02, .06))), half }
      it.look(camera.position, k * .9)
      it.update(0, false, true)
    }
    const cling = (wait: Wait): Wait => () => {
      clutch()
      return wait()
    }
    for (let n = 0; ; n++) {
      const wait = pause(n ? lerp(2.1, 1, Math.min(1, (clock - from) / trip)) : 1)
      yield cling(() => wait() || lift.inside && lift.closed)
      if (lift.inside && lift.closed) break
      dead = gentle ? .8 : .42 + Math.random() * .25
      drop(dead)
      noise.buzz(1)
      yield cling(pause(dead * .5))
      k = Math.min(1, (clock - from) / trip)
      const reach = lift.inside ? 4.55 : Math.max(-4, eye.z - .85), to = Math.min(reach, lerp(-4.35, 4.6, k ** 1.1)), jump = to - it.at.z
      it.group.visible = true
      it.at.set(-3.99 + (lift.inside ? -.1 : Math.sin(n * 2.4) * .22), 0, Math.max(it.at.z, to))
      it.wear(file.fake, clamp(k * 1.15, .1, 1))
      it.pose(k > .85 ? 'reach' : n % 3 === 2 ? 'squat' : 'stand', true)
      it.look(camera.position, k * .9)
      it.mouth(k * 1.2, k > .7 ? k : 0)
      it.facing = k < .45 ? 0 : Math.PI
      it.update(0, false, true)
      clutch()
      if (jump > .2) noise.crack(it.face, 0, 3 + n)
      yield cling(pause(dead * .5 + .05))
      if (n > 1) noise.sting(.2 + k * .5, it.face)
      if (lift.inside && !inside) {
        inside = true
        lift.send(4)
      }
      opened = lift.opened && !lift.inside ? opened + 1 : 0
      if (opened > 5) {
        lift.pace = 1
        jam = false
        run(seize())
        done.add('outage')
        return
      }
    }
    it.group.visible = false
    noise.bang(V(-4.09, 1.2, 5))
    quake = 1
    yield pause(1.6)
    noise.bang(V(-4.09, 2.6, 5.8))
    quake = .7
    yield pause(.9)
    noise.scratch(V(-4.09, 2.5, 5.8), .1, 4)
    yield pause(2.6)
    // 乗ったのは一人
    says('painter/lift', V(-3.7, 2.1, 5.3), { gain: 1.3, speaker: true })
    yield () => storey.floor === 4 && lift.opened
    lift.pace = 1
    jam = false
    foe.gone()
    done.add('outage')
    ui.task(goal())
    pending = clock + 30
  }

  // 初めて浴室へ逃げ込んだ時。去っていく足音は、自分の足音
  function* besiege(): Act {
    const at = V(privy.x, 1.1, privy.z), out = () => refuge !== 'bath'
    it.group.visible = false
    yield pause(1.8)
    noise.knock(at, .15, 3, .7)
    yield pause(2.4)
    says(`${it.who}/bath`, at, { rate: .95, gain: 1.5, muffled: .25 })
    yield pause(3.2)
    noise.handle(at, .15)
    yield pause(2)
    noise.scratch(at, .1, 2)
    yield pause(2.6)
    // 戸の前にしゃがんだまま、足音だけを遠ざける
    it.group.visible = true
    it.wear(it.who, 1)
    it.at.set(privy.x, 0, 1.62)
    it.facing = Math.PI
    it.pose('squat', true)
    it.mouth(1.2, .4)
    it.look(camera.position, .7)
    it.update(0, false, true)
    for (let i = 0; i < 9 && !out(); i++) {
      noise.mine(V(privy.x - i * .32, 0, 1.6 - i * .22), .2 + i * .05)
      yield pause(.55)
    }
    yield pause(1.1)
    // 足音は遠ざかったのに、声は戸のすぐ外から
    if (!out()) says(`${it.who}/gone`, at, { gain: 1.4, muffled: .22 })
    const early = pause(11)
    yield () => out() || live.privy.value > .25 || early()
    if (live.privy.value > .25 || out()) {
      noise.sting(1, it.face)
      quake = .8
      tear = .4
      walk.lure = it.face
      yield pause(1)
      walk.lure = null
      foe.rush(2, null)
      return
    }
    // 今度こそ去っていく
    for (let i = 0; i < 8; i++) {
      noise.step(V(privy.x - i * .4, 0, 1.6 - i * .3), .2 + i * .08, 1 - i * .08, true)
      yield pause(.32)
    }
    foe.gone()
  }

  // 401 の絵。目を離すたびに、描かれた「それ」が近づく
  function* portrait(): Act {
    const art = model.units.atelier.art[next.canvas], face = V(-.55, 1.16, -4.86)
    let map: T.CanvasTexture | null = null
    art.traverse(o => { if (o instanceof T.Mesh) map ??= (o.material as T.MeshStandardMaterial).map as T.CanvasTexture })
    if (!map) return
    const paper = (map as T.CanvasTexture).image as HTMLCanvasElement, c = paper.getContext('2d')!
    for (let n = 0; n < 4; n++) {
      if (place !== 'atelier' || foe.active) {
        // 途中で部屋を出たら、戻るまで待つ
        yield () => place === 'atelier' && !foe.active && !!mains && !view
      }
      // 画布から見た部屋。こちらを向いて立つ自分の後ろから、それが近づいてくる
      const from = V(-.62, 1.52, -4.72), yaw = Math.atan2(eye.x - face.x, eye.z - face.z), back = V(Math.sin(yaw), 0, Math.cos(yaw)), sides = [V(back.z, 0, -back.x), V(-back.z, 0, back.x)]
      const dist = clamp(Math.hypot(eye.x - face.x, eye.z - face.z), 1.25, 1.9), stand = V(face.x, 0, face.z).addScaledVector(back, dist), mid = stand.clone().setY(1.12)
      // 壁に近い側を避け、体の陰に隠れない方へ立たせる
      const [spot] = sides.map(side => {
        const want = stand.clone().addScaledVector(back, [1.2, .7, .12, 0][n]).addScaledVector(side, [.95, .62, .4, 0][n]), put = want.clone()
        put.x = clamp(put.x, units.atelier.x0 + .25, units.atelier.x1 - .25)
        put.z = clamp(put.z, units.atelier.z0 + .25, units.atelier.z1 - .25)
        return { put, off: put.distanceTo(want) }
      }).sort((a, b) => a.off - b.off).map(o => o.put)
      let picture: HTMLCanvasElement | null = null
      void lab.shoot(from, mid, 62, () => {
        lab.place(stand.x, stand.z, yaw)
        it.wear(file.fake, .3 + n * .35)
        it.at.copy(spot)
        it.facing = yaw
        it.pose(n === 2 ? 'reach' : 'stand', true)
        it.look(n === 2 ? stand.clone().setY(1.45) : from, .3)
        it.mouth(1)
        it.light({ x: .16, y: .14, z: .12 }, V(-1.75, 2.26, -4.35), { x: 1.3, y: 1.1, z: .85 })
        it.update(0, false, true)
        const was = h.holder.visible
        it.group.visible = h.holder.visible = n < 3
        host.group.visible = false
        return () => {
          it.group.visible = false
          h.holder.visible = was
          host.group.visible = true
        }
      }).then(p => picture = p)
      yield () => !!picture
      lab.brush(picture!, c, paper.width)
      ;(map as T.CanvasTexture).needsUpdate = true
      if (n) noise.page(face)
      // 画家の頭に隠れず、絵が見える所に立った時
      const open = () => {
        const dx = face.x - eye.x, dz = face.z - eye.z, k = clamp(((host.face.x - eye.x) * dx + (host.face.z - eye.z) * dz) / (dx * dx + dz * dz), 0, 1)
        return Math.hypot(eye.x + dx * k - host.face.x, eye.z + dz * k - host.face.z) > .3
      }
      const w = pause(4)
      let told = !!n
      yield () => {
        if (!told && w() && place === 'atelier' && !talking() && !coming && !foe.active) {
          told = true
          ui.say('画布上画的好像是你。绕过去看看。', 4)
        }
        return place === 'atelier' && near(face, 3.4, .86) && open()
      }
      if (!n) ui.say('画的是这间屋子，和现在的你。', 4)
      yield pause(1.4)
      if (n < 3) {
        const w = pause(40)
        yield () => !near(face, 6, .62) || w()
        yield pause(.35)
      }
    }
    // 絵の中の「それ」が消えた
    yield pause(.8)
    void noise.voice('painter/sketch', eye.clone().addScaledVector(ahead, -.35), { rate: .78, gain: 2.2, cut: 3 })
    ui.say('“别动，就这个姿势……”', 3)
    yield pause(2.2)
    drop(1.1)
    noise.sting(.8)
    quake = .5
    yield pause(.2)
    noise.step(eye.clone().addScaledVector(ahead, -.5).setY(0), 0, 1.2)
  }

  // 鏡の中だけで、後ろに立っている
  function* reflection(): Act {
    foe.puppet()
    it.mirrored = true
    it.wear(other(file.fake), .9)
    it.at.set(clamp(eye.x + .3, -.7, .6), 0, Math.max(2.6, eye.z - .52))
    it.facing = Math.PI
    it.pose('stand', true)
    it.look(camera.position, .5)
    it.mouth(1)
    it.group.visible = true
    it.update(0, false, true)
    const w = pause(9)
    yield () => near(V(looking.x, looking.y, looking.z), 1.9, .9) || w()
    yield pause(1.1)
    it.mouth(1.3, 1.2)
    it.pose('peer', true)
    it.look(camera.position, 1.1)
    it.update(0, false, true)
    noise.sting(.8)
    quake = .3
    yield pause(.7)
    drop(.3)
    it.mirrored = false
    foe.gone()
  }

  // ---- 何も起きない間の、静かな場面。どれも一晩に一度だけ ----
  // 誰の姿を借りるかは毎回でたらめ。手がかりにはならない
  const anyone = (): Who => Math.random() < .5 ? 'sister' : 'painter'
  const stage = (x: number, z: number, facing: number, wrong: number) => {
    foe.puppet()
    foe.floor = 4
    scare = true
    it.wear(anyone(), wrong)
    it.at.set(x, 0, z)
    it.facing = facing
    it.group.visible = true
  }
  // 場面が途中で切られた時に、画面や覗き穴を残さない
  const tidy = () => {
    tenant = it.ceiling = scare = lab.you.visible = false
    lab.you.lamp.value = bounce = it.at.y = 0
    if (screening) void h.screen.capture()
    screening = false
  }
  const clearStage = () => {
    it.ceiling = false
    foe.gone()
    scare = false
    rest = clock + 6
  }

  // 402 の戸がひとりでに細く開き、隙間から半分だけ顔が覗く
  function* gap(): Act {
    const open = .115, edge = V(hall.x1 + .02, 1.35, door.z + .3)
    target.entry = open
    noise.creak(doorAt)
    yield pause(1.6)
    if (target.entry !== open) return
    stage(hall.x1 - .2, door.z + .43, -Math.PI / 2, .62)
    it.pose('peer', true)
    it.look(camera.position, .3)
    it.mouth(.9)
    it.update(0, false, true)
    // 気づかれなければ、もう一度だけ音を立てる
    const again = pause(6), end = pause(14)
    let twice = false
    yield () => {
      it.look(camera.position, .3)
      it.update(0, false, true)
      if (!twice && again()) {
        twice = true
        noise.creak(doorAt)
      }
      return near(edge, 9, .93) || eye.distanceTo(edge) < 1.5 || target.entry !== open || end()
    }
    if (near(edge, 9, .8)) {
      says(`${it.who}/door`, it.face, { gain: 2 })
      yield* mouthing(.9)
      yield pause(.4)
      noise.crack(it.face, 0, 3)
      it.mouth(1.2, .5)
      it.look(camera.position, 1)
      it.update(0, false, true)
      yield pause(.7)
    }
    drop(.28)
    yield pause(.12)
    clearStage()
    target.entry = 0
    sound.latch(false)
    noise.sting(.3, doorAt)
    for (let i = 0; i < 6; i++) {
      yield pause(.24)
      noise.step(V(-3.99, 0, door.z - i * .55), .35, 1 - i * .12, true)
    }
  }

  // ベランダの硝子の向こうに立っている。ここは 4 階
  const pane = V(room.x1 + .05, 1.3, .35)
  function* outside(): Act {
    stage(room.x1 + .34, pane.z, Math.PI / 2, .7)
    it.pose('stand', true)
    it.mouth(.7)
    const end = pause(14), tap = pause(5)
    let tapped = false
    yield () => {
      it.look(camera.position, .25)
      it.update(0, false, true)
      if (!tapped && tap()) {
        tapped = true
        noise.tap(pane, 2)
      }
      return near(pane, 7, .9) || end()
    }
    if (near(pane, 7, .8)) {
      yield pause(.6)
      says(`${it.who}/floor`, pane, { gain: 2.5, muffled: .17 })
      yield* mouthing(.7)
      yield pause(.4)
      it.mouth(1.2, .3)
      it.look(camera.position, .9)
      it.update(0, false, true)
      noise.sting(.3, pane)
      yield pause(.8)
    }
    drop(.45)
    yield pause(.2)
    clearStage()
    noise.tap(pane, 1)
  }

  // 灯りが落ちて戻ると、廊下の天井に逆さに張り付いている
  function* above(): Act {
    const way = ahead.z > 0 ? 1 : -1
    drop(.5)
    noise.buzz(1)
    yield pause(.25)
    stage(-3.99, clamp(eye.z + way * 4.2, -4.4, 4.4), way > 0 ? 0 : Math.PI, 1)
    it.ceiling = true
    it.pose('crawl', true)
    it.mouth(1.1, .5)
    it.look(camera.position, .4)
    it.update(0, false, true)
    yield pause(.3)
    noise.crack(it.face, 0, 7)
    // 近づかれすぎる前に消える
    const far = () => Math.abs(it.at.z - eye.z) > 1.7
    const hang = pause(1.2)
    yield () => hang() || !far()
    // こま送りで、こちらへ二歩だけ寄る
    for (let i = 0; i < 7 && far(); i++) {
      it.at.z -= way * .2
      it.walk(.2)
      it.look(camera.position, .4 + i * .1)
      it.update(.12, false, true)
      noise.step(it.face, 0, .5, true)
      yield pause(.09)
    }
    drop(.6)
    noise.sting(.35, it.face)
    yield pause(.3)
    clearStage()
    yield pause(1.6)
    // 頭の上を越えて、後ろへ抜けていく
    for (let i = 0; i < 5; i++) {
      noise.step(V(-3.99, 2.3, eye.z + way * (.6 - i * .7)), .05, 1, true)
      yield pause(.2)
    }
  }

  // 立ち止まると、後ろで一歩だけ余る
  function* extraStep(): Act {
    for (let n = 0; n < 3; n++) {
      let gone = 0, was = clock
      yield () => {
        // 来襲や停電の間は数えずに待つ
        const calm = !foe.active && !!mains && !busy && !view && (place === 'hall' || place === 'room')
        gone = calm ? gone + (walk.loud > .2 ? clock - was : 0) : 0
        was = clock
        return gone > 1.6 && walk.loud < .03 || siege
      }
      if (siege) return
      const back = ahead.clone().setY(0).normalize()
      for (let i = 0; i <= n; i++) {
        yield pause(i ? .5 : .28)
        noise.mine(eye.clone().addScaledVector(back, -1.5 + n * .35 + i * .3).setY(0), 0)
      }
      if (n === 1) ui.say('你停下以后，脚步声多了一步。', 3)
      yield pause(2)
    }
    noise.breath(behindEar(.35))
    yield pause(.9)
    says(`${anyone()}/back`, behindEar(), { gain: 1.3 })
  }
  // 濡れた足跡だけが、廊下の奥からこちらへ歩いてくる。姿は無い
  function* trail(): Act {
    const way = ahead.z > 0 ? 1 : -1, from = clamp(eye.z + way * 5.2, -4.5, 4.5)
    let x = -3.99, z = from, side = 1
    drop(.22)
    noise.buzz(1)
    yield pause(.9)
    for (let n = 0; n < 24; n++) {
      const dx = eye.x - x, dz = eye.z - z, far = Math.hypot(dx, dz)
      if (far < .85 || place !== 'hall') break
      const go = Math.min(.52, far - .7), facing = Math.atan2(-dx, -dz)
      x += dx / far * go
      z += dz / far * go
      wet.lay(x + side * .1 * Math.cos(facing), z - side * .1 * Math.sin(facing), facing, side)
      noise.wet(V(x, 0, z), 1)
      side = -side
      // 近づくほど、間が空く
      yield pause(far > 3 ? .5 : far > 1.8 ? .72 : 1)
    }
    if (place !== 'hall') return
    // 目の前で揃って止まる
    const facing = Math.atan2(x - eye.x, z - eye.z)
    wet.lay(x + side * .1 * Math.cos(facing), z - side * .1 * Math.sin(facing), facing, side)
    noise.wet(V(x, 0, z), .7)
    yield pause(1.5)
    noise.breath(V(x, 1.5, z))
    yield pause(1.1)
    drop(.5)
    yield pause(.25)
    // 灯りが戻ると、足跡はもう背中側にあって、こちらを向いている
    const back = ahead.clone().setY(0).normalize(), bx = eye.x - back.x * .72, bz = eye.z - back.z * .72, turn = Math.atan2(bx - eye.x, bz - eye.z)
    for (const s of [-1, 1]) wet.lay(bx + s * .1 * Math.cos(turn), bz - s * .1 * Math.sin(turn), turn, s)
    noise.wet(V(bx, 0, bz), .8)
    yield pause(.8)
    noise.breath(behindEar(.35))
    const seen = pause(7), foot = V(bx, .1, bz)
    yield () => near(foot, 4, .8) || seen()
    if (near(foot, 4, .8)) noise.sting(.22, foot)
  }

  // 誰も住んでいない 403 の中から、戸を叩く音がする。覗き穴の向こうは、いま自分が立っている廊下
  function* vacant(): Act {
    const inside = V(hall.x1 + .06, 1.15, 4), out = () => done.has('looked')
    tenant = true
    noise.knock(inside, .3, 3, .8)
    const told = pause(1.4)
    yield () => out() || told()
    if (!out()) ui.say('403 里面，有人在敲门。', 3.5)
    for (let i = 0; i < 3 && !out(); i++) {
      const w = pause(8)
      yield () => out() || w()
      if (!out()) noise.knock(inside, .3, 3 + i, .8 + i * .3)
    }
    if (!out()) {
      const w = pause(3)
      yield () => out() || w()
    }
    tenant = false
    if (!out()) return noise.scratch(inside, .3, 2)
    // 廊下の少し離れた所から、戸に顔を寄せた自分の背中を見ている
    const me = V(-3.64, 0, 4), from = V(-4.5, 1.72, 2.62)
    stage(-4.12, 4.62, 0, .5)
    it.group.visible = false
    lab.place(me.x, me.z, -Math.PI / 2 + .12)
    lab.you.lamp.value = 2.2
    view = { eye: from, yaw: Math.atan2(from.x - (me.x - .2), from.z - me.z), pitch: -.12, fov: 82 }
    ui.peep(true)
    walk.still = true
    yield pause(.8)
    ui.say('里面也是一条走廊。有个人正贴着门，往猫眼里看。', 4)
    yield pause(3)
    const cut = function* (x: number, z: number, wrong: number, pose: 'stand' | 'peer' | 'reach', look: T.Vector3, tilt: number): Act {
      drop(.3)
      noise.buzz(1)
      yield pause(.16)
      it.group.visible = true
      it.wear(it.who, wrong)
      it.at.set(x, 0, z)
      it.facing = Math.atan2(x - me.x, z - me.z)
      it.pose(pose, true)
      it.look(look, tilt)
      it.mouth(1, .1)
      it.update(0, false, true)
      yield pause(.14)
    }
    const nape = V(me.x, 1.6, me.z)
    yield* cut(-4.2, 4.72, .5, 'stand', nape, 0)
    yield pause(1.5)
    yield* cut(-4.08, 4.34, .85, 'peer', nape, .35)
    noise.crack(behindEar(), 0, 4)
    yield pause(1.5)
    // 覗いているこちらに気づく
    noise.breath(behindEar(.3))
    it.look(from, .7)
    it.mouth(1.3, .2)
    it.update(0, false, true)
    yield pause(1.1)
    // 次に灯りが点いた時には、覗き穴のすぐ前に居る
    const front = V(me.x - .2 - from.x, 0, me.z - from.z).normalize()
    bounce = .05
    drop(.3)
    noise.buzz(1)
    yield pause(.16)
    it.wear(it.who, 1)
    it.pose('stand', true)
    it.mouth(1.3, 1.2)
    it.facing = Math.atan2(front.x, front.z)
    it.at.set(from.x + front.x * .5, 0, from.z + front.z * .5)
    it.look(from, .35)
    it.update(0, false, true)
    // 顔が、ちょうど覗き穴の高さに来るように
    it.at.add(tmp.copy(from).addScaledVector(front, .37).setY(from.y - .05).sub(it.face))
    it.update(0, false, true)
    yield pause(.14)
    noise.sting(.85)
    quake = .6
    tear = .4
    yield pause(.85)
    drop(.7)
    yield pause(.35)
    ui.peep(false)
    view = null
    lab.you.visible = walk.still = false
    lab.you.lamp.value = bounce = it.at.y = 0
    clearStage()
    // 本当に、後ろに立っていた跡だけが残る
    const back = V(eye.x - hall.x1, 0, 0).setX(-1)
    for (const s of [-1, 1]) wet.lay(walk.pos.x + back.x * .5, walk.pos.y + s * .1, -Math.PI / 2, -s)
    yield pause(2.4)
    ui.say('你身后的地上是湿的。', 3)
  }

  // 机の画面に、この部屋が映る。画面の中のほうが十秒早い。映ったことは、このあと本当に起きる
  const monitorAt = V(monitor.x, monitor.y, monitor.z)
  let stillness = 0
  function* feed(): Act {
    const canvas = h.screen.texture.image as HTMLCanvasElement, c = canvas.getContext('2d')!, eyeAt = feedEye, aimAt = feedAim
    screening = scare = true
    foe.puppet()
    let swing = 0, busyShot = false, frames = 0, stop = false
    const figure = { on: false, x: 0, z: 0, wrong: .5, tilt: 0, pose: 'stand' as 'stand' | 'reach' }
    const snow = (level: number) => {
      const img = c.createImageData(320, 180)
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 190 * level
        img.data.set([v * .8, v, v * .92, 255], i)
      }
      grain.getContext('2d')!.putImageData(img, 0, 0)
    }
    const grain = document.createElement('canvas')
    grain.width = 320
    grain.height = 180
    const frame = (picture: HTMLCanvasElement | null) => {
      const { width: w, height: hh } = canvas
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.globalAlpha = 1
      c.filter = 'none'
      snow(picture ? .5 : 1)
      if (picture) {
        c.filter = 'grayscale(1) contrast(1.25) brightness(1.05) sepia(.35) hue-rotate(75deg)'
        c.drawImage(picture, 0, 26, 480, 270, 0, 0, w, hh)
        c.filter = 'none'
        c.globalAlpha = .16
      }
      c.drawImage(grain, 0, 0, w, hh)
      c.globalAlpha = 1
      if (picture) {
        // 走査線と、右下の時刻
        c.fillStyle = '#0003'
        for (let y = 0; y < hh; y += 12) c.fillRect(0, y, w, 5)
        c.fillStyle = '#dff2e6'
        c.font = '600 92px Menlo, monospace'
        c.textAlign = 'left'
        c.fillText('402', 90, 150)
        if (frames % 4 < 2) {
          c.fillStyle = '#e2453a'
          c.beginPath()
          c.arc(370, 118, 30, 0, 7)
          c.fill()
        }
        const t = new Date(2026, 0, 1, 0, 0, minutes * 60 + 10)
        c.fillStyle = '#dff2e6'
        c.textAlign = 'right'
        c.fillText(t.toTimeString().slice(0, 5) + '　+00:10', w - 90, hh - 90)
      }
      frames++
      h.screen.texture.needsUpdate = true
    }
    const take = () => {
      if (busyShot || stop) return
      busyShot = true
      void lab.shoot(eyeAt, aimAt, 66, () => {
        const inner = model.inner.userData.live as T.Group, outer = model.hall.outer.userData.live as T.Group, was = [inner.rotation.y, outer.rotation.y], seen = [h.groups.home.visible, h.groups.hall.visible, h.holder.visible, it.group.visible]
        lab.place(eye.x, eye.z, Math.atan2(-ahead.x, -ahead.z))
        inner.rotation.y = outer.rotation.y = door.swing * swing
        h.groups.home.visible = h.groups.hall.visible = true
        h.holder.visible = it.group.visible = figure.on
        if (figure.on) {
          it.wear(it.who, figure.wrong)
          it.at.set(figure.x, 0, figure.z)
          it.facing = Math.atan2(figure.x - eye.x, figure.z - eye.z)
          it.pose(figure.pose, true)
          it.look(figure.tilt ? eyeAt : eye, figure.tilt)
          it.mouth(1, .2)
          it.light({ x: .05, y: .05, z: .05 }, deskLamp, { x: .7, y: .65, z: .55 })
          it.update(0, false, true)
        }
        return () => {
          ;[inner.rotation.y, outer.rotation.y] = was
          ;[h.groups.home.visible, h.groups.hall.visible, h.holder.visible, it.group.visible] = seen
        }
      }, .24).then(p => stop || frame(p), e => console.error(e)).finally(() => busyShot = false)
    }
    // 終わったら、必ず普段の画面へ戻す
    const close = () => {
      stop = true
      screening = scare = false
      stillness = 0
      foe.gone()
      void h.screen.capture()
    }
    it.wear(anyone(), .5)
    noise.hiss(monitorAt, .7)
    for (let i = 0; i < 7; i++) {
      frame(null)
      yield pause(.09)
    }
    const watch = function* (s: number, until: () => boolean = () => false): Act {
      const w = pause(s)
      while (!w() && !until() && place === 'room') {
        take()
        yield pause(.24)
      }
    }
    let looked = 0, was = clock
    const at = clock
    yield* watch(16, () => {
      looked = near(monitorAt, 5, .9) ? looked + clock - was : 0
      was = clock
      if (clock - at > 6 && !looked && Math.floor(clock - at) % 5 === 0 && clock - stillness > 2) {
        stillness = clock
        noise.hiss(monitorAt, .25)
      }
      return looked > .9
    })
    if (looked <= .9 || place !== 'room') {
      close()
      return void (yield* arrive('stairs'))
    }
    ui.say('屏幕上是这间屋子。右下角写着：+10 秒。', 4)
    yield* watch(2.6)
    // 画面の中でだけ、戸が開く
    const opened = clock
    for (let i = 1; i <= 8; i++) {
      swing = shown10 = i / 8
      yield* watch(.22)
    }
    yield* watch(.4)
    const path = nav.path([-3.5, door.z], [eye.x, eye.z]) ?? [], line = [[-3.45, door.z], ...path] as [number, number][], total = line.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0)
    const along = (d: number): [number, number] => {
      for (let i = 1; i < line.length; i++) {
        const long = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
        if (d <= long) return [lerp(line[i - 1][0], line[i][0], d / (long || 1)), lerp(line[i - 1][1], line[i][1], d / (long || 1))]
        d -= long
      }
      return line.at(-1)!
    }
    figure.on = true
    for (let i = 0; i < 5; i++) {
      ;[figure.x, figure.z] = along(Math.max(0, total - .55) * i / 4)
      figure.wrong = .45 + i * .13
      yield* watch(i ? .42 : .8)
    }
    // 自分の真後ろに立ち、こちらのカメラを見上げる
    figure.tilt = .6
    noise.crack(behindEar(.5), .1, 3)
    yield* watch(.8)
    noise.hiss(monitorAt, .5)
    noise.sting(.45, monitorAt)
    for (let i = 0; i < 5; i++) {
      frame(null)
      yield pause(.07)
    }
    close()
    ui.say('屋里没有别人。还没有。', 3)
    ui.task('躲起来：它十秒后进门')
    alarm = 1
    coming = true
    // 十秒の約束を守る
    const due = Math.max(clock + 4, opened + 10.3)
    yield () => clock > due - 3.6
    for (let i = 0; i < 4; i++) {
      noise.step(V(-3.99, 0, door.z + 1.8 - i * .45), .42, 1)
      yield pause(.55)
    }
    if (!target.entry) noise.handle(doorAt, .15)
    yield () => clock > due
    coming = false
    if (foe.active) return
    target.entry = 1
    sound.latch(true)
    it.wear(it.who, .5)
    foe.come(1 + Math.min(3, file.sources + caught), ['room'], null, [-3.95, door.z])
  }

  // ---- 来襲 ----
  // 階段から足音が上がってくるか、誰も呼んでいないかごが着くか
  function* arrive(by: 'stairs' | 'lift', goals: ('room' | 'atelier' | 'washitsu' | 'darkroom')[] = ['room'], memory: Refuge | null = null): Act {
    const rage = 1 + Math.min(3, file.sources + caught)
    coming = true
    if (by === 'lift') {
      lift.park(1)
      lift.send(4)
      if (!done.has('rider')) {
        done.add('rider')
        ui.say('电梯在往上走。没有人按过。', 3.5)
      }
      const late = pause(14)
      it.wear(anyone(), .4)
      yield () => lift.car === 4 && target.lift > 0 || late()
      if (foe.active) return void (coming = false)
      // 戸が開くと、もう中に立っている
      foe.puppet()
      foe.floor = 4
      it.at.set(elevator.x, 0, 5.75)
      it.facing = 0
      it.pose('stand', true)
      it.look(null, .3)
      it.mouth(.6)
      it.group.visible = true
      it.update(0, false, true)
      yield pause(2.2)
      coming = false
      if (foe.mode !== 'puppet') return
      foe.come(rage, goals, memory, [elevator.x, 5.6])
      // 降りるまで、戸は閉まらない
      while (foe.active && it.at.z > 4.75) {
        lift.keep(2)
        yield pause(.2)
      }
      return
    }
    for (let i = 0; i < 8; i++) {
      noise.step(V(hall.x0 + .3, -3 + i * .42, 4.1), .55 - i * .03, .7 + i * .06)
      yield pause(.62)
    }
    yield pause(1.3)
    coming = false
    if (foe.active) return
    sound.latch(true)
    it.wear(anyone(), .3)
    foe.come(rage, goals, memory)
  }

  const hush = () => {
    const back = (p: T.Vector3) => !near(p, 9, .45)
    // 最初の一枚を撮る瞬間に姿を借りるので、その前には出さない
    const free3 = !(own.held && film3 === 3)
    const list = {
      gap: () => free3 && place === 'room' && !target.entry && eye.x > -1.4 && back(doorAt) && gap(),
      outside: () => free3 && place === 'room' && live.night.value > .9 && target.curtain < .1 && !target.door && back(pane) && outside(),
      above: () => free3 && place === 'hall' && Math.abs(ahead.z) > .8 && eye.z * Math.sign(ahead.z) < 1.4 && above(),
      trail: () => place === 'hall' && Math.abs(ahead.z) > .8 && eye.z * Math.sign(ahead.z) < .4 && trail(),
      vacant: () => free3 && place === 'hall' && eye.z > -.6 && !lift.inside && vacant(),
      echo: () => (place === 'hall' || place === 'room') && walk.loud > .2 && extraStep(),
    }
    for (const [name, take] of Object.entries(list).sort(() => Math.random() - .5)) {
      if (done.has(name)) continue
      const act = take()
      if (!act) continue
      done.add(name)
      lull = clock + 32 + Math.random() * 16
      run(act, name === 'echo')
      return true
    }
    return false
  }

  // ---- 捕まる ----
  function* seize(final: (() => Act) | null = null): Act {
    if (over || view) return
    over = true
    tidy()
    acts.splice(0, acts.length, ...acts.filter(a => a.wait === null))
    ui.fold()
    ui.cancel()
    busy = ''
    if (walk.seat) h.stand()
    walk.still = true
    foe.puppet()
    foe.floor = storey.floor
    const to = V(it.at.x - eye.x, 0, it.at.z - eye.z)
    if (to.length() > 1.6 || to.length() < .05) to.copy(ahead).setY(0)
    to.normalize()
    it.at.set(eye.x + to.x * .66, 0, eye.z + to.z * .66)
    it.facing = Math.atan2(to.x, to.z)
    it.ceiling = false
    it.wear(it.who, 1)
    it.pose('reach', true)
    it.mouth(1.3, 1.25)
    it.group.visible = true
    walk.lure = it.face
    noise.sting(1)
    tear = 1
    quake = 1.4
    for (const end = clock + .95; clock < end;) {
      it.look(camera.position, (Math.random() - .5) * 1.6)
      it.at.addScaledVector(to, -.012)
      it.update(.2, false, true)
      yield pause(.045)
    }
    ui.dark(true, .04)
    foe.gone()
    walk.lure = null
    caught++
    own.held && own.carry()
    yield pause(.7)
    says(`${it.who}/found`, behindEar(), { rate: .94, gain: .9 })
    yield pause(2)
    keep({ taken: (saved.taken ?? 0) + 1 })
    if (final) return void (yield* final())
    if (caught > 1) return void (yield* replaced())
    // 一度目は、歩き方を覚えられるだけで済む
    noise.mine(eye, 0)
    for (let i = 0; i < 5; i++) {
      yield pause(.55)
      noise.mine(V(eye.x + i * .3, 0, eye.z), .1 * i)
    }
    foe.mimic = true
    minutes = Math.min(dawn - 50, minutes + 40)
    target.fairy = target.lamp = target.ceiling = 0
    target.entry = target.privy = 0
    if (storey.floor !== 4) h.relay()
    walk.view(1.0, -.75, .4, -.2)
    if (!mains) {
      mains = 1
      lit = false
      done.add('outage')
      jam = false
      lift.pace = 1
    }
    lit = true
    yield pause(1.2)
    ui.dark(false, 2.6)
    ui.say('四十分钟不见了。床头的灯串不再亮了。', 5)
    walk.still = false
    over = false
    // 目を覚ましてすぐは、何も起こさない
    pending = clock + 50
    rest = lull = clock + 25
    alarm = 0
    coming = false
    yield pause(6)
    ui.say('走廊里有脚步声。是你自己的。', 5)
    ui.task(goal())
  }

  // ---- 決める ----
  function decide() {
    ui.choose(['妹妹', '401 的画家', '再想想'], i => {
      if (i < 2) run(verdict(i ? 'painter' : 'sister'))
    })
    ui.say('今晚，把谁关在门外？', 8)
  }
  function* verdict(who: Who): Act {
    siege = true
    over = true
    const right = file.judge(who) === 'right', voices = (who === 'sister' ? ['sister/open', 'sister/cold', 'sister/why', 'sister/like', 'sister/there', 'sister/open'] : ['painter/open', 'painter/dim', 'painter/done', 'painter/face', 'painter/why', 'painter/open']) as Said[]
    ui.task('')
    ui.dark(true, .8)
    yield pause(1.2)
    // 途中の場面は、ここで全部終わらせる
    acts.splice(0, acts.length, ...acts.filter(a => a.wait === null))
    tidy()
    foe.gone()
    if (who === 'sister') {
      her.hide(true)
      ui.say('你让妹妹先去走廊等一会儿。她看了你一眼，什么都没说。', 5)
    } else ui.say('你锁上门，挂好门链。', 3)
    sound.latch(false)
    yield pause(who === 'sister' ? 4.6 : 2.6)
    minutes = Math.max(minutes, dawn - 28)
    target.entry = target.privy = 0
    target.lamp = 1
    ui.dark(false, 1.4)
    ui.task('撑到天亮。不要开门')
    over = false
    yield pause(4)
    const at = V(-3.25, 1.25, door.z)
    if (!right) {
      // 本物が締め出された
      for (let i = 0; i < 2; i++) {
        noise.knock(at, .2, 3, .8)
        yield pause(1)
        // 最初はいつもの声。二度目は、本当に怯えている
        if (i) says(`${who}/please`, at, { gain: 1.6, muffled: .25 })
        else {
          void noise.voice(who === 'sister' ? 'home' : 'painter/open', at, { gain: 1.5, muffled: .25 })
          ui.say(who === 'sister' ? '“我回来啦。”' : '“嗯？你说。”', 3)
        }
        yield pause(5.4)
      }
      noise.knock(at, .2, 6, 1.4)
      yield pause(1.2)
      says(`${who}/please`, at, { gain: 1.8, muffled: .2, cut: .9, quiet: true })
      yield pause(.8)
      noise.bang(at, .25)
      quake = .8
      yield pause(1.4)
      noise.scratch(V(-3.6, .1, .4), .4, 3)
      yield pause(4.5)
      flicker(3)
      if (file.fake === 'sister') her.hide(true)
      const back = eye.clone().addScaledVector(ahead, -.7)
      void noise.voice(file.fake === 'sister' ? 'home' : 'painter/hello2', back, { rate: .82, gain: 2 })
      ui.say(file.fake === 'sister' ? '“我回来啦。”' : '“又来啦？”', 3)
      yield pause(2.2)
      drop(.6)
      it.wear(file.fake, 1)
      it.at.set(eye.x - ahead.x * .8, 0, eye.z - ahead.z * .8)
      yield* seize(function* () { yield* finish('wrong') })
      return
    }
    // 締め出したそれは、天亮まで諦めない
    for (let i = 0; i < 6; i++) {
      const k = i / 5
      noise.knock(at, .2, 3 + i, .8 + k * 1.6)
      if (i > 2) quake = Math.max(quake, .3 * k)
      yield pause(1 + k)
      says(voices[i], i === 4 ? V(-1, 2.6, 0) : at, { rate: 1 - k * .36, gain: 1.6 + k, muffled: i === 4 ? .1 : .22, back: i === 5, quiet: i === 5 })
      yield pause(3.4 - k * .8)
      if (i > 1) noise.handle(at, .1)
      yield pause(1.1)
      if (i > 2) {
        noise.bang(at)
        quake = .5 + k * .6
        flicker(2)
      }
      yield pause(1.4)
    }
    for (let i = 0; i < 7; i++) {
      noise.bang(at)
      quake = 1
      if (i % 2) drop(.12)
      yield pause(.62 - i * .045)
    }
    noise.scratch(at, 0, 2)
    yield pause(4.6)
    // 戸の外が静かになる。今度は背中側、4 階の硝子を叩く
    foe.puppet()
    foe.floor = 4
    it.wear(file.fake, 1)
    it.at.set(room.x1 + .42, 0, pane.z)
    it.facing = Math.PI / 2
    it.pose('reach', true)
    it.mouth(1.2, .4)
    it.group.visible = true
    const palms = V(room.x1 + .12, 1.35, pane.z), touch = () => {
      it.look(palms, .5)
      it.update(0, false, true)
    }
    touch()
    for (let i = 0; i < 4 && !near(pane, 7, .9); i++) {
      noise.tap(pane, 2 + i, 1 + i * .3)
      const w = pause(3.2)
      yield () => near(pane, 7, .9) || w()
    }
    walk.lure = near(pane, 7, .8) ? null : pane
    yield pause(.9)
    walk.lure = null
    noise.sting(.7, pane)
    quake = .5
    for (let i = 0; i < 5; i++) {
      noise.tap(pane, 1, 2.6)
      quake = Math.max(quake, .4 + i * .12)
      it.mouth(1.3, i % 2 ? 1.2 : .3)
      touch()
      yield pause(.5 - i * .05)
    }
    drop(1.4)
    noise.power(false)
    yield pause(.5)
    foe.gone()
    yield pause(2.4)
    minutes = dawn
    target.night = 0
    noise.start()
    yield pause(4)
    // 残った方が、朝の挨拶をする。姿は見せない
    ui.dark(true, 2)
    yield pause(1.4)
    says(`${other(file.fake)}/morning`, null, { gain: .8 })
    yield pause(2.4)
    yield* finish('right')
  }

  type End = 'right' | 'wrong' | 'none' | 'taken'
  let ending: End | null = null
  // 結末に添える一枚。暗転の間に、その場で撮る
  const epilogue = async (kind: End) => {
    const lone = kind === 'right', off = [h.groups.home, h.groups.hall].map(g => [g, g.visible] as const)
    const [from, to, fov] = {
      right: [V(-1.9, 1.7, 1.5), V(1.5, .75, -1.1), 58],
      wrong: [V(-1.7, 1.75, 1.4), V(1.3, .95, -1), 56],
      none: [V(.9, 1.45, .3), V(-3.2, 1.1, door.z), 52],
      taken: [V(-1.7, 1.75, 1.4), V(1.3, .95, -1), 56],
    }[kind] as [T.Vector3, T.Vector3, number]
    const shot = await lab.shoot(from, to, fov, () => {
      const was = it.group.visible, all = h.holder.visible, on = torch.on.value
      for (const [g] of off) g.visible = true
      h.holder.visible = true
      it.group.visible = !lone && kind !== 'taken'
      if (!lone) {
        torch.on.value = .3
        torch.at.value.copy(from)
        torch.to.value.copy(to).sub(from).normalize()
      }
      // 自分の背中。入れ替わられた後も、同じ上着で暮らしている
      if (kind === 'wrong' || kind === 'taken') lab.place(1.75, .3, -.35)
      if (kind === 'wrong') it.at.set(1.3, 0, .15)
      if (kind === 'none') it.at.set(-2.75, 0, door.z)
      if (it.group.visible) {
        it.wear(file.fake, 1)
        it.facing = Math.atan2(it.at.x - from.x, it.at.z - from.z)
        it.pose('stand', true)
        it.look(from, .35)
        it.mouth(1.1, .3)
        it.light({ x: .0015, y: .0015, z: .0015 }, from, { x: .012, y: .012, z: .012 })
        it.update(0, false, true)
      }
      return () => {
        it.group.visible = was
        h.holder.visible = all
        torch.on.value = on
        for (const [g, v] of off) g.visible = v
      }
    }, lone ? .42 : .3)
    return lone ? shot : lab.burn(shot)
  }
  function* finish(kind: End): Act {
    over = true
    ui.task('')
    ui.dark(true, kind === 'right' ? 3 : .05)
    yield pause(kind === 'right' ? 3.4 : .6)
    foe.gone()
    if (kind === 'right' && file.fake === 'sister') her.hide(true)
    let picture: HTMLCanvasElement | null = null, taken = false
    void epilogue(kind).then(p => picture = p, e => console.error(e)).finally(() => taken = true)
    const late = pause(4)
    yield () => taken || late()
    ending = kind
    keep({ runs: (saved.runs ?? 0) + 1 })
    if (document.pointerLockElement) document.exitPointerLock()
    const who = names[file.fake], real = other(file.fake)
    ui.end({ right: '天亮了', wrong: '你关错了人', none: '天亮之前', taken: '你被换掉了' }[kind], {
      right: `五点整，敲门声停了。门外的地上只有一摊水。\n${file.fake === 'sister' ? '妹妹睡在 406 的柜子里，怀里抱着那本书。她说昨晚根本没来过。' : '画家坐在 3 楼的楼梯上，手里还握着笔，问你现在几点。'}`,
      wrong: `门外的${names[real]}后来再也没有声音。\n屋里那一个，学会了你开门的样子。`,
      none: '五点整，门自己开了。你没有选，它替你选了。',
      taken: '早上，“你”照常起床，下楼取信，跟邻居打招呼。\n没有人发现敲门的是你。',
    }[kind], [`今晚不是人的是：${who}`, ...file.notes], picture, () => {
      try { sessionStorage.setItem(store, 'again') } catch { /* 手で選び直せばよい */ }
      location.reload()
    }, () => location.reload())
  }
  // 入れ替わられた後。戸の外から、自分の暮らしが続くのを聞く
  function* replaced(): Act {
    target.entry = 0
    if (storey.floor !== 4) h.relay()
    view = { eye: V(-4.28, 1.5, door.z), yaw: -Math.PI / 2, pitch: -.04 }
    minutes = dawn + 90
    mains = 1
    yield pause(1)
    ui.dark(false, 3)
    yield pause(2.6)
    noise.click(V(-2.6, 1.2, .2))
    noise.mine(V(-2.4, 0, -.2), .35)
    yield pause(.6)
    noise.mine(V(-1.9, 0, 0), .4)
    yield pause(1)
    void noise.voice('hello2', V(-2, 1.4, 0), { gain: 1.2, muffled: .35 })
    ui.say('“欢迎回来。外面冷不冷？”', 4)
    yield pause(5)
    ui.say('你抬手敲门。', 3)
    noise.knock(doorAt, 0)
    yield pause(2.4)
    for (let i = 0; i < 4; i++) {
      noise.mine(V(-2 - i * .25, 0, -.4), .35)
      yield pause(.6)
    }
    ui.say('猫眼暗了一下。', 3)
    yield pause(2.4)
    void noise.voice('bye', V(-3, 1.4, door.z), { gain: 1.1, muffled: .3 })
    ui.say('“嗯，有事叫我。”', 3)
    yield pause(3)
    yield* finish('taken')
  }
  function* tooLate(): Act {
    over = true
    ui.task('')
    ui.say('五点了。', 3)
    noise.power(false)
    mains = 0
    yield pause(2)
    sound.latch(true)
    target.entry = 1
    yield pause(2.4)
    over = false
    it.wear(file.fake, 1)
    it.at.set(eye.x - ahead.x * .8, 0, eye.z - ahead.z * .8)
    yield* seize(function* () { yield* finish('none') })
  }

  const goal = () => done.has('hurry') ? '天快亮了。回 402，在门口决定不给谁开门' : file.sources >= 2 && !done.has('outage') ? '有两种线索了。对得上吗？趁灯还亮着，再看看' : settled() ? '线索够了。回 402，在门口决定不给谁开门' : file.sources ? '再找一种线索，和已有的对一对' : '找线索：问话、用书架上的相机拍照（去 406 冲洗）、看 405 的电视'
  const book = () => {
    sound.leaf()
    ui.read('笔记', file.notes, `胶卷剩 ${film3} 张　${shots.length + +!!behind ? `待冲洗 ${shots.length + +!!behind} 张　` : ''}${next.held ? '有 406 的钥匙' : '406 锁着，钥匙大概在 405'}`, null, 'book')
  }

  // ---- 毎フレーム ----
  const cast = shading(lift), shade = () => cast(it, bounce)

  // 検査用の早送り
  let haste = 1
  const swing = V(0, 0, -1), gaze = V(0, 0, 0)
  return {
    ready, ui, file,
    get on() { return on },
    // モニターに別の物を映している間は、普段の画面を焼き付けない
    get screening() { return screening },
    get ending() { return ending },
    get state() { return { minutes, mains, refuge, caught, pending: pending && pending - clock, foe: foe?.mode, coming, watched: foe?.watched, known: foe?.known, sources: file.sources, done: [...done], busy, over, siege, knocker, tray, film: film3, acts: acts.length, lungs, view: !!view } },
    // 検査用。時間と場面を飛ばす
    get tools() { const url = (c: HTMLCanvasElement) => c.toDataURL('image/jpeg', .9); return { dump: {
      tv: () => url(ghost().image as HTMLCanvasElement), behind: async () => url(lab.burn(await behind!)),
      print: async () => url(lab.burn(await shots[0].source, 944, 688, { ...shots[0].face, r: shots[0].face.r * 344 })),
      canvas: () => { let c: HTMLCanvasElement; model.units.atelier.art[next.canvas].traverse(o => { if (o instanceof T.Mesh) c ??= ((o.material as T.MeshStandardMaterial).map as T.CanvasTexture).image as HTMLCanvasElement }); return url(c!) },
    }, clear: () => { acts.length = 0 }, it, foe, nav, lab, noise, run, seize, outage, gap, outside, above, extraStep, trail, vacant, feed, arrive, wet, get shown() { return shown10 }, portrait, reflection, verdict, caller, shoot, bathe, note, finish, set minutes(m: number) { minutes = m }, set pending(p: number) { pending = p }, set lit(v: boolean) { lit = v }, set lull(s: number) { lull = clock + s }, set haste(k: number) { haste = k }, done } },
    warn(back: () => void) {
      ui.warn(ready, g => {
        walk.calm = gentle = g
        this.start()
      }, back)
    },
    start() {
      on = true
      h.begin()
      ui.start()
      h.show.idle = h.life.still = true
      h.show.stop()
      h.chat.quiet = h.visit.quiet = true
      use.spots.push(...spots)
      use.allow = allow
      Object.assign(target, { night: 1, lamp: 1, ceiling: 0, fairy: 1, curtain: 0, door: 0, entry: 0, privy: 0, gateA: 0, gateW: 0, gateD: 0, tv: 0, radio: 0, atelier: 1, washitsu: 1, darkroom: 1, bath: 1 })
      h.weather.choose('rain')
      hour.now = () => new Date(2026, 0, 1, 0, 0, minutes * 60)
      walk.view(-.6, .35, 1.2, -.05)
      lurk.value = 1
      ui.dark(true, 0)
      setTimeout(() => ui.dark(false, 3), 60)
      h.capture()
      run(evening())
    },
    // 触れた物より先に受け取るキー
    key(code: string) {
      if (!on || ending) return on
      if (ui.key(code)) return true
      if (code === 'Tab') {
        if (free() && done.has('letter')) book()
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
      if (over || view) return true
      if (code === 'KeyE' && own.held && !use.current && !walk.seat) {
        shoot()
        return true
      }
      // 普段の部屋の遊びは、今夜は効かない
      return ['KeyT', 'KeyR', 'KeyG', 'KeyZ'].includes(code)
    },
    // 紙を開いている間のクリックは、紙を畳む
    click() {
      if (!on || ending) return on
      return ui.fold()
    },
    release(code: string) {
      if (code !== 'Space' || !holding) return
      holding = false
      if (lungs < .3) noise.gasp()
    },
    expose() {
      if (!waiting) return
      waiting = false
      sound.shutter()
      const flash = document.getElementById('flash')!
      flash.classList.remove('on')
      void flash.offsetWidth
      flash.classList.add('on')
      ui.say(`拍下了${names[shots.at(-1)!.who]}。胶卷剩 ${film3} 张，去 406 冲洗。`, 4)
      if (!film3) setTimeout(() => own.held && own.carry(), 900)
    },
    // 住人が見つめる相手。本物は部屋に入ってきたそれを目で追い、偽物は気にも留めずこちらを見ている
    notice(who: Who): T.Vector3 | null {
      if (!on || over || who === file.fake || !it.group.visible || foe.floor !== 4 || !['prowl', 'chase', 'leave', 'listen'].includes(foe.mode)) return null
      const face = who === 'sister' ? her.face : host.face, near = who === 'sister' ? her.place : 'atelier'
      if (where(it.at.x, it.at.z) !== near) return null
      // 目の届く近さまで、向きを保って引き寄せる
      return gaze.copy(it.face).sub(face).setLength(Math.min(1.3, face.distanceTo(it.face))).add(face)
    },
    // 目の位置が決まった後、描く物を選ぶ前に呼ぶ
    look(dt: number) {
      if (!on) return
      if (view) {
        camera.position.copy(view.eye)
        camera.rotation.set(view.pitch + Math.sin(clock * .7) * .004, view.yaw, 0, 'YXZ')
        const fov = view.fov ?? 62
        if (camera.fov !== fov) {
          camera.fov = fov
          camera.updateProjectionMatrix()
        }
      }
      shudder(dt)
      quake = damp(quake, 0, 4.5, dt)
      if (quake > .01) {
        const k = quake * (gentle ? .35 : 1)
        camera.rotateZ(Math.sin(clock * 61) * .018 * k)
        camera.rotateX(Math.sin(clock * 47 + 1) * .014 * k)
        camera.position.x += Math.sin(clock * 53) * .012 * k
      }
      camera.updateMatrixWorld()
    },
    update(dt: number, visible: (place: Place) => boolean) {
      if (!on) return
      clock += dt * haste
      eye.copy(camera.position)
      camera.getWorldDirection(ahead)
      place = where(eye.x, eye.z)
      if (!ending && !over && !ui.reading) minutes += dt * haste * pace
      // 籠城の間は、終わるまで五時にならない
      if (siege && !over && target.night) minutes = Math.min(minutes, dawn - 1)
      refuge = walk.seat === den ? 'den' : place === 'bath' && storey.floor === 4 && live.privy.value < .2 && !target.privy ? 'bath' : null

      // 息。走ると上がり、止めている間は減る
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

      // 場面
      for (const a of [...acts]) {
        if (!acts.includes(a) || a.wait && !a.wait()) continue
        // 進めている場面には待ちが無い。捕まった時の片付けは、これを目印に自分だけを残す
        a.wait = null
        const r = a.act.next()
        if (!r.done) a.wait = r.value
        else if (acts.includes(a)) acts.splice(acts.indexOf(a), 1)
      }
      const quiet = !over && !siege && !foe.active && !ui.busy && !view && !busy && !knocker && !(tray === 'ready' && !held?.fact) && acts.every(a => a.aside)
      if (quiet && done.has('letter')) {
        // rest は来襲と停電だけを待たせる。静かな場面の間隔は lull
        const due = clock > rest
        if (due && !done.has('power') && done.has('caller') && !refuge && storey.floor === 4 && (minutes > dusk + 105 || file.sources >= 2 && (done.has('hunt') || !pending))) {
          done.add('power')
          run(outage())
        } else if (mains && !walk.seat && done.has('caller') && storey.floor === 4 && clock > lull && (!pending || pending > clock + (done.has('hunt') ? 0 : 5)) && hush()) {
          // 静かな場面の後は、ひと呼吸おいてから来る
          if (pending && !acts.at(-1)!.aside) pending = Math.max(pending, clock + 16)
        } else if (due && !done.has('portrait') && place === 'atelier' && mains && minutes > dusk + 10) {
          done.add('portrait')
          run(portrait(), true)
        } else if (due && !done.has('mirror') && place === 'bath' && mains && minutes > dusk + 40 && near(V(looking.x, looking.y, looking.z), 1.9, .75)) {
          done.add('mirror')
          run(reflection())
        } else if (due && mains && !own.held && done.has('caller') && storey.floor === 4 && clock - lastHunt > 30 && (pending ? clock > pending : clock - lastHunt > 120)) {
          pending = 0
          coming = true
          lastHunt = clock
          const goals = [place === 'room' || place === 'atelier' || place === 'washitsu' || place === 'darkroom' ? place : 'room', 'room'] as ('room' | 'atelier' | 'washitsu' | 'darkroom')[]
          const memory = !done.has('hunt') && saved.hide ? saved.hide : null
          if (!done.has('hunt')) {
            ui.say('有人上楼了。', 3)
            ui.task('躲起来：进浴室关上门，或者钻到 405 的被炉底下')
            alarm = 1
          }
          const first = !done.has('hunt'), by = !first && lift.idle && storey.floor === 4 && Math.random() < .45 ? 'lift' : 'stairs'
          done.add('hunt')
          // 部屋に居て戸が閉まっていれば、一度だけ、画面が先に知らせる
          if (!first && !done.has('feed') && place === 'room' && !target.entry && !walk.seat) {
            done.add('feed')
            coming = false
            run(feed())
          } else run(arrive(by, goals[0] === goals[1] ? ['room'] : goals, memory))
        }
      }
      if (foe.active && !scare) {
        lastHunt = clock
        rest = Math.max(rest, clock + 6)
      }
      if (foe.active || !mains || over) lull = Math.max(lull, clock + 6)
      if (alarm && foe.active) alarm = 2
      if (alarm === 2 && !foe.active && !over) {
        alarm = 0
        ui.task(goal())
      }
      if (!over && !siege && done.has('caller') && minutes > dawn - 45 && !done.has('hurry')) {
        done.add('hurry')
        ui.task(goal())
      }
      if (minutes >= dawn && !over && !siege && !ending && !view && !foe.active || minutes >= dawn + 10 && !over && !siege && !ending && !view) {
        // 停電の途中でも、朝は来る
        acts.length = 0
        tidy()
        ui.fold()
        ui.cancel()
        busy = ''
        foe.puppet()
        run(tooLate())
      }
      document.body.classList.toggle('hiding', !!refuge)
      if (foe.mode === 'listen' && refuge && !done.has('hush')) {
        done.add('hush')
        lungsHint = clock + 3.5
        ui.say('它在听。按住空格，别喘气。', 3)
      }
      // 隠れている間、探しながら声をかけてくる。一度の来襲で一回ずつ
      if (!foe.active) called = 0
      if (refuge && !scare && !(called & 1) && foe.mode === 'prowl' && it.at.distanceTo(eye) < 5.5) {
        called |= 1
        says(`${it.who}/hide`, it.face, { gain: 2.4, muffled: foe.muffled(eye) })
      }
      if (refuge && foe.mode === 'listen' && !(called & 2)) {
        called |= 2
        const who = it.who
        // 最初の時は、息を止める案内の方を残す
        run((function* (): Act {
          yield pause(2.2)
          if (foe.mode === 'listen' && refuge) says(`${who}/breath`, it.face, { gain: 1.5, quiet: lungsHint > clock })
        })(), true)
      }
      if (refuge && foe.active && !over && saved.hide !== refuge) keep({ hide: refuge })
      if (!refuge && !ui.busy && settled() && !done.has('enough') && quiet) {
        done.add('enough')
        ui.task(goal())
      }

      // テレビをしばらく見ていると、砂嵐の中の人に気づく
      tv = live.tv.value > .9 && place === 'washitsu' && near(tube, 2.7, .9) ? tv + dt : 0
      if (tv > .7 && !done.has('news') && !coming && !foe.active) {
        done.add('news')
        news = clock + 5.4
        says('painter/news', tube, { gain: 1.7, speaker: true })
      }
      if (tv > 2.2 && clock > news && !file.facts.some(f => f.kind === 'tv')) {
        ui.say(`雪花里站着一个人。看轮廓，是${names[file.shown]}。`, 5)
        note({ kind: 'tv', who: file.shown })
      }

      // それ
      const prey = { at: eye, loud, hidden: refuge, holding, floor: storey.floor }
      if (!over) foe.update(dt, prey)
      if (it.group.visible) shade()
      wet.update(dt * haste, storey.floor === 4)
      h.holder.visible = it.group.visible && foe.floor === storey.floor && visible(where(it.at.x, it.at.z))
      const far = it.group.visible && foe.floor === storey.floor ? it.at.distanceTo(tmp.copy(eye).setY(0)) : 99, close = foe.active && foe.mode !== 'puppet' ? clamp(1.15 - far / 6.5, 0, 1) : 0
      // 近くを通ると灯りが揺らぐ
      if (close > .35 && mains && Math.random() < dt * (gentle ? .4 : 2.2) * close) drop(.05 + Math.random() * .08)

      // 電気
      dip = Math.max(0, dip - dt)
      const want = dip > 0 ? 0 : mains, was = shown
      shown = gentle ? damp(shown, want, 7, dt) : want
      if (Math.abs(shown - want) < .01) shown = want
      if (shown !== was) {
        shine.power.value = shown
        h.relight()
      }
      dead = Math.max(0, dead - dt)
      swing.lerp(tmp.copy(ahead), 1 - Math.exp(-11 * dt)).normalize()
      torch.at.value.copy(eye).add(tmp.set(.12, -.13, 0).applyQuaternion(camera.quaternion))
      torch.to.value.copy(swing)
      torch.on.value = damp(torch.on.value, lit && !view && dead <= 0 ? .92 + Math.sin(clock * 31) * .02 + (Math.random() < .015 ? -.5 : 0) : 0, 26, dt)

      const level = clamp(.16 + (foe.active ? .22 : 0) + close * .6 + (mains ? 0 : .18) + (siege ? .35 : 0), 0, 1)
      noise.update(dt, { level: ending ? 0 : level, close, breath: clamp(.12 + tired * .8 + (foe.active ? .22 : 0) + (lungs < .4 ? .4 : 0), 0, 1), holding, at: foe.active && it.group.visible && !foe.watched && foe.floor === storey.floor ? it.face : null, muffled: foe.muffled(eye) })
      tear = Math.max(0, tear - dt * 1.3)
      film.tear.value = tear * (gentle ? .3 : 1)
      film.fear.value = damp(film.fear.value, clamp(.42 + level * .5, 0, 1), 2, dt)
      const h24 = Math.floor(minutes / 60) % 24, m = Math.floor(minutes % 60)
      ui.clock(ending || over && ui.root.querySelector('.front') ? '' : `${h24}:${String(Math.floor(m / 5) * 5).padStart(2, '0')}`)
    },
    // 目の慣れ。夜の部屋を普段より暗く見せ、停電では手電の明るさに合わせる
    bright(aim: number) {
      if (!on) return aim
      const p = shine.power.value
      return lerp(torch.on.value > .3 ? 2.1 : 3.2, aim * .72, smoothstep(p, 0, 1))
    },
  }
}
export type Night = ReturnType<typeof nightfall>

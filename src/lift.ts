import * as T from 'three'
import { ball, block, box, glow, label, mesh, rod, slab, turned } from './parts'
import { dark, steel } from './hall'
import { elevator, hall } from './layout'
import type { Sound } from './sound'
import { live, shine, target } from './state'

const { x, w, top, x0, x1, z0, z1, h } = elevator
const mid = (z0 + z1) / 2, front = hall.z1

// かごの中は廊下の探針の外なので、材質に印を付けて別の照らし方にする
function cab(color: T.ColorRepresentation, roughness: number, metalness: number) {
  const m = new T.MeshStandardMaterial({ color, roughness, metalness })
  m.userData = { cab: true, dress: () => {} }
  return m
}

// 実行時に表示を切り替える小物。batch 後は userData.live を使う
function piece(g: T.Object3D) {
  const s = new T.Group()
  s.userData.dynamic = true
  g.add(s)
  return s
}

function digit(text: string, arrow = 0) {
  return label(256, 192, c => {
    c.fillStyle = '#0b0b0c'
    c.fillRect(0, 0, 256, 192)
    c.fillStyle = '#ff9a3c'
    c.textAlign = 'center'
    c.font = '700 132px "Helvetica Neue", sans-serif'
    c.fillText(text, 168, 142)
    if (!arrow) return
    c.beginPath()
    c.moveTo(62, arrow > 0 ? 58 : 130)
    c.lineTo(98, arrow > 0 ? 126 : 62)
    c.lineTo(26, arrow > 0 ? 126 : 62)
    c.fill()
  }, 1.7)
}

// 表示器。数字と矢印の組み合わせを全部作っておき、一枚だけ見せる
function display(g: T.Object3D, at: T.Vector3, yaw: number) {
  const faces = new Map<string, T.Group>()
  for (const n of elevator.floors) for (const arrow of [0, 1, -1]) {
    const s = piece(g)
    mesh(s, new T.PlaneGeometry(.1, .075), digit(String(n), arrow), at.x, at.y, at.z, 0, yaw)
    faces.set(`${n}/${arrow}`, s)
  }
  return faces
}

export function buildLift(g: T.Group) {
  // かご
  const wall = cab(0xb9b6af, .42, .6), seam = cab(0x55534f, .5, .4), floor = cab(0x7a746b, .72, .05), roof = cab(0xe8e6e0, .6, .05)
  box(g, floor, x, -.01, mid, x1 - x0, .02, z1 - z0)
  box(g, roof, x, h + .01, mid, x1 - x0, .02, z1 - z0)
  for (const e of [-1, 1]) box(g, wall, e < 0 ? x0 - .01 : x1 + .01, h / 2, mid, .02, h, z1 - z0)
  box(g, wall, x, h / 2, z1 + .01, x1 - x0, h, .02)
  // 前の壁の内側は廊下の突き当たりの壁の裏と同じ面になるので、わずかに手前へ出す
  for (const [a, b] of [[x0, x - w / 2], [x + w / 2, x1]]) box(g, wall, (a + b) / 2, h / 2, z0 - .0045, b - a, h, .011)
  box(g, wall, x, (top + h) / 2, z0 - .0045, w, h - top, .011)
  for (const k of [-1, 0, 1]) box(g, seam, x + k * .4, h / 2, z1 - .0005, .004, h, .001)
  for (const e of [-1, 1]) for (const k of [-1, 1]) box(g, seam, e < 0 ? x0 + .0005 : x1 - .0005, h / 2, mid + k * .43, .001, h, .004)
  // 床の縞板と巾木
  for (let i = 0; i < 9; i++) box(g, seam, x, .0005, z0 + .1 + i * .14, x1 - x0 - .04, .001, .006)
  for (const e of [-1, 1]) box(g, cab(0x2f2e2c, .6, .3), e < 0 ? x0 + .004 : x1 - .004, .05, mid, .008, .1, z1 - z0)
  box(g, cab(0x2f2e2c, .6, .3), x, .05, z1 - .004, x1 - x0, .1, .008)
  // 天井の照明
  slab(g, roof, x, h - .006, mid, .86, .012, .9, .004)
  mesh(g, new T.PlaneGeometry(.8, .84), glow(0xfff3df, 4.2, 'cab'), x, h - .0125, mid, Math.PI / 2)
  // 手すり
  rod(g, steel, x0 + .16, .88, z1 - .05, x1 - .16, .88, z1 - .05, .016, 16)
  for (const bx of [x0 + .2, x1 - .2]) rod(g, steel, bx, .88, z1 - .05, bx, .88, z1, .008, 10)
  rod(g, steel, x0 + .05, .88, z0 + .35, x0 + .05, .88, z1 - .16, .016, 16)
  for (const bz of [z0 + .4, z1 - .2]) rod(g, steel, x0 + .05, .88, bz, x0, .88, bz, .008, 10)
  // 天井の換気口と防犯カメラ
  const slot = cab(0x2a2927, .7, .2)
  for (const e of [-1, 1]) for (let i = 0; i < 9; i++) box(g, slot, x + e * .5, h - .0008, mid - .4 + i * .1, .05, .001, .006)
  const shade = cab(0x1b1d22, .08, .3), mount = cab(0xe9e7e1, .45, .05)
  turned(g, mount, x0 + .1, h - .018, z1 - .1, [[0, 0], [.055, 0], [.058, .012], [.06, .018], [0, .018]], 32)
  mesh(g, new T.SphereGeometry(.042, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), shade, x0 + .1, h - .018, z1 - .1)
  // 左の壁の掲示枠
  const lx = x0 + .004, rim = cab(0x8e8c86, .35, .8)
  slab(g, rim, lx, 1.52, mid + .1, .008, .4, .32, .003)
  mesh(g, new T.PlaneGeometry(.29, .37), label(580, 740, c => {
    c.fillStyle = '#f7f5ef'
    c.fillRect(0, 0, 580, 740)
    c.fillStyle = '#c23b2e'
    c.beginPath()
    c.arc(290, 120, 74, 0, 7)
    c.fill()
    c.fillStyle = '#f7f5ef'
    c.beginPath()
    c.arc(290, 120, 58, 0, 7)
    c.fill()
    c.fillStyle = '#333'
    c.fillRect(236, 112, 108, 18)
    c.strokeStyle = '#c23b2e'
    c.lineWidth = 16
    c.beginPath()
    c.moveTo(248, 78)
    c.lineTo(332, 162)
    c.stroke()
    c.fillStyle = '#c23b2e'
    c.textAlign = 'center'
    c.font = '700 52px "Hiragino Sans", sans-serif'
    c.fillText('館内禁煙', 290, 252)
    c.fillStyle = '#2e5f8a'
    c.fillRect(40, 300, 500, 4)
    c.font = '700 38px "Hiragino Sans", sans-serif'
    c.fillText('排水管清掃のお知らせ', 290, 372)
    c.fillStyle = '#333'
    c.font = '28px "Hiragino Sans", sans-serif'
    c.textAlign = 'left'
    ;['日時　1 月 14 日（木）', '　　　9:30 〜 16:00', '作業員が各住戸に伺い、', '台所・浴室・洗面所の', '排水管を高圧洗浄します。', '', '　　　　　　　　管理組合'].forEach((t, i) => c.fillText(t, 56, 432 + i * 42))
  }), lx + .0045, 1.52, mid + .1, 0, Math.PI / 2)
  // 操作盤。右の壁、戸口の脇
  const px = x1 - .006, pz = z0 + .3
  slab(g, cab(0x9d9b96, .3, .9), px, 1.08, pz, .012, .56, .2, .004)
  const keys: [string, number, number][] = [['4', 1.28, 0], ['3', 1.2, 0], ['2', 1.12, 0], ['1', 1.04, 0], ['◀▶', .92, -.045], ['▶◀', .92, .045]]
  const at: Record<string, T.Vector3> = {}, lit: Record<string, T.Group> = {}
  for (const [name, y, dz] of keys) {
    const z = pz + dz
    at[name] = new T.Vector3(px - .01, y, z)
    mesh(g, new T.CylinderGeometry(.021, .021, .008, 32), steel, px - .008, y, z, 0, 0, Math.PI / 2)
    mesh(g, new T.PlaneGeometry(.024, .024), label(96, 96, c => {
      c.fillStyle = '#b9bab8'
      c.fillRect(0, 0, 96, 96)
      c.fillStyle = '#26272a'
      c.textAlign = 'center'
      c.font = `700 ${name.length > 1 ? 38 : 64}px "Helvetica Neue", sans-serif`
      c.fillText(name, 48, name.length > 1 ? 62 : 70)
    }), px - .0125, y, z, 0, -Math.PI / 2)
    const s = lit[name] = piece(g)
    mesh(s, new T.TorusGeometry(.0215, .0024, 8, 36), glow(0xffb05a, 3, 'hall'), px - .0125, y, z, 0, -Math.PI / 2)
    // 点字。数字ごとに点の並びを変える
    const dots = ({ '1': [0], '2': [0, 1], '3': [0, 3], '4': [0, 3, 4], '◀▶': [0, 2, 3, 5], '▶◀': [1, 2, 4, 5] } as Record<string, number[]>)[name]
    for (const d of dots) ball(g, steel, px - .0122, y + .006 - (d % 3) * .006, z - .033 - Math.floor(d / 3) * .006, .0012)
  }
  // 非常呼び出し。黄色いボタンと通話口
  at['call'] = new T.Vector3(px - .01, .855, pz)
  mesh(g, new T.CylinderGeometry(.021, .021, .008, 32), cab(0xe8b923, .35, .1), px - .008, .855, pz, 0, 0, Math.PI / 2)
  mesh(g, new T.PlaneGeometry(.026, .026), label(96, 96, c => {
    c.fillStyle = '#e8b923'
    c.fillRect(0, 0, 96, 96)
    c.fillStyle = '#26272a'
    c.beginPath()
    c.moveTo(22, 66)
    c.quadraticCurveTo(26, 22, 48, 20)
    c.quadraticCurveTo(70, 22, 74, 66)
    c.closePath()
    c.fill()
    c.fillRect(16, 64, 64, 8)
    c.beginPath()
    c.arc(48, 80, 8, 0, 7)
    c.fill()
  }), px - .0125, .855, pz, 0, -Math.PI / 2)
  for (let i = 0; i < 12; i++) ball(g, cab(0x2a2b2e, .6, .2), px - .0121, 1.33 + (i % 3) * .009 - .009, pz - .025 + Math.floor(i / 3) * .016, .0022)
  mesh(g, new T.PlaneGeometry(.11, .045), label(440, 180, c => {
    c.fillStyle = '#f4f1e6'
    c.fillRect(0, 0, 440, 180)
    c.fillStyle = '#2e5f8a'
    c.textAlign = 'center'
    c.font = '700 60px "Hiragino Sans", sans-serif'
    c.fillText('1F 管理人室', 220, 80)
    c.fillStyle = '#333'
    c.font = '40px "Hiragino Sans", sans-serif'
    c.fillText('受付 9:00〜17:00', 220, 146)
  }), px - .0126, 1.0, pz + .055, 0, -Math.PI / 2, .05)
  mesh(g, new T.PlaneGeometry(.12, .08), label(360, 240, c => {
    c.fillStyle = '#eef3f6'
    c.fillRect(0, 0, 360, 240)
    c.strokeStyle = '#2e5f8a'
    c.lineWidth = 8
    c.strokeRect(10, 10, 340, 220)
    c.fillStyle = '#2e5f8a'
    c.textAlign = 'center'
    c.font = '700 34px "Hiragino Sans", sans-serif'
    c.fillText('昇降機定期検査済証', 180, 70)
    c.fillStyle = '#333'
    c.font = '26px "Hiragino Sans", sans-serif'
    ;['定員 6 名　積載 450 kg', '検査日 2026 年 11 月'].forEach((t, i) => c.fillText(t, 180, 128 + i * 48))
  }), px - .0126, 1.5, pz, 0, -Math.PI / 2)
  // かごの戸と乗り場の戸。左右一組ずつ同じ組で動かす
  const brushed = cab(0xb9b6af, .42, .6), outer = new T.MeshStandardMaterial({ color: 0xb4b2ac, roughness: .4, metalness: .85 })
  const leaves = [-1, 1].map(e => {
    const s = piece(g)
    s.position.x = x + e * w / 4
    box(s, outer, 0, top / 2, front + .02, w / 2 - .003, top - .014, .012)
    box(s, brushed, 0, top / 2, z0 + .008, w / 2 - .003, top - .014, .012)
    // 戸先の光電センサー
    const edgeX = -e * (w / 4 - .009)
    box(s, cab(0x1f2023, .5, .3), edgeX, top / 2, z0 + .016, .014, top - .12, .006)
    for (let i = 0; i < 14; i++) box(s, glow(0xff3b26, .6, 'cab'), edgeX, .12 + i * .13, z0 + .0195, .003, .003, .001)
    return { s, e }
  })
  for (const z of [front - .08, front - .06, front - .04, front - .02, front + .02, front + .04, front + .06, front + .08]) box(g, cab(0x55534f, .6, .5), x, z < front ? .0115 : .0062, z, w - .02, .001, .004)
  // 到着灯。乗り場の表示器の両脇に、上りと下りの三角
  const lantern = Object.fromEntries(([['up', 1, 0x9fe8b8], ['down', -1, 0xff8a3a]] as const).map(([key, dir, color]) => {
    const lx = x + dir * -.2, tri = new T.CircleGeometry(.028, 3)
    mesh(g, tri, cab(0x1a1a1c, .3, .2), lx, top + .06, front - .051, 0, Math.PI, dir * Math.PI / 2)
    const s = piece(g)
    mesh(s, tri, glow(color, 3.2, 'hall'), lx, top + .06, front - .0515, 0, Math.PI, dir * Math.PI / 2)
    return [key, s]
  })) as Record<'up' | 'down', T.Group>
  const panel = new T.Vector3(x + .02, top + .06, front - .052), inside = new T.Vector3(x, top + .12, z0 + .002)
  const outside = display(g, panel, Math.PI), above = display(g, inside, 0)
  // 乗り場の呼びボタン。上と下
  const bx = hall.x1 - .13, calls = [1.12, 1.05].map(y => {
    const s = piece(g)
    mesh(s, new T.TorusGeometry(.0185, .0018, 8, 36), glow(0xffb05a, 3, 'hall'), bx, y, front - .019)
    return s
  })
  // 壁と戸の当たり。戸は開くと 99 へ逃がす
  const t = .1
  for (const [a, b] of [[hall.x0 - .2, x - w / 2], [x + w / 2, hall.x1 + .2]]) block((a + b) / 2, front + t / 2, b - a, t)
  for (const e of [-1, 1]) block(e < 0 ? x0 - .03 : x1 + .03, mid, .06, z1 - z0 + .1)
  const gate = block(x, front + .05, w, .1)
  return { leaves, outside, above, lit, at, calls, gate, lantern, button: new T.Vector3(bx, 1.085, front - .02) }
}

export type Lift = ReturnType<typeof buildLift>

// 今どの階の廊下を見せているか。自分の部屋は 4 階
export const storey = { floor: 4 }

const hold = 5, crawl = 1.7, settle = 1.1

export function liftControl(parts: Lift, sound: Sound, say: (text: string) => void, onFloor: (floor: number) => void) {
  const show = (g: T.Group, on: boolean) => ((g.userData.live ?? g) as T.Group).visible = on
  let car = 3, from = 3, goal: number | null = null, clock = 0, trip = 0, wait = 0, inside = false, near = false
  let phase: 'shut' | 'open' | 'closing' | 'moving' = 'shut'
  const queue: number[] = []
  let pace = 1, called = 0, heading = 0, flash = 1, sway = 0, rings = 0
  // 非常呼び出しに出る管理人の返事。押すたびに次へ進む
  const replies = [
    '对讲机里传来管理员的声音：“这里是管理中心，请问出什么事了？”……“按错了？没关系，祝您愉快。”',
    '“又是您呀。电梯一切正常，请放心。”',
    '“……管理员现在去巡楼了，有事请到一楼管理人室。”',
  ]
  // 乗っているか、かごが自分の階に居るときだけ戸や合図の音が聞こえる
  const heard = () => inside || car === storey.floor
  const open = (keep = hold) => {
    if (phase === 'moving') return
    if (phase === 'shut' && heard()) sound.doors(true)
    phase = 'open'
    target.lift = 1
    wait = keep
  }
  const request = (n: number) => {
    if (n === car && phase !== 'moving') return open()
    if (!queue.includes(n) && goal !== n) queue.push(n)
    if (phase === 'open') wait = Math.min(wait, .9)
  }
  const departs = () => {
    goal = queue.shift() ?? null
    if (goal === null) return
    from = car
    trip = settle + crawl * pace * Math.abs(goal - from)
    clock = 0
    phase = 'moving'
    // 乗っていれば、戸が閉じている間に廊下を差し替える
    if (inside) onFloor(goal)
  }
  const arrive = () => {
    car = goal!
    goal = null
    const [low, high] = [elevator.floors[0], elevator.floors.at(-1)!]
    heading = car === high ? -1 : car === low ? 1 : car === storey.floor && called ? called : queue.length ? Math.sign(queue[0] - car) : Math.sign(car - from)
    sound.lift(0)
    if (heard()) sound.arrive(heading)
    flash = 0
    if (car === storey.floor) called = 0
    phase = 'shut'
    open()
  }
  const refresh = () => {
    const shown = phase === 'moving' ? Math.round(from + (goal! - from) * T.MathUtils.smootherstep(clock / trip, 0, 1)) : car
    const arrow = phase === 'moving' ? Math.sign(goal! - from) : 0
    for (const faces of [parts.outside, parts.above]) for (const [key, g] of faces) show(g, key === `${shown}/${arrow}`)
    for (const n of elevator.floors) show(parts.lit[n], queue.includes(n) || goal === n && inside)
    show(parts.lit['◀▶'], phase === 'open' && wait > hold - .4)
    show(parts.lit['▶◀'], phase === 'closing' && live.lift.value > .85)
    parts.calls.forEach((g, i) => show(g, called === (i ? -1 : 1)))
    const here = phase !== 'moving' && phase !== 'shut' && car === storey.floor
    show(parts.lantern.up, here && heading > 0)
    show(parts.lantern.down, here && heading < 0)
  }
  const spots = [
    ...[1, -1].map(dir => ({
      at: parts.button.clone().setY(dir > 0 ? 1.12 : 1.05), reach: 1.4, size: .05, show: () => !inside,
      text: () => dir > 0 ? '按上行键' : '按下行键',
      use: () => {
        sound.click()
        if (car === storey.floor && phase !== 'moving') return open()
        called = dir
        request(storey.floor)
      },
    })),
    ...elevator.floors.map(n => ({
      at: parts.at[n], reach: 1.2, size: .03, show: () => inside, text: () => `去 ${n} 楼`,
      use: () => {
        sound.click()
        request(n)
      },
    })),
    { at: parts.at['call'], reach: 1.2, size: .03, show: () => inside, text: () => '按紧急呼叫', use: () => {
      sound.click()
      sound.beep(true)
      const line = replies[Math.min(rings++, replies.length - 1)]
      setTimeout(() => say(line), 2000)
    } },
    { at: parts.at['◀▶'], reach: 1.2, size: .03, show: () => inside, text: () => '开门', use: () => {
      sound.click()
      if (phase !== 'moving') open(3)
    } },
    { at: parts.at['▶◀'], reach: 1.2, size: .03, show: () => inside, text: () => '关门', use: () => {
      sound.click()
      if (phase === 'open') wait = 0
    } },
  ]
  return {
    spots,
    button: parts.button,
    key: (n: number) => parts.at[n],
    // 人が乗っていなくても呼べる。妹が自分で乗り降りするときに使う
    summon(n: number, dir: number) {
      if (car === n && phase !== 'moving') return open()
      if (n === storey.floor) called = dir
      request(n)
    },
    send: (n: number) => request(n),
    // 戸を開けたまま待たせる
    keep(s: number) {
      if (phase === 'open') wait = Math.max(wait, s)
    },
    get opened() { return phase === 'open' && live.lift.value > .9 },
    get closed() { return phase === 'moving' || phase === 'shut' && live.lift.value < .02 },
    get idle() { return phase === 'shut' && !queue.length && goal === null },
    get car() { return car },
    // 走る遅さ。第一夜では、かごがなかなか来ない
    set pace(k: number) { pace = k },
    park(n: number) {
      if (phase === 'shut') car = n
    },
    get moving() { return phase === 'moving' },
    get inside() { return inside },
    // 乗っている人の目の高さのずれ。動き出しで沈み、止まり際に浮く
    get sway() { return inside ? sway : 0 },
    update(dt: number, eye: T.Vector3) {
      inside = eye.z > front + .12 && Math.abs(eye.x - x) < x1 - x
      // 戸口に立っている間は閉めない
      near = Math.abs(eye.x - x) < w / 2 + .15 && eye.z > front - .45 && eye.z < z0 + .3
      if (phase === 'open') {
        if (!near) wait -= dt
        if (wait <= 0) {
          phase = 'closing'
          target.lift = 0
          if (heard()) {
            sound.closing()
            sound.doors(false)
          }
        }
      } else if (phase === 'closing') {
        if (near && live.lift.value < .97) {
          sound.doors(true)
          open(2.5)
        }
        else if (live.lift.value < .01) phase = 'shut'
      } else if (phase === 'shut') {
        if (queue.length) departs()
      } else {
        clock += dt
        sound.lift(Math.max(0, Math.min(1, clock / .6, (trip - clock) / .6)) * (inside ? 1 : .3))
        if (clock >= trip) arrive()
      }
      if (phase === 'moving') {
        const dir = Math.sign(goal! - from), bump = (t: number) => t > 0 && t < 1 ? Math.sin(Math.PI * t) : 0
        sway = -dir * .011 * (bump(clock / .9) - bump((trip - clock) / .9)) + .0006 * Math.sin(clock * 71) * Math.sin(clock * 3.1)
      } else sway = T.MathUtils.damp(sway, 0, 8, dt)
      sound.cabin(inside ? 1 : 0)
      // 止まった瞬間に天井灯がわずかに揺らぐ
      flash = Math.min(1, flash + dt / .18)
      shine.cab.value = 1 - .4 * Math.sin(Math.PI * flash)
      parts.gate.z = live.lift.value > .8 ? 99 : front + .05
      for (const { s, e } of parts.leaves) {
        const g = (s.userData.live ?? s) as T.Group
        g.position.x = x + e * w / 4 * (1 + 2 * live.lift.value)
      }
      refresh()
    },
  }
}

export type LiftControl = ReturnType<typeof liftControl>

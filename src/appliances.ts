import * as T from 'three'
import { length, max, mix, mx_noise_float, normalView, normalize, positionLocal, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl'
import { at, ball, box, glow, label, mesh, moving, paint, random, rod, slab, tube, turned } from './parts'
import { dye, frost, printed, shade, sticker, tint, wrap, type Finish } from './pantry'
import { live, steamy, wash } from './state'
import { wood } from './finishes'
import { room } from './layout'

const { z1 } = room
export const counter = { x: -2.3, z: z1 - .28, w: 1.56 }
export const sink = { x: counter.x - .42, z: counter.z, w: .45, d: .33, floor: .7 }
export const spoutEnd = new T.Vector3(sink.x, 1.05, counter.z + .06)
export const burner = { x: counter.x + .51, y: .924, z: counter.z }
export const fridge = { x: -1.2, front: z1 - .56 }

const steel = paint(0xb3b4b2, .28, .9), dark = paint(0x252423, .35, .3)
export function worktop(g: T.Group) {
  const { x, z, w } = counter, { x: sx, d: sd, w: sw, floor } = sink, top = .8875
  const face = wood(0xd9c3a3, .5), basin = paint(0x9b9e9d, .3, .9)
  box(g, face, x, .38, z + .02, w, .62, .52)
  const x0 = x - w / 2 - .01, x1 = x + w / 2 + .01, a = sx - sw / 2, b = sx + sw / 2, c = z - sd / 2, d = z + sd / 2
  for (const [l, r] of [[x0 + .01, a - .012], [b + .012, x1 - .01]]) box(g, face, (l + r) / 2, .77, z + .02, r - l, .16, .52)
  // 流しの穴を残して天板を四枚に分ける
  for (const [l, r, n, f] of [[x0, a, z - .29, z + .29], [b, x1, z - .29, z + .29], [a, b, z - .29, c], [a, b, d, z + .29]]) {
    box(g, steel, (l + r) / 2, top - .0175, (n + f) / 2, r - l, .035, f - n)
  }
  for (const e of [-1, 1]) {
    box(g, basin, sx + e * (sw / 2 + .003), (top + floor) / 2 - .001, z, .006, top - floor, sd + .012)
    box(g, basin, sx, (top + floor) / 2 - .001, z + e * (sd / 2 + .003), sw, top - floor, .006)
    box(g, steel, sx + e * (sw / 2 + .006), top + .001, z, .014, .004, sd + .026)
    box(g, steel, sx, top + .001, z + e * (sd / 2 + .006), sw + .026, .004, .014)
  }
  box(g, basin, sx, floor - .003, z, sw, .006, sd)
  mesh(g, new T.TorusGeometry(.036, .004, 8, 36), steel, sx, floor + .001, z, Math.PI / 2)
  mesh(g, new T.CircleGeometry(.034, 32), dark, sx, floor + .0012, z, -Math.PI / 2)
  for (let i = 0; i < 6; i++) box(g, steel, sx, floor + .0016, z, .064, .0012, .003, 0, i * Math.PI / 6)
  // 置きっぱなしの皿とスポンジ
  turned(g, paint(0xe9e6dc, .2, 0), sx - .12, floor + .001, z - .05, [[0, 0], [.05, 0], [.083, .016], [.08, .018], [.048, .005], [0, .004]], 40)
  slab(g, paint(0xe2c14a, .95, 0), b + .06, top + .012, z + .19, .085, .022, .055, .006, 0, .2)
  slab(g, paint(0x4f7d4c, .98, 0), b + .06, top + .026, z + .19, .085, .007, .055, .003, 0, .2)

  const tap = paint(0xd0d0cc, .15, 1)
  turned(g, tap, sx, top - .001, z + .22, [[0, 0], [.027, 0], [.027, .006], [.019, .014], [0, .014]], 36)
  rod(g, tap, sx, .885, z + .22, sx, 1.1, z + .22, .014, 20)
  mesh(g, new T.TorusGeometry(.08, .011, 12, 32, Math.PI), tap, sx, 1.1, z + .14, 0, Math.PI / 2)
  rod(g, tap, sx, 1.1, z + .06, sx, 1.05, z + .06, .011, 16)
  const lever = moving(g, sx + .014, .965, z + .22)
  rod(lever, tap, 0, 0, 0, .02, 0, 0, .011, 16)
  rod(lever, tap, .018, 0, 0, .07, .035, 0, .0052, 12)
  ball(lever, tap, .07, .035, 0, .0062)
  return lever
}

export function stove(g: T.Group) {
  const { x, z } = counter, iron = paint(0x17181a, .55, .5), red = paint(0xc9573c, .4, 0)
  slab(g, dark, x + .4, .9, z, .46, .03, .36, .006)
  for (const dx of [-.11, .11]) {
    const bx = x + .4 + dx
    turned(g, iron, bx, .915, z, [[0, 0], [.046, 0], [.046, .012], [.04, .016], [0, .016]], 40)
    mesh(g, new T.TorusGeometry(.082, .003, 8, 40), steel, bx, .9165, z, Math.PI / 2)
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + .785, [c, s] = [Math.cos(a), Math.sin(a)]
      rod(g, iron, bx + c * .03, .943, z + s * .03, bx + c * .094, .943, z + s * .094, .0035, 8)
      rod(g, iron, bx + c * .094, .943, z + s * .094, bx + c * .094, .915, z + s * .094, .0035, 8)
    }
  }
  const dial = (dx: number) => {
    const k = moving(g, x + .4 + dx, .9, z - .18)
    mesh(k, new T.CylinderGeometry(.014, .016, .016, 28), steel, 0, 0, -.008, Math.PI / 2)
    box(k, paint(0xc9573c, .5, 0), 0, .008, -.0165, .0025, .01, .001)
    return k
  }
  dial(-.11)
  const knob = dial(.11)
  // やかん。沸くと蓋と胴が震える
  const kettle = moving(g, burner.x, .947, z)
  const side = new T.SplineCurve([[.08, 0], [.094, .012], [.099, .036], [.091, .075], [.07, .102], [.045, .115]].map(p => new T.Vector2(...p as [number, number])))
  turned(kettle, red, 0, 0, 0, [[0, 0], ...side.getPoints(26).map(p => [p.x, p.y] as [number, number]), [.045, .117], [.03, .122], [0, .124]], 64)
  ball(kettle, dark, 0, .13, 0, .013)
  mesh(kettle, new T.TorusGeometry(.065, .007, 10, 32, Math.PI), dark, 0, .11, 0)
  rod(kettle, red, -.08, .055, 0, -.14, .105, 0, .012, 16)
  mesh(kettle, new T.TorusGeometry(.0105, .0025, 8, 20), steel, -.14, .105, 0, Math.PI / 2, .87)
  return { knob, kettle }
}

// 庫内灯の届き方。materials.ts が向きと隅の暗さを計算する
export const caves = {
  fridge: { lamp: [fridge.x, 1.3, z1 - .37], fall: 2.2, lo: [fridge.x - .225, .677, fridge.front + .06], hi: [fridge.x + .225, 1.322, z1 - .05], levels: [.8625, 1.0925] },
  oven: { lamp: [fridge.x - .07, 1.585, z1 - .3], fall: 16, lo: [fridge.x - .115, 1.396, z1 - .428], hi: [fridge.x + .205, 1.604, z1 - .12], levels: [] },
}

// 穴のあいた枠。手前の面が z = 0、奥へ depth
function frame(g: T.Object3D, mat: T.Material, w: number, h: number, hole: [number, number, number, number], depth: number, r: number, x: number, y: number, z: number) {
  const b = .0025, a = w / 2 - b, c = h / 2 - b, s = new T.Shape()
  s.moveTo(-a + r, -c)
  s.lineTo(a - r, -c)
  s.absarc(a - r, -c + r, r, -Math.PI / 2, 0, false)
  s.lineTo(a, c - r)
  s.absarc(a - r, c - r, r, 0, Math.PI / 2, false)
  s.lineTo(-a + r, c)
  s.absarc(-a + r, c - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(-a, -c + r)
  s.absarc(-a + r, -c + r, r, Math.PI, Math.PI * 1.5, false)
  const [hx, hy, hw, hh] = hole, cut = new T.Path()
  cut.moveTo(hx - hw / 2 - b, hy - hh / 2 - b)
  cut.lineTo(hx - hw / 2 - b, hy + hh / 2 + b)
  cut.lineTo(hx + hw / 2 + b, hy + hh / 2 + b)
  cut.lineTo(hx + hw / 2 + b, hy - hh / 2 - b)
  cut.closePath()
  s.holes.push(cut)
  return mesh(g, new T.ExtrudeGeometry(s, { depth: depth - b * 2, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 10 }), mat, x, y, z + b)
}

// 細かな穴の並ぶ金網越しの窓。温まると内側が曇る
function ovenWindow() {
  const net = label(816, 510, c => {
    c.clearRect(0, 0, 816, 510)
    c.fillStyle = 'rgba(7,8,9,.9)'
    c.fillRect(0, 0, 816, 510)
    c.globalCompositeOperation = 'destination-out'
    c.fillStyle = 'rgba(0,0,0,.93)'
    for (let y = 0; y < 73; y++) for (let x = 0; x < 117; x++) {
      c.beginPath()
      c.arc(x * 7 + (y % 2 ? 3.5 : 0), y * 7 + 5, 2.75, 0, 7)
      c.fill()
    }
  })
  net.transparent = true
  net.depthWrite = false
  net.roughness = .07
  net.side = T.DoubleSide
  net.userData.dress = (n: any) => {
    const st: any = uv(), tone: any = texture(net.map!, st), p: any = vec3(st.mul(vec2(9, 6)), 0)
    const edge: any = smoothstep(.1, .75, length(st.sub(vec2(.5, .3)))), cloud: any = mx_noise_float(p).mul(.35).add(.65)
    const fog: any = (steamy as any).mul(edge).mul(cloud).mul(.9)
    n.colorNode = mix(tone.rgb, vec3(.5), fog)
    n.opacityNode = max(tone.a, fog)
    n.emissiveNode = vec3(1, .72, .4).mul(fog).mul(live.oven).mul(.1)
  }
  return net
}

function microwave(g: T.Group) {
  const { x } = fridge, front = z1 - .45, cabinet = paint(0x2d2c2a, .4, .2), black = paint(0x161617, .3, .25)
  const cx = x + .045, lo = 1.396, hi = 1.604, near = front + .022, far = z1 - .12
  frame(g, cabinet, .46, .26, [.045, 0, .32, hi - lo], .338, .014, x, 1.5, near)
  box(g, cabinet, x, 1.5, z1 - .098, .44, .24, .012)
  // 脚と側面の放熱口
  for (const e of [-1, 1]) for (const d of [.06, .29]) mesh(g, new T.CylinderGeometry(.011, .011, .008, 16), black, x + e * .19, 1.367, near + d)
  for (let i = 0; i < 9; i++) box(g, black, x - .2302, 1.53, near + .12 + i * .016, .001, .09, .007)

  // 庫内
  const cabin = moving(g, cx, 0, (near + far) / 2), deep = far - near, wall = tint(0x8d8474), seam = tint(0x5d564b)
  for (const e of [-1, 1]) box(cabin, wall, e * .16, 1.5, 0, .002, hi - lo, deep)
  box(cabin, wall, 0, 1.5, deep / 2, .32, hi - lo, .002)
  for (const y of [lo, hi]) box(cabin, wall, 0, y, 0, .32, .002, deep)
  for (const e of [-1, 1]) box(cabin, seam, e * .1585, 1.5, deep / 2 - .0016, .003, hi - lo, .003)
  for (const y of [lo + .0016, hi - .0016]) box(cabin, seam, 0, y, deep / 2 - .0016, .32, .003, .003)
  // 灯りの漏れる小穴と、導波管の雲母板
  const pin = new T.CircleGeometry(.0024, 10), filament = glow(0xffd79a, 2.6, 'oven')
  for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) {
    mesh(cabin, pin, filament, -.1586, 1.555 + i * .0068, -.027 + j * .0068 + (i % 2 ? .0034 : 0), 0, Math.PI / 2)
  }
  slab(cabin, tint(0xb39a6e), .158, 1.5, .01, .003, .075, .1, .001)
  for (const [dy, dz] of [[.03, -.035], [.03, .055], [-.03, -.035], [-.03, .055]]) ball(cabin, seam, .156, 1.5 + dy, dz, .003)
  mesh(cabin, new T.TorusGeometry(.075, .0024, 8, 48), seam, 0, lo + .005, 0, Math.PI / 2)

  const plate = moving(g, cx, lo + .009, (near + far) / 2)
  const glass = new T.MeshStandardMaterial({ color: 0xcfe0dc, roughness: .06, transparent: true, opacity: .36, depthWrite: false, emissive: 0xe8d6b4, emissiveIntensity: .3 })
  glass.userData.layer = 'oven'
  turned(plate, glass, 0, 0, 0, [[0, 0], [.118, 0], [.134, .007], [.136, .009], [.131, .009], [.117, .0035], [0, .0035]], 72)
  for (const r of [.03, .058, .086]) mesh(plate, new T.TorusGeometry(r, .0011, 6, 56), glass, 0, .0036, 0, Math.PI / 2)
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3
    rod(plate, seam, Math.cos(a) * .012, .0004, Math.sin(a) * .012, Math.cos(a) * .07, .0004, Math.sin(a) * .07, .0022, 8)
  }
  dye(plate, 'oven')

  const mug = moving(plate, .028, .0045, 0), china = tint(0xf3eee2, 'gloss')
  turned(mug, china, 0, 0, 0, [[0, .004], [.026, .004], [.027, 0], [.031, 0], [.036, .006], [.038, .016], [.038, .084], [.0372, .0865], [.0355, .0865], [.0346, .084], [.0344, .014], [.03, .009], [0, .009]], 56)
  wrap(mug, 'mug', 0, .049, 0, .0383, .064)
  tube(mug, china, [[.037, .07, 0], [.054, .073, 0], [.065, .058, 0], [.063, .036, 0], [.05, .022, 0], [.036, .021, 0]], .0048, 12, 40)
  shade(mug, 0, -.0003, 0, .12)
  const milk = moving(mug, 0, 0, 0), cream = new T.MeshStandardMaterial({ color: 0xf5ecd9, roughness: .3, emissive: 0xf5ecd9, emissiveIntensity: .5 })
  cream.userData.layer = 'oven'
  cream.userData.cave = .2
  // 温まった縁に泡が寄り、薄い膜が揺れる
  cream.userData.dress = (n: any) => {
    const p: any = positionLocal, r: any = length(p.xz).div(.0345), bubble: any = smoothstep(.12, .42, mx_noise_float(p.mul(520)))
    const foam: any = smoothstep(.66, .97, r.add(mx_noise_float(p.mul(120)).mul(.16))).mul(steamy)
    n.colorNode = mix(vec3(.9, .82, .68), vec3(1, .97, .9), foam.mul(bubble.mul(.6).add(.4)))
    n.normalNode = normalize((normalView as any).add(vec3(mx_noise_float(p.mul(90).add(wash.clock.mul(.6))), mx_noise_float(p.mul(90).add(9)), 0).mul(foam.mul(.5).add(.04))))
  }
  mesh(milk, new T.CircleGeometry(.0345, 48), cream, 0, .076, 0, -Math.PI / 2)
  dye(mug, 'oven')

  // 扉。左の蝶番で手前へ開く
  const hatch = moving(g, x + .23, 1.5, front)
  frame(hatch, cabinet, .343, .256, [0, 0, .274, .17], .021, .012, -.1725, 0, 0)
  mesh(hatch, new T.PlaneGeometry(.28, .176), ovenWindow(), -.1725, 0, .009, 0, Math.PI)
  for (const e of [-1, 1]) {
    box(hatch, black, -.1725, e * .089, -.0003, .292, .008, .002)
    box(hatch, black, -.1725 + e * .142, 0, -.0003, .008, .186, .002)
    box(hatch, black, -.1725, e * .1, .0225, .318, .012, .003)
    box(hatch, black, -.1725 + e * .153, 0, .0225, .012, .2, .003)
  }
  rod(hatch, steel, -.331, -.08, -.026, -.331, .08, -.026, .006, 18)
  for (const e of [-1, 1]) rod(hatch, steel, -.331, e * .068, -.026, -.331, e * .068, .002, .004, 10)
  for (const e of [-1, 1]) box(hatch, paint(0xd9d6cc, .5, 0), -.334, e * .05, .027, .006, .016, .012)

  // 操作部
  const px = x - .173
  slab(g, cabinet, px, 1.5, front + .0105, .113, .256, .021, .003)
  slab(g, black, px, 1.578, front - .0002, .084, .038, .003, .0012)
  const face = label(192, 72, () => {})
  const clock = new T.MeshStandardMaterial({ color: 0x070908, roughness: .2, emissive: 0xffffff, emissiveMap: face.map, emissiveIntensity: .55 })
  clock.userData.layer = 'hall'
  mesh(g, new T.PlaneGeometry(.074, .028), clock, px, 1.578, front - .0021, 0, Math.PI)
  const keys = label(420, 420, c => {
    c.fillStyle = '#3d3b38'
    c.fillRect(0, 0, 420, 420)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    ;['牛乳', '解凍', '10分', '1分', '10秒', '出力'].forEach((t, i) => {
      const u = i % 2 * 210, v = Math.floor(i / 2) * 140
      c.fillStyle = '#4c4a46'
      c.beginPath()
      c.roundRect(u + 10, v + 10, 190, 120, 18)
      c.fill()
      c.fillStyle = i ? '#e6e0d2' : '#ffcf8a'
      c.font = '600 50px "Hiragino Sans", sans-serif'
      c.fillText(t, u + 105, v + 72)
    })
  })
  mesh(g, new T.PlaneGeometry(.084, .084), keys, px, 1.506, front - .0007, 0, Math.PI)
  const start = moving(g, px, 1.436, front - .001)
  slab(start, paint(0xa8482f, .5, .05), 0, 0, 0, .082, .03, .007, .003)
  mesh(start, new T.PlaneGeometry(.06, .02), label(240, 80, c => {
    c.fillStyle = '#a8482f'
    c.fillRect(0, 0, 240, 80)
    c.fillStyle = '#fbeadb'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '700 46px "Hiragino Sans", sans-serif'
    c.fillText('スタート', 120, 43)
  }), 0, 0, -.0037, 0, Math.PI)
  dye(cabin, 'oven')
  return { cabin, plate, mug, milk, hatch, start, face: face.map as T.CanvasTexture }
}

// 引き出し式の冷凍室
function freezer(g: T.Group, shell: T.Material) {
  const { x, front } = fridge, a = front + .06, deep = z1 - .02 - a
  for (const e of [-1, 1]) slab(g, shell, x + e * .2425, .33, a + deep / 2, .035, .6, deep, .006)
  slab(g, shell, x, .6125, a + deep / 2, .52, .035, deep, .006)
  slab(g, shell, x, .0475, a + deep / 2, .52, .035, deep, .006)
  box(g, shell, x, .33, z1 - .035, .5, .57, .03)
  const drawer = moving(g, x, 0, front)
  slab(drawer, shell, 0, .33, .03, .52, .6, .06, .025)
  rod(drawer, steel, -.11, .555, -.026, .11, .555, -.026, .009, 18)
  for (const e of [-1, 1]) rod(drawer, steel, e * .095, .555, -.026, e * .095, .555, .004, .006, 10)

  const ice = moving(drawer, 0, 0, .06), white = tint(0xf2f5f6), w = .43, d = .39
  box(ice, frost, 0, .33, .002, .46, .53, .006)
  for (const e of [-1, 1]) box(ice, frost, e * w / 2, .31, d / 2, .006, .36, d)
  box(ice, frost, 0, .31, d, w, .36, .006)
  box(ice, frost, 0, .34, d / 2, w, .006, d)
  for (const e of [-1, 1]) slab(ice, white, e * w / 2, .492, d / 2, .014, .01, d, .003)
  slab(ice, white, 0, .492, d, w + .014, .01, .014, .003)
  const floor = .343
  // 手前の箱に立てた氷菓、その奥に袋物と製氷皿
  box(ice, tint(0x7fb8d8), -.1, floor + .05, .166, .19, .1, .004)
  box(ice, tint(0x7fb8d8), -.1, floor + .05, .234, .19, .1, .004)
  for (const e of [-1, 1]) box(ice, tint(0x7fb8d8), -.1 + e * .094, floor + .05, .2, .004, .1, .07)
  const pops = [0xd9536b, 0xe9a23c, 0x7bb661].map((c, i) => {
    const p = moving(ice, -.158 + i * .058, floor + .006, .2)
    p.rotation.x = .1
    slab(p, tint(c, 'gloss'), 0, .075, 0, .046, .13, .018, .008)
    box(p, tint(0xf6f1e4, 'gloss'), 0, .082, 0, .0465, .04, .0186)
    for (const y of [.006, .144]) box(p, tint(c, 'gloss'), 0, y, 0, .05, .014, .003)
    box(p, tint(0xd9b98a), 0, .158, 0, .009, .022, .0025)
    return p
  })
  for (const [k, dx, c, name] of [[0, .055, 0xf0e6cf, 'vanilla'], [1, .155, 0x6b4026, 'choco']] as const) {
    turned(ice, tint(0xf7f2e8), dx, floor, .2, [[0, 0], [.037, 0], [.044, .07], [0, .07]], 40)
    wrap(ice, k ? 'choco' : 'vanilla', dx, floor + .036, .2, .0425, .05)
    turned(ice, tint(c, 'gloss'), dx, floor + .07, .2, [[0, .009], [.044, .009], [.0465, .007], [.0465, 0], [0, 0]], 40)
    sticker(ice, name + 'lid', dx, floor + .0795, .2, .062, .062, -Math.PI / 2, 0, Math.PI)
  }
  const rand = random(41)
  const bag = (name: string, dx: number, dz: number, bw: number, bd: number, yaw: number, ground: number) => {
    const p = at(ice, dx, floor, dz, yaw), top = new T.PlaneGeometry(bw, bd, 18, 14), q = top.attributes.position
    const swell = (u: number, v: number) => (1 - Math.abs(u) ** 5) * (1 - Math.abs(v) ** 5)
    const bumps = Array.from({ length: 14 }, () => [rand() * 1.7 - .85, rand() * 1.7 - .85])
    for (let i = 0; i < q.count; i++) {
      const u = q.getX(i) / bw * 2, v = q.getY(i) / bd * 2
      q.setZ(i, swell(u, v) * (.05 + bumps.reduce((h, [a, b]) => h + Math.exp(-((u - a) ** 2 + (v - b) ** 2) * 22) * .011, 0)) + .012)
    }
    top.computeVertexNormals()
    printed(p, name, top, 0, 0, 0, -Math.PI / 2, 0, Math.PI)
    box(p, tint(ground, 'gloss'), 0, .008, 0, bw, .012, bd)
  }
  bag('gyoza', -.1, .318, .19, .13, .04, 0xc9402f)
  bag('peas', .11, .315, .16, .135, -.05, 0x3f8a4a)
  const tray = at(ice, .04, floor + .0, .085, .03)
  slab(tray, tint(0x4d8fb5, 'gloss'), 0, .012, 0, .24, .03, .085, .004)
  for (let i = 0; i < 12; i++) {
    const u = (i % 6 - 2.5) * .038, v = (Math.floor(i / 6) - .5) * .038
    box(tray, tint(0x2f6b8c), u, .0268, v, .033, .001, .033)
    if (i !== 4 && i !== 9) slab(tray, tint(0xe4f1f6, 'gloss'), u, .0265, v, .03, .012, .03, .004, 0, rand() * .06)
  }
  dye(ice, 'plain')
  return { drawer, ice, pops }
}

export function coldCorner(g: T.Group) {
  const shell = paint(0xe6e2d6, .32, .05), { x, front } = fridge
  const a = front + .06, b = z1 - .02, mid = (a + b) / 2, deep = b - a, lo = .64, hi = 1.36
  for (const e of [-1, 1]) slab(g, shell, x + e * .2425, 1, mid, .035, hi - lo, deep, .006)
  slab(g, shell, x, hi - .0175, mid, .52, .035, deep, .006)
  slab(g, shell, x, lo + .0175, mid, .52, .035, deep, .006)
  box(g, shell, x, 1, b - .015, .5, .7, .03)
  box(g, paint(0x8f8d86, .8, 0), x, .635, mid, .5, .012, deep - .01)

  // 冷蔵室。前は -z、向かって左が +x
  const inside = moving(g, x, 0, mid), liner = tint(0xe9eff1), w = .45, back = deep / 2 - .032
  for (const e of [-1, 1]) box(inside, liner, e * (w / 2 - .001), 1, 0, .002, .65, deep - .02)
  box(inside, liner, 0, 1, back, w, .65, .002)
  box(inside, liner, 0, hi - .037, 0, w, .002, deep - .02)
  box(inside, liner, 0, lo + .037, 0, w, .002, deep - .02)
  // 庫内灯のカバー、冷気の吹き出し口、棚受け
  slab(inside, tint(0xd3dbde, 'gloss'), 0, hi - .041, -.02, .23, .008, .08, .003)
  box(inside, glow(0xf4faff, 5, 'fridge'), 0, hi - .0455, -.02, .2, .003, .05)
  for (let i = 0; i < 5; i++) slab(inside, tint(0x9fabb0), (i - 2) * .034, 1.185, back - .0015, .024, .004, .002, .0008)
  slab(inside, tint(0xdbe3e6), 0, 1.185, back - .0006, .19, .03, .002, .0008)
  const y0 = lo + .038, y1 = .8625, y2 = 1.0925
  for (const y of [.86, 1.09]) for (const e of [-1, 1]) slab(inside, tint(0xd5dde0), e * (w / 2 - .006), y - .008, .0, .011, .009, deep - .1, .003)
  // ガラスの棚板と白い前縁
  const pane = new T.MeshStandardMaterial({ color: 0xcfe4e4, roughness: .05, transparent: true, opacity: .3, depthWrite: false, emissive: 0xcfe4e4, emissiveIntensity: .3 })
  pane.userData.layer = 'fridge'
  const trim = tint(0xf6f9f9, 'gloss')
  for (const y of [.86, 1.09]) {
    box(inside, pane, 0, y, .0, w - .006, .004, deep - .09)
    slab(inside, trim, 0, y, -(deep - .09) / 2, w - .006, .014, .012, .004)
    slab(inside, trim, 0, y, (deep - .09) / 2 - .02, w - .006, .01, .01, .003)
  }
  // 半透明の野菜室
  const crisp = new T.MeshStandardMaterial({ color: 0xdfeceb, roughness: .24, transparent: true, opacity: .13, depthWrite: false, emissive: 0xdfeceb, emissiveIntensity: .3 })
  crisp.userData.layer = 'fridge'

  const leafy = (dx: number, dz: number, r: number, color: number, vein: number, turn: number) => {
    const p = at(inside, dx, y0 + .004, dz, turn)
    for (let k = 0; k < 7; k++) {
      const s = new T.SphereGeometry(1, 30, 18, 0, k < 1 ? 7 : 2.5, 0, 2.4), q = s.attributes.position, off = k * 2.4
      const swell = r * (k < 1 ? .9 : .93 + k * .018)
      for (let i = 0; i < q.count; i++) {
        const u = q.getX(i), v = q.getY(i), h = q.getZ(i), edge = k < 1 ? 0 : Math.sin(Math.atan2(h, u) * 11 + k) * .035 * (1 - v * .4)
        const m = swell * (1 + edge + Math.sin(u * 13 + v * 9 + h * 7 + k) * .018)
        q.setXYZ(i, u * m, v * m * .88 + r * .86, h * m)
      }
      s.computeVertexNormals()
      const leaf = mesh(p, s, tint(k % 3 === 1 ? vein : color), 0, 0, 0, 0, off)
      leaf.rotation.x = k < 1 ? 0 : Math.sin(k * 3.1) * .14
    }
  }
  leafy(.125, .0, .076, 0x8fb355, 0xa9c673, .4)
  shade(inside, .125, y0, 0, .19)
  for (const [dx, dz, s] of [[.018, -.105, 1], [.012, -.03, .92], [-.05, -.075, 1.06]]) {
    ball(inside, tint(0xc93a28, 'gloss'), dx, y0 + .031 * s, dz, .034 * s, .0295 * s)
    for (let i = 0; i < 5; i++) {
      const t = i * 1.257 + dx * 40
      rod(inside, tint(0x4f7a34), dx, y0 + .0605 * s, dz, dx + Math.cos(t) * .016, y0 + .0575 * s, dz + Math.sin(t) * .016, .0016, 6)
    }
    shade(inside, dx, y0, dz, .09)
  }
  for (const [dx, dz, r] of [[-.13, -.1, .25], [-.145, -.05, .1]]) {
    const c = at(inside, dx, y0 + .018, dz, r)
    const root = turned(c, tint(0xdd7a2b), .075, 0, 0, [[0, 0], [.013, .003], [.018, .014], [.0165, .05], [.012, .1], [.005, .138], [0, .145]], 20)
    root.rotation.z = Math.PI / 2
    for (let i = 0; i < 5; i++) rod(c, tint(0x5f8f3d), .074, 0, 0, .1 + i % 2 * .008, (i - 2) * .007, (i % 3 - 1) * .01, .002, 6)
  }
  const cuke = at(inside, -.14, y0 + .015, .02, .16)
  tube(cuke, tint(0x3c6b30), [[-.08, 0, 0], [-.04, .002, .004], [.02, .003, .005], [.08, 0, 0]], .0145, 14, 24)
  for (const e of [-1, 1]) ball(cuke, tint(0x55813f), e * .08, 0, 0, .0145)

  // 中段。卵、豆腐、作り置き
  const pulp = tint(0xb9ac94)
  slab(inside, pulp, .112, y1 + .011, -.04, .105, .018, .225, .005)
  for (let i = 0; i < 10; i++) {
    const ex = .112 + (i % 2 ? .0245 : -.0245), ez = -.124 + Math.floor(i / 2) * .042
    turned(inside, pulp, ex, y1 + .018, ez, [[.0165, 0], [.0215, .014], [.0195, .014], [.015, .002]], 20)
    if (i === 1 || i === 2) continue
    const egg = turned(inside, tint([0xe6c8a4, 0xecd3b4, 0xdfbd96][i % 3], 'gloss'), ex, y1 + .016, ez, [[0, 0], [.009, .0015], [.0165, .009], [.0192, .02], [.0175, .032], [.012, .0425], [.006, .0472], [0, .0485]], 24)
    egg.rotation.z = (i % 3 - 1) * .05
  }
  shade(inside, .112, y1, -.04, .15, .27)
  slab(inside, tint(0xf4f6f4, 'gloss'), -.005, y1 + .022, -.085, .096, .042, .096, .006)
  slab(inside, tint(0xe8f1f2, 'gloss'), -.005, y1 + .0435, -.085, .104, .003, .104, .001)
  sticker(inside, 'tofu', -.005, y1 + .0455, -.085, .098, .098, -Math.PI / 2, 0, Math.PI)
  shade(inside, -.005, y1, -.085, .15)
  // 縁のある焼きプリン
  for (const [dx, dz] of [[-.03, .02], [.03, .04]]) {
    turned(inside, tint(0xf0d58a, 'gloss'), dx, y1, dz, [[0, 0], [.024, 0], [.031, .05], [.034, .052], [.034, .055], [0, .055]], 32)
    wrap(inside, 'pudding', dx, y1 + .026, dz, .0298, .03)
    shade(inside, dx, y1, dz, .09)
  }
  const lidded = new T.MeshStandardMaterial({ color: 0xe4eeee, roughness: .12, transparent: true, opacity: .34, depthWrite: false, emissive: 0xe4eeee, emissiveIntensity: .3 })
  lidded.userData.layer = 'fridge'
  for (const k of [0, 1]) {
    const y = y1 + k * .055, bx = -.145, rand = random(9 + k)
    slab(inside, lidded, bx, y + .023, -.05, .12, .042, .155, .008)
    slab(inside, tint(k ? 0x3f7f8c : 0xc9603c, 'gloss'), bx, y + .048, -.05, .126, .008, .161, .0035)
    for (let i = 0; i < 34; i++) {
      const u = bx + (i % 4 - 1.5) * .026 + rand() * .006, v = -.112 + Math.floor(i / 4) * .0145 + rand() * .005
      if (k) ball(inside, tint([0x7fa648, 0x93b85a][i % 2], 'gloss'), u, y + .012 + rand() * .016, v, .0085, .007, .0065)
      else slab(inside, tint([0xd9a24e, 0xc7712c, 0x8a5634, 0xe0c27a][Math.floor(rand() * 4)]), u, y + .014 + rand() * .012, v, .02, .015, .018, .004, rand(), rand() * 3, rand())
    }
    sticker(inside, 'memo' + (k + 1), bx, y + .0245, -.1282, .078, .022)
  }
  shade(inside, -.145, y1, -.05, .17, .21)

  // 上段。牛乳と飲み物
  const milk = at(inside, .165, y2, -.04, .12)
  box(milk, tint(0xf4f6f6), 0, .07, 0, .068, .14, .068)
  sticker(milk, 'milk', 0, .07, -.0345, .068, .14)
  sticker(milk, 'milk', -.0345, .07, 0, .068, .14, 0, -Math.PI / 2)
  for (const e of [-1, 1]) box(milk, tint(0xf4f6f6), 0, .1535, e * .0172, .068, .0445, .0015, e * -.9)
  box(milk, tint(0x2f6fb3), 0, .176, 0, .068, .02, .0035)
  shade(milk, 0, 0, 0, .12)
  const sodas = [[.085, 0], [.015, 1], [-.055, 0]]
  const bottles = sodas.map(([dx, kind], i) => {
    const p = moving(inside, dx, y2, -.1 + i * .012)
    turned(p, tint(kind ? 0xf2b3ac : 0x9ddcdc, 'dewy'), 0, 0, 0, [[0, .004], [.014, .004], [.02, 0], [.025, .002], [.0268, .009], [.0268, .066], [.0255, .076], [.021, .09], [.0152, .104], [.0128, .114], [.0128, .127], [0, .127]], 40)
    wrap(p, kind ? 'peach' : 'cider', 0, .041, 0, .0272, .046, (i - 1) * .3)
    turned(p, tint(0xc9ced0, 'gloss'), 0, .124, 0, [[.0142, 0], [.0158, .0015], [.0142, .009], [.011, .0115], [0, .012]], 21)
    shade(p, 0, 0, 0, .075)
    return p
  })
  for (let i = 0; i < 3; i++) {
    const n = at(inside, -.15, y2 + .0145 + i * .028, -.045, [.05, -.07, .03][i])
    slab(n, tint(0xf2e7c8), 0, 0, 0, .1, .026, .1, .005)
    sticker(n, 'natto', 0, -.001, -.0504, .086, .02)
    if (i === 2) sticker(n, 'nattotop', 0, .0135, 0, .088, .088, -Math.PI / 2, 0, Math.PI)
  }
  shade(inside, -.15, y2, -.045, .15)
  // 庫内温度計
  const gauge = label(128, 64, () => {})
  const readout = new T.MeshStandardMaterial({ color: 0x0b1012, roughness: .2, emissive: 0xffffff, emissiveMap: gauge.map, emissiveIntensity: .9 })
  readout.userData.layer = 'fridge'
  slab(inside, tint(0x2a3235, 'gloss'), 0, 1.262, back - .003, .07, .034, .006, .002)
  mesh(inside, new T.PlaneGeometry(.058, .027), readout, 0, 1.262, back - .0064, 0, Math.PI)

  slab(inside, crisp, 0, y0 + .078, -.185, w - .016, .148, .006, .002)
  for (const e of [-1, 1]) slab(inside, crisp, e * (w / 2 - .011), y0 + .078, -.02, .004, .148, .32, .0015)
  slab(inside, tint(0xeef4f4, 'gloss'), 0, y0 + .155, -.19, w - .012, .012, .02, .004)
  slab(inside, tint(0xc9d6d8, 'gloss'), 0, y0 + .138, -.1905, .12, .012, .008, .003)

  // 扉。裏側に瓶を並べる
  const lid = moving(g, x + .26, 0, a)
  slab(lid, shell, -.26, 1, -.03, .52, .72, .06, .025)
  box(lid, paint(0xb5b2a9, .85, 0), -.26, 1, -.001, .48, .68, .004)
  for (const e of [-1, 1]) {
    box(lid, paint(0x77756f, .9, 0), -.26 + e * .236, 1, .003, .009, .68, .007)
    box(lid, paint(0x77756f, .9, 0), -.26, 1 + e * .336, .003, .48, .009, .007)
  }
  rod(lid, steel, -.45, .78, -.085, -.45, .98, -.085, .009, 16)
  for (const y of [.785, .975]) rod(lid, steel, -.45, y, -.085, -.45, y, -.055, .006, 10)
  ;[0xd5533c, 0x3f7a8c, 0xe0b23f, 0x6d8c4d].forEach((c, i) => box(lid, paint(c, .5), -.24 + i * .05, 1.2 - (i % 2) * .07, -.063, .025, .025, .008))
  box(lid, label(256, 340, c => {
    c.fillStyle = '#fbf8ee'
    c.fillRect(0, 0, 256, 340)
    c.fillStyle = '#444'
    c.font = '26px "Hiragino Sans", sans-serif'
    ;['買い物', '・牛乳', '・たまご', '・珈琲豆', '・電池'].forEach((t, i) => c.fillText(t, 26, 52 + i * 52))
  }), -.14, 1.02, -.063, .1, .13, .004, 0, Math.PI)

  const bins = moving(lid, -.26, 0, 0)
  box(bins, liner, 0, 1, .004, .44, .64, .006)
  for (const e of [-1, 1]) slab(bins, liner, e * .214, 1, .03, .012, .62, .05, .005)
  for (const y of [.72, 1.0]) {
    slab(bins, trim, 0, y, .048, .416, .008, .088, .003)
    slab(bins, pane, 0, y + .03, .09, .414, .054, .004, .0015)
    slab(bins, trim, 0, y + .058, .09, .418, .008, .008, .003)
  }
  // 断面は半径と高さの比で書く
  const bottle = (dx: number, y: number, r: number, tall: number, outline: [number, number][], body: number, cap: number, name: string, at: number, high: number, kind: Finish = 'gloss') => {
    turned(bins, tint(body, kind), dx, y, .046, outline.map(([u, v]) => [u * r, v * tall]), 36)
    const top = outline[outline.length - 2][0] * r
    turned(bins, tint(cap, 'gloss'), dx, y + tall * .985, .046, [[top * 1.12, 0], [top * 1.15, tall * .012], [top * 1.08, tall * .1], [0, tall * .105]], 28)
    if (name) wrap(bins, name, dx, y + at * tall, .046, r * 1.012, high * tall, Math.PI)
    shade(bins, dx, y, .046, r * 2.8)
  }
  const slim: [number, number][] = [[0, 0], [.9, 0], [1, .03], [1, .6], [.86, .7], [.42, .84], [.38, 1], [0, 1]]
  const squeeze: [number, number][] = [[0, 0], [.92, 0], [1, .05], [1, .62], [.9, .78], [.5, .93], [.46, 1], [0, 1]]
  const jarred: [number, number][] = [[0, 0], [.92, 0], [1, .06], [1, .84], [.88, .95], [.88, 1], [0, 1]]
  bottle(.152, .725, .037, .215, slim, 0xb88546, 0xf0f0ea, 'tea', .34, .34, 'dewy')
  bottle(.066, .725, .029, .205, slim, 0x2a120a, 0xb5301f, 'soy', .33, .32)
  bottle(-.012, .725, .0285, .185, slim, 0x9aa65a, 0x3f7d46, 'shiso', .33, .33)
  bottle(-.09, .725, .031, .165, squeeze, 0xb92f1e, 0xf2f0ea, 'ketchup', .36, .4)
  bottle(-.17, .725, .031, .16, squeeze, 0xf3e7b0, 0xc9402f, 'mayo', .36, .4)
  bottle(.16, 1.005, .031, .075, jarred, 0x9c2136, 0xd6c9a6, 'jam', .45, .58)
  bottle(.085, 1.005, .031, .075, jarred, 0xdc9a33, 0xd6c9a6, 'marmalade', .45, .58)
  // チューブ入りの薬味とバター
  for (const [i, c] of [0x6f9a3c, 0xe0b23f].entries()) {
    const t = at(bins, .025 - i * .04, 1.005, .046, i * .2)
    turned(t, tint(0xf4f4ee, 'gloss'), 0, 0, 0, [[0, 0], [.011, 0], [.011, .016], [0, .016]], 20)
    slab(t, tint(c, 'gloss'), 0, .052, 0, .03, .074, .016, .006)
    box(t, tint(c, 'gloss'), 0, .092, 0, .031, .012, .003)
  }
  slab(bins, tint(0xf6f1e2, 'gloss'), -.13, 1.02, .046, .12, .028, .062, .006)
  slab(bins, tint(0xe6c65a), -.13, 1.039, .046, .1, .012, .045, .003)
  slab(bins, lidded, -.13, 1.046, .046, .112, .03, .056, .006)
  dye(inside, 'fridge')
  dye(bins, 'fridge')
  return { lid, bins, inside, bottles, gauge: gauge.map as T.CanvasTexture, ...freezer(g, shell), ...microwave(g) }
}

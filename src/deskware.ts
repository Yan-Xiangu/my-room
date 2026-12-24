import * as T from 'three'
import { ball, box, glow, label, mesh, paint, rod, slab, tube, turned } from './parts'
import { fabric, wood } from './finishes'
import { loft, region } from './shapes'
import { deskLamp, deskTop, room } from './layout'

export type Point = [number, number, number]
const unit = .01905

// 手前（-Z）を向いた道具の置き場。x は使う人の右が正
export function station(g: T.Group, x: number, y: number, z: number, yaw = 0) {
  const s = new T.Group()
  s.position.set(x, y, z)
  s.rotation.y = Math.PI + yaw
  g.add(s)
  return s
}

const layout: (string | [string, number])[][] = [
  ['esc', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'prt', 'del', 'home'],
  ['` ~', '1 !', '2 @', '3 #', '4 $', '5 %', '6 ^', '7 &', '8 *', '9 (', '0 )', '- _', '= +', ['backspace', 2], 'pgup'],
  [['tab', 1.5], ...'QWERTYUIOP', '[ {', '] }', ['\\ |', 1.5], 'pgdn'],
  [['caps lock', 1.75], ...'ASDFGHJKL', '; :', "' \"", ['enter', 2.25], 'end'],
  [['shift', 2.25], ...'ZXCVBNM', ', <', '. >', '/ ?', ['shift', 1.75], '↑', 'fn'],
  [['ctrl', 1.25], ['alt', 1.25], ['cmd', 1.25], ['', 6.25], 'cmd', 'fn', 'ctrl', '←', '↓', '→'],
]

export function keyboard(g: T.Group, x: number, z: number) {
  const k = station(g, x, deskTop + .004, z, .02)
  const shell = paint(0x4a5157, .38, .55), alpha = '#e6e2d8', mod = '#7d8b93', hot = '#cf6a41'
  const body = new T.Group()
  body.rotation.x = .075
  body.position.y = .01
  k.add(body)
  mesh(body, loft([
    { w: 16 * unit + .006, d: 6 * unit + .008, r: .006, y: -.006 }, { w: 16 * unit + .016, d: 6 * unit + .018, r: .009, y: 0 },
    { w: 16 * unit + .016, d: 6 * unit + .018, r: .009, y: .0125 }, { w: 16 * unit + .013, d: 6 * unit + .015, r: .008, y: .0145 },
  ], 5), shell)
  box(body, paint(0x17191b, .7), 0, .0146, 0, 16 * unit + .002, .0006, 6 * unit + .002)
  const caps = new Map<number, T.BufferGeometry>()
  const px = 128, faces = label(16 * px, 6 * px, c => {
    c.textBaseline = 'middle'
    layout.forEach((row, r) => {
      let at = 0
      row.forEach((key, i) => {
        const [name, w] = typeof key === 'string' ? [key, 1] : key
        const tone = tint(r, i, row.length, w)
        c.fillStyle = tone
        c.fillRect(at * px, r * px, w * px, px)
        c.fillStyle = tone === alpha ? '#33383d' : '#f4f1e8'
        const left = at * px + 34, two = name.split(' ')
        if (name.length === 1) {
          c.font = '600 42px "Helvetica Neue", Arial, sans-serif'
          c.fillText(name, left, r * px + 48)
        } else if (two.length === 2 && two[0].length === 1) {
          c.font = '500 32px "Helvetica Neue", Arial, sans-serif'
          c.fillText(two[1], left, r * px + 42)
          c.fillText(two[0], left, r * px + 82)
        } else {
          c.font = '500 25px "Helvetica Neue", Arial, sans-serif'
          c.fillText(name, left - 4, r * px + 60)
        }
        at += w
      })
    })
  })
  faces.roughness = .6
  function tint(r: number, i: number, count: number, w: number) {
    if (r === 0 && i === 0 || r === 3 && i === count - 2) return hot
    if (r === 5 && w > 6) return alpha
    if (r === 0) return i > 4 && i < 9 || i > 12 ? mod : alpha
    return w > 1 || i === count - 1 || r === 5 || r === 4 && i === count - 2 ? mod : alpha
  }
  layout.forEach((row, r) => {
    let at = 0
    // 列ごとに高さと傾きが違うキーキャップ
    const lift = [.0022, .0016, .0006, 0, .0004, .0004][r], tilt = [.12, .09, .04, 0, -.05, -.05][r]
    row.forEach((key, i) => {
      const w = typeof key === 'string' ? 1 : key[1]
      const wide = w * unit - .0011, deep = unit - .0011
      if (!caps.has(w)) {
        caps.set(w, loft([
          { w: wide, d: deep, r: .0016, y: 0 }, { w: wide - .0046, d: deep - .0048, r: .0026, y: .0078 },
          { w: wide - .0056, d: deep - .0058, r: .0028, y: .0083 },
        ]))
      }
      const cap = new T.Group()
      cap.position.set((at + w / 2 - 8) * unit, .0155 + lift, (r - 2.5) * unit)
      cap.rotation.x = tilt
      body.add(cap)
      mesh(cap, caps.get(w)!, paint(tint(r, i, row.length, w), .6, 0))
      const inset = .16
      mesh(cap, region((w - inset * 2) * unit, (1 - inset * 2) * unit, (at + inset) / 16, 1 - (r + 1 - inset) / 6, (at + w - inset) / 16, 1 - (r + inset) / 6),
        faces, 0, .00838, 0, -Math.PI / 2)
      at += w
    })
  })
  // コイル状に巻いたケーブル
  const cord = paint(0xcf6a41, .6, 0), path: Point[] = [[-.1, .014, -.064], [-.1, .012, -.085]]
  for (let i = 0; i <= 150; i++) {
    const a = i / 150 * Math.PI * 2 * 15
    path.push([-.1 + i / 150 * .13, .0105 + Math.sin(a) * .006, -.108 + Math.cos(a) * .006])
  }
  path.push([.06, .006, -.112], [.14, .004, -.135], [.185, .004, -.22], [.19, .004, -.38], [.185, .004, -.52], [.185, -.04, -.55])
  tube(k, cord, path, .0019, 6, 620)
}

export function mouse(g: T.Group, x: number, z: number) {
  const m = station(g, x, deskTop + .0045, z, -.1)
  const hull = paint(0x2c2e31, .42, .05), seam = paint(0x08090a, .8, 0)
  const halfW = .035, halfL = .061
  const height = (s: number, t: number) => .041 * (1 - .16 * Math.max(0, -t) ** 1.6 - .12 * Math.max(0, t) ** 2)
    * Math.max(0, 1 - Math.abs(s) ** 2.7 - Math.abs(t) ** 2.7) ** .5
  const waist = (t: number) => 1 - .1 * Math.cos(t * 2.2) ** 2 + (t > 0 ? .05 : 0)
  const shape = new T.SphereGeometry(1, 64, 40), p = shape.attributes.position
  const soft = (n: number) => Math.sign(n) * Math.abs(n) ** .8
  for (let i = 0; i < p.count; i++) {
    const s = soft(p.getX(i)), t = soft(p.getZ(i)), y = p.getY(i)
    p.setXYZ(i, s * halfW * waist(t), y > 0 ? Math.max(.003, height(s, t)) : .003 + y * .003, t * halfL)
  }
  shape.computeVertexNormals()
  mesh(m, shape, hull)
  const on = (s: number, t: number): Point => [s * halfW * waist(t), height(s, t) + .00005, t * halfL]
  tube(m, seam, [-.93, -.75, -.5, -.3, -.12].map(t => on(0, t)), .0008, 5, 30)
  tube(m, seam, [-.88, -.6, -.3, 0, .3, .6, .88].map(s => on(s, -.1 + .05 * s * s)), .0008, 5, 40)
  mesh(m, new T.CylinderGeometry(.0105, .0105, .0068, 28), paint(0x3a3c3e, .7, 0), 0, height(0, -.46) - .0078, -.46 * halfL, 0, 0, Math.PI / 2)
  ball(m, seam, 0, height(0, -.46) - .0012, -.46 * halfL, .0058, .0018, .0125)
  for (const t of [-.2, .16]) slab(m, paint(0x55585b, .4, .3), -halfW * .93, .019, t * halfL, .004, .006, .018, .0018, 0, 0, -.25)
}

export function lamp(g: T.Group) {
  const metal = paint(0x23282b, .42, .35), joint = paint(0xb08a52, .28, .9), spring = paint(0xa9abad, .25, .95)
  const bx = 2.07, bz = room.z1 - .13, y = deskTop
  turned(g, metal, bx, y, bz, [[0, 0], [.078, 0], [.08, .003], [.08, .013], [.076, .016], [.02, .018], [.016, .03], [.011, .034], [0, .034]], 48)
  const foot: Point = [bx, y + .04, bz], elbow: Point = [bx + .035, y + .31, bz + .01], head: Point = [deskLamp.x, deskLamp.y + .075, deskLamp.z + .02]
  // 二本のアームとばね
  for (const [a, b] of [[foot, elbow], [elbow, head]]) {
    for (const s of [-1, 1]) rod(g, metal, a[0], a[1], a[2] + s * .008, b[0], b[1], b[2] + s * .008, .0042, 12)
    const coil: Point[] = []
    for (let i = 0; i <= 90; i++) {
      const t = .16 + i / 90 * .22, q = i / 90 * Math.PI * 20
      coil.push([a[0] + (b[0] - a[0]) * t + Math.cos(q) * .0036, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + Math.sin(q) * .0036])
    }
    tube(g, spring, coil, .0008, 5, 260)
  }
  for (const p of [foot, elbow, head]) {
    mesh(g, new T.CylinderGeometry(.011, .011, .026, 24), metal, ...p, Math.PI / 2)
    for (const s of [-1, 1]) mesh(g, new T.CylinderGeometry(.0065, .0065, .004, 20), joint, p[0], p[1], p[2] + s * .0145, Math.PI / 2)
  }
  const tilt = new T.Group()
  tilt.position.set(deskLamp.x, deskLamp.y - .005, deskLamp.z)
  tilt.rotation.set(.32, 0, -.28)
  g.add(tilt)
  const profile = [[0, .088], [.016, .088], [.02, .084], [.021, .062], [.034, .05], [.058, .03], [.077, 0], [.0745, 0], [.056, .028], [.032, .047], [.018, .052], [0, .052]]
  mesh(tilt, new T.LatheGeometry(profile.reverse().map(p => new T.Vector2(p[0], p[1])), 48), metal)
  mesh(tilt, new T.LatheGeometry([[.0735, .0005], [.055, .028], [.031, .0465]].map(p => new T.Vector2(p[0], p[1])), 48), paint(0xf1ede2, .5, 0))
  mesh(tilt, new T.SphereGeometry(.021, 24, 16), glow(0xffdcb0, 9, 'lamp'), 0, .03, 0)
  mesh(tilt, new T.CylinderGeometry(.0045, .0045, .012, 16), joint, 0, .093, 0)
  tube(g, paint(0x161718, .7, 0), [[bx + .07, y + .008, bz + .03], [bx + .085, y + .004, bz + .07], [bx + .06, y, bz + .115], [bx + .05, y - .2, bz + .118]], .0025)
}

export function mug(g: T.Group, x: number, y: number, z: number, color: T.ColorRepresentation, yaw = 0, full = .07) {
  const m = new T.Group()
  m.position.set(x, y, z)
  m.rotation.y = yaw
  g.add(m)
  const glaze = paint(color, .22, 0), inner = paint(0xe9e3d6, .25, 0)
  turned(m, glaze, 0, 0, 0, [[0, .002], [.026, .002], [.028, 0], [.031, .001], [.0375, .008], [.0395, .02], [.0395, .087], [.0388, .0895], [.0375, .0903]], 56)
  turned(m, inner, 0, 0, 0, [[.0375, .0903], [.0362, .0895], [.0355, .087], [.0355, .014], [.03, .008], [0, .007]], 56)
  if (full) {
    turned(m, paint(0x2a1409, .06, 0), 0, full, 0, [[.0354, 0], [0, 0]], 48)
    mesh(m, new T.TorusGeometry(.0346, .0009, 6, 48), paint(0x8b5a30, .3, 0), 0, full, 0, Math.PI / 2)
  }
  tube(m, glaze, [[.038, .074, 0], [.052, .077, 0], [.066, .067, 0], [.069, .048, 0], [.061, .029, 0], [.048, .02, 0], [.037, .019, 0]], .0052, 14, 40)
}

export function speaker(g: T.Group, x: number, z: number, yaw: number) {
  const s = station(g, x, deskTop + .006, z, yaw)
  const w = .112, h = .19, d = .14
  slab(s, wood(0x5c4433, .45), 0, h / 2, 0, w, h, d, .004)
  slab(s, paint(0x17181a, .55, 0), 0, h / 2, d / 2, w - .006, h - .006, .006, .003)
  const front = d / 2 + .003, cone = paint(0x2a2b2d, .75, 0), trim = paint(0x8d8f91, .28, .9)
  const face = (y: number, profile: [number, number][], mat: T.Material) => {
    const m = turned(s, mat, 0, y, front, profile, 48)
    m.rotation.x = Math.PI / 2
  }
  // 低音：縁のゴム、くぼんだ振動板、中央のキャップ
  face(.064, [[.045, 0], [.0445, .0025], [.0415, .003], [.041, .0015]], trim)
  face(.064, [[.041, .0015], [.0385, .0038], [.036, .0015]], paint(0x101112, .5, 0))
  face(.064, [[.036, .0015], [.014, -.006]], cone)
  face(.064, [[.014, -.006], [.0125, -.002], [.008, .0012], [0, .0025]], paint(0x1b1c1e, .3, 0))
  face(.146, [[.023, 0], [.0225, .002], [.02, .0025], [.013, .0004]], trim)
  face(.146, [[.013, .0004], [.011, .0035], [.0065, .0058], [0, .0066]], paint(0x3b3d40, .4, .1))
  for (const sx of [-1, 1]) for (const y of [.012, h - .012]) ball(s, trim, sx * (w / 2 - .012), y, front, .0022, .0022, .0012)
  box(s, glow(0x9fe3b4, 1, 'screen'), .04, .012, front + .0002, .003, .0015, .001)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(s, paint(0x0f0f10, .9, 0), sx * .04, -.006, sz * .05, sx * .04, 0, sz * .05, .006, 14)
}

export function headphones(g: T.Group, x: number, y: number, z: number) {
  const h = new T.Group()
  h.position.set(x, y, z)
  h.rotation.set(-.1, .12, .04)
  g.add(h)
  const black = paint(0x202225, .5, .05), pad = paint(0x141517, .8, 0), metal = paint(0xa8aaac, .25, .9)
  const arc = (r: number, from: number, to: number): Point[] => Array.from({ length: 17 }, (_, i) => {
    const a = from + (to - from) * i / 16
    return [Math.cos(a) * r, -r + Math.sin(a) * r * 1.06, 0]
  })
  const strap = mesh(h, new T.TubeGeometry(new T.CatmullRomCurve3(arc(.078, .12, Math.PI - .12).map(p => new T.Vector3(...p))), 48, .006, 12), black)
  strap.scale.z = 2.3
  const cushion = mesh(h, new T.TubeGeometry(new T.CatmullRomCurve3(arc(.072, .75, Math.PI - .75).map(p => new T.Vector3(...p))), 32, .0065, 12), pad)
  cushion.scale.z = 1.9
  cushion.position.y = -.006
  for (const s of [-1, 1]) {
    rod(h, metal, s * .078, -.066, 0, s * .081, -.105, 0, .0026, 12)
    const cup = new T.Group()
    cup.position.set(s * .077, -.128, 0)
    cup.rotation.set(0, 0, -s * Math.PI / 2 + s * .12)
    cup.scale.set(1.12, 1, .92)
    h.add(cup)
    turned(cup, black, 0, 0, 0, [[.037, -.004], [.0385, .004], [.035, .016], [.024, .0205], [0, .021]], 44)
    turned(cup, metal, 0, 0, 0, [[.0245, .0202], [.0235, .0212], [.0225, .0208]], 44)
    const soft = mesh(cup, new T.TorusGeometry(.028, .0105, 16, 44), pad, 0, -.01, 0, Math.PI / 2)
    soft.scale.z = .95
  }
}

export function phone(g: T.Group, x: number, z: number, yaw: number) {
  const p = station(g, x, deskTop, z, yaw)
  mesh(p, loft([{ w: .0695, d: .147, r: .012, y: 0 }, { w: .0715, d: .149, r: .013, y: .0018 }, { w: .0715, d: .149, r: .013, y: .006 }, { w: .0695, d: .147, r: .012, y: .0078 }], 8),
    paint(0x6b6e72, .28, .9))
  mesh(p, loft([{ w: .069, d: .1465, r: .0115, y: .0077 }, { w: .0685, d: .146, r: .0115, y: .0081 }], 8), paint(0x050607, .04, 0))
}

export function notebook(g: T.Group, x: number, z: number, yaw: number) {
  const n = station(g, x, deskTop, z, yaw)
  const cover = paint(0x2d3a35, .75, 0)
  for (const y of [.0012, .0148]) mesh(n, loft([{ w: .142, d: .21, r: .006, y: y - .0011 }, { w: .142, d: .21, r: .006, y: y + .0011 }], 5), cover)
  box(n, paint(0xe8dfca, .95, 0), .002, .008, 0, .134, .0118, .203)
  box(n, cover, -.0695, .008, 0, .003, .013, .206)
  box(n, paint(0xcf6a41, .8, 0), .056, .0162, 0, .005, .0006, .2105)
  for (const s of [-1, 1]) box(n, paint(0xcf6a41, .8, 0), .056, .008, s * .1052, .005, .0165, .0006)
  rod(n, paint(0x1d2022, .3, .4), -.035, .0205, .055, .022, .0205, -.06, .0043, 18)
  rod(n, paint(0xb08a52, .25, .9), .022, .0205, -.06, .0245, .0205, -.065, .0028, 14)
  rod(n, paint(0xb08a52, .25, .9), -.033, .0252, .051, -.014, .0252, .0127, .0009, 8)
}

export function pencilCup(g: T.Group, x: number, z: number) {
  const y = deskTop, clay = paint(0xb9b2a4, .8, 0)
  turned(g, clay, x, y, z, [[0, 0], [.034, 0], [.0365, .003], [.037, .094], [.0355, .096], [.034, .094], [.0335, .008], [0, .008]], 48)
  const sticks: [number, number, number, number, string][] = [
    [-.018, .006, .168, 0xd9a52c, 'pencil'], [.012, .016, .176, 0x2b6073, 'pencil'], [.02, -.012, .158, 0x1d2022, 'pen'], [-.006, -.02, .163, 0xb4452f, 'pen'],
  ]
  for (const [dx, dz, tall, color, kind] of sticks) {
    const top: Point = [x + dx * 1.55, y + tall, z + dz * 1.55], foot: Point = [x - dx * .5, y + .012, z - dz * .5]
    rod(g, paint(color, .4, 0), ...foot, ...top, .0039, kind === 'pencil' ? 6 : 16)
    const dir = new T.Vector3(...top).sub(new T.Vector3(...foot)).normalize()
    const tip = new T.Vector3(...top).addScaledVector(dir, .008)
    const point = mesh(g, new T.CylinderGeometry(kind === 'pencil' ? .0007 : .0036, .0039, .016, 12), paint(kind === 'pencil' ? 0xd8b483 : color, .6, 0), tip.x, tip.y, tip.z)
    point.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir)
  }
  const steel = paint(0xb5b7b9, .22, .95), grip = paint(0x2c2e31, .45, 0)
  rod(g, steel, x - .005, y + .02, z + .02, x - .012, y + .11, z + .026, .003, 8)
  for (const s of [-1, 1]) {
    const ring = mesh(g, new T.TorusGeometry(.0125, .0032, 10, 28), grip, x - .014 + s * .0135, y + .128, z + .028, 0, 0, s * .3)
    ring.scale.y = 1.35
  }
}

const hand = '"HanziPen SC", "Hannotate SC", "Klee", "Kaiti SC", cursive'
export function stickyNote(g: T.Group, x: number, y: number, z: number, color: string, lines: string[], roll: number) {
  const paper = new T.PlaneGeometry(.076, .076, 8, 8), p = paper.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = Math.max(0, .5 - (p.getY(i) / .076 + .5) * .8)
    p.setZ(i, t * t * .05)
  }
  paper.computeVertexNormals()
  const face = label(256, 256, c => {
    c.fillStyle = color
    c.fillRect(0, 0, 256, 256)
    const shade = c.createLinearGradient(0, 0, 0, 256)
    shade.addColorStop(0, '#0000001c')
    shade.addColorStop(.2, '#0000')
    c.fillStyle = shade
    c.fillRect(0, 0, 256, 256)
    c.fillStyle = '#2a3550'
    c.font = `32px ${hand}`
    lines.forEach((s, i) => c.fillText(s, 24, 74 + i * 48, 210))
  })
  face.roughness = .9
  mesh(g, paper, face, x, y, z, 0, Math.PI, roll)
}

export function mat(g: T.Group, x: number, z: number, w: number, d: number) {
  mesh(g, loft([{ w, d, r: .012, y: 0 }, { w, d, r: .012, y: .003 }], 6), fabric(0x3d4348, .05, .8), x, deskTop, z)
  const thread = paint(0x25292c, .9, 0), edge: Point[] = []
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1], [1, 1]]) {
    edge.push([x + sx * (w / 2 - .004), deskTop + .003, z + sz * (d / 2 - .004)])
  }
  for (let i = 0; i < 4; i++) rod(g, thread, ...edge[i], ...edge[i + 1], .0018, 8)
}

export function coaster(g: T.Group, x: number, z: number) {
  const cork = paint(0xa67c52, .95, 0)
  turned(g, cork, x, deskTop, z, [[0, 0], [.049, 0], [.05, .001], [.05, .004], [.049, .005], [0, .005]], 48)
}

// 机の上の小さなアヒル
export function duck(g: T.Group, x: number, y: number, z: number, yaw: number) {
  const d = station(g, x, y, z, yaw)
  const yellow = paint(0xe3b02c, .35, 0), beak = paint(0xd2692a, .4, 0), eye = paint(0x0c0c0d, .1, 0)
  ball(d, yellow, 0, .024, -.004, .027, .024, .034)
  const tail = ball(d, yellow, 0, .036, -.034, .012, .008, .016)
  tail.rotation.x = .7
  ball(d, yellow, 0, .058, .012, .0205, .0195, .0205)
  ball(d, beak, 0, .054, .034, .0105, .0036, .0105)
  for (const s of [-1, 1]) {
    ball(d, eye, s * .0115, .063, .0265, .003, .0034, .0026)
    ball(d, yellow, s * .026, .027, -.008, .006, .013, .021)
  }
}

import * as T from 'three'
import { at, ball, block, box, glow, label, mesh, moving, paint, random, rod, slab, tube, turned } from './parts'
import { book } from './books'
import { drape } from './cloth'
import { portal } from './hall'
import { concrete, fabric, knit, plaster, tatami, tiles, wood } from './finishes'
import { mats, units, type Unit } from './layout'
import { daylight, dropcloth, memory, painting, photo, weave } from './pictures'
import { blades, monstera, pot, trailing } from './plants'
import { loft, padded, region } from './shapes'

const steel = paint(0xb9bab8, .3, .9), black = paint(0x1d1e20, .42, .4), dark = paint(0x26272a, .5, .3), brass = paint(0xb08d4c, .28, .9)

type Skin = { floor: T.Material, wall: T.Material, ceiling: T.Material, trim: T.Material, skirt?: number }

// 廊下側の壁だけ戸口を空ける
function shell(g: T.Group, u: Unit, { floor, wall, ceiling, trim, skirt = .07 }: Skin) {
  const { x0, x1, z0, z1, h, door: d } = u, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, deep = z1 - z0
  const ground = box(g, floor, cx, -.05, cz, w + .1, .1, deep + .1)
  ground.userData.aligned = true
  box(g, ceiling, cx, h + .05, cz, w + .16, .1, deep + .16)
  for (const s of [-1, 1]) box(g, wall, cx, h / 2, s < 0 ? z0 - .05 : z1 + .05, w + .16, h, .1)
  const out = d.s, near = out > 0 ? x1 : x0, far = out > 0 ? x0 : x1, t = Math.abs(near - d.x) / 2
  box(g, wall, far - out * .05, h / 2, cz, .1, h, deep + .1)
  const a = d.z - d.w / 2, b = d.z + d.w / 2, at = near + out * t / 2
  for (const [p, q] of [[z0, a], [b, z1]]) {
    box(g, wall, at, h / 2, (p + q) / 2, t, h, q - p)
    block(near + out * t, (p + q) / 2, t * 2, q - p)
  }
  box(g, wall, at, (h + d.h) / 2, d.z, t, h - d.h, d.w)
  const edge = paint(0x3a3937, .4, .45)
  for (const s of [-1, 1]) {
    box(g, edge, at, d.h / 2, d.z + s * (d.w / 2 - .004), t, d.h, .012)
    slab(g, trim, near - out * .006, (d.h + .05) / 2, d.z + s * (d.w / 2 + .025), .022, d.h + .05, .05, .003)
  }
  box(g, edge, at, d.h - .004, d.z, t, .012, d.w)
  slab(g, trim, near - out * .006, d.h + .025, d.z, .022, .05, d.w, .003)
  box(g, steel, at, .002, d.z, t + .02, .012, d.w)
  if (!skirt) return
  for (const s of [-1, 1]) box(g, trim, cx, skirt / 2, s < 0 ? z0 + .006 : z1 - .006, w, skirt, .012)
  box(g, trim, far + out * .006, skirt / 2, cz, .012, skirt, deep)
  for (const [p, q] of [[z0, a - .05], [b + .05, z1]]) box(g, trim, near - out * .006, skirt / 2, (p + q) / 2, .012, skirt, q - p)
}

function plate(g: T.Object3D, x: number, y: number, z: number, yaw: number) {
  const s = at(g, x, y, z, yaw)
  slab(s, paint(0xf3f0e8, .4), 0, 0, .005, .075, .12, .01, .003)
  slab(s, paint(0xdcd8cd, .35), 0, 0, .012, .045, .06, .006, .002)
}

// 向きを持つ平たい絵。yaw 0 で +Z を向く
function sheet(g: T.Object3D, mat: T.Material, x: number, y: number, z: number, w: number, h: number, yaw = 0, roll = 0, pitch = 0) {
  const m = mesh(g, new T.PlaneGeometry(w, h), mat, x, y, z)
  m.rotation.set(pitch, yaw, roll, 'YXZ')
  return m
}

function jar(g: T.Object3D, x: number, y: number, z: number, color: number, brushes: number, seed: number) {
  const j = at(g, x, y, z), rand = random(seed)
  turned(j, paint(color, .3, 0), 0, 0, 0, [[0, 0], [.034, 0], [.036, .003], [.037, .09], [.035, .092], [.033, .09], [.032, .006], [0, .006]], 32)
  for (let i = 0; i < brushes; i++) {
    const a = rand() * 6.28, lean = .02 + rand() * .022, tall = .19 + rand() * .07, up = [Math.cos(a) * lean, Math.sin(a) * lean] as const
    const top = [up[0] * 2.4, tall, up[1] * 2.4] as const
    rod(j, paint([0xb98a52, 0x33455c, 0x7c2f2a, 0xd9cdb4][Math.floor(rand() * 4)], .4, 0), -up[0] * .6, .01, -up[1] * .6, ...top, .0032, 8)
    rod(j, steel, ...top, top[0] * 1.09, tall + .02, top[2] * 1.09, .004, 8)
    const tip = ball(j, paint([0x3a2a1e, 0xd8c9a8, 0x32506e, 0xa8432f][Math.floor(rand() * 4)], .9, 0), top[0] * 1.17, tall + .036, top[2] * 1.17, .0052, .019)
    tip.rotation.set(up[1] * 4, 0, -up[0] * 4)
  }
}

function stool(g: T.Object3D, x: number, z: number, tall: number, seat: T.Material, leg: T.Material, r = .16) {
  turned(g, seat, x, tall - .03, z, [[0, 0], [r - .01, 0], [r, .008], [r, .024], [r - .012, .032], [0, .03]], 44)
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + .6
    rod(g, leg, x + Math.cos(a) * r * .62, tall - .03, z + Math.sin(a) * r * .62, x + Math.cos(a) * r * 1.05, 0, z + Math.sin(a) * r * 1.05, .011, 12)
  }
  const ring = mesh(g, new T.TorusGeometry(r * .9, .006, 8, 40), leg, x, tall * .34, z, Math.PI / 2)
  ring.userData.ownUV = true
  block(x, z, r * 1.7, r * 1.7)
}

// 401 号室。画家の仕事場。長い一間で、突き当たりの大窓から光が入る
function atelier(g: T.Group, u: Unit) {
  const { x0, x1, z0, z1, h } = u, oak = wood(0xa98a63, .55), pine = wood(0xcdb084, .6)
  const brick = tiles(0xe6e2d8)
  brick.roughness = .88
  brick.normalScale.set(.9, .9)
  shell(g, u, { floor: concrete('concrete_floor_worn_001', 0xfff2e0, .5, .6, 2.2), wall: brick, ceiling: plaster(0xefede6), trim: dark })

  // 鉄枠の大窓
  const wz = (z0 + z1) / 2, ww = 2.9, wy = 1.62, wt = 1.5, frame = paint(0x2a2c2e, .45, .5), x = x1 - .012
  const light = daylight('glass', 2.1)
  sheet(g, light, x, wy, wz, ww, wt, -Math.PI / 2)
  for (let i = 0; i <= 5; i++) box(g, frame, x - .02, wy, wz - ww / 2 + ww / 5 * i, .05, wt + .04, i % 5 ? .022 : .045)
  for (let i = 0; i <= 3; i++) box(g, frame, x - .02, wy - wt / 2 + wt / 3 * i, wz, .05, i % 3 ? .022 : .045, ww + .04)
  slab(g, oak, x1 - .09, wy - wt / 2 - .035, wz, .18, .03, ww + .14, .005)
  pot(g, x1 - .1, wy - wt / 2 - .02, wz - 1.15, .055, .1, 0xb9694a)
  trailing(g, x1 - .1, wy - wt / 2 + .07, wz - 1.15, .5, 12)
  for (const [dz, c] of [[-.8, 0x3f6f7a], [-.68, 0x8a4b34], [-.52, 0xc79a3f]] as const) {
    turned(g, paint(c, .08, 0), x1 - .09, wy - wt / 2 - .02, wz + dz, [[0, 0], [.03, 0], [.032, .004], [.032, .12], [.012, .165], [.011, .215], [.013, .218]], 32)
  }

  // 梁と照明のレール
  for (const dx of [-2.2, -.6, 1]) box(g, oak, dx, h - .07, wz, .11, .14, z1 - z0)
  rod(g, black, -2.6, h - .18, wz, .9, h - .18, wz, .011, 12)
  for (const at of u.lamps) {
    const dx = at.at.x
    rod(g, black, dx, h - .18, wz, dx, h - .05, wz, .006, 10)
    turned(g, black, dx, h - .33, wz, [[.05, 0], [.056, .004], [.05, .1], [.018, .125], [.012, .15]], 36)
    mesh(g, new T.CircleGeometry(.046, 32), glow(0xffecd2, 8, 'atelier'), dx, h - .328, wz, Math.PI / 2)
  }

  // 画架と描きかけの大きな絵。画は四枚を差し替える
  const easel = at(g, -.55, 0, -4.95, -.42)
  for (const s of [-1, 1]) rod(easel, pine, s * .36, 0, .2, s * .1, 1.95, -.08, .017, 10)
  rod(easel, pine, 0, 1.9, -.08, 0, 0, -.62, .017, 10)
  rod(easel, pine, 0, .52, .13, 0, 2.15, -.1, .016, 10)
  slab(easel, pine, 0, .6, .16, .92, .035, .09, .004)
  for (const y of [.3, 1.2]) box(easel, pine, 0, y, .175 - y * .13, .62 - y * .28, .04, .018)
  const lean = -.135
  const canvas = new T.Group()
  canvas.position.set(0, 1.135, .118)
  canvas.rotation.x = lean
  easel.add(canvas)
  slab(canvas, paint(0xe9e3d3, .9, 0), 0, 0, 0, 1.06, 1.0, .03, .003)
  easel.updateWorldMatrix(true, true)
  const art = [0, 1, 2, 3].map(i => {
    const m = moving(g, 0, 0, 0)
    sheet(m, painting(i), 0, 0, 0, 1.05, .99)
    canvas.matrixWorld.decompose(m.position, m.quaternion, m.scale)
    m.position.add(new T.Vector3(0, 0, .0158).applyQuaternion(m.quaternion))
    return m
  })
  block(-.5, -5.05, .62, .55)

  // 作業台
  const bx = -1.2, bz = z0 + .34, bw = 2.6, top = .86
  slab(g, oak, bx, top - .025, bz, bw, .05, .62, .006)
  for (const s of [-1, 1]) for (const d of [-1, 1]) box(g, oak, bx + s * (bw / 2 - .06), (top - .05) / 2, bz + d * .25, .07, top - .05, .07)
  slab(g, pine, bx, .22, bz, bw - .16, .025, .5, .004)
  block(bx, bz, bw, .62)
  const rand = random(40)
  ;[[-1.1, 0xd9d4c6, 7, 1], [-.96, 0x6f8b94, 6, 2], [-1.04, 0x9b5a3a, 5, 3]].forEach(([dx, c, n, s], i) => jar(g, bx + dx, top, bz - .12 + (i === 2 ? .13 : 0), c, n, s))
  // 絵の具のチューブ
  const hues = [0xb5342a, 0x27508c, 0xe2b035, 0x3d7a4d, 0x7a3f7d, 0xe98a3a, 0x1c1d22, 0xf0ece0, 0x58a0a8, 0x8c5a36]
  for (let i = 0; i < 14; i++) {
    const t = at(g, bx - .68 + (i % 7) * .075 + rand() * .03, top + .011, bz - .02 + Math.floor(i / 7) * .14 + rand() * .04, rand() * 6.28), c = hues[i % hues.length]
    const body = mesh(t, loft([{ w: .018, d: .017, r: .008, y: 0 }, { w: .024, d: .018, r: .009, y: .018 }, { w: .029, d: .01, r: .004, y: .075 }, { w: .03, d: .0015, r: .0007, y: .092 }], 6), paint(0xdad8d2, .35, .6))
    body.rotation.x = Math.PI / 2
    const band = mesh(t, loft([{ w: .0263, d: .0172, r: .008, y: .03 }, { w: .0285, d: .0132, r: .006, y: .055 }], 6, false), paint(c, .5, 0))
    band.rotation.x = Math.PI / 2
    turned(t, paint(0x222222, .5, 0), 0, 0, -.011, [[0, 0], [.0065, 0], [.0065, .011], [0, .011]], 14).rotation.x = Math.PI / 2
  }
  // 調色板と布きれ
  const pal = at(g, bx + .02, top + .006, bz + .08, .5)
  const shape = new T.Shape()
  shape.absellipse(0, 0, .19, .135, 0, Math.PI * 2, false, 0)
  shape.holes.push(new T.Path().absellipse(.11, -.05, .02, .026, 0, Math.PI * 2, true, 0))
  mesh(pal, new T.ExtrudeGeometry(shape, { depth: .005, bevelEnabled: false, curveSegments: 40 }), wood(0x8a6238, .35), 0, 0, 0, -Math.PI / 2)
  for (let i = 0; i < 11; i++) {
    const a = .5 + i * .42
    ball(pal, paint(hues[i % hues.length], .25, 0), Math.cos(a) * .135, .007, Math.sin(a) * .092, .014 + rand() * .01, .006, .012 + rand() * .008)
  }
  for (const [dx, dz, c, s] of [[.3, .12, 0xd8d0bd, 1.2], [.95, .1, 0x8fa0a3, .9]]) {
    const heap = new T.SphereGeometry(1, 36, 20), p = heap.attributes.position
    for (let i = 0; i < p.count; i++) {
      const [a, b, e] = [p.getX(i), p.getY(i), p.getZ(i)], fold = 1 + Math.sin(a * 6 + e * 5 + dx * 9) * .16 + Math.sin(e * 11 - a * 4) * .07
      p.setXYZ(i, a * .085 * s * fold, Math.max(0, b) * .035 * fold, e * .065 * s * fold)
    }
    heap.computeVertexNormals()
    mesh(g, heap, fabric(c, .04, .8), bx + dx, top, bz + dz)
  }
  // 石膏の立体
  const gypsum = paint(0xeeebe3, .85, 0)
  ball(g, gypsum, bx + .56, top + .075, bz - .08, .075)
  mesh(g, new T.ConeGeometry(.075, .2, 48), gypsum, bx + .74, top + .1, bz - .14)
  box(g, gypsum, bx + .7, top + .05, bz + .06, .1, .1, .1, 0, .5)
  mesh(g, new T.CylinderGeometry(.05, .05, .18, 6), gypsum, bx + 1.1, top + .09, bz - .12)
  // 棚板の画材
  for (let i = 0; i < 4; i++) slab(g, [pine, fabric(0x4b5358, .05, .6), pine, fabric(0x9a5a44, .05, .6)][i], bx - .9 + i * .56, .3 + (i % 2) * .02, bz, .4, .13 + (i % 2) * .04, .34, .008)
  // 壁に留めた習作
  for (let i = 0; i < 9; i++) {
    const w = .2 + rand() * .12, tall = w * (1.1 + rand() * .35), px = bx - 1.15 + i * .29, py = 1.42 + (i % 2) * .3 + rand() * .06
    sheet(g, memory(i), px, py, z0 + .004 + i * .0004, w, tall, 0, (rand() - .5) * .09)
    ball(g, paint(hues[i], .3, 0), px, py + tall / 2 - .012, z0 + .008, .0055, .0055, .004)
  }

  // 壁に立て掛けた画布
  for (let i = 0; i < 5; i++) {
    const s = at(g, -2.1 + i * .05, 0, z1 - .12 - i * .055, Math.PI + .03 * (i % 2)), w = .72 + (i % 3) * .16, tall = .9 + ((i * 2) % 3) * .14
    const c = new T.Group()
    c.position.set(0, tall / 2 * Math.cos(.13), tall / 2 * .13)
    c.rotation.x = -.13
    s.add(c)
    if (i === 4) sheet(c, painting(4), 0, 0, .0135, w, tall)
    slab(c, paint(0xe6dfcd, .9, 0), 0, 0, 0, w, tall, .025, .002)
    for (const e of [-1, 1]) box(c, pine, e * (w / 2 - .02), 0, -.016, .035, tall, .014)
  }
  block(-2.0, z1 - .22, .95, .44)

  // くたびれた革張りの長椅子と編み物の膝掛け
  const sofa = at(g, .35, 0, z1 - .46, Math.PI), hide = paint(0x6b4027, .42, 0), foot = wood(0x4c3524, .5)
  mesh(sofa, padded(1.72, .16, .74, p => { p.y -= Math.cos(p.x * 1.6) * .012 }), hide, 0, .3, 0)
  for (const s of [-1, 1]) {
    mesh(sofa, padded(.82, .17, .6, p => { p.y -= .022 * Math.exp(-((p.x * 3) ** 2 + (p.z * 4) ** 2)) }, .3), hide, s * .41, .42, .05)
    const back = mesh(sofa, padded(.82, .44, .18, p => { p.z += p.y * p.y * .25 }, .34), hide, s * .41, .66, -.27)
    back.rotation.x = -.17
    mesh(sofa, padded(.19, .4, .74, undefined, .4), hide, s * .92, .42, 0)
    for (const d of [-1, 1]) rod(sofa, foot, s * .8, .24, d * .28, s * .84, 0, d * .31, .018, 12)
  }
  const wrap = at(g, .93, .515, z1 - .44, Math.PI + .25)
  mesh(wrap, padded(.5, .05, .4, p => { p.y += Math.sin(p.x * 22) * .006 + Math.sin(p.z * 17 + p.x * 8) * .006 }), knit(0x9c8a6c, .05, 1))
  const pillow = at(g, -.12, .55, z1 - .36, Math.PI - .3)
  pillow.rotation.x = 1.15
  drape(pillow, 'cushionB', fabric(0x4e6a70, .05, .9), .004)
  block(.35, z1 - .44, 2.0, .82)
  stool(g, -.25, -4.1, .46, wood(0x8f6a44, .5), pine)
  // 椅子の上のマグと筆
  turned(g, paint(0xd8cfba, .35, 0), -.2, .463, -4.06, [[0, 0], [.036, 0], [.039, .004], [.04, .08], [.037, .08], [.035, .008], [0, .008]], 32)
  stool(g, 1.12, -3.95, .3, fabric(0x5b6b52, .04, .9), black, .2)

  // 養生布と、その外まで飛んだ絵の具
  const cloth = new T.PlaneGeometry(2.0, 1.6, 60, 48), q = cloth.attributes.position
  for (let i = 0; i < q.count; i++) {
    const [a, b] = [q.getX(i), q.getY(i)]
    q.setZ(i, .003 + Math.max(0, Math.sin(a * 5 + b * 3.4) * Math.sin(b * 6 - a * 2) - .45) * .022)
  }
  cloth.computeVertexNormals()
  mesh(g, cloth, dropcloth(), -.62, 0, -4.78, -Math.PI / 2, 0, -.2)
  for (let i = 0; i < 90; i++) {
    const a = rand() * 6.28, d = .7 + rand() * .9, s = .0015 + rand() ** 5 * .011
    const spot = mesh(g, new T.CircleGeometry(s, 12), paint(hues[Math.floor(rand() * 10)], .5, 0), -.55 + Math.cos(a) * d, .0008 + i * .000004, -4.7 + Math.sin(a) * d * .85, -Math.PI / 2, 0, rand() * 6)
    spot.scale.y = .5 + rand() * .5
  }
  const bin = at(g, -2.83, 0, z0 + .26)
  turned(bin, paint(0x5c5f5c, .5, .4), 0, 0, 0, [[0, .006], [.12, .006], [.125, 0], [.14, .42], [.136, .42], [.12, .012]], 40)
  for (let i = 0; i < 7; i++) {
    const a = i * .95, r = .035 + (i % 3) * .022, lean = .07 + rand() * .05
    rod(bin, paint([0xf2eee2, 0xe3dac4, 0xd8e0e0][i % 3], .85, 0), Math.cos(a) * r, .03, Math.sin(a) * r, Math.cos(a) * (r + lean), .62 + rand() * .25, Math.sin(a) * (r + lean), .019, 18)
  }
  block(-2.83, z0 + .26, .28, .28)
  const ladder = at(g, 1.28, 0, z0 + .42, -.5)
  for (const s of [-1, 1]) for (const d of [-1, 1]) rod(ladder, pine, s * .2, 0, d * .34, s * .15, 1.32, d * .03, .016, 10)
  for (let i = 0; i < 4; i++) slab(ladder, pine, 0, .27 + i * .29, .28 - i * .068, .38 - i * .022, .022, .085, .003)
  slab(ladder, pine, 0, 1.33, 0, .34, .03, .16, .004)
  block(1.28, z0 + .42, .42, .55)
  pot(g, 1.28, 0, -3.35, .17, .32, 0x8d8a80)
  monstera(g, 1.28, .28, -3.35, .95, 77)
  block(1.28, -3.35, .34, .34)
  // 玄関の棚とラジカセ
  slab(g, pine, x0 + .16, .8, -3.15, .28, .03, .62, .004)
  for (const s of [-1, 1]) rod(g, black, x0 + .01, .58, -3.15 + s * .24, x0 + .24, .785, -3.15 + s * .24, .006, 10)
  const deck = at(g, x0 + .17, .815, -3.15, Math.PI / 2)
  slab(deck, paint(0x9ea0a0, .35, .6), 0, .075, 0, .42, .15, .11, .012)
  for (const s of [-1, 1]) {
    turned(deck, black, s * .135, .07, .055, [[.052, 0], [.052, .004], [.046, .006], [.02, .0005], [0, .003]], 36).rotation.x = Math.PI / 2
  }
  slab(deck, black, 0, .085, .0555, .1, .06, .004, .002)
  tube(deck, steel, [[-.18, .14, 0], [-.18, .205, 0], [0, .215, 0], [.18, .205, 0], [.18, .14, 0]], .006, 10, 40)
  plate(g, x0 + .001, 1.2, -3.42, Math.PI / 2)
  return { art }
}

// 405 号室。板の間と畳を襖で仕切った古い住まい
function washitsu(g: T.Group, u: Unit) {
  const { x0, x1, z0, z1, h } = u, cedar = wood(0x8b6a48, .5), pale = wood(0xc4a273, .55), old = wood(0x4b3020, .38)
  const earth = plaster(0xcdbf9c), split = mats, cz = (z0 + z1) / 2
  shell(g, u, { floor: wood(0x9a7650, .42), wall: earth, ceiling: wood(0xc9ad80, .6), trim: cedar, skirt: .05 })
  for (let z = z0 + .45; z < z1; z += .45) box(g, cedar, (x0 + x1) / 2, h - .012, z, x1 - x0, .024, .03)

  // 畳。三枚ずつの間に横向きの一枚半を挟む
  const rush = tatami(), hem = fabric(0x2f4a3c, .012, .8), L = split - x0, p = L / 3, k = 1.74, m = z1 - z0 - k * 2
  const mat = (x: number, z: number, w: number, d: number) => {
    const s = slab(g, rush, x, .015, z, w - .003, .03, d - .003, .003)
    s.userData.aligned = true
    for (const e of [-1, 1]) w > d ? box(g, hem, x, .0305, z + e * (d / 2 - .016), w - .004, .001, .03) : box(g, hem, x + e * (w / 2 - .016), .0305, z, .03, .001, d - .004)
  }
  for (let i = 0; i < 3; i++) for (const z of [z0 + k / 2, z1 - k / 2]) mat(x0 + p * (i + .5), z, p, k)
  mat(x0 + p, cz, p * 2, m)
  mat(x0 + p * 2.5, cz, p, m)
  box(g, cedar, split + .03, .016, cz, .07, .036, z1 - z0)

  // 襖の仕切り。中央を開けてある
  const gap = [-3.35, -1.85], fusuma = label(720, 1440, c => weave(c, 'crane'))
  fusuma.roughness = .9
  box(g, cedar, split, 1.84, cz, .09, .07, z1 - z0)
  box(g, earth, split, (h + 1.875) / 2, cz, .07, h - 1.875, z1 - z0)
  for (const [a, b] of [[z0, gap[0]], [gap[1], z1]]) {
    const z = (a + b) / 2, w = b - a
    block(split, z, .08, w)
    for (const e of [-1, 1]) {
      const zz = z + e * w / 4, dx = e * .012
      box(g, paint(0xe9e2d0, .9, 0), split + dx, .92, zz, .018, 1.77, w / 2)
      for (const s of [-1, 1]) {
        sheet(g, fusuma, split + dx + s * .0095, .92, zz, w / 2 - .05, 1.72, s * Math.PI / 2)
        for (const q of [-1, 1]) {
          box(g, old, split + dx + s * .008, .92, zz + q * (w / 4 - .012), .008, 1.77, .024)
          box(g, old, split + dx + s * .008, .92 + q * .875, zz, .008, .022, w / 2)
        }
        const pull = turned(g, brass, split + dx + s * .0095, .86, zz - e * (w / 4 - .07), [[.026, 0], [.026, .002], [.02, .003], [.018, .0005], [0, .0005]], 28)
        pull.rotation.z = -s * Math.PI / 2
      }
    }
  }
  for (const z of [...gap, z0 + .04, z1 - .04]) box(g, cedar, split, h / 2, z, .09, h, .075)
  // 長押と暖簾
  for (const s of [-1, 1]) box(g, cedar, (x0 + split) / 2, 1.86, s < 0 ? z0 + .012 : z1 - .012, L, .09, .024)
  const noren = label(1200, 420, c => weave(c, 'noren'))
  noren.side = T.DoubleSide
  noren.roughness = .95
  rod(g, pale, split + .07, 1.8, gap[0] + .05, split + .07, 1.8, gap[1] - .05, .011, 14)
  for (let i = 0; i < 3; i++) {
    const w = (gap[1] - gap[0] - .16) / 3, flap = new T.PlaneGeometry(w - .012, .42, 24, 8), q = flap.attributes.position, t = flap.attributes.uv
    for (let n = 0; n < q.count; n++) {
      q.setZ(n, Math.sin(q.getX(n) * 26 + i) * .009 * (.5 - q.getY(n)))
      t.setX(n, (t.getX(n) + 2 - i) / 3)
    }
    flap.computeVertexNormals()
    mesh(g, flap, noren, split + .07, 1.585, gap[0] + .08 + w * (i + .5), 0, Math.PI / 2)
  }

  // 障子窓
  const paper = daylight('paper', 1.25), sx = x0 + .03, sz = -2.5, sw = 2.0, sy = 1.17, st = 1.36
  box(g, cedar, x0 + .03, sy, sz, .05, st + .14, sw + .14)
  for (const e of [-1, 1]) {
    const z = sz + e * sw / 4, dx = sx + .03 + (e > 0 ? .02 : 0)
    mesh(g, region(sw / 2 - .03, st - .04, e > 0 ? 0 : .5, 0, e > 0 ? .5 : 1, 1), paper, dx, sy, z, 0, Math.PI / 2)
    for (const q of [-1, 1]) {
      box(g, pale, dx + .008, sy, z + q * (sw / 4 - .008), .022, st, .032)
      box(g, pale, dx + .008, sy + q * (st / 2 - .016), z, .022, .034, sw / 2)
    }
    for (let i = 1; i < 4; i++) box(g, pale, dx + .007, sy, z - sw / 4 + sw / 8 * i, .012, st, .009)
    for (let i = 1; i < 7; i++) box(g, pale, dx + .007, sy - st / 2 + st / 7 * i, z, .012, .009, sw / 2)
  }
  slab(g, cedar, x0 + .08, sy - st / 2 - .05, sz, .16, .035, sw + .24, .004)

  // 炬燵
  const kx = -7.75, kz = -2.45, top = .4, quilt = new T.BufferGeometry(), pos: number[] = [], uv: number[] = [], index: number[] = [], N = 144, M = 22
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2, t = j / M, hang = Math.max(0, (t - .35) / .65)
    const r = t < .35 ? .41 * t / .35 : .41 + .06 * Math.min(1, hang * 4) + hang ** 1.7 * .28
    const sq = 1 / (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** .2
    const fold = hang ** 1.2 * (Math.sin(a * 14 + 1) * .028 + Math.sin(a * 9 + 2.4) * .024)
    const R = r * sq + fold
    pos.push(Math.cos(a) * R, Math.max(.006 + .012 * (1 + Math.sin(a * 11)) * hang, (top - .03) * (1 - hang ** .85 * 1.02)), Math.sin(a) * R)
    uv.push(Math.cos(a) * (r * sq + hang * .2) / 1.5 + .5, Math.sin(a) * (r * sq + hang * .2) / 1.5 + .5)
    if (i < N && j < M) {
      const n = j * (N + 1) + i
      index.push(n, n + 1, n + N + 1, n + 1, n + N + 2, n + N + 1)
    }
  }
  quilt.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  quilt.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  quilt.setIndex(index)
  quilt.computeVertexNormals()
  const print = label(1024, 1024, c => weave(c, 'kasuri'))
  print.roughness = .96
  print.side = T.DoubleSide
  mesh(g, quilt, print, kx, .03, kz)
  slab(g, old, kx, top + .025, kz, .84, .035, .84, .008)
  block(kx, kz, 1.1, 1.1)
  const y = top + .0425
  // 急須と湯呑み、蜜柑、新聞
  const tea = at(g, kx - .1, y, kz + .05, .8), clay = paint(0x6d3a26, .5, 0)
  turned(tea, clay, 0, 0, 0, [[0, 0], [.036, 0], [.052, .02], [.056, .042], [.044, .066], [.026, .072], [.025, .077], [.008, .082], [.009, .092], [0, .095]], 44)
  rod(tea, clay, 0, .04, .05, 0, .07, .13, .0095, 14)
  rod(tea, clay, .045, .035, -.02, .088, .066, -.035, .0085, 14)
  for (const [dx, dz, c] of [[.12, .16, 0x5f7f86], [-.27, .12, 0x9a8a5f]]) turned(g, paint(c, .35, 0), kx + dx, y, kz + dz, [[0, 0], [.024, 0], [.031, .012], [.033, .07], [.031, .07], [.028, .014], [0, .012]], 32)
  const bowl = at(g, kx + .16, y, kz - .14)
  turned(bowl, wood(0x7a5233, .4), 0, 0, 0, [[0, 0], [.05, 0], [.1, .05], [.094, .05], [.05, .008], [0, .006]], 40)
  for (const [dx, dz, dy] of [[-.04, 0, .035], [.03, .03, .035], [.018, -.038, .035], [0, 0, .078]]) {
    ball(bowl, paint(0xe68a1f, .5, 0), dx, dy, dz, .031, .026)
    ball(bowl, paint(0x5a7a35, .7, 0), dx, dy + .0255, dz, .004, .0015)
  }
  const news = label(760, 1040, c => weave(c, 'news'))
  news.roughness = .95
  for (const [i, r] of [[0, .24], [1, .21]]) slab(g, paint(0xe5e0d2, .95, 0), kx - .2, y + .002 + i * .003, kz - .19, .27, .003, .37, .001, 0, r)
  sheet(g, news, kx - .2, y + .0072, kz - .19, .268, .368, .21, 0, -Math.PI / 2)
  const rim = paint(0x3a2c20, .3, .2), specs = at(g, kx - .19, y + .012, kz - .13, .9)
  for (const s of [-1, 1]) {
    mesh(specs, new T.TorusGeometry(.021, .0016, 8, 32), rim, s * .027, .018, 0, -.2)
    tube(specs, rim, [[s * .049, .024, 0], [s * .054, .022, -.06], [s * .052, .006, -.115]], .0014, 6, 14)
  }
  rod(specs, rim, -.007, .023, 0, .007, .023, 0, .0014, 6)
  for (const [name, c, dx, dz, yaw] of [['cushionB', 0x7a3c33, .02, .78, .1], ['cushionC', 0x4d5f3c, .84, .05, 1.7]] as const) drape(at(g, kx + dx, .032, kz + dz, yaw), name, fabric(c, .04, .9), .0042)

  // 和風の吊り灯
  const bars = wood(0x4b3020, .38)
  bars.userData.airy = true
  const lamp = u.lamps[0].at, shade = glow(0xffdcae, 1.9, 'washitsu')
  shade.userData.soft = u.slot + 4
  rod(g, black, lamp.x, h, lamp.z, lamp.x, lamp.y + .12, lamp.z, .0035, 8)
  slab(g, cedar, lamp.x, h - .012, lamp.z, .12, .024, .12, .004)
  for (const s of [-1, 1]) {
    box(g, shade, lamp.x + s * .2, lamp.y, lamp.z, .003, .17, .4)
    box(g, shade, lamp.x, lamp.y, lamp.z + s * .2, .4, .17, .003)
    for (const t of [-1, 1]) box(g, bars, lamp.x + s * .2, lamp.y, lamp.z + t * .2, .018, .22, .018)
    for (const t of [-1, 1]) {
      box(g, bars, lamp.x, lamp.y + s * .088, lamp.z + t * .2, .4, .012, .014)
      box(g, bars, lamp.x + t * .2, lamp.y + s * .088, lamp.z, .014, .012, .4)
    }
  }
  rod(g, paint(0xd9d2c0, .8, 0), lamp.x, lamp.y - .08, lamp.z, lamp.x, lamp.y - .55, lamp.z, .0016, 6)
  turned(g, pale, lamp.x, lamp.y - .59, lamp.z, [[0, 0], [.008, .004], [.009, .02], [.003, .04]], 16)

  // 板の間の小さな笠
  const dk = u.lamps[1].at
  turned(g, paint(0xe9e2d0, .5, 0), dk.x, h - .075, dk.z, [[.11, 0], [.115, .004], [.1, .05], [.05, .075]], 44)
  mesh(g, new T.CircleGeometry(.1, 40), glow(0xffe6c4, 5, 'washitsu'), dk.x, h - .07, dk.z, Math.PI / 2)

  // 箪笥と上の物
  const tx = -7.2, tz = z0 + .24, tw = 1.1, iron = paint(0x1f1d1b, .5, .6)
  slab(g, old, tx, .5, tz, tw, .94, .42, .005)
  for (let i = 0; i < 4; i++) for (const s of i ? [0] : [-1, 1]) {
    const w = i ? tw - .06 : tw / 2 - .04, dx = s * tw / 4, yy = .84 - i * .22
    slab(g, wood(0x5a3a25, .34), tx + dx, yy, tz + .212, w, .2, .016, .003)
    for (const e of i ? [-1, 1] : [0]) {
      const hx = tx + dx + e * w * .28
      slab(g, iron, hx, yy + .01, tz + .221, .07, .05, .003, .001)
      mesh(g, new T.TorusGeometry(.026, .0036, 8, 24, Math.PI), iron, hx, yy + .01, tz + .228, 0, 0, Math.PI)
    }
    if (i) turned(g, iron, tx, yy, tz + .22, [[.026, 0], [.026, .003], [0, .004]], 28).rotation.x = Math.PI / 2
  }
  for (const s of [-1, 1]) for (const yy of [.08, .5, .93]) slab(g, iron, tx + s * (tw / 2 - .025), yy, tz + .2125, .055, .06, .004, .001)
  block(tx, tz, tw, .44)
  const ty = .972
  const doll = moving(g, tx + .36, ty, tz + .02)
  daruma(doll)
  const clock = at(g, tx - .02, ty, tz - .02)
  slab(clock, wood(0x6d4426, .35), 0, .13, 0, .2, .26, .11, .03)
  mesh(clock, new T.CylinderGeometry(.075, .075, .006, 44), brass, 0, .155, .056, Math.PI / 2)
  sheet(clock, label(256, 256, c => weave(c, 'dial')), 0, .155, .0595, .134, .134).geometry = new T.CircleGeometry(.067, 44)
  const tray = at(g, tx - .34, ty, tz + .04, .1)
  turned(tray, paint(0x46606a, .25, 0), 0, 0, 0, [[0, 0], [.05, 0], [.088, .018], [.084, .019], [.05, .005], [0, .004]], 44)
  // 406 の鍵
  const key = moving(g, tx - .34, ty + .008, tz + .04)
  key.rotation.y = .7
  mesh(key, new T.TorusGeometry(.011, .0026, 8, 28), brass, 0, 0, 0, Math.PI / 2)
  rod(key, brass, .011, 0, 0, .052, 0, 0, .0027, 8)
  for (const d of [.038, .046]) box(key, brass, d, 0, .0055, .0045, .003, .009)
  slab(key, paint(0xb23a2c, .5, 0), -.03, 0, .012, .03, .003, .018, .001, 0, .5)
  sheet(key, label(150, 90, c => {
    c.fillStyle = '#b23a2c'
    c.fillRect(0, 0, 150, 90)
    c.fillStyle = '#f7efe0'
    c.font = '700 58px "Helvetica Neue", sans-serif'
    c.textAlign = 'center'
    c.fillText('406', 75, 66)
  }), -.03, .0018, .012, .028, .0168, .5, 0, -Math.PI / 2)

  // ブラウン管テレビ。砂嵐は neighbours.ts が映す
  const tv = at(g, x0 + .36, .03, z1 - .42, Math.PI * .78)
  slab(tv, old, 0, .16, 0, .56, .32, .4, .005)
  slab(tv, wood(0x6d4a2e, .4), 0, .16, .202, .5, .24, .01, .003)
  mesh(tv, loft([{ w: .5, d: .16, r: .03, y: .325, z: .1 }, { w: .52, d: .18, r: .03, y: .34, z: .1 }, { w: .52, d: .18, r: .03, y: .74, z: .1 }, { w: .5, d: .16, r: .03, y: .755, z: .1 }], 5), paint(0x3b3936, .45, 0))
  mesh(tv, padded(.46, .36, .34, undefined, .5), paint(0x2c2a28, .5, 0), 0, .53, -.05)
  slab(tv, paint(0x14130f, .35, 0), -.045, .55, .191, .375, .3, .008, .01)
  const tube0 = new T.PlaneGeometry(.335, .26, 20, 16), q = tube0.attributes.position
  for (let i = 0; i < q.count; i++) q.setZ(i, .011 * (1 - (q.getX(i) / .17) ** 2) * (1 - (q.getY(i) / .135) ** 2) + .001)
  tube0.computeVertexNormals()
  mesh(tv, tube0, crt, -.045, .55, .195)
  for (const yy of [.64, .565]) turned(tv, steel, .2, yy, .19, [[.021, 0], [.021, .012], [.016, .016], [0, .016]], 28).rotation.x = Math.PI / 2
  for (let i = 0; i < 7; i++) box(tv, black, .2, .42 + i * .012, .1905, .05, .004, .002)
  for (const s of [-1, 1]) rod(tv, steel, 0, .755, .05, s * .24, 1.12, -.02, .0024, 8)
  block(x0 + .38, z1 - .42, .55, .5)

  // 畳んだ布団、掛け軸、花
  const bx = -6.95, bz = z1 - .34
  for (const [i, c, t] of [[0, 0x8e9aa0, .12], [1, 0xd9d1bd, .1], [2, 0x5d6f86, .13]] as const) {
    mesh(g, padded(.92 - i * .03, t, .56 - i * .02, p => { p.y += Math.sin(p.x * 9 + i * 2) * .004 }, .2), fabric(c, .05, .6), bx, .09 + i * .118, bz)
  }
  drape(at(g, bx, .4, bz, .06), 'pillow', fabric(0xe8e0cc, .04, .6), .003)
  block(bx, bz, .94, .58)
  const scroll = label(420, 1260, c => weave(c, 'scroll'))
  scroll.roughness = .95
  sheet(g, scroll, -8.05, 1.2, z1 - .006, .4, 1.2, Math.PI)
  for (const yy of [.59, 1.81]) rod(g, old, -8.28, yy, z1 - .016, -7.82, yy, z1 - .016, .012, 14)
  turned(g, paint(0x39433e, .4, 0), -7.95, .03, z1 - .14, [[0, 0], [.04, 0], [.06, .05], [.055, .1], [.02, .16], [.018, .2], [.026, .21]], 36)
  blades(g, -7.95, .22, z1 - .14, .3, 61)

  // 板の間の流しと小物
  const fx = x1 - .9, fz = z1 - .29
  box(g, pale, fx, .41, fz, 1.1, .76, .52)
  for (let i = 0; i < 2; i++) {
    slab(g, wood(0xb28f5e, .5), fx - .27 + i * .54, .4, fz - .268, .52, .68, .018, .003)
    rod(g, steel, fx - .05 + i * .1, .58, fz - .292, fx - .05 + i * .1, .48, fz - .292, .004, 8)
  }
  slab(g, paint(0xb3b4b2, .3, .9), fx, .815, fz, 1.14, .05, .56, .006)
  box(g, paint(0x6b6d6b, .4, .9), fx + .22, .842, fz, .42, .003, .34)
  rod(g, steel, fx + .22, .84, z1 - .05, fx + .22, 1.02, z1 - .05, .01, 14)
  tube(g, steel, [[fx + .22, 1.02, z1 - .05], [fx + .22, 1.05, z1 - .1], [fx + .22, 1.03, z1 - .2], [fx + .22, 1.0, z1 - .21]], .008, 12, 24)
  const mosaic = tiles(0x9db6b0)
  box(g, mosaic, fx, 1.13, z1 - .005, 1.14, .58, .01)
  turned(g, paint(0xc7a84a, .25, .8), fx - .3, .84, fz, [[0, 0], [.085, 0], [.095, .03], [.09, .08], [.05, .115], [.03, .12], [.012, .126], [.013, .142], [0, .145]], 44)
  tube(g, paint(0x3a2a1c, .5, 0), [[fx - .38, .93, fz], [fx - .37, 1.03, fz], [fx - .3, 1.06, fz], [fx - .23, 1.03, fz], [fx - .22, .93, fz]], .007, 10, 30)
  rod(g, paint(0xc7a84a, .25, .8), fx - .22, .9, fz, fx - .14, .95, fz, .012, 14)
  slab(g, pale, fx, 1.55, z1 - .11, 1.1, .022, .2, .003)
  for (let i = 0; i < 6; i++) {
    const jx = fx - .46 + i * .17, c = [0x8a5a30, 0xd8c79b, 0x5e6f43, 0xa6452c, 0xe9e4d6, 0x6b4a2b][i]
    turned(g, paint(c, .3, 0), jx, 1.561, z1 - .11, [[0, 0], [.04, 0], [.044, .006], [.044, .1], [.034, .112], [.034, .118], [.036, .12], [.036, .134], [0, .136]], 30)
  }
  block(fx, fz, 1.14, .56)
  // 土間の下駄と置き薬、柱の温度計
  for (const s of [-1, 1]) {
    const clog = at(g, x1 - .5, 0, -1.58 + s * .06, Math.PI / 2 + s * .05)
    slab(clog, pale, 0, .045, 0, .09, .02, .23, .012)
    for (const d of [-.05, .06]) slab(clog, pale, 0, .018, d, .085, .036, .02, .002)
    tube(clog, fabric(0x7a2f2a, .02, .6), [[-.034, .055, -.035], [-.02, .085, .01], [0, .06, .065], [.02, .085, .01], [.034, .055, -.035]], .0055, 8, 24)
  }
  const shelf = at(g, x1 - .17, 0, z0 + .5, -Math.PI / 2)
  for (const yy of [.04, .42, .8, 1.16]) slab(shelf, cedar, 0, yy, 0, .84, .022, .3, .003)
  for (const s of [-1, 1]) slab(shelf, cedar, s * .42, .6, 0, .022, 1.18, .3, .003)
  const rand = random(88)
  let bookAt = -.38
  for (let i = 0; i < 15; i++) {
    const t = .016 + rand() * .022
    book(shelf, 5 + i * 3, bookAt + t / 2, .811, .11, t, .18 + rand() * .07, .15, 1)
    bookAt += t + .001
  }
  slab(shelf, fabric(0x8a6a45, .03, 1.3), -.2, .55, .01, .36, .22, .24, .015)
  slab(shelf, paint(0xb2382c, .4, 0), .2, .51, .02, .24, .15, .18, .01)
  turned(shelf, paint(0xd8cfb8, .4, 0), .24, .052, .02, [[0, 0], [.08, 0], [.11, .09], [.1, .2], [.06, .235], [.06, .25], [.066, .255]], 40)
  turned(shelf, paint(0x7b4a2c, .45, 0), -.16, .052, .02, [[0, 0], [.07, 0], [.09, .06], [.085, .16], [.05, .2], [.052, .215]], 40)
  pot(shelf, .2, 1.171, 0, .05, .085, 0x6f7f74)
  trailing(shelf, .2, 1.24, .03, .6, 22)
  block(x1 - .17, z0 + .5, .3, .86)
  plate(g, x1 - .001, 1.2, -3.15, -Math.PI / 2)
  return { key, doll }
}

// 映っているものは neighbours.ts が足す
export const crt = new T.MeshStandardMaterial({ color: 0x1a2120, roughness: .12 })
export const tank = new T.MeshStandardMaterial({ color: 0x7a1a12, roughness: .05, transparent: true, opacity: .72 })
export const print = new T.MeshStandardMaterial({ roughness: .4 })
export const trace = new T.MeshStandardMaterial({ color: 0x06120b, roughness: .15 })

function daruma(d: T.Group) {
  const red = paint(0xb02a20, .38, 0)
  ball(d, red, 0, .07, 0, .074, .072, .07)
  ball(d, paint(0xeed9bb, .55, 0), 0, .085, .03, .05, .04, .046)
  for (const s of [-1, 1]) {
    ball(d, paint(0xf7f4ec, .4, 0), s * .02, .088, .068, .0145, .0145, .006)
    if (s < 0) ball(d, black, s * .02, .088, .0735, .006, .006, .002)
    tube(d, black, [[s * .008, .108, .07], [s * .022, .115, .066], [s * .038, .106, .058]], .0032, 6, 14)
  }
  tube(d, black, [[-.02, .062, .07], [0, .067, .076], [.02, .062, .07]], .0022, 6, 12)
  for (const s of [-1, 1]) tube(d, brass, [[s * .014, .045, .071], [s * .045, .035, .058], [s * .062, .055, .035]], .0025, 6, 14)
}

// 406 号室。空の異変を追っていた人の暗室。入口の幕を抜けると奥が開ける
function darkroom(g: T.Group, u: Unit) {
  const { x0, x1, z0, z1, h } = u, soot = plaster(0x4a4744), grey = plaster(0x6e6962), ply = wood(0x8f7350, .6), metal = paint(0x5b6367, .45, .4)
  shell(g, u, { floor: concrete('concrete_floor_worn_001', 0x6d6a66, .42, .4, 1.6), wall: grey, ceiling: soot, trim: dark })

  // 光を遮る仕切りと幕
  const wx = -5.95, gz = [2.18, 3.08]
  for (const [a, b] of [[z0, gz[0]], [gz[1], z1]]) {
    box(g, soot, wx, h / 2, (a + b) / 2, .08, h, b - a)
    block(wx, (a + b) / 2, .08, b - a)
  }
  box(g, soot, wx, (h + 2.06) / 2, (gz[0] + gz[1]) / 2, .08, h - 2.06, gz[1] - gz[0])
  rod(g, steel, wx + .06, 2.04, gz[0] - .1, wx + .06, 2.04, gz[1] + .1, .01, 12)
  const velvet = fabric(0x26201f, .04, .6), folds = new T.PlaneGeometry(1, 1, 60, 14), p = folds.attributes.position
  velvet.side = T.DoubleSide
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) + .5, b = p.getY(i) + .5
    p.setXYZ(i, Math.sin(a * 44 + Math.sin(b * 4) * .5) * .035 * (1.2 - b * .4), .02 + b * 2.01, a * .3)
  }
  folds.computeVertexNormals()
  mesh(g, folds, velvet, wx + .06, 0, gz[0] - .1)

  // 入口側：上着掛けと積んだ箱
  const rand = random(19)
  for (let i = 0; i < 7; i++) {
    const s = at(g, x1 - .34 + (rand() - .5) * .05, Math.floor(i / 2) * .29, z0 + .3 + (i % 2) * .48, (rand() - .5) * .14)
    slab(s, paint([0xb48c60, 0xa47d54, 0xbf9a70][i % 3], .9, 0), 0, .143, 0, .44, .283, .4, .004)
    box(s, paint(0xd9c39c, .35, 0), 0, .2852, 0, .442, .001, .05)
    sheet(s, label(256, 128, c => {
      c.fillStyle = '#f3eee0'
      c.fillRect(0, 0, 256, 128)
      c.fillStyle = '#33302b'
      c.font = '600 44px "Hiragino Sans", sans-serif'
      c.fillText(['鯨 2019', '巨影 №3', '惑星 記録', '気象 2021', '録音', 'ネガ', '未整理'][i], 20, 78)
    }), -.2212, .17, 0, .16, .08, -Math.PI / 2)
  }
  block(x1 - .34, z0 + .54, .48, .92)

  // 赤い安全灯
  for (const { at: l } of u.lamps) {
    slab(g, black, l.x, h - .03, l.z, .16, .06, .16, .01)
    const lens = glow(0xff2a12, 6, 'darkroom')
    turned(g, lens, l.x, h - .11, l.z, [[0, 0], [.05, .006], [.066, .03], [.066, .05]], 36)
  }

  // 現像台。皿を三つ並べる
  const bx = -7.15, bz = z0 + .34, top = .88
  slab(g, ply, bx, top - .02, bz, 2.2, .04, .64, .004)
  for (const s of [-1, 0, 1]) for (const d of [-1, 1]) box(g, dark, bx + s * 1.04, (top - .04) / 2, bz + d * .27, .05, top - .04, .05)
  slab(g, ply, bx, .3, bz, 2.1, .02, .54, .003)
  block(bx, bz, 2.2, .64)
  const dish = [0xd8d4c8, 0xc9564a, 0x5a7f92]
  const prints: T.Group[] = []
  for (let i = 0; i < 3; i++) {
    const s = at(g, bx - .62 + i * .5, top, bz + .03)
    mesh(s, loft([
      { w: .4, d: .34, r: .02, y: 0 }, { w: .43, d: .37, r: .025, y: .07 }, { w: .444, d: .384, r: .03, y: .072 }, { w: .444, d: .384, r: .03, y: .068 },
      { w: .42, d: .36, r: .022, y: .066 }, { w: .392, d: .332, r: .018, y: .008 }, { w: .3, d: .24, r: .01, y: .006 },
    ], 6), paint(dish[i], .3, 0))
    const pool = new T.PlaneGeometry(.405, .345)
    mesh(s, pool, tank, 0, .045, 0, -Math.PI / 2)
    tube(s, steel, [[.1, .03, .05], [.16, .075, .12], [.23, .11, .19]], .004, 8, 16)
    if (!i) {
      const m = moving(g, bx - .62, top + .034, bz + .03)
      sheet(m, print, 0, 0, 0, .25, .19, .12, 0, -Math.PI / 2)
      prints.push(m)
    } else sheet(s, photo(i + 3), .01, .02, 0, .24, .18, -.1 * i, 0, -Math.PI / 2)
  }
  // 引き伸ばし機
  const e = at(g, bx + .82, top, bz - .02, 0)
  slab(e, ply, 0, .015, 0, .4, .03, .46, .004)
  rod(e, steel, 0, .03, -.17, 0, .86, -.17, .016, 18)
  slab(e, black, 0, .56, -.1, .1, .09, .17, .012)
  turned(e, paint(0x2b2d2f, .3, .4), 0, .5, .03, [[.03, 0], [.034, .004], [.034, .05], [.07, .08], [.085, .16], [.085, .27], [.06, .31], [0, .32]], 40)
  for (let i = 0; i < 5; i++) mesh(e, new T.TorusGeometry(.04 + i * .004, .005, 8, 32), black, 0, .465 - i * .012, .03, Math.PI / 2)
  turned(e, steel, 0, .385, .03, [[.012, 0], [.022, .001], [.024, .01], [.024, .028], [.03, .03]], 32)
  sheet(e, photo(1), 0, .032, .04, .2, .15, 0, 0, -Math.PI / 2)
  turned(e, steel, .07, .56, -.1, [[.02, 0], [.02, .014], [0, .015]], 24).rotation.z = -Math.PI / 2
  // 薬品の瓶
  for (let i = 0; i < 8; i++) {
    const s = at(g, bx - 1.0 + i * .25, .311, bz + (i % 2) * .12, rand() * .8 - .4), c = [0x4b2a14, 0xe4e0d4, 0x3a2412, 0x8f9a96][i % 4]
    turned(s, paint(c, i % 2 ? .4 : .1, 0), 0, 0, 0, [[0, 0], [.052, 0], [.056, .005], [.056, .17], [.022, .215], [.02, .25]], 32)
    turned(s, black, 0, .25, 0, [[.024, 0], [.024, .022], [0, .023]], 24)
    mesh(s, new T.CylinderGeometry(.0565, .0565, .08, 24, 1, true, -.8, 1.6), label(200, 110, ctx => {
      ctx.fillStyle = '#efe8d6'
      ctx.fillRect(0, 0, 200, 110)
      ctx.fillStyle = '#33302b'
      ctx.textAlign = 'center'
      ctx.font = '600 38px "Hiragino Sans", sans-serif'
      ctx.fillText(['現像液', '停止液', '定着液', '水洗'][i % 4], 100, 68)
    }), 0, .09, 0)
  }

  // 紐に吊るした写真
  const cord = paint(0xcfc6b0, .8, 0), from = new T.Vector3(x0 + .02, 1.9, z0 + .75), to = new T.Vector3(wx - .05, 1.92, z0 + .95)
  const line = new T.QuadraticBezierCurve3(from, from.clone().lerp(to, .5).setY(1.76), to)
  mesh(g, new T.TubeGeometry(line, 40, .0016, 5), cord)
  for (let i = 0; i < 9; i++) {
    const t = .07 + i * .107, at0 = line.getPoint(t), s = at(g, at0.x, at0.y, at0.z, .07 + (rand() - .5) * .25), m = photo(i)
    m.side = T.DoubleSide
    sheet(s, m, 0, -.085, 0, .21, .155, 0, (rand() - .5) * .07)
    slab(s, ply, 0, -.004, 0, .011, .05, .012, .002)
  }

  // 壁一面の地図と糸。赤い灯の下では赤い糸は見えない
  const mx = x0 + .006, mz = 1.75
  const board = label(1800, 1100, c => weave(c, 'map'))
  board.roughness = .9
  sheet(g, board, mx, 1.5, mz, 2.3, 1.4, Math.PI / 2)
  const pins: [number, number][] = [[-.8, .3], [-.32, .44], [.1, .05], [.55, .34], [.86, -.2], [.28, -.42], [-.5, -.28]]
  const thread = paint(0xf3ecdc, .7, 0)
  pins.forEach(([dz, dy], i) => {
    const [ez, ey] = pins[(i * 3 + 2) % pins.length]
    ball(g, paint(0xf6f1e4, .25, 0), mx + .014, 1.5 + dy, mz + dz, .007)
    rod(g, thread, mx + .014, 1.5 + dy, mz + dz, mx + .014, 1.5 + ey, mz + ez, .0021, 6)
    if (i < 5) sheet(g, photo(i + 2), mx + .004 + i * .0006, 1.5 + dy - .1, mz + dz + .04, .18, .135, Math.PI / 2, (rand() - .5) * .16)
  })

  // 記録机。受信機と波形
  const dz = z1 - .36, dx = -7.38
  slab(g, metal, dx, .74, dz, 1.8, .035, .68, .005)
  for (const s of [-1, 1]) {
    slab(g, metal, dx + s * .7, .37, dz, .38, .7, .62, .006)
    for (let i = 0; i < 3; i++) {
      slab(g, paint(0x687176, .42, .4), dx + s * .7, .6 - i * .22, dz - .315, .35, .2, .014, .003)
      slab(g, steel, dx + s * .7, .64 - i * .22, dz - .327, .11, .012, .014, .003)
    }
  }
  block(dx, dz, 1.8, .68)
  const y = .7575, radio = at(g, dx - .42, y, dz + .1, Math.PI + .12)
  slab(radio, paint(0x4d5552, .4, .4), 0, .13, 0, .52, .26, .3, .008)
  slab(radio, paint(0xb9b8ae, .35, .5), 0, .13, .151, .5, .24, .006, .003)
  const dialFace = label(600, 200, c => weave(c, 'band'), .9)
  dialFace.userData.layer = 'radio'
  sheet(radio, dialFace, -.06, .18, .1545, .3, .1)
  for (const [kx, ky, r] of [[-.17, .065, .032], [-.06, .065, .02], [.01, .065, .02], [.08, .065, .02], [.18, .07, .036], [.18, .19, .024]]) {
    turned(radio, black, kx, ky, .154, [[r, 0], [r, .018], [r * .85, .023], [0, .023]], 32).rotation.x = Math.PI / 2
    box(radio, paint(0xe8e4d8, .5, 0), kx, ky + r * .55, .1775, .002, r * .6, .001)
  }
  // オシロスコープ
  const scope = at(g, dx + .12, y, dz + .12, Math.PI - .1)
  slab(scope, paint(0x8a9291, .4, .4), 0, .14, 0, .34, .28, .34, .008)
  mesh(scope, new T.CylinderGeometry(.092, .092, .02, 48), black, -.055, .16, .172, Math.PI / 2)
  mesh(scope, new T.CircleGeometry(.08, 48), trace, -.055, .16, .1826)
  for (let i = 0; i < 6; i++) turned(scope, black, .085 + (i % 2) * .05, .23 - Math.floor(i / 2) * .07, .17, [[.014, 0], [.014, .014], [0, .015]], 20).rotation.x = Math.PI / 2
  // 観測日誌、鉛筆、灰皿の代わりの缶
  const log = at(g, dx + .04, y, dz - .17, Math.PI - .12)
  for (const s of [-1, 1]) {
    const leaf = new T.PlaneGeometry(.17, .24, 14, 1), v = leaf.attributes.position
    for (let i = 0; i < v.count; i++) v.setZ(i, .012 * Math.max(0, Math.sin((.5 + s * v.getX(i) / .17) * Math.PI)) ** .7 + .003)
    leaf.computeVertexNormals()
    const page = label(510, 720, c => weave(c, s < 0 ? 'logA' : 'logB'))
    page.roughness = .95
    mesh(log, leaf, page, s * .085, .004, 0, -Math.PI / 2)
  }
  slab(log, paint(0x2c3036, .7, 0), 0, .002, 0, .36, .004, .25, .002)
  rod(g, paint(0xd6a13a, .45, 0), dx + .24, y + .004, dz - .1, dx + .33, y + .004, dz - .25, .0037, 6)
  turned(g, paint(0xc9cac6, .3, .8), dx + .46, y, dz - .05, [[0, 0], [.033, 0], [.033, .1], [.031, .1], [.031, .006], [0, .006]], 32)
  for (let i = 0; i < 5; i++) rod(g, paint([0x2f5d8a, 0xd6a13a, 0xa33a30, 0x2d2d2d, 0xe8e3d6][i], .45, 0), dx + .46 + Math.cos(i * 1.3) * .01, y + .01, dz - .05 + Math.sin(i * 1.3) * .01, dx + .46 + Math.cos(i * 1.3) * .036, y + .17, dz - .05 + Math.sin(i * 1.3) * .036, .0035, 8)
  const pile = at(g, dx + .66, y, dz + .14)
  for (let i = 0; i < 6; i++) slab(pile, paint([0x3e4a58, 0x7a4638, 0xcbbf9f, 0x48604c, 0x2e2c2a, 0x8a7a58][i], .7, 0), (rand() - .5) * .02, .014 + i * .027, 0, .2, .026, .27, .003, 0, (rand() - .5) * .3)
  // 背もたれのない回転椅子
  const cx = dx + .02, cz = dz - .72
  turned(g, paint(0x2f2d2b, .55, 0), cx, .46, cz, [[0, 0], [.16, 0], [.18, .02], [.18, .045], [.16, .06], [0, .058]], 44)
  rod(g, steel, cx, .08, cz, cx, .47, cz, .022, 20)
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257
    rod(g, dark, cx, .085, cz, cx + Math.cos(a) * .24, .05, cz + Math.sin(a) * .24, .015, 10)
    ball(g, black, cx + Math.cos(a) * .24, .026, cz + Math.sin(a) * .24, .026)
  }
  block(cx, cz, .34, .34)

  // 目張りした窓。隙間から細く光が漏れる
  const leak = glow(0xffd9ae, 3, 'pane'), nx = -6.65
  leak.userData.soft = 3
  box(g, dark, nx, 1.5, z1 - .012, .9, 1.0, .024)
  const foil = paint(0x8f9290, .3, .85), tape = paint(0x9c8a5a, .5, 0)
  slab(g, foil, nx, 1.5, z1 - .03, .84, .94, .012, .004)
  for (const s of [-1, 1]) {
    box(g, tape, nx, 1.5 + s * .47, z1 - .0372, .9, .05, .001, 0, 0, s * .012)
    box(g, tape, nx + s * .42, 1.5, z1 - .0376, .05, .98, .001, 0, 0, -s * .01)
  }
  box(g, leak, nx + .447, 1.46, z1 - .0385, .004, .52, .001, 0, 0, .012)

  // 書類棚と望遠鏡
  const cab = at(g, -6.22, 0, z0 + .98, -Math.PI / 2)
  slab(cab, metal, 0, .66, 0, .46, 1.3, .42, .006)
  for (let i = 0; i < 4; i++) {
    slab(cab, paint(0x687176, .42, .4), 0, 1.15 - i * .315, .212, .42, .295, .016, .004)
    slab(cab, steel, 0, 1.2 - i * .315, .228, .12, .014, .018, .003)
    sheet(cab, label(180, 70, c => {
      c.fillStyle = '#efe8d6'
      c.fillRect(0, 0, 180, 70)
      c.fillStyle = '#33302b'
      c.font = '600 36px "Hiragino Sans", sans-serif'
      c.textAlign = 'center'
      c.fillText(['目撃談', '軌道', '音', '×'][i], 90, 48)
    }), 0, 1.245 - i * .315, .2205, .075, .03)
  }
  block(-6.22, z0 + .98, .44, .48)
  const scopeAt = at(g, x0 + .5, 0, .55, .7)
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + .3
    rod(scopeAt, wood(0x9a7448, .45), Math.cos(a) * .04, 1.02, Math.sin(a) * .04, Math.cos(a) * .36, 0, Math.sin(a) * .36, .017, 10)
  }
  turned(scopeAt, brass, 0, 1.0, 0, [[0, 0], [.045, 0], [.045, .04], [.02, .06], [.02, .1], [0, .1]], 32)
  const barrel = new T.Group()
  barrel.position.y = 1.12
  barrel.rotation.set(.95, 0, 0)
  scopeAt.add(barrel)
  turned(barrel, paint(0xe6e1d3, .3, 0), 0, -.4, 0, [[.04, 0], [.042, .002], [.042, .72], [.052, .73], [.052, .9], [.049, .9], [.047, .74], [0, .74]], 40)
  turned(barrel, brass, 0, -.52, 0, [[0, 0], [.018, 0], [.02, .004], [.02, .06], [.028, .064], [.028, .12], [.043, .122]], 32)
  block(x0 + .5, .55, .5, .5)
  plate(g, x1 - .001, 1.2, u.door.z + .62, -Math.PI / 2)
  return { prints }
}

export function buildUnits() {
  const make = <T0>(name: keyof typeof units, build: (g: T.Group, u: Unit) => T0) => {
    const group = new T.Group(), parts = build(group, units[name]), { x, z, w, s, hinge } = units[name].door
    const inner = portal(name, 'own')
    group.add(inner)
    // 閉じた扉と、部屋の中へ開いた扉の当たり判定
    const gate = block(x - s * .07, z, .14, w), wing = block(x - s * (.14 + w / 2), 99, w, .05)
    return { group, inner, gate, wing, ajar: z + hinge * (w / 2 - .025), shut: z, ...parts }
  }
  return { atelier: make('atelier', atelier), washitsu: make('washitsu', washitsu), darkroom: make('darkroom', darkroom) }
}

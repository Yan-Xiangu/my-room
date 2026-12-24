import * as T from 'three'
import { coldCorner, counter, stove, worktop } from './appliances'
import { ball, block, box, glow, label, mesh, moving, paint, rod, slab, tube, turned } from './parts'
import { drape } from './cloth'
import { fabric, floorboards, plaster, tiles, wood } from './finishes'
import { entry, shoe } from './hall'
import { ceilingLamp, door, hall, opening, privy, room, wall } from './layout'
import { leaf } from './bath'

const { x0, x1, z0, z1, h } = room
const depth = z1 - z0, length = x1 - x0
const cx = (x0 + x1) / 2

function shell(g: T.Group) {
  const floor = box(g, floorboards(), cx, -.05, 0, length + .1, .1, depth + .1)
  floor.userData.aligned = true
  const paper = plaster(0xeae7df), white = plaster(0xf2f1ed)
  const concrete = paint(0xb9b1a4, .9)
  const trim = wood(0xa8927a, .5)
  box(g, white, cx, h + .06, 0, length + .3, .12, depth + .3)
  box(g, paper, cx, h / 2, z0 - .07, length + .28, h, .14)
  const gap = [privy.x - privy.w / 2, privy.x + privy.w / 2]
  for (const [a, b] of [[x0 - .14, gap[0]], [gap[1], x1 + .14]]) {
    box(g, paper, (a + b) / 2, h / 2, z1 + .07, b - a, h, .14)
    block((a + b) / 2, z1 + .07, b - a, .14)
  }
  box(g, paper, privy.x, (h + privy.h) / 2, z1 + .07, privy.w, h - privy.h, .14)
  for (const [a, b] of [[z0, door.z - door.w / 2], [door.z + door.w / 2, z1]]) box(g, paper, x0 - .06, h / 2, (a + b) / 2, .12, h, b - a)
  box(g, paper, x0 - .06, (h + door.h) / 2, door.z, .12, h - door.h, door.w)
  // 窓側の壁
  for (const [a, b] of [[z0, opening.z0], [opening.z1, z1]]) {
    box(g, paper, x1 + .03, h / 2, (a + b) / 2, .06, h, b - a)
    box(g, concrete, x1 + .1, h / 2, (a + b) / 2, .08, h, b - a)
    block(x1 + wall / 2, (a + b) / 2, wall, b - a)
  }
  const span = opening.z1 - opening.z0, above = h - opening.h
  box(g, paper, x1 + .03, opening.h + above / 2, 0, .06, above, span)
  box(g, concrete, x1 + .1, opening.h + above / 2, 0, .08, above, span)
  for (const z of [z0 + .008, z1 - .008]) box(g, trim, cx, h - .02, z, length, .04, .016)
  box(g, trim, cx, .035, z0 + .008, length, .07, .016)
  for (const [a, b] of [[x0, gap[0] - .06], [gap[1] + .06, x1]]) box(g, trim, (a + b) / 2, .035, z1 - .008, b - a, .07, .016)
  for (const z of [[z0, door.z - door.w / 2 - .065], [door.z + door.w / 2 + .065, z1]]) box(g, trim, x0 + .008, .035, (z[0] + z[1]) / 2, .016, .07, z[1] - z[0])
  for (const [a, b] of [[z0, opening.z0], [opening.z1, z1]]) box(g, trim, x1 - .008, .035, (a + b) / 2, .016, .07, b - a)
}

function frame(g: T.Group) {
  const alu = paint(0x3b3936, .42, .55)
  const { z0: a, z1: b, h: top } = opening
  const x = x1 + .07
  box(g, alu, x, top - .02, 0, .15, .04, b - a)
  box(g, alu, x, .006, 0, .16, .03, b - a)
  for (const z of [a + .02, b - .02]) box(g, alu, x, top / 2, z, .15, top, .04)
  const rail = paint(0xa8a7a2, .3, .8)
  for (const dx of [-.03, .03]) box(g, rail, x + dx, .024, 0, .008, .012, b - a - .06)
}

const pane = new T.MeshStandardMaterial({
  color: 0xf2f7f8, roughness: .02, metalness: 1, transparent: true, opacity: .07, depthWrite: false, side: T.DoubleSide,
})

function sash(width: number, handle: number) {
  const g = new T.Group()
  const alu = paint(0x3b3936, .42, .55), seal = paint(0x1d1c1b, .8)
  const top = opening.h - .05, w = .05
  box(g, alu, 0, .055, 0, .03, .07, width)
  box(g, alu, 0, top - .03, 0, .03, .06, width)
  for (const s of [-1, 1]) {
    box(g, alu, 0, top / 2 + .01, s * (width - w) / 2, .03, top - .02, w)
    box(g, seal, 0, top / 2, s * (width / 2 - w - .004), .012, top - .12, .008)
  }
  box(g, pane, 0, top / 2 + .01, 0, .006, top - .1, width - w * 2)
  box(g, paint(0x1f1e1d, .5, .3), -.019, 1.0, handle * (width / 2 - .025), .012, .16, .022)
  return g
}

// 窓の左右に束ねたカーテン。引くと真ん中で合わさる
function curtains(g: T.Group) {
  const cloth = fabric(0xa9b09a, .1, .5), sash = fabric(0x7d8570, .1)
  cloth.side = T.DoubleSide
  const metal = paint(0x2e2b28, .4, .6)
  rod(g, metal, x1 - .1, 2.2, -1.95, x1 - .1, 2.2, 1.95, .011)
  return [-1, 1].map(s => {
    ball(g, metal, x1 - .1, 2.2, s * 1.97, .022)
    const hung = moving(g, x1 - .1, 0, 0), folds = new T.PlaneGeometry(1, 1, 96, 26), uv = folds.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 19, uv.getY(i) * 21.7)
    mesh(hung, folds, cloth).userData.ownUV = true
    gather(folds, s, 0)
    const tie = moving(g, x1 - .1, .93, s * 1.79)
    box(tie, sash, 0, 0, 0, .11, .045, .31)
    return { hung, tie, s }
  })
}

// k = 0 で束ね、1 で閉じる。平らな板の格子番号から形を決めるので、結合後の形にも使える
export function gather(g: T.BufferGeometry, s: number, k: number) {
  const p = g.attributes.position, cols = 97, rows = 27
  const from = s * 1.93, to = T.MathUtils.lerp(s * 1.36, s * -.015, k), loose = Math.max(0, 1 - k * 5)
  for (let i = 0; i < p.count; i++) {
    const u = i % cols / (cols - 1), v = 1 - Math.floor(i / cols) / (rows - 1)
    // 留め紐の高さで絞る
    const tie = Math.exp(-(((v - .42) / .16) ** 2)) * loose
    const spread = u * (1 - .5 * tie)
    const sway = Math.sin(v * 5) * .35 + k * Math.sin(u * 9 + v * 2.2) * .5
    const wave = Math.sin(u * Math.PI * 14 + sway) * (.036 - .014 * tie + k * .006 * (1 - v))
    p.setXYZ(i, wave, .02 + v * 2.17, from + (to - from) * spread)
  }
  p.needsUpdate = true
  g.computeVertexNormals()
  g.computeBoundingSphere()
  g.computeBoundingBox()
}

function entrance(g: T.Group) {
  const jamb = paint(0x3a3937, .4, .45), casing = wood(0x7b614b, .46), dark = paint(0x2d2a27, .5, .4)
  const { z, w, h: top } = door, deep = x0 - hall.x1
  // 枠と沓摺
  for (const e of [-1, 1]) {
    box(g, jamb, x0 - deep / 2, top / 2, z + e * (w / 2 + .006), deep, top, .014)
    slab(g, casing, x0 + .008, (top + .06) / 2, z + e * (w / 2 + .035), .026, top + .06, .06, .003)
    box(g, jamb, hall.x1 + door.thick + .012, top / 2, z + e * (w / 2 - .006), .018, top, .014)
  }
  box(g, jamb, x0 - deep / 2, top + .006, z, deep, .014, w)
  slab(g, casing, x0 + .008, top + .03, z, .026, .06, w + .13, .003)
  box(g, paint(0xa9a8a3, .35, .85), x0 - deep / 2, .002, z, deep + .02, .012, w)
  const mat = new T.Group()
  mat.position.set(x0 + .42, .008, z)
  mat.rotation.y = -.04
  g.add(mat)
  slab(mat, fabric(0x6a6258, .03, 1.6), 0, 0, 0, .5, .016, .8, .007)
  for (const e of [-1, 1]) slab(mat, fabric(0x8d8371, .03, 1.2), e * .2, .0012, 0, .02, .016, .74, .004)
  // 靴
  const canvas = fabric(0x37506b, .02, .8), suede = fabric(0x8a6f52, .05, .3), rubber = paint(0xe9e4d8, .7, 0), gum = paint(0x3a2d22, .7, 0)
  for (const e of [-1, 1]) {
    shoe(g, x0 + .19, .06 + e * .055, Math.PI / 2 + e * .05, canvas, rubber, e)
    shoe(g, x0 + .19, .3 + e * .055, Math.PI / 2 - .06 + e * .03, suede, gum, e)
  }
  // スイッチ
  box(g, paint(0xf3f0e8, .4), x0 + .006, 1.2, .16, .012, .12, .075)
  box(g, paint(0xdcd8cd, .35), x0 + .014, 1.2, .16, .008, .06, .045)
  // コート掛け
  const rail = .98
  box(g, wood(0xa28a70), x0 + .012, 1.78, rail, .024, .08, 1.16)
  for (const dz of [-.46, -.16, .14, .44]) {
    rod(g, dark, x0 + .02, 1.775, rail + dz, x0 + .082, 1.79, rail + dz, .0065, 12)
    ball(g, dark, x0 + .084, 1.791, rail + dz, .011)
  }
  const hook = paint(0xc9c6be, .25, .9), oak = wood(0x9b7650, .5)
  for (const [name, color, dz, size] of [['coat', 0x5c6656, -.16, .05], ['jacket', 0x3b4a5d, .44, .035]] as const) {
    const h = new T.Group()
    h.position.set(x0 + .062, 1.705, rail + dz)
    h.rotation.y = Math.PI / 2
    g.add(h)
    tube(h, hook, [[0, -.01, 0], [0, .05, 0], [.004, .078, .004], [.02, .098, .008], [.003, .116, .01], [-.014, .1, .01]], .0023, 8, 24)
    tube(h, oak, [[-.19, -.1, 0], [-.12, -.07, 0], [-.05, -.036, 0], [0, -.018, 0], [.05, -.036, 0], [.12, -.07, 0], [.19, -.1, 0]], .0065, 12, 30)
    const cloth = fabric(color, size, .9), { pos, edges } = drape(h, name, cloth, .0034)
    // 襟ぐりと前立てに沿って芯を入れ、ボタンを留める
    const collar = edges.flat().filter(p => p.y > -.16 && Math.abs(p.x) < .11).sort((a, b) => Math.atan2(a.x, a.z + .02) - Math.atan2(b.x, b.z + .02))
    if (collar.length > 5) {
      const roll = mesh(h, new T.TubeGeometry(new T.CatmullRomCurve3(collar), 40, .015, 10), cloth)
      roll.position.y = .004
    }
    for (let i = 0; i < 4; i++) {
      const y = -.24 - i * (name === 'coat' ? .16 : .12)
      let front = -1
      for (let k = 0; k < pos.length; k += 3) if (Math.abs(pos[k] - .03) < .012 && Math.abs(pos[k + 1] - y) < .012) front = Math.max(front, pos[k + 2])
      if (front > -.05) mesh(h, new T.CylinderGeometry(.0095, .0095, .004, 20), dark, .03, y, front + .002, Math.PI / 2)
    }
  }
}

// 浴室の引き戸まわり。戸は壁の中へ入る
function washroomDoor(g: T.Group) {
  const casing = wood(0x7b614b, .46), { x, w, h: top, z } = privy
  for (const e of [-1, 1]) {
    slab(g, casing, x + e * (w / 2 + .027), (top + .054) / 2, z1 - .006, .054, top + .054, .024, .003)
    box(g, casing, x + e * (w / 2 - .004), top / 2, (z1 + z) / 2, .012, top, z - z1)
  }
  slab(g, casing, x, top + .027, z1 - .006, w, .054, .024, .003)
  box(g, casing, x, top - .004, (z1 + z) / 2, w, .012, z - z1)
  box(g, casing, x, .004, (z1 + z) / 2, w, .016, z - z1)
  for (const e of [-1, 1]) {
    box(g, paint(0xf3f0e8, .4), .2, 1.2 + e * .031, z1 - .006, .075, .058, .012)
    box(g, paint(0xdcd8cd, .35), .2, 1.2 + e * .031, z1 - .014, .045, .032, .008)
  }
  mesh(g, new T.PlaneGeometry(.05, .009), label(200, 36, c => {
    c.fillStyle = '#f3f0e8'
    c.fillRect(0, 0, 200, 36)
    c.fillStyle = '#55524c'
    c.font = '26px "Hiragino Sans", sans-serif'
    c.textAlign = 'center'
    c.fillText('浴室', 100, 28)
  }), .2, 1.252, z1 - .0125, 0, Math.PI)
}

function closet(g: T.Group) {
  const door = plaster(0xe4ddcf), edge = wood(0x7a6450)
  const z = z0 + .012
  box(g, edge, -2.3, 2.02, z, 1.56, .04, .05)
  box(g, edge, -2.3, .012, z, 1.56, .024, .05)
  for (const x of [-3.06, -1.54]) box(g, edge, x, 1.02, z, .04, 2.04, .05)
  for (const s of [-1, 1]) {
    const x = -2.3 + s * .37
    box(g, door, x, 1.01, z + (s > 0 ? .012 : 0), .75, 1.96, .02)
    for (const e of [-1, 1]) box(g, edge, x + e * .37, 1.01, z + (s > 0 ? .014 : .002), .018, 1.96, .024)
    mesh(g, new T.CylinderGeometry(.028, .028, .006, 24), paint(0x3a2f26, .4, .5), x + s * .29, .98, z + (s > 0 ? .024 : .012), Math.PI / 2)
  }
}

function kitchen(g: T.Group) {
  const face = wood(0xd9c3a3, .5), steel = paint(0xb3b4b2, .28, .9), dark = paint(0x252423, .35, .3)
  const { x, z, w } = counter
  box(g, dark, x, .035, z + .05, w - .02, .07, .46)
  for (let i = 0; i < 3; i++) {
    const dx = x + (i - 1) * .52
    slab(g, wood(0xd2bb99, .48), dx, .46, z - .245, .505, .74, .02, .004)
    box(g, dark, dx, .79, z - .262, .16, .012, .016)
  }
  box(g, tiles(0xeeeae0), x, 1.2, z1 - .006, w, .64, .012)
  const lever = worktop(g), { knob, kettle } = stove(g)
  // 吊り戸棚と水切り
  box(g, face, x, 1.95, z1 - .17, w, .66, .34)
  for (let i = 0; i < 3; i++) slab(g, wood(0xd2bb99, .48), x + (i - 1) * .52, 1.95, z1 - .35, .505, .64, .018, .004)
  box(g, steel, x, 1.585, z1 - .2, w, .03, .3)
  const mug = [0xe9e2d2, 0x55788b, 0xc98a4b]
  mug.forEach((c, i) => turned(g, paint(c, .35), x - .72 + i * .1, .89, z1 - .1 - i * .02, [[0, 0], [.034, 0], [.037, .085], [.032, .085], [.03, .01], [0, .01]]))
  for (let i = 0; i < 4; i++) {
    turned(g, paint([0x86502d, 0xd8c79b, 0x5e6f43, 0xb03a2a][i], .3), x + .02 + i * .075, .89, z1 - .07, [[0, 0], [.026, 0], [.026, .09], [.018, .1], [.018, .118], [0, .118]], 18)
  }
  block(x, z, w, .6)
  block(-1.2, z1 - .29, .54, .58)
  return { lever, knob, kettle, ...coldCorner(g) }
}

function fixtures(g: T.Group) {
  // シーリングライト
  const { x, z } = ceilingLamp
  turned(g, paint(0xe8e5dc, .5), x, h - .03, z, [[0, 0], [.27, 0], [.27, .03], [0, .03]], 48)
  turned(g, glow(0xffe2bd, 2.4, 'ceiling'), x, h - .1, z, [[0, 0], [.16, .004], [.23, .025], [.255, .07], [0, .07]], 48)
  // エアコン
  const ac = paint(0xeeece6, .4), dark = paint(0x2b2b2a, .5)
  slab(g, ac, 1.95, 2.18, z0 + .11, .8, .27, .21, .03)
  const flap = moving(g, 1.95, 2.062, z0 + .185)
  box(flap, dark, 0, 0, 0, .68, .018, .06)
  flap.rotation.x = .5
  box(g, paint(0xd9d6ce, .4), 1.95, 2.09, z0 + .217, .7, .004, .004)
  box(g, glow(0x7fe08d, 1.6, 'cool'), 2.27, 2.1, z0 + .216, .012, .005, .003)
  rod(g, ac, 2.36, 2.2, z0 + .06, x1 - .01, 2.2, z0 + .06, .035, 14)
  return flap
}

export function buildRoom() {
  const g = new T.Group()
  shell(g)
  frame(g)
  const drapes = curtains(g)
  entrance(g)
  closet(g)
  const galley = kitchen(g), flap = fixtures(g)
  washroomDoor(g)
  const half = (opening.z1 - opening.z0) / 2
  const fixed = sash(half + .02, -1)
  fixed.position.set(x1 + .1, 0, half / 2)
  g.add(fixed)
  const slide = sash(half + .02, -1)
  slide.userData.dynamic = true
  slide.position.set(x1 + .04, 0, -half / 2)
  g.add(slide)
  block(x1 + .07, half / 2, .14, half)
  const gate = block(x1 + .07, -half / 2, .14, half)
  const inner = entry('room')
  g.add(inner)
  const panel = leaf('room')
  g.add(panel)
  return { group: g, slide, inner, panel, gate, travel: half - .05, drapes, flap, ...galley }
}

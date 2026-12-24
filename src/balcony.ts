import * as T from 'three'
import { block, box, label, mesh, paint, random, rod, slab, tube, turned } from './parts'
import { drape } from './cloth'
import { concrete, fabric, knit, wood } from './finishes'
import { balcony, roof, room, street } from './layout'
import { blades, bush, pot } from './plants'

const { x1: inner, z0, z1 } = room
const { x1: outer, floor } = balcony
const mid = (inner + .14 + outer) / 2

function laundry(g: T.Group) {
  const steel = paint(0xbdbdb8, .25, .9)
  const x = 3.95, y = 2.06
  for (const z of [-1.7, 1.7]) {
    rod(g, steel, x, 2.44, z, x, y - .02, z, .012)
    rod(g, steel, x - .04, y - .02, z, x + .04, y - .02, z, .012)
  }
  rod(g, steel, x, y, -2.1, x, y, 2.1, .015, 14)
  const clip = paint(0xdfe4e2, .42)
  const items: [number, string, T.MeshStandardMaterial, number][] = [
    [-1.38, 'teeA', knit(0xf0ede6, .022, .4), .1],
    [-.8, 'teeB', knit(0xf1eee6, .022, .4, [['#fff', 0, 1], ['#33475c', .0, .3]]), -.16],
    [.5, 'teeC', knit(0x7f9485, .022, .4), .12],
  ]
  for (const [z, name, mat, yaw] of items) {
    const h = new T.Group()
    h.position.set(x, y - .098, z)
    h.rotation.y = Math.PI / 2 + yaw
    g.add(h)
    tube(h, steel, [[.001, 0, 0], [0, .05, 0], [.004, .075, 0], [.021, .098, 0], [.004, .119, 0], [-.016, .105, 0]], .0022, 8, 24)
    tube(h, clip, [[-.19, -.08, 0], [-.1, -.048, 0], [0, -.014, 0], [.1, -.048, 0], [.19, -.08, 0]], .0048, 10, 30)
    rod(h, clip, -.18, -.082, 0, .18, -.082, 0, .003)
    drape(h, name, mat, .0026)
  }
  const line = new T.Group()
  line.position.set(x, y, 1.72)
  line.rotation.y = Math.PI / 2
  g.add(line)
  drape(line, 'towel', fabric(0xe3cfa0, .03, 1.3), .0034)
  for (const dz of [-.12, .12]) box(g, paint(0x4e8fa3, .5), x + .016, y - .005, 1.72 + dz, .03, .05, .012)
}

function outdoorUnit(g: T.Group) {
  const x = 3.42, z = -1.86, y = floor
  const shell = paint(0xd5d1c5, .55), dark = paint(0x3a3a38, .6)
  for (const dz of [-.22, .22]) box(g, paint(0x77746c, .9), x, y + .04, z + dz, .3, .08, .08)
  slab(g, shell, x, y + .36, z, .28, .56, .74, .012)
  mesh(g, new T.CylinderGeometry(.21, .21, .006, 44), dark, x + .141, y + .36, z - .1, 0, 0, Math.PI / 2)
  for (let r = .03; r < .21; r += .022) mesh(g, new T.TorusGeometry(r, .0025, 5, 40), shell, x + .15, y + .36, z - .1, 0, Math.PI / 2)
  for (let i = 0; i < 6; i++) rod(g, shell, x + .15, y + .36, z - .1, x + .15, y + .36 + Math.sin(i * 1.047) * .205, z - .1 + Math.cos(i * 1.047) * .205, .003, 5)
  rod(g, paint(0xd9d5c8, .7), x - .05, y + .3, z - .3, x - .1, 2.2, z - .33, .03, 12)
  block(x, z, .34, .78)
}

function railing(g: T.Group) {
  const steel = paint(0x4a4641, .5, .45), cap = wood(0x7d5a3d, .6)
  const curb = concrete('concrete_floor_worn_001', 0xb9b3a7, .9, .5)
  box(g, curb, outer + .05, floor + .06, 0, .13, .22, z1 - z0 + .3)
  for (let z = z0; z <= z1 + .01; z += .1) box(g, steel, outer + .05, floor + .62, z, .012, .95, .022)
  for (let z = z0; z <= z1 + .01; z += 1.5) box(g, steel, outer + .05, floor + .62, z, .04, 1.0, .04)
  box(g, steel, outer + .05, floor + .2, 0, .03, .03, z1 - z0 + .1)
  slab(g, cap, outer + .05, floor + 1.14, 0, .11, .035, z1 - z0 + .12, .012)
}

function seat(g: T.Group) {
  const oak = wood(0xa5764b, .6), steel = paint(0x33312f, .5, .4)
  const x = 3.72, z = 1.42
  const c = new T.Group()
  c.position.set(x, floor, z)
  c.rotation.y = 1.18
  g.add(c)
  for (let i = 0; i < 5; i++) slab(c, oak, 0, .4, -.16 + i * .08, .42, .016, .068, .004)
  for (let i = 0; i < 4; i++) slab(c, oak, 0, .56 + i * .085, -.23 - i * .016, .42, .07, .014, .004, -.18)
  for (const s of [-1, 1]) {
    rod(c, steel, s * .2, 0, .2, s * .2, .84, -.28, .011)
    rod(c, steel, s * .185, 0, -.24, s * .185, .39, .17, .011)
  }
  turned(g, paint(0x33312f, .5, .4), 4.14, floor, 1.86, [[0, 0], [.14, 0], [.14, .008], [.014, .02], [.014, .5], [.19, .51], [.2, .525], [0, .525]], 40)
  turned(g, paint(0xe6ddca, .4), 4.1, floor + .525, 1.84, [[0, 0], [.032, 0], [.04, .08], [.035, .08], [.03, .01], [0, .01]])
  block(x, z, .42, .42)
  block(4.14, 1.86, .34, .34)
}

function building(g: T.Group) {
  const skin = concrete('concrete_floor_worn_001', 0xc7bda9, .88, .35, 2.4)
  const tile = paint(0xa39a8a, .85), alu = paint(0x55524c, .45, .5), glass = paint(0x2a3338, .12, .5)
  const step = 2.75, deep = outer - inner
  box(g, skin, mid, floor - .09, 0, deep + .04, .18, 13.6)
  box(g, skin, mid, room.h + .18, 0, deep + .04, .2, 13.6)
  for (const side of [-1, 1]) {
    // 隔て板
    box(g, paint(0xd8d4c8, .7), mid - .03, 1.02, side * (z1 + .09), deep - .18, 1.96, .025)
    box(g, alu, mid - .03, 2.02, side * (z1 + .09), deep - .16, .04, .04)
    box(g, alu, mid - .03, .05, side * (z1 + .09), deep - .16, .04, .04)
    box(g, label(256, 128, c => {
      c.fillStyle = '#f4f1e6'
      c.fillRect(0, 0, 256, 128)
      c.fillStyle = '#b5382a'
      c.font = '700 25px "Hiragino Sans", sans-serif'
      c.textAlign = 'center'
      c.fillText('非常の際は', 128, 42)
      c.fillText('ここを破って', 128, 74)
      c.fillText('隣戸へ避難', 128, 106)
    }), mid, 1.45, side * (z1 + .075), .26, .13, .003, 0, side > 0 ? Math.PI : 0)
  }
  // この階が最上階。上は屋上 (roof.ts)
  for (let level = -2; level < 1; level++) {
    const y = floor + level * step
    if (level && y > street - 1) box(g, skin, mid, y - .09, 0, deep + .04, .18, 13.6)
    for (const z of [-4.5, 0, 4.5]) {
      if (!level && !z) continue
      box(g, tile, inner + .06, y + step / 2, z, .12, step, 4.5)
      box(g, glass, inner + .13, y + 1.05, z, .02, 2.0, 2.5)
      for (const dz of [-1.26, 0, 1.26]) box(g, alu, inner + .145, y + 1.05, z + dz, .03, 2.04, .05)
      box(g, alu, inner + .145, y + 2.07, z, .03, .05, 2.56)
      box(g, skin, outer + .05, y + .55, z, .1, 1.1, 4.4)
      rod(g, alu, outer + .05, y + 1.16, z - 2.2, outer + .05, y + 1.16, z + 2.2, .025)
    }
  }
  for (const side of [-1, 1]) box(g, tile, inner - 3.1, (street + roof.y) / 2, side * 6.85, 6.2, roof.y - street, .2)
  rod(g, paint(0xcac5b8, .6), outer - .1, street, z1 + .3, outer - .1, roof.y - .2, z1 + .3, .05, 14)
}

export function buildBalcony(g: T.Group) {
  const deck = concrete('concrete_floor_worn_001', 0xa9a69f, .82, .6, 1.8)
  const base = box(g, deck, mid, floor - .004, 0, outer - inner - .14, .012, z1 - z0 + .16)
  base.userData.aligned = true
  // 木のすのこ
  const oak = wood(0x8c6443, .7)
  for (let i = 0; i < 9; i++) slab(g, oak, inner + .27 + i * .094, floor + .02, .2, .084, .02, 1.9, .004)
  railing(g)
  laundry(g)
  outdoorUnit(g)
  seat(g)
  building(g)
  const rand = random(40)
  pot(g, 4.2, floor, -1.95, .13, .24, 0xb8694a)
  bush(g, 4.2, floor + .22, -1.95, .46, 11)
  pot(g, 4.24, floor, -1.55, .1, .18, 0xd8d0c0)
  blades(g, 4.24, floor + .16, -1.55, .42, 14)
  pot(g, 4.22, floor, -1.24, .085, .15, 0x66807f)
  bush(g, 4.22, floor + .14, -1.24, .28, 17)
  block(4.22, -1.62, .3, .95)
  // サンダル
  for (const s of [-1, 1]) slab(g, paint(0x3f5b4c, .8), 3.34, floor + .05, .58 + s * .065 + rand() * .01, .25, .035, .095, .014, 0, s * .06)
}

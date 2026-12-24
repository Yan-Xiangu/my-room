import * as T from 'three'
import { at, ball, block, box, glow, label, mesh, moving, paint, random, rod, slab, tube, turned } from './parts'
import { drape } from './cloth'
import { duck } from './deskware'
import { fabric, glaze, plaster, wood } from './finishes'
import { bath, glass, mirror, privy, shower, toilet, tub, tubEnd, units, vanity } from './layout'
import { blades } from './plants'
import { loft, type Ring } from './shapes'

const { x0, x1, z0, z1, h } = bath
const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, wide = x1 - x0, deep = z1 - z0
const chrome = paint(0xd6d8d8, .09, 1), black = paint(0x1c1d1f, .38, .5), china = paint(0xf3f2ee, .1, 0)
const white = paint(0xeeece6, .3, 0), rubber = paint(0x2a2b2c, .8, 0)
const skirting = 1.14

// 目地が隅から揃うように張る
function tiled(g: T.Object3D, mat: T.Material, x: number, y: number, z: number, w: number, tall: number, yaw: number, pitch = 0) {
  const plane = new T.PlaneGeometry(w, tall), uv = plane.attributes.uv, m = mat.userData.metres
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / m, uv.getY(i) * tall / m)
  const s = mesh(g, plane, mat, x, y, z, pitch, yaw)
  s.userData.ownUV = true
  return s
}

function shell(g: T.Group) {
  const brick = glaze(0xf0efe9, { cols: 4, rows: 8, metres: .8, gap: 5 })
  const sage = glaze(0x6f8a78, { cols: 16, rows: 4, metres: .48, grout: '#c9c5bb', gap: 7, lean: 8, vary: 46 })
  const stone = glaze(0xb9b2a6, { cols: 2, rows: 2, metres: .9, grout: '#8d877c', rough: .24, gap: 5, lean: 1, vary: 10 })
  const mosaic = glaze(0x8f9590, { cols: 10, rows: 10, metres: .5, grout: '#b5b1a8', rough: .3, gap: 9, lean: 4, vary: 40 })
  const paper = plaster(0xece8de), lid = paint(0xf1f0ea, .5, 0), core = paint(0xd9d6ce, .8, 0)
  const cap = wood(0x8a6b4e, .42)
  box(g, core, cx, -.06, cz, wide + .2, .1, deep + .16)
  box(g, lid, cx, h + .05, cz, wide + .2, .1, deep + .16)
  box(g, core, x0 - .06, h / 2, cz, .1, h, deep + .16)
  box(g, core, x1 + .06, h / 2, cz, .1, h, deep + .16)
  box(g, core, cx, h / 2, z1 + .06, wide + .2, h, .1)
  tiled(g, stone, (glass.x + x1) / 2, 0, cz, x1 - glass.x, deep, 0, -Math.PI / 2)
  tiled(g, mosaic, (glass.x + x0) / 2, 0, cz, glass.x - x0, deep, 0, -Math.PI / 2)

  // 乾いた側は腰までタイル、湯のかかる側は天井まで
  const dry = (x: number, z: number, w: number, yaw: number) => {
    tiled(g, sage, x, skirting / 2, z, w, skirting, yaw)
    tiled(g, paper, x, (h + skirting) / 2, z, w, h - skirting, yaw)
    const s = at(g, x, skirting, z, yaw)
    slab(s, cap, 0, 0, .007, w, .022, .016, .003)
  }
  const front = z0 + .008, left = privy.x - privy.w / 2, right = privy.x + privy.w / 2
  for (const [a, b] of [[glass.x, left], [right, x1]]) {
    box(g, core, (a + b) / 2, h / 2, front - .007, b - a, h, .01)
    dry((a + b) / 2, front, b - a, 0)
  }
  box(g, core, privy.x, (h + privy.h) / 2, front - .007, privy.w, h - privy.h, .01)
  tiled(g, paper, privy.x, (h + privy.h) / 2, front, privy.w, h - privy.h, 0)
  dry((glass.x + x1) / 2, z1, x1 - glass.x, Math.PI)
  dry(x1, cz, deep, -Math.PI / 2)
  const soaked = glass.x - x0, middle = (glass.x + x0) / 2
  box(g, core, middle, h / 2, front - .007, soaked, h, .01)
  tiled(g, brick, middle, h / 2, front, soaked, h, 0)
  tiled(g, brick, middle, h / 2, z1, soaked, h, Math.PI)
  tiled(g, sage, x0, h / 2, cz, deep, h, Math.PI / 2)

  // 戸枠
  const casing = wood(0xd9cdb8, .5), mid = (privy.z + front) / 2, t = front - privy.z
  for (const e of [-1, 1]) {
    slab(g, casing, privy.x + e * (privy.w / 2 + .025), (privy.h + .05) / 2, front + .004, .05, privy.h + .05, .02, .003)
    box(g, casing, privy.x + e * (privy.w / 2 - .004), privy.h / 2, mid, .012, privy.h, t)
  }
  slab(g, casing, privy.x, privy.h + .025, front + .004, privy.w, .05, .02, .003)
  box(g, casing, privy.x, privy.h - .004, mid, privy.w, .012, t)
  box(g, casing, privy.x, .004, mid, privy.w, .016, t)
}

function ceiling(g: T.Group) {
  const ring = paint(0xf0eee8, .45, 0), lens = glow(0xfff2e0, 8, 'bath')
  for (const { at: { x, z } } of units.bath.lamps) {
    turned(g, ring, x, h - .004, z, [[.056, .004], [.074, 0], [.077, .004]], 48)
    mesh(g, new T.CircleGeometry(.055, 40), lens, x, h - .0025, z, Math.PI / 2)
  }
  // 換気扇
  slab(g, ring, -.55, h - .008, 3.62, .27, .016, .27, .006)
  for (let i = 0; i < 9; i++) box(g, rubber, -.55, h - .0165, 3.532 + i * .022, .21, .001, .009)
}

function washstand(g: T.Group) {
  const { x, w, d, top } = vanity, oak = wood(0xa97f58, .46), stone = paint(0xe9e6df, .16, 0)
  const z = z1 - d / 2
  slab(g, oak, x, .6, z + .006, w - .01, .34, d - .012, .004)
  for (const s of [-1, 1]) {
    slab(g, oak, x + s * w / 4, .6, z1 - d - .004, w / 2 - .012, .325, .018, .003)
    box(g, black, x + s * w / 4, .745, z1 - d - .016, .17, .01, .016)
  }
  box(g, paint(0x3b2f25, .7, 0), x, .6, z1 - d + .006, .006, .32, .004)
  slab(g, stone, x, top - .016, z, w, .032, d, .006)
  slab(g, stone, x, top + .03, z1 - .007, w, .06, .014, .003)

  // 置き型の洗面ボウル
  const bowl: Ring[] = [
    { w: .34, d: .22, r: .07, y: 0 }, { w: .37, d: .25, r: .08, y: .012 }, { w: .43, d: .31, r: .09, y: .07 }, { w: .45, d: .33, r: .095, y: .112 },
    { w: .447, d: .327, r: .094, y: .117 }, { w: .438, d: .318, r: .09, y: .118 }, { w: .43, d: .31, r: .087, y: .112 }, { w: .40, d: .28, r: .08, y: .066 },
    { w: .33, d: .21, r: .07, y: .03 }, { w: .2, d: .12, r: .05, y: .02 }, { w: .05, d: .05, r: .025, y: .017 },
  ]
  mesh(g, loft(bowl, 12), china, x, top, 3.882)
  turned(g, chrome, x, top + .0175, 3.882, [[.022, 0], [.021, .003], [.016, .004], [.013, .006], [0, .006]], 32)
  mesh(g, new T.TorusGeometry(.008, .0022, 10, 28), chrome, x, top + .098, 4.037, Math.PI / 2 - 1.3)

  // 水栓
  const tz = 4.092
  turned(g, chrome, x, top, tz, [[.027, 0], [.027, .006], [.021, .01], [.019, .02], [.0185, .2], [.0175, .205], [0, .206]], 40)
  tube(g, chrome, [[x, top + .17, tz - .01], [x, top + .192, tz - .05], [x, top + .205, tz - .1], [x, top + .208, tz - .145], [x, top + .198, 3.925]], .0115, 20, 40)
  turned(g, chrome, x, top + .186, 3.925, [[.0105, 0], [.0125, .001], [.0125, .014], [.0118, .016]], 28)
  const lever = moving(g, x, top + .206, tz)
  turned(lever, chrome, 0, 0, 0, [[.0178, 0], [.0178, .02], [.015, .026], [0, .027]], 36)
  const handle = mesh(lever, loft([
    { w: .011, d: .011, r: .005, y: 0 }, { w: .016, d: .007, r: .0035, y: .05 }, { w: .017, d: .0055, r: .0027, y: .085 }, { w: .012, d: .004, r: .002, y: .088 },
  ], 6), chrome, 0, .014, -.012)
  handle.rotation.x = -1.32

  // 鏡戸棚。上下の溝から光が漏れる
  const m = mirror, thick = z1 - m.z - .006
  box(g, oak, m.x, m.y, z1 - thick / 2, m.w + .012, m.h + .012, thick)
  const strip = glow(0xfff0dc, 2.6, 'bath')
  strip.userData.soft = 4
  for (const s of [-1, 1]) box(g, strip, m.x, m.y + s * (m.h / 2 + .012), z1 - .055, m.w - .05, .01, .05)

  // 歯ブラシとコップ
  const cup = at(g, x + .335, top, 3.94, .4)
  turned(cup, paint(0x7d9aa3, .22, 0), 0, 0, 0, [[0, 0], [.031, 0], [.035, .003], [.036, .09], [.0345, .092], [.033, .09], [.032, .006], [0, .005]], 40)
  for (const [lean, yaw, color] of [[.2, .4, 0xf2f2ee], [-.24, 1.3, 0x2f6f8f]] as const) {
    const b = new T.Group()
    b.position.set(-lean * .06, .008, .004)
    b.rotation.set(0, yaw, -lean)
    cup.add(b)
    mesh(b, loft([{ w: .009, d: .007, r: .003, y: 0 }, { w: .012, d: .009, r: .004, y: .05 }, { w: .006, d: .005, r: .0025, y: .125 }, { w: .011, d: .005, r: .0025, y: .15 }, { w: .01, d: .0045, r: .002, y: .178 }], 5), paint(color, .3, 0))
    slab(b, paint(0xfafafa, .8, 0), 0, .163, .0075, .009, .024, .01, .002)
    slab(b, paint(color === 0xf2f2ee ? 0x66b6a8 : 0xd9e6ec, .8, 0), 0, .163, .008, .005, .016, .0102, .002)
  }
  const paste = at(g, x + .36, top + .014, 3.79, 1.25)
  const body = mesh(paste, loft([{ w: .03, d: .028, r: .014, y: 0 }, { w: .035, d: .026, r: .012, y: .03 }, { w: .042, d: .012, r: .005, y: .105 }, { w: .044, d: .002, r: .001, y: .125 }], 8), label(128, 256, c => {
    c.fillStyle = '#f4f5f3'
    c.fillRect(0, 0, 128, 256)
  }))
  body.rotation.x = Math.PI / 2
  const nozzle = turned(paste, paint(0x2f8f86, .35, 0), 0, 0, -.018, [[0, 0], [.011, 0], [.0115, .018], [0, .018]], 24)
  nozzle.rotation.x = Math.PI / 2
  box(paste, paint(0x2f8f86, .4, 0), 0, .0105, .06, .026, .0006, .05, .08)

  // ハンドソープ、化粧水、サボテン
  pump(g, x - .345, top, 3.93, .5, 0x6b4a2b, 'HAND WASH', .9)
  const lotion = at(g, x - .335, top, 4.055, -.2)
  turned(lotion, paint(0xdfe9ea, .06, 0), 0, 0, 0, [[0, 0], [.021, 0], [.023, .003], [.023, .085], [.018, .097], [.011, .1], [.011, .105]], 36)
  turned(lotion, paint(0xc9a36a, .22, .8), 0, .105, 0, [[.0135, 0], [.0135, .028], [0, .0285]], 32)
  const pot = at(g, x + .365, top, 4.07)
  turned(pot, paint(0xc98f6b, .7, 0), 0, 0, 0, [[0, 0], [.026, 0], [.033, .05], [.034, .056], [.03, .056], [.028, .046], [0, .046]], 32)
  blades(pot, 0, .05, 0, .1, 5)
  return lever
}

// 押し出し式のボトル
function pump(g: T.Object3D, x: number, y: number, z: number, yaw: number, color: number, name: string, size = 1) {
  const b = at(g, x, y, z, yaw)
  b.scale.setScalar(size)
  turned(b, paint(color, .24, 0), 0, 0, 0, [[0, 0], [.031, 0], [.034, .004], [.034, .135], [.029, .15], [.015, .157], [.015, .163]], 40)
  const face = label(256, 256, c => {
    c.fillStyle = '#f2eee4'
    c.fillRect(0, 0, 256, 256)
    c.fillStyle = '#3d3a35'
    c.textAlign = 'center'
    c.font = '600 30px "Helvetica Neue", sans-serif'
    c.fillText(name.split(' ')[0], 128, 84)
    c.fillText(name.split(' ')[1] ?? '', 128, 120)
    c.fillRect(98, 142, 60, 2)
    c.font = '18px "Helvetica Neue", sans-serif'
    c.fillText('500 ml', 128, 184)
  })
  mesh(b, new T.CylinderGeometry(.0343, .0343, .074, 24, 1, true, Math.PI - .95, 1.9), face, 0, .072, 0)
  turned(b, rubber, 0, .16, 0, [[.0165, 0], [.0165, .018], [.006, .021], [.0055, .04], [.011, .042], [.011, .05], [0, .051]], 28)
  tube(b, rubber, [[0, .206, 0], [0, .207, -.02], [0, .203, -.037], [0, .196, -.041]], .0046, 10, 16)
}

function closetBowl(g: T.Group) {
  const t = at(g, toilet.x, 0, z1, Math.PI)
  const body: Ring[] = [
    { w: .245, d: .5, r: .11, y: 0, z: .36 }, { w: .25, d: .505, r: .112, y: .012, z: .36 }, { w: .252, d: .49, r: .115, y: .14, z: .365 }, { w: .285, d: .5, r: .135, y: .22, z: .375 },
    { w: .345, d: .54, r: .17, y: .31, z: .388 }, { w: .37, d: .56, r: .184, y: .37, z: .392 }, { w: .374, d: .564, r: .187, y: .392, z: .392 }, { w: .366, d: .556, r: .183, y: .401, z: .392 },
    { w: .27, d: .39, r: .135, y: .402, z: .44 }, { w: .252, d: .37, r: .126, y: .396, z: .44 }, { w: .248, d: .364, r: .124, y: .375, z: .44 }, { w: .232, d: .34, r: .116, y: .31, z: .44 },
    { w: .185, d: .27, r: .0925, y: .245, z: .435 }, { w: .13, d: .18, r: .065, y: .2, z: .42 }, { w: .085, d: .11, r: .042, y: .16, z: .405 }, { w: .07, d: .08, r: .035, y: .12, z: .395 },
  ]
  mesh(t, loft(body, 18), china)
  // 手洗い付きのタンク
  const tank: Ring[] = [
    { w: .33, d: .15, r: .03, y: .4, z: .1 }, { w: .36, d: .17, r: .035, y: .43, z: .1 }, { w: .372, d: .176, r: .036, y: .74, z: .1 }, { w: .372, d: .176, r: .036, y: .748, z: .1 },
  ]
  mesh(t, loft(tank, 8), china)
  const top: Ring[] = [
    { w: .376, d: .18, r: .036, y: .75, z: .1 }, { w: .384, d: .188, r: .038, y: .758, z: .1 }, { w: .384, d: .188, r: .038, y: .785, z: .1 }, { w: .374, d: .178, r: .034, y: .793, z: .1 },
    { w: .29, d: .13, r: .05, y: .792, z: .108 }, { w: .27, d: .115, r: .048, y: .782, z: .108 }, { w: .2, d: .08, r: .038, y: .768, z: .108 }, { w: .03, d: .03, r: .015, y: .764, z: .108 },
  ]
  mesh(t, loft(top, 10), china)
  turned(t, rubber, 0, .7645, .108, [[.012, 0], [.011, .0012], [0, .0012]], 24)
  tube(t, chrome, [[0, .785, .035], [0, .86, .035], [0, .895, .042], [0, .91, .062], [0, .902, .085], [0, .888, .092]], .0085, 16, 40)
  turned(t, chrome, 0, .786, .035, [[.018, 0], [.018, .005], [.011, .01]], 28)
  // 便座と操作部
  const ring = (w: number, d: number, r: number, y: number): Ring => ({ w, d, r, y, z: .452 })
  mesh(t, loft([ring(.232, .33, .116, .412), ring(.356, .432, .178, .408), ring(.366, .442, .183, .414), ring(.362, .438, .181, .427), ring(.34, .416, .17, .432), ring(.25, .348, .125, .429), ring(.232, .33, .116, .42), ring(.232, .33, .116, .412)], 18, false), white)
  slab(t, white, 0, .432, .226, .37, .058, .085, .016)
  box(t, paint(0x6fe0a0, 1, 0), -.15, .4615, .245, .006, .0008, .006)
  // 止水栓と給水管
  const pipe = at(t, .23, .2, 0)
  turned(pipe, chrome, 0, 0, 0, [[.026, 0], [.024, .004], [.01, .01], [.009, .04]], 28).rotation.x = Math.PI / 2
  ball(pipe, chrome, 0, 0, .045, .013)
  tube(t, chrome, [[.23, .21, .045], [.225, .3, .045], [.17, .38, .07], [.14, .42, .08]], .0055, 12, 30)
  const leverAt = at(t, .188, .69, .15)
  turned(leverAt, chrome, 0, 0, 0, [[.017, 0], [.017, .006], [.01, .012], [.009, .02], [0, .021]], 28).rotation.z = -Math.PI / 2
  const handle = mesh(leverAt, loft([{ w: .012, d: .009, r: .004, y: 0 }, { w: .015, d: .007, r: .0035, y: .05 }, { w: .011, d: .005, r: .0025, y: .058 }], 5), chrome, .016, 0, 0)
  handle.rotation.x = 1.5

  const lid = moving(g, toilet.x, toilet.seat + .004, z1 - .236)
  mesh(lid, loft([
    { w: .35, d: .43, r: .168, y: .002, z: -.218 }, { w: .366, d: .446, r: .178, y: .006, z: -.218 }, { w: .368, d: .448, r: .18, y: .014, z: -.218 },
    { w: .34, d: .42, r: .165, y: .022, z: -.218 }, { w: .2, d: .28, r: .1, y: .026, z: -.218 },
  ], 18), white)
  for (const s of [-1, 1]) rod(lid, white, s * .12, .008, -.004, s * .165, .008, -.004, .011, 16)

  // 壁の操作盤
  const panel = label(720, 300, c => {
    c.fillStyle = '#f5f4f0'
    c.fillRect(0, 0, 720, 300)
    c.textAlign = 'center'
    const keys = [['止', '#e07a4c'], ['おしり', '#4d93b8'], ['ビデ', '#d4839b'], ['乾燥', '#8a9a5e']]
    keys.forEach(([name, color], i) => {
      const x = 96 + i * 144
      c.fillStyle = '#fff'
      c.strokeStyle = '#cfccc4'
      c.lineWidth = 4
      c.beginPath()
      c.roundRect(x - 58, 36, 116, 116, 18)
      c.fill()
      c.stroke()
      c.strokeStyle = c.fillStyle = color
      c.lineWidth = 7
      c.beginPath()
      if (i === 0) c.rect(x - 18, 60, 36, 36)
      else c.arc(x, 78, 19, i === 3 ? 0 : Math.PI, i === 3 ? 6.3 : 0)
      c.stroke()
      c.font = '600 26px "Hiragino Sans", sans-serif'
      c.fillText(name, x, 138)
    })
    c.fillStyle = '#77746c'
    c.font = '22px "Hiragino Sans", sans-serif'
    ;['水勢', '洗浄位置', '便座温度'].forEach((name, i) => {
      c.fillText(name, 130 + i * 190, 206)
      for (let k = 0; k < 5; k++) {
        c.fillStyle = k < 3 ? '#e08a4c' : '#d8d5cd'
        c.fillRect(82 + i * 190 + k * 20, 226, 13, 13)
      }
      c.fillStyle = '#77746c'
    })
    c.fillStyle = '#4aa06a'
    c.beginPath()
    c.arc(672, 92, 9, 0, 7)
    c.fill()
  })
  panel.roughness = .35
  slab(g, white, x1 - .011, 1.0, 3.5, .022, .125, .29, .008)
  mesh(g, new T.PlaneGeometry(.27, .1125), panel, x1 - .0226, 1.0, 3.5, 0, -Math.PI / 2)

  // 紙巻器
  const px = x1, py = .7, pz = 3.5
  slab(g, chrome, px - .006, py + .035, pz, .012, .05, .15, .004)
  for (const s of [-1, 1]) {
    rod(g, chrome, px - .006, py + .03, pz + s * .068, px - .062, py, pz + s * .068, .005, 12)
    tube(g, chrome, [[px - .012, py + .05, pz + s * .055], [px - .06, py + .067, pz + s * .055], [px - .105, py + .05, pz + s * .055], [px - .122, py + .01, pz + s * .055]], .003, 8, 24)
  }
  rod(g, chrome, px - .122, py + .01, pz - .055, px - .122, py + .01, pz + .055, .0035, 10)
  const tissue = fabric(0xf7f5ef, .05, .25)
  const roll = moving(g, px - .062, py, pz)
  const paper = mesh(roll, new T.CylinderGeometry(.05, .05, .108, 48), tissue)
  paper.rotation.x = Math.PI / 2
  for (const s of [-1, 1]) mesh(roll, new T.RingGeometry(.0001, .0195, 24), paint(0x8c7458, .9, 0), 0, 0, s * .0545, 0, s > 0 ? 0 : Math.PI)
  const tail = moving(g, px - .1125, py, pz)
  const sheet = new T.PlaneGeometry(.106, .12, 1, 10), p = sheet.attributes.position
  for (let i = 0; i < p.count; i++) {
    const v = .06 - p.getY(i)
    p.setXYZ(i, p.getX(i), -v, Math.sin(v * 26) * .0035)
  }
  sheet.computeVertexNormals()
  const loose = fabric(0xf7f5ef, .05, .25)
  loose.side = T.DoubleSide
  mesh(tail, sheet, loose, 0, 0, 0, 0, -Math.PI / 2)

  // 棚と予備の紙
  const shelf = wood(0xa97f58, .46), sy = 1.42
  slab(g, shelf, toilet.x, sy, z1 - .085, .62, .024, .17, .004)
  for (const s of [-1, 1]) {
    box(g, black, toilet.x + s * .24, sy - .05, z1 - .004, .02, .09, .008)
    rod(g, black, toilet.x + s * .24, sy - .085, z1 - .006, toilet.x + s * .24, sy - .014, z1 - .13, .004, 10)
  }
  for (const [dx, dy] of [[-.2, .062], [-.085, .062], [-.142, .172]]) {
    turned(g, tissue, toilet.x + dx, sy + dy - .05, z1 - .09, [[.02, 0], [.053, 0], [.054, .002], [.054, .106], [.053, .108], [.02, .108], [.02, 0]], 40)
  }
  const reed = at(g, toilet.x + .06, sy + .012, z1 - .085)
  turned(reed, paint(0x7a4a24, .08, 0), 0, 0, 0, [[0, 0], [.028, 0], [.03, .004], [.03, .058], [.014, .072], [.013, .086], [.015, .088]], 36)
  const rand = random(7)
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + rand() * .4
    rod(reed, paint(0xc9ad84, .8, 0), -Math.cos(a) * .01, .02, -Math.sin(a) * .01, Math.cos(a) * .042, .2 + rand() * .02, Math.sin(a) * .042, .0015, 8)
  }
  const green = at(g, toilet.x + .22, sy + .012, z1 - .085)
  turned(green, paint(0xe6e0d2, .5, 0), 0, 0, 0, [[0, 0], [.038, 0], [.046, .07], [.047, .078], [.042, .078], [.04, .064], [0, .064]], 36)
  blades(green, 0, .07, 0, .2, 19)

  // 掃除道具と屑入れ
  turned(g, white, x1 - .1, 0, 4.05, [[0, 0], [.05, 0], [.052, .004], [.046, .12], [.043, .12], [.04, .02]], 32)
  rod(g, white, x1 - .1, .06, 4.05, x1 - .098, .4, 4.052, .008, 14)
  ball(g, white, x1 - .098, .4, 4.052, .0115)
  turned(g, paint(0xc9c4b8, .5, 0), .28, 0, 4.0, [[0, 0], [.082, 0], [.085, .004], [.1, .235], [.102, .24], [.098, .24], [.083, .01]], 40)
  block(toilet.x, z1 - .33, .38, .66)
  return { lid, roll, tail }
}

function tubSide(g: T.Group) {
  const outer = { w: .74, d: deep }, middle = x0 + outer.w / 2
  const lip = paint(0xf1f0ec, .13, 0)
  mesh(g, loft([
    { ...outer, r: .004, y: 0 }, { ...outer, r: .004, y: .49 }, { w: .732, d: deep - .008, r: .006, y: .5 },
    { w: .6, d: 1.5, r: .15, y: .5 }, { w: .582, d: 1.482, r: .146, y: .492 }, { w: .574, d: 1.47, r: .143, y: .47 },
    { w: .54, d: 1.38, r: .13, y: .28 }, { w: .5, d: 1.28, r: .12, y: .14 }, { w: .45, d: 1.2, r: .11, y: .098 }, { w: .3, d: .98, r: .08, y: .088 },
  ], 14), lip, middle, 0, cz)
  for (let i = 0; i < 2; i++) box(g, paint(0xc4c2bb, .4, 0), x0 + outer.w + .001, .25, cz + (i - .5) * .9, .002, .42, .004)
  turned(g, chrome, tub.x, .0885, 3.72, [[.028, 0], [.027, .002], [.022, .004], [0, .004]], 32)
  // 給湯口と追い焚き口
  slab(g, chrome, tub.x, .715, z1 - .008, .2, .075, .016, .006)
  tube(g, chrome, [[tub.x, .715, z1 - .01], [tub.x, .715, z1 - .12], [tub.x, .706, z1 - .18], [tub.x, tubEnd.y + .018, tubEnd.z]], .0165, 20, 40)
  for (const s of [-1, 1]) {
    const knob = turned(g, chrome, tub.x + s * .066, .715, z1 - .016, [[.021, 0], [.021, .022], [.018, .026], [0, .027]], 32)
    knob.rotation.x = -Math.PI / 2
    box(g, paint(s > 0 ? 0xc4452f : 0x2f6fb5, .4, 0), tub.x + s * .066, .715, z1 - .0435, .004, .014, .001)
  }
  const jet = turned(g, chrome, x0 + .098, .24, 3.3, [[.034, 0], [.032, .004], [.026, .008], [0, .008]], 32)
  jet.rotation.z = -Math.PI / 2
  // 給湯器のリモコン
  const remote = label(400, 240, c => {
    c.fillStyle = '#ecebe6'
    c.fillRect(0, 0, 400, 240)
    c.fillStyle = '#0d1512'
    c.fillRect(24, 24, 228, 130)
    c.fillStyle = '#ffb35c'
    c.font = '700 84px "Helvetica Neue", sans-serif'
    c.fillText('41', 52, 120)
    c.font = '26px "Hiragino Sans", sans-serif'
    c.fillText('℃ 給湯', 152, 116)
    c.fillStyle = '#d9663e'
    c.beginPath()
    c.arc(322, 78, 44, 0, 7)
    c.fill()
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.fillText('自動', 322, 88)
    c.fillStyle = '#8d8b84'
    for (let i = 0; i < 3; i++) c.fillRect(34 + i * 118, 180, 92, 32)
  })
  slab(g, white, x0 + .008, 1.12, 3.6, .016, .115, .185, .005)
  mesh(g, new T.PlaneGeometry(.17, .102), remote, x0 + .0165, 1.12, 3.6, 0, Math.PI / 2)
  // 縁に置いた蝋燭と本、畳んだタオル
  const candle = at(g, x0 + .036, .5, 3.92)
  turned(candle, paint(0xd8c9ae, .5, 0), 0, 0, 0, [[0, 0], [.029, 0], [.03, .003], [.03, .052], [.028, .054], [.027, .042], [0, .041]], 32)
  rod(candle, rubber, 0, .04, 0, .001, .052, 0, .0011, 6)
  const folded = fabric(0xd9c7ab, .03, 1.3)
  for (let i = 0; i < 2; i++) slab(g, folded, x0 + .37, .512 + i * .026, z0 + .07, .3 - i * .02, .025, .11, .011)
  block(middle, cz, outer.w, deep)
}

function showerSide(g: T.Group) {
  const { x, y, z, r } = shower, wall = z1
  // シャワー柱
  slab(g, chrome, x, 1.02, wall - .05, .26, .042, .042, .02)
  for (const s of [-1, 1]) {
    const flange = turned(g, chrome, x + s * .075, 1.02, wall, [[.032, 0], [.03, .006], [.014, .012], [.014, .04]], 32)
    flange.rotation.x = -Math.PI / 2
    const knob = turned(g, chrome, x + s * .13, 1.02, wall - .05, [[.0215, 0], [.0215, .03], [.0195, .035], [0, .036]], 32)
    knob.rotation.z = -s * Math.PI / 2
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6
      box(g, black, x + s * .148, 1.02 + Math.cos(a) * .0215, wall - .05 + Math.sin(a) * .0215, .022, .001, .0022, a)
    }
  }
  box(g, paint(0xc4452f, .4, 0), x - .12, 1.0415, wall - .06, .012, .001, .003)
  rod(g, chrome, x, 1.03, wall - .05, x, 1.98, wall - .05, .0105, 24)
  tube(g, chrome, [[x, 1.96, wall - .05], [x, 2.05, wall - .054], [x, 2.085, wall - .09], [x, 2.09, wall - .18], [x, 2.09, z + .04], [x, 2.08, z], [x, y + .03, z]], .0105, 20, 60)
  for (const at of [1.86, 1.3]) {
    const clamp = turned(g, chrome, x, at, wall, [[.02, 0], [.02, .006], [.009, .01], [.009, .04]], 28)
    clamp.rotation.x = -Math.PI / 2
  }
  turned(g, chrome, x, y, z, [[0, .003], [r - .004, .003], [r, 0], [r + .003, .004], [r + .002, .009], [.03, .016], [.018, .03], [0, .031]], 56)
  const nozzle = paint(0x55585a, .7, 0)
  for (let ring = 1; ring < 6; ring++) for (let i = 0; i < ring * 7; i++) {
    const a = i / (ring * 7) * Math.PI * 2, d = ring * .0185
    ball(g, nozzle, x + Math.cos(a) * d, y + .0025, z + Math.sin(a) * d, .0018, .0016)
  }
  // 手持ちシャワー
  const hook = at(g, x, 1.56, wall - .075)
  slab(hook, chrome, 0, 0, 0, .034, .045, .05, .008)
  const hand = new T.Group()
  hand.position.set(0, .005, -.03)
  hand.rotation.x = -.42
  hook.add(hand)
  mesh(hand, loft([{ w: .022, d: .022, r: .011, y: -.09 }, { w: .026, d: .026, r: .013, y: 0 }, { w: .03, d: .022, r: .011, y: .09 }, { w: .04, d: .02, r: .01, y: .12 }], 12), chrome)
  const rose = turned(hand, chrome, 0, .155, .006, [[0, 0], [.046, 0], [.05, .004], [.048, .016], [.02, .024], [0, .024]], 44)
  rose.rotation.x = -Math.PI / 2 - .1
  rose.position.z = -.012
  tube(g, paint(0xc3c6c7, .22, .9), [[x, 1.478, wall - .068], [x - .02, 1.36, wall - .07], [x - .13, 1.0, wall - .075], [x - .15, .72, wall - .07], [x - .08, .58, wall - .066], [x - .015, .7, wall - .062], [x, .95, wall - .055], [x, 1.0, wall - .05]], .0072, 12, 90)
  // 排水溝
  const metal = paint(0xaeb1b1, .25, .95)
  slab(g, metal, x, .002, wall - .075, .62, .006, .085, .002)
  for (let i = 0; i < 29; i++) box(g, rubber, x - .28 + i * .02, .0052, wall - .075, .009, .001, .055)

  // 瓶の棚
  const rx = -.895, ry = .98
  for (const dz of [.012, .1]) rod(g, black, rx - .105, ry, wall - dz, rx + .105, ry, wall - dz, .0035, 10)
  for (let i = 0; i < 8; i++) rod(g, black, rx - .105 + i * .03, ry, wall - .012, rx - .105 + i * .03, ry, wall - .1, .0022, 8)
  for (const s of [-1, 1]) rod(g, black, rx + s * .105, ry, wall - .006, rx + s * .105, ry, wall - .1, .0035, 10)
  rod(g, black, rx - .105, ry + .035, wall - .1, rx + .105, ry + .035, wall - .1, .0025, 8)
  ;[[0xe4ddcd, 'HAIR SHAMPOO'], [0x8da39a, 'HAIR TREATMENT'], [0xc7a98b, 'BODY SOAP']].forEach(([color, name], i) =>
    pump(g, rx - .068 + i * .068, ry + .003, wall - .055, .1 - i * .12, color as number, name as string, .88))

  // 椅子、桶、垢すり
  const hinoki = wood(0xd9bb8d, .55), sx = -1.34, sz = 2.6
  slab(g, hinoki, sx, .245, sz, .3, .026, .2, .006)
  for (const s of [-1, 1]) slab(g, hinoki, sx + s * .115, .118, sz, .022, .236, .18, .004)
  slab(g, hinoki, sx, .1, sz, .21, .05, .02, .003)
  const pail = at(g, sx - .01, .258, sz, .3)
  turned(pail, hinoki, 0, 0, 0, [[0, .008], [.098, .008], [.1, 0], [.104, 0], [.115, .095], [.106, .095], [.096, .016], [0, .016]], 40)
  for (const y of [.02, .072]) mesh(pail, new T.TorusGeometry(.105 + y * .11, .0028, 8, 48), paint(0xb58a4a, .3, .8), 0, y, 0, Math.PI / 2)
  block(sx, sz, .26, .18)
  const loofah = at(g, rx - .13, .9, wall - .04)
  tube(loofah, paint(0xd8d3c6, .8, 0), [[0, .08, .015], [-.004, .04, .01], [0, 0, 0]], .0016, 6, 12)
  const puff = random(5)
  for (let i = 0; i < 26; i++) {
    const a = puff() * 6.28, b = puff() * 2 - 1, k = Math.sqrt(1 - b * b)
    mesh(loofah, new T.TorusGeometry(.016 + puff() * .009, .0045, 6, 14), paint(0x86aeb4, .85, 0), Math.cos(a) * k * .018, -.045 + b * .022, Math.sin(a) * k * .016, puff() * 3, puff() * 3)
  }
}

// 透明な板。湯気で曇る具合は water.ts が材質に足す
export const pane = new T.MeshStandardMaterial({
  color: 0xeef6f4, roughness: .03, metalness: 0, transparent: true, opacity: .1, depthWrite: false, side: T.DoubleSide,
})

function screenWall(g: T.Group) {
  const { x, split, h: top } = glass, front = z0 + .012
  const rail = (a: number, b: number, dx: number, parent: T.Object3D, from = 0) => {
    const mid = (a + b) / 2 - from, w = b - a
    for (const y of [.02, top - .02]) box(parent, black, dx, y, mid, .022, .03, w)
    for (const z of [a + .011, b - .011]) box(parent, black, dx, top / 2, z - from, .022, top, .022)
    box(parent, pane, dx, top / 2, mid, .008, top - .05, w - .03)
  }
  box(g, black, x, top + .02, cz, .075, .04, deep)
  box(g, paint(0xa8aaaa, .3, .85), x, .005, cz, .07, .012, deep)
  rail(split - .02, z1, x - .016, g)
  const door = moving(g, x + .018, 0, (front + split) / 2)
  rail(front, split, 0, door, (front + split) / 2)
  for (const s of [-1, 1]) {
    rod(door, black, s * .04, .92, -.34, s * .04, 1.2, -.34, .0075, 16)
    for (const y of [.94, 1.18]) rod(door, black, 0, y, -.34, s * .04, y, -.34, .005, 10)
  }
  block(x, (split + z1) / 2, .06, z1 - split)
  return { door, gate: block(x, (front + split) / 2, .06, split - front) }
}

function soft(g: T.Group) {
  // 竿に掛けたタオル
  const bar = (x: number, w: number, color: number, squeeze: number) => {
    const s = at(g, x, 1.42, z0 + .085)
    rod(s, black, -w / 2, 0, 0, w / 2, 0, 0, .008, 16)
    for (const e of [-1, 1]) {
      rod(s, black, e * w / 2, 0, 0, e * w / 2, 0, -.076, .007, 12)
      mesh(s, new T.CylinderGeometry(.018, .018, .006, 24), black, e * w / 2, 0, -.074, Math.PI / 2)
    }
    const cloth = new T.Group()
    cloth.scale.set(squeeze, 1, .8)
    s.add(cloth)
    drape(cloth, 'towel', fabric(color, .025, 1.5), .0038)
  }
  bar(.56, .46, 0xe9e2d2, 1)
  bar(.93, .24, 0x6d8a80, .52)
  // 足ふきマットとスリッパ
  const mat = at(g, -.5, .003, 2.98, .03)
  slab(mat, fabric(0xcfc6b4, .02, 1.8), 0, .009, 0, .4, .018, .62, .008)
  for (let i = -3; i < 4; i++) slab(mat, fabric(0xddd5c5, .02, 1.8), i * .052, .0175, 0, .026, .008, .57, .004)
  for (const s of [-1, 1]) {
    const shoe = at(g, .6 + s * .062, 0, 3.17, Math.PI + s * .07)
    const sole = fabric(0x7c8f86, .03, .9), strap = fabric(0x5d7168, .03, .9)
    mesh(shoe, loft([{ w: .088, d: .25, r: .043, y: .001 }, { w: .094, d: .256, r: .046, y: .008 }, { w: .09, d: .252, r: .044, y: .02 }], 10), sole)
    const toe = new T.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), p = toe.attributes.position
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * .049, p.getY(i) * (.052 - .014 * p.getZ(i)), Math.max(-.35, p.getZ(i)) * .085)
    toe.computeVertexNormals()
    strap.side = T.DoubleSide
    mesh(shoe, toe, strap, 0, .016, .045)
  }
  // 洗濯かご
  const basket = at(g, .9, 0, 2.63), cane = paint(0xb99363, .7, 0), edge = paint(0xa07a4d, .7, 0)
  for (let k = 0; k < 15; k++) {
    const y = .012 + k * .027, grow = 1 + k * .006
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, hx = (i % 2 ? .12 : .16) * grow, reach = (i % 2 ? .16 : .12) * grow
      rod(basket, k % 2 ? cane : edge, Math.cos(a) * reach - Math.sin(a) * hx, y, Math.sin(a) * reach + Math.cos(a) * hx, Math.cos(a) * reach + Math.sin(a) * hx, y, Math.sin(a) * reach - Math.cos(a) * hx, .0115, 8)
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(basket, edge, sx * .16, 0, sz * .12, sx * .174, .41, sz * .13, .012, 10)
  for (const [color, x, z, w, y] of [[0x41546b, -.03, .01, .24, .37], [0xd9d4c8, .05, -.02, .18, .4]] as const) {
    const heap = new T.SphereGeometry(1, 40, 24), p = heap.attributes.position
    for (let i = 0; i < p.count; i++) {
      const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)]
      const fold = 1 + Math.sin(a * 5 + c * 4 + color) * .1 + Math.sin(c * 9 - a * 3) * .05
      p.setXYZ(i, a * w * .56 * fold, b * .06 * fold + Math.sin(a * 7 + c * 5) * .008, c * .1 * fold)
    }
    heap.computeVertexNormals()
    mesh(basket, heap, fabric(color, .03, .8), x, y, z)
  }
  block(.9, 2.63, .34, .28)
  // 照明と換気扇のスイッチ
  slab(g, white, .22, 1.24, z0 + .013, .118, .12, .01, .004)
  for (const s of [-1, 1]) slab(g, paint(0xe2dfd6, .3, 0), .22 + s * .026, 1.24, z0 + .02, .046, .06, .007, .003)
}

// 部屋側と浴室側で光の当たり方が違うので、戸は表裏を別々に作る
export function leaf(side: 'room' | 'bath') {
  const g = new T.Group(), s = side === 'room' ? -1 : 1
  g.userData.dynamic = true
  g.position.set(privy.x, 0, privy.z)
  const w = privy.w + .012, top = privy.h - .012, t = .034
  const skin = side === 'room' ? wood(0x7b614b, .46) : wood(0xd9cdb8, .5), edge = wood(side === 'room' ? 0x6a523e : 0xc6b89f, .45)
  const f = s * t / 2
  box(g, skin, 0, top / 2 + .008, f / 2, w, top, t / 2)
  for (const y of [.5, 1.5]) for (const [dx, dy, ww, hh] of [[0, .39, .5, .012], [0, -.39, .5, .012], [.25, 0, .012, .79], [-.25, 0, .012, .79]]) {
    slab(g, edge, dx - .05, y + dy * .94, f + s * .003, ww, hh * .95, .01, .003)
  }
  // 明かり取りの細窓。浴室の明かりが点いているのが部屋から分かる
  const light = new T.MeshStandardMaterial({ color: 0xdfe3df, roughness: .5, emissive: 0xffe6c6, emissiveIntensity: side === 'room' ? .3 : .02 })
  light.userData.layer = 'bath'
  box(g, light, .27, 1.5, f + s * .001, .05, .62, .004)
  for (const e of [-1, 1]) box(g, edge, .27 + e * .028, 1.5, f + s * .003, .008, .64, .008)
  // 引手
  slab(g, chrome, .318, 1.0, f + s * .0015, .032, .15, .005, .002)
  slab(g, rubber, .318, 1.0, f + s * .0035, .02, .132, .003, .001)
  return g
}

export function buildBath() {
  const g = new T.Group()
  shell(g)
  ceiling(g)
  const lever = washstand(g), { lid, roll, tail } = closetBowl(g)
  tubSide(g)
  showerSide(g)
  const { door, gate: stall } = screenWall(g)
  soft(g)
  const panel = leaf('bath')
  g.add(panel)
  const toy = moving(g, tub.x + .05, tub.low, 3.2)
  duck(toy, 0, 0, 0, 0)
  toy.scale.setScalar(1.5)
  block(vanity.x, z1 - vanity.d / 2, vanity.w, vanity.d)
  const gate = block(privy.x, privy.z, privy.w, .14)
  return { group: g, door, panel, toy, lever, lid, roll, tail, gate, stall }
}

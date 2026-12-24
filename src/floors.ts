import * as T from 'three'
import { at, block, box, glow, label, mesh, obstacles, paint, random, rod, slab, tube, turned, type Layer } from './parts'
import { fabric, plaster, wood } from './finishes'
import { doormat, doorways, east, face, floorMark, leaf, nightfall, pin, porch, rainOn, shoe, stairSign, steel, umbrellas, west } from './hall'
import { door, hall } from './layout'
import { storey } from './lift'
import { blades, bush, monstera, pot } from './plants'
import type { Sound } from './sound'

const { x0, x1, z0 } = hall, cx = (x0 + x1) / 2
type Obstacle = typeof obstacles[number]

// 1〜3 階の廊下。壁や灯りは 4 階と共通で、住人の持ち物と貼り紙だけが違う
export const lower = [1, 2, 3] as const

const answers: Record<number, Record<number, string>> = {
  1: {
    5: '“谁呀？……哦，不是送快递的啊。”门又关上了。',
    6: '没有人应门。门边靠着一辆儿童自行车的打气筒。',
  },
  2: {
    1: '门里传来小孩的声音：“妈妈，有人按门铃！”……没人来开门。',
    2: '没有人应门。',
    3: '“来了来了——”脚步声走到门口又停住了，大概是在猫眼里看了一眼。',
    5: '门上贴着小孩画的画。屋里静悄悄的。',
    6: '没有人应门。门缝里飘出咖喱的味道。',
  },
  3: {
    1: '没有人应门。',
    2: '门后在放收音机里的相声，笑声一阵一阵的，没人来开门。',
    3: '信箱口夹着一张不在联络单，这家好像出远门了。',
    5: '“谁啊？……推销的话就不用了。”',
    6: '没有人应门。门口摆着一双木屐。',
  },
}

// 1 階で普通の玄関として残る戸口。ほかは管理人室、郵便受け、宅配ボックスになる
const homes: Record<number, number[]> = { 1: [5, 6], 2: [1, 2, 3, 5, 6], 3: [1, 2, 3, 5, 6] }
const numbers: Record<string, string> = { '1/5': '101', '1/6': '102' }
// 戸の下の灯り。homes はいつも誰か居る家、late は夜に帰ってくる家。書いていない家は暗いまま
const gaps: Record<number, Record<number, Layer>> = {
  1: { 5: 'homes', 6: 'late' },
  2: { 1: 'late', 3: 'homes', 5: 'homes', 6: 'homes' },
  3: { 1: 'late', 2: 'homes', 5: 'homes', 6: 'late' },
}

function tricycle(g: T.Object3D, x: number, z: number, yaw: number) {
  const s = at(g, x, 0, z, yaw), red = paint(0xc9362c, .35, .3), black = paint(0x222326, .8, 0)
  const wheel = (wx: number, wz: number, r: number) => {
    mesh(s, new T.TorusGeometry(r, .018, 10, 32), black, wx, r, wz, 0, Math.PI / 2)
    mesh(s, new T.CylinderGeometry(r * .45, r * .45, .03, 20), paint(0xe8e4da, .4, .1), wx, r, wz, 0, 0, Math.PI / 2)
  }
  wheel(0, .2, .11)
  for (const e of [-1, 1]) wheel(e * .14, -.18, .075)
  rod(s, steel, -.15, .075, -.18, .15, .075, -.18, .008)
  tube(s, red, [[0, .11, .2], [0, .3, .15], [0, .3, .02], [0, .2, -.12], [0, .1, -.18]], .016, 10, 30)
  rod(s, red, 0, .11, .2, 0, .42, .14, .014)
  rod(s, steel, -.13, .44, .14, .13, .44, .14, .01)
  for (const e of [-1, 1]) rod(s, paint(0xf2f0e8, .6, 0), e * .1, .44, .14, e * .14, .44, .14, .016, 12)
  slab(s, paint(0xf2c230, .5, 0), 0, .33, -.03, .12, .03, .15, .012)
  slab(s, paint(0xf2c230, .5, 0), 0, .4, -.1, .12, .1, .02, .01, -.2)
  return block(x, z, .34, .5)
}

// キックボード。壁際に立てかけずに置いてある
function scooter(g: T.Object3D, x: number, z: number) {
  const s = at(g, x, 0, z), teal = paint(0x2aa79b, .35, .35), black = paint(0x202124, .7, 0)
  slab(s, teal, 0, .075, 0, .11, .025, .46, .01)
  box(s, paint(0x2b2c2e, .95, 0), 0, .0885, 0, .1, .002, .4)
  for (const dz of [-.24, .24]) {
    mesh(s, new T.TorusGeometry(.045, .014, 10, 28), black, 0, .059, dz, 0, Math.PI / 2)
    mesh(s, new T.CylinderGeometry(.02, .02, .03, 16), steel, 0, .059, dz, 0, 0, Math.PI / 2)
  }
  rod(s, steel, 0, .09, .26, 0, .76, .3, .013, 12)
  rod(s, steel, -.15, .76, .3, .15, .76, .3, .011, 12)
  for (const e of [-1, 1]) rod(s, black, e * .07, .76, .3, e * .15, .76, .3, .016, 12)
  return block(x, z, .2, .6)
}

// 畳んだベビーカー。持ち手を壁に預けて立てかけてある
function stroller(g: T.Object3D, x: number, z: number) {
  const s = at(g, x, 0, z), frame = paint(0x2d2f33, .4, .5), cloth = fabric(0x3f4f6b, .04, .8), black = paint(0x1d1d1f, .8, 0)
  const along = (y: number) => .06 - .11 * y / .97
  for (const e of [-1, 1]) {
    rod(s, frame, .06, .05, e * .1, -.05, 1.02, e * .12, .009, 10)
    mesh(s, new T.TorusGeometry(.05, .016, 10, 24), black, .07, .05, e * .1, 0, Math.PI / 2)
  }
  tube(s, frame, [[-.05, 1.02, -.12], [-.06, 1.07, -.06], [-.06, 1.07, .06], [-.05, 1.02, .12]], .012, 8, 16)
  const bundle = mesh(s, new T.CylinderGeometry(.07, .06, .62, 20), cloth, along(.5) + .01, .5, 0, 0, 0, .113)
  bundle.scale.set(1, 1, 1.8)
  for (const y of [.3, .66]) {
    const strap = mesh(s, new T.TorusGeometry(.075, .008, 6, 24), black, along(y) + .01, y, 0, Math.PI / 2, 0, .113)
    strap.scale.set(1, 1.8, 1)
  }
  return block(x + .02, z, .2, .3)
}

// 砂場遊びのバケツとスコップ
function bucket(g: T.Object3D, x: number, z: number) {
  const red = paint(0xd8402f, .45, 0)
  turned(g, red, x, 0, z, [[0, 0], [.055, 0], [.075, .12], [.08, .125], [.072, .125], [.052, .006], [0, .006]], 28)
  tube(g, paint(0xf2c230, .5, 0), [[x - .075, .12, z], [x, .2, z], [x + .075, .12, z]], .004, 6, 16)
  const spade = at(g, x + .02, .13, z + .02, .6)
  rod(spade, paint(0x3a7fc4, .45, 0), 0, 0, 0, .16, .07, 0, .008, 8)
  slab(spade, paint(0x3a7fc4, .45, 0), .19, .08, 0, .06, .008, .05, .004, 0, 0, .4)
}

// 新聞の束。資源ゴミの日を待っている
function papers(g: T.Object3D, x: number, z: number) {
  const s = at(g, x, 0, z, .08), sheet = paint(0xe5e0d2, .9, 0), twine = paint(0xb89a6a, .8, 0)
  for (let i = 0; i < 9; i++) box(s, sheet, (i % 3 - 1) * .006, .012 + i * .022, (i % 2) * .005, .27, .02, .39)
  for (const dx of [-.06, .06]) box(s, twine, dx, .1, 0, .006, .205, .395)
  box(s, twine, 0, .1, 0, .275, .205, .006)
  box(s, twine, 0, .2025, 0, .275, .002, .006)
  return block(x, z, .3, .42)
}

// 宅配の段ボール
function carton(g: T.Object3D, x: number, y: number, z: number, w: number, tall: number, d: number, yaw: number, to: string) {
  const b = at(g, x, y, z, yaw), rand = random(Math.round(z * 100 + y * 31))
  slab(b, paint(0xb48c60, .88, 0), 0, tall / 2, 0, w, tall, d, .004)
  const tape = paint(0xd9c39c, .35, 0)
  box(b, tape, 0, tall + .0006, 0, .05, .001, d + .002)
  for (const e of [-1, 1]) box(b, tape, 0, tall - .03, e * (d / 2 + .0006), .05, .06, .001)
  mesh(b, new T.PlaneGeometry(.11, .07), label(330, 210, c => {
    c.fillStyle = '#fbfaf6'
    c.fillRect(0, 0, 330, 210)
    c.strokeStyle = '#333'
    c.lineWidth = 3
    c.strokeRect(8, 8, 314, 194)
    c.fillStyle = '#222'
    c.font = '600 32px "Hiragino Sans", sans-serif'
    c.fillText('お届け先  ' + to, 22, 54)
    for (let i = 0; i < 42; i++) c.fillRect(26 + i * 6.4, 96, rand() * 4 + 1, 84)
  }), w / 2 + .0012, tall * .55, 0, 0, Math.PI / 2)
}

// 釣り竿のケース。壁に立てかけてある
function rodCase(g: T.Object3D, x: number, z: number) {
  const olive = paint(0x55603f, .8, 0)
  rod(g, olive, x + .05, .03, z, x - .03, 1.42, z, .036, 16)
  rod(g, paint(0x1e1f21, .5, .2), x + .052, 0, z, x + .048, .06, z, .038, 16)
  rod(g, paint(0x1e1f21, .5, .2), x - .028, 1.4, z, x - .032, 1.46, z, .038, 16)
  tube(g, paint(0x2b2c2e, .7, 0), [[x + .07, .5, z + .03], [x + .1, .8, z + .045], [x + .03, 1.1, z + .03]], .007, 6, 16)
  return block(x + .02, z, .12, .1)
}

// 三段の花台
function stand(g: T.Object3D, x: number, z: number) {
  const s = at(g, x, 0, z), oak = wood(0x8b6a4a, .55)
  for (const [i, y] of [.28, .56, .84].entries()) {
    slab(s, oak, .06 * (1 - i), y, 0, .22 - i * .04, .02, .52, .004)
    pot(s, .06 * (1 - i), y + .01, -.13, .055, .09, [0xb5643f, 0xe4ddd0, 0x6b7a83][i])
    bush(s, .06 * (1 - i), y + .1, -.13, .2, 70 + i)
    pot(s, .06 * (1 - i), y + .01, .13, .05, .08, [0xd9d2c3, 0xb5643f, 0xe4ddd0][i])
    blades(s, .06 * (1 - i), y + .09, .13, .15, 80 + i)
  }
  for (const [dx, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) rod(s, oak, dx * .1 + .02, 0, dz * .24, dx * .06 - .02, .86, dz * .24, .012, 8)
  return block(x, z, .26, .56)
}

function bonsai(g: T.Object3D, x: number, z: number) {
  const s = at(g, x, 0, z), oak = wood(0x6b4a33, .5)
  slab(s, oak, 0, .42, 0, .3, .03, .3, .006)
  for (const [dx, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) box(s, oak, dx * .12, .2, dz * .12, .03, .4, .03)
  slab(s, paint(0x3e4e5a, .3, .1), 0, .47, 0, .24, .06, .16, .01)
  rod(s, wood(0x5a4232, .7), 0, .5, 0, .04, .62, .01, .018, 8)
  rod(s, wood(0x5a4232, .7), .04, .62, .01, -.03, .72, -.01, .014, 8)
  bush(s, -.04, .66, 0, .2, 63)
  bush(s, .07, .6, .02, .14, 64)
  return block(x, z, .32, .32)
}

function geta(g: T.Object3D, x: number, z: number) {
  const s = at(g, x, 0, z, -Math.PI / 2), base = wood(0xc9a77c, .55), strap = paint(0x2d3c5a, .6, 0)
  for (const e of [-1, 1]) {
    const k = at(s, e * .055, 0, 0, e * .05)
    slab(k, base, 0, .035, 0, .09, .018, .22, .006)
    for (const dz of [-.05, .06]) box(k, base, 0, .013, dz, .085, .026, .02)
    tube(k, strap, [[-.035, .045, -.02], [0, .065, .065], [.035, .045, -.02]], .006, 6, 16)
  }
}

// 子どもが描いた絵。家と家族と太陽
function drawing(g: T.Object3D, x: number, z: number, s: number) {
  mesh(g, new T.PlaneGeometry(.21, .15), label(420, 300, c => {
    c.fillStyle = '#fbfaf4'
    c.fillRect(0, 0, 420, 300)
    c.lineCap = c.lineJoin = 'round'
    c.lineWidth = 9
    c.strokeStyle = '#f0a020'
    c.beginPath()
    c.arc(350, 62, 30, 0, 7)
    c.stroke()
    for (let i = 0; i < 8; i++) {
      const a = i * .785
      c.beginPath()
      c.moveTo(350 + Math.cos(a) * 42, 62 + Math.sin(a) * 42)
      c.lineTo(350 + Math.cos(a) * 58, 62 + Math.sin(a) * 58)
      c.stroke()
    }
    c.strokeStyle = '#c43a2c'
    c.strokeRect(40, 140, 120, 110)
    c.beginPath()
    c.moveTo(28, 146)
    c.lineTo(100, 78)
    c.lineTo(172, 146)
    c.stroke()
    c.strokeStyle = '#2d6fb0'
    for (const [px, tall] of [[220, 1], [272, 1.1], [318, .7]]) {
      c.beginPath()
      c.arc(px, 250 - 90 * tall, 14, 0, 7)
      c.moveTo(px, 264 - 90 * tall)
      c.lineTo(px, 252 - 34 * tall)
      c.moveTo(px - 18, 230 - 60 * tall)
      c.lineTo(px + 18, 230 - 60 * tall)
      c.moveTo(px, 252 - 34 * tall)
      c.lineTo(px - 12, 262)
      c.moveTo(px, 252 - 34 * tall)
      c.lineTo(px + 12, 262)
      c.stroke()
    }
    c.fillStyle = '#3a8a3a'
    c.font = '700 34px "Hiragino Maru Gothic ProN", sans-serif'
    c.fillText('ゆい 5さい', 200, 44)
  }), face(s) + s * .017, 1.28, z, 0, s * Math.PI / 2, s * .04)
}

// 郵便受けに挟まった不在連絡票
function slip(g: T.Object3D, s: number, z: number) {
  mesh(g, new T.PlaneGeometry(.09, .06), label(270, 180, c => {
    c.fillStyle = '#fff3a8'
    c.fillRect(0, 0, 270, 180)
    c.fillStyle = '#c23b2e'
    c.font = '700 30px "Hiragino Sans", sans-serif'
    c.fillText('ご不在連絡票', 24, 48)
    c.fillStyle = '#555'
    for (let i = 0; i < 4; i++) c.fillRect(24, 78 + i * 24, 220 - i * 30, 6)
  }), face(s) + s * .02, .815, z, -.5, s * Math.PI / 2, .1)
}

// 壁に貼る札。s の側から読めるように向ける
function sign(g: T.Object3D, s: number, y: number, z: number, w: number, tall: number, draw: (c: CanvasRenderingContext2D, width: number, height: number) => void, out = .004) {
  const width = Math.round(w * 2400), height = Math.round(tall * 2400)
  mesh(g, new T.PlaneGeometry(w, tall), label(width, height, c => draw(c, width, height)), face(s) + s * out, y, z, 0, s * Math.PI / 2)
}

// 戸口の穴を壁で埋める。1 階では扉のない場所がある
function patch(g: T.Object3D, s: number, z: number) {
  const x = face(s) - s * .03
  box(g, plaster(0xe9e5db), x, (door.h + 1) / 2, z, .02, door.h - 1, door.w)
  box(g, plaster(0x8f9c93), x, .5, z, .02, 1, door.w)
}

// 集合郵便受け。4 階から 1 階まで、各階 5 戸
function mailboxes(g: T.Object3D, s: number, z: number) {
  patch(g, s, z)
  const x = face(s), y = 1.25, cols = [1, 2, 3, 5, 6], rows = [4, 3, 2, 1], cw = .16, rh = .14
  slab(g, paint(0x9a9c99, .35, .7), x + s * .0, y, z, .06, rh * 4 + .04, cw * 5 + .04, .004)
  mesh(g, new T.PlaneGeometry(cw * 5, rh * 4), label(800, 560, c => {
    c.fillStyle = '#b7b9b6'
    c.fillRect(0, 0, 800, 560)
    rows.forEach((f, r) => cols.forEach((k, i) => {
      const px = i * 160, py = r * 140
      c.strokeStyle = '#6f716f'
      c.lineWidth = 4
      c.strokeRect(px + 4, py + 4, 152, 132)
      c.fillStyle = '#c4c6c3'
      c.fillRect(px + 8, py + 8, 144, 124)
      c.fillStyle = '#2b2c2e'
      c.fillRect(px + 24, py + 24, 112, 12)
      c.fillStyle = '#f3f1ea'
      c.fillRect(px + 20, py + 56, 66, 32)
      c.fillStyle = '#26272a'
      c.font = '600 26px "Helvetica Neue", sans-serif'
      c.fillText(`${f}0${k}`, px + 28, py + 82)
    }))
  }), x + s * .0305, y, z, 0, s * Math.PI / 2)
  // 面の左から右は、壁の向きによって z の正にも負にもなる
  const dial = new T.CylinderGeometry(.012, .012, .008, 20), knob = paint(0x3a3b3d, .4, .6)
  rows.forEach((_, r) => cols.forEach((_, i) => {
    const lx = i * cw + cw * .78 - cw * 2.5, dy = rh * 1.5 - r * rh - rh * .2
    mesh(g, dial, knob, x + s * .034, y + dy, z - s * lx, 0, 0, Math.PI / 2)
  }))
  // 上の札と、下の仕分け台
  sign(g, s, 1.66, z, .3, .07, (c, w, h) => {
    c.fillStyle = '#2e5f8a'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.font = `700 ${h * .5}px "Hiragino Sans", sans-serif`
    c.fillText('集合郵便受け', w / 2, h * .68)
  }, .004)
  slab(g, paint(0x9a9c99, .35, .7), x + s * .1, .9, z, .2, .02, cw * 5 + .04, .004)
  for (const e of [-1, 1]) box(g, paint(0x9a9c99, .35, .7), x + s * .05, .82, z + e * .38, .1, .14, .012)
  // チラシ用のくず入れ
  turned(g, paint(0xe7e5df, .5, 0), x + s * .14, 0, z + .26, [[0, 0], [.1, 0], [.115, .36], [.105, .36], [.09, .012], [0, .012]], 28)
  sign(g, s, .3, z + .26, .1, .05, (c, w, h) => {
    c.fillStyle = '#e7e5df'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#444'
    c.textAlign = 'center'
    c.font = `600 ${h * .55}px "Hiragino Sans", sans-serif`
    c.fillText('チラシ', w / 2, h * .7)
  }, .25)
  block(x + s * .14, z + .26, .24, .24)
}

// 宅配ボックス。壁の前に立つ箱で、1 枡だけ「使用中」が灯っている
function lockers(g: T.Object3D, s: number, z: number) {
  const x = face(s), d = .38, tall = 1.86, w = .82, body = paint(0x8e9497, .35, .7)
  slab(g, body, x + s * d / 2, tall / 2, z, d, tall, w, .006)
  const plan: [number, number, number, number][] = []
  for (let r = 0; r < 3; r++) for (let c2 = 0; c2 < 3; c2++) if (c2 !== 1 || r > 0) plan.push([c2, r, 1, 1])
  mesh(g, new T.PlaneGeometry(w - .02, tall - .1), label(800, 1760, c => {
    c.fillStyle = '#a7adb0'
    c.fillRect(0, 0, 800, 1760)
    const cell = (cx2: number, cy: number, cw: number, ch: number, n: number) => {
      c.strokeStyle = '#5d6366'
      c.lineWidth = 5
      c.strokeRect(cx2 + 6, cy + 6, cw - 12, ch - 12)
      c.fillStyle = '#b8bec1'
      c.fillRect(cx2 + 10, cy + 10, cw - 20, ch - 20)
      c.fillStyle = '#2b2d30'
      c.font = '600 40px "Helvetica Neue", sans-serif'
      c.fillText(String(n), cx2 + 30, cy + 64)
      c.fillStyle = '#5d6366'
      c.fillRect(cx2 + cw - 60, cy + ch / 2 - 40, 20, 80)
    }
    let n = 1
    for (let col = 0; col < 3; col++) {
      const heights = col === 1 ? [520, 300, 300, 640] : [360, 360, 420, 620]
      let y = 0
      heights.forEach((ch, i) => {
        if (col === 1 && i === 0) {
          // 操作盤
          c.fillStyle = '#3a3f44'
          c.fillRect(col * 266 + 20, 40, 226, 440)
          c.fillStyle = '#9fd0c0'
          c.fillRect(col * 266 + 46, 70, 174, 110)
          c.fillStyle = '#d5d8da'
          for (let k = 0; k < 12; k++) c.fillRect(col * 266 + 52 + (k % 3) * 58, 214 + Math.floor(k / 3) * 58, 46, 42)
          c.fillStyle = '#fff'
          c.font = '600 26px "Hiragino Sans", sans-serif'
          c.fillText('宅配ボックス', col * 266 + 50, 460)
        } else cell(col * 266, y, 266, ch, n++)
        y += ch
      })
    }
  }), x + s * (d + .001), tall / 2 + .02, z, 0, s * Math.PI / 2)
  // 使用中の灯
  box(g, glow(0xff4030, 2.2, 'hall'), x + s * (d + .003), 1.6, z + s * .27, .004, .014, .03)
  return block(x + s * d / 2, z, d + .04, w + .04)
}

// 管理人室の札と呼び鈴
function office(g: T.Object3D, s: number, z: number, hinge: number) {
  const at2 = z - hinge * .62
  sign(g, s, 1.62, at2, .16, .07, (c, w, h) => {
    c.fillStyle = '#d9d6cd'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#2b2c2d'
    c.textAlign = 'center'
    c.font = `600 ${h * .56}px "Hiragino Sans", sans-serif`
    c.fillText('管理人室', w / 2, h * .7)
  }, .0095)
  slab(g, steel, face(s) + s * .004, 1.62, at2, .008, .078, .168, .003)
  sign(g, s, 1.38, at2, .14, .16, (c, w, h) => {
    c.fillStyle = '#fbfaf5'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#2e5f8a'
    c.fillRect(0, 0, w, h * .22)
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.font = `700 ${h * .13}px "Hiragino Sans", sans-serif`
    c.fillText('受付時間', w / 2, h * .16)
    c.fillStyle = '#333'
    c.font = `${h * .1}px "Hiragino Sans", sans-serif`
    ;['平日 9:00〜17:00', '土 9:00〜12:00', '日・祝 休み', '', '御用の方は', 'ベルを押してください'].forEach((t, i) => c.fillText(t, w / 2, h * (.36 + i * .12)))
  })
  slab(g, paint(0xc9c9c5, .35, .5), face(s) + s * .01, 1.2, at2, .02, .07, .07, .005)
  mesh(g, new T.CylinderGeometry(.016, .016, .01, 24), paint(0xd8b23a, .3, .5), face(s) + s * .022, 1.2, at2, 0, 0, Math.PI / 2)
  return new T.Vector3(face(s) + s * .03, 1.2, at2)
}

// 玄関の自動扉。表は型板でない透明ガラスで、外の通りが見える
function entrance(g: T.Object3D) {
  const z = z0, w = 1.3, tall = 2.1, alu = paint(0x8b8a86, .38, .7)
  const street = label(640, 1040, c => {
    const rand = random(91), sky = c.createLinearGradient(0, 0, 0, 1040)
    sky.addColorStop(0, '#dfe8ee')
    sky.addColorStop(.45, '#eae2d6')
    sky.addColorStop(1, '#a89c8e')
    c.fillStyle = sky
    c.fillRect(0, 0, 640, 1040)
    c.filter = 'blur(6px)'
    // 向かいの家並みと電柱
    for (const [x, y, w2, h2, color] of [[-40, 300, 260, 520, '#b9aa98'], [210, 360, 220, 460, '#d4c8b4'], [420, 260, 280, 560, '#8f9a9c']] as const) {
      c.fillStyle = color
      c.fillRect(x, y, w2, h2)
      c.fillStyle = 'rgba(40,50,60,.35)'
      for (let i = 0; i < 6; i++) c.fillRect(x + 20 + (i % 3) * (w2 / 3), y + 40 + Math.floor(i / 3) * 140, w2 / 5, 70)
    }
    c.fillStyle = '#5a5650'
    c.fillRect(380, 80, 18, 760)
    c.strokeStyle = '#3f3d3a'
    c.lineWidth = 3
    for (const y of [140, 170]) {
      c.beginPath()
      c.moveTo(0, y + 30)
      c.quadraticCurveTo(320, y + 60, 640, y)
      c.stroke()
    }
    // 歩道と自転車
    c.fillStyle = '#8c857b'
    c.fillRect(0, 820, 640, 220)
    c.fillStyle = '#a49c90'
    for (let i = 0; i < 7; i++) c.fillRect(i * 100 - 20, 830 + (i % 2) * 6, 90, 210)
    c.strokeStyle = '#2b2b2d'
    c.lineWidth = 6
    for (const bx of [90, 250]) {
      c.beginPath()
      c.arc(bx, 900, 44, 0, 7)
      c.arc(bx + 120, 900, 44, 0, 7)
      c.moveTo(bx, 900)
      c.lineTo(bx + 50, 840)
      c.lineTo(bx + 120, 900)
      c.moveTo(bx + 50, 840)
      c.lineTo(bx + 100, 840)
      c.stroke()
    }
    c.filter = 'none'
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = `rgba(${rand() < .5 ? '60,50,40' : '255,250,240'},${rand() * .05})`
      c.fillRect(rand() * 640, rand() * 1040, 2, 2)
    }
  }, 2.1)
  street.userData = { layer: 'pane', soft: 3 }
  // 夜の通り。街灯の下だけ明るく、向かいの家の窓と自販機が灯る
  nightfall(street, c => {
    const rand = random(37)
    c.filter = 'blur(3px)'
    for (const [x, y, w2, h2] of [[-40, 300, 260, 520], [210, 360, 220, 460], [420, 260, 280, 560]] as const) {
      for (let i = 0; i < 6; i++) {
        if (rand() < .45) continue
        c.fillStyle = rand() < .7 ? `rgba(255,${170 + rand() * 40 | 0},${90 + rand() * 40 | 0},.85)` : 'rgba(170,205,255,.7)'
        c.fillRect(x + 20 + (i % 3) * (w2 / 3), y + 40 + Math.floor(i / 3) * 140, w2 / 5, 70)
      }
    }
    c.filter = 'none'
    // 電柱の街灯
    let pool = c.createRadialGradient(345, 150, 4, 345, 150, 120)
    pool.addColorStop(0, 'rgba(255,250,230,1)')
    pool.addColorStop(.12, 'rgba(250,236,200,.8)')
    pool.addColorStop(1, 'rgba(240,220,180,0)')
    c.fillStyle = pool
    c.fillRect(200, 20, 300, 280)
    c.fillStyle = '#fffbe8'
    c.fillRect(325, 140, 44, 12)
    pool = c.createRadialGradient(330, 960, 10, 330, 960, 300)
    pool.addColorStop(0, 'rgba(200,190,160,.55)')
    pool.addColorStop(1, 'rgba(200,190,160,0)')
    c.fillStyle = pool
    c.fillRect(0, 800, 640, 240)
    // 自販機
    c.fillStyle = 'rgba(235,245,255,.95)'
    c.fillRect(520, 620, 110, 220)
    c.fillStyle = 'rgba(255,90,80,.9)'
    c.fillRect(520, 600, 110, 22)
    c.fillStyle = 'rgba(80,60,50,.8)'
    for (let i = 0; i < 12; i++) c.fillRect(530 + (i % 4) * 25, 640 + Math.floor(i / 4) * 44, 16, 30)
    pool = c.createRadialGradient(575, 860, 10, 575, 860, 170)
    pool.addColorStop(0, 'rgba(220,235,255,.5)')
    pool.addColorStop(1, 'rgba(220,235,255,0)')
    c.fillStyle = pool
    c.fillRect(380, 700, 260, 340)
  }, 1.6)
  mesh(g, new T.PlaneGeometry(w, tall), street, cx, tall / 2, z + .003)
  rainOn(g, cx, tall / 2, z + .006, w, tall)
  for (const e of [-1, 1]) slab(g, alu, cx + e * (w / 2 + .03), tall / 2, z + .03, .06, tall + .06, .06, .004)
  slab(g, alu, cx, tall + .03, z + .03, w + .12, .06, .06, .004)
  // 欄間の上の文字
  mesh(g, new T.PlaneGeometry(w, .2), label(1300, 200, c => {
    c.fillStyle = '#e9e5db'
    c.fillRect(0, 0, 1300, 200)
    c.fillStyle = '#5a5146'
    c.textAlign = 'center'
    c.font = '600 92px "Hiragino Mincho ProN", serif'
    c.fillText('メゾン純情', 650, 132)
  }), cx, tall + .17, z + .002)
  const glass = new T.MeshStandardMaterial({ color: 0xdcebec, roughness: .04, metalness: 0, transparent: true, opacity: .14, depthWrite: false })
  const leaves = [-1, 1].map(e => {
    const s = new T.Group()
    s.userData.dynamic = true
    g.add(s)
    const lx = cx + e * w / 4
    mesh(s, new T.PlaneGeometry(w / 2 - .02, tall - .04), glass, lx, tall / 2, z + .07)
    for (const k of [-1, 1]) box(s, alu, lx + k * (w / 4 - .02), tall / 2, z + .07, .035, tall - .04, .035)
    for (const y of [.03, tall - .03]) box(s, alu, lx, y, z + .07, w / 2 - .02, .05, .035)
    box(s, alu, lx, 1.0, z + .07, w / 2 - .06, .03, .03)
    return { s, e }
  })
  box(g, steel, cx, .004, z + .07, w + .1, .008, .14)
  // マットとオートロックの操作盤
  slab(g, fabric(0x34383a, .03, 1.6), cx, .002, z + .75, 1.1, .006, .9, .003)
  const panel = new T.Vector3(x0, 1.25, z + .45)
  slab(g, paint(0xb7b9b6, .3, .85), x0 + .012, 1.25, panel.z, .024, .26, .16, .004)
  mesh(g, new T.PlaneGeometry(.14, .24), label(280, 480, c => {
    c.fillStyle = '#b7b9b6'
    c.fillRect(0, 0, 280, 480)
    c.fillStyle = '#121416'
    c.fillRect(40, 30, 200, 110)
    c.fillStyle = '#7fb6c9'
    c.font = '600 30px "Helvetica Neue", sans-serif'
    c.textAlign = 'center'
    c.fillText('ROOM No.', 140, 96)
    c.fillStyle = '#e4e6e3'
    for (let k = 0; k < 12; k++) {
      c.fillRect(48 + (k % 3) * 66, 170 + Math.floor(k / 3) * 64, 52, 50)
    }
    c.fillStyle = '#26272a'
    c.font = '600 30px "Helvetica Neue", sans-serif'
    ;['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].forEach((t, k) => c.fillText(t, 74 + (k % 3) * 66, 205 + Math.floor(k / 3) * 64))
  }), x0 + .0245, 1.25, panel.z, 0, Math.PI / 2)
  block(cx, z + .25, x1 - x0, .5)
  return { leaves, w }
}

function bench(g: T.Object3D, x: number, z: number) {
  const s = at(g, x, 0, z), oak = wood(0xa07a55, .42), legs = paint(0x3a3b3d, .4, .6)
  for (let i = 0; i < 4; i++) slab(s, oak, -.12 + i * .08, .43, 0, .07, .03, 1.0, .006)
  for (const dz of [-.42, .42]) {
    box(s, legs, 0, .2, dz, .3, .03, .03)
    for (const dx of [-.13, .13]) box(s, legs, dx, .21, dz, .03, .42, .03)
  }
  return block(x, z, .34, 1.04)
}

// 清掃中の立て札
function caution(g: T.Object3D, x: number, z: number, yaw: number) {
  const s = at(g, x, 0, z, yaw), yellow = paint(0xf2c230, .45, 0)
  for (const e of [-1, 1]) slab(s, yellow, 0, .32, e * .09, .3, .62, .012, .01, -e * .28)
  const face2 = label(300, 560, c => {
    c.fillStyle = '#f2c230'
    c.fillRect(0, 0, 300, 560)
    c.fillStyle = '#1e1e1f'
    c.textAlign = 'center'
    c.font = '700 64px "Hiragino Sans", sans-serif'
    c.fillText('清掃中', 150, 150)
    c.beginPath()
    c.moveTo(150, 220)
    c.lineTo(250, 400)
    c.lineTo(50, 400)
    c.closePath()
    c.lineWidth = 14
    c.stroke()
    c.font = '700 120px "Helvetica Neue", sans-serif'
    c.fillText('!', 150, 385)
    c.font = '36px "Hiragino Sans", sans-serif'
    c.fillText('足元注意', 150, 490)
  })
  for (const e of [-1, 1]) mesh(s, new T.PlaneGeometry(.27, .5), face2, 0, .32, e * (.09 + .0075), -e * .28, e > 0 ? 0 : Math.PI)
  return block(x, z, .34, .3)
}

export function buildFloors(g: T.Group) {
  const groups: Record<number, T.Group> = {}, spare: Record<number, Obstacle[]> = {}
  let lobby: ReturnType<typeof entrance> | null = null
  const spots = { mail: new T.Vector3(), bin: new T.Vector3(), locker: new T.Vector3(), office: new T.Vector3() }
  for (const n of lower) {
    const f = groups[n] = new T.Group()
    f.userData.dynamic = true
    g.add(f)
    const before = obstacles.length
    for (const [s, z, hinge, k] of doorways) {
      if (!homes[n].includes(k)) continue
      porch(f, s, z, numbers[`${n}/${k}`] ?? `${n}0${k}`, hinge)
      const lit = gaps[n][k]
      leaf(f, s, z, hinge, lit ? 2.2 : 0, lit)
    }
    stairSign(f, n)
    floorMark(f, n)
    if (n === 1) {
      const [, oz, oh] = doorways[0]
      leaf(f, east, oz, oh, 2.2, 'day')
      spots.office = office(f, east, oz, oh)
      mailboxes(f, east, door.z)
      spots.mail = new T.Vector3(face(east) - .04, 1.46, door.z - .16)
      spots.bin = new T.Vector3(face(east) - .14, .38, door.z + .26)
      lockers(f, east, 4)
      spots.locker = new T.Vector3(face(east) - .4, 1.2, 4)
      lobby = entrance(f)
      bench(f, x0 + .22, -.2)
      pot(f, x1 - .25, 0, -4.45, .17, .34, 0x3d3f41)
      monstera(f, x1 - .25, .32, -4.45, .85, 23)
      block(x1 - .25, -4.45, .36, .36)
      umbrellas(f, x0 + .16, -3.6, [[1.2, .14, 0x27405a], [3.6, .12, 0xd8d8d2]])
      caution(f, x1 - .3, 2.3, .5)
      doormat(f, x0 + .28, -2.45, 0x5a5f6b, .02)
      pin(f, -.29, 1.55, .21, .297, .012, '#fbfaf5', ['資源ゴミ回収日', '缶・びん　　水曜日', 'ペットボトル 水曜日', '古紙　　　　第2・4金', '', '集積所は建物の裏手、', '自転車置場の横です。', '', '管理人室'])
      pin(f, -.02, 1.6, .21, .21, -.02, '#f7e7ae', ['エレベーター点検', '日時：20 日(日) 10 時〜12 時', '点検中は 1 階に', '停止したままになります。'])
      pin(f, .27, 1.55, .21, .25, .015, '#f4dcd6', ['管理人 休業日', '年末年始　12/29〜1/3', '緊急時は', 'エレベーター内の', '非常ボタン、または', '管理会社まで'])
    } else if (n === 2) {
      doormat(f, x1 - .28, -4, 0x4f6b4a, -.03, 'WELCOME', '#22301f', '#4f6b4a')
      doormat(f, x1 - .28, 4, 0x8a5a3c, .02, 'ようこそ')
      doormat(f, x0 + .28, 1.9, 0x5a5f6b, -.02)
      const kid = at(f, x1 - .16, 0, -3.84, 0)
      kid.scale.setScalar(.68)
      for (const d of [-1, 1]) shoe(kid, 0, d * .075, Math.PI / 2 + d * .05, fabric(0xe3b12f, .02, .8), paint(0xf1ede2, .7, 0), d)
      umbrellas(f, x1 - .16, -3.32, [[.6, .12, 0xf2c230], [2.2, .16, 0xd77a9a], [4.1, .11, 0x27405a]])
      tricycle(f, x1 - .3, 2.55, .4)
      bucket(f, x1 - .14, 3.0)
      scooter(f, x1 - .14, -4.6)
      stroller(f, x0 + .1, -3.35)
      pot(f, x0 + .22, 0, -1.45, .15, .3, 0xd9d2c3)
      monstera(f, x0 + .22, .28, -1.45, .7, 21)
      block(x0 + .22, -1.45, .3, .3)
      drawing(f, x0, -2.45 + .14, 1)
      pin(f, -.27, 1.56, .21, .25, .014, '#fbfaf5', ['落とし物', '子ども用の手袋（赤）', '片方だけ', '', 'エレベーター前に', '落ちていました。', '管理人室で預かっています。'])
      pin(f, .05, 1.54, .22, .3, -.018, '#e3f0d8', ['もちつき大会', '子ども会　1 月 11 日（日）', '10 時〜　場所：中庭', '', 'きなこ・あんこ・', 'おろし餅を用意します。', '', '2 階 203 山下まで'])
      pin(f, .32, 1.64, .16, .16, .02, '#f7e7ae', ['おねがい', '廊下で', 'ボール遊びは', 'しないでね'], -2)
    } else {
      doormat(f, x1 - .28, -4, 0x6a5440, .02)
      doormat(f, x0 + .28, -2.45, 0x56595c, -.03)
      doormat(f, x0 + .28, 1.9, 0x7a3a32, .03, '福')
      umbrellas(f, x1 - .16, -3.32, [[1, .1, 0xdfe5e8], [3.3, .14, 0xdfe5e8]])
      papers(f, x1 - .22, -1.45)
      bonsai(f, x0 + .22, -1.45)
      geta(f, x0 + .2, 1.9)
      slip(f, -1, 4 + .04)
      carton(f, x1 - .2, 0, -4.62, .34, .26, .4, .06, '301')
      carton(f, x1 - .21, .26, -4.64, .26, .16, .3, -.1, '301')
      block(x1 - .2, -4.62, .38, .44)
      rodCase(f, x0 + .06, 3.45)
      stand(f, x0 + .17, -4.5)
      pin(f, -.27, 1.55, .22, .27, -.012, '#fbfaf5', ['自転車の登録', '駐輪場をご利用の方は', '1 月末までに管理人室で', '登録シールの更新を', 'お願いします。', '', '未登録の自転車は', '撤去します。'])
      pin(f, .06, 1.58, .21, .21, .02, '#dfe6f0', ['夜間のお願い', '22 時以降は', '洗濯機・掃除機の使用と', 'ドアの開け閉めに', 'ご配慮ください。'])
      pin(f, .33, 1.6, .16, .19, -.03, '#f4dcd6', ['迷い猫', '茶トラ・オス', '名前：コテツ', '見かけた方は', '302 まで'], -2)
    }
    spare[n] = obstacles.slice(before)
  }
  // 4 階では部屋へ通じる戸口を、ほかの階では閉じた扉で塞ぐ
  const seal = doorways.filter(([, , , k]) => k !== 3).map(([s, z]) => block(face(s) - s * .05, z, .1, door.w))
  return { groups, spare, seal, lobby: lobby!, spots }
}

export type Floors = ReturnType<typeof buildFloors>

// 402 の郵便受け。box は入ったまま、hand は手に持っている、done は片付けた、fetched は妹が取りに行った
// only は、決まった一通だけが届いている日の、その中身
export const post = { state: 'box' as 'box' | 'hand' | 'done' | 'fetched', wait: 0, only: '' }
// 片付けてから次の郵便が届くまで
const delivery = 480

// 扉の向こうの物音。[階, 壁, z, 種類]
const noises: [number, number, number, 'kids' | 'cartoon' | 'radio' | 'tv'][] = [
  [2, east, -4, 'kids'], [2, east, -4, 'cartoon'], [2, west, -2.45, 'kids'],
  [3, east, door.z, 'radio'], [3, west, 1.9, 'tv'],
  [1, west, -2.45, 'tv'],
]

// 1〜3 階の動き。玄関の自動扉、3 階の灯りの明滅、扉の向こうの音
export function floorLife(parts: Floors, sound: Sound, say: (text: string) => void) {
  let open = 0, warned = false, flicker = 1, next = 4, burst = 0
  const live = (g: T.Group) => (g.userData.live ?? g) as T.Group
  const levels = { kids: 0, cartoon: 0, radio: 0, tv: 0 }
  const point = new T.Vector3()
  const letters = document.getElementById('letters')
  // 手に持つ間は画面の下に大きく出す
  const hold = (on: boolean, next: typeof post.state = 'hand') => {
    letters?.classList.toggle('on', on)
    post.state = on ? 'hand' : next
    post.wait = delivery
  }
  const spots = [
    ...lower.flatMap(n => doorways.filter(([, , , k]) => homes[n].includes(k)).map(([s, z, , k]) => ({
      at: new T.Vector3(face(s) + s * .06, 1.2, z), reach: 1.8, size: .5, show: () => storey.floor === n,
      text: () => `按 ${numbers[`${n}/${k}`] ?? `${n}0${k}`} 的门铃`,
      use: () => {
        sound.bell()
        setTimeout(() => say(answers[n][k]), 1700)
      },
    }))),
    { at: parts.spots.office, reach: 1.4, size: .05, show: () => storey.floor === 1, text: () => '按管理人室的铃', use: () => {
      sound.bell()
      setTimeout(() => say('管理人室里没人应声。门把上挂着牌子：“巡回中，马上回来。”'), 1700)
    } },
    { at: parts.spots.mail, reach: 1.4, size: .08, show: () => storey.floor === 1,
      text: () => post.state === 'box' ? '取出 402 的信' : post.state === 'hand' ? '把信放回信箱' : '看看 402 的信箱',
      use: () => {
        sound.click()
        if (post.state === 'box') {
          hold(true)
          sound.paper()
          say(post.only ? `信箱里只有${post.only}。` : '取出了电费单和一张披萨店的传单。')
        } else if (post.state === 'hand') {
          hold(false, 'box')
          say('把信放回信箱里了。')
        } else say(post.state === 'fetched' ? '402 的信箱空了。妹妹已经把信拿上楼了。' : '402 的信箱空了。')
      } },
    { at: parts.spots.bin, reach: 1.5, size: .14, show: () => storey.floor === 1 && post.state === 'hand' && !post.only, text: () => '把传单扔进チラシ箱', use: () => {
      hold(false, 'done')
      sound.paper()
      say('电费单收好了，传单扔掉了。')
    } },
    { at: parts.spots.locker, reach: 1.6, size: .3, show: () => storey.floor === 1, text: () => '看看宅配柜', use: () => {
      sound.click()
      say('宅配柜的屏幕上写着：402 没有包裹。亮着“使用中”的那一格是 203 的。')
    } },
  ]
  return {
    spots,
    levels,
    update(dt: number, eye: T.Vector3) {
      const floor = storey.floor
      // 持ったまま 1 階を離れたら、ポケットにしまう
      if (post.state === 'hand' && floor !== 1) {
        hold(false, 'done')
        say('把信揣进口袋带走了。')
      }
      if (post.state === 'done' || post.state === 'fetched') {
        post.wait -= dt
        if (post.wait <= 0) post.state = 'box'
      }
      // 自動扉は人が近づくと開く。外へは出られない
      const close = floor === 1 && eye.z < z0 + 1.6 && eye.x > x0 && eye.x < x1
      open = T.MathUtils.damp(open, close ? 1 : 0, close ? 4 : 2.5, dt)
      for (const { s, e } of parts.lobby.leaves) live(s).position.x = e * open * parts.lobby.w * .46
      if (close && eye.z < z0 + .9 && !warned) {
        warned = true
        say('外面挺冷的，今天就不出门了。')
      }
      // 3 階の突き当たりの灯は、ときどき数回瞬く
      next -= dt
      if (floor === 3 && next <= 0) {
        burst = .5 + Math.random() * .7
        next = 6 + Math.random() * 9
      }
      burst = Math.max(0, burst - dt)
      flicker = floor === 3 && burst > 0 ? (Math.sin(burst * 47) * Math.sin(burst * 19) > .05 ? .08 : 1) : 1
      for (const k of Object.keys(levels) as (keyof typeof levels)[]) levels[k] = 0
      for (const [n, s, z, kind] of noises) {
        if (n !== floor) continue
        point.set(face(s), 1.2, z)
        levels[kind] = Math.max(levels[kind], Math.max(0, 1 - eye.distanceTo(point) / 4) ** 2)
      }
      return flicker
    },
  }
}

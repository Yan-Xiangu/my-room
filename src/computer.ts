import * as T from 'three'
import { ball, block, box, glow, label, mesh, paint, rod, slab, tube, turned } from './parts'
import { book } from './books'
import {
  coaster, duck, headphones, keyboard, lamp, mat, mouse, mug, notebook, pencilCup, phone, speaker, station, stickyNote, type Point,
} from './deskware'
import { codeScreen } from './editor'
import { fabric, wood } from './finishes'
import { deskTop, room, screen } from './layout'
import { bush, pot } from './plants'
import { loft, padded } from './shapes'

const { z1 } = room
const desk = { x: 1.42, w: 1.5, d: .72 }
const black = paint(0x141517, .42, .05), silver = paint(0xb9bbbd, .34, .9), cord = paint(0x131415, .65, 0)

// 画面は局所 +Z を向く。chin は下縁の太さ
function monitor(g: T.Group, x: number, y: number, z: number, w: number, h: number, surface: T.Material, yaw = 0) {
  const m = station(g, x, y, z, yaw)
  const rim = .006, chin = w > h ? .017 : .006
  const tall = h + rim + chin, drop = (rim - chin) / 2
  const shell = new T.Group()
  shell.position.set(0, drop, 0)
  shell.rotation.x = Math.PI / 2
  m.add(shell)
  // 前枠から背面へ絞った筐体
  const ring = (cut: number, depth: number, r: number) => ({ w: w + rim * 2 - cut, d: tall - cut, r, y: depth })
  mesh(shell, loft([ring(.006, -.03, .012), ring(.001, -.026, .006), ring(0, -.004, .004), ring(0, .0012, .004), ring(.0016, .0022, .0034)], 4), black)
  mesh(shell, loft([ring(w * .5, -.052, .02), ring(w * .42, -.048, .024), ring(w * .3, -.029, .03)], 5), silver)
  mesh(m, new T.PlaneGeometry(w, h), surface, 0, 0, .003)
  if (w > h) {
    box(m, glow(0xdfe9f5, .7, 'screen'), w / 2 - .02, -h / 2 - chin * .55, .0024, .004, .0012, .0004)
    const mark = label(256, 64, c => {
      c.fillStyle = '#141517'
      c.fillRect(0, 0, 256, 64)
      c.fillStyle = '#8e9194'
      c.font = '600 34px "Helvetica Neue", Arial, sans-serif'
      c.textAlign = 'center'
      c.fillText('M O R I', 128, 44)
    })
    mesh(m, new T.PlaneGeometry(.04, .01), mark, 0, -h / 2 - chin * .55, .0024)
  }
  const foot = deskTop - y
  slab(m, silver, 0, foot * .5 + .03, -.066, .058, -foot - .04, .014, .006)
  mesh(m, new T.CylinderGeometry(.021, .021, .05, 32), silver, 0, .03, -.06, 0, 0, Math.PI / 2)
  mesh(m, loft([{ w: .232, d: .165, r: .012, y: 0 }, { w: .236, d: .169, r: .013, y: .0015 }, { w: .236, d: .169, r: .013, y: .006 }, { w: .232, d: .165, r: .012, y: .0078 }], 6),
    silver, 0, foot, -.075)
  return m
}

function webcam(m: T.Group, y: number) {
  slab(m, black, 0, y + .017, -.006, .086, .026, .026, .011)
  const lens = turned(m, paint(0x07090c, .06, 0), 0, y + .017, .0065, [[.009, 0], [.0085, .0018], [.006, .0022], [0, .003]], 32)
  lens.rotation.x = Math.PI / 2
  box(m, black, 0, y - .002, -.02, .04, .016, .006)
}

function table(g: T.Group) {
  const { x, w, d } = desk, z = z1 - d / 2 - .01
  const top = wood(0xb08a63, .46), leg = paint(0x26282a, .5, .3)
  mesh(g, loft([
    { w: w - .006, d: d - .006, r: .016, y: -.026 }, { w, d, r: .018, y: -.023 }, { w, d, r: .018, y: -.003 }, { w: w - .006, d: d - .006, r: .016, y: 0 },
  ], 6), top, x, deskTop, z)
  // 昇降式の脚
  for (const s of [-1, 1]) {
    const at = x + s * (w / 2 - .2)
    slab(g, leg, at, .27, z + .04, .05, .5, .08, .006)
    slab(g, paint(0x3a3c3f, .4, .4), at, .5, z + .04, .04, .4, .068, .005)
    slab(g, leg, at, .016, z, .07, .026, .62, .01)
    slab(g, leg, at, deskTop - .043, z, .06, .03, .56, .005)
    for (const dz of [-.28, .28]) turned(g, cord, at, 0, z + dz, [[.018, 0], [.018, .006], [0, .006]], 20)
  }
  box(g, leg, x, deskTop - .05, z + .04, w - .42, .04, .06)
  slab(g, black, x + .44, deskTop - .034, z - d / 2 + .03, .11, .016, .036, .004)
  mesh(g, new T.PlaneGeometry(.034, .011), label(128, 44, c => {
    c.fillStyle = '#060606'
    c.fillRect(0, 0, 128, 44)
    c.fillStyle = '#ff7a59'
    c.font = '700 34px Menlo, monospace'
    c.textAlign = 'center'
    c.fillText('72.0', 64, 34)
  }), x + .455, deskTop - .034, z - d / 2 + .0115, 0, Math.PI)
  for (let i = 0; i < 3; i++) mesh(g, new T.CylinderGeometry(.0035, .0035, .001, 16), silver, x + .425 - i * .011, deskTop - .034, z - d / 2 + .0118, Math.PI / 2)
  block(x, z, w, d)
  // 配線トレーと電源タップ
  const tray = paint(0x2f3133, .55, .4)
  box(g, tray, x, deskTop - .125, z1 - .09, .78, .004, .11)
  for (const dz of [-.055, .055]) box(g, tray, x, deskTop - .105, z1 - .09 + dz, .78, .04, .003)
  slab(g, paint(0xe6e3da, .5, 0), x, deskTop - .105, z1 - .09, .34, .032, .05, .006)
  for (let i = 0; i < 5; i++) slab(g, cord, x - .12 + i * .06, deskTop - .08, z1 - .09, .026, .03, .03, .005)
  const runs: Point[][] = [
    [[screen.x, deskTop + .06, screen.z + .07], [screen.x + .01, deskTop + .012, z1 - .05], [screen.x + .01, deskTop - .03, z1 - .012], [screen.x, deskTop - .08, z1 - .05]],
    [[.85, deskTop + .06, 2.012], [.88, deskTop + .012, z1 - .05], [.9, deskTop - .03, z1 - .012], [1.1, deskTop - .09, z1 - .05]],
    [[x - .12, deskTop - .08, z1 - .06], [x - .3, .52, z1 - .03], [1.0, .4, z1 - .04], [.9, .3, z1 - .08]],
    [[x + .15, deskTop - .1, z1 - .07], [x + .4, .45, z1 - .035], [x + .52, .12, z1 - .03], [2.35, .02, z1 - .05], [2.45, .18, z1 - .012]],
    [[x + .06, deskTop - .13, z1 - .06], [x + .1, .5, z1 - .05], [x - .05, .44, z1 - .045], [x - .12, deskTop - .13, z1 - .06]],
  ]
  for (const r of runs) tube(g, cord, r, .0034, 8, 40)
}

function chair(g: T.Group) {
  const c = new T.Group()
  c.position.set(screen.x + .05, 0, 1.12)
  c.rotation.y = .3
  g.add(c)
  const cloth = fabric(0x4a5055, .05, .9), frame = paint(0x1d1f21, .48, .05), metal = paint(0xa4a6a8, .28, .9)
  mesh(c, padded(.5, .085, .48, v => {
    // 前縁を落とし、中央をくぼませる
    const t = v.z / .24
    if (v.y > 0) v.y -= .012 * (1 - t * t) * (1 - (v.x / .25) ** 2)
    v.y -= Math.max(0, t - .45) ** 2 * .085
  }), cloth, 0, .465, .01)
  slab(c, frame, 0, .425, 0, .34, .026, .34, .01)
  slab(c, frame, 0, .395, -.02, .16, .05, .22, .014)
  const bow = (x: number, y: number) => -.235 + x * x * 1.15 - .045 * Math.sin((y - .52) * 5.2) - (y - .52) * .07
  const net = new T.PlaneGeometry(.42, .5, 20, 24), p = net.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + .8, x = p.getX(i) * (1 - .12 * Math.abs(y - .74))
    p.setXYZ(i, x, y, bow(x, y))
  }
  net.computeVertexNormals()
  const mesh3d = fabric(0x33383c, .025, 1.2)
  mesh3d.side = T.DoubleSide
  mesh(c, net, mesh3d)
  const outline: Point[] = []
  for (let i = 0; i <= 48; i++) {
    const a = i / 48 * Math.PI * 2, e = (n: number) => Math.sign(n) * Math.abs(n) ** .38
    const x = e(Math.cos(a)) * .212, y = .8 + e(Math.sin(a)) * .255
    outline.push([x, y, bow(x, y)])
  }
  tube(c, frame, outline, .0115, 10, 120)
  const lumbar = mesh(c, padded(.3, .085, .035), frame, 0, .66, bow(0, .66) - .018)
  lumbar.rotation.x = -.06
  tube(c, frame, [[0, .4, -.08], [0, .42, -.24], [0, .54, -.3], [0, .68, -.285]], .02, 12, 30)
  for (const s of [-1, 1]) {
    tube(c, frame, [[0, .62, -.295], [s * .1, .68, -.275], [s * .19, .78, -.225]], .0105, 10, 20)
    tube(c, frame, [[s * .12, .415, -.02], [s * .25, .42, -.02], [s * .285, .47, -.025], [s * .285, .64, -.03]], .0145, 12, 30)
    mesh(c, padded(.085, .034, .25, undefined, .5), frame, s * .28, .665, .01)
  }
  rod(c, frame, 0, .2, 0, 0, .38, 0, .027, 24)
  rod(c, metal, 0, .12, 0, 0, .3, 0, .0165, 24)
  turned(c, frame, 0, .075, 0, [[0, 0], [.045, 0], [.048, .02], [.032, .06], [0, .062]], 32)
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * .4 + .2, sx = Math.sin(a), sz = Math.cos(a)
    tube(c, frame, [[sx * .03, .115, sz * .03], [sx * .15, .102, sz * .15], [sx * .285, .072, sz * .285]], .0155, 10, 14)
    const wheel = new T.Group()
    wheel.position.set(sx * .285, .027, sz * .285)
    wheel.rotation.y = a * 1.7
    c.add(wheel)
    for (const s of [-1, 1]) mesh(wheel, new T.CylinderGeometry(.027, .027, .017, 24), cord, s * .0125, 0, 0, 0, 0, Math.PI / 2)
    slab(wheel, frame, 0, .02, 0, .048, .026, .04, .01)
    rod(wheel, metal, 0, .02, 0, 0, .05, 0, .006, 12)
  }
}

// 机に飾る四足ロボット
function robotDog(g: T.Group, x: number, y: number, z: number, yaw: number) {
  const r = new T.Group()
  r.position.set(x, y, z)
  r.rotation.y = yaw
  g.add(r)
  const body = paint(0xd39a2c, .42, 0), dark = paint(0x222426, .5, .1), joint = paint(0xc4c5c4, .32, .7)
  slab(r, body, 0, .098, 0, .06, .034, .13, .012)
  slab(r, dark, 0, .118, -.004, .046, .012, .088, .004)
  slab(r, dark, 0, .099, .066, .05, .03, .012, .005)
  slab(r, dark, 0, .112, .08, .046, .036, .028, .01)
  slab(r, paint(0x06080a, .06, 0), 0, .112, .0938, .037, .025, .002, .0009)
  for (const s of [-1, 1]) ball(r, glow(0x6fd6ff, 1.3, 'screen'), s * .009, .113, .0948, .0034, .0046, .0008)
  for (const s of [-1, 1]) for (const dz of [-.03, .03]) ball(r, joint, s * .0302, .101, dz, .0012, .0022, .0022)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const hip: Point = [sx * .041, .095, sz * .05], knee: Point = [sx * .045, .052, sz * .05 - .024], toe: Point = [sx * .045, .0075, sz * .05 + .006]
      mesh(r, new T.CylinderGeometry(.0135, .0135, .02, 28), dark, ...hip, 0, 0, Math.PI / 2)
      mesh(r, new T.CylinderGeometry(.0065, .0065, .0215, 20), joint, ...hip, 0, 0, Math.PI / 2)
      for (const k of [-.006, .006]) rod(r, body, hip[0], hip[1], hip[2] + k, knee[0], knee[1], knee[2] + k * .5, .0052, 14)
      mesh(r, new T.CylinderGeometry(.0068, .0068, .012, 20), joint, ...knee, 0, 0, Math.PI / 2)
      rod(r, dark, ...knee, ...toe, .0043, 14)
      ball(r, cord, ...toe, .0075)
    }
  }
  rod(r, joint, 0, .12, -.02, 0, .165, .01, .0048, 14)
  rod(r, joint, 0, .165, .01, 0, .16, .055, .0042, 14)
  for (const [py, pz] of [[.126, -.018], [.165, .01], [.16, .055]]) mesh(r, new T.CylinderGeometry(.0075, .0075, .015, 20), dark, 0, py, pz, 0, 0, Math.PI / 2)
  for (const s of [-1, 1]) slab(r, dark, s * .009, .158, .072, .004, .007, .028, .0015, 0, s * .12)
}

// 木の格子が付いたケース。左の側板はガラス
function tower(g: T.Group, x: number, z: number) {
  const t = station(g, x, 0, z)
  const w = .215, h = .45, d = .43, shell = paint(0x1c1d1f, .5, .1)
  slab(t, shell, 0, h / 2 + .02, 0, w, h, d, .008)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) slab(t, cord, sx * .075, .01, sz * .16, .035, .02, .06, .005)
  const front = d / 2, walnut = wood(0x8a6547, .5)
  box(t, cord, 0, h / 2 + .02, front + .0005, w - .03, h - .05, .002)
  for (let i = 0; i < 11; i++) slab(t, walnut, (i - 5) * .0172, h / 2 + .02, front + .006, .0085, h - .05, .011, .002)
  mesh(t, new T.CylinderGeometry(.008, .008, .004, 28), paint(0xb08a52, .28, .9), .078, h + .022, front - .03)
  for (const dx of [.045, .022]) slab(t, cord, dx, h + .0205, front - .03, .013, .0015, .0055, .0007)
  for (let i = 0; i < 12; i++) box(t, cord, 0, h + .0203, front - .1 - i * .022, w - .05, .0012, .009)
  const inside = label(1024, 1024, c => {
    const bg = c.createLinearGradient(0, 0, 1024, 1024)
    bg.addColorStop(0, '#15181c')
    bg.addColorStop(1, '#090a0c')
    c.fillStyle = bg
    c.fillRect(0, 0, 1024, 1024)
    c.fillStyle = '#1d2227'
    c.fillRect(230, 90, 560, 640)
    c.strokeStyle = '#2c333a'
    for (let i = 0; i < 26; i++) {
      c.beginPath()
      c.moveTo(250 + i * 21, 110)
      c.lineTo(250 + i * 21, 300 + (i % 5) * 60)
      c.lineTo(290 + i * 19, 720)
      c.stroke()
    }
    const fan = (x: number, y: number, r: number) => {
      c.fillStyle = '#0c0e10'
      c.beginPath()
      c.arc(x, y, r, 0, 7)
      c.fill()
      c.strokeStyle = '#3c444c'
      c.lineWidth = 5
      c.stroke()
      for (let i = 0; i < 9; i++) {
        c.save()
        c.translate(x, y)
        c.rotate(i * .698)
        c.fillStyle = '#23282d'
        c.beginPath()
        c.moveTo(r * .2, 0)
        c.quadraticCurveTo(r * .7, -r * .1, r * .9, r * .28)
        c.quadraticCurveTo(r * .5, r * .3, r * .2, r * .14)
        c.fill()
        c.restore()
      }
      c.fillStyle = '#33393f'
      c.beginPath()
      c.arc(x, y, r * .24, 0, 7)
      c.fill()
    }
    fan(455, 280, 118)
    for (let i = 0; i < 4; i++) {
      c.fillStyle = '#3a4047'
      c.fillRect(640 + i * 30, 130, 20, 310)
      c.fillStyle = '#cfe4ff'
      c.fillRect(640 + i * 30, 130, 20, 6)
    }
    c.fillStyle = '#2b3036'
    c.fillRect(190, 520, 660, 130)
    c.fillStyle = '#dfe9f5'
    c.font = '600 34px "Helvetica Neue", sans-serif'
    c.fillText('GRAPHICS', 230, 598)
    for (const y of [190, 440, 690]) fan(925, y, 92)
    c.fillStyle = '#131518'
    c.fillRect(0, 800, 1024, 224)
    c.strokeStyle = '#0a0a0b'
    c.lineWidth = 16
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.moveTo(250 + i * 24, 810)
      c.bezierCurveTo(200, 740, 120, 700, 190 + i * 10, 600)
      c.stroke()
    }
  }, .22)
  inside.userData = { layer: 'screen', soft: 1 }
  inside.roughness = .06
  mesh(t, new T.PlaneGeometry(d - .03, h - .03), inside, -w / 2 - .0012, h / 2 + .02, 0, 0, -Math.PI / 2)
}

export function buildComputer(g: T.Group, display: T.Texture) {
  table(g)
  const face = new T.MeshStandardMaterial({ color: 0x060607, roughness: .34, emissive: 0xffffff, emissiveMap: display })
  face.userData = { layer: 'screen', soft: 1 }
  webcam(monitor(g, screen.x, screen.y, screen.z, screen.w, screen.h, face), screen.h / 2 + .006)
  monitor(g, .83, 1.142, 1.945, .299, .5315, codeScreen(), -.42)
  mat(g, 1.34, 1.715, .86, .3)
  keyboard(g, screen.x + .03, 1.7)
  mouse(g, 1.07, 1.7)
  lamp(g)
  chair(g)
  robotDog(g, .79, deskTop, 1.7, -2.6)
  speaker(g, 1.79, 2.11, .22)
  pencilCup(g, 1.93, 2.13)
  coaster(g, 1.9, 1.92)
  mug(g, 1.9, deskTop + .005, 1.92, 0x47707a, 2.5)
  notebook(g, 2.03, 1.68, .16)
  phone(g, 1.845, 1.69, -.09)
  tower(g, .9, 1.95)
  stickyNote(g, 1.19, 1.435, z1 - .003, '#f5e08a', ['周五前', '交电费'], .05)
  stickyNote(g, 1.275, 1.42, z1 - .003, '#f2b8a0', ['买咖啡豆', '浇花 ✓'], -.07)
  // 机の上の棚
  const shelfY = 1.56, oak = wood(0xb08a63, .46), steel = paint(0x26282a, .5, .3), z = z1 - .095
  slab(g, oak, 1.5, shelfY, z, 1.12, .022, .19, .003)
  for (const dx of [-.42, .42]) {
    box(g, steel, 1.5 + dx, shelfY - .014, z + .005, .024, .005, .17)
    box(g, steel, 1.5 + dx, shelfY - .065, z1 - .004, .024, .1, .005)
    rod(g, steel, 1.5 + dx, shelfY - .105, z1 - .008, 1.5 + dx, shelfY - .018, z - .06, .004, 10)
  }
  const top = shelfY + .011
  pot(g, 1.1, top, z, .055, .09, 0x8c9c93)
  bush(g, 1.1, top + .08, z, .17, 3)
  let at = 1.25
  ;[5, 13, 19, 8, 25, 35, 45].forEach((id, i) => {
    const t = [.024, .031, .019, .027, .022, .034, .021][i]
    book(g, id, at + t / 2, top, z - .07, t, .2 + (i * 7 % 5) * .009, .14, -1)
    at += t + .001
  })
  box(g, steel, at + .004, top + .055, z - .02, .003, .11, .09)
  box(g, steel, at + .03, top + .0015, z - .02, .055, .003, .09)
  duck(g, 1.56, top, z - .02, .25)
  slab(g, paint(0xd3d1cb, .42, 0), 1.72, top + .026, z, .17, .042, .13, .009)
  for (let i = 0; i < 14; i++) box(g, cord, 1.665 + i * .0065, top + .047, z + .02, .0025, .0008, .05)
  for (const dx of [-.055, -.02]) slab(g, paint(0x2a2c2e, .6, 0), 1.72 + dx, top + .022, z - .0652, .012, .006, .001, .0004)
  box(g, glow(0x8fe0a8, 1, 'screen'), 1.785, top + .022, z - .0654, .0035, .0035, .001)
  // 小さなフィルムカメラ
  const cam = station(g, 1.94, top, z - .02, -.3)
  slab(cam, paint(0x1d1e20, .7, 0), 0, .034, 0, .128, .052, .034, .009)
  slab(cam, silver, 0, .066, 0, .126, .018, .032, .007)
  slab(cam, silver, 0, .078, 0, .042, .018, .03, .005)
  slab(cam, silver, 0, .006, 0, .126, .012, .032, .005)
  const lens = turned(cam, black, 0, .036, .016, [[.0285, 0], [.0285, .01], [.0255, .012], [.0255, .028], [.0235, .03], [.0205, .0285], [.018, .022]], 48)
  lens.rotation.x = Math.PI / 2
  const glass = turned(cam, paint(0x141c2a, .03, .3), 0, .036, .036, [[.0185, 0], [.013, .0025], [0, .0038]], 36)
  glass.rotation.x = Math.PI / 2
  for (const [dx, r] of [[-.045, .0085], [.045, .0095], [.027, .0055]]) mesh(cam, new T.CylinderGeometry(r, r, .008, 28), silver, dx, .079, 0)
  // 棚受けに掛けたヘッドホン
  rod(g, steel, 1.92, 1.462, z1 - .006, 1.92, 1.458, z1 - .075, .004, 12)
  headphones(g, 1.92, 1.452, z1 - .058)
}

import * as T from 'three'
import { max, positionLocal, sin, vec3 } from 'three/tsl'
import { ball, block, box, glow, label, mesh, moving, obstacles, paint, random, rod, slab, tube, turned } from './parts'
import { concrete, fabric, wood } from './finishes'
import { penthouse, roof } from './layout'
import { gain } from './state'
import { air } from './weather'

const { x0, x1, z0, z1, y, wall } = roof
const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2

// 屋上を吹く風の強さ。main.ts が天気から決める
export const breeze = gain(.4)

// 吊るした布は、吊り元 (y = 0) から下へ行くほど大きく煽られる
function flutter(shared: T.MeshStandardMaterial, amp: number, rate: number, phase: number) {
  // 塗りや布は使い回されるので、揺らす分は複製する
  const m = shared.clone()
  m.userData = { ...shared.userData }
  m.userData.dress = (n: any) => {
    const p: any = positionLocal, drop: any = max(p.y.negate(), 0)
    const t: any = air.clock.mul(rate).add(phase).add(p.x.mul(2.1))
    const push: any = sin(t).mul(.6).add(sin(t.mul(2.3).add(1.7)).mul(.4)).mul(breeze).mul(drop.pow(1.3)).mul(amp)
    n.positionNode = p.add(vec3(push.mul(.25), 0, push))
  }
  return m
}

// 草花は根元 (base) から上へ行くほど揺れる。結合後の頂点は屋上の座標で来る
function sway(shared: T.MeshStandardMaterial, amp: number, phase: number, base: number) {
  const m = shared.clone()
  m.userData = { ...shared.userData }
  m.userData.dress = (n: any) => {
    const p: any = positionLocal, rise: any = max(p.y.sub(base), 0)
    const t: any = air.clock.mul(2.4).add(phase).add(p.x.mul(5)).add(p.z.mul(3))
    const bend: any = sin(t).mul(.7).add(sin(t.mul(2.7)).mul(.3)).mul(breeze).mul(rise.mul(rise)).mul(amp)
    n.positionNode = p.add(vec3(bend, 0, bend.mul(.6)))
  }
  return m
}

// 灰緑色の防水塗装。目地と雨の染み
function coating() {
  const m = label(512, 512, c => {
    const rand = random(404)
    c.fillStyle = '#9a9c86'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 2400; i++) {
      c.fillStyle = `rgba(${rand() < .5 ? '40,50,45' : '220,230,220'},${rand() * .06})`
      c.fillRect(rand() * 512, rand() * 512, 2 + rand() * 6, 2 + rand() * 6)
    }
    for (let i = 0; i < 7; i++) {
      const g = c.createRadialGradient(0, 0, 4, 0, 0, 60 + rand() * 90)
      g.addColorStop(0, 'rgba(60,66,58,.16)')
      g.addColorStop(1, 'rgba(60,66,58,0)')
      c.save()
      c.translate(rand() * 512, rand() * 512)
      c.scale(1, .5 + rand())
      c.fillStyle = g
      c.fillRect(-160, -160, 320, 320)
      c.restore()
    }
    c.strokeStyle = 'rgba(70,78,72,.55)'
    c.lineWidth = 3
    for (const k of [0, 256]) {
      c.beginPath()
      c.moveTo(k, 0)
      c.lineTo(k, 512)
      c.moveTo(0, k)
      c.lineTo(512, k)
      c.stroke()
    }
  })
  m.map!.wrapS = m.map!.wrapT = T.RepeatWrapping
  m.map!.repeat.set((x1 - x0) / 2, (z1 - z0) / 2)
  m.roughness = .93
  return m
}

function parapet(g: T.Group) {
  const skin = paint(0xc9c4b8, .9, .02)
  const cap = paint(0x9c9e9a, .4, .7)
  const t = .16, low = .55
  // 街に面した東側だけは腰壁に手すりを載せ、座っても通りが見えるようにする
  for (const [x, z, w, d, h] of [[x0 + t / 2, cz, t, z1 - z0, wall], [x1 - t / 2, cz, t, z1 - z0, low], [cx, z0 + t / 2, x1 - x0, t, wall], [cx, z1 - t / 2, x1 - x0, t, wall]]) {
    box(g, skin, x, y + h / 2, z, w, h, d)
    box(g, cap, x, y + h + .015, z, w + (w === t ? .06 : 0), .03, d + (d === t ? .06 : 0))
  }
  const rail = paint(0x6d726f, .45, .6), rx = x1 - t / 2
  rod(g, rail, rx, y + wall, z0 + t, rx, y + wall, z1 - t, .025, 10)
  rod(g, rail, rx, y + low + .12, z0 + t, rx, y + low + .12, z1 - t, .012, 6)
  for (let bz = z0 + t + .02; bz < z1 - t; bz += .13) rod(g, rail, rx, y + low + .03, bz, rx, y + wall, bz, bz % 1.5 < .13 ? .02 : .009, 6)
  // 立ち上がりの水切りと、隅の排水口
  const trim = paint(0x6f746f, .6, .2)
  for (const [x, z, w, d] of [[x0 + t + .01, cz, .02, z1 - z0 - 2 * t], [x1 - t - .01, cz, .02, z1 - z0 - 2 * t], [cx, z0 + t + .01, x1 - x0 - 2 * t, .02], [cx, z1 - t - .01, x1 - x0 - 2 * t, .02]]) box(g, trim, x, y + .12, z, w, .24, d)
  const iron = paint(0x3b3c3a, .6, .6)
  for (const [x, z] of [[x0 + .32, z0 + .32], [x1 - .32, z0 + .32], [x1 - .32, z1 - .32]]) {
    turned(g, iron, x, y, z, [[0, .045], [.09, .03], [.11, .005], [.11, 0]], 20)
    for (let i = 0; i < 6; i++) rod(g, iron, x, y + .045, z, x + Math.cos(i) * .1, y + .008, z + Math.sin(i) * .1, .004, 4)
  }
}

function stairHouse(g: T.Group) {
  const { x0: a, x1: b, z0: c, z1: d, h, door } = penthouse
  const skin = paint(0xc2bcb0, .88, .02), lid = paint(0x8f948f, .7, .2)
  box(g, skin, (a + b) / 2, y + h / 2, (c + d) / 2, b - a, h, d - c)
  // 壁の汚れ。笠木の下から雨だれが垂れる
  const streaks = label(512, 256, k => {
    const rand = random(31)
    k.clearRect(0, 0, 512, 256)
    for (let i = 0; i < 60; i++) {
      const sx = rand() * 512, len = 30 + rand() * 140
      const grad = k.createLinearGradient(0, 0, 0, len)
      grad.addColorStop(0, `rgba(70,66,58,${.12 + rand() * .18})`)
      grad.addColorStop(1, 'rgba(70,66,58,0)')
      k.fillStyle = grad
      k.fillRect(sx, 0, 2 + rand() * 7, len)
    }
  })
  streaks.transparent = true
  streaks.depthWrite = false
  for (const [px, pz, w, yaw] of [[(a + b) / 2, c - .006, b - a, Math.PI], [a - .006, (c + d) / 2, d - c, -Math.PI / 2], [b + .006, (c + d) / 2, d - c, Math.PI / 2]] as const) {
    mesh(g, new T.PlaneGeometry(w, 1.2), streaks, px, y + h - .6, pz, 0, yaw)
  }
  // 西の壁の換気ガラリと、扉の脇の電気メーター箱、角の竪樋
  const grey = paint(0x9a9a94, .5, .4)
  box(g, grey, a - .03, y + 1.7, 4.6, .06, .5, .7)
  for (let i = 0; i < 7; i++) box(g, paint(0x5b5c58, .6, .3), a - .065, y + 1.49 + i * .07, 4.6, .02, .025, .64)
  box(g, paint(0xd5d2c8, .6, .1), door.x - door.w / 2 - .45, y + 1.35, c - .06, .34, .46, .12)
  box(g, paint(0x30332f, .5), door.x - door.w / 2 - .45, y + 1.42, c - .125, .14, .1, .01)
  rod(g, paint(0xb9b4a8, .6), b + .06, y, c + .08, b + .06, y + h + .05, c + .08, .045, 12)
  box(g, lid, (a + b) / 2, y + h + .06, (c + d) / 2, b - a + .14, .12, d - c + .14)
  block((a + b) / 2, (c + d) / 2, b - a, d - c)
  // 鉄の扉と枠
  const frame = paint(0x5f6763, .45, .5), leaf = paint(0x51625a, .5, .35)
  for (const e of [-1, 1]) box(g, frame, door.x + e * (door.w / 2 + .03), y + door.h / 2, c - .02, .06, door.h + .06, .05)
  box(g, frame, door.x, y + door.h + .03, c - .02, door.w + .12, .06, .05)
  slab(g, leaf, door.x, y + door.h / 2, c - .012, door.w, door.h, .04, .004)
  box(g, paint(0x2f3332, .5, .3), door.x, y + .004, c - .06, door.w + .1, .008, .14)
  rod(g, paint(0xbdbcb6, .3, .9), door.x + door.w / 2 - .09, y + 1.0, c - .04, door.x + door.w / 2 - .09, y + 1.0, c - .09, .012)
  rod(g, paint(0xbdbcb6, .3, .9), door.x + door.w / 2 - .09, y + 1.0, c - .09, door.x + door.w / 2 - .22, y + 1.0, c - .09, .011)
  mesh(g, new T.PlaneGeometry(.36, .12), label(360, 120, k => {
    k.fillStyle = '#f1efe8'
    k.fillRect(0, 0, 360, 120)
    k.fillStyle = '#2d3a34'
    k.textAlign = 'center'
    k.font = '700 48px "Hiragino Sans", sans-serif'
    k.fillText('屋上出入口', 180, 62)
    k.font = '28px "Hiragino Sans", sans-serif'
    k.fillText('開けたら閉めてください', 180, 104)
  }), door.x, y + 1.58, c - .035, 0, Math.PI)
  // 扉の上の灯り。夜だけ点く
  box(g, frame, door.x, y + door.h + .3, c - .06, .16, .1, .1)
  mesh(g, new T.SphereGeometry(.06, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), glow(0xffe0ac, 3.2, 'late'), door.x, y + door.h + .25, c - .1, Math.PI)
  // 東の壁の点検用はしご
  const steel = paint(0x8a8c88, .45, .6)
  for (const dz of [-.2, .2]) rod(g, steel, b + .12, y, 5.2 + dz, b + .12, y + h + .9, 5.2 + dz, .018)
  for (let k = .3; k < h + .8; k += .3) rod(g, steel, b + .12, y + k, 5.0, b + .12, y + k, 5.4, .012)
  for (const dz of [-.2, .2]) rod(g, steel, b, y + h - .2, 5.2 + dz, b + .12, y + h - .2, 5.2 + dz, .014)
  block(b + .12, 5.2, .12, .5)
  // 塔屋の上の高置水槽と、テレビのアンテナ
  const top = y + h + .12, tank = paint(0xdfe4e3, .45, .1)
  for (const [dx, dz] of [[-.7, -.6], [.7, -.6], [-.7, .6], [.7, .6]]) rod(g, steel, -4.85 + dx, top, 5.0 + dz, -4.85 + dx, top + .55, 5.0 + dz, .03)
  box(g, steel, -4.85, top + .55, 5.0, 1.56, .06, 1.36)
  slab(g, label(512, 384, k => {
    k.fillStyle = '#dfe4e3'
    k.fillRect(0, 0, 512, 384)
    k.strokeStyle = '#b7bfbe'
    k.lineWidth = 6
    for (let i = 0; i <= 4; i++) k.strokeRect(i * 128 - 3, -3, 128, 390)
    for (let i = 0; i <= 3; i++) k.strokeRect(-3, i * 128 - 3, 518, 128)
    k.fillStyle = '#4e6b80'
    k.font = '700 40px "Hiragino Sans", sans-serif'
    k.fillText('受水槽 No.1', 30, 70)
  }), -4.85, top + 1.18, 5.0, 1.5, 1.2, 1.3, .03)
  box(g, tank, -4.85, top + 1.8, 5.0, .4, .05, .4)
  for (const dz of [-.3, .3]) rod(g, steel, -4.15, top + .58, 5.0 + dz, -4.15, top + 1.8, 5.0 + dz, .012)
  const mast = paint(0x9a9b98, .35, .8)
  rod(g, mast, -3.75, top, 3.75, -3.75, top + 3.2, 3.75, .022)
  for (const [k, w] of [[2.9, .9], [2.6, .7]] as const) {
    rod(g, mast, -3.75, top + k, 3.75 - w, -3.75, top + k, 3.75 + w, .01)
    for (let i = -4; i <= 4; i++) rod(g, mast, -3.75 - .22 + Math.abs(i) * .01, top + k, 3.75 + i * w / 4.5, -3.75 + .22 - Math.abs(i) * .01, top + k, 3.75 + i * w / 4.5, .005, 4)
  }
  tube(g, paint(0x222222, .7), [[-3.75, top + 2.6, 3.75], [-3.7, top + 1.4, 3.6], [-3.4, top + .1, 3.5], [-3.3, top - .3, 3.4]], .006, 5, 18)
}

// 西の手すり壁に沿って並ぶ室外機と配管
function machines(g: T.Group) {
  const shell = paint(0xd8d4c8, .55, .05), dark = paint(0x3a3b38, .6, .2), duct = paint(0xd9d6cb, .7)
  const grille = label(240, 164, c => {
    c.fillStyle = '#d8d4c8'
    c.fillRect(0, 0, 240, 164)
    c.fillStyle = '#44453f'
    c.beginPath()
    c.arc(92, 82, 70, 0, 7)
    c.fill()
    c.strokeStyle = '#b9b8ad'
    c.lineWidth = 2
    for (let r = 8; r < 72; r += 7) {
      c.beginPath()
      c.arc(92, 82, r, 0, 7)
      c.stroke()
    }
    for (let i = 0; i < 18; i++) c.fillRect(186, 14 + i * 8, 44, 3)
  })
  const x = x0 + .16 + .2
  for (let i = 0; i < 6; i++) {
    const z = -5.6 + i * 1.02
    for (const dz of [-.26, .26]) box(g, paint(0x77746c, .9), x, y + .05, z + dz, .34, .1, .08)
    slab(g, shell, x, y + .42, z, .3, .64, .8, .012)
    mesh(g, new T.PlaneGeometry(.8, .55), grille, x + .151, y + .43, z, 0, Math.PI / 2)
    rod(g, duct, x - .05, y + .3, z + .3, x - .2, y + .3, z + .3, .03, 10)
    block(x, z, .34, .84)
  }
  // 冷媒管をまとめた化粧カバーが手すり壁を越えて下りていく
  box(g, duct, x0 + .16 + .03, y + .3, -3.05, .08, .12, 6.1)
  for (const z of [-6.1, -.05]) box(g, duct, x0 + .14, y + .7, z, .1, .9, .12)
  // 排気の立ち上がり管
  const pipe = paint(0xb6b8b3, .4, .7)
  for (const [px, pz] of [[-2.2, -1.2], [-6.1, -3.1]]) {
    rod(g, pipe, px, y, pz, px, y + .9, pz, .05, 14)
    turned(g, pipe, px, y + .9, pz, [[0, .16], [.13, .1], [.13, .08], [.06, .06], [.05, 0]], 18)
    block(px, pz, .14, .14)
  }
}

// 東北の角の物干し場。物干し台に竿を渡し、布団とシーツを干す
function laundry(g: T.Group) {
  const steel = paint(0xb8bab6, .3, .85), base = paint(0x9b9890, .9)
  const posts = [.5, 2.55], poles = [-4.95, -3.75], top = y + 1.72
  for (const px of posts) {
    box(g, base, px, y + .06, -4.35, .3, .12, .3)
    rod(g, steel, px, y + .12, -4.35, px, top + .02, -4.35, .022)
    rod(g, steel, px, top, -5.15, px, top, -3.55, .016)
    for (const pz of poles) turned(g, steel, px, top - .02, pz, [[0, .05], [.026, .05], [.026, 0], [0, 0]], 10)
    block(px, -4.35, .32, .32)
  }
  for (const pz of poles) rod(g, steel, posts[0] - .25, top + .03, pz, posts[1] + .25, top + .03, pz, .016, 10)
  block((posts[0] + posts[1]) / 2, -4.35, posts[1] - posts[0] + .5, 1.5)
  // 布団。竿の上で二つ折りにして、両側へ垂らす
  const quilt = flutter(label(256, 256, c => {
    c.fillStyle = '#e9d7b4'
    c.fillRect(0, 0, 256, 256)
    c.fillStyle = '#d07a5c'
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2 === 0) {
      c.beginPath()
      c.arc(20 + i * 43, 20 + j * 43, 11, 0, 7)
      c.fill()
    }
    c.strokeStyle = 'rgba(120,90,60,.25)'
    c.lineWidth = 2
    for (let i = 0; i < 256; i += 43) {
      c.beginPath()
      c.moveTo(i, 0)
      c.lineTo(i, 256)
      c.moveTo(0, i)
      c.lineTo(256, i)
      c.stroke()
    }
  }), .05, 1.3, 0)
  quilt.side = T.DoubleSide
  const futon = moving(g, 1.85, top + .05, poles[0])
  for (const side of [-1, 1]) {
    const half = new T.BoxGeometry(1.3, .95, .07, 10, 10, 1)
    half.translate(0, -.47, 0)
    const m = mesh(futon, half, quilt, 0, 0, side * .04, side * -.1)
    m.rotation.x = side * .12
  }
  rod(futon, quilt, -.65, .01, 0, .65, .01, 0, .05, 12)
  // シーツとタオル
  const sheet = flutter(fabric(0xf2f1ec, .03, .7), .12, 1.7, 1.2)
  sheet.side = T.DoubleSide
  const cloth = moving(g, 1.0, top + .03, poles[1])
  const plane = new T.PlaneGeometry(1.1, 1.15, 14, 14)
  plane.translate(0, -.575, 0)
  mesh(cloth, plane, sheet)
  const towel = flutter(fabric(0x88aab8, .02, .9), .16, 2.1, 2.5)
  towel.side = T.DoubleSide
  for (const [dx, color] of [[-.15, 0x88aab8], [.2, 0xe8b9a6]] as const) {
    const one = moving(g, 2.2 + dx, top + .03, poles[1])
    const t = new T.PlaneGeometry(.32, .62, 6, 8)
    t.translate(0, -.31, 0)
    mesh(one, t, color === 0x88aab8 ? towel : flutter(fabric(color, .02, .9), .16, 2.1, 3.1))
  }
  // 竿の洗濯ばさみ
  const pins = [0xe86a6a, 0x6aa8e8, 0xf0d060, 0x8fd08a]
  for (let i = 0; i < 9; i++) {
    const px = .78 + i * .2
    box(g, paint(pins[i % 4], .5), px, top + .015, poles[1], .012, .05, .03)
  }
  // 落ちている洗濯ばさみ
  box(g, paint(0x6aa8e8, .5), 1.1, y + .008, -2.95, .05, .014, .012, 0, .7)
}

// 東の縁のベンチ。ここから通りを見下ろす
function bench(g: T.Group) {
  const slats = wood(0x8b6a4a, .55), iron = paint(0x2f3130, .5, .5)
  const x = 3.62, z = 1.8, long = 1.5
  for (const dz of [-long / 2 + .1, long / 2 - .1]) {
    tube(g, iron, [[x + .22, y, z + dz], [x + .2, y + .42, z + dz], [x - .2, y + .42, z + dz], [x - .24, y, z + dz]], .018, 6, 12)
    rod(g, iron, x - .2, y + .42, z + dz, x - .27, y + .86, z + dz, .016)
    box(g, iron, x, y + .62, z + dz, .5, .03, .04)
  }
  for (let i = 0; i < 4; i++) box(g, slats, x + .15 - i * .1, y + .44, z, .085, .03, long)
  for (let i = 0; i < 3; i++) box(g, slats, x - .235 - i * .015, y + .58 + i * .11, z, .025, .08, long, 0, 0, .14)
  block(x, z, .55, long + .05)
  // 脇の鉢植え
  turned(g, paint(0xb86a45, .8), x, y, z + long / 2 + .32, [[0, .005], [.15, .005], [.18, .3], [.16, .3], [.13, .02], [0, .02]], 24)
  const leaf = sway(paint(0x557a3c, .7), .7, .4, y + .28)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = .03 + (i % 3) * .02
    rod(g, leaf, x + Math.cos(a) * r, y + .28, z + long / 2 + .32 + Math.sin(a) * r, x + Math.cos(a) * .17, y + .62 + (i % 4) * .05, z + long / 2 + .32 + Math.sin(a) * .17, .012, 5)
  }
  block(x, z + long / 2 + .32, .36, .36)
}

// 西北の角。住人が持ち込んだ発泡スチロールの菜園と鉢、折りたたみ椅子
function corner(g: T.Group) {
  const foam = paint(0xf1f0ea, .9), soil = paint(0x4a3a2c, .95)
  const green = sway(paint(0x5f8f43, .7), 1.4, 0, y + .3), stem = sway(paint(0x4f7a38, .7), 1.1, 1.3, y + .2), red = paint(0xc8402e, .5)
  const rand = random(77)
  for (const [bx, bz, kind] of [[-8.55, -5.75, 'leek'], [-7.85, -5.75, 'tomato'], [-8.7, -5.0, 'leek']] as const) {
    box(g, foam, bx, y + .15, bz, .55, .3, .38)
    box(g, soil, bx, y + .29, bz, .5, .02, .33)
    block(bx, bz, .58, .42)
    if (kind === 'leek') {
      for (let i = 0; i < 14; i++) {
        const lx = bx - .2 + (i % 7) * .065, lz = bz + (i < 7 ? -.07 : .07)
        rod(g, green, lx, y + .3, lz, lx + (rand() - .5) * .07, y + .52 + rand() * .16, lz + (rand() - .5) * .05, .009, 5)
      }
    } else {
      for (const dx of [-.14, .14]) {
        rod(g, paint(0x9a7a50, .8), bx + dx, y + .3, bz, bx + dx, y + 1.0, bz, .008, 5)
        for (let k = 0; k < 5; k++) {
          const tx = bx + dx + (k % 2 ? .1 : -.1), ty = y + .4 + k * .13, tz = bz + (k % 3 - 1) * .07
          rod(g, stem, bx + dx, y + .32 + k * .13, bz, tx, ty, tz, .006, 5)
          ball(g, stem, tx, ty, tz, .05, .012, .035)
        }
        ball(g, red, bx + dx + .05, y + .55, bz + .03, .022)
        ball(g, paint(0x7fae4a, .5), bx + dx - .06, y + .7, bz - .02, .018)
      }
    }
  }
  // 鉢の花
  const petals = [0xe86f9a, 0xf2c94c, 0xf4f1f0, 0xb07ad9]
  for (let i = 0; i < 4; i++) {
    const px = -8.6 + i * .32, pz = -4.25
    turned(g, paint(0xb5704c, .8), px, y, pz, [[0, .005], [.1, .005], [.12, .2], [.105, .2], [.085, .02], [0, .02]], 18)
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + i, tx = px + Math.cos(a) * .05, tz = pz + Math.sin(a) * .05, ty = y + .34 + (k % 2) * .06
      rod(g, stem, px, y + .18, pz, tx, ty, tz, .005, 4)
      ball(g, sway(paint(petals[(i + k) % 4], .6), 1, i, y + .2), tx, ty + .01, tz, .022, .012, .022)
    }
  }
  block(-8.12, -4.25, 1.2, .3)
  // じょうろ
  const can = paint(0x3f8f7a, .45, .3)
  turned(g, can, -7.2, y, -5.85, [[0, 0], [.1, 0], [.1, .22], [.06, .24], [0, .24]], 20)
  rod(g, can, -7.12, y + .08, -5.85, -6.92, y + .3, -5.85, .012)
  turned(g, can, -6.92, y + .3, -5.85, [[0, 0], [.025, 0], [.03, .02], [0, .02]], 10)
  tube(g, can, [[-7.28, y + .2, -5.85], [-7.2, y + .3, -5.85], [-7.1, y + .2, -5.85]], .008, 5, 10)
  // 古い折りたたみ椅子
  const alu = paint(0xb4b6b2, .35, .8), seat = fabric(0x3c6e8f, .05, .9)
  const fx = -6.95, fz = -4.7
  for (const e of [-1, 1]) {
    rod(g, alu, fx - .2, y, fz + e * .2, fx + .22, y + .45, fz + e * .2, .012)
    rod(g, alu, fx + .2, y, fz + e * .2, fx - .2, y + .45, fz + e * .2, .012)
    rod(g, alu, fx + .22, y + .45, fz + e * .2, fx + .27, y + .85, fz + e * .2, .012)
  }
  box(g, seat, fx, y + .46, fz, .42, .015, .42)
  box(g, seat, fx + .25, y + .7, fz, .02, .28, .42, 0, 0, .15)
  block(fx, fz, .5, .5)
}

export function buildRoof() {
  const g = new T.Group()
  const before = obstacles.length
  box(g, coating(), cx, y - .15, cz, x1 - x0, .3, z1 - z0)
  parapet(g)
  stairHouse(g)
  machines(g)
  laundry(g)
  bench(g)
  corner(g)
  const blocks = obstacles.slice(before)
  for (const o of blocks) o.top = true
  const { door } = penthouse
  return {
    group: g, blocks,
    // 塔屋の扉の手前。ここへ出てきて、ここから下りる
    door: new T.Vector3(door.x, y + 1.15, penthouse.z0 - .04),
    exit: [door.x, penthouse.z0 - .55] as [number, number],
  }
}
export type Roof = ReturnType<typeof buildRoof>

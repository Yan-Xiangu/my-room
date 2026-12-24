import * as T from 'three'
import { ball, block, box, glow, label, mesh, moving, paint, random, rod, slab, tube, turned } from './parts'
import { book } from './books'
import { mug } from './deskware'
import { drape } from './cloth'
import { fabric, knit, wood } from './finishes'
import { carpet, room } from './layout'
import { monstera, pot, trailing, blades } from './plants'
import { hour } from './timing'

const { x1, z0, z1 } = room

function cloth(width: number, depth: number, nx: number, nz: number, height: (u: number, v: number) => number,
               shape?: (p: T.Vector3, u: number, v: number) => void) {
  const g = new T.PlaneGeometry(width, depth, nx, nz)
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position, v3 = new T.Vector3()
  for (let i = 0; i < p.count; i++) {
    v3.fromBufferAttribute(p, i)
    const u = v3.x / width + .5, v = v3.z / depth + .5
    v3.y = height(u, v)
    shape?.(v3, u, v)
    p.setXYZ(i, v3.x, v3.y, v3.z)
  }
  g.computeVertexNormals()
  return g
}

// 開いた本。めくれる一枚の頁は別に返す
export function openBook() {
  const b = new T.Group()
  const w = .118, d = .178, pages = paint(0xe9e1cd, .95, 0)
  const text = label(1024, 768, c => {
    const rand = random(8)
    c.fillStyle = '#f0eadb'
    c.fillRect(0, 0, 1024, 768)
    for (const left of [60, 560]) {
      c.fillStyle = '#3a352f'
      for (let col = 0; col < 14; col++) {
        // 縦書き
        const end = col % 5 === 4 ? .3 + rand() * .5 : 1
        for (let k = 0; k < 30 * end; k++) if (rand() > .06) c.fillRect(left + 390 - col * 28, 70 + k * 21, 12 + rand() * 4, 14)
      }
    }
  })
  text.roughness = .95
  const leaf = text.clone()
  leaf.side = T.DoubleSide
  const rise = (u: number) => .013 * Math.sin(Math.PI * Math.min(1, u * 1.35 + .12) ** .6) + .005
  for (const s of [-1, 1]) {
    box(b, paint(0x7d3f34, .6, 0), s * (w / 2 + .002), .001, 0, w + .006, .002, d + .008)
    const block = new T.BoxGeometry(w, 1, d, 18, 1, 1), p = block.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? rise(s * p.getX(i) / w + .5) : .002)
    block.computeVertexNormals()
    mesh(b, block, pages, s * w / 2)
    const sheet = cloth(w, d, 18, 1, u => rise(s > 0 ? u : 1 - u) + .0003)
    const uv = sheet.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2 + (s > 0 ? .5 : 0))
    mesh(b, sheet, text, s * w / 2)
  }
  return { group: b, leaf, w, d }
}

function bed(g: T.Group) {
  const x = 1.78, z = z0 + .54, w = 2.02, d = 1.04
  const oak = wood(0xb3987a), sheet = fabric(0xeee9df, .035, .3), duvet = fabric(0x8fa3a8, .045, .4)
  box(g, oak, x, .2, z, w, .12, d)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, oak, x + sx * (w / 2 - .06), .07, z + sz * (d / 2 - .06), .07, .14, .07)
  slab(g, oak, x1 - .19, .5, z, .04, .62, d, .012)
  slab(g, sheet, x - .03, .355, z, w - .1, .22, d - .03, .06)
  const top = .4665, at = (dx: number, y: number, dz: number, yaw = 0, rx = 0, rz = 0) => {
    const b = new T.Group()
    b.position.set(x - .03 + dx, y, z + dz)
    b.rotation.set(rx, yaw, rz, 'YXZ')
    g.add(b)
    return b
  }
  drape(at(0, top, 0), 'sheet', sheet, .001)
  drape(at(0, top, 0), 'duvet', duvet, .0042, fabric(0x7c9196, .05, .4))
  const wool = knit(0xb59a78, .05, 1)
  const yarn = paint(0xb59a78, .96, 0)
  let fringe: number[] = []
  // 掛けた形と寄せた形は頂点の並びが同じなので、後から混ぜて動かせる
  const blanket = ['throw', 'spread'].map(name => {
    const b = at(0, top, 0), { edges: [edge] } = drape(b, name, wool, .0034), rand = random(8)
    b.userData.dynamic = true
    const after = (i: number) => edge[(i + 1) % edge.length]
    if (name === 'throw') fringe = edge.flatMap((p, i) => p.x > -.2 || Math.abs(after(i).x - p.x) > Math.abs(after(i).z - p.z) ? [] : [i])
    for (const i of fringe) for (const t of [.2, .7]) {
      const e = edge[i].clone().lerp(after(i), t)
      tube(b, yarn, [[e.x, e.y, e.z], [e.x - .03, e.y - .002, e.z + (rand() - .5) * .01], [e.x - .058, e.y - .005, e.z + (rand() - .5) * .024]], .0021, 5, 5)
    }
    return b
  })
  g.remove(blanket[1])
  // 背もたれにした枕
  drape(at(.935, top + .165, .01, Math.PI / 2 - .05, -1.1), 'pillow', sheet, .003)
  drape(at(.06, top + .26, -.36, .2, 1.2, .12), 'cushionA', knit(0xb0764c, .045, .9), .004)
  block(x, z, w, d + .06)
  return blanket
}

function bookshelf(g: T.Group) {
  const x = -.35, w = 1.6, d = .28, z = z0 + d / 2 + .01
  const oak = wood(0xa58666)
  const rand = random(2024)
  const levels = [.05, .4, .75, 1.1]
  for (const s of [-1, 0, 1]) box(g, oak, x + s * (w / 2 - .011), .58, z, .022, 1.12, d)
  for (const y of [...levels.slice(0, 3), 1.14]) box(g, oak, x, y, z, w, .022, d)
  box(g, oak, x, .58, z - d / 2 + .005, w, 1.1, .01)
  let id = 0
  const books = (from: number, to: number, y: number) => {
    let at = from
    while (at < to - .036) {
      const t = .014 + rand() * .024, tall = .175 + rand() * .095, deep = .13 + rand() * .06
      const lean = rand() < .06 ? -.16 : 0
      if (lean) at += .03
      id += 1 + Math.floor(rand() * 4)
      book(g, id, at + t / 2, y, z + d / 2 - .035 - rand() * .012, t, tall, deep, 1, lean)
      at += t + .0012
    }
  }
  const L = x - w / 2 + .03, M = x, R = x + w / 2 - .03
  books(L, M - .22, levels[0] + .011)
  books(M + .03, R - .05, levels[0] + .011)
  books(L, M - .06, levels[1] + .011)
  books(M + .03, M + .42, levels[1] + .011)
  books(L + .3, M - .02, levels[2] + .011)
  books(M + .26, R, levels[2] + .011)
  // 収納かご、レコード、カメラ、植物
  slab(g, fabric(0xb89d72, .04, 1.2), M - .13, .15, z + .01, .17, .17, .22, .02)
  slab(g, fabric(0xc9c0ae, .05, 1.2), R - .16, .52, z + .01, .28, .2, .22, .02)
  const body = paint(0x232322, .5, .2), chrome = paint(0xbfbeb8, .25, .9)
  const camera = moving(g, L + .13, levels[2] + .011, z + .04)
  slab(camera, body, 0, .04, 0, .13, .08, .05, .01)
  slab(camera, chrome, 0, .09, 0, .128, .022, .046, .006)
  mesh(camera, new T.CylinderGeometry(.03, .033, .05, 40), body, 0, .037, .045, Math.PI / 2)
  mesh(camera, new T.CylinderGeometry(.021, .021, .004, 32), paint(0x10151c, .05, .4), 0, .037, .071, Math.PI / 2)
  mesh(camera, new T.CylinderGeometry(.008, .008, .006, 24), chrome, -.04, .104, 0)
  mesh(camera, new T.CylinderGeometry(.011, .011, .008, 28), body, .042, .105, 0)
  box(camera, paint(0x0e1216, .08, .3), .01, .09, .0235, .022, .013, .001)
  pot(g, M + .14, levels[2] + .011, z + .03, .05, .085, 0xded6c5)
  blades(g, M + .14, levels[2] + .09, z + .03, .17, 8)
  const top = 1.151
  pot(g, L + .08, top, z, .075, .13, 0xc4785a)
  trailing(g, L + .08, top + .12, z + .02, .62, 5)
  // レコードプレーヤー
  const px = x + .06
  slab(g, wood(0x6b5240, .4), px, top + .045, z, .4, .075, .27, .012)
  const platter = moving(g, px - .04, top + .09, z)
  mesh(platter, new T.CylinderGeometry(.122, .122, .008, 72), paint(0x111111, .3, .2))
  for (const r of [.06, .08, .1, .115]) mesh(platter, new T.TorusGeometry(r, .0007, 4, 64), paint(0x2c2c2c, .25, .4), 0, .0045, 0, Math.PI / 2)
  mesh(platter, new T.CircleGeometry(.04, 40), label(256, 256, c => {
    c.fillStyle = '#c9603c'
    c.fillRect(0, 0, 256, 256)
    c.fillStyle = '#f2dcb8'
    c.fillRect(0, 150, 256, 10)
    c.textAlign = 'center'
    c.font = '700 34px "Helvetica Neue", sans-serif'
    c.fillText('KOENJI', 128, 70)
    c.font = '20px "Hiragino Sans", sans-serif'
    c.fillText('夜の環状線', 128, 196)
    c.fillText('33⅓', 46, 126)
  }), 0, .0047, 0, -Math.PI / 2)
  rod(g, chrome, px - .04, top + .09, z, px - .04, top + .106, z, .003)
  mesh(g, new T.CylinderGeometry(.018, .02, .03, 28), chrome, px + .15, top + .1, z - .08)
  const arm = moving(g, px + .15, top + .115, z - .08)
  rod(arm, chrome, .006, 0, -.03, -.03, -.003, .14, .004, 12)
  rod(arm, chrome, -.03, -.003, .14, -.08, -.011, .17, .004, 12)
  box(arm, body, -.083, -.0135, .172, .016, .006, .024, 0, -1.03)
  mesh(arm, new T.CylinderGeometry(.011, .011, .018, 24), chrome, .009, 0, -.042, Math.PI / 2)
  // 写真立てとスピーカー
  const frames: T.CanvasTexture[] = []
  for (const [dx, c, dh] of [[.42, '#7fa3b5', .16], [.56, '#d3a06a', .12]] as const) {
    box(g, oak, x + dx, top + dh / 2, z - .02, dh * .8, dh, .015, -.14)
    const picture = label(480, 600, ctx => {
      ctx.scale(3, 3)
      const sky = ctx.createLinearGradient(0, 0, 0, 200)
      sky.addColorStop(0, c)
      sky.addColorStop(.7, '#f4d9b0')
      ctx.fillStyle = '#f7f3ea'
      ctx.fillRect(0, 0, 160, 200)
      ctx.fillStyle = sky
      ctx.fillRect(14, 14, 132, 172)
      ctx.fillStyle = '#46525a'
      ctx.beginPath()
      ctx.moveTo(14, 186)
      ctx.lineTo(14, 140)
      ctx.lineTo(62, 92)
      ctx.lineTo(100, 130)
      ctx.lineTo(120, 112)
      ctx.lineTo(146, 144)
      ctx.lineTo(146, 186)
      ctx.fill()
    })
    frames.push(picture.map as T.CanvasTexture)
    box(g, picture, x + dx, top + dh / 2, z - .0105, dh * .68, dh * .86, .003, -.14)
  }
  block(x, z, w, d + .04)
  return { camera, platter, arm, album: frames[0] }
}

function fairyLights(g: T.Group) {
  const wire = paint(0x2f2a24, .6), bulb = glow(0xffb866, 7, 'fairy')
  const points: [number, number, number][] = []
  for (let i = 0; i <= 30; i++) {
    const t = i / 30, arc = (t * 4) % 1
    points.push([-1.35 + t * 2.25, 2.12 - .16 * 4 * arc * (1 - arc), z0 + .02])
  }
  tube(g, wire, points, .0022, 5, 160)
  points.forEach(([x, y, z], i) => {
    if (i % 2) return
    ball(g, bulb, x, y - .022, z + .006, .011, .015)
    rod(g, wire, x, y, z + .004, x, y - .012, z + .006, .005, 6)
  })
}

function lowTable(g: T.Group) {
  const x = -.35, z = -.35
  const walnut = wood(0x8a6a50, .4)
  const rug = label(1024, 1024, c => {
    const rand = random(6)
    c.fillStyle = '#d9ccb2'
    c.fillRect(0, 0, 1024, 1024)
    c.strokeStyle = '#a8543a'
    c.lineWidth = 22
    c.strokeRect(50, 50, 924, 924)
    c.lineWidth = 6
    c.strokeStyle = '#3d5a5f'
    c.strokeRect(88, 88, 848, 848)
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) {
        const px = 170 + i * 137, py = 170 + j * 137
        c.fillStyle = (i + j) % 2 ? '#a8543a' : '#3d5a5f'
        c.beginPath()
        c.moveTo(px, py - 44)
        c.lineTo(px + 44, py)
        c.lineTo(px, py + 44)
        c.lineTo(px - 44, py)
        c.fill()
        c.fillStyle = '#d9ccb2'
        c.beginPath()
        c.moveTo(px, py - 18)
        c.lineTo(px + 18, py)
        c.lineTo(px, py + 18)
        c.lineTo(px - 18, py)
        c.fill()
      }
    }
    for (let i = 0; i < 60000; i++) {
      c.fillStyle = `rgba(${rand() < .5 ? '30,20,10' : '255,250,235'},${rand() * .16})`
      c.fillRect(rand() * 1024, rand() * 1024, 1.5, 4)
    }
  })
  rug.roughness = .97
  rug.normalMap = fabric(0xffffff).normalMap
  const mat = new T.PlaneGeometry(carpet.w * 2, carpet.d * 2, 60, 40)
  mat.rotateX(-Math.PI / 2)
  const p = mat.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, .011 + Math.sin(p.getX(i) * 5 + p.getZ(i) * 3) * .0012)
  mat.computeVertexNormals()
  mesh(g, mat, rug, carpet.x, 0, carpet.z)
  const tassel = paint(0xd9ccb2, .95)
  for (const s of [-1, 1]) for (let i = 0; i < 46; i++) {
    const dz = z + .2 - .74 + i * .0328
    rod(g, tassel, x + .05 + s * 1.0, .008, dz, x + .05 + s * 1.05, .004, dz + (i % 3 - 1) * .005, .003, 4)
  }
  turned(g, walnut, x, .33, z, [[0, 0], [.36, 0], [.385, .012], [.385, .026], [.375, .034], [0, .034]], 72)
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + .5
    rod(g, walnut, x + Math.sin(a) * .2, .335, z + Math.cos(a) * .2, x + Math.sin(a) * .29, 0, z + Math.cos(a) * .29, .015, 12)
  }
  const y = .364
  mug(g, x - .12, y, z + .08, 0xded3bd, 2.6, .062)
  for (const [k, dy, yaw, w, d] of [[1, 0, .35, .17, .23], [10, .024, .12, .15, .21]]) {
    const b = new T.Group()
    b.position.set(x + .13, y + dy, z - .05)
    b.rotation.y = yaw
    g.add(b)
    const flat = new T.Group()
    flat.position.set(w / 2, 0, 0)
    flat.rotation.set(0, Math.PI / 2, 0)
    b.add(flat)
    const inner = new T.Group()
    inner.position.set(d / 2, .011, 0)
    inner.rotation.z = Math.PI / 2
    flat.add(inner)
    book(inner, k, 0, 0, 0, .022, d, w)
  }
  // みかん
  const bowl = wood(0x7a5233, .4)
  turned(g, bowl, x + .02, y, z - .22, [[0, 0], [.045, 0], [.09, .045], [.084, .045], [.045, .008], [0, .006]])
  const oranges: T.Group[] = []
  for (const [dx, dz, dy] of [[-.035, 0, .035], [.03, .025, .035], [.015, -.035, .035], [0, 0, .075]]) {
    const one = moving(g, x + .02 + dx, y + dy, z - .22 + dz)
    ball(one, paint(0xe68a1f, .5), 0, 0, 0, .03, .026)
    ball(one, paint(0x5a7a35, .7, 0), 0, .0255, 0, .004, .0015)
    oranges.push(one)
  }
  for (const [name, color, dx, dz, yaw] of [['cushionB', 0x587078, .62, .52, .4], ['cushionC', 0xa9654a, -.66, .42, -.25]] as const) {
    const seat = new T.Group()
    seat.position.set(x + dx, .013, z + dz)
    seat.rotation.y = yaw
    g.add(seat)
    drape(seat, name, fabric(color, .05, .9), .0042)
  }
  block(x, z, .66, .66)
  // 妹が 1 階から取ってくる郵便。机の上のものと、手に持つものは別に用意して出し入れする
  const table = moving(g, x - .05, y + .001, z + .21)
  table.rotation.y = Math.PI / 2 + .12
  letters(table, false)
  table.visible = false
  const held = moving(g, 0, -5, 0)
  letters(held, true)
  held.visible = false
  return { oranges, letters: { table, held } }
}

function walls(g: T.Group) {
  const oak = wood(0xb18355), black = paint(0x262422, .5)
  const z = z0 + .012
  const art = (x: number, y: number, w: number, h: number, frame: T.Material, draw: (c: CanvasRenderingContext2D) => void, zz = z, angle = 0) => {
    const s = angle ? -1 : 1
    box(g, frame, x, y, zz, w + .03, h + .03, .02)
    box(g, label(Math.round(w * 1500), Math.round(h * 1500), draw), x, y, zz + s * .0112, w, h, .002, 0, angle)
  }
  art(-.95, 1.66, .34, .48, black, c => {
    const { width: w, height: h } = c.canvas
    const sky = c.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#23345c')
    sky.addColorStop(.5, '#c8566a')
    sky.addColorStop(.75, '#f3a865')
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#ffe3a6'
    c.beginPath()
    c.arc(w * .5, h * .56, w * .24, 0, 7)
    c.fill()
    c.fillStyle = '#c8566a'
    for (let i = 0; i < 5; i++) c.fillRect(0, h * (.56 + i * .045), w, 3 + i * 3)
    const rand = random(12)
    c.fillStyle = '#161c33'
    for (let x = 0; x < w;) {
      const bw = 18 + rand() * 46, bh = h * (.12 + rand() * .2)
      c.fillRect(x, h * .86 - bh, bw, bh + h)
      x += bw + 2
    }
    c.fillStyle = '#ffce7a'
    for (let i = 0; i < 70; i++) c.fillRect(rand() * w, h * (.72 + rand() * .24), 4, 6)
    c.fillStyle = '#fff3d9'
    c.font = `900 ${w * .2}px "Hiragino Sans", sans-serif`
    c.textAlign = 'center'
    c.fillText('東京', w / 2, h * .2)
    c.font = `600 ${w * .05}px "Helvetica Neue", sans-serif`
    c.fillText('K O E N J I   2 0 2 6', w / 2, h * .27)
  })
  art(.52, 1.62, .3, .3, oak, c => {
    const { width: w, height: h } = c.canvas
    c.fillStyle = '#efe7d6'
    c.fillRect(0, 0, w, h)
    for (const [x, y, r, color] of [[.4, .44, .23, '#c4643f'], [.6, .56, .19, '#31525b'], [.63, .34, .09, '#dda63f']] as const) {
      c.fillStyle = color
      c.globalAlpha = .9
      c.beginPath()
      c.arc(w * x, h * y, w * r, 0, 7)
      c.fill()
    }
  })
  // 壁のカレンダー
  const today = new Date()
  box(g, label(480, 640, c => {
    c.fillStyle = '#faf7ef'
    c.fillRect(0, 0, 480, 640)
    const g2 = c.createLinearGradient(0, 0, 480, 260)
    g2.addColorStop(0, '#86a9a5')
    g2.addColorStop(1, '#e8c893')
    c.fillStyle = g2
    c.fillRect(24, 24, 432, 236)
    c.fillStyle = '#f7f3e8'
    c.beginPath()
    c.moveTo(90, 260)
    c.lineTo(240, 92)
    c.lineTo(390, 260)
    c.fill()
    c.fillStyle = '#333'
    c.textAlign = 'center'
    c.font = '700 44px "Helvetica Neue", sans-serif'
    c.fillText(`${today.getFullYear()} . ${today.getMonth() + 1}`, 240, 320)
    c.font = '24px "Helvetica Neue", sans-serif'
    const first = new Date(today.getFullYear(), today.getMonth(), 1).getDay()
    const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
    for (let d = 1; d <= days; d++) {
      const k = first + d - 1, x = 54 + (k % 7) * 62, y = 376 + Math.floor(k / 7) * 46
      if (d === today.getDate()) {
        c.fillStyle = '#d9694a'
        c.beginPath()
        c.arc(x, y - 8, 20, 0, 7)
        c.fill()
        c.fillStyle = '#fff'
      } else c.fillStyle = k % 7 === 0 ? '#c4523b' : '#444'
      c.fillText(String(d), x, y)
    }
  }), .42, 1.46, z1 - .004, .27, .36, .004, 0, Math.PI)
}

function wallClock(g: T.Group) {
  const x = .42, y = 1.96, z = z1 - .02
  const rim = wood(0x9a6d45), face = paint(0xf4f0e4, .6), ink = paint(0x2a2826, .5)
  mesh(g, new T.CylinderGeometry(.145, .145, .03, 56), rim, x, y, z, Math.PI / 2)
  mesh(g, new T.CylinderGeometry(.132, .132, .004, 56), face, x, y, z - .0155, Math.PI / 2)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    box(g, ink, x - Math.sin(a) * .112, y + Math.cos(a) * .112, z - .0185, i % 3 ? .004 : .007, i % 3 ? .012 : .022, .002, 0, 0, a)
  }
  const hands = [[.066, .009], [.1, .006], [.108, .0025]].map(([l, w], i) => {
    const hand = new T.Group()
    hand.userData.dynamic = true
    hand.position.set(x, y, z - .021 - i * .002)
    box(hand, i === 2 ? paint(0xc4523b, .5) : ink, 0, l / 2 - .012, 0, w, l, .0015)
    g.add(hand)
    return hand
  })
  return () => {
    const now = hour.now()
    const s = now.getSeconds(), m = now.getMinutes() + s / 60, h = now.getHours() + m / 60
    ;[h / 12, m / 60, s / 60].forEach((t, i) => hands[i].userData.live?.rotation.set(0, 0, t * Math.PI * 2))
  }
}

// 電気料金の封筒とピザ屋のチラシ。upright なら縦に持った形にする
function letters(g: T.Object3D, upright: boolean) {
  const bill = label(460, 240, c => {
    c.fillStyle = '#f4f2ec'
    c.fillRect(0, 0, 460, 240)
    c.fillStyle = '#2f6f9e'
    c.fillRect(0, 0, 460, 34)
    c.fillStyle = '#e6e3da'
    c.fillRect(40, 90, 230, 80)
    c.fillStyle = '#2b2622'
    c.font = '600 30px "Hiragino Sans", sans-serif'
    c.fillText('電気ご使用量のお知らせ', 30, 76)
    c.font = '24px "Hiragino Sans", sans-serif'
    c.fillText('メゾン純情 402 様', 56, 140)
  })
  const flyer = label(300, 420, c => {
    c.fillStyle = '#fff8e6'
    c.fillRect(0, 0, 300, 420)
    c.fillStyle = '#ffe48a'
    c.fillRect(0, 0, 300, 170)
    c.fillStyle = '#c2271d'
    c.textAlign = 'center'
    c.font = '900 52px "Hiragino Mincho ProN", serif'
    c.fillText('ピザ・マルコ', 150, 80)
    c.beginPath()
    c.roundRect(50, 108, 200, 44, 22)
    c.fill()
    c.fillStyle = '#fff'
    c.font = '800 30px "Hiragino Sans", sans-serif'
    c.fillText('2枚目 半額!', 150, 141)
    const pie = c.createRadialGradient(150, 270, 10, 150, 270, 80)
    pie.addColorStop(0, '#f3c75a')
    pie.addColorStop(.75, '#e0a648')
    pie.addColorStop(1, '#b8722c')
    c.fillStyle = pie
    c.beginPath()
    c.arc(150, 270, 80, 0, 7)
    c.fill()
    c.fillStyle = '#9b2b1c'
    for (const [a, b] of [[120, 250], [180, 240], [165, 300], [125, 295]]) {
      c.beginPath()
      c.arc(a, b, 13, 0, 7)
      c.fill()
    }
  })
  bill.side = flyer.side = T.DoubleSide
  // 平らに置いた形で作り、縦に持つときは全体を起こす
  const s = new T.Group()
  g.add(s)
  if (upright) s.rotation.set(Math.PI / 2, 0, Math.PI / 2)
  if (upright) s.position.set(0, -.06, 0)
  mesh(s, new T.PlaneGeometry(.21, .297), flyer, .02, .0012, -.01, -Math.PI / 2, 0, -.08)
  mesh(s, new T.PlaneGeometry(.235, .12), bill, 0, .0024, .03, -Math.PI / 2, 0, .05)
}

export function furnish(g: T.Group) {
  const blanket = bed(g)
  const shelf = bookshelf(g)
  fairyLights(g)
  const { oranges, letters } = lowTable(g)
  walls(g)
  pot(g, 2.66, 0, 1.78, .16, .3, 0xd6cfc1)
  monstera(g, 2.66, .26, 1.78, .8, 31)
  block(2.66, 1.78, .34, .34)
  return { clock: wallClock(g), oranges, letters, blanket, ...shelf }
}

import * as T from 'three'
import { max, smoothstep, texture, uv, vec2 } from 'three/tsl'
import { air } from './weather'
import { live } from './state'
import { ball, block, box, glow, label, mesh, moving, paint, random, rod, slab, tube, turned, type Layer } from './parts'
import { drape } from './cloth'
import { fabric, plaster, terrazzo, wood } from './finishes'
import { door, elevator, hall, hallLamps, room, units, type UnitName } from './layout'
import { blades, bush, pot } from './plants'

const { x0, x1, z0, z1, h } = hall
const cx = (x0 + x1) / 2, mid = (z0 + z1) / 2, long = z1 - z0
export const steel = paint(0xb9bab8, .3, .9), dark = paint(0x26272a, .42, .5)
export const west = 1, east = -1

// 扉のある壁。s は部屋の中へ向かう向き
export const face = (s: number) => s === west ? x0 : x1

function shell(g: T.Group) {
  const floor = box(g, terrazzo(), cx, -.05, mid, x1 - x0 + .02, .1, long)
  floor.userData.aligned = true
  const upper = plaster(0xe9e5db), lower = plaster(0x8f9c93), white = plaster(0xf2f0ea)
  const trim = wood(0x8a6b4e, .42), skirt = paint(0x4b4c4b, .6, 0)
  box(g, white, cx, h + .05, mid, x1 - x0 + .1, .1, long + .1)
  const panel = (s: number, a: number, b: number) => {
    const x = face(s), z = (a + b) / 2, w = b - a
    box(g, upper, x - s * .01, (h + 1) / 2, z, .02, h - 1, w)
    box(g, lower, x - s * .01, .5, z, .02, 1, w)
  }
  // 腰見切りと巾木は扉の枠で途切れる
  const lining = (s: number, gaps: [number, number][]) => {
    let from = z0
    for (const [at, half] of [...gaps, [z1 + 1, 1]]) {
      const to = at - half, x = face(s), z = (from + to) / 2
      if (to - from > .01) {
        box(g, trim, x + s * .006, 1.0, z, .016, .05, to - from)
        box(g, skirt, x + s * .005, .045, z, .01, .09, to - from)
      }
      from = at + half
    }
  }
  const half = door.w / 2 + .044
  lining(west, [[-2.45, half], [1.9, half], [4.1, half]])
  lining(east, [[-4, half], [-2.6, .354], [door.z, half], [1.15, .354], [4, half]])
  const pierced = (s: number, holes: number[]) => {
    let from = z0
    for (const z of holes) {
      panel(s, from, z - door.w / 2)
      box(g, upper, face(s) - s * .01, (h + door.h) / 2, z, .02, h - door.h, door.w)
      from = z + door.w / 2
    }
    panel(s, from, z1)
  }
  pierced(west, [units.washitsu.door.z, units.darkroom.door.z])
  pierced(east, [units.atelier.door.z, door.z])
  box(g, upper, cx, h / 2, z0 - .05, x1 - x0, h, .1)
  box(g, skirt, cx, .045, z0 + .005, x1 - x0, .09, .01)
  // 突き当たりの壁はエレベーターの戸口で切れる
  const { x: lx, w: lw, top: lt } = elevator
  for (const [a, b] of [[x0, lx - lw / 2], [lx + lw / 2, x1]]) {
    box(g, upper, (a + b) / 2, h / 2, z1 + .05, b - a, h, .1)
    box(g, skirt, (a + b) / 2, .045, z1 - .005, b - a, .09, .01)
  }
  box(g, upper, lx, (lt + h) / 2, z1 + .05, lw, h - lt, .1)
  // 手すり
  const rail = wood(0xa07a55, .36)
  for (const [a, b] of [[-1.65, 1.1], [2.7, 3.25]]) {
    rod(g, rail, x0 + .07, .86, a, x0 + .07, .86, b, .017, 16)
    for (const z of [a, b]) ball(g, rail, x0 + .07, .86, z, .017)
    for (let z = a + .12; z < b; z += .62) {
      rod(g, steel, x0, .82, z, x0 + .07, .845, z, .006, 10)
      mesh(g, new T.CylinderGeometry(.021, .021, .005, 20), steel, x0 + .003, .82, z, 0, 0, Math.PI / 2)
    }
  }
}

function ceiling(g: T.Group) {
  const ring = paint(0xf0eee8, .45, 0), lens = glow(0xfff0da, 9, 'lens')
  // 突き当たりの一灯だけは 3 階で接触が悪いので、別の材質で明滅させる
  hallLamps.forEach(({ x, z }, i) => {
    turned(g, ring, x, h - .004, z, [[.072, .004], [.092, 0], [.095, .004]], 48)
    mesh(g, new T.CircleGeometry(.07, 40), i ? lens : glow(0xfff0da, 9, 'flicker'), x, h - .0025, z, Math.PI / 2)
  })
  for (const z of [-3, 1]) {
    turned(g, ring, cx + .28, h - .042, z, [[0, 0], [.032, 0], [.036, .014], [.052, .02], [.055, .042]], 36)
    box(g, glow(0xff4a35, 1.6, 'hall'), cx + .28 + .03, h - .03, z, .003, .004, .004)
  }
  for (const z of [-1, 3]) {
    turned(g, steel, cx - .3, h - .03, z, [[0, 0], [.012, 0], [.012, .012], [.03, .024], [.034, .03]], 28)
  }
  // 点検口
  box(g, paint(0xd8d6cf, .5, .2), cx, h - .002, 3.4, .46, .005, .46)
  box(g, plaster(0xf2f0ea), cx, h - .0035, 3.4, .44, .005, .44)
}

export function plate(g: T.Object3D, x: number, y: number, z: number, number: string, s: number) {
  const m = label(256, 160, c => {
    c.fillStyle = '#d9d6cd'
    c.fillRect(0, 0, 256, 160)
    c.fillStyle = '#2b2c2d'
    c.textAlign = 'center'
    c.font = '600 96px "Helvetica Neue", sans-serif'
    c.fillText(number, 128, 113)
  })
  m.roughness = .35
  m.metalness = .5
  slab(g, steel, x, y, z, .008, .082, .128, .003)
  mesh(g, new T.PlaneGeometry(.12, .074), m, x + s * .0045, y, z, 0, s * Math.PI / 2)
}

export function intercom(g: T.Object3D, x: number, y: number, z: number, s: number) {
  slab(g, paint(0xc9c9c5, .35, .5), x + s * .012, y, z, .024, .155, .098, .006)
  box(g, paint(0x111214, .12, .1), x + s * .025, y + .035, z, .003, .05, .066)
  ball(g, paint(0x1c2733, .05, .4), x + s * .0265, y + .035, z, .004, .011, .011)
  mesh(g, new T.CylinderGeometry(.0155, .0155, .006, 28), steel, x + s * .026, y - .042, z, 0, 0, Math.PI / 2)
  for (let i = 0; i < 5; i++) box(g, dark, x + s * .0245, y - .002 - i * .0045, z, .002, .0016, .034)
}

// 取っ手側を d で表す。両面とも同じ金物を付ける
export function hardware(g: T.Object3D, x: number, z: number, s: number) {
  slab(g, steel, x + s * .004, 1.06, z, .008, .3, .052, .003)
  rod(g, steel, x, 1.0, z, x + s * .052, 1.0, z, .0085, 16)
  // hold を渡すと、取っ手だけをその組に入れて回せるようにする
  return (d: number, hold?: T.Object3D) => {
    const y = hold ? 0 : 1, at = hold ? 0 : z
    tube(hold ?? g, steel, [[x + s * .05, y, at], [x + s * .055, y, at + d * .02], [x + s * .055, y, at + d * .125]], .0088, 12, 16)
    mesh(g, new T.CylinderGeometry(.0165, .018, .012, 28), steel, x + s * .012, 1.14, z, 0, 0, Math.PI / 2)
    box(g, dark, x + s * .0185, 1.14, z, .002, .013, .0025)
  }
}

function frame(g: T.Object3D, s: number, z: number, w: number, top: number, color: T.Material) {
  const x = face(s)
  for (const e of [-1, 1]) slab(g, color, x + s * .012, top / 2, z + e * (w / 2 + .022), .036, top + .044, .044, .003)
  slab(g, color, x + s * .012, top + .022, z, .036, .044, w + .088, .003)
}

export const edge = paint(0x3a3937, .4, .45)

// 表札とインターホン。枠はどの階も同じなので別に作る
export function porch(g: T.Object3D, s: number, z: number, number: string, hinge: number) {
  plate(g, face(s) + s * .004, 1.62, z - hinge * .62, number, s)
  intercom(g, face(s), 1.34, z - hinge * .62, s)
}

function opening(g: T.Group, name: UnitName) {
  const { x, z, w, h: top, s } = units[name].door, t = .07, at = x - s * t / 2
  for (const e of [-1, 1]) box(g, edge, at, top / 2, z + e * (w / 2 - .004), t, top, .012)
  box(g, edge, at, top - .004, z, t, .012, w)
  box(g, steel, at, .002, z, t + .02, .012, w)
}

// 部屋側へ開く扉。廊下側と部屋側で別々の材質になるので半分ずつ作る
export function portal(name: UnitName, side: 'hall' | 'own') {
  const { x, z, w: wide, h: tall, s, hinge } = units[name].door, g = new T.Group(), out = side === 'hall' ? s : -s
  g.userData.dynamic = true
  g.position.set(x - s * .14, 0, z + hinge * (wide / 2 - .006))
  const w = wide - .014, top = tall - .014, mid = -hinge * (w / 2 + .002), f = s * .02 + out * .02
  box(g, side === 'hall' ? wood(0x5d4a3c, .45) : wood({ atelier: 0xc9c2b2, washitsu: 0x7d5f43, darkroom: 0x3b3a3c, bath: 0 }[name], .5), s * .02 + out * .01, top / 2 + .008, mid, .02, top, w)
  for (const dz of [-.22, .22]) box(g, edge, f + out * .0004, 1.05, mid + dz, .0015, 1.8, .004)
  hardware(g, f, mid - hinge * .37, out)(hinge)
  mesh(g, new T.CylinderGeometry(.0085, .0085, .005, 20), steel, f + out * .001, 1.5, mid, 0, 0, Math.PI / 2)
  slab(g, steel, f + out * .001, .78, mid, .006, .05, .27, .002)
  if (side === 'hall') box(g, dark, f + out * .0042, .787, mid, .001, .004, .24)
  for (const y of [.25, 1.0, 1.78]) rod(g, steel, 0, y - .05, 0, 0, y + .05, 0, .0085, 14)
  return g
}

// 閉まったままの玄関扉。under は扉の下から漏れる明かり
export function leaf(g: T.Object3D, s: number, z: number, hinge: number, under = 5, layer?: Layer) {
  const x = face(s), body = wood(0x5d4a3c, .45)
  slab(g, body, x + s * .002, door.h / 2, z, .022, door.h - .016, door.w - .01, .003)
  box(g, steel, x + s * .003, .008, z, .05, .012, door.w)
  for (const dz of [-.22, .22]) box(g, edge, x + s * .0135, 1.05, z + dz, .0015, 1.8, .004)
  hardware(g, x + s * .013, z - hinge * .37, s)(hinge)
  mesh(g, new T.CylinderGeometry(.0085, .0085, .005, 20), steel, x + s * .014, 1.5, z, 0, 0, Math.PI / 2)
  slab(g, steel, x + s * .014, .78, z, .006, .05, .27, .002)
  box(g, dark, x + s * .0172, .787, z, .001, .004, .24)
  if (under) box(g, glow(0xffc98a, under, layer ?? (under === 5 ? 'stir' : 'hall')), x + s * .0145, .0185, z, .003, .007, door.w - .05)
}

function meters(g: T.Group, s: number, z: number) {
  const x = face(s), skin = paint(0x9ba09c, .45, .25), edge = paint(0x7f8480, .5, .3)
  frame(g, s, z, .62, 1.94, edge)
  slab(g, skin, x + s * .004, .97, z, .02, 1.92, .61, .002)
  for (const y of [.2, 1.66]) for (let i = 0; i < 9; i++) box(g, edge, x + s * .015, y + i * .018, z, .006, .006, .4, 0, 0, s * .5)
  slab(g, steel, x + s * .016, .98, z - .24, .008, .075, .032, .002)
  mesh(g, new T.PlaneGeometry(.2, .05), label(400, 100, c => {
    c.fillStyle = '#9ba09c'
    c.fillRect(0, 0, 400, 100)
    c.fillStyle = '#33383a'
    c.font = '44px "Hiragino Sans", sans-serif'
    c.textAlign = 'center'
    c.fillText('電気・ガスメーター', 200, 66)
  }), x + s * .0145, 1.42, z, 0, s * Math.PI / 2)
}

// 乗り場の枠と案内。扉と表示灯は lift.ts で動かす
function lift(g: T.Group) {
  const z = z1, { x, w, top } = elevator
  const jamb = paint(0x8d8b86, .3, .9)
  for (const e of [-1, 1]) slab(g, jamb, x + e * (w / 2 + .05), top / 2, z - .02, .1, top, .06, .004)
  slab(g, jamb, x, top + .06, z - .02, w + .2, .12, .06, .004)
  for (const e of [-1, 1]) box(g, jamb, x + e * (w / 2 + .003), top / 2, z + .065, .006, top, .07)
  box(g, jamb, x, top - .003, z + .065, w, .006, .07)
  box(g, steel, x, .006, z - .05, w, .01, .08)
  box(g, steel, x, .003, z + .05, w, .006, .1)
  mesh(g, new T.PlaneGeometry(.2, .075), label(512, 192, c => {
    c.fillStyle = '#0b0b0c'
    c.fillRect(0, 0, 512, 192)
  }), x, top + .06, z - .0505, 0, Math.PI)
  const bx = x1 - .13
  slab(g, jamb, bx, 1.08, z - .006, .085, .22, .012, .003)
  for (const y of [1.12, 1.05]) {
    mesh(g, new T.CylinderGeometry(.018, .018, .008, 32), steel, bx, y, z - .014, Math.PI / 2)
    mesh(g, new T.TorusGeometry(.0185, .0018, 8, 36), dark, bx, y, z - .018)
  }
  mesh(g, new T.PlaneGeometry(.15, .21), label(300, 420, c => {
    c.fillStyle = '#f6f4ee'
    c.fillRect(0, 0, 300, 420)
    c.fillStyle = '#c23b2e'
    c.fillRect(0, 0, 300, 74)
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.font = '700 32px "Hiragino Sans", sans-serif'
    c.fillText('地震・火災時', 150, 50)
    c.fillStyle = '#333'
    c.font = '26px "Hiragino Sans", sans-serif'
    ;['エレベーターは', '使用せず', '階段で避難して', 'ください'].forEach((t, i) => c.fillText(t, 150, 136 + i * 50))
    c.font = '18px "Hiragino Sans", sans-serif'
    c.fillText('管理組合', 150, 384)
  }), bx, 1.5, z - .001, 0, Math.PI)
}

function stairs(g: T.Group) {
  const z = 4.1, s = west, x = face(s), skin = paint(0xa8aca8, .42, .25), edge = paint(0x6c716e, .45, .35)
  frame(g, s, z, .86, 2.02, edge)
  slab(g, skin, x + s * .004, 1.01, z, .022, 2.0, .85, .002)
  box(g, paint(0x39464a, .08, .4), x + s * .016, 1.5, z + .2, .002, .5, .14)
  hardware(g, x + s * .015, z - .36, s)(1)
  // 誘導灯
  const sign = label(600, 220, c => {
    c.fillStyle = '#12945a'
    c.fillRect(0, 0, 600, 220)
    c.fillStyle = '#f4fff8'
    c.fillRect(372, 34, 100, 152)
    c.fillStyle = '#12945a'
    c.fillRect(386, 48, 72, 138)
    c.strokeStyle = c.fillStyle = '#f4fff8'
    c.lineCap = c.lineJoin = 'round'
    c.beginPath()
    c.arc(336, 54, 15, 0, 7)
    c.fill()
    c.lineWidth = 19
    for (const p of [[[322, 80], [300, 124]], [[300, 124], [332, 148], [318, 184]], [[300, 124], [268, 146], [236, 140]]]) {
      c.beginPath()
      p.forEach(([a, b], i) => i ? c.lineTo(a, b) : c.moveTo(a, b))
      c.stroke()
    }
    c.lineWidth = 13
    for (const p of [[[322, 84], [352, 106], [376, 94]], [[318, 84], [286, 88], [268, 112]]]) {
      c.beginPath()
      p.forEach(([a, b], i) => i ? c.lineTo(a, b) : c.moveTo(a, b))
      c.stroke()
    }
    c.font = '700 54px "Hiragino Sans", sans-serif'
    c.fillText('非常口', 46, 106)
    c.font = '600 34px "Helvetica Neue", sans-serif'
    c.fillText('EXIT', 84, 160)
  }, 2.1)
  slab(g, paint(0xe6e5e0, .5, 0), cx, h - .13, 3.0, .5, .2, .04, .006)
  rod(g, steel, cx, h, 3.0, cx, h - .04, 3.0, .01)
  for (const d of [-1, 1]) mesh(g, new T.PlaneGeometry(.47, .172), sign, cx, h - .13, 3.0 + d * .0205, 0, d > 0 ? 0 : Math.PI)
}

// 呼びボタンの上の大きな階数表示
export function floorMark(g: T.Object3D, floor: number) {
  const x = x1 - .13
  slab(g, paint(0x8d8b86, .3, .9), x, 1.86, z1 - .006, .2, .15, .012, .004)
  mesh(g, new T.PlaneGeometry(.186, .136), label(372, 272, c => {
    c.fillStyle = '#2b2d30'
    c.fillRect(0, 0, 372, 272)
    c.fillStyle = '#f2efe6'
    c.textAlign = 'center'
    c.font = '700 200px "Helvetica Neue", sans-serif'
    c.fillText(String(floor), 150, 210)
    c.font = '700 110px "Helvetica Neue", sans-serif'
    c.fillText('F', 290, 210)
  }), x, 1.86, z1 - .0125, 0, Math.PI)
}

export function stairSign(g: T.Object3D, floor: number) {
  const s = west, x = face(s)
  mesh(g, new T.PlaneGeometry(.26, .1), label(520, 200, c => {
    c.fillStyle = '#a8aca8'
    c.fillRect(0, 0, 520, 200)
    c.fillStyle = '#2c3133'
    c.textAlign = 'center'
    c.font = '600 84px "Hiragino Sans", sans-serif'
    c.fillText('階 段', 260, 104)
    c.font = '40px "Helvetica Neue", sans-serif'
    c.fillText(`STAIRS  ${floor}F`, 260, 166)
  }), x + s * .0155, 1.62, 4.1 - .12, 0, s * Math.PI / 2)
}

// 窓の絵を夜には暗くして、夜の絵の灯りを重ねる
export function nightfall(m: T.MeshStandardMaterial, draw: (c: CanvasRenderingContext2D) => void, gain = 1) {
  const day = m.map!, img = day.image as HTMLCanvasElement
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const c = canvas.getContext('2d')!
  c.fillStyle = '#000'
  c.fillRect(0, 0, canvas.width, canvas.height)
  draw(c)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  m.userData.dusk = map
  m.userData.duskGain = gain
  m.userData.dress = (n: any) => {
    n.colorNode = texture(day, uv()).rgb.mul(live.night.mul(-.94).add(1))
  }
}

// 雨の日のガラスに付く水滴と、筋になって流れ落ちる水。air.rain に合わせて浮かぶ
let wetGlass: T.MeshStandardMaterial | null = null
export function rainOn(g: T.Object3D, x: number, y: number, z: number, w: number, tall: number, yaw = 0) {
  if (!wetGlass) {
    const sheet = (seed: number, draw: (c: CanvasRenderingContext2D, rand: () => number) => void) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 512
      const c = canvas.getContext('2d')!
      draw(c, random(seed))
      const map = new T.CanvasTexture(canvas)
      map.wrapS = map.wrapT = T.RepeatWrapping
      return map
    }
    const beads = sheet(17, (c, rand) => {
      for (let i = 0; i < 900; i++) {
        const x = rand() * 512, y = rand() * 512, r = .8 + rand() ** 3 * 5
        c.fillStyle = `rgba(255,255,255,${.25 + rand() * .35})`
        c.beginPath()
        c.ellipse(x, y, r, r * 1.15, 0, 0, 7)
        c.fill()
        c.fillStyle = 'rgba(255,255,255,.9)'
        c.fillRect(x - r * .4, y - r * .5, Math.max(1, r * .35), Math.max(1, r * .35))
      }
    })
    const runs = sheet(29, (c, rand) => {
      c.lineCap = 'round'
      for (let i = 0; i < 46; i++) {
        let x = rand() * 512, y = rand() * 512
        const len = 80 + rand() * 260
        c.strokeStyle = `rgba(255,255,255,${.3 + rand() * .3})`
        c.lineWidth = .8 + rand() * 1.8
        c.beginPath()
        c.moveTo(x, y)
        for (let k = 0; k < len; k += 8) {
          x += (rand() - .5) * 2.4
          y += 8
          c.lineTo(x, y)
        }
        c.stroke()
        c.fillStyle = 'rgba(255,255,255,.75)'
        c.beginPath()
        c.ellipse(x, y, c.lineWidth * 1.4, c.lineWidth * 1.9, 0, 0, 7)
        c.fill()
      }
    })
    wetGlass = new T.MeshStandardMaterial({ color: 0x8f9aa1, roughness: .08, transparent: true, depthWrite: false })
    wetGlass.userData.dress = (n: any) => {
      const st: any = uv()
      const still: any = texture(beads, st.mul(vec2(2.2, 2.2))).a
      const flow: any = texture(runs, st.mul(vec2(1.6, 1)).add(vec2(0, air.clock.mul(.07)))).a
      const late: any = texture(runs, st.mul(vec2(2.3, 1.4)).add(vec2(.37, air.clock.mul(.11)))).a
      n.opacityNode = max(still, max(flow, late.mul(.7))).mul(smoothstep(.04, .5, air.rain)).mul(.8)
    }
  }
  const sheet = new T.PlaneGeometry(w, tall)
  const uvs = sheet.attributes.uv
  for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * w, uvs.getY(i) * tall)
  return mesh(g, sheet, wetGlass, x, y, z, 0, yaw)
}

function window(g: T.Group) {
  const z = z0, w = .96, y = 1.42, tall = 1.16, alu = paint(0x8b8a86, .38, .7)
  const pane = label(512, 620, c => {
    const rand = random(51), sky = c.createLinearGradient(0, 0, 0, 620)
    sky.addColorStop(0, '#f6e4d2')
    sky.addColorStop(.55, '#f1c9a4')
    sky.addColorStop(1, '#b3937c')
    c.fillStyle = sky
    c.fillRect(0, 0, 512, 620)
    // 型板ガラス越しの隣の建物
    c.filter = 'blur(22px)'
    c.fillStyle = '#8d7768'
    c.fillRect(-20, 380, 250, 300)
    c.fillStyle = '#a3846e'
    c.fillRect(290, 300, 260, 400)
    c.filter = 'none'
    for (let i = 0; i < 26000; i++) {
      c.fillStyle = `rgba(${rand() < .5 ? '70,50,40' : '255,250,240'},${rand() * .075})`
      c.beginPath()
      c.ellipse(rand() * 512, rand() * 620, 2 + rand() * 5, 2 + rand() * 5, 0, 0, 7)
      c.fill()
    }
    c.strokeStyle = 'rgba(60,55,50,.5)'
    c.lineWidth = 1.6
    for (let i = -620; i < 1140; i += 34) for (const s of [-1, 1]) {
      c.beginPath()
      c.moveTo(i, 0)
      c.lineTo(i + s * 620, 620)
      c.stroke()
    }
  }, 2.3)
  pane.roughness = .3
  pane.userData = { layer: 'pane', soft: 3 }
  // 夜は隣の建物の窓あかりが型板ガラスににじむ
  nightfall(pane, c => {
    c.filter = 'blur(28px)'
    c.fillStyle = 'rgba(255,190,110,.75)'
    c.fillRect(60, 420, 110, 90)
    c.fillStyle = 'rgba(170,200,255,.4)'
    c.fillRect(340, 360, 120, 70)
    c.fillStyle = 'rgba(40,50,80,.6)'
    c.fillRect(0, 0, 512, 300)
  }, 1.1)
  mesh(g, new T.PlaneGeometry(w, tall), pane, cx, y, z + .004)
  rainOn(g, cx, y, z + .008, w, tall)
  for (const e of [-1, 1]) slab(g, alu, cx + e * (w / 2 + .015), y, z + .012, .04, tall + .07, .04, .003)
  for (const e of [-1, 1]) slab(g, alu, cx, y + e * (tall / 2 + .015), z + .012, w + .07, .04, .04, .003)
  slab(g, alu, cx, y, z + .01, .034, tall, .026, .003)
  slab(g, wood(0x8a6b4e, .42), cx, y - tall / 2 - .05, z + .05, w + .16, .026, .13, .005)
  pot(g, cx + .33, y - tall / 2 - .037, z + .06, .04, .07, 0xd9d2c3)
  blades(g, cx + .33, y - tall / 2 + .02, z + .06, .16, 27)
}

export function shoe(g: T.Object3D, x: number, z: number, yaw: number, upper: T.Material, sole: T.Material, side: number) {
  const s = new T.Group()
  s.position.set(x, .004, z)
  s.rotation.y = yaw
  g.add(s)
  const body = new T.SphereGeometry(1, 30, 22), p = body.attributes.position
  const shape = (i: number, lift: number) => {
    const t = p.getZ(i), toe = Math.max(0, t), heel = Math.max(0, -t)
    const w = .043 * (1 - .12 * toe ** 3 - .2 * heel ** 2) * Math.sign(p.getX(i)) * Math.abs(p.getX(i)) ** .75
    return [w + side * .008 * toe, lift, t * .138] as const
  }
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i), rise = t < -.1 ? .078 : .078 - .05 * Math.min(1, (t + .1) / .75) ** .8
    const [a, , c] = shape(i, 0)
    p.setXYZ(i, a, .02 + Math.max(0, p.getY(i)) ** .7 * rise, c)
  }
  body.computeVertexNormals()
  mesh(s, body, upper)
  const base = new T.CylinderGeometry(1, 1, 1, 36), q = base.attributes.position
  for (let i = 0; i < q.count; i++) {
    const t = q.getZ(i), w = .049 * (1 - .1 * Math.max(0, t) ** 3 - .2 * Math.max(0, -t) ** 2)
    q.setXYZ(i, Math.sign(q.getX(i)) * Math.abs(q.getX(i)) ** .75 * w + side * .008 * Math.max(0, t), (q.getY(i) + .5) * .025, t * .147)
  }
  base.computeVertexNormals()
  mesh(s, base, sole)
  // 履き口と靴紐
  const mouth = mesh(s, new T.SphereGeometry(1, 20, 10), paint(0x1d1c1b, .95, 0), 0, .088, -.062)
  mouth.scale.set(.026, .014, .05)
  for (let i = 0; i < 4; i++) rod(s, sole, -.018, .083 - i * .0088, .006 + i * .017, .018, .083 - i * .0088, .006 + i * .017, .0022, 6)
}

// 傘立て。[向き, 傾き, 色] ごとに一本挿す
export function doormat(g: T.Object3D, x: number, z: number, color: number, yaw: number, text?: string, ink = '#2c241c', ground = '#6f5b44') {
  const rand = random(Math.round(x * 100 + z * 7))
  const b = new T.Group()
  b.position.set(x, .0035, z)
  b.rotation.y = yaw
  g.add(b)
  slab(b, fabric(color, .03, 1.6), 0, 0, 0, .42, .007, .68, .003)
  if (!text) return
  const m = label(680, 420, c => {
    c.fillStyle = ground
    c.fillRect(0, 0, 680, 420)
    c.strokeStyle = c.fillStyle = ink
    c.lineWidth = 12
    c.strokeRect(30, 30, 620, 360)
    c.textAlign = 'center'
    c.font = '700 120px "Hiragino Mincho ProN", serif'
    c.fillText(text, 340, 252)
    for (let i = 0; i < 24000; i++) {
      c.fillStyle = `rgba(${rand() < .5 ? '20,14,8' : '210,180,140'},${rand() * .3})`
      c.fillRect(rand() * 680, rand() * 420, 1.6, 5)
    }
  })
  m.roughness = .97
  mesh(b, new T.PlaneGeometry(.66, .4), m, 0, .0042, 0, -Math.PI / 2, 0, -Math.PI / 2)
}

export function umbrellas(g: T.Object3D, ux: number, uz: number, list: number[][]) {
  const stand = turned(g, paint(0x35383a, .45, .4), ux, 0, uz, [[0, .006], [.1, .006], [.105, 0], [.108, .42], [.104, .42], [.1, .012], [0, .012]], 40)
  stand.material = paint(0x3d4143, .4, .5)
  for (const [a, lean, color] of list) {
    const u = new T.Group()
    u.position.set(ux, .02, uz)
    u.rotation.set(lean * Math.cos(a), 0, lean * Math.sin(a))
    g.add(u)
    const folds = new T.CylinderGeometry(.026, .009, .56, 28, 10), p = folds.attributes.position
    for (let i = 0; i < p.count; i++) {
      const an = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + .2 * Math.sin(an * 8 + p.getY(i) * 5)
      p.setX(i, p.getX(i) * k)
      p.setZ(i, p.getZ(i) * k)
    }
    folds.computeVertexNormals()
    mesh(u, folds, paint(color, .7, 0), 0, .4)
    rod(u, steel, 0, .02, 0, 0, .76, 0, .004)
    tube(u, color === 0xd8d8d2 ? paint(0xe9e7e0, .4, 0) : wood(0x6d4a30, .4), [[0, .7, 0], [0, .8, 0], [.012, .845, 0], [.04, .85, 0], [.058, .825, 0], [.058, .795, 0]], .0085, 12, 24)
  }
  return block(ux, uz, .22, .22)
}

const board = { x: x0, z: -.2 }

// 掲示板に貼り紙を一枚。dz は板の中心からのずれ
export function pin(g: T.Object3D, dz: number, y: number, w: number, tall: number, roll: number, color: string, lines: string[], big = 0) {
  const bx = board.x, bz = board.z
  const n = mesh(g, new T.PlaneGeometry(w, tall), label(Math.round(w * 1600), Math.round(tall * 1600), c => {
    const { width, height } = c.canvas
    c.fillStyle = color
    c.fillRect(0, 0, width, height)
    c.fillStyle = '#2e2c2a'
    c.textAlign = 'center'
    c.font = `700 ${width * .1 + big}px "Hiragino Sans", sans-serif`
    c.fillText(lines[0], width / 2, height * .17)
    c.textAlign = 'left'
    c.font = `${width * .058}px "Hiragino Sans", sans-serif`
    lines.slice(1).forEach((t, i) => c.fillText(t, width * .08, height * .31 + i * width * .1))
  }), bx + .0265, y, bz + dz, 0, Math.PI / 2, 0)
  n.rotateZ(roll)
  for (const e of [-1, 1]) ball(g, paint([0xc9463a, 0x3b76a8][e > 0 ? 1 : 0], .3, 0), bx + .029, y + tall / 2 - .012, bz + dz + e * w * .4, .004, .0055, .0055)
}

function life(g: T.Group, four: T.Group) {
  const rand = random(77)
  // 宅配の箱
  const carton = paint(0xb48c60, .88, 0), tape = paint(0xd9c39c, .35, 0)
  for (const [x, y, z, w, tall, d, yaw] of [[x1 - .22, 0, 2.98, .32, .24, .42, .05], [x1 - .23, .24, 2.96, .26, .15, .3, -.12]]) {
    const b = new T.Group()
    b.position.set(x, y, z)
    b.rotation.y = yaw
    four.add(b)
    slab(b, carton, 0, tall / 2, 0, w, tall, d, .004)
    box(b, tape, 0, tall + .0006, 0, .05, .001, d + .002)
    for (const e of [-1, 1]) box(b, tape, 0, tall - .03, e * (d / 2 + .0006), .05, .06, .001)
    mesh(b, new T.PlaneGeometry(.12, .08), label(360, 240, c => {
      c.fillStyle = '#fbfaf6'
      c.fillRect(0, 0, 360, 240)
      c.strokeStyle = '#333'
      c.lineWidth = 3
      c.strokeRect(8, 8, 344, 224)
      c.beginPath()
      c.moveTo(8, 80)
      c.lineTo(352, 80)
      c.stroke()
      c.fillStyle = '#222'
      c.font = '600 34px "Hiragino Sans", sans-serif'
      c.fillText('お届け先  403', 24, 56)
      for (let i = 0; i < 46; i++) c.fillRect(30 + i * 6.4, 110, rand() * 4 + 1, 96)
    }), -w / 2 - .0012, tall * .55, .04, 0, -Math.PI / 2)
  }
  const spare = [umbrellas(four, x1 - .16, -3.32, [[.4, .13, 0x27405a], [2.6, .15, 0x8a3b32], [4.4, .1, 0xd8d8d2]])]
  // 鉢植え
  pot(four, x0 + .2, 0, -3.35, .12, .24, 0x9c5f45)
  bush(four, x0 + .2, .2, -3.35, .62, 41)
  spare.push(block(x0 + .2, -3.35, .26, .26))
  // 玄関マット
  doormat(four, x1 - .28, door.z, 0x6f5b44, .03, 'おかえり')
  doormat(four, x1 - .28, 4, 0x3c4a4a, -.04)
  doormat(four, x0 + .28, 1.9, 0x7a4a3a, .02)
  // 掲示板。枠はどの階も同じで、貼り紙だけ階ごとに違う
  slab(g, paint(0x8d8b86, .35, .8), board.x + .012, 1.52, board.z, .024, .66, .98, .004)
  box(g, fabric(0x5b7466, .02, .8), board.x + .0245, 1.52, board.z, .002, .6, .92)
  pin(four, -.29, 1.55, .21, .297, .012, '#fbfaf5', ['ゴミ収集日のお知らせ', '燃えるゴミ　火・金', '資源ゴミ　　水曜日', '燃えないゴミ 第1・3土', '', '朝 8 時までに 1 階の', '集積所へお出しください。', '', '管理人室'])
  pin(four, -.02, 1.6, .21, .21, -.02, '#f7e7ae', ['エレベーター点検', '日時：20 日(日) 10 時〜12 時', 'ご不便をおかけします。', '階段をご利用ください。'])
  pin(four, .27, 1.53, .22, .31, .018, '#cfe3e8', ['高円寺 冬の音楽会', '純情商店街 特設ステージ', '入場無料・雨天決行', '', '・吹奏楽', '・沖縄三線', '・ジャズ喫茶 出張演奏', '', '主催：商店街振興組合'])
  // 消火器
  const ex = x0 + .085, ez = 2.95, red = paint(0xb8281f, .28, .05)
  slab(g, paint(0xe8e6df, .5, 0), ex, .02, ez, .19, .04, .19, .01)
  turned(g, red, ex, .04, ez, [[0, 0], [.066, 0], [.07, .008], [.07, .36], [.062, .395], [.036, .42], [.02, .43], [0, .43]], 36)
  turned(g, steel, ex, .47, ez, [[.015, 0], [.015, .03], [.02, .034], [.02, .05], [0, .05]], 20)
  for (const y of [.53, .558]) slab(g, dark, ex + .02, y, ez, .13, .007, .02, .002, 0, 0, y > .54 ? .16 : 0)
  tube(g, dark, [[ex, .5, ez + .015], [ex + .02, .5, ez + .08], [ex + .04, .4, ez + .088], [ex + .04, .22, ez + .082]], .0085, 10, 24)
  mesh(g, new T.CylinderGeometry(.0708, .0708, .16, 36, 1, true, .4, 2.4), label(400, 270, c => {
    c.fillStyle = '#f3f1ea'
    c.fillRect(0, 0, 400, 270)
    c.fillStyle = '#b8281f'
    c.textAlign = 'center'
    c.font = '700 64px "Hiragino Sans", sans-serif'
    c.fillText('消火器', 200, 86)
    c.fillStyle = '#333'
    c.font = '22px "Hiragino Sans", sans-serif'
    ;['① 安全ピンを抜く', '② ホースを火元に向ける', '③ レバーを強く握る'].forEach((t, i) => c.fillText(t, 200, 136 + i * 42))
  }), ex, .25, ez)
  block(ex, ez, .19, .19)
  // 403 号室の前に揃えた靴
  for (const d of [-1, 1]) shoe(four, x1 - .13, 3.47 + d * .052, Math.PI / 2 + d * .04, fabric(0x8c3d36, .02, .8), paint(0xe9e4d8, .7, 0), d)
  // 消火栓の赤ランプ
  ball(g, glow(0xff3a26, 2.4, 'hall'), x0 + .02, 2.04, 3.27, .022, .034, .034)
  mesh(g, new T.CylinderGeometry(.045, .05, .014, 32), steel, x0 + .006, 2.04, 3.27, 0, 0, Math.PI / 2)
  const bell = mesh(g, new T.CylinderGeometry(.05, .05, .01, 36), red, x0 + .006, 1.62, 3.27, 0, 0, Math.PI / 2)
  bell.position.y = 1.62
  mesh(g, new T.CylinderGeometry(.03, .03, .012, 32), paint(0xe9e7e0, .2, 0), x0 + .008, 1.62, 3.27, 0, 0, Math.PI / 2)
  return spare
}

// 部屋側と廊下側で光の当たり方が違うので、扉は表裏を別々に作る
export function entry(side: 'room' | 'hall') {
  const g = new T.Group(), inner = side === 'room', s = inner ? 1 : -1
  g.userData.dynamic = true
  g.position.set(door.hinge.x, 0, door.hinge.z)
  const w = door.w - .012, top = door.h - .012, z = w / 2 + .006
  const t = door.thick, x = door.hinge.x - x1, at = t / 2 - x
  const skin = inner ? wood(0x7b614b, .46) : wood(0x564538, .42), edge = paint(0x3a3937, .4, .45)
  box(g, skin, at + s * t / 4, top / 2 + .008, z, t / 2, top, w)
  const f = at + s * t / 2
  if (inner) {
    for (const y of [.56, 1.5]) for (const [dy, dz, hh, ww] of [[.31, 0, .012, .6], [-.31, 0, .012, .6], [0, .3, .632, .012], [0, -.3, .632, .012]]) {
      slab(g, wood(0x6a523e, .42), f + .003, y + dy * .98, z + dz, .012, hh, ww, .003)
    }
    // チェーンと郵便受け
    slab(g, paint(0xc9c8c2, .4, .4), f + .03, .5, z, .06, .24, .3, .006)
    slab(g, steel, f + .006, 1.34, z + .34, .012, .034, .09, .003)
    tube(g, steel, [[f + .016, 1.34, z + .31], [f + .02, 1.28, z + .3], [f + .02, 1.22, z + .315], [f + .016, 1.2, z + .34]], .0032, 6, 18)
    slab(g, paint(0xa8a7a2, .4, .6), f + .022, top - .06, z - .24, .04, .06, .2, .006)
    rod(g, steel, f + .04, top - .05, z - .24, f + .05, top - .045, z + .02, .006)
  } else {
    for (const dz of [-.22, .22]) box(g, edge, f - .0008, 1.05, z + dz, .0015, 1.8, .004)
    slab(g, steel, f - .002, .78, z, .006, .05, .27, .002)
    box(g, dark, f - .0052, .787, z, .001, .004, .24)
  }
  hardware(g, f, z + .37, s)(-1, g.userData.lever = moving(g, 0, 1, z + .37))
  mesh(g, new T.CylinderGeometry(.0085, .0085, .005, 20), steel, f + s * .001, 1.5, z, 0, 0, Math.PI / 2)
  for (const y of [.25, 1.0, 1.78]) rod(g, steel, 0, y - .05, 0, 0, y + .05, 0, .0085, 14)
  return g
}

export const neighbours = ['atelier', 'washitsu', 'darkroom'] as const
// 各階で同じ位置にある玄関。[壁, z, 蝶番, 部屋番号の下一桁]。自分の 402 は 2 番目
export const doorways = [[east, units.atelier.door.z, units.atelier.door.hinge, 1], [east, door.z, -1, 2], [east, 4, 1, 3],
  [west, units.washitsu.door.z, units.washitsu.door.hinge, 5], [west, units.darkroom.door.z, units.darkroom.door.hinge, 6]] as const
export type Neighbour = typeof neighbours[number]

export function buildHall() {
  const g = new T.Group()
  shell(g)
  ceiling(g)
  lift(g)
  stairs(g)
  // 突き当たりの窓。1 階では玄関の自動扉に替わるので隠す
  const pane = new T.Group()
  pane.userData.dynamic = true
  g.add(pane)
  window(pane)
  // 4 階だけの物。ほかの階へ行くと隠す
  const four = new T.Group()
  four.userData.dynamic = true
  g.add(four)
  for (const [s, z, , n] of doorways) if (n !== 2) frame(g, s, z, door.w, door.h, edge)
  porch(four, east, 4, '403', 1)
  leaf(four, east, 4, 1)
  stairSign(four, 4)
  floorMark(four, 4)
  const outers = {} as Record<Neighbour, T.Group>
  for (const name of neighbours) {
    const { z, s, hinge } = units[name].door
    porch(four, s, z, { atelier: '401', washitsu: '405', darkroom: '406' }[name], hinge)
    opening(g, name)
    g.add(outers[name] = portal(name, 'hall'))
  }
  meters(g, east, 1.15)
  meters(g, east, -2.6)
  porch(four, east, door.z, '402', -1)
  for (const e of [-1, 1]) slab(g, edge, x1 - .008, (door.h + .044) / 2, door.z + e * (door.w / 2 + .022), .03, door.h + .044, .044, .003)
  slab(g, edge, x1 - .008, door.h + .022, door.z, .03, .044, door.w + .088, .003)
  const spare = life(g, four)
  const outer = entry('hall')
  g.add(outer)
  // 壁
  const t = room.x0 - x1
  for (const [a, b] of [[units.atelier.z1, door.z - door.w / 2], [door.z + door.w / 2, z1]]) block(x1 + t / 2, (a + b) / 2, t, b - a)
  for (const [a, b] of [[z0, units.washitsu.z0], [units.washitsu.z1, units.darkroom.z0], [units.darkroom.z1, z1]]) block(x0 - t / 2, (a + b) / 2, t, b - a)
  const gate = block(x1 + t / 2, door.z, t, door.w)
  return { group: g, outer, outers, gate, four, spare, pane }
}

import * as T from 'three'
import { mix, mx_noise_float, normalView, normalize, positionLocal, positionWorld, smoothstep, vec3 } from 'three/tsl'
import { mesh } from './parts'

type Cave = 'fridge' | 'oven'
export type Finish = 'matte' | 'gloss' | 'dewy'
const size = 1024, cell = 16
const canvas = document.createElement('canvas')
canvas.width = canvas.height = size
const ink = canvas.getContext('2d')!
const jp = '"Hiragino Sans", sans-serif'
const places: Record<string, [number, number, number, number]> = {}
const swatches = new Map<number, number>()

function print(name: string, x: number, y: number, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  places[name] = [x, y, w, h]
  ink.save()
  ink.beginPath()
  ink.rect(x, y, w, h)
  ink.clip()
  ink.translate(x, y)
  ink.textAlign = 'center'
  ink.textBaseline = 'middle'
  draw(ink, w, h)
  ink.restore()
}
const write = (c: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, color: string, weight = 700) => {
  c.fillStyle = color
  c.font = `${weight} ${px}px ${jp}`
  c.fillText(text, x, y)
}
// 地色、帯、品名、添え書きだけの簡単な包装
// 瓶に巻く札は横に伸びるので、文字を先に細くしておく
const pack = (ground: string, band: string, text: string, color: string, px: number, note = '', noteColor = color, narrow = 1) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  c.fillStyle = ground
  c.fillRect(0, 0, w, h)
  c.fillStyle = band
  c.fillRect(0, 0, w, h * .1)
  c.fillRect(0, h * .9, w, h * .1)
  c.translate(w / 2, 0)
  c.scale(narrow, 1)
  write(c, text, 0, h * (note ? .42 : .5), px, color)
  if (note) write(c, note, 0, h * .72, px * .46, noteColor, 500)
}

print('milk', 0, 0, 200, 400, (c, w, h) => {
  c.fillStyle = '#f7f9fa'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#2f6fb3'
  c.fillRect(0, 0, w, 54)
  c.beginPath()
  c.moveTo(0, 300)
  c.bezierCurveTo(60, 250, 130, 340, w, 280)
  c.lineTo(w, h)
  c.lineTo(0, h)
  c.fill()
  write(c, '成分無調整', w / 2, 30, 24, '#fff')
  write(c, '牛乳', w / 2, 145, 80, '#24548c')
  write(c, '高円寺牧場', w / 2, 220, 26, '#24548c', 500)
  write(c, '1000ml', w / 2, 362, 30, '#fff')
})
print('cider', 200, 0, 420, 130, (c, w, h) => {
  c.fillStyle = '#2d7fc0'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#fff'
  c.fillRect(0, 8, w, 5)
  c.fillRect(0, h - 13, w, 5)
  write(c, 'サイダー', w / 2, 58, 36, '#fff')
  write(c, 'KOENJI SODA', w / 2, 98, 17, '#d4ecff')
  for (let i = 0; i < 26; i++) {
    c.globalAlpha = .5
    c.beginPath()
    c.arc((i * 71) % w, 22 + (i * 37) % 86, 2 + i % 4, 0, 7)
    c.stroke()
    c.strokeStyle = '#fff'
  }
  c.globalAlpha = 1
})
print('peach', 620, 0, 400, 130, (c, w, h) => {
  c.fillStyle = '#e0677c'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#ffd9d2'
  c.fillRect(0, 8, w, 5)
  c.fillRect(0, h - 13, w, 5)
  write(c, '白桃ソーダ', w / 2, 58, 29, '#fff')
  write(c, 'PEACH SODA', w / 2, 98, 17, '#ffe4df')
})
print('tofu', 200, 130, 260, 260, (c, w, h) => {
  c.fillStyle = '#e8f1f2'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#3c7d95'
  c.fillRect(0, 0, w, 44)
  c.fillRect(0, h - 44, w, 44)
  write(c, '絹ごし', w / 2, 92, 40, '#3c7d95')
  write(c, '豆腐', w / 2, 158, 74, '#22586c')
  write(c, '要冷蔵  300g', w / 2, h - 22, 22, '#fff', 500)
})
print('natto', 460, 130, 260, 80, pack('#f2e7c8', '#b5432f', '小粒納豆', '#8d2e1f', 40))
print('nattotop', 720, 130, 250, 250, (c, w, h) => {
  c.fillStyle = '#f2e7c8'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#b5432f'
  c.beginPath()
  c.arc(w / 2, h / 2, 92, 0, 7)
  c.fill()
  write(c, '納豆', w / 2, h / 2, 72, '#f7eed6')
})
print('memo1', 460, 210, 260, 80, (c, w, h) => {
  c.fillStyle = '#efe3b4'
  c.fillRect(0, 0, w, h)
  write(c, '肉じゃが 12/14', w / 2, h / 2, 31, '#3f4a66', 500)
})
print('memo2', 460, 290, 260, 80, (c, w, h) => {
  c.fillStyle = '#efe3b4'
  c.fillRect(0, 0, w, h)
  write(c, '枝豆 12/15', w / 2, h / 2, 34, '#3f4a66', 500)
})
print('soy', 0, 400, 340, 170, pack('#f4ead0', '#8b1f17', '濃口醤油', '#2c1710', 46, '本醸造', '#2c1710', .62))
print('ketchup', 340, 400, 340, 170, pack('#fbf3e4', '#2f7a3a', 'ケチャップ', '#c0281c', 38, '完熟トマト', '#2f7a3a', .62))
print('mayo', 680, 400, 340, 170, pack('#fdf8e2', '#c9402f', 'マヨネーズ', '#c9402f', 38, '卵黄タイプ', '#8a6a24', .62))
print('shiso', 0, 570, 340, 170, pack('#e6efcf', '#4d7a32', '青じそ', '#355c22', 58, 'ドレッシング', '#355c22', .62))
print('tea', 340, 570, 340, 170, pack('#dcebd2', '#2f6a49', '麦茶', '#6b4218', 74, '水出し 1L', '#6b4218', .62))
print('jam', 680, 570, 340, 170, pack('#fff6ee', '#a8283c', 'いちご', '#a8283c', 54, '手づくり', '#a8283c', .5))
print('marmalade', 0, 740, 340, 150, pack('#fff8e0', '#d98a1f', 'ゆず', '#b06a10', 62, 'マーマレード', '#b06a10', .42))
print('pudding', 340, 740, 340, 150, pack('#fdf3d0', '#7a4420', '焼きプリン', '#7a4420', 42, '', '', .42))
print('mug', 680, 740, 340, 150, (c, w, h) => {
  c.fillStyle = '#f3eee2'
  c.fillRect(0, 0, w, h)
  // 両側に寝ている猫
  for (const side of [.25, .75]) {
    const x = 0
    c.save()
    c.translate(w * side, 0)
    c.scale(.6, 1)
    c.fillStyle = '#4b5a6b'
    c.beginPath()
    c.ellipse(x, 98, 40, 25, 0, 0, 7)
    c.ellipse(x - 34, 84, 20, 17, 0, 0, 7)
    c.fill()
    c.beginPath()
    c.moveTo(x - 52, 76)
    c.lineTo(x - 49, 55)
    c.lineTo(x - 37, 70)
    c.moveTo(x - 33, 69)
    c.lineTo(x - 22, 54)
    c.lineTo(x - 18, 77)
    c.fill()
    c.strokeStyle = '#4b5a6b'
    c.lineWidth = 8
    c.beginPath()
    c.arc(x + 32, 92, 20, -.6, 1.7)
    c.stroke()
    c.strokeStyle = '#f3eee2'
    c.lineWidth = 2.5
    for (const e of [-43, -28]) {
      c.beginPath()
      c.arc(x + e, 83, 4, .2, 2.9)
      c.stroke()
    }
    c.restore()
  }
  c.fillStyle = '#c9603c'
  c.fillRect(0, h - 14, w, 5)
})

const round = (ground: string, text: string, color: string) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  c.fillStyle = ground
  c.fillRect(0, 0, w, h)
  c.strokeStyle = color
  c.lineWidth = 3
  c.beginPath()
  c.arc(w / 2, h / 2, w * .42, 0, 7)
  c.stroke()
  write(c, text, w / 2, h / 2, w * .2, color)
}
print('vanillalid', 0, 890, 112, 112, round('#f0e6cf', 'バニラ', '#7a5a2a'))
print('chocolid', 112, 890, 112, 112, round('#6b4026', 'チョコ', '#f3dcc0'))
print('vanilla', 224, 890, 250, 50, pack('#fbf6e8', '#d9b25a', 'VANILLA', '#8a6424', 26))
print('choco', 224, 940, 250, 50, pack('#fbf6e8', '#6b4026', 'CHOCOLATE', '#6b4026', 26))
print('gyoza', 474, 890, 170, 112, pack('#c9402f', '#f2c14e', '餃子', '#fff', 52, '羽根つき 12個'))
print('peas', 644, 890, 130, 112, (c, w, h) => {
  c.fillStyle = '#3f8a4a'
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 40; i++) {
    c.fillStyle = i % 2 ? '#8cc65a' : '#a5d873'
    c.beginPath()
    c.arc((i * 47) % w, 58 + (i * 29) % 52, 6, 0, 7)
    c.fill()
  }
  write(c, '枝豆', w / 2, 30, 36, '#fff')
})

// 小さな色見本を最下段に並べ、色だけの物もこの一枚で塗る
const spot = (hex: number) => {
  if (!swatches.has(hex)) {
    const i = swatches.size
    swatches.set(hex, i)
    ink.fillStyle = '#' + hex.toString(16).padStart(6, '0')
    ink.fillRect(i % 64 * cell, size - cell - Math.floor(i / 64) * cell, cell, cell)
  }
  const i = swatches.get(hex)!
  return [(i % 64 + .5) * cell / size, (Math.floor(i / 64) + .5) * cell / size]
}

const sheet = new T.CanvasTexture(canvas)
sheet.colorSpace = T.SRGBColorSpace
sheet.anisotropy = 8

const made = new Map<string, T.MeshStandardMaterial>()
function finish(cave: Cave | 'plain', kind: Finish) {
  const key = cave + kind
  if (!made.has(key)) {
    const m = new T.MeshStandardMaterial({ map: sheet, roughness: { matte: .72, gloss: .2, dewy: .12 }[kind] })
    if (cave !== 'plain') {
      m.emissive.set(0xffffff)
      m.emissiveMap = sheet
      m.emissiveIntensity = cave === 'fridge' ? .46 : .5
      m.userData.layer = cave
      m.userData.cave = { matte: .05, gloss: .45, dewy: .9 }[kind]
    }
    // 冷えた瓶につく水滴
    if (kind === 'dewy') m.userData.dress = (n: any) => {
      const p: any = positionLocal, wet = (k: number): any => mx_noise_float(p.mul(430).add(k))
      const bead: any = smoothstep(.34, .5, wet(0)).mul(smoothstep(-.1, .3, mx_noise_float(p.mul(70))))
      n.normalNode = normalize((normalView as any).add(vec3(wet(5), wet(9), 0).mul(bead).mul(1.3)))
    }
    made.set(key, m)
  }
  return made.get(key)!
}

// 庫内の色。dye が共通の一枚に置き換える
const tags = new Map<string, T.MeshStandardMaterial>()
export function tint(color: number, kind: Finish = 'matte') {
  const key = color + kind
  if (!tags.has(key)) {
    const m = new T.MeshStandardMaterial({ color })
    m.userData.tag = { color, kind }
    tags.set(key, m)
  }
  return tags.get(key)!
}

function place(g: T.BufferGeometry, name: string) {
  const [x, y, w, h] = places[name], uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + 1 + uv.getX(i) * (w - 2)) / size, 1 - (y + 1 + (1 - uv.getY(i)) * (h - 2)) / size)
}
const paper = new T.MeshStandardMaterial()
paper.userData.tag = { kind: 'gloss', printed: true }

export function printed(g: T.Object3D, name: string, shape: T.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  place(shape, name)
  return mesh(g, shape, paper, x, y, z, rx, ry, rz)
}
// 平たい札と、瓶に巻くラベル
export function sticker(g: T.Object3D, name: string, x: number, y: number, z: number, w: number, h: number, rx = 0, ry = Math.PI, rz = 0) {
  return printed(g, name, new T.PlaneGeometry(w, h), x, y, z, rx, ry, rz)
}
export function wrap(g: T.Object3D, name: string, x: number, y: number, z: number, r: number, h: number, turn = 0) {
  return printed(g, name, new T.CylinderGeometry(r, r, h, 64, 1, true), x, y, z, 0, turn, 0)
}

export function dye(root: T.Object3D, cave: Cave | 'plain') {
  root.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const tag = o.material.userData?.tag
    if (!tag) return
    if (!tag.printed) {
      const g = o.geometry.clone(), uv = g.attributes.uv, [u, v] = spot(tag.color)
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v)
      o.geometry = g
    }
    o.material = finish(cave, tag.kind)
  })
  sheet.needsUpdate = true
}

// 物の下に落ちる柔らかな影
const soft = new T.MeshStandardMaterial({ color: 0x000000, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
{
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(0,0,0,.62)')
  g.addColorStop(.6, 'rgba(0,0,0,.4)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  soft.map = new T.CanvasTexture(c)
}
export const shade = (g: T.Object3D, x: number, y: number, z: number, w: number, d = w) =>
  mesh(g, new T.PlaneGeometry(w, d), soft, x, y + .0008, z, -Math.PI / 2)

// 霜のついた白い内壁
export const frost = new T.MeshStandardMaterial({ color: 0xe9eff2, roughness: .85 })
frost.userData.dress = (n: any) => {
  const p: any = positionWorld, ice: any = smoothstep(-.15, .5, mx_noise_float(p.mul(38)).add(mx_noise_float(p.mul(190)).mul(.5)))
  n.colorNode = mix(vec3(.6, .67, .72), vec3(.93, .96, .98), ice)
}

import * as T from 'three'
import { box, label, mesh, paint } from './parts'
import { region } from './shapes'

const covers = [
  ['#b4452f', '#f3e3c2'], ['#2f5669', '#e9dcc0'], ['#d8c8a2', '#4a3b2a'], ['#3e3a36', '#d9c08a'], ['#7b8c5a', '#f4efdd'], ['#cf9a3d', '#33281c'],
  ['#8d5a68', '#f3e6df'], ['#e7e0cf', '#b4452f'], ['#4d6f8c', '#f2ead8'], ['#a85f3a', '#f6e7cc'], ['#274a3f', '#d9c08a'], ['#efece4', '#23303a'],
]
const titles = [
  '三维图形学', 'ROBOTICS', '高円寺散歩', 'SHADERS', '木工手帖', '光と影', '物理仿真', 'LINEAR ALGEBRA', '路地と猫', '游戏设计笔记', 'TYPOGRAPHY', '料理の基本',
  '海の見える町', 'REAL-TIME', '建築の記憶', '咖啡手记', 'MOTION CONTROL', '星の地図', '季风航路', 'OPEN WORLD', '旅の余白', '声音设计', 'EMBEDDED C++', '小さな庭',
]
const size = { w: 2048, h: 1024, columns: titles.length }
let face: T.MeshStandardMaterial

function spines() {
  return face ??= Object.assign(label(size.w, size.h, c => {
    const cw = size.w / size.columns
    covers.slice(0, 2).forEach((_, row) => titles.forEach((title, i) => {
      const [ground, ink] = covers[(i + row * 5) % covers.length]
      const x = i * cw, y = row * size.h / 2, h = size.h / 2
      c.fillStyle = ground
      c.fillRect(x, y, cw, h)
      const edge = c.createLinearGradient(x, 0, x + cw, 0)
      edge.addColorStop(0, '#0005')
      edge.addColorStop(.12, '#fff2')
      edge.addColorStop(.8, '#0000')
      edge.addColorStop(1, '#0005')
      c.fillStyle = edge
      c.fillRect(x, y, cw, h)
      c.fillStyle = ink
      const style = (i + row) % 4
      if (style === 0) for (const k of [.06, .075, .9, .915]) c.fillRect(x, y + h * k, cw, 3)
      if (style === 1) c.fillRect(x, y + h * .84, cw, h * .07)
      if (style === 2) c.fillRect(x + cw * .2, y + h * .86, cw * .6, cw * .6)
      const latin = /^[\x20-\x7e]+$/.test(title)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      if (latin) {
        c.save()
        c.translate(x + cw / 2, y + h * .45)
        c.rotate(Math.PI / 2)
        c.font = `${style % 2 ? 700 : 500} ${cw * .5}px "Helvetica Neue", Arial, sans-serif`
        c.fillText(title, 0, 0, h * .68)
        c.restore()
      } else {
        const step = Math.min(cw * .72, h * .68 / title.length)
        c.font = `${style % 2 ? 600 : 400} ${step * .88}px "Hiragino Mincho ProN", "Songti SC", serif`
        ;[...title].forEach((s, k) => c.fillText(s, x + cw / 2, y + h * .45 + (k - (title.length - 1) / 2) * step))
      }
    }))
  }), { roughness: .5 })
}

// 背表紙を faces の向き（+1: +Z, -1: -Z）に見せて立てる。x, y, z は背の下端中央
export function book(g: T.Group, id: number, x: number, y: number, z: number, t: number, h: number, d: number, faces = 1, lean = 0) {
  const column = id % titles.length, row = Math.floor(id / titles.length) % 2
  const cover = paint(covers[(column + row * 5) % covers.length][0], .55)
  const b = new T.Group()
  b.position.set(x, y, z)
  b.rotation.set(0, faces > 0 ? 0 : Math.PI, lean)
  g.add(b)
  for (const s of [-1, 1]) box(b, cover, s * (t / 2 - .001), h / 2, -d / 2, .002, h, d)
  box(b, cover, 0, h / 2, -.001, t - .002, h, .002)
  box(b, paint(0xe9e0cb, .95, 0), 0, h / 2, -d / 2 + .001, t - .004, h - .007, d - .006)
  const u = column / size.columns, v = 1 - (row + 1) / 2
  mesh(b, region(t, h, u, v, u + 1 / size.columns, v + .5), spines(), 0, h / 2, .0004)
}

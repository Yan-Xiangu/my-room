import * as T from 'three'
import { label, random } from './parts'

type Ctx = CanvasRenderingContext2D
type Motif = 'whale' | 'planet' | 'giant' | 'town' | 'moon' | 'birds' | 'tower'

// 空の異変と町並み。幅 1、高さ 1 の枠に描く
function motif(c: Ctx, name: Motif, x: number, y: number, s: number, seed = 1) {
  const rand = random(seed)
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.beginPath()
  if (name === 'whale') {
    c.moveTo(-.5, .02)
    c.bezierCurveTo(-.42, -.14, -.12, -.17, .1, -.09)
    c.bezierCurveTo(.25, -.04, .34, -.02, .4, -.06)
    c.bezierCurveTo(.44, -.12, .5, -.15, .56, -.15)
    c.bezierCurveTo(.52, -.1, .5, -.05, .47, -.03)
    c.bezierCurveTo(.52, -.01, .56, .03, .57, .08)
    c.bezierCurveTo(.5, .05, .44, .03, .4, .01)
    c.bezierCurveTo(.25, .08, .0, .13, -.16, .12)
    c.bezierCurveTo(-.14, .18, -.08, .23, -.02, .26)
    c.bezierCurveTo(-.13, .27, -.23, .2, -.26, .11)
    c.bezierCurveTo(-.4, .11, -.49, .08, -.5, .02)
    c.fill()
  } else if (name === 'planet') {
    c.arc(0, 0, .3, 0, 7)
    c.fill()
    c.lineWidth = .035
    c.strokeStyle = c.fillStyle
    c.beginPath()
    c.ellipse(0, 0, .56, .13, -.32, -.35, Math.PI + .35)
    c.stroke()
    c.lineWidth = .012
    c.beginPath()
    c.ellipse(0, 0, .64, .16, -.32, -.4, Math.PI + .4)
    c.stroke()
  } else if (name === 'giant') {
    c.ellipse(0, -.43, .05, .065, 0, 0, 7)
    c.fill()
    c.lineJoin = c.lineCap = 'round'
    c.strokeStyle = c.fillStyle
    for (const [wide, line] of [[.15, [[0, -.3], [.01, -.05]]], [.05, [[-.07, -.33], [-.14, -.12], [-.12, .1]]], [.05, [[.07, -.33], [.15, -.13], [.17, .08]]],
      [.075, [[-.035, -.02], [-.07, .24], [-.06, .52]]], [.075, [[.045, -.02], [.1, .22], [.07, .52]]]] as [number, number[][]][]) {
      c.lineWidth = wide
      c.beginPath()
      line.forEach(([a, b], i) => i ? c.lineTo(a, b) : c.moveTo(a, b))
      c.stroke()
    }
  } else if (name === 'town') {
    for (let a = -.6; a < .6;) {
      const w = .04 + rand() * .09, h = .06 + rand() ** 2 * .22
      c.fillRect(a, -h, w + .004, h + .6)
      if (rand() < .4) c.fillRect(a + w * .3, -h - .03, w * .2, .04)
      if (rand() < .3) {
        c.fillRect(a + w * .6, -h - .07, .004, .08)
        c.fillRect(a + w * .6 - .016, -h - .055, .036, .003)
      }
      a += w
    }
  } else if (name === 'moon') {
    c.arc(0, 0, .14, 0, 7)
    c.fill()
  } else if (name === 'tower') {
    c.moveTo(-.12, .5)
    c.quadraticCurveTo(-.03, .05, -.006, -.5)
    c.lineTo(.006, -.5)
    c.quadraticCurveTo(.03, .05, .12, .5)
    c.fill()
    c.fillRect(-.05, -.02, .1, .03)
  } else {
    c.lineWidth = .012
    c.strokeStyle = c.fillStyle
    for (let i = 0; i < 7; i++) {
      const a = rand() - .5, b = (rand() - .5) * .5, r = .03 + rand() * .02
      c.beginPath()
      c.moveTo(a - r, b - r * .5)
      c.quadraticCurveTo(a - r * .4, b - r * .5, a, b)
      c.quadraticCurveTo(a + r * .4, b - r * .6, a + r, b - r * .3)
      c.stroke()
    }
  }
  c.restore()
}

function sky(c: Ctx, stops: string[]) {
  const { width, height } = c.canvas, g = c.createLinearGradient(0, 0, 0, height)
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s))
  c.fillStyle = g
  c.fillRect(0, 0, width, height)
}

function scratch(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d', { willReadFrequently: true })!
}

const scenes: [string[], (c: Ctx, n: number) => void][] = [
  [['#22394f', '#3f6377', '#d98f5c', '#f0c27a'], (c, n) => {
    c.fillStyle = '#16293a'
    motif(c, 'whale', n * .52, n * .36, n * .86)
    c.fillStyle = '#8fb0b4'
    c.globalAlpha = .5
    c.beginPath()
    c.ellipse(n * .3, n * .42, n * .17, n * .025, .1, 0, 7)
    c.fill()
    c.globalAlpha = 1
    c.fillStyle = '#3a2a35'
    motif(c, 'town', n * .5, n * .86, n, 4)
    c.fillStyle = '#f5cf78'
    const rand = random(3)
    for (let i = 0; i < 36; i++) c.fillRect(rand() * n, n * (.8 + rand() * .18), n * .012, n * .016)
  }],
  [['#1a1638', '#4b2f63', '#b5537a', '#f3a06a'], (c, n) => {
    const g = c.createRadialGradient(n * .52, n * .24, 0, n * .62, n * .34, n * .3)
    g.addColorStop(0, '#ffe3b0')
    g.addColorStop(.55, '#d9874f')
    g.addColorStop(1, '#6a2f4c')
    c.fillStyle = g
    motif(c, 'planet', n * .62, n * .34, n * .8)
    c.fillStyle = '#1f1630'
    motif(c, 'town', n * .5, n * .88, n, 12)
    c.fillStyle = '#ffd98c'
    for (let i = 0; i < 22; i++) c.fillRect(n * ((i * .137) % 1), n * (.86 + (i % 4) * .03), n * .012, n * .014)
  }],
  [['#8b9aa0', '#b9c0ba', '#d9d2bd', '#c4b596'], (c, n) => {
    c.filter = `blur(${n * .006}px)`
    c.fillStyle = '#69787f'
    motif(c, 'giant', n * .58, n * .5, n * .92)
    c.filter = 'none'
    c.fillStyle = '#4d5653'
    motif(c, 'town', n * .5, n * .78, n, 22)
    c.fillStyle = '#2f3735'
    motif(c, 'town', n * .42, n * .95, n * 1.3, 31)
    c.fillStyle = '#b8412f'
    c.fillRect(n * .3, n * .8, n * .02, n * .07)
  }],
  [['#f2d8a6', '#e7a96e', '#4f8391', '#28566a'], (c, n) => {
    c.fillStyle = '#fff2cf'
    motif(c, 'moon', n * .36, n * .38, n * .9)
    const rand = random(9)
    for (let i = 0; i < 130; i++) {
      const y = n * (.55 + rand() ** .8 * .45)
      c.fillStyle = ['#f7dca4', '#7fb0b3', '#1f4859', '#e9b27c'][Math.floor(rand() * 4)]
      c.fillRect(rand() * n - n * .05, y, n * (.04 + rand() * .16), n * (.003 + (y / n - .5) * .016))
    }
    c.fillStyle = '#2a3840'
    motif(c, 'birds', n * .66, n * .22, n * .5, 5)
  }],
  [['#cfd9c8', '#a9bf9c', '#6d8f5f', '#3f5f42'], (c, n) => {
    const rand = random(14)
    for (let i = 0; i < 260; i++) {
      c.fillStyle = ['#3d6b3c', '#7fa052', '#c9c45c', '#2c4a34', '#e8d98a'][Math.floor(rand() * 5)]
      c.beginPath()
      c.ellipse(rand() * n, n * (.1 + rand() ** .7 * .9), n * (.01 + rand() * .05), n * (.006 + rand() * .02), rand() * 3, 0, 7)
      c.fill()
    }
    c.fillStyle = '#d95f46'
    for (let i = 0; i < 12; i++) {
      c.beginPath()
      c.arc(rand() * n, n * (.45 + rand() * .5), n * .016, 0, 7)
      c.fill()
    }
  }],
]

const kept = new Map<string, T.MeshStandardMaterial>()
const keep = (key: string, make: () => T.MeshStandardMaterial) => {
  if (!kept.has(key)) kept.set(key, make())
  return kept.get(key)!
}

// 下絵の色を拾いながら、短い筆触を大きい順に重ねる
export const painting = (i: number) => keep('painting' + i, () => {
  const n = 1024, under = scratch(256, 256), [stops, draw] = scenes[i]
  sky(under, stops)
  draw(under, 256)
  const px = under.getImageData(0, 0, 256, 256).data, rand = random(70 + i)
  const m = label(n, n, c => {
    c.drawImage(under.canvas, 0, 0, n, n)
    c.lineCap = 'round'
    for (const [count, wide, long] of [[2600, 30, 74], [6500, 14, 42], [9000, 6, 24]]) for (let k = 0; k < count; k++) {
      const x = rand() * n, y = rand() * n, at = (Math.floor(y / 4) * 256 + Math.floor(x / 4)) * 4
      const tone = 1 + (rand() - .5) * .26, turn = Math.sin(x * .006 + i) * .7 + Math.cos(y * .008) * .6 + (rand() - .5) * .5
      const [r, g, b] = [0, 1, 2].map(j => px[at + j] * tone + (rand() - .5) * 12)
      const dx = Math.cos(turn) * long / 2, dy = Math.sin(turn) * long / 2
      for (const [shift, lift, size] of [[0, 1, 1], [-wide * .2, 1.13, .3]]) {
        c.strokeStyle = `rgba(${r * lift},${g * lift},${b * lift},${size === 1 ? .78 : .5})`
        c.lineWidth = wide * size * (.6 + rand() * .5)
        c.beginPath()
        c.moveTo(x - dx, y - dy + shift)
        c.lineTo(x + dx, y + dy + shift)
        c.stroke()
      }
    }
  })
  m.roughness = .5
  return m
})

// 壁に留めた鉛筆と水彩の習作
export const memory = (i: number) => keep('memory' + i, () => {
  const m = label(360, 440, c => {
    const rand = random(200 + i), [w, h] = [360, 440]
    c.fillStyle = ['#f1ebdc', '#e8dfc9', '#f5f1e6'][i % 3]
    c.fillRect(0, 0, w, h)
    const wash = ['#7d9aa6', '#c98f5f', '#8aa07a', '#b5756b', '#8f86a8'][i % 5]
    for (let k = 0; k < 16; k++) {
      c.globalAlpha = .07
      c.fillStyle = wash
      c.beginPath()
      c.ellipse(w * (.5 + (rand() - .5) * .3), h * (.45 + (rand() - .5) * .3), w * (.2 + rand() * .2), h * (.12 + rand() * .15), rand() * 3, 0, 7)
      c.fill()
    }
    const name = (['whale', 'giant', 'town', 'planet', 'birds', 'tower', 'whale', 'moon', 'giant'] as Motif[])[i % 9]
    c.fillStyle = '#39342f'
    for (let k = 0; k < 4; k++) {
      c.globalAlpha = .2
      motif(c, name, w * .5 + (rand() - .5) * 7, h * .46 + (rand() - .5) * 7, w * .74, 3 + i)
    }
    c.globalAlpha = .55
    c.strokeStyle = '#39342f'
    for (let k = 0; k < 46; k++) {
      c.lineWidth = .6 + rand()
      const x = w * (.14 + rand() * .7), y = h * (.72 + rand() * .12)
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + 30 + rand() * 30, y - 14)
      c.stroke()
    }
    c.globalAlpha = .8
    c.fillStyle = '#39342f'
    c.font = 'italic 19px "Hiragino Mincho ProN", serif'
    c.fillText(`習作 ${i + 1}`, w * .68, h * .93)
    c.globalAlpha = 1
  })
  m.roughness = .92
  return m
})

const shots: Motif[] = ['whale', 'giant', 'planet', 'town', 'tower', 'whale', 'moon', 'giant', 'birds', 'planet', 'whale']
function shot(c: Ctx, i: number, x: number, y: number, w: number, h: number) {
  const rand = random(400 + i), name = shots[i % shots.length]
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  c.translate(x, y)
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, i % 2 ? '#6f6f6f' : '#3d3d3d')
  g.addColorStop(1, '#cfcfcf')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  c.filter = `blur(${w * .006}px)`
  c.fillStyle = i % 2 ? '#3f3f3f' : '#1c1c1c'
  motif(c, name, w * (.42 + rand() * .2), h * .42, name === 'giant' ? h * .95 : w * .62, i)
  c.fillStyle = '#161616'
  motif(c, 'town', w * .5, h * .88, w * 1.1, 60 + i)
  c.filter = 'none'
  for (let k = 0; k < w * h * .12; k++) {
    c.fillStyle = rand() < .5 ? '#00000022' : '#ffffff22'
    c.fillRect(rand() * w, rand() * h, 1.4, 1.4)
  }
  c.restore()
}

export const photo = (i: number) => keep('photo' + i, () => {
  const m = label(420, 310, c => {
    c.fillStyle = '#eceae4'
    c.fillRect(0, 0, 420, 310)
    shot(c, i, 16, 16, 388, 278)
  })
  m.roughness = .3
  return m
})

// 現像中の印画紙。縦に並べた四枚から一枚ずつ現れる
let roll: T.Texture | null = null
export function rolls() {
  if (roll) return roll
  const { map } = label(512, 1536, c => {
    c.fillStyle = '#e9e7e1'
    c.fillRect(0, 0, 512, 1536)
    for (let i = 0; i < 4; i++) shot(c, [0, 7, 9, 4][i], 20, i * 384 + 20, 472, 344)
  })
  return roll = map!
}

let figure: T.Texture | null = null
export function ghost() {
  if (figure) return figure
  const { map } = label(320, 240, c => {
    c.fillStyle = '#000'
    c.fillRect(0, 0, 320, 240)
    c.filter = 'blur(3px)'
    c.fillStyle = '#fff'
    motif(c, 'giant', 168, 128, 190)
  })
  return figure = map!
}

// すりガラス越しの朝と、障子に落ちる枝の影
export function daylight(kind: 'glass' | 'paper', glow: number) {
  const m = label(900, 620, c => {
    const rand = random(kind === 'glass' ? 81 : 82)
    sky(c, kind === 'glass' ? ['#f3dcc6', '#f2c79c', '#cf9f78', '#a98268'] : ['#efdcbc', '#f6e2bd', '#e6c79a'])
    c.filter = `blur(${kind === 'glass' ? 20 : 9}px)`
    if (kind === 'glass') {
      c.fillStyle = '#8b6f60'
      for (const [x, y, w] of [[-30, 360, 230], [230, 440, 170], [430, 300, 190], [660, 400, 280]]) c.fillRect(x, y, w, 400)
      c.fillStyle = '#6f7d58'
      for (let i = 0; i < 9; i++) c.fillRect(380 + rand() * 260, 470 + rand() * 80, 60, 60)
    } else {
      c.strokeStyle = c.fillStyle = '#b08f63'
      c.lineCap = 'round'
      const grow = (x: number, y: number, turn: number, long: number, wide: number) => {
        const a = x + Math.cos(turn) * long, b = y + Math.sin(turn) * long
        c.lineWidth = wide
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(a, b)
        c.stroke()
        if (long < 34) {
          for (let i = 0; i < 5; i++) {
            c.beginPath()
            c.ellipse(a + (rand() - .5) * 46, b + (rand() - .5) * 46, 12, 5, rand() * 3, 0, 7)
            c.fill()
          }
          return
        }
        for (const s of [-1, 1]) grow(a, b, turn + s * (.25 + rand() * .4), long * (.66 + rand() * .14), wide * .62)
      }
      grow(960, 560, -2.75, 190, 22)
    }
    c.filter = 'none'
    for (let i = 0; i < 24000; i++) {
      c.fillStyle = `rgba(${rand() < .5 ? '90,66,48' : '255,250,238'},${rand() * .06})`
      c.fillRect(rand() * 900, rand() * 620, 1 + rand() * 4, 1 + rand() * (kind === 'glass' ? 4 : 1))
    }
  }, glow)
  m.roughness = kind === 'glass' ? .35 : .9
  m.userData = { layer: 'pane', soft: 3 }
  return m
}

// 絵の具の飛んだ養生布
export const dropcloth = () => {
  const m = label(1024, 820, c => {
    const rand = random(93)
    c.fillStyle = '#cfc5ae'
    c.fillRect(0, 0, 1024, 820)
    for (let i = 0; i < 60000; i++) {
      c.fillStyle = `rgba(${rand() < .5 ? '70,60,45' : '255,250,235'},${rand() * .1})`
      c.fillRect(rand() * 1024, rand() * 820, rand() < .5 ? 6 : 1.4, rand() < .5 ? 1.4 : 6)
    }
    const hues = ['#a8392c', '#27508c', '#d9a437', '#3d7a4d', '#6d3f70', '#dd8338', '#22242a', '#f0ece0', '#4f959c']
    for (let i = 0; i < 420; i++) {
      const x = 512 + (rand() + rand() - 1) * 430, y = 400 + (rand() + rand() - 1) * 340, r = 1.5 + rand() ** 5 * 22
      c.fillStyle = hues[Math.floor(rand() ** 1.4 * hues.length)]
      c.globalAlpha = .55 + rand() * .4
      c.beginPath()
      for (let k = 0; k <= 12; k++) {
        const a = k * .5236, q = r * (.75 + Math.sin(i + k * 2.4) * .2)
        c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q)
      }
      c.fill()
      if (r > 9) for (let k = 0; k < 6; k++) {
        const a = rand() * 6.28, d = r * (1.3 + rand())
        c.beginPath()
        c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1 + rand() * 2.4, 0, 7)
        c.fill()
      }
    }
    c.globalAlpha = .28
    c.lineCap = 'round'
    for (let i = 0; i < 16; i++) {
      c.strokeStyle = hues[i % hues.length]
      c.lineWidth = 6 + rand() * 16
      const x = 250 + rand() * 500, y = 200 + rand() * 400
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + (rand() - .5) * 120, y + (rand() - .5) * 60)
      c.stroke()
    }
    c.globalAlpha = 1
  })
  m.roughness = .95
  return m
}

export type Weave = 'crane' | 'noren' | 'kasuri' | 'news' | 'dial' | 'scroll' | 'map' | 'band' | 'logA' | 'logB'
const mincho = '"Hiragino Mincho ProN", serif', gothic = '"Hiragino Sans", sans-serif'

export function weave(c: Ctx, name: Weave) {
  const { width: w, height: h } = c.canvas, rand = random(w + h)
  const draw: Record<Weave, () => void> = {
    crane() {
      c.fillStyle = '#ece4d0'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 2600; i++) {
        c.strokeStyle = `rgba(150,130,95,${rand() * .12})`
        c.lineWidth = .7
        const x = rand() * w, y = rand() * h
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + (rand() - .5) * 34, y + (rand() - .5) * 20)
        c.stroke()
      }
      for (const [y, k] of [[.12, .9], [.3, .5], [.72, .7], [.9, 1]]) for (let i = 0; i < 9; i++) {
        c.fillStyle = `rgba(190,154,82,${.1 * k})`
        c.beginPath()
        c.ellipse(w * (i / 8) + (rand() - .5) * 60, h * y + (rand() - .5) * 46, 90 + rand() * 80, 12 + rand() * 18, 0, 0, 7)
        c.fill()
      }
      for (const [x, y, s, turn] of [[.34, .42, 1, -.2], [.66, .5, .8, -.32], [.48, .58, .62, -.1]]) {
        c.save()
        c.translate(w * x, h * y)
        c.rotate(turn)
        c.scale(s, s)
        c.fillStyle = '#fbf8ef'
        c.beginPath()
        c.moveTo(-70, 12)
        c.quadraticCurveTo(0, -14, 64, 4)
        c.quadraticCurveTo(0, 22, -70, 12)
        for (const [x, y, k] of [[-14, 2, 1], [4, 4, -.72]]) {
          c.moveTo(x, y)
          c.bezierCurveTo(x + 10, y - 58 * k, x + 74, y - 92 * k, x + 138, y - 84 * k)
          c.bezierCurveTo(x + 96, y - 56 * k, x + 70, y - 22 * k, x + 44, y)
        }
        c.fill()
        c.fillStyle = '#33353a'
        for (const [x, y, k] of [[-14, 2, 1], [4, 4, -.72]]) for (let i = 0; i < 6; i++) {
          c.beginPath()
          c.moveTo(x + 138 - i * 15, y - (84 - i * 11.5) * k)
          c.lineTo(x + 108 - i * 11, y - (78 - i * 8) * k)
          c.lineTo(x + 112 - i * 11, y - (68 - i * 8) * k)
          c.fill()
        }
        c.lineWidth = 5
        c.strokeStyle = '#33353a'
        c.beginPath()
        c.moveTo(-64, 11)
        c.quadraticCurveTo(-96, 4, -118, -8)
        c.stroke()
        c.fillStyle = '#b8402e'
        c.beginPath()
        c.arc(-112, -8, 5, 0, 7)
        c.fill()
        c.restore()
      }
    },
    noren() {
      c.fillStyle = '#2c4563'
      c.fillRect(0, 0, w, h)
      c.strokeStyle = '#dfe3dc'
      c.lineWidth = 7
      for (const r of [130, 96, 62]) {
        c.beginPath()
        c.arc(w / 2, h * .54, r, 0, 7)
        c.stroke()
      }
      c.lineWidth = 4
      for (const x of [.17, .83]) for (let i = 0; i < 3; i++) {
        c.beginPath()
        c.arc(w * x + (i - 1) * 46, h * .6, 40, Math.PI, 0)
        c.stroke()
        c.beginPath()
        c.arc(w * x + (i - 1) * 46, h * .6, 22, Math.PI, 0)
        c.stroke()
      }
      for (let i = 0; i < 12000; i++) {
        c.fillStyle = `rgba(${rand() < .5 ? '10,20,40' : '190,205,220'},${rand() * .1})`
        c.fillRect(rand() * w, rand() * h, rand() < .5 ? 8 : 1, rand() < .5 ? 1 : 8)
      }
    },
    kasuri() {
      c.fillStyle = '#313f5c'
      c.fillRect(0, 0, w, h)
      const n = 8, s = w / n
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = (i + .5) * s, y = (j + .5) * s
        c.fillStyle = (i + j) % 2 ? '#d9d4c4' : '#a94a3a'
        for (let k = -3; k <= 3; k++) {
          const a = (3.6 - Math.abs(k)) * 7
          c.globalAlpha = .6 + rand() * .3
          if ((i + j) % 2) c.fillRect(x - a, y + k * 7 - 2, a * 2, 4)
          else c.fillRect(x + k * 7 - 2, y - a, 4, a * 2)
        }
      }
      c.globalAlpha = 1
      for (let i = 0; i < 22000; i++) {
        c.fillStyle = `rgba(${rand() < .5 ? '12,16,28' : '220,220,215'},${rand() * .1})`
        c.fillRect(rand() * w, rand() * h, 5, 1.4)
      }
    },
    news() {
      c.fillStyle = '#e9e4d6'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#2a2826'
      c.font = `900 74px ${mincho}`
      c.save()
      c.translate(w - 66, 40)
      ;[...'高円寺新報'].forEach((s, i) => c.fillText(s, -36, 78 + i * 80))
      c.restore()
      c.font = `900 60px ${gothic}`
      c.fillText('空に巨大な影', 46, 92)
      c.font = `600 30px ${gothic}`
      c.fillText('住民ら目撃 気象庁「観測データなし」', 46, 144)
      shot(c, 1, 46, 170, 420, 300)
      c.fillStyle = '#2a2826'
      c.font = `15px ${mincho}`
      const text = '未明の空に現れた影は約四分間とどまり音もなく消えた。近くの住民は「窓が少し揺れた」と話す。'
      for (let row = 0; row < 5; row++) for (let i = 0; i < 26; i++) {
        const top = 180 + row * 168
        if (row < 2 && i * 20 + 46 < 480 || row > 1 && i * 20 + 46 > w - 110 && row < 3) continue
        for (let k = 0; k < 9; k++) c.fillText(text[(row * 31 + i * 9 + k) % text.length], w - 130 - i * 22, top + k * 16.4)
      }
      c.fillRect(46, 500, w - 190, 2)
    },
    dial() {
      c.fillStyle = '#f1ead8'
      c.fillRect(0, 0, w, h)
      c.translate(w / 2, h / 2)
      c.fillStyle = c.strokeStyle = '#2c2620'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = `600 ${w * .1}px "Times New Roman", serif`
      for (let i = 1; i < 13; i++) c.fillText(['I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][i - 1], Math.sin(i * .5236) * w * .37, -Math.cos(i * .5236) * w * .37)
      c.lineCap = 'round'
      for (const [turn, long, wide] of [[4.28, .2, 8], [.63, .31, 5]]) {
        c.lineWidth = wide
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(Math.sin(turn) * w * long, -Math.cos(turn) * w * long)
        c.stroke()
      }
    },
    scroll() {
      c.fillStyle = '#6f7a63'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 900; i++) {
        c.fillStyle = `rgba(205,190,140,${rand() * .3})`
        c.fillRect(Math.floor(rand() * 30) * w / 30, Math.floor(rand() * 90) * h / 90, 5, 5)
      }
      c.fillStyle = '#efe8d4'
      c.fillRect(w * .12, h * .2, w * .76, h * .66)
      c.fillStyle = '#3a3936'
      c.globalAlpha = .16
      for (let i = 0; i < 9; i++) motif(c, 'whale', w * .5 + i * 2, h * .4 + i, w * .62)
      c.globalAlpha = .1
      for (let i = 0; i < 24; i++) {
        c.beginPath()
        c.ellipse(w * (.2 + rand() * .6), h * (.68 + rand() * .1), 30 + rand() * 60, 5 + rand() * 12, 0, 0, 7)
        c.fill()
      }
      c.globalAlpha = .92
      c.font = `700 62px ${mincho}`
      ;[...'空の主'].forEach((s, i) => c.fillText(s, w * .68, h * .57 + i * 70))
      c.fillStyle = '#b23a2c'
      c.fillRect(w * .2, h * .79, 34, 34)
      c.globalAlpha = 1
    },
    map() {
      c.fillStyle = '#d9cfb4'
      c.fillRect(0, 0, w, h)
      c.lineCap = 'round'
      const lane = (style: string, wide: number, points: number[][]) => {
        c.strokeStyle = style
        c.lineWidth = wide
        c.beginPath()
        points.forEach(([x, y], i) => i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h))
        c.stroke()
      }
      for (let i = 0; i < 900; i++) {
        c.fillStyle = ['#cabd9c', '#c4c6a4', '#d3c3a4', '#bfb694'][i % 4]
        c.fillRect(Math.floor(rand() * 60) * w / 60 + 3, Math.floor(rand() * 37) * h / 37 + 3, 10 + rand() * 46, 8 + rand() * 24)
      }
      for (let i = 0; i < 28; i++) lane('#efe8d3', 4, [[rand(), 0], [rand(), 1]])
      for (let i = 0; i < 18; i++) lane('#efe8d3', 5, [[0, rand()], [1, rand()]])
      lane('#e3b45c', 13, [[0, .3], [.4, .36], [1, .2]])
      lane('#e3b45c', 11, [[.34, 0], [.42, .5], [.3, 1]])
      lane('#7fa0ae', 15, [[0, .8], [.3, .74], [.6, .86], [1, .7]])
      lane('#5a5550', 9, [[0, .52], [.5, .5], [1, .58]])
      c.setLineDash([16, 16])
      lane('#efe8d3', 5, [[0, .52], [.5, .5], [1, .58]])
      c.setLineDash([])
      c.fillStyle = '#4a443a'
      c.font = `600 34px ${gothic}`
      for (const [t, x, y] of [['高円寺', .5, .47], ['中野', .86, .54], ['阿佐ヶ谷', .1, .48], ['妙法寺', .24, .9], ['新宿', .95, .64], ['野方', .62, .1]] as const) c.fillText(t, x * w - 50, y * h)
      c.fillStyle = '#1f2233'
      c.font = `700 34px ${mincho}`
      for (const [t, x, y] of [['3/11 影', .14, .22], ['5/02 歌', .36, .14], ['鯨？', .58, .42], ['6/19 04:13', .74, .2], ['輪が見えた', .82, .68], ['ここ', .62, .84], ['8/30', .26, .74]] as const) c.fillText(t, x * w, y * h)
      c.strokeStyle = '#1f2233'
      c.lineWidth = 6
      c.beginPath()
      c.ellipse(.622 * w, .8 * h, 80, 46, .1, 0, 7)
      c.stroke()
      c.strokeStyle = '#00000018'
      c.lineWidth = 3
      for (let i = 1; i < 6; i++) lane('#00000016', 3, [[i / 6, 0], [i / 6, 1]])
      for (let i = 1; i < 3; i++) lane('#00000016', 3, [[0, i / 3], [1, i / 3]])
    },
    band() {
      c.fillStyle = '#f2c987'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#3a2817'
      c.font = `600 22px ${gothic}`
      for (let row = 0; row < 3; row++) {
        const y = 48 + row * 54
        for (let i = 0; i < 61; i++) c.fillRect(34 + i * 8.8, y, 1.6, i % 10 ? 9 : 18)
        for (let i = 0; i < 7; i++) c.fillText(String([54, 60, 70, 80, 100, 130, 160, 3, 4, 5, 6, 8, 10, 12, 76, 80, 84, 88, 92, 100, 108][row * 7 + i]), 24 + i * 86, y - 5)
      }
      c.fillStyle = '#c22f1e'
      c.fillRect(w * .63, 18, 4, h - 30)
    },
    logA() { page(['観測日誌', '3/11 4:13 南の空に影。音なし', '　高さ 300m 以上か', '5/02 低い歌。窓が鳴る', '6/19 輪のある星。12 分', '　翌朝、だれも覚えていない', '8/30 鯨。三頭目', '　ゆっくり東へ']) },
    logB() { page(['現像のメモ', '現像 60 秒 / 停止 30 秒', '赤い灯の下でしか写らない', '肉眼では見えないものもある', '', '9/24 今夜はこの建物の真上', '　鍵は 405 のおばあさんに預ける', '　もし戻らなければ']) },
  }
  const page = (lines: string[]) => {
    c.fillStyle = '#f0e9d6'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#8fa5b555'
    c.lineWidth = 2
    for (let y = 120; y < h - 30; y += 62) {
      c.beginPath()
      c.moveTo(30, y)
      c.lineTo(w - 30, y)
      c.stroke()
    }
    c.fillStyle = '#2d3550'
    lines.forEach((t, i) => {
      c.font = `${i ? 27 : 36}px ${mincho}`
      c.fillText(t, 34 + (rand() - .5) * 5, 110 + i * 62)
    })
    c.globalAlpha = .75
    motif(c, w % 2 ? 'whale' : 'planet', w * .62, h * .87, w * .46)
    c.globalAlpha = 1
  }
  draw[name]()
}

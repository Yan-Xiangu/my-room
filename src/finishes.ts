import * as T from 'three'
import { random } from './parts'

type Ctx = CanvasRenderingContext2D

function canvas(size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return c.getContext('2d', { willReadFrequently: true })!
}

function repeat(ctx: Ctx) {
  const map = new T.CanvasTexture(ctx.canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  map.colorSpace = T.SRGBColorSpace
  return map
}

function normals(height: Ctx, strength: number) {
  const n = height.canvas.width
  const src = height.getImageData(0, 0, n, n).data
  const out = new Uint8Array(n * n * 2)
  const at = (x: number, y: number) => src[(((y + n) % n) * n + (x + n) % n) * 4] / 255
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const l = Math.hypot(dx, dy, 1)
      const i = ((n - 1 - y) * n + x) * 2
      out[i] = Math.round((dx / l * .5 + .5) * 255)
      out[i + 1] = Math.round((dy / l * .5 + .5) * 255)
    }
  }
  const map = new T.DataTexture(out, n, n, T.RGFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 8
  map.needsUpdate = true
  return map
}

function speckle(ctx: Ctx, rand: () => number, count: number, alpha: number, size: number) {
  const n = ctx.canvas.width
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = `rgba(${rand() < .5 ? '0,0,0' : '255,255,255'},${rand() * alpha})`
    const s = size * (.4 + rand())
    ctx.fillRect(rand() * n, rand() * n, s, s)
  }
}

function streaks(ctx: Ctx, rand: () => number, x: number, y: number, w: number, h: number, count: number) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  const bend = (rand() - .5) * h * .5
  for (let i = 0; i < count; i++) {
    const t = y + rand() * h
    const wave = (rand() - .5) * h * .1
    ctx.strokeStyle = rand() < .7 ? `rgba(70,44,22,${rand() * .11})` : `rgba(255,236,205,${rand() * .12})`
    ctx.lineWidth = .4 + rand() ** 4 * 4
    ctx.beginPath()
    ctx.moveTo(x, t)
    ctx.bezierCurveTo(x + w * .3, t + bend + wave, x + w * .65, t - bend * .6, x + w, t + wave)
    ctx.stroke()
  }
  ctx.restore()
}

function metric(m: T.MeshStandardMaterial, metres: number) {
  m.userData.metres = metres
  return m
}

const cache = new Map<string, { map: T.Texture, normalMap: T.Texture }>()
function cached(key: string, build: () => { map: T.Texture, normalMap: T.Texture }) {
  if (!cache.has(key)) cache.set(key, build())
  return cache.get(key)!
}

export function floorboards() {
  const n = 2048
  const ctx = canvas(n), height = canvas(n)
  const rand = random(77)
  height.fillStyle = '#fff'
  height.fillRect(0, 0, n, n)
  const rows = 14, h = n / rows
  for (let row = 0; row < rows; row++) {
    const shift = [0, .5, .23, .71][row % 4] * n
    for (let k = -1; k < 2; k++) {
      const w = n / 2
      const x = shift + k * w
      for (const wrap of [x, x - n]) {
        const tone = .86 + rand() * .2, warm = rand() * 10
        ctx.fillStyle = `rgb(${(186 + warm) * tone},${153 * tone},${(117 - warm) * tone})`
        ctx.fillRect(wrap, row * h, w, h)
        streaks(ctx, rand, wrap, row * h, w, h, 130)
        ctx.fillStyle = '#4a2d1890'
        ctx.fillRect(wrap, row * h, 2, h)
        height.fillStyle = '#555'
        height.fillRect(wrap - 1, row * h, 4, h)
      }
    }
    ctx.fillStyle = '#4a2d1890'
    ctx.fillRect(0, row * h, n, 2)
    height.fillStyle = '#555'
    height.fillRect(0, row * h - 1, n, 4)
  }
  return metric(new T.MeshStandardMaterial({
    map: repeat(ctx), normalMap: normals(height, 1.1), normalScale: new T.Vector2(.5, .5),
    roughness: .38, metalness: 0,
  }), 1.82)
}

export function wood(color: T.ColorRepresentation, roughness = .5) {
  const maps = cached('wood', () => {
    const n = 1024
    const ctx = canvas(n), bump = canvas(n)
    const rand = random(301)
    const img = ctx.createImageData(n, n), rise = bump.createImageData(n, n)
    const wave = Array.from({ length: 7 }, (_, i) => [1 + i, rand() * 6.28, .5 / (i + 1), rand() * 6.28] as const)
    const tau = Math.PI * 2 / n
    const fibre = new Float32Array(n * 4)
    for (let i = 0; i < fibre.length; i++) fibre[i] = rand()
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let bend = 0
        for (const [k, p, a, q] of wave) bend += Math.sin(x * tau * k + p) * a * Math.sin(y * tau * (k % 3 + 1) + q)
        // 年輪のゆるい縞と、流れに沿った細い繊維
        const ring = Math.sin(y * tau * 13 + bend * 2.6)
        const soft = Math.sin(y * tau * 5 + bend * 1.7 + 2)
        const at = (y + bend * 7 + n * 2) % n
        const f = fibre[(Math.floor(at * 2) % (n * 2))], g = fibre[(Math.floor(at * .7 + x * .004) % n) + n * 2]
        const pore = fibre[((Math.floor(x / 26) * 131 + Math.floor(at * 1.5) * 17) % n) + n * 3] > .965 ? 1 : 0
        const tone = .9 + ring * .035 + soft * .03 + (f - .5) * .07 + (g - .5) * .06 - pore * .13
        const i = (y * n + x) * 4
        img.data[i] = 255 * Math.min(1, tone * 1.005)
        img.data[i + 1] = 255 * tone * .975
        img.data[i + 2] = 255 * tone * .935
        const h = 150 + (f - .5) * 60 - pore * 110
        rise.data[i] = rise.data[i + 1] = rise.data[i + 2] = h
        img.data[i + 3] = rise.data[i + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
    bump.putImageData(rise, 0, 0)
    return { map: repeat(ctx), normalMap: normals(bump, .8) }
  })
  const m = metric(new T.MeshStandardMaterial({ ...maps, color, roughness, normalScale: new T.Vector2(.16, .16) }), .55)
  m.userData.grain = .45
  return m
}

export function fabric(color: T.ColorRepresentation, metres = .16, strength = .7) {
  const maps = cached('fabric', () => {
    const n = 512
    const ctx = canvas(n), bump = canvas(n)
    const rand = random(91)
    const step = 8
    for (let y = 0; y < n; y += step) {
      for (let x = 0; x < n; x += step) {
        const warp = (x / step + y / step) % 2 === 0
        const tone = 206 + rand() * 40 + (warp ? 6 : -8)
        ctx.fillStyle = `rgb(${tone},${tone},${tone})`
        ctx.fillRect(x, y, step, step)
        const g = warp ? bump.createLinearGradient(x, 0, x + step, 0) : bump.createLinearGradient(0, y, 0, y + step)
        g.addColorStop(0, '#333')
        g.addColorStop(.5, warp ? '#fff' : '#ccc')
        g.addColorStop(1, '#333')
        bump.fillStyle = g
        bump.fillRect(x, y, step, step)
      }
    }
    return { map: repeat(ctx), normalMap: normals(bump, 1) }
  })
  const m = metric(new T.MeshStandardMaterial({
    ...maps, color, roughness: .94, metalness: 0, normalScale: new T.Vector2(strength, strength),
  }), metres)
  m.userData.fuzz = true
  return m
}

// 編み目のある天竺やニット。bands で先染めの縞を入れる
export function knit(color: T.ColorRepresentation, metres = .06, strength = .6, bands?: [string, number, number][]) {
  const n = 512
  const maps = cached('knit', () => {
    const ctx = canvas(n), bump = canvas(n), rand = random(37)
    ctx.fillStyle = '#c9c9c9'
    ctx.fillRect(0, 0, n, n)
    bump.fillStyle = '#222'
    bump.fillRect(0, 0, n, n)
    const w = n / 16, h = n / 22
    bump.lineCap = ctx.lineCap = 'round'
    for (let j = -1; j < 23; j++) for (let i = 0; i < 16; i++) for (const s of [-1, 1]) {
      const x = (i + .5) * w, y = j * h, tone = 214 + rand() * 34
      for (const [c, style, width] of [[ctx, `rgb(${tone},${tone},${tone})`, w * .42], [bump, '#777', w * .46], [bump, '#eee', w * .2]] as const) {
        c.strokeStyle = style
        c.lineWidth = width
        c.beginPath()
        c.moveTo(x + s * w * .38, y)
        c.quadraticCurveTo(x + s * w * .3, y + h * .7, x + s * w * .08, y + h * 1.25)
        c.stroke()
      }
    }
    return { map: repeat(ctx), normalMap: normals(bump, 1.2) }
  })
  let { map, normalMap } = maps
  if (bands) {
    // 縞は編み目 4 回分をひとまとまりにする
    const ctx = canvas(1024)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) ctx.drawImage(map.image as HTMLCanvasElement, i * 256, j * 256, 256, 256)
    ctx.globalCompositeOperation = 'multiply'
    for (const [style, from, to] of bands) {
      ctx.fillStyle = style
      ctx.fillRect(0, from * 1024, 1024, (to - from) * 1024)
    }
    map = repeat(ctx)
    normalMap = normalMap.clone()
    normalMap.repeat.set(4, 4)
    metres *= 4
  }
  const m = metric(new T.MeshStandardMaterial({ map, normalMap, color, roughness: .95, metalness: 0, normalScale: new T.Vector2(strength, strength) }), metres)
  m.userData.fuzz = true
  return m
}

export function plaster(color: T.ColorRepresentation) {
  const maps = cached('plaster', () => {
    const n = 1024
    const ctx = canvas(n), bump = canvas(n)
    const rand = random(17)
    ctx.fillStyle = '#f5f5f5'
    ctx.fillRect(0, 0, n, n)
    speckle(ctx, rand, 9000, .025, 4)
    bump.fillStyle = '#808080'
    bump.fillRect(0, 0, n, n)
    for (let i = 0; i < 26000; i++) {
      const tone = 90 + rand() * 90
      bump.fillStyle = `rgba(${tone},${tone},${tone},.5)`
      bump.beginPath()
      bump.ellipse(rand() * n, rand() * n, 2 + rand() * 7, 1.5 + rand() * 3, rand() * 3, 0, 7)
      bump.fill()
    }
    return { map: repeat(ctx), normalMap: normals(bump, .9) }
  })
  return metric(new T.MeshStandardMaterial({ ...maps, color, roughness: .9, normalScale: new T.Vector2(.35, .35) }), .7)
}

export function tiles(color: T.ColorRepresentation) {
  const maps = cached('tiles', () => {
    const n = 1024
    const ctx = canvas(n), bump = canvas(n)
    const rand = random(58)
    ctx.fillStyle = '#b9b5ac'
    ctx.fillRect(0, 0, n, n)
    bump.fillStyle = '#000'
    bump.fillRect(0, 0, n, n)
    const w = n / 4, h = n / 8
    for (let j = 0; j < 8; j++) {
      for (let i = -1; i < 4; i++) {
        const x = (i + (j % 2) * .5) * w
        const tone = 232 + rand() * 20
        ctx.fillStyle = `rgb(${tone},${tone},${tone})`
        ctx.fillRect(x + 4, j * h + 4, w - 8, h - 8)
        bump.fillStyle = '#fff'
        bump.fillRect(x + 4, j * h + 4, w - 8, h - 8)
      }
    }
    return { map: repeat(ctx), normalMap: normals(bump, 2) }
  })
  return metric(new T.MeshStandardMaterial({ ...maps, color, roughness: .22, normalScale: new T.Vector2(.4, .4) }), .6)
}

// 目地で切った釉薬タイル。一枚ごとに傾きと色をわずかに変え、映り込みを揺らす
export function glaze(color: T.ColorRepresentation, { cols, rows, metres, grout = '#9b978e', rough = .07, gap = 4, lean = 5, vary = 12 }: {
  cols: number, rows: number, metres: number, grout?: string, rough?: number, gap?: number, lean?: number, vary?: number,
}) {
  const maps = cached(['glaze', cols, rows, grout, gap, lean, vary].join('/'), () => {
    const n = 1024, w = n / cols, h = n / rows
    const ctx = canvas(n), bump = canvas(n), rand = random(cols * 97 + rows)
    ctx.fillStyle = grout
    ctx.fillRect(0, 0, n, n)
    bump.fillStyle = '#000'
    bump.fillRect(0, 0, n, n)
    const tilt: [number, number][] = []
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const tone = 247 - rand() * vary
      tilt.push([(rand() - .5) * 2 * lean, (rand() - .5) * 2 * lean])
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`
      ctx.fillRect(i * w + gap / 2, j * h + gap / 2, w - gap, h - gap)
      for (const [inset, level] of [[0, '#888'], [1.5, '#ccc'], [3, '#fff']] as const) {
        bump.fillStyle = level
        bump.fillRect(i * w + gap / 2 + inset, j * h + gap / 2 + inset, w - gap - inset * 2, h - gap - inset * 2)
      }
    }
    const normalMap = normals(bump, 1), data = normalMap.image.data as Uint8Array
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [a, b] = tilt[Math.floor(y / h) * cols + Math.floor(x / w)], k = ((n - 1 - y) * n + x) * 2
      data[k] = Math.max(0, Math.min(255, data[k] + a))
      data[k + 1] = Math.max(0, Math.min(255, data[k + 1] + b))
    }
    return { map: repeat(ctx), normalMap }
  })
  const m = metric(new T.MeshStandardMaterial({ ...maps, color, roughness: rough, normalScale: new T.Vector2(.5, .5) }), metres)
  m.userData.grain = .5
  return m
}

// い草の畳表。細い畝が短手に並ぶ
export function tatami() {
  const maps = cached('tatami', () => {
    const n = 1024, ctx = canvas(n), bump = canvas(n), rand = random(66)
    const rows = 128, s = n / rows
    for (let j = 0; j < rows; j++) for (let i = -1; i < 17; i++) {
      const x = (i + (j % 2) * .5) * n / 16, tone = .86 + rand() * .17, green = rand() * 9
      ctx.fillStyle = `rgb(${226 * tone - green},${214 * tone},${164 * tone - green})`
      ctx.fillRect(x, j * s, n / 16 - 2, s)
      const g = bump.createLinearGradient(0, j * s, 0, (j + 1) * s)
      g.addColorStop(0, '#222')
      g.addColorStop(.5, '#eee')
      g.addColorStop(1, '#222')
      bump.fillStyle = g
      bump.fillRect(x, j * s, n / 16 - 1, s)
    }
    return { map: repeat(ctx), normalMap: normals(bump, .9) }
  })
  return metric(new T.MeshStandardMaterial({ ...maps, color: 0xd7ca9a, roughness: .78, normalScale: new T.Vector2(.45, .45) }), .48)
}

// 磨いた人造石。砕石を散らして目地で切る
export function terrazzo() {
  const maps = cached('terrazzo', () => {
    const n = 2048
    const ctx = canvas(n), bump = canvas(n), rand = random(404)
    ctx.fillStyle = '#b7b1a5'
    ctx.fillRect(0, 0, n, n)
    bump.fillStyle = '#fff'
    bump.fillRect(0, 0, n, n)
    speckle(ctx, rand, 30000, .09, 5)
    const stones = ['#8c857a', '#d8d2c6', '#6d6a66', '#a58d74', '#e6e1d6', '#55534f']
    for (let i = 0; i < 9000; i++) {
      const r = 2 + rand() ** 3 * 17, x = rand() * n, y = rand() * n, turn = rand() * 6
      ctx.fillStyle = stones[Math.floor(rand() * stones.length)]
      ctx.globalAlpha = .55 + rand() * .4
      for (const dx of [0, x < 20 ? n : -n]) for (const dy of [0, y < 20 ? n : -n]) {
        if ((dx && x > 20 && x < n - 20) || (dy && y > 20 && y < n - 20)) continue
        ctx.beginPath()
        for (let k = 0; k < 6; k++) {
          const a = turn + k * 1.047, d = r * (.6 + (Math.sin(i * 7 + k * 3) * .5 + .5) * .5)
          ctx.lineTo(x + dx + Math.cos(a) * d, y + dy + Math.sin(a) * d)
        }
        ctx.fill()
      }
    }
    ctx.globalAlpha = 1
    for (const at of [0, n / 2]) for (const [c, style] of [[ctx, '#6f6a61'], [bump, '#555']] as const) {
      c.fillStyle = style
      c.fillRect(at, 0, 5, n)
      c.fillRect(0, at, n, 5)
    }
    return { map: repeat(ctx), normalMap: normals(bump, 1) }
  })
  const m = metric(new T.MeshStandardMaterial({ ...maps, roughness: .11, normalScale: new T.Vector2(.3, .3) }), 1)
  m.userData.grain = .2
  return m
}

const surfaces = new Map<string, T.Texture>()
export async function loadSurfaces(load: (name: string) => Promise<T.Texture>) {
  await Promise.all(['asphalt_02', 'asphalt_02-normal', 'concrete_floor_worn_001', 'concrete_floor_worn_001-normal']
    .map(async name => surfaces.set(name, await load(name))))
}

export function concrete(name: string, tone: T.ColorRepresentation, roughness: number, strength: number, metres = 2) {
  return metric(new T.MeshStandardMaterial({
    color: tone, roughness, map: surfaces.get(name) ?? null, normalMap: surfaces.get(name + '-normal') ?? null,
    normalScale: new T.Vector2(strength, strength),
  }), metres)
}

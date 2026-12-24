import { random } from './parts'

const smooth = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (t: number) => Math.min(1, Math.max(0, t))

function noise(seed: number) {
  const rand = random(seed)
  const grid = Float32Array.from({ length: 4096 }, rand)
  const at = (x: number, y: number) => grid[((y & 63) << 6) + (x & 63)]
  const plain = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j)
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v)
  }
  return (x: number, y: number, octaves: number) => {
    let sum = 0, amp = .5
    for (let i = 0; i < octaves; i++) {
      sum += plain(x, y) * amp
      x = x * 2.03 + 11.7
      y = y * 2.03 + 5.3
      amp *= .5
    }
    return sum
  }
}

type Rgb = [number, number, number]
const ramp = (stops: [number, Rgb][], t: number): Rgb => {
  let i = 0
  while (i < stops.length - 2 && t > stops[i + 1][0]) i++
  const [a, ca] = stops[i], [b, cb] = stops[i + 1], k = smooth(clamp((t - a) / (b - a)))
  return [mix(ca[0], cb[0], k), mix(ca[1], cb[1], k), mix(ca[2], cb[2], k)]
}

// 夕暮れの湖と山なみ
export function wallpaper(w = 1920, h = 1080) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')!
  const img = c.createImageData(w, h)
  const fbm = noise(41), grain = noise(97), rand = random(5)
  const shore = .7, sun = { x: .66, y: .55 }
  const sky: [number, Rgb][] = [[0, [26, 40, 74]], [.28, [66, 82, 124]], [.46, [158, 124, 138]], [.58, [233, 163, 120]], [.7, [250, 207, 150]]]
  const ridges = [
    { base: .57, amp: .17, f: 2.1, far: .86 }, { base: .6, amp: .16, f: 3.1, far: .64 },
    { base: .655, amp: .13, f: 4.3, far: .4 }, { base: .7, amp: .09, f: 6.5, far: .14 },
  ].map((r, i) => {
    const line = new Float32Array(w)
    for (let x = 0; x < w; x++) {
      const u = x / w
      const trees = i > 1 ? (grain(u * 420, i * 9, 2) - .35) * (i === 3 ? .02 : .006) : 0
      line[x] = r.base - (fbm(u * r.f + i * 7.3, i * 3.1, 7) - .42) * r.amp * 2 - trees
    }
    return { ...r, line }
  })
  const sample = (x: number, v: number): Rgb => {
    const u = x / w, dx = (u - sun.x) * 1.78, dy = v - sun.y
    let rgb = ramp(sky, v)
    const cloud = smooth(clamp((fbm(u * 3.4 + 3, v * 15, 5) - .47) * 4.2)) * clamp((.6 - v) * 4) * clamp(v * 5)
    const lit = Math.exp(-(dx * dx + dy * dy) * 5)
    rgb = [mix(rgb[0], mix(120, 255, lit), cloud * .62), mix(rgb[1], mix(98, 178, lit), cloud * .62), mix(rgb[2], mix(124, 138, lit), cloud * .62)]
    const halo = Math.exp(-(dx * dx + dy * dy) * 26)
    rgb = [rgb[0] + halo * 60, rgb[1] + halo * 52, rgb[2] + halo * 26]
    for (const r of ridges) {
      const top = r.line[Math.min(w - 1, Math.max(0, x | 0))]
      if (v < top) continue
      const depth = clamp((v - top) / .13)
      const rock = (fbm(u * 26 * (1.4 - r.far), v * 46 + u * 18, 4) - .47) * (1 - r.far) * 46
      const haze = clamp(r.far + depth * (.34 - r.far * .1))
      rgb = [mix(24, 232, haze) + rock, mix(31, 170, haze) + rock, mix(45, 142, haze) + rock * .8]
    }
    return rgb
  }
  for (let y = 0; y < h; y++) {
    const v = y / h
    for (let x = 0; x < w; x++) {
      let rgb: Rgb
      if (v < shore) rgb = sample(x, v)
      else {
        const near = (v - shore) / (1 - shore)
        const ripple = (fbm(x / w * (30 - near * 16), v * (260 - near * 170), 3) - .44) * (.012 + near * .075)
        const m = sample(x + ripple * w * .12, clamp(shore - (v - shore) * .86 + ripple))
        const dim = .86 - near * .42
        rgb = [m[0] * dim, m[1] * dim * .99, m[2] * dim * 1.06]
      }
      const i = (y * w + x) * 4, g = (rand() - .5) * 5
      img.data[i] = rgb[0] + g
      img.data[i + 1] = rgb[1] + g
      img.data[i + 2] = rgb[2] + g
      img.data[i + 3] = 255
    }
  }
  c.putImageData(img, 0, 0)
  return canvas
}

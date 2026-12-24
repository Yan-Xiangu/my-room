// 布を粒子で垂らして形を決め、public/cloth.bin.zst に書き出す
import { writeFile } from 'node:fs/promises'
import { constants, zstdCompressSync } from 'node:zlib'

const rand = (s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x6d2b79f5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296))(90210)
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b
}

class Cloth {
  pos = []
  uv = []
  tri = []
  pin = new Set()
  links = []
  pairs = []
  add(x, y, z, u, v) {
    this.pos.push(x, y, z)
    this.uv.push(u, v)
    return this.pos.length / 3 - 1
  }
  link(a, b, soft = 0, scale = 1) {
    const p = this.pos, d = Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2])
    this.links.push([a, b, d * scale, soft])
  }
  // 面から張力と曲げの拘束を作る
  weave(bend, scale = 1) {
    const edges = new Map()
    for (let t = 0; t < this.tri.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const a = this.tri[t + k], b = this.tri[t + (k + 1) % 3], c = this.tri[t + (k + 2) % 3]
        const key = Math.min(a, b) * 1e6 + Math.max(a, b)
        if (edges.has(key)) this.link(edges.get(key), c, bend, scale)
        else {
          edges.set(key, c)
          this.link(a, b, 0, scale)
        }
      }
    }
  }
  run({ steps, sub = 10, gravity = 9.8, drag = .985, collide, push, friction = .5, pressure = 0 }) {
    const n = this.pos.length / 3, p = Float64Array.from(this.pos), q = Float64Array.from(this.pos), w = new Float64Array(n).fill(1)
    for (const i of this.pin) w[i] = 0
    const L = this.links, count = L.length
    const A = Int32Array.from(L, l => l[0]), B = Int32Array.from(L, l => l[1]), D = Float64Array.from(L, l => l[2]), S = Float64Array.from(L, l => l[3])
    // 順番の偏りを避ける
    const order = Int32Array.from({ length: count }, (_, i) => i)
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    const dt = 1 / 60 / sub, out = [0, 0, 0], force = new Float64Array(n * 3)
    for (let f = 0; f < steps; f++) {
      for (let s = 0; s < sub; s++) {
        force.fill(0)
        if (pressure) {
          for (let t = 0; t < this.tri.length; t += 3) {
            const a = this.tri[t] * 3, b = this.tri[t + 1] * 3, c = this.tri[t + 2] * 3
            const x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2], x2 = p[c] - p[a], y2 = p[c + 1] - p[a + 1], z2 = p[c + 2] - p[a + 2]
            const nx = (y1 * z2 - z1 * y2) * pressure, ny = (z1 * x2 - x1 * z2) * pressure, nz = (x1 * y2 - y1 * x2) * pressure
            for (const i of [a, b, c]) {
              force[i] += nx
              force[i + 1] += ny
              force[i + 2] += nz
            }
          }
        }
        for (let i = 0; i < n; i++) {
          const k = i * 3
          if (!w[i]) {
            q[k] = p[k]
            q[k + 1] = p[k + 1]
            q[k + 2] = p[k + 2]
            continue
          }
          let ax = force[k], ay = force[k + 1] - gravity, az = force[k + 2]
          if (push) {
            const e = push(p[k], p[k + 1], p[k + 2], f / steps, i)
            ax += e[0]
            ay += e[1]
            az += e[2]
          }
          for (const [o, a] of [[0, ax], [1, ay], [2, az]]) {
            let v = (p[k + o] - q[k + o]) * drag + a * dt * dt
            v = Math.max(-.004, Math.min(.004, v))
            q[k + o] = p[k + o]
            p[k + o] += v
          }
        }
        for (let m = 0; m < count; m++) {
          const c = order[m], a = A[c] * 3, b = B[c] * 3, wa = w[A[c]], wb = w[B[c]]
          if (!wa && !wb) continue
          const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.hypot(dx, dy, dz) || 1e-9
          const g = (d - D[c]) / d / (wa + wb + S[c])
          p[a] += dx * g * wa
          p[a + 1] += dy * g * wa
          p[a + 2] += dz * g * wa
          p[b] -= dx * g * wb
          p[b + 1] -= dy * g * wb
          p[b + 2] -= dz * g * wb
        }
        // 表と裏がすり抜けないよう、向かい合う粒子の間隔を保つ
        for (const [a, b, axis, lo, hi] of this.pairs) {
          if (axis === 3) {
            // 寝台の面に垂直な向きで中綿の厚みを測る
            const i = a * 3, j = b * 3, over = Math.max(0, (p[i + 2] + p[j + 2]) / 2 - .455), rise = Math.max(over ? 0 : 1, (p[i + 1] + p[j + 1]) / 2 + .05), l = Math.hypot(over, rise) || 1
            const ny = rise / l, nz = over / l, d = (p[i + 1] - p[j + 1]) * ny + (p[i + 2] - p[j + 2]) * nz, e = (d < lo ? lo - d : d > hi ? hi - d : 0) * .4
            p[i + 1] += ny * e
            p[i + 2] += nz * e
            p[j + 1] -= ny * e
            p[j + 2] -= nz * e
            continue
          }
          const g = p[a * 3 + axis] - p[b * 3 + axis]
          const e = g < lo ? (lo - g) / 2 : g > hi ? (hi - g) / 2 : 0
          if (!e) continue
          if (w[a]) p[a * 3 + axis] += e
          if (w[b]) p[b * 3 + axis] -= e
        }
        if (collide) {
          for (let i = 0; i < n; i++) {
            if (!w[i]) continue
            const k = i * 3
            out[0] = p[k]
            out[1] = p[k + 1]
            out[2] = p[k + 2]
            if (!collide(out, i)) continue
            for (let o = 0; o < 3; o++) {
              p[k + o] = out[o]
              q[k + o] += (p[k + o] - q[k + o]) * friction
            }
          }
        }
      }
    }
    this.pos = Array.from(p)
    return this
  }
  // 縫い目のぎざつきをならす
  relax(times, k = .5) {
    const n = this.pos.length / 3, near = Array.from({ length: n }, () => new Set())
    for (const [a, b, , soft] of this.links) if (!soft) {
      near[a].add(b)
      near[b].add(a)
    }
    for (let t = 0; t < times; t++) {
      const src = this.pos.slice()
      for (let i = 0; i < n; i++) {
        if (this.pin.has(i)) continue
        for (let o = 0; o < 3; o++) {
          let sum = 0
          for (const j of near[i]) sum += src[j * 3 + o]
          this.pos[i * 3 + o] += (sum / near[i].size - src[i * 3 + o]) * k
        }
      }
    }
  }
}

const capsule = (p, ax, ay, az, bx, by, bz, r) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az
  const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy + (p[2] - az) * dz) / (dx * dx + dy * dy + dz * dz)))
  const x = p[0] - ax - dx * t, y = p[1] - ay - dy * t, z = p[2] - az - dz * t, d = Math.hypot(x, y, z)
  if (d >= r) return false
  const k = r / (d || 1e-6)
  p[0] = ax + dx * t + x * k
  p[1] = ay + dy * t + y * k
  p[2] = az + dz * t + z * k
  return true
}
// 角の丸い箱の上面と側面
const slab = (p, hx, hz, top, r) => {
  if (p[1] > top) return false
  const qx = Math.abs(p[0]) - hx + r, qz = Math.abs(p[2]) - hz + r, qy = p[1] - top + r
  const mx = Math.max(qx, 0), mz = Math.max(qz, 0), my = Math.max(qy, 0), d = Math.hypot(mx, my, mz)
  if (d >= r) return false
  if (d > 1e-6) {
    const k = r / d
    if (qx > 0) p[0] = Math.sign(p[0]) * (hx - r + mx * k)
    if (qz > 0) p[2] = Math.sign(p[2]) * (hz - r + mz * k)
    if (qy > 0) p[1] = top - r + my * k
    return true
  }
  const ex = -qx, ez = -qz, ey = -qy
  if (ey <= ex && ey <= ez) p[1] = top
  else if (ex < ez) p[0] = Math.sign(p[0]) * hx
  else p[2] = Math.sign(p[2]) * hz
  return true
}

const inside = (poly, x, y) => {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i], [c, d] = poly[j]
    if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) hit = !hit
  }
  return hit
}
const nearest = (poly, x, y) => {
  let best = Infinity, out = [x, y]
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[j], [c, d] = poly[i], dx = c - a, dy = d - b
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy))), px = a + dx * t, py = b + dy * t
    const e = (px - x) ** 2 + (py - y) ** 2
    if (e < best) {
      best = e
      out = [px, py]
    }
  }
  return out
}

// 型紙を格子で切り、前身頃と後身頃を脇と肩で縫い合わせる。split は前を開く長さ
function garment({ front, back, step, open, split = 0, gap = .03 }) {
  const c = new Cloth(), half = [...front, ...back]
  const x0 = Math.min(...half.map(p => p[0])), x1 = Math.max(...half.map(p => p[0])), y0 = Math.min(...half.map(p => p[1])), y1 = Math.max(...half.map(p => p[1]))
  const nx = Math.round((x1 - x0) / step / 2) * 2, ny = Math.round((y1 - y0) / step), sx = (x1 - x0) / nx, sy = (y1 - y0) / ny
  const at = (i, j) => [x0 + i * sx, y0 + j * sy], mid = nx / 2
  const panel = (poly, side) => {
    const cells = new Set(), ids = new Map(), use = new Map()
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const [x, y] = at(i + .5, j + .5)
      if (!inside(poly, x, y)) continue
      cells.add(i + j * 1000)
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) use.set(i + a + (j + b) * 1000, (use.get(i + a + (j + b) * 1000) ?? 0) + 1)
    }
    const spot = key => {
      const i = key % 1000, j = Math.floor(key / 1000), [x, y] = at(i, j)
      return use.get(key) === 4 ? [x, y] : nearest(poly, x, y)
    }
    return { cells, ids, use, spot, side, poly }
  }
  const F = panel(front, 1), B = panel(back, -1)
  const vertex = (P, key, right) => {
    const cut = P === F && split && key % 1000 === mid && P.spot(key)[1] > y1 - split - .3 * 0 && Math.floor(key / 1000) * sy + y0 < 9
    const name = key + (cut && right ? 'r' : '')
    if (P.ids.has(name)) return P.ids.get(name)
    const [x, y] = P.spot(key), other = P === F ? B : F
    const edge = P.use.get(key) < 4 && other.use.has(key) && other.use.get(key) < 4
    if (edge && !open(x, y) && other.ids.has(String(key))) {
      const id = other.ids.get(String(key))
      P.ids.set(name, id)
      return id
    }
    const seam = edge && !open(x, y)
    const id = c.add(x, y, seam ? 0 : P.side * gap / 2, x, y)
    P.ids.set(name, id)
    return id
  }
  for (const P of [B, F]) {
    for (const cell of P.cells) {
      const i = cell % 1000, right = i >= mid
      const [a, b, d, e] = [cell, cell + 1, cell + 1000, cell + 1001].map(k => vertex(P, k, right))
      const flip = (i + Math.floor(cell / 1000)) % 2
      const list = flip ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]]
      for (const t of list) c.tri.push(...(P.side > 0 ? t : [t[0], t[2], t[1]]))
    }
  }
  for (const [name, id] of F.ids) {
    const other = B.ids.get(name.replace('r', ''))
    if (other !== undefined && other !== id) c.pairs.push([id, other, 2, .004, .3])
  }
  return c
}

const mirror = list => [...list, ...list.slice().reverse().filter(([x]) => x > 1e-6).map(([x, y]) => [-x, y])]
const curve = (a, b, c, n = 7) => Array.from({ length: n }, (_, i) => {
  const t = i / (n - 1), u = 1 - t
  return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]
})
const pieces = {}
const save = (name, c) => {
  pieces[name] = c
  const y = c.pos.filter((_, i) => i % 3 === 1)
  console.log(name.padEnd(10), '頂点', c.pos.length / 3, '高さ', Math.min(...y).toFixed(3), Math.max(...y).toFixed(3))
}
// 肩の縫い目を衣紋掛けに載せて留める
const hang = (c, from, reach, drop, r) => {
  for (let i = 0; i < c.pos.length / 3; i++) {
    const x = Math.abs(c.pos[i * 3]), y = c.pos[i * 3 + 1]
    if (c.pos[i * 3 + 2] || x < from || x > reach || y < -.16) continue
    c.pos[i * 3 + 1] = -.012 - (drop - .012) * x / reach + r
    c.pin.add(i)
  }
}
const hanger = (p, reach = .2, drop = .075, r = .011) => {
  let hit = false
  for (const s of [-1, 1]) hit = capsule(p, 0, -.012, 0, s * reach, -drop, 0, r) || hit
  return hit
}

// T シャツ三種。丈と身幅を少しずつ変える
for (const [name, w, long, sleeve] of [['teeA', .25, .7, .19], ['teeB', .262, .72, .205], ['teeC', .24, .67, .18]]) {
  const side = [[w, -long], [w - .008, -.26], [w + sleeve - .03, -.34], [w + sleeve + .03, -.21], [.21, -.055]]
  const front = mirror([[0, -long], ...side, ...curve([.085, 0], [.07, -.095], [0, -.1])])
  const back = mirror([[0, -long], ...side, ...curve([.085, 0], [.06, -.022], [0, -.024])])
  const open = (x, y) => y < -long + .012 || (Math.abs(x) > w + .03 && y - (-.34 + (Math.abs(x) - w - sleeve + .03) * 2.17) < .02) || (Math.abs(x) < .088 && y > -.12)
  const c = garment({ front, back, step: .0125, open })
  c.weave(26)
  hang(c, .08, .2, .075, .011)
  const lean = rand() * 6
  c.run({ steps: 260, collide: p => hanger(p), push: (x, y, z, t) => [Math.sin(y * 7 + lean) * .5 * (1 - t), 0, Math.sin(x * 9 + t * 8 + lean) * 1.1 * (1 - t) + Math.cos(y * 11 + lean) * .4] })
  c.relax(2)
  save(name, c)
}

// 上着二着。前を開けて掛ける
for (const [name, w, long, arm] of [['coat', .275, .98, .6], ['jacket', .27, .68, .58]]) {
  const side = [[w + .012, -long], [w, -.3], [w + .13, -arm - .12], [w + .225, -arm - .07], [.235, -.07]]
  const front = mirror([[0, -long], ...side, ...curve([.085, 0], [.075, -.08], [0, -.1])])
  const back = mirror([[0, -long], ...side, ...curve([.085, 0], [.06, -.015], [0, -.018])])
  const open = (x, y) => y < -long + .014 || (Math.abs(x) > w + .1 && y < -arm - .055) || (Math.abs(x) < .088 && y > -.12)
  const c = garment({ front, back, step: .0145, open, split: 1, gap: .05 })
  c.weave(5)
  hang(c, .08, .215, .085, .017)
  // 壁に掛けるので後ろは平らに当たる
  c.run({ steps: 280, gravity: 12, collide: p => {
    let hit = hanger(p, .215, .085, .017)
    if (p[2] < -.052) {
      p[2] = -.052
      hit = true
    }
    return hit
  }, push: (x, y, z, t) => [x * -1.2, 0, Math.sin(x * 11 + y * 5) * .7 - .5] })
  c.relax(4)
  save(name, c)
}

const sheetOf = (w, d, step, height, uvw = 1) => {
  const c = new Cloth(), nx = Math.round(w / step), nz = Math.round(d / step)
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = (i / nx - .5) * w, z = (j / nz - .5) * d
    c.add(x, height(x, z), z, x * uvw, z * uvw)
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, e = a + nx + 1, f = e + 1
    c.tri.push(...((i + j) % 2 ? [a, e, f, a, f, b] : [a, e, b, b, e, f]))
  }
  return Object.assign(c, { nx, nz })
}
// 上下二枚を縁で縫い、空気で膨らませる
const cushion = (w, d, step, y, shape = (x, z) => [x, z]) => {
  const c = new Cloth(), nx = Math.round(w / step), nz = Math.round(d / step), ids = [[], []]
  for (const side of [0, 1]) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const rim = !i || !j || i === nx || j === nz
    if (side && rim) {
      ids[1].push(ids[0][j * (nx + 1) + i])
      continue
    }
    const x = (i / nx - .5) * w, z = (j / nz - .5) * d, [sx, sz] = shape(x, z)
    ids[side].push(c.add(sx, y + (rim ? 0 : side ? -.006 : .006), sz, x, z))
  }
  for (const side of [0, 1]) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const at = j * (nx + 1) + i, [a, b, e, f] = [at, at + 1, at + nx + 1, at + nx + 2].map(k => ids[side][k])
    const list = (i + j) % 2 ? [a, e, f, a, f, b] : [a, e, b, b, e, f]
    if (side) for (let k = 0; k < 6; k += 3) c.tri.push(list[k], list[k + 2], list[k + 1])
    else c.tri.push(...list)
  }
  return Object.assign(c, { ids, nx, nz })
}

// 敷布団カバー。寝台の原点はマットレスの中心、天面は 0
const bed = { hx: .965, hz: .505 }
{
  const c = sheetOf(2.1, 1.18, .017, () => .03)
  for (let j = 0; j <= c.nz; j++) for (let i = 0; i <= c.nx; i++) if (!i || !j || i === c.nx || j === c.nz) c.pin.add(j * (c.nx + 1) + i)
  c.weave(14, 1.002)
  // 縁をマットレスの脇へ引き込む
  for (const i of c.pin) {
    c.pos[i * 3] = Math.max(-bed.hx - .006, Math.min(bed.hx + .006, c.pos[i * 3]))
    c.pos[i * 3 + 2] = Math.max(-bed.hz - .006, Math.min(bed.hz + .006, c.pos[i * 3 + 2]))
    c.pos[i * 3 + 1] = -.1
  }
  c.run({ steps: 170, gravity: 14, friction: .86, collide: p => {
    const hit = slab(p, bed.hx, bed.hz, 0, .05), ex = Math.abs(p[0]) - bed.hx - .004, ez = Math.abs(p[2]) - bed.hz - .004
    if (ex > 0) p[0] -= Math.sign(p[0]) * ex
    if (ez > 0) p[2] -= Math.sign(p[2]) * ez
    return hit || ex > 0 || ez > 0
  }, push: (x, y, z, t) => [Math.sin(z * 8 + 1) * 5 * (1 - t) ** 2, 0, Math.sin(x * 5) * 6 * (1 - t) ** 2] })
  save('sheet', c)
}
// 掛け布団。少し寄せて置き、中綿の厚みを保ったまま落とす
{
  const w = 1.52, d = 1.5, c = cushion(w, d, .017, .1, (x, z) => [x * .87 - .25 + Math.sin(z * 4 + 1) * .035, z * .88 + .16 + Math.sin(x * 5) * .03])
  for (let j = 1; j < c.nz; j++) for (let i = 1; i < c.nx; i++) {
    const k = j * (c.nx + 1) + i, e = Math.min(i, j, c.nx - i, c.nz - j) / 5
    const full = (.038 + .05 * noise(i * .1, j * .1) + .03 * noise(i * .22 + 9, j * .22)) * Math.min(1, .25 + e * .75)
    c.pairs.push([c.ids[0][k], c.ids[1][k], 3, full * .62, full])
  }
  c.weave(22)
  c.run({ steps: 330, gravity: 8, pressure: 2600, friction: .7, drag: .97, collide: p => {
    let hit = slab(p, bed.hx + .016, bed.hz + .018, .014, .06)
    // 壁側は壁で止まる
    if (p[2] < -.527) {
      p[2] = -.527
      hit = true
    }
    if (p[1] < -.43) {
      p[1] = -.43
      hit = true
    }
    return hit
  }, push: (x, y, z, t) => t < .45 ? [(noise(z * 9, 3 + x * 4) - .5) * 44 * (.45 - t) / .45, 0, (noise(x * 9, 7 + z * 4) - .5) * 44 * (.45 - t) / .45] : [0, 0, 0] })
  save('duvet', c)
}
// 枕とクッション。頭や腰が乗った跡を残す
for (const [name, w, d, fill, press] of [['pillow', .66, .44, 42000, .13], ['cushionA', .46, .46, 52000, .1], ['cushionB', .5, .5, 36000, .13], ['cushionC', .5, .5, 36000, .16]]) {
  const c = cushion(w, d, .0125, .08)
  c.weave(3)
  const lean = rand() * 5
  c.run({ steps: 200, gravity: 6, pressure: fill, drag: .97, friction: .5, collide: p => {
    let hit = false
    if (p[1] < 0) {
      p[1] = 0
      hit = true
    }
    return hit
  }, push: (x, y, z, t) => {
    const r = Math.hypot(x - .02, z + .03) / press
    return [Math.sin(z * 12 + lean) * 4 * (1 - t), t > .25 && t < .92 ? -60 * Math.exp(-r * r) : 0, Math.sin(x * 9 + lean) * 4 * (1 - t)]
  } })
  save(name, c)
}
// 竿に二つ折りで掛けたタオル
{
  const c = sheetOf(.36, 1.02, .0125, () => .03)
  for (let j = 0; j <= c.nz; j++) for (let i = 0; i <= c.nx; i++) {
    const k = (j * (c.nx + 1) + i) * 3
    if (j === Math.round(c.nz * .44)) c.pin.add(k / 3)
    c.pos[k + 2] += .06
    if (c.pin.has(k / 3)) c.pos[k + 1] = .0185 + Math.sin(i * .5) * .0004
  }
  for (const k of c.pin) c.pos[k * 3 + 2] = 0
  c.weave(4)
  c.run({ steps: 330, friction: .75, collide: p => capsule(p, -.4, 0, 0, .4, 0, 0, .018), push: (x, y, z, t) => [0, 0, Math.sin(x * 22 + y * 3) * 1.3] })
  save('towel', c)
}
// 膝に掛けるブランケット。布団の形を高さの格子に写して受ける
{
  const duvet = pieces.duvet, size = .012, cols = 180, rows = 150, ground = new Float64Array(cols * rows).fill(-.43)
  const cell = (x, z) => [Math.floor((x + 1.08) / size), Math.floor((z + .6) / size)]
  for (let t = 0; t < duvet.tri.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => duvet.pos.slice(duvet.tri[t + k] * 3, duvet.tri[t + k] * 3 + 3))
    for (let u = 0; u <= 4; u++) for (let v = 0; v <= 4 - u; v++) {
      const w = [u / 4, v / 4, 1 - (u + v) / 4], [x, y, z] = [0, 1, 2].map(k => a[k] * w[0] + b[k] * w[1] + c[k] * w[2]), [i, j] = cell(x, z)
      if (i >= 0 && j >= 0 && i < cols && j < rows) ground[j * cols + i] = Math.max(ground[j * cols + i], y)
    }
  }
  const level = (x, z) => {
    const [i, j] = cell(x, z)
    return i < 0 || j < 0 || i >= cols || j >= rows ? -.43 : Math.max(ground[j * cols + i], Math.abs(x) < bed.hx + .02 && Math.abs(z) < bed.hz + .02 ? .012 : -.43)
  }
  // 膝を立てて座る人の脚。src/reader.ts の姿勢と揃える
  const limbs = [[.65, .1, .07, .38, .343, .07, .075], [.38, .343, .07, .015, .16, .062, .056], [.015, .16, .062, -.08, .09, .06, .05],
    [.65, .1, -.07, .349, .303, -.07, .075], [.349, .303, -.07, -.03, .15, -.062, .056], [-.03, .15, -.062, -.125, .09, -.06, .05], [.68, .1, -.07, .68, .1, .07, .125], [.7, .12, 0, .78, .4, 0, .12]]
  // throw は脚に掛けた形、spread は立つ時に足元へ寄せた形。頂点の並びを揃えて行き来させる
  for (const [name, legs, height, shift, squeeze, yaw] of [['throw', limbs, .47, .16, .99, .07], ['spread', [], .2, -.46, .8, -.16]]) {
    const c = sheetOf(1.02, .96, .0145, () => height)
    for (let i = 0; i < c.pos.length; i += 3) {
      const x = c.pos[i], z = c.pos[i + 2]
      if (!legs.length) c.pos[i + 1] += Math.sin(x * 34 + z * 5) * .022
      c.pos[i] = x * squeeze + shift + z * yaw
      c.pos[i + 2] = z * .99 - x * yaw + .015
    }
    c.weave(4)
    c.run({ steps: 300, friction: .72, gravity: 8, collide: p => {
      let hit = false
      for (const l of legs) hit = capsule(p, ...l) || hit
      if (p[2] < -.527) {
        p[2] = -.527
        hit = true
      }
      const g = level(p[0], p[2]) + .009
      if (p[1] >= g) return hit
      if (g - p[1] < (p[2] > .47 ? .01 : .05)) p[1] = g
      else {
        // 布団の脇では外へ逃がす
        let z = p[2]
        while (level(p[0], z) + .009 > p[1] && z < 1) z += .004
        p[2] = z
      }
      return true
    }, push: (x, y, z, t) => [(noise(z * 7, 2) - .5) * 14 * (1 - t), 0, (noise(x * 9, 5) - .5) * 10 * (1 - t)] })
    save(name, c)
  }
}

// 縁をたどる。袋物は縫い目、そのほかは布の切れ目
const rims = c => {
  if (c.ids) {
    const { nx, nz } = c, top = c.ids[0], ring = []
    for (let i = 0; i < nx; i++) ring.push(top[i])
    for (let j = 0; j < nz; j++) ring.push(top[j * (nx + 1) + nx])
    for (let i = nx; i > 0; i--) ring.push(top[nz * (nx + 1) + i])
    for (let j = nz; j > 0; j--) ring.push(top[j * (nx + 1)])
    return [ring]
  }
  const next = new Map(), seen = new Set()
  for (let t = 0; t < c.tri.length; t += 3) for (let k = 0; k < 3; k++) seen.add(c.tri[t + k] * 1e6 + c.tri[t + (k + 1) % 3])
  for (const e of seen) {
    const a = Math.floor(e / 1e6), b = e % 1e6
    if (!seen.has(b * 1e6 + a)) next.set(a, b)
  }
  const out = []
  while (next.size) {
    const ring = []
    let at = next.keys().next().value
    while (next.has(at)) {
      const to = next.get(at)
      next.delete(at)
      ring.push(at)
      at = to
    }
    if (ring.length > 8) out.push(ring)
  }
  return out
}

const head = {}, chunks = []
let offset = 0
for (const [name, c] of Object.entries(pieces)) {
  const n = c.pos.length / 3, lo = [0, 1, 2].map(k => Math.min(...c.pos.filter((_, i) => i % 3 === k))), hi = [0, 1, 2].map(k => Math.max(...c.pos.filter((_, i) => i % 3 === k)))
  const scale = Math.max(...hi.map((h, k) => h - lo[k]))
  const pos = Uint16Array.from(c.pos, (v, i) => Math.round((v - lo[i % 3]) / scale * 65535))
  const uv = Float32Array.from(c.uv), index = Uint16Array.from(c.tri)
  if (n > 65535) throw Error(name + ' 的顶点太多')
  head[name] = { n, tri: index.length, lo, scale, offset, rims: rims(c) }
  for (const a of [uv, pos, index]) {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4
    chunks.push(b, Buffer.alloc(pad))
    offset += b.length + pad
  }
}
const json = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - json.length % 4) % 4, 32), size = Buffer.alloc(4)
size.writeUInt32LE(json.length + pad.length)
const packed = zstdCompressSync(Buffer.concat([size, json, pad, ...chunks]), { params: { [constants.ZSTD_c_compressionLevel]: 19, [constants.ZSTD_c_contentSizeFlag]: 1 } })
await writeFile(new URL('../public/cloth.bin.zst', import.meta.url), packed)
console.log('cloth.bin', (offset / 1024).toFixed(0), 'KB →', (packed.length / 1024).toFixed(0), 'KB')

// 4 階の歩ける場所。家具の当たりから升目を作り、道を探す
import { bath, door, elevator, glass, hall, privy, room, units } from '../layout'
import { obstacles } from '../parts'

export type Point = [x: number, z: number]
const cell = .1, x0 = -9.1, z0 = -6.3, nx = 122, nz = 128, body = .15
type Gate = 'entry' | 'privy' | 'gateA' | 'gateW' | 'gateD'
// 戸口。壁を抜けられるのはここだけ
const ways: { gate: Gate, x0: number, x1: number, z0: number, z1: number }[] = [
  { gate: 'entry', x0: hall.x1 - .3, x1: room.x0 + .3, z0: door.z - .2, z1: door.z + .2 },
  { gate: 'privy', x0: privy.x - .15, x1: privy.x + .15, z0: room.z1 - .3, z1: bath.z0 + .3 },
  ...([['gateA', 'atelier'], ['gateW', 'washitsu'], ['gateD', 'darkroom']] as const).map(([gate, name]) => {
    const { x, z } = units[name].door, u = units[name]
    return { gate, x0: x < -4 ? u.x1 - .3 : hall.x1 - .3, x1: x < -4 ? hall.x0 + .3 : u.x0 + .3, z0: z - .2, z1: z + .2 }
  }),
]
// 部屋の中の仕切り。gap の間だけ通れて、見通せる
const screens = [{ x: -5.95, z0: units.darkroom.z0, z1: units.darkroom.z1, gap: [2.18, 3.08] }, { x: -6.42, z0: units.washitsu.z0, z1: units.washitsu.z1, gap: [-3.35, -1.85] }]
const areas = [room, hall, bath, units.atelier, units.washitsu, units.darkroom]
const inside = (x: number, z: number, m: number) => areas.some(a => x > a.x0 + m && x < a.x1 - m && z > a.z0 + m && z < a.z1 - m)

export function navigation() {
  // 家具だけを見る。開け閉めで動く戸、立っている人の当たりは入れない
  const solid = obstacles.filter(o => !o.top && o.z < 50 && !ways.some(w => Math.abs(o.x - (w.x0 + w.x1) / 2) < .4 && Math.abs(o.z - (w.z0 + w.z1) / 2) < .4) && !(Math.abs(o.x - glass.x) < .1 && o.z > bath.z0))
  const free = new Uint8Array(nx * nz), at = (i: number, k: number) => k * nx + i
  const px = (i: number) => x0 + (i + .5) * cell, pz = (k: number) => z0 + (k + .5) * cell
  const way = (x: number, z: number) => ways.find(w => x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1)
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = px(i), z = pz(k)
    free[at(i, k)] = +(!!way(x, z) || inside(x, z, body) && !solid.some(o => Math.abs(x - o.x) < o.w + body && Math.abs(z - o.z) < o.d + body))
  }
  const near = (x: number, z: number) => {
    const ci = Math.floor((x - x0) / cell), ck = Math.floor((z - z0) / cell)
    let best = -1, score = Infinity
    for (let r = 0; r < 14 && best < 0; r++) for (let k = -r; k <= r; k++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(k)) !== r) continue
      const a = ci + i, b = ck + k
      if (a < 0 || b < 0 || a >= nx || b >= nz || !free[at(a, b)]) continue
      // 壁の向こうの升を拾わない
      const d = Math.hypot(px(a) - x, pz(b) - z)
      if (d < score && clear([x, z], [px(a), pz(b)], () => true)) [best, score] = [at(a, b), d]
    }
    return best
  }
  // 壁越しに見通せるか。家具の高さは気にしない。戸は open に従う
  function clear(a: Point, b: Point, open: (g: Gate) => boolean) {
    for (const s of screens) if ((a[0] - s.x) * (b[0] - s.x) < 0) {
      const z = a[1] + (b[1] - a[1]) * (s.x - a[0]) / (b[0] - a[0])
      if (z > s.z0 && z < s.z1 && (z < s.gap[0] || z > s.gap[1])) return false
    }
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(long / .04))
    for (let i = 0; i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n
      if (inside(x, z, -.02) && !way(x, z)) continue
      // 開口部は升目用の通り道より広い
      const w = ways.find(w => w.gate === 'privy' ? Math.abs(x - privy.x) < privy.w / 2 && z > w.z0 && z < w.z1 : x > w.x0 && x < w.x1 && Math.abs(z - (w.z0 + w.z1) / 2) < door.w / 2)
      if (w ? !open(w.gate) : z < elevator.z0 - .1 || Math.abs(x - elevator.x) > elevator.w / 2) return false
    }
    return true
  }
  const cost = new Float32Array(nx * nz), from = new Int32Array(nx * nz), done = new Uint8Array(nx * nz)
  const steps = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]]
  // 線分が触れる升をすべて調べる。間を空けて拾うと、壁の角を見落とす
  const straight = (a: number, b: number) => {
    const ax = a % nx, az = Math.floor(a / nx), bx = b % nx, bz = Math.floor(b / nx), dx = bx - ax, dz = bz - az, reach = (Math.abs(dx) + Math.abs(dz)) / 2 + 1e-6
    for (let k = Math.min(az, bz); k <= Math.max(az, bz); k++) for (let i = Math.min(ax, bx); i <= Math.max(ax, bx); i++)
      if (!free[at(i, k)] && Math.abs((i - ax) * dz - (k - az) * dx) <= reach) return false
    return true
  }
  return {
    free: (x: number, z: number) => !!free[at(Math.floor((x - x0) / cell), Math.floor((z - z0) / cell))],
    clear,
    // どの戸口に居るか
    gate: (x: number, z: number) => way(x, z)?.gate ?? null,
    path(a: Point, b: Point): Point[] | null {
      const s = near(...a), e = near(...b)
      if (s < 0 || e < 0) return null
      cost.fill(Infinity)
      done.fill(0)
      cost[s] = 0
      from[s] = -1
      const heap: [number, number][] = [[0, s]], ex = e % nx, ez = Math.floor(e / nx)
      const push = (v: [number, number]) => {
        let i = heap.push(v) - 1
        while (i && heap[(i - 1) >> 1][0] > heap[i][0]) {
          const p = (i - 1) >> 1
          ;[heap[p], heap[i]] = [heap[i], heap[p]]
          i = p
        }
      }
      const pop = () => {
        const top = heap[0], last = heap.pop()!
        if (heap.length) {
          heap[0] = last
          for (let i = 0; ;) {
            let m = i
            for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c
            if (m === i) break
            ;[heap[m], heap[i]] = [heap[i], heap[m]]
            i = m
          }
        }
        return top[1]
      }
      while (heap.length) {
        const c = pop()
        if (c === e) break
        if (done[c]) continue
        done[c] = 1
        const ci = c % nx, ck = Math.floor(c / nx)
        for (const [di, dk, d] of steps) {
          const i = ci + di, k = ck + dk
          if (i < 0 || k < 0 || i >= nx || k >= nz || !free[at(i, k)] || di && dk && (!free[at(ci + di, ck)] || !free[at(ci, ck + dk)])) continue
          const n = at(i, k), g = cost[c] + d
          if (g >= cost[n]) continue
          cost[n] = g
          from[n] = c
          push([g + Math.hypot(i - ex, k - ez), n])
        }
      }
      if (cost[e] === Infinity) return null
      const line: number[] = []
      for (let c = e; c >= 0; c = from[c]) line.unshift(c)
      // まっすぐ行ける所は角を省く
      const out: Point[] = []
      for (let i = 0; i < line.length - 1;) {
        let j = line.length - 1
        while (j > i + 1 && !straight(line[i], line[j])) j--
        i = j
        out.push([px(line[i] % nx), pz(Math.floor(line[i] / nx))])
      }
      return out
    },
  }
}
export type Nav = ReturnType<typeof navigation>

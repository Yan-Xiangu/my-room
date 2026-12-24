import * as T from 'three'

export type Ring = { w: number, d: number, r: number, y: number, z?: number }

function outline({ w, d, r, y, z = 0 }: Ring, steps: number) {
  const out: number[][] = []
  r = Math.min(r, w / 2, d / 2)
  for (const [sx, sz, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
    for (let i = 0; i <= steps; i++) {
      const a = (from + i / steps) * Math.PI / 2
      out.push([sx * (w / 2 - r) + Math.cos(a) * r, y, z + sz * (d / 2 - r) + Math.sin(a) * r])
    }
  }
  return out
}

// 角丸の断面を下から順に積む。上下の面は縁を割ってくっきりさせる
export function loft(rings: Ring[], steps = 3, capped = true) {
  const pos: number[] = [], index: number[] = []
  const loops = rings.map(r => outline(r, steps)), n = loops[0].length
  loops.forEach(l => l.forEach(p => pos.push(...p)))
  for (let k = 0; k < loops.length - 1; k++) {
    for (let i = 0; i < n; i++) {
      const a = k * n + i, b = k * n + (i + 1) % n
      index.push(a, a + n, b, b, a + n, b + n)
    }
  }
  if (capped) for (const [ring, up] of [[rings.length - 1, true], [0, false]] as const) {
    const at = pos.length / 3, { y, z = 0 } = rings[ring]
    loops[ring].forEach(p => pos.push(...p))
    pos.push(0, y, z)
    for (let i = 0; i < n; i++) {
      const a = at + i, b = at + (i + 1) % n
      up ? index.push(a, at + n, b) : index.push(a, b, at + n)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

export function region(w: number, h: number, u0: number, v0: number, u1: number, v1: number) {
  const g = new T.PlaneGeometry(w, h)
  g.attributes.uv = new T.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2)
  return g
}

// 角の丸いクッション。bend で座面や背もたれの反りを付ける
export function padded(w: number, h: number, d: number, bend?: (p: T.Vector3) => void, square = .36) {
  const g = new T.SphereGeometry(1, 56, 36)
  const p = g.attributes.position, v = new T.Vector3()
  const pow = (n: number, e: number) => Math.sign(n) * Math.abs(n) ** e
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    v.set(pow(v.x, square) * w / 2, pow(v.y, .62) * h / 2, pow(v.z, square) * d / 2)
    bend?.(v)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

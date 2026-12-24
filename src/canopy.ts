import * as T from 'three'
import { texture3D, vec3, float, clamp } from 'three/tsl'
import { roof, street } from './layout'

// 街の各点から空がどれだけ見えるか。高さ地図を一度だけ走査して三次元の格子に焼く
const lo = [-14, street, -132], hi = [212, 44.5, 132], grid = [72, 16, 88]
const box = { x: lo[0], z: lo[2], w: 280, d: 264 }

function heights(city: T.Object3D) {
  const map = new Float32Array(box.w * box.d).fill(street)
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  city.updateMatrixWorld(true)
  city.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const p = o.geometry.attributes.position, index = o.geometry.index!
    const leafy = (o.material as T.Material).alphaTest > 0
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(p, index.getX(i)).applyMatrix4(o.matrixWorld)
      b.fromBufferAttribute(p, index.getX(i + 1)).applyMatrix4(o.matrixWorld)
      c.fromBufferAttribute(p, index.getX(i + 2)).applyMatrix4(o.matrixWorld)
      const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
      // 電線のような細いものは数えない
      if (Math.abs(area) < .25) continue
      const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x) - box.x)), x1 = Math.min(box.w - 1, Math.ceil(Math.max(a.x, b.x, c.x) - box.x))
      const z0 = Math.max(0, Math.floor(Math.min(a.z, b.z, c.z) - box.z)), z1 = Math.min(box.d - 1, Math.ceil(Math.max(a.z, b.z, c.z) - box.z))
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const px = x + .5 + box.x, pz = z + .5 + box.z
        const u = ((px - a.x) * (c.z - a.z) - (c.x - a.x) * (pz - a.z)) / area
        const v = ((b.x - a.x) * (pz - a.z) - (px - a.x) * (b.z - a.z)) / area
        if (u < 0 || v < 0 || u + v > 1) continue
        const y = a.y + (b.y - a.y) * u + (c.y - a.y) * v - (leafy ? 2.2 : 0), k = z * box.w + x
        if (y > map[k]) map[k] = y
      }
    }
  })
  // 自分の建物。屋上の床より少し上まで (手すり壁の分)
  for (let z = -7; z < 7; z++) for (let x = -10; x < 5; x++) map[(z - box.z) * box.w + x - box.x] = roof.y + .5
  return map
}

export function canopy(city: T.Object3D) {
  const map = heights(city)
  const rays: number[][] = []
  for (let i = 0; i < 44; i++) {
    const y = (i + .5) / 44, r = Math.sqrt(1 - y * y), a = i * 2.39996
    rays.push([Math.cos(a) * r, y, Math.sin(a) * r])
  }
  const [nx, ny, nz] = grid, data = new Uint16Array(nx * ny * nz * 4)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = lo[0] + (hi[0] - lo[0]) * (i + .5) / nx, y = lo[1] + (hi[1] - lo[1]) * (j + .5) / ny, z = lo[2] + (hi[2] - lo[2]) * (k + .5) / nz
    const sum = [0, 0, 0, 0]
    for (const [dx, dy, dz] of rays) {
      let open = 1, t = 1.2
      for (let s = 0; s < 18; s++) {
        const qy = y + dy * t
        if (qy > 60) break
        const mx = Math.floor(x + dx * t - box.x), mz = Math.floor(z + dz * t - box.z)
        if (mx < 0 || mz < 0 || mx >= box.w || mz >= box.d) break
        if (map[mz * box.w + mx] > qy) {
          open = 0
          break
        }
        t *= 1.27
      }
      sum[0] += dx * open
      sum[1] += dy * open
      sum[2] += dz * open
      sum[3] += open
    }
    const at = (k * nx * ny + j * nx + i) * 4
    for (let c = 0; c < 4; c++) data[at + c] = T.DataUtils.toHalfFloat(sum[c] / rays.length)
  }
  const field = new T.Data3DTexture(data, nx, ny, nz)
  field.format = T.RGBAFormat
  field.type = T.HalfFloatType
  field.minFilter = field.magFilter = T.LinearFilter
  field.needsUpdate = true
  // 法線の向きから見える空の割合。真上が開けていれば 1
  return (at: any, n: any): any => {
    const st: any = at.add(n.mul(1.7)).sub(vec3(lo[0], lo[1], lo[2])).div(vec3(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]))
    const s: any = texture3D(field, clamp(st, 0, 1)).level(float(0))
    return clamp(s.w.mul(.5).add(s.xyz.dot(n)), 0, 1)
  }
}
export type Openness = ReturnType<typeof canopy>

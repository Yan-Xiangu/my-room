import * as T from 'three'

const white = new T.Color(1, 1, 1)
const position = new T.Vector3(), normal = new T.Vector3(), local = new T.Vector3(), scale = new T.Vector3()
const size = new T.Vector3()
const matrix = new T.Matrix4(), inverse = new T.Matrix4(), normalMatrix = new T.Matrix3()

type Bucket = { material: T.MeshStandardMaterial, painted: boolean, meshes: T.Mesh[] }

const glowing = (m: T.MeshStandardMaterial) => !!m.emissive?.getHex() && m.emissiveIntensity > 0
const plain = (m: T.MeshStandardMaterial) =>
  !m.map && !m.transparent && !m.userData.dress && !m.userData.layer && !glowing(m) && m.side === T.FrontSide

// 長辺を U に取り、メートル単位の UV を振る
function metricUV(out: Float32Array, at: number, metres: number, seed: number) {
  const ax = Math.abs(normal.x), ay = Math.abs(normal.y), az = Math.abs(normal.z)
  let a: number, b: number, long: boolean
  if (ay >= ax && ay >= az) { a = local.x; b = local.z; long = size.x >= size.z }
  else if (ax >= az) { a = local.z; b = local.y; long = size.z >= size.y }
  else { a = local.x; b = local.y; long = size.x >= size.y }
  out[at] = (long ? a : b) / metres + seed * .37
  out[at + 1] = (long ? b : a) / metres + seed * .61
}

function merge({ material, painted, meshes }: Bucket) {
  let vertices = 0, indices = 0
  for (const { geometry: g } of meshes) {
    vertices += g.attributes.position.count
    indices += g.index?.count ?? g.attributes.position.count
  }
  const pos = new Float32Array(vertices * 3), nor = new Float32Array(vertices * 3), uv = new Float32Array(vertices * 2)
  const index = new Uint32Array(indices)
  const color = painted ? new Float32Array(vertices * 3) : null
  const seeds = material.userData.seeded ? new Float32Array(vertices) : null
  const metres = material.userData.metres as number | undefined
  let v = 0, n = 0
  meshes.forEach((m, id) => {
    const g = m.geometry
    const { position: p, normal: q, uv: t } = g.attributes
    matrix.multiplyMatrices(inverse, m.matrixWorld)
    normalMatrix.getNormalMatrix(matrix)
    scale.setFromMatrixScale(matrix)
    g.computeBoundingBox()
    g.boundingBox!.getSize(size).multiply(scale)
    const tint = (m.material as T.MeshStandardMaterial).color ?? white
    const { roughness, metalness } = m.material as T.MeshStandardMaterial
    for (let i = 0; i < p.count; i++) {
      const k = v + i
      local.fromBufferAttribute(p, i)
      position.copy(local).applyMatrix4(matrix).toArray(pos, k * 3)
      local.multiply(scale)
      normal.fromBufferAttribute(q, i)
      if (painted) {
        uv[k * 2] = roughness
        uv[k * 2 + 1] = metalness
        tint.toArray(color!, k * 3)
      } else if (metres && !m.userData.ownUV) metricUV(uv, k * 2, metres, m.userData.aligned ? 0 : id % 17)
      else if (t) uv.set([t.getX(i), t.getY(i)], k * 2)
      normal.applyMatrix3(normalMatrix).normalize().toArray(nor, k * 3)
      if (seeds) seeds[k] = m.userData.seed ?? 0
    }
    const count = g.index?.count ?? p.count
    for (let i = 0; i < count; i++) index[n + i] = v + (g.index ? g.index.getX(i) : i)
    v += p.count
    n += count
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nor, 3))
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  if (color) g.setAttribute('color', new T.BufferAttribute(color, 3))
  if (seeds) g.setAttribute('seed', new T.BufferAttribute(seeds, 1))
  g.setIndex(new T.BufferAttribute(index, 1))
  return g
}

const painted = new T.MeshStandardMaterial({ vertexColors: true })
painted.userData.painted = true

// 同じ材質を結合する。userData.dynamic の子は個別に結合して動かせるまま残す
export function batch(root: T.Group, chunk = 0) {
  root.updateWorldMatrix(true, true)
  const out = new T.Group()
  out.position.copy(root.position)
  out.quaternion.copy(root.quaternion)
  out.scale.copy(root.scale)
  out.userData = root.userData
  out.name = root.name
  const buckets = new Map<string, Bucket>()
  const moving: T.Group[] = []
  const visit = (o: T.Object3D) => {
    if (o !== root && o.userData.dynamic) {
      moving.push(o as T.Group)
      return
    }
    if (o instanceof T.Mesh) {
      const material = o.material as T.MeshStandardMaterial
      const isPaint = plain(material)
      const zone = chunk ? Math.floor(o.getWorldPosition(position).z / chunk) : 0
      const key = (isPaint ? 'paint' : material.uuid) + '/' + zone
      if (!buckets.has(key)) buckets.set(key, { material: isPaint ? painted : material, painted: isPaint, meshes: [] })
      buckets.get(key)!.meshes.push(o)
    }
    o.children.forEach(visit)
  }
  visit(root)
  inverse.copy(root.matrixWorld).invert()
  for (const b of buckets.values()) {
    const m = new T.Mesh(merge(b), b.material)
    const solid = !b.material.transparent && !b.material.userData.layer && !b.material.userData.airy
    m.castShadow = solid
    m.receiveShadow = true
    out.add(m)
  }
  for (const g of moving) {
    const child = batch(g)
    g.userData.live = child
    out.add(child)
  }
  return out
}

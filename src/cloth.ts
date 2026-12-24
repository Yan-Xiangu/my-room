import * as T from 'three'
import { fetchPacked } from './packed'
import { mesh } from './parts'

type Piece = { n: number, tri: number, lo: number[], scale: number, offset: number, rims: number[][], body: ArrayBuffer }
const pieces = new Map<string, Piece>()

export async function loadCloth(url = import.meta.env.BASE_URL + 'cloth.bin') {
  const raw = await fetchPacked(url, '布料数据缺失，请先执行 npm run drape'), size = new DataView(raw).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size)))
  for (const name in head) pieces.set(name, { ...head[name], body: raw.slice(4 + size + head[name].offset) })
}

// 垂らした布に、縁の折り返しの厚みを足して置く
export function drape(g: T.Object3D, name: string, mat: T.MeshStandardMaterial, hem = .0022, trim: T.Material = mat) {
  const { n, tri, lo, scale, rims, body } = pieces.get(name)!
  const uv = new Float32Array(body, 0, n * 2).slice(), packed = new Uint16Array(body, n * 8, n * 3), pos = new Float32Array(n * 3)
  for (let i = 0; i < n * 3; i++) pos[i] = packed[i] / 65535 * scale + lo[i % 3]
  const metres = mat.userData.metres ?? 1
  for (let i = 0; i < n * 2; i++) uv[i] /= metres
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(pos, 3))
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(body, Math.ceil(n * 6 / 4) * 4 + n * 8, tri), 1))
  geometry.computeVertexNormals()
  mat.side = T.DoubleSide
  const cloth = mesh(g, geometry, mat)
  cloth.userData.ownUV = true
  const edges = rims.map(ring => {
    const line = ring.filter((_, i) => i % 2 === 0).map(i => new T.Vector3().fromArray(pos, i * 3))
    const curve = new T.CatmullRomCurve3(line, true, 'catmullrom', .5)
    mesh(g, new T.TubeGeometry(curve, line.length * 2, hem, 6, true), trim)
    return line
  })
  return { cloth, pos, edges }
}

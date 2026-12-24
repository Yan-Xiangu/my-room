import * as T from 'three'
import { mesh, paint, random, turned } from './parts'

const green = [0x3f6a3a, 0x4c7a41, 0x35592f, 0x5b8748]

function leafMaterial(color: number) {
  const m = new T.MeshStandardMaterial({ color, roughness: .42, side: T.DoubleSide })
  return m
}
const leaves = green.map(leafMaterial)

function bend(shape: T.Shape, curl: number, fold: number) {
  const g = new T.ShapeGeometry(shape, 10)
  const dense = new T.BufferGeometry()
  // 細分してから曲げる
  const src = g.toNonIndexed().attributes.position
  let tris: T.Vector3[] = []
  for (let i = 0; i < src.count; i++) tris.push(new T.Vector3().fromBufferAttribute(src, i))
  for (let pass = 0; pass < 2; pass++) {
    const next: T.Vector3[] = []
    for (let i = 0; i < tris.length; i += 3) {
      const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]]
      const d = a.clone().lerp(b, .5), e = b.clone().lerp(c, .5), f = c.clone().lerp(a, .5)
      next.push(a, d, f, d, b, e, f, e, c, d, e, f)
    }
    tris = next
  }
  const p = new Float32Array(tris.length * 3), n = new Float32Array(tris.length * 3)
  const at = (x: number, y: number, o: T.Vector3) => o.set(x, y, Math.abs(x) * fold - y * y * curl)
  const u = new T.Vector3(), v = new T.Vector3(), o = new T.Vector3()
  tris.forEach((t, i) => {
    at(t.x, t.y, o).toArray(p, i * 3)
    at(t.x + .002, t.y, u).sub(o)
    at(t.x, t.y + .002, v).sub(o)
    u.cross(v).normalize().toArray(n, i * 3)
  })
  dense.setAttribute('position', new T.BufferAttribute(p, 3))
  dense.setAttribute('normal', new T.BufferAttribute(n, 3))
  dense.setAttribute('uv', new T.BufferAttribute(new Float32Array(tris.length * 2), 2))
  return dense
}

function monsteraLeaf() {
  const s = new T.Shape()
  s.moveTo(0, 0)
  const side = (k: number) => {
    const rim: [number, number][] = [[.2, -.1], [.42, .02], [.5, .26], [.47, .5], [.34, .76], [.16, .95]]
    return rim.map(([x, y]) => [x * k, y] as [number, number])
  }
  const right = side(1), left = side(-1).reverse()
  s.quadraticCurveTo(.08, -.12, ...right[0])
  for (let i = 1; i < right.length; i++) {
    const [x, y] = right[i], [px, py] = right[i - 1]
    s.quadraticCurveTo((x + px) / 2 * 1.14, (y + py) / 2, x, y)
    if (i < right.length - 1) {
      s.lineTo(x * .34, y - .06)
      s.lineTo(x * .99, y + .035)
    }
  }
  s.quadraticCurveTo(.07, 1.03, 0, 1.08)
  s.quadraticCurveTo(-.07, 1.03, ...left[0])
  for (let i = 1; i < left.length; i++) {
    const [x, y] = left[i], [px, py] = left[i - 1]
    if (i > 1) {
      s.lineTo(px * .34, py - .06)
      s.lineTo(px * .99, py - .035)
    }
    s.quadraticCurveTo((x + px) / 2 * 1.14, (y + py) / 2, x, y)
  }
  s.quadraticCurveTo(-.08, -.12, 0, 0)
  return bend(s, .28, .22)
}

function simpleLeaf(width: number) {
  const s = new T.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(width, .12, width * .9, .6, 0, 1)
  s.bezierCurveTo(-width * .9, .6, -width, .12, 0, 0)
  return bend(s, .22, .3)
}

const big = monsteraLeaf(), small = simpleLeaf(.34), blade = simpleLeaf(.085)

function place(g: T.Object3D, shape: T.BufferGeometry, mat: T.Material, at: T.Vector3, yaw: number, pitch: number, size: number) {
  const m = mesh(g, shape, mat, at.x, at.y, at.z)
  m.rotation.order = 'YXZ'
  m.rotation.set(pitch, yaw, 0)
  m.scale.setScalar(size)
}

export function pot(g: T.Object3D, x: number, y: number, z: number, r: number, h: number, color: number) {
  turned(g, paint(color, .7), x, y, z, [[0, 0], [r * .74, 0], [r, h * .96], [r * 1.04, h], [r * .92, h], [r * .88, h * .88], [0, h * .88]], 36)
  turned(g, paint(0x3a2a1e, .95), x, y + h * .88, z, [[r * .89, 0], [r * .4, .008], [0, .012]], 20)
}

export function monstera(g: T.Object3D, x: number, y: number, z: number, height: number, seed: number) {
  const rand = random(seed)
  const stalk = paint(0x55753f, .55)
  for (let i = 0; i < 11; i++) {
    const yaw = i * 2.4 + rand() * .5
    const reach = height * (.1 + rand() * .2), rise = height * (.45 + .55 * (i / 10))
    const tip = new T.Vector3(x + Math.sin(yaw) * reach, y + rise, z + Math.cos(yaw) * reach)
    const curve = new T.QuadraticBezierCurve3(new T.Vector3(x, y, z),
      new T.Vector3(x + Math.sin(yaw) * reach * .25, y + rise * .8, z + Math.cos(yaw) * reach * .25), tip)
    mesh(g, new T.TubeGeometry(curve, 12, .006, 6), stalk)
    place(g, big, leaves[i % 4], tip, yaw, 1.15 + rand() * .75, height * (.24 + rand() * .1))
  }
}

export function bush(g: T.Object3D, x: number, y: number, z: number, height: number, seed: number) {
  const rand = random(seed)
  for (let i = 0; i < 34; i++) {
    const yaw = rand() * 6.28, r = Math.sqrt(rand()) * height * .42
    const at = new T.Vector3(x + Math.sin(yaw) * r, y + height * (.1 + rand() * .75), z + Math.cos(yaw) * r)
    place(g, small, leaves[i % 4], at, yaw + rand() - .5, .5 + rand() * 1.1, height * (.22 + rand() * .22))
  }
}

export function blades(g: T.Object3D, x: number, y: number, z: number, height: number, seed: number) {
  const rand = random(seed)
  for (let i = 0; i < 12; i++) {
    const yaw = i * 2.4
    place(g, blade, leaves[i % 4], new T.Vector3(x + Math.sin(yaw) * .025, y, z + Math.cos(yaw) * .025),
      yaw, .08 + rand() * .32, height * (.65 + rand() * .4))
  }
}

export function trailing(g: T.Object3D, x: number, y: number, z: number, drop: number, seed: number) {
  const rand = random(seed)
  const stalk = paint(0x6b8a4d, .6)
  for (let i = 0; i < 7; i++) {
    const yaw = (i / 7 - .5) * 2.6, reach = .09 + rand() * .06, len = drop * (.45 + rand() * .55)
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(x, y, z),
      new T.Vector3(x + Math.sin(yaw) * reach, y + .05, z + Math.cos(yaw) * reach),
      new T.Vector3(x + Math.sin(yaw) * reach * 1.35, y - len * .5, z + Math.cos(yaw) * reach * 1.2),
      new T.Vector3(x + Math.sin(yaw) * reach * 1.5, y - len, z + Math.cos(yaw) * reach * 1.15),
    ])
    mesh(g, new T.TubeGeometry(curve, 20, .0025, 5), stalk)
    const n = Math.round(len / .045) + 4
    for (let k = 1; k <= n; k++) {
      place(g, small, leaves[(i + k) % 4], curve.getPoint(k / n), yaw + (k % 2 ? 1 : -1) * .9, 1.5 + rand() * .9, .06 + rand() * .035)
    }
  }
}

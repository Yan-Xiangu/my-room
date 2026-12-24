import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const cube = new T.BoxGeometry()
const sphere = new T.SphereGeometry(1, 20, 14)
const shapes = new Map<string, T.BufferGeometry>()
const finishes = new Map<string, T.MeshStandardMaterial>()
const axis = new T.Vector3(0, 1, 0)
const v = new T.Vector3()

export const signFaceDepth = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }

export function mesh(parent: T.Object3D, geometry: T.BufferGeometry, mat: T.Material,
                     x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new T.Mesh(geometry, mat)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  parent.add(m)
  return m
}

export function box(parent: T.Object3D, mat: T.Material, x: number, y: number, z: number,
                    width: number, height: number, depth: number, rx = 0, ry = 0, rz = 0) {
  const m = mesh(parent, cube, mat, x, y, z, rx, ry, rz)
  m.scale.set(width, height, depth)
  return m
}

export function slab(parent: T.Object3D, mat: T.Material, x: number, y: number, z: number,
                     w: number, h: number, d: number, radius: number, rx = 0, ry = 0, rz = 0) {
  const key = [w, h, d, radius].join('/')
  if (!shapes.has(key)) shapes.set(key, new RoundedBoxGeometry(w, h, d, radius > .02 ? 4 : 2, radius))
  return mesh(parent, shapes.get(key)!, mat, x, y, z, rx, ry, rz)
}

export function rod(parent: T.Object3D, mat: T.Material, x1: number, y1: number, z1: number,
                    x2: number, y2: number, z2: number, radius: number, sides = 8) {
  const key = 'r' + sides
  if (!shapes.has(key)) shapes.set(key, new T.CylinderGeometry(1, 1, 1, sides))
  v.set(x2 - x1, y2 - y1, z2 - z1)
  const m = mesh(parent, shapes.get(key)!, mat, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2)
  m.scale.set(radius, v.length(), radius)
  m.quaternion.setFromUnitVectors(axis, v.normalize())
  return m
}

export function ball(parent: T.Object3D, mat: T.Material, x: number, y: number, z: number,
                     rx: number, ry = rx, rz = rx) {
  const m = mesh(parent, sphere, mat, x, y, z)
  m.scale.set(rx, ry, rz)
  return m
}

// [半径, 高さ] の断面を回転させる
export function turned(parent: T.Object3D, mat: T.Material, x: number, y: number, z: number,
                       profile: [number, number][], sides = 32) {
  return mesh(parent, new T.LatheGeometry(profile.map(([r, h]) => new T.Vector2(r, h)), sides), mat, x, y, z)
}

export function tube(parent: T.Object3D, mat: T.Material, points: [number, number, number][],
                     radius: number, sides = 6, steps = 24) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
  return mesh(parent, new T.TubeGeometry(curve, steps, radius, sides), mat)
}

export function paint(color: T.ColorRepresentation, roughness = .65, metalness = .1, emissiveIntensity = 0) {
  const k = [new T.Color(color).getHex(), roughness, metalness, emissiveIntensity].join('/')
  if (!finishes.has(k)) {
    finishes.set(k, new T.MeshStandardMaterial({
      color, roughness, metalness, emissive: emissiveIntensity ? color : 0, emissiveIntensity,
    }))
  }
  return finishes.get(k)!
}

export type Layer = 'screen' | 'ceiling' | 'lamp' | 'fairy' | 'street' | 'sign' | 'hall' | 'pane' | 'bath' | 'atelier' | 'washitsu' | 'darkroom' | 'radio' | 'stir' | 'fridge' | 'oven' | 'cool' | 'cab' | 'lens' | 'flicker' | 'homes' | 'late' | 'day'

export function glow(color: T.ColorRepresentation, intensity: number, layer: Layer) {
  const m = new T.MeshStandardMaterial({ color, roughness: .5, emissive: color, emissiveIntensity: intensity })
  m.userData.layer = layer
  return m
}

export function label(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, glow = 0) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return new T.MeshStandardMaterial({
    map, emissiveMap: glow ? map : null, emissive: glow ? 0xffffff : 0, emissiveIntensity: glow, roughness: .53,
  })
}

export function at(g: T.Object3D, x: number, y: number, z: number, yaw = 0) {
  const s = new T.Group()
  s.position.set(x, y, z)
  s.rotation.y = yaw
  g.add(s)
  return s
}

// 実行時に動かす組
export function moving(g: T.Object3D, x: number, y: number, z: number) {
  const s = at(g, x, y, z)
  s.userData.dynamic = true
  return s
}

// top: 屋上の当たり。屋上に居るときはこれだけを、居ないときはこれ以外を調べる
export const obstacles: { x: number, z: number, w: number, d: number, top?: boolean }[] = []

export function block(x: number, z: number, width: number, depth: number) {
  const o: typeof obstacles[number] = { x, z, w: width / 2, d: depth / 2 }
  obstacles.push(o)
  return o
}

export function random(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
}

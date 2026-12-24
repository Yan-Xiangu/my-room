// 濡れた足跡。「それ」が歩いた所に残り、しばらくして乾く。這った所には手の跡も付く
import * as T from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { attribute, cameraPosition, float, max, normalize, positionWorld, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { ground } from '../layout'
import { random, signFaceDepth } from '../parts'
import { torch } from '../state'

const most = 220, dry = 80
// 左半分に足、右半分に手。白い所ほど濡れている
function stamp() {
  const c = document.createElement('canvas'), n = 256, r = random(41)
  c.width = n * 2
  c.height = n
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, n * 2, n)
  const blob = (x: number, y: number, a: number, b: number, turn = 0) => {
    g.beginPath()
    for (let i = 0; i <= 40; i++) {
      const t = i / 40 * Math.PI * 2, k = 1 + .05 * Math.sin(t * 5 + x) + .04 * Math.sin(t * 9 + y), px = Math.cos(t) * a * k, py = Math.sin(t) * b * k
      g.lineTo(x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn))
    }
    g.fill()
  }
  g.filter = 'blur(1.6px)'
  g.fillStyle = '#fff'
  // 踵、外側の縁、指の付け根、五本の指
  blob(124, 214, 23, 27)
  blob(140, 160, 20, 48, .07)
  blob(126, 98, 37, 27, -.2)
  for (const [x, y, a, b] of [[99, 53, 13, 17], [121, 44, 9, 13], [139, 47, 8, 11], [154, 55, 7, 10], [167, 67, 6.5, 9]]) blob(x, y, a, b)
  // 掌と、長すぎる指
  const m = n + 128
  blob(m - 14, 178, 20, 26, .3)
  blob(m + 18, 176, 18, 24, -.2)
  blob(m, 148, 32, 13)
  for (const [x, y, a, b, t] of [[-33, 92, 7, 36, -.22], [-11, 74, 7.5, 44, -.06], [12, 78, 7.5, 42, .08], [33, 98, 6.5, 32, .24], [-54, 168, 8, 25, -.95]]) blob(m + x, y, a, b, t)
  // 垂れた滴
  for (let i = 0; i < 26; i++) {
    const right = i % 2 * n
    blob(right + 40 + r() * 176, 20 + r() * 220, 1.4 + r() * 3.4, 1.4 + r() * 3.4)
  }
  g.filter = 'none'
  // 床の凹凸で途切れる
  g.globalCompositeOperation = 'multiply'
  for (let i = 0; i < 900; i++) {
    const v = 130 + r() * 125
    g.fillStyle = `rgba(${v},${v},${v},.5)`
    g.fillRect(r() * n * 2, r() * n, 2 + r() * 9, 2 + r() * 5)
  }
  const t = new T.CanvasTexture(c)
  t.anisotropy = 8
  return t
}

export function tracks() {
  // born は付いた時刻、kind は足 0 手 1、wet は濡れ具合
  const born = new T.InstancedBufferAttribute(new Float32Array(most * 3).fill(-999), 3), sheet = new T.PlaneGeometry(.3, .3)
  sheet.rotateX(-Math.PI / 2)
  sheet.setAttribute('born', born)
  const now = uniform(0), m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, ...signFaceDepth })
  const mark: any = attribute('born', 'vec3'), age: any = now.sub(mark.x), wet: any = texture(stamp(), vec2(uv().x.add(mark.y).mul(.5), uv().y)).r
  // 縁から乾いていく
  const left: any = smoothstep(float(dry), float(dry * .25), age), film: any = smoothstep(left.oneMinus().mul(.75).add(.12), left.oneMinus().mul(.75).add(.4), wet).mul(left.mul(.7).add(.3)).mul(mark.z).mul(smoothstep(0, .12, age))
  // 濡れた床は暗く沈み、懐中電灯の照り返しだけが光る
  const see: any = normalize(cameraPosition.sub(positionWorld)), beam: any = torch.at.sub(positionWorld), half: any = normalize(see.add(normalize(beam)))
  const glint: any = max(0, half.y).pow(70).mul(torch.on).div(beam.dot(beam).add(.6)).mul(5)
  m.colorNode = vec4(vec3(.012, .014, .015).add(vec3(1, .96, .88).mul(glint)), film.mul(.72))
  const group = new T.InstancedMesh(sheet, m, most), pose = new T.Matrix4(), turn = new T.Quaternion(), up = new T.Vector3(0, 1, 0), spot = new T.Vector3(), size = new T.Vector3()
  group.frustumCulled = false
  group.renderOrder = 1
  group.visible = false
  group.instanceMatrix.setUsage(T.DynamicDrawUsage)
  let next = 0, clock = 0, last = -999
  return {
    group,
    // 向きは体と同じ取り方。0 で奥 (-z) を向く。side は左 -1、右 1
    lay(x: number, z: number, facing: number, side: number, { hand = false, wet = 1 } = {}) {
      // 絨毯と畳は水を吸う
      const floor = ground(x, z, false), soak = floor === 'rug' || floor === 'tatami' ? .8 : 1
      spot.set(x, floor === 'rug' ? .016 : .004, z)
      group.setMatrixAt(next, pose.compose(spot, turn.setFromAxisAngle(up, facing - side * (hand ? .25 : .13)), size.set(side, 1, 1)))
      born.setXYZ(next, clock, +hand, wet * soak)
      group.instanceMatrix.needsUpdate = born.needsUpdate = true
      next = (next + 1) % most
      last = clock
    },
    clear() {
      for (let i = 0; i < most; i++) born.setX(i, -999)
      born.needsUpdate = true
      last = -999
    },
    get count() { return Array.from({ length: most }, (_, i) => clock - born.getX(i) < dry).filter(Boolean).length },
    update(dt: number, here: boolean) {
      now.value = clock += dt
      group.visible = here && clock - last < dry
    },
  }
}
export type Tracks = ReturnType<typeof tracks>

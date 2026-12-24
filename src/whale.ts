import * as T from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import {
  Fn, atan, attribute, cameraPosition, dot, exp, float, floor, fract, hash, length, max, mix, modelWorldMatrix, normalWorld, normalize, positionGeometry,
  positionLocal, positionWorld, pow, reflect, sin, smoothstep, uniform, vec2, vec3, vec4,
} from 'three/tsl'
import { sunDir } from './layout'
import { live } from './state'
import { heaven } from './sky'
import { cloudAt, cloudReach, grainAt } from './vapor'
import { air } from './weather'

// 体長 1 として、頭から尾へ [位置, 半幅, 上, 下]
const body = [
  [0, .004, .004, .006], [.015, .022, .012, .026], [.05, .042, .026, .05], [.12, .066, .041, .078], [.22, .085, .059, .094],
  [.33, .09, .07, .092], [.45, .082, .071, .078], [.57, .066, .062, .061], [.69, .047, .048, .045], [.8, .03, .035, .031],
  [.89, .017, .024, .02], [.955, .01, .014, .012], [1, .004, .005, .004],
]
function profile(t: number) {
  let i = 0
  while (i < body.length - 2 && t > body[i + 1][0]) i++
  const at = (k: number) => body[Math.min(body.length - 1, Math.max(0, k))]
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], u = (t - b[0]) / (c[0] - b[0])
  return [1, 2, 3].map(k => {
    const s = (c[k] - a[k]) / (c[0] - a[0]) * (c[0] - b[0]), e = (d[k] - b[k]) / (d[0] - b[0]) * (c[0] - b[0])
    return Math.max(.002, (2 * u ** 3 - 3 * u * u + 1) * b[k] + (u ** 3 - 2 * u * u + u) * s + (3 * u * u - 2 * u ** 3) * c[k] + (u ** 3 - u * u) * e)
  })
}

class Builder {
  pos: number[] = []
  flap: number[] = []
  index: number[] = []
  grid(nu: number, nv: number, f: (u: number, v: number) => [T.Vector3, number]) {
    const at = this.pos.length / 3
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const [p, k] = f(i / nu, j / nv)
      this.pos.push(p.x, p.y, p.z)
      this.flap.push(k)
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = at + i * (nv + 1) + j, b = a + nv + 1
      this.index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  // 翼型の断面を根元から先端へつなぐ
  foil(root: T.Vector3, out: T.Vector3, up: T.Vector3, lead: (s: number) => number, trail: (s: number) => number, thick: number, flap: number) {
    this.grid(26, 16, (s, v) => {
      const a = v * Math.PI * 2, chord = (1 - Math.cos(a)) / 2
      const z = lead(s) + (trail(s) - lead(s)) * chord
      const t = Math.sin(a) * thick * (1 - s * .8) * Math.sqrt(Math.max(0, lead(s) - trail(s)) / Math.max(.001, lead(0) - trail(0)))
      return [root.clone().addScaledVector(out, s).addScaledVector(up, t).add(new T.Vector3(0, 0, z)), s * flap]
    })
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('flap', new T.Float32BufferAttribute(this.flap, 1))
    g.setIndex(this.index)
    g.computeVertexNormals()
    return g
  }
}

// 頭が +Z、体長 1 のザトウクジラ
function shape() {
  const b = new Builder()
  b.grid(120, 56, (t, v) => {
    const a = v * Math.PI * 2 - Math.PI / 2, [w, top, low] = profile(t)
    const s = Math.sin(a), c = Math.cos(a)
    const y = s > 0 ? s * top : s * low
    const lip = Math.exp(-(((s + .12) / .07) ** 2)) * smooth(.2, .02, t) * -.006
    return [new T.Vector3(c * (w + lip), y - .012 * smooth(.25, 0, t), .5 - t), 0]
  })
  const up = new T.Vector3(0, 1, 0)
  for (const s of [-1, 1]) {
    b.foil(new T.Vector3(s * .046, -.04, .235), new T.Vector3(s * .17, -.17, -.15), up,
      u => .036 * (1 - u ** 3) + Math.sin(u * 30) * .0022, u => -.036 * (1 - u ** 2.4), .011, s)
    b.foil(new T.Vector3(s * .002, .001, -.47), new T.Vector3(s * .165, .004, -.06), up,
      u => .038 * (1 - u) ** .8, u => -.03 * (1 - u) ** .6 - .012 * Math.sin(u * Math.PI), .0065, 0)
  }
  b.foil(new T.Vector3(0, .05, -.13), new T.Vector3(0, .032, -.035), new T.Vector3(1, 0, 0), u => .034 * (1 - u), u => -.02 * (1 - u) ** 2, .0055, 0)
  return b.build()
}
const smooth = (a: number, b: number, t: number) => {
  t = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function whale(panorama: T.Texture) {
  const swim = uniform(0), fade = uniform(0)
  const m = new MeshBasicNodeMaterial({ side: T.DoubleSide, fog: false, transparent: true, forceSinglePass: true })
  const p: any = positionGeometry
  // 尾へ向かうほど大きくうねる
  const back = p.z.sub(.5).negate()
  const wave = sin(back.mul(4.2).sub(swim)).mul(back.mul(back).mul(.062).add(.004))
  const flap: any = attribute('flap', 'float')
  const lift = flap.abs().mul(flap.abs()).mul(sin(swim.mul(.9).add(1.2)).mul(.06))
  m.positionNode = (positionLocal as any).add(vec3(0, wave.add(lift) as any, 0))

  const view: any = normalize((cameraPosition as any).sub(positionWorld)), ray = view.negate()
  const belly: any = smoothstep(-.004, -.034, p.y.add(back.mul(.03)).sub(smoothstep(.16, 0, back).mul(.012))).mul(smoothstep(.6, .44, back)).mul(smoothstep(.006, .001, flap.abs()))
  // 喉の畝、皺、細かな傷を高さとして持ち、法線へ直す
  const relief = (q: any): any => {
    const round = atan(q.x, q.y.add(.01).negate())
    const pleat = sin(round.mul(13)).abs().pow(.6).mul(belly).mul(.0022)
    const jaw = smoothstep(.0028, 0, q.y.add(.021).add(q.z.sub(.33).mul(.11)).abs()).mul(smoothstep(.315, .34, q.z)).mul(smoothstep(.05, .01, flap.abs())).mul(-.0024)
    const n1 = grainAt(q.mul(vec3(3.1, 3.1, 1.3))).g, n2 = grainAt(q.mul(vec3(13, 13, 6))).b, n3 = grainAt(q.mul(39)).b
    return pleat.add(jaw).add(n1.mul(.0011)).add(n2.mul(.00016)).add(n3.mul(.00003))
  }
  m.colorNode = Fn(() => {
    const e = .0016, h = relief(p)
    const slope = vec3(relief(p.add(vec3(e, 0, 0))), relief(p.add(vec3(0, e, 0))), relief(p.add(vec3(0, 0, e)))).sub(h).div(e)
    const flat: any = (normalWorld as any).toVar()
    const tilt: any = (modelWorldMatrix as any).mul(vec4(slope, 0)).xyz.normalize().mul(length(slope))
    const n: any = normalize(flat.sub(tilt.sub(flat.mul(dot(tilt, flat)))))
    const coarse = grainAt(p.mul(vec3(1.4, 1.4, .8))).a, mid = grainAt(p.mul(vec3(6, 6, 3))), fine = grainAt(p.mul(27))
    // 擦れ傷と、頭と胸びれに集まるフジツボ
    const scar = smoothstep(.71, .78, grainAt(p.mul(vec3(21, 5, 2.3)).add(.4)).a).mul(.5)
    const crust = smoothstep(.5, .62, fine.g).mul(smoothstep(.45, .62, mid.a)).mul(max(smoothstep(.2, .02, back), smoothstep(.35, .9, flap.abs())))
    const hide: any = mix(vec3(.028, .034, .042), vec3(.075, .086, .098), smoothstep(.3, .7, coarse.mul(.6).add(mid.g.mul(.4)))).toVar()
    hide.assign(mix(hide, vec3(.4, .41, .4).mul(mid.g.mul(.5).add(.62)), belly.mul(smoothstep(.25, .6, mid.a.add(belly.mul(.3))))))
    hide.assign(mix(hide, vec3(.34, .36, .37), smoothstep(.2, .5, flap.abs()).mul(smoothstep(.38, .55, mid.a.add(coarse.mul(.2)))).mul(.75)))
    hide.assign(mix(hide, vec3(.2, .22, .23), scar))
    hide.assign(mix(hide, vec3(.42, .4, .35), crust))
    const socket = length(vec2(p.z.sub(.335), p.y.add(.026)) as any)
    const eye = smoothstep(.0052, .0042, socket).mul(smoothstep(.01, .002, flap.abs()))
    hide.mulAssign(smoothstep(.013, .006, socket).mul(.55).oneMinus())
    hide.assign(mix(hide, vec3(.006), eye))

    const sun = vec3(sunDir.x, sunDir.y, sunDir.z), day: any = live.night.oneMinus().mul(air.gloom.oneMinus())
    const root: any = smoothstep(.0003, .002, flap.abs()).mul(smoothstep(.4, .12, flap.abs())).mul(smoothstep(.1, .2, p.z)).oneMinus()
    const up = n.y.mul(.5).add(.5)
    // 腹とひれの付け根は体に遮られて暗い
    const pocket = mix(.45, 1, smoothstep(-.09, .05, p.y)).mul(mix(.6, 1, smoothstep(0, .12, flap.abs().add(smoothstep(.03, .09, p.z.sub(.235).abs())))))
    const crease = mix(1, smoothstep(.0002, .0022, h), belly.mul(.62))
    const dome = mix(mix(vec3(.21, .16, .15), vec3(.36, .44, .62), up), mix(vec3(.05, .036, .03), vec3(.012, .017, .032), up), live.night)
    const face: any = dot(n, sun)
    const direct = vec3(5.2, 3.3, 1.9).mul(smoothstep(-.12, 1, face)).mul(day).add(vec3(.05, .06, .085).mul(max(0, dot(n, vec3(.81, .47, .38)))).mul(live.night))
    const half = normalize(sun.add(view)), rim = pow(max(0, dot(n, view).abs().oneMinus()), 4)
    const wet = pow(max(dot(n, half), 0), mix(26, 90, fine.b)).mul(1.1).mul(day)
    const mirror = heaven(panorama, reflect(ray, n)).sky.mul(rim.mul(.5).add(.012))
    const glint = vec3(5.2, 3.3, 1.9).mul(wet).mul(rim.mul(2).add(.06))
    // 逆光ではひれの縁が透ける
    const through = vec3(1.1, .42, .2).mul(pow(max(dot(ray, sun), 0), 6)).mul(smoothstep(.3, 1, flap.abs())).mul(.35).mul(day)
    const grid = vec2(p.z.mul(170), atan(p.x.abs(), p.y).mul(19)), cell = floor(grid), id: any = hash(cell.x.add(400).mul(57).add(cell.y.add(60).mul(113)))
    const lamp: any = exp(length((fract(grid) as any).sub(.5)).mul(-9)).mul(smoothstep(.9, 1, id)).mul(smoothstep(.07, .02, p.y.add(.015).abs()))
    const pulse = pow(sin(back.mul(9).sub(air.clock.mul(.9)).add(id.mul(2.4))).mul(.5).add(.5), 3)
    const spark = vec3(.12, .62, .9).mul(lamp).mul(pulse.mul(2.6).add(.12)).mul(mix(.12, 1, live.night))
    const lit: any = hide.mul(dome.mul(pocket).mul(crease).add(direct.mul(root).mul(pocket.mul(.5).add(.5)))).add(mirror.mul(root)).add(glint.mul(root)).add(through).add(spark)

    // 間にある空気と雲
    const far = length((cameraPosition as any).sub(positionWorld))
    const air1 = heaven(panorama, normalize(vec3(ray.x, max(ray.y, .03), ray.z))).sky
    const hazed = mix(air1, lit, exp(far.mul(mix(float(.00014), float(.0013), air.mist)).negate()))
    const veil: any = cloudAt(ray), ahead = smoothstep(90, -130, cloudReach(ray).sub(far))
    return hazed.mul(mix(1, veil.a, ahead)).add(veil.rgb.mul(ahead))
  })()
  m.opacityNode = fade as any
  const mesh = new T.Mesh(shape(), m)
  mesh.frustumCulled = false
  const group = new T.Group()
  const calf = new T.Mesh(mesh.geometry, m)
  calf.scale.setScalar(.3)
  calf.position.set(-.13, -.12, -.17)
  calf.rotation.set(-.05, .07, .1)
  calf.frustumCulled = false
  group.add(mesh, calf)
  return { group, swim, fade: fade as { value: number } }
}

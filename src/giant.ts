import * as T from 'three'
import { MeshBasicNodeMaterial, StorageTexture, type WebGPURenderer } from 'three/webgpu'
import {
  Break, Fn, If, Loop, cameraPosition, clamp, dot, exp, float, instanceIndex, length, max, min, mix, normalize, positionWorld, pow, select,
  smoothstep, texture, textureStore, uniform, uv, uvec2, vec2, vec3, vec4,
} from 'three/tsl'
import { heaven } from './sky'
import { live } from './state'
import { cloudAt, grainAt } from './vapor'
import { air } from './weather'

type V3 = [number, number, number]
type Bone = { on: T.Object3D, from: T.Vector3, to: T.Vector3, a: { value: T.Vector4 }, b: { value: T.Vector4 } }
const big = 1.62
// 影絵として描く範囲と解像度。膝から下は手前の街に隠れる
const plate = { w: 92, y0: 22, h: 134 }, wide = 304, tall = 440, parts = 4

// 霧の中を歩く巨人。骨だけを動かし、体は画素ごとに距離場を辿って描く
export function giant(renderer: WebGPURenderer, panorama: T.Texture) {
  const fade = uniform(0), gaze = uniform(0), base = uniform(new T.Vector3()), crown = uniform(new T.Vector3())
  const root = new T.Group(), hips = new T.Group()
  root.add(hips)
  const joint = (parent: T.Object3D, ...at: V3) => {
    const o = new T.Group()
    o.position.set(...at)
    parent.add(o)
    return o
  }
  const body: Bone[] = [], horns: Bone[] = []
  const bone = (list: Bone[], on: T.Object3D, from: V3, to: V3, r0: number, r1 = r0) => {
    list.push({ on, from: new T.Vector3(...from), to: new T.Vector3(...to), a: uniform(new T.Vector4(0, 0, 0, r0)), b: uniform(new T.Vector4(0, 0, 0, r1)) })
  }
  bone(body, hips, [-5, 1, 0], [5, 1, 0], 5.2)
  const legs = [-1, 1].map(s => {
    const thigh = joint(hips, s * 6.2, 0, 0), shin = joint(thigh, 0, -27, 0)
    bone(body, thigh, [0, 0, 0], [0, -26, 0], 5.4, 3)
    bone(body, shin, [0, 0, 0], [0, -24, 0], 3.1, 1.9)
    bone(body, shin, [0, -24.5, -1.5], [0, -26, 7], 2.3, 1.5)
    return { s, thigh, shin }
  })
  const torso = joint(hips, 0, 2, 0)
  bone(body, torso, [0, 0, 0], [0, 17, -1], 5.8, 6.6)
  bone(body, torso, [0, 22, 0], [0, 33, 1], 9, 8.6)
  bone(body, torso, [-12, 35, 3], [12, 35, 3], 4.6)
  bone(body, torso, [0, 33, -5], [0, 41, 0], 7.5, 5)
  bone(body, torso, [0, 39, 3], [0, 44, 10], 4.4, 2.9)
  const arms = [-1, 1].map(s => {
    const upper = joint(torso, s * 14, 35, 4), fore = joint(upper, 0, -27, 0)
    bone(body, upper, [0, 0, 0], [0, -26, 0], 3.9, 2.1)
    bone(body, fore, [0, 0, 0], [0, -27, 0], 2.4, 1.4)
    bone(body, fore, [0, -28, 0], [0, -33, .8], 1.9, 1.7)
    for (const k of [-1.2, 1.2]) bone(body, fore, [k, -33, .8], [k * 1.3, -42, 3], .9, .35)
    return { s, upper, fore }
  })
  const head = joint(torso, 0, 45, 11)
  bone(horns, head, [0, 1.6, -1], [0, -1, 2.6], 3.1, 2.7)
  bone(horns, head, [0, -1.6, 3.4], [0, -6.6, 7], 2.1, 1.15)
  for (const s of [-1, 1]) {
    bone(horns, head, [s * 2.4, 2.4, -1.5], [s * 5.4, 1.6, -3.4], 1.1, .3)
    const path: V3[] = [[1.5, 3.6, -1], [5.4, 8.6, -3.4], [10.2, 13.4, -3], [12.6, 20.4, .4], [11.4, 26.5, 3]]
    const turned = path.map(([x, y, z]) => [x * s, y, z] as V3)
    turned.slice(1).forEach((p, i) => bone(horns, head, turned[i], p, .95 - i * .18, .77 - i * .18))
    for (const [i, x, y, z, r] of [[1, 5, 14.6, 1, .5], [2, 16, 17, -5, .5], [2, 9, 19, -6, .42], [3, 17.5, 25, 1.5, .4], [3, 9, 25, -3, .32]]) {
      bone(horns, head, turned[i], [x * s, y, z], r, .13)
    }
  }

  const capsule = (p: any, { a, b }: Bone) => {
    const A = a as any, B = b as any, ba = B.xyz.sub(A.xyz), pa = p.sub(A.xyz)
    const h = clamp(dot(pa, ba).div(dot(ba, ba)), 0, 1)
    return (length(pa.sub(ba.mul(h))) as any).sub(mix(A.w, B.w, h))
  }
  const blend = (a: any, b: any, k: number) => {
    const h: any = max(float(k).sub(a.sub(b).abs()), 0).div(k)
    return min(a, b).sub(h.mul(h).mul(k * .25))
  }
  const field = Fn(([p]: [any]) => {
    const d: any = float(1e3).toVar()
    for (const b of body) d.assign(blend(d, capsule(p, b), 3.4))
    // 縦に垂れる苔と、その下の節くれ
    If(d.lessThan(5), () => {
      const moss = grainAt(p.mul(vec3(.034, .0085, .034))), knot = grainAt(p.mul(vec3(.09, .035, .09)).add(.3))
      const thickness = smoothstep(10, 26, length(p.sub(crown))).mul(.8).add(.2)
      d.subAssign(moss.a.sub(.42).mul(5.2).add(moss.g.sub(.35).mul(1.5)).add(knot.g.sub(.35).mul(.8)).mul(thickness))
    })
    const toHead: any = length(p.sub(crown)).sub(25)
    If(toHead.lessThan(2), () => {
      const e: any = float(1e3).toVar()
      for (const b of horns) e.assign(blend(e, capsule(p, b), .9))
      If(e.lessThan(2), () => {
        const bark = grainAt(p.mul(vec3(.11, .05, .11)))
        e.subAssign(bark.a.sub(.45).mul(.9).add(bark.g.sub(.35).mul(.35)))
      })
      d.assign(blend(d, e, 1.6))
    }).Else(() => {
      d.assign(min(d, toHead))
    })
    return d
  })

  const eye = uniform(new T.Vector3()), row = uniform(0), fresh = uniform(1)
  const sheet = () => {
    const t = new StorageTexture(wide, tall)
    t.type = T.HalfFloatType
    t.minFilter = t.magFilter = T.LinearFilter
    t.generateMipmaps = false
    return t
  }
  const draft = [sheet(), sheet()], older = [sheet(), sheet()], newer = [sheet(), sheet()]
  const march = Fn(() => {
    const i: any = instanceIndex, x = i.mod(wide), y = i.div(wide).add(row.toUint()), at = uvec2(x, y)
    const st: any = vec2(x, y).add(.5).div(vec2(wide, tall))
    const goal = vec3(0, st.y.mul(plate.h).add(plate.y0), st.x.sub(.5).mul(plate.w))
    const ray: any = normalize(goal.sub(eye)), from: any = float(1e4).toVar(), to: any = float(0).toVar(), hit = float(0).toVar()
    // 骨を包む球に当たらない視線は辿らない
    const bound = (centre: any, r: any) => {
      const along: any = dot(centre, ray), gap: any = r.mul(r).sub(dot(centre, centre).sub(along.mul(along))), half = gap.max(0).sqrt()
      from.assign(min(from, select(gap.greaterThan(0), along.sub(half), 1e4)))
      to.assign(max(to, select(gap.greaterThan(0), along.add(half), 0)))
    }
    for (const { a, b } of body) {
      const A = a as any, B = b as any
      bound(A.xyz.add(B.xyz).mul(.5).sub(eye), length(A.xyz.sub(B.xyz)).mul(.5).add(max(A.w, B.w)).add(5))
    }
    bound(crown.sub(eye), float(27))
    const t: any = from.toVar()
    If(to.greaterThan(0), () => { Loop(64, () => {
      const d: any = field(eye.add(ray.mul(t))).toVar()
      If(d.lessThan(.2), () => {
        hit.assign(1)
        Break()
      })
      t.addAssign(d.mul(.72))
      If(t.greaterThan(to), () => { Break() })
    }) })
    const bump = vec4(0).toVar(), skin = vec4(0).toVar()
    If(hit.greaterThan(.5), () => {
      const p: any = eye.add(ray.mul(t)), e = .35, d = field(p)
      const n: any = normalize(vec3(field(p.add(vec3(e, 0, 0))), field(p.add(vec3(0, e, 0))), field(p.add(vec3(0, 0, e)))).sub(d))
      const shut = clamp(field(p.add(n.mul(2.5))).div(2.5).mul(.6).add(field(p.add(n.mul(7))).div(7).mul(.5)), 0, 1)
      const rot = grainAt(p.mul(vec3(.05, .02, .05))), fine = grainAt(p.mul(.21))
      bump.assign(vec4(n, 1))
      skin.assign(vec4(shut, smoothstep(.36, .62, rot.a.add(n.y.mul(.14))), fine.g.mul(.9).add(.62), 1))
    })
    textureStore(draft[0], at, bump).toWriteOnly()
    textureStore(draft[1], at, skin).toWriteOnly()
  })().compute(wide * tall / parts)
  const copy = (from: T.Texture, to: StorageTexture) => Fn(() => {
    const i: any = instanceIndex, at = uvec2(i.mod(wide), i.div(wide))
    textureStore(to, at, texture(from, vec2(at).add(.5).div(vec2(wide, tall)) as any).level(float(0))).toWriteOnly()
  })().compute(wide * tall)
  const turn = [copy(newer[0], older[0]), copy(newer[1], older[1])], settle = [copy(draft[0], newer[0]), copy(draft[1], newer[1])]
  const look = (k: number): any => mix(texture(older[k], uv()).level(float(0)), texture(newer[k], uv()).level(float(0)), fresh)
  const world: any = positionWorld

  const eyeAt = [uniform(new T.Vector3()), uniform(new T.Vector3())] as any[]
  const m = new MeshBasicNodeMaterial({ fog: false, transparent: true })
  m.colorNode = Fn(() => {
    const bump: any = look(0).toVar(), skin: any = look(1).div(max(bump.w, .01)).toVar()
    const n: any = normalize(bump.xyz.add(vec3(0, .0001, 0))), shut = skin.x
    const ray: any = normalize(world.sub(cameraPosition)), view = ray.negate()
    const hide = mix(vec3(.034, .032, .028), vec3(.072, .082, .05), skin.y).mul(skin.z)
    const up = n.y.mul(.5).add(.5)
    const dome = mix(mix(vec3(.05, .054, .06), vec3(.36, .41, .48), up.mul(up)), mix(vec3(.012, .01, .009), vec3(.013, .015, .022), up), live.night)
    const rim = pow(max(0, dot(n, view).oneMinus()), 3)
    // 稲光は背後の雲から来るので、縁と上面だけが光る
    const bolt = vec3(.62, .72, 1).mul(air.flash).mul(rim.mul(1.5).add(max(n.x, 0).mul(.5)).add(max(n.y, 0).mul(.14)))
    const wet = pow(max(dot(normalize(view.add(vec3(.3, 1, .1).normalize())), n), 0), 22).mul(mix(.16, .012, live.night))
    const lit = hide.mul(dome).mul(shut.mul(.9).add(.1)).mul(1.15).add(bolt.mul(shut)).add(wet.mul(shut))
    const eyes: any = float(0).toVar()
    for (const s of [0, 1]) eyes.addAssign(exp(length(world.sub(eyeAt[s])).mul(-1.15)))
    const ember = mix(vec3(1, .46, .14), vec3(.8, .34, .1), live.night).mul(eyes).mul(gaze.mul(2.3).add(.22))
    const far = length(world.sub(cameraPosition)), low = smoothstep(95, 0, world.y)
    const fogged = exp(far.mul(mix(.0009, .0031, low)).negate())
    const haze = heaven(panorama, normalize(vec3(ray.x, max(ray.y, .02), ray.z))).sky.mul(mix(1, .86, air.rain)).add(vec3(.3, .36, .5).mul(air.flash))
    const veil = cloudAt(ray)
    const behind = mix(haze, veil.rgb.add(haze.mul(veil.a)), .6)
    const drift = grainAt(vec3(world.z.mul(.0042).add(air.clock.mul(.006)), world.y.mul(.009), .4)).a
    return mix(behind, lit, fogged.mul(smoothstep(.2, .62, drift.add(world.y.mul(.0021))).mul(.42).add(.58))).add(ember.mul(fogged.add(.25)))
  })()
  m.opacityNode = fade.mul(smoothstep(.12, .88, look(0).w)) as any
  const hull = new T.Mesh(new T.PlaneGeometry(plate.w, plate.h), m)
  hull.position.y = plate.y0 + plate.h / 2
  hull.rotation.y = Math.PI / 2
  hull.frustumCulled = false
  root.add(hull)
  root.scale.setScalar(big)

  let at = 0
  const reach = 53, swing = .34, spot = new T.Vector3()
  return {
    group: root, fade: fade as { value: number }, gaze: gaze as { value: number },
    stride: 4 * reach * Math.sin(swing) * big,
    // phase は一歩で π 進む。amount は歩幅、turn は首の向き
    pose(phase: number, amount: number, turn: number, breath: number) {
      for (const { s, thigh, shin } of legs) {
        const q = phase + (s > 0 ? Math.PI : 0)
        const bend = Math.max(0, Math.cos(q)) ** 1.5 * .75 * amount
        thigh.rotation.x = -Math.sin(q) * swing * amount - bend * .45
        shin.rotation.x = bend + .05
      }
      hips.position.y = reach + 1 - (1 - Math.cos(swing * Math.sin(phase) * amount)) * reach
      hips.rotation.z = Math.sin(phase + 1.57) * .025 * amount
      for (const { s, upper, fore } of arms) {
        const q = phase + (s > 0 ? Math.PI : 0)
        upper.rotation.set(Math.sin(q) * -.2 * amount - .12, 0, s * (.1 + breath * .012))
        fore.rotation.x = -.2 - Math.max(0, Math.sin(q)) * .14 * amount
      }
      torso.rotation.set(.1 + breath * .012, turn * .72, 0)
      head.rotation.set(.12 + breath * .02, turn * .42, 0)
      root.updateMatrixWorld(true)
      base.value.setFromMatrixPosition(root.matrixWorld)
      ;[-1, 1].forEach((s, i) => eyeAt[i].value.set(s * 2.5, -.4, 3.6).applyMatrix4(head.matrixWorld))
    },
    // 一枚を数フレームに分けて描き、前の一枚から滑らかに移す
    draw(camera: T.Vector3) {
      if (at === 0) {
        eye.value.copy(camera).sub(base.value).divideScalar(big)
        for (const { on, from, to, a, b } of [...body, ...horns]) {
          for (const [v, u] of [[from, a], [to, b]] as const) {
            spot.copy(v).applyMatrix4(on.matrixWorld).sub(base.value).divideScalar(big)
            u.value.set(spot.x, spot.y, spot.z, u.value.w)
          }
        }
        crown.value.set(0, 11, 0).applyMatrix4(head.matrixWorld).sub(base.value).divideScalar(big)
      }
      row.value = at * tall / parts
      renderer.compute(march)
      if (++at === parts) {
        renderer.compute(turn)
        renderer.compute(settle)
        at = 0
      }
      fresh.value = at / parts
    },
  }
}

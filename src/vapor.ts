import * as T from 'three'
import { Storage3DTexture, StorageTexture, type WebGPURenderer } from 'three/webgpu'
import {
  Break, Fn, If, Loop, abs, atan, asin, clamp, cos, dot, exp, float, floor, fract, instanceIndex, max, min, mix, pow, sin,
  smoothstep, sqrt, texture, texture3D, textureStore, uniform, uvec2, uvec3, vec2, vec3, vec4,
} from 'three/tsl'
import { sunDir } from './layout'
import { live } from './state'
import { air } from './weather'

const cube = 96, wide = 1536, tall = 512, rows = 13
const span = 2.1, low = -.05, high = 1.5208

const hash3 = (p: any): any => fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))).mul(43758.5453))
const wrap = (p: any, n: number) => p.sub(floor(p.div(n)).mul(n))

// 繰り返し可能なセルノイズ
const cells = (p: any, n: number) => {
  const at: any = p.mul(n), id = floor(at), f = fract(at), near = float(1).toVar()
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    const o = vec3(x, y, z), d: any = o.add(hash3(wrap(id.add(o), n))).sub(f)
    near.assign(min(near, dot(d, d)))
  }
  return sqrt(near).oneMinus().max(0)
}
const perlin = (p: any, n: number) => {
  const at: any = p.mul(n), id = floor(at), f: any = fract(at), u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10))
  const g = (x: number, y: number, z: number) => {
    const o = vec3(x, y, z)
    return dot(hash3(wrap(id.add(o), n)).mul(2).sub(1), f.sub(o))
  }
  const row = (y: number, z: number) => mix(g(0, y, z), g(1, y, z), u.x)
  return mix(mix(row(0, 0), row(1, 0), u.y), mix(row(0, 1), row(1, 1), u.y), u.z)
}

export const grain3 = new Storage3DTexture(cube, cube, cube)
grain3.wrapS = grain3.wrapT = grain3.wrapR = T.RepeatWrapping
grain3.minFilter = grain3.magFilter = T.LinearFilter
export const grainAt = (p: any): any => texture3D(grain3, p).level(float(0))

const sheet = () => {
  const t = new StorageTexture(wide, tall)
  t.type = T.HalfFloatType
  t.minFilter = t.magFilter = T.LinearFilter
  t.generateMipmaps = false
  return t
}
const draft = [sheet(), sheet()], older = [sheet(), sheet()], newer = [sheet(), sheet()]
const fade = uniform(1)

const place = (ray: any) => {
  const el: any = asin(clamp(ray.y, -1, 1))
  const k = clamp(el.sub(low).div(high), 0, 1)
  return vec2(atan(ray.z, ray.x).div(span * 2).add(.5), sqrt(k.mul(2).add(.25)).sub(.5))
}
// rgb は手前の雲の光、a は透過率
// 雲は東を中心に ±span の方角にしか描いていない。屋上から西を見たとき端が引き伸ばされないよう、縁で消す
export const cloudAt = (ray: any): any => {
  const st = place(ray)
  const edge = smoothstep(span, span - .3, abs(atan(ray.z, ray.x)))
  return mix(vec4(0, 0, 0, 1), mix(texture(older[0], st).level(float(0)), texture(newer[0], st).level(float(0)), fade), edge)
}
export const cloudReach = (ray: any): any => {
  const st = place(ray)
  return mix(texture(older[1], st).level(float(0)).r, texture(newer[1], st).level(float(0)).r, fade).mul(1000)
}

// 単位はキロメートル。一枚ぶんを数十フレームに分けて描く
export function vapor(renderer: WebGPURenderer) {
  const row = uniform(0), seed = uniform(0)
  const cover = uniform(0), base = uniform(.9), thick = uniform(1.3), tile = uniform(4), deck = uniform(0)
  const wind = uniform(new T.Vector3()), toward = uniform(new T.Vector3(0, 1, 0))
  const shine = uniform(new T.Color()), top = uniform(new T.Color()), under = uniform(new T.Color())

  const seedNoise = Fn(() => {
    const i: any = instanceIndex
    const at = uvec3(i.mod(cube), i.div(cube).mod(cube), i.div(cube * cube))
    const p: any = vec3(at).add(.5).div(cube)
    const soft = perlin(p, 4).add(perlin(p, 8).mul(.5)).add(perlin(p, 16).mul(.25)).mul(.62).add(.5)
    const a = cells(p, 4), b = cells(p, 9), c = cells(p, 18), d = cells(p, 32)
    const puffy = a.mul(.6).add(b.mul(.28)).add(c.mul(.12))
    textureStore(grain3, at, vec4(clamp(mix(soft, puffy, .52), 0, 1), b.mul(.65).add(c.mul(.35)), c.mul(.6).add(d.mul(.4)), clamp(soft, 0, 1))).toWriteOnly()
  })().compute(cube ** 3)

  const remap = (v: any, a: any) => clamp(v.sub(a).div(max(float(1).sub(a), .001)), 0, 1)
  const density = Fn(([p, h, fine]: [any, any, any]) => {
    const q = p.add(wind).div(tile)
    const field = grainAt(vec3(q.x.mul(.19), .31, q.z.mul(.19))).a
    const n = grainAt(q)
    const round = smoothstep(0, .13, h).mul(smoothstep(1, mix(.22, .75, deck), h))
    // 低い層ほど平らで、上へ行くほど崩れる
    const want = clamp(cover.add(field.sub(.5).mul(mix(1.5, .55, deck))), 0, 1.15)
    const body: any = remap(n.r.mul(.72).add(n.g.mul(.28)).mul(round), mix(float(.8), float(.17), want)).toVar()
    If(body.greaterThan(0).and(fine.greaterThan(.5)), () => {
      const e = grainAt(q.mul(4.7).add(vec3(.13, .37, .71)).add(n.a.mul(.12)))
      body.assign(remap(body, e.g.mul(.6).add(e.b.mul(.4)).mul(mix(.5, .26, deck))))
    })
    return body.mul(mix(.5, 1.25, h))
  })

  const march = Fn(() => {
    const i: any = instanceIndex
    const x = i.mod(wide), y = i.div(wide).add(row.toUint())
    If(y.lessThan(tall), () => {
      const st: any = vec2(x, y).add(.5).div(vec2(wide, tall))
      const az = st.x.sub(.5).mul(span * 2), el: any = st.y.mul(st.y).add(st.y).mul(.5).mul(high).add(low)
      const ray: any = vec3(cos(el).mul(cos(az)), sin(el), cos(el).mul(sin(az)))
      // 地表の丸みで遠くの雲は地平線へ沈む
      const R = 900
      const shell = (hh: any) => {
        const b = ray.y.mul(R)
        return sqrt(b.mul(b).add(hh.mul(hh.add(2 * R)))).sub(b)
      }
      const t0 = shell(base), t1 = min(shell(base.add(thick)), t0.add(mix(5, 9, deck)))
      const count = 60, stride = t1.sub(t0).div(count)
      const jitter = fract(sin(dot(st.mul(913).add(seed), vec2(12.9898, 78.233))).mul(43758.5453))
      const light = vec3(0).toVar(), clear = float(1).toVar(), reach = float(0).toVar(), mass = float(0).toVar()
      const mu: any = dot(ray, toward)
      const hg = (g: number) => float((1 - g * g) / 12.566).div(pow(max(float(1 + g * g).sub(mu.mul(2 * g)), .001), 1.5))
      const phase = (k: number) => mix(hg(-.18 * k), hg(.78 * k), .52)
      const p1 = phase(1), p2 = phase(.5), p3 = phase(.2)
      If(t0.lessThan(38).and(cover.greaterThan(.01)), () => {
        Loop(count, ({ i: k }: any) => {
          const t: any = t0.add(stride.mul(float(k).add(jitter)))
          const p: any = ray.mul(t), alt = p.y.add(dot(p.xz, p.xz).div(2 * R)), h: any = alt.sub(base).div(thick)
          const d: any = density(vec3(p.x, alt, p.z), h, float(1)).toVar()
          If(d.greaterThan(.004), () => {
            const sigma = d.mul(mix(62, 34, deck)).mul(float(1.3).div(thick))
            const shade = float(0).toVar(), step0 = thick.mul(.055)
            Loop(5, ({ i: j }: any) => {
              const s: any = step0.mul(float(j).add(.6).mul(float(j).mul(.55).add(1)))
              const q: any = p.add(toward.mul(s)), hh: any = q.y.add(dot(q.xz, q.xz).div(2 * R)).sub(base).div(thick)
              shade.addAssign(density(vec3(q.x, q.y, q.z), hh, float(0)).mul(step0.mul(float(j).mul(.9).add(1))))
            })
            const tau = shade.mul(mix(62, 34, deck)).mul(float(1.3).div(thick))
            // 多重散乱を減衰の弱い成分の足し合わせで近似する
            const sun = exp(tau.negate()).mul(p1).add(exp(tau.mul(-.32)).mul(p2).mul(.55)).add(exp(tau.mul(-.09)).mul(p3).mul(.36)).mul(9)
            const powder = exp(d.mul(-9)).oneMinus().mul(.75).add(.25)
            const lid = exp(tau.mul(mix(-.02, -.16, deck)))
            const glow = mix(under, top, smoothstep(0, .9, h).mul(.75).add(lid.mul(.25))).mul(mix(1, lid, deck.mul(.85)))
            const gain = shine.mul(sun).mul(powder).add(glow)
            const pass: any = exp(sigma.mul(stride).negate())
            const part = clear.mul(pass.oneMinus())
            light.addAssign(gain.mul(part))
            reach.addAssign(t.mul(part))
            mass.addAssign(part)
            clear.mulAssign(pass)
          })
          If(clear.lessThan(.008), () => { Break() })
        })
      })
      const far = reach.div(max(mass, .0001)), seen = exp(far.mul(-.045))
      const t: any = mix(1, clear, seen)
      const at = uvec2(x, y)
      textureStore(draft[0], at, vec4(light.mul(seen), t)).toWriteOnly()
      textureStore(draft[1], at, vec4(mix(40, far, smoothstep(0, .02, mass)), 0, 0, 1)).toWriteOnly()
    })
  })()
  const slice = march.compute(wide * rows)
  const copy = (from: T.Texture, to: StorageTexture) => Fn(() => {
    const i: any = instanceIndex, at = uvec2(i.mod(wide), i.div(wide))
    const st: any = vec2(at).add(.5).div(vec2(wide, tall))
    textureStore(to, at, texture(from, st).level(float(0))).toWriteOnly()
  })().compute(wide * tall)
  const shift = [copy(newer[0], older[0]), copy(newer[1], older[1])]
  const settle = [copy(draft[0], newer[0]), copy(draft[1], newer[1])]

  let at = 0
  const white = new T.Color(), up = new T.Vector3(.16, 1, -.1).normalize()
  const set = (u: { value: T.Color }, day: number[], veil: number[], grey: number[], night: number[]) => {
    const v = air.veil.value, g = air.gloom.value, n = live.night.value
    u.value.setRGB(day[0], day[1], day[2]).lerp(white.setRGB(veil[0], veil[1], veil[2]), v)
      .lerp(white.setRGB(grey[0], grey[1], grey[2]), g).lerp(white.setRGB(night[0], night[1], night[2]), n)
  }
  // 一枚の途中で条件が変わると継ぎ目が出るので、描き始めに固定する
  const prepare = () => {
    const l = air.low.value, g = air.gloom.value, n = live.night.value
    cover.value = air.cloud.value
    deck.value = T.MathUtils.smoothstep(g, .3, .9)
    base.value = T.MathUtils.lerp(T.MathUtils.lerp(1, .75, g), .3, l)
    thick.value = T.MathUtils.lerp(1.5, .75, l)
    tile.value = T.MathUtils.lerp(T.MathUtils.lerp(4.6, 3.4, g), 2.2, l)
    toward.value.copy(sunDir).lerp(up, Math.max(g, n * .8)).normalize()
    wind.value.set(air.clock.value * .0035, air.clock.value * .0009, air.clock.value * .006)
    set(shine, [1.5, .86, .46], [.62, .4, .42], [.2, .22, .25], [.016, .019, .028])
    set(top, [.36, .39, .5], [.2, .2, .36], [.46, .51, .58], [.014, .017, .028])
    set(under, [.4, .27, .25], [.2, .13, .2], [.2, .225, .26], [.052, .038, .034])
    top.value.multiplyScalar(1 - .46 * air.rain.value)
    under.value.multiplyScalar(1 - .62 * air.rain.value)
    seed.value = Math.random() * 10
  }
  const turn = () => {
    renderer.compute(shift)
    renderer.compute(settle)
  }
  const whole = () => {
    prepare()
    for (let r = 0; r < tall; r += rows) {
      row.value = r
      renderer.compute(slice)
    }
    turn()
    at = 0
  }
  return {
    start() {
      renderer.compute(seedNoise)
      whole()
      whole()
    },
    whole,
    update() {
      if (at === 0) prepare()
      row.value = at
      renderer.compute(slice)
      at += rows
      if (at >= tall) {
        turn()
        at = 0
      }
      fade.value = at / tall
    },
  }
}

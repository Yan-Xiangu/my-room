import * as T from 'three'
import { NodeMaterial } from 'three/webgpu'
import {
  Fn, If, asin, atan, clamp, cross, distance, dot, exp, float, floor, fract, length,
  max, min, mix, normalize, positionGeometry, pow, sin, smoothstep, sqrt, step, texture, uniform, vec2, vec3, vec4,
} from 'three/tsl'
import { sunDir } from './layout'
import { live } from './state'
import { cloudAt, grainAt } from './vapor'
import { air } from './weather'

const tau = .15915494
export const moonDir = new T.Vector3(.8, .46, .38).normalize()

// パノラマの太陽を平行光源の向きに合わせる
function panoramaAt(panorama: T.Texture, ray: any) {
  const elev = asin(clamp(ray.y, -1, 1))
  const azi = atan(ray.z, ray.x).sub(Math.atan2(sunDir.z, sunDir.x))
  const height = Math.asin(sunDir.y)
  const tilt = float(height - .0399).mul(smoothstep(height, 1.55, elev).oneMinus())
  return texture(panorama, vec2(azi.mul(tau).add(.60034), elev.sub(tilt).mul(tau * 2).add(.5))).level(float(0)).rgb
}

// 空を斜めに横切る流星
function meteors(ray: any) {
  const total = float(0).toVar()
  const at = vec2(atan(ray.z, ray.x), ray.y)
  for (let i = 0; i < 7; i++) {
    const beat = air.clock.mul(.19 + i * .023).add(i * .37), turn = floor(beat), t = fract(beat).mul(3.2)
    const pick = (k: number) => fract(sin(turn.mul(12.9898).add(i * 78.233 + k * 37.719)).mul(43758.5453))
    const start = vec2(pick(1).mul(2.4).sub(1), pick(2).mul(.5).add(.35)), dir = vec2(pick(3).mul(.3).sub(.62), -.36)
    const rel: any = at.sub(start.add(dir.mul(t)))
    const len = length(dir), along: any = dot(rel, dir.div(len)).negate()
    const off: any = length(rel.add(dir.div(len).mul(along)))
    const tail = smoothstep(.3, 0, along).mul(smoothstep(-.004, .002, along))
    total.addAssign(tail.mul(tail).mul(smoothstep(.0032, .0004, off)).mul(smoothstep(1.05, .7, t)).mul(smoothstep(0, .08, t)))
  }
  return total
}

// 惑星。向きと半径だけを持ち、空の画素ごとに光線との交点を解く
export const planet = { fade: uniform(0), at: uniform(new T.Vector3(1, 0, 0)), size: uniform(.3) }
const axis = vec3(-.32, .86, .4).normalize()
const lamp = new T.Vector3(-.42, .34, -.84).normalize()

const profile = (r: any): any => {
  const fine = grainAt(vec3(r.mul(3.1), .37, .62)).g.mul(.55).add(grainAt(vec3(r.mul(11.3), .11, .83)).b.mul(.45))
  const wide = grainAt(vec3(r.mul(.83), .71, .29)).a
  const lane = (at: number, half: number) => smoothstep(half * .55, half, r.sub(at).abs())
  const body = smoothstep(1.28, 1.42, r).mul(smoothstep(2.3, 2.27, r)).mul(mix(.28, 1, smoothstep(1.48, 1.56, r)))
  return body.mul(lane(1.97, .042)).mul(lane(2.19, .008)).mul(clamp(fine.sub(.28).mul(2.1).add(wide.sub(.5).mul(1.3)).add(.35), .04, 1))
}

// xyz は放射輝度、w は背後の星を隠す割合
const giantPlanet = Fn(([ray]: [any]) => {
  const out = vec4(0).toVar()
  const c: any = planet.at, R: any = planet.size, sun = vec3(lamp.x, lamp.y, lamp.z)
  const b: any = dot(ray, c), off: any = sqrt(max(b.mul(b).oneMinus(), 0))
  If(b.greaterThan(0).and(off.lessThan(R.mul(2.4))).and(planet.fade.greaterThan(.001)), () => {
    const disc: any = R.mul(R).sub(off.mul(off)), near = b.sub(sqrt(max(disc, 0))).toVar()
    const rim = smoothstep(R.add(.0008), R.sub(.0008), off)
    If(rim.greaterThan(0), () => {
      const n: any = ray.mul(near).sub(c).div(R).normalize()
      const lat: any = dot(n, axis), side = cross(axis, vec3(1, 0, 0)).normalize(), front = cross(side, axis)
      const q: any = vec3(dot(n, side), lat, dot(n, front))
      // 帯ごとに違う速さの流れで模様を引き伸ばす
      const drift: any = vec3(q.x, q.y.mul(1.2), q.z)
      const w1 = grainAt(drift.mul(vec3(.35, 1.1, .35)).add(.2)).xyz.sub(.45)
      const w2 = grainAt(drift.mul(vec3(1.1, 3.4, 1.1)).add(w1.mul(.22))).xyz.sub(.45)
      const eddy = grainAt(drift.mul(vec3(2.7, 7.5, 2.7)).add(w2.mul(.35)).add(w1.mul(.2)))
      const fine = grainAt(drift.mul(vec3(5.2, 17, 5.2)).add(w2.mul(.5)))
      const l: any = lat.add(w1.y.mul(.07)).add(w2.y.mul(.032)).add(eddy.g.sub(.4).mul(.014))
      const band = grainAt(vec3(.43, l.mul(.92), .17)).a.sub(.5).mul(2.6).add(.5), thin = grainAt(vec3(.77, l.mul(3.3), .52)).a
      const pale = vec3(.83, .74, .6), tan = vec3(.66, .46, .3), rust = vec3(.42, .22, .14), cream = vec3(.9, .85, .76)
      const tone: any = mix(mix(rust, tan, smoothstep(.12, .42, band)), mix(pale, cream, smoothstep(.6, .95, band)), smoothstep(.36, .62, band)).toVar()
      tone.mulAssign(thin.sub(.5).mul(.75).add(1))
      tone.mulAssign(eddy.g.sub(.4).mul(.34).add(fine.b.sub(.35).mul(.22)).add(1))
      tone.assign(mix(tone, vec3(.4, .43, .47), smoothstep(.62, .95, lat.abs()).mul(.5)))
      const mu: any = dot(n, sun), lit = smoothstep(-.06, .12, mu).mul(pow(max(mu, 0), .82))
      // 環の影
      const rise: any = dot(n, axis).negate().div(dot(sun, axis)), hit = n.add(sun.mul(rise))
      const shade = profile(length(hit)).mul(smoothstep(0, .02, rise)).mul(.82).oneMinus()
      const view = max(dot(n, ray).negate(), 0)
      const limb = mix(.42, 1, pow(view, .42))
      const scatter = vec3(.5, .62, .95).mul(pow(view.oneMinus(), 5)).mul(smoothstep(-.2, .4, mu)).mul(.35)
      out.assign(vec4(tone.mul(lit).mul(shade).mul(limb).add(scatter), 1).mul(rim))
    })
    const slope: any = dot(ray, axis), t: any = dot(c, axis).div(slope), p: any = ray.mul(t).sub(c).div(R), r = length(p)
    const ahead = t.greaterThan(0).and(t.lessThan(near).or(disc.lessThan(0)))
    If(ahead.and(r.lessThan(2.35)).and(r.greaterThan(1.2)), () => {
      const a = profile(r)
      const along: any = dot(p, sun), miss = length(p.sub(sun.mul(along)))
      const dark = smoothstep(1.025, .985, miss).mul(smoothstep(0, -.02, along))
      const hue = mix(vec3(.62, .52, .43), vec3(.86, .8, .72), smoothstep(1.45, 1.95, r))
      const glow = hue.mul(dark.mul(.97).oneMinus()).mul(.72)
      const cover = a.mul(.86)
      out.assign(vec4(mix(out.xyz, glow, cover), max(out.w, cover)))
    })
  })
  return out.mul(planet.fade)
})

// 遠景の霞にも使う、雲も天体もない大気の色
export function heaven(panorama: T.Texture, ray: any) {
  const sun = vec3(sunDir.x, sunDir.y, sunDir.z), d = distance(ray, sun)
  const hdr = max(panoramaAt(panorama, ray), vec3(0)).toVar()
  const high = mix(vec3(.19, .4, .78), hdr.mul(vec3(.38, .46, .65)), .71)
  const horizon = mix(vec3(.89, .485, .232), vec3(.27, .51, .85), smoothstep(.015, .52, ray.y))
  const halo = vec3(1, .465, .091).mul(float(.047).div(d.mul(d).add(.014)))
  const glow = vec3(1, .53, .19).mul(min(vec3(.53), hdr.mul(.049))).mul(exp(d.mul(-2.9)))
  const dusk = mix(horizon, high, smoothstep(.23, .57, ray.y)).mul(vec3(.5, .56, .66)).add(halo.mul(.62)).add(glow)
  const haze = exp(max(ray.y, 0).mul(-5.2))
  const night = mix(vec3(.0035, .0065, .0165), vec3(.05, .034, .031), haze)
  const violet = mix(mix(vec3(.62, .3, .27), vec3(.2, .14, .34), smoothstep(-.02, .24, ray.y)), vec3(.035, .045, .16), smoothstep(.12, .75, ray.y))
    .add(vec3(.9, .4, .16).mul(float(.03).div(d.mul(d).add(.05)))).mul(mix(1, .24, live.night))
  const grey = mix(mix(vec3(.4, .435, .48), vec3(.5, .56, .64), smoothstep(0, .6, ray.y)), vec3(.04, .036, .04), live.night)
  return { sky: mix(mix(mix(dusk, night, live.night), violet, air.veil), grey, air.gloom.mul(.96)), hdr, d, haze }
}

export function skyDome(panorama: T.Texture) {
  const moon = vec3(moonDir.x, moonDir.y, moonDir.z)
  const material = new NodeMaterial()
  material.side = T.BackSide
  material.depthWrite = false
  material.fog = false
  material.colorNode = Fn(() => {
    const ray: any = normalize(positionGeometry as any)
    const { sky: plain, hdr, d, haze } = heaven(panorama, ray)
    const sky: any = plain.toVar()
    sky.addAssign(vec3(1, .465, .091).mul(smoothstep(.007, .009, d).oneMinus().mul(38)).mul(air.gloom.oneMinus().pow(3)).mul(live.night.oneMinus()).mul(air.veil.mul(.7).oneMinus()))
    const cloud = smoothstep(.25, 1.1, dot(hdr, vec3(.33)))
    const globe: any = giantPlanet(ray).toVar()
    const dim = globe.w.oneMinus()
    const cell = floor(vec2(atan(ray.z, ray.x), ray.y).mul(230)), id = fract(sin(dot(cell, vec2(12.9898, 78.233))).mul(43758.5453))
    const jig = vec2(fract(id.mul(917.3)), fract(id.mul(371.9))).sub(.5).mul(.6)
    const spot = length(fract(vec2(atan(ray.z, ray.x), ray.y).mul(230)).sub(.5).sub(jig))
    const rank = fract(id.mul(7919.7))
    const star = step(.965, id).mul(smoothstep(.17, .02, spot)).mul(pow(rank, 5).mul(1.5).add(.07))
    const tint = mix(vec3(1, .8, .62), vec3(.72, .84, 1), fract(id.mul(5113.1)))
    sky.addAssign(tint.mul(star).mul(smoothstep(.04, .45, ray.y)).mul(dim).mul(max(live.night.mul(cloud.oneMinus()), air.veil.mul(.6))))
    const m = distance(ray, moon), disc = smoothstep(.0215, .0205, m)
    const maria = grainAt(ray.mul(9)).a.mul(.5).add(grainAt(ray.mul(31)).g.mul(.35)).add(.35)
    sky.addAssign(vec3(.85, .87, .8).mul(disc.mul(1.5).mul(maria).add(pow(max(0, m.mul(1.4).oneMinus()), 14).mul(.05))).mul(live.night).mul(dim))
    // 昼の月と同じで、惑星の暗い側は空の色より暗くならない
    const path = float(.12).div(max(ray.y, 0).add(.12)), thin = exp(vec3(.28, .5, .95).mul(path).negate())
    sky.assign(sky.mul(mix(1, .93, globe.w)).add(globe.xyz.mul(thin).mul(mix(1.15, .55, live.night))))
    If(air.veil.greaterThan(.003), () => {
      sky.addAssign(vec3(.85, .92, 1.1).mul(meteors(ray)).mul(air.veil).mul(1.4).mul(dim))
    })
    const veil: any = cloudAt(ray)
    const flash = vec3(.62, .7, 1).mul(air.flash).mul(grainAt(vec3(ray.x.mul(.6), air.clock.mul(.7).floor().mul(.37), ray.z.mul(.6))).a.sub(.2).max(0).mul(3.2))
    sky.assign(sky.mul(veil.a).add(veil.rgb).add(flash.mul(veil.a.oneMinus())))
    const murky = exp(max(ray.y, 0).mul(mix(float(11), float(2.2), air.mist))).reciprocal().mul(air.mist.mul(1.2).min(1))
    return vec4(mix(sky, plain.mul(mix(1, .8, air.rain)).add(vec3(.3, .36, .5).mul(air.flash)), murky.mul(mix(1, haze, .15))), 1)
  })()
  const sky = new T.Mesh(new T.SphereGeometry(1, 48, 24), material)
  sky.scale.setScalar(2600)
  sky.frustumCulled = false
  sky.renderOrder = 1000
  return sky
}

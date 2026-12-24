import * as T from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'
import {
  atan, cameraPosition, cameraViewMatrix, clamp, cos, cross, dot, float, floor, fract, hash, length, max, mix, mx_noise_float, normalLocal, normalView, normalize,
  positionGeometry, positionLocal, positionViewDirection, positionWorld, smoothstep, sin, sqrt, step, uv, vec2, vec3, vec4,
} from 'three/tsl'
import { pane } from './bath'
import { swarm } from './downpour'
import { bath, shower, tapEnd, toilet, tub, tubEnd, vanity } from './layout'
import { live, target, wash } from './state'

const { damp, clamp: within } = T.MathUtils
const clock: any = wash.clock
// 湯気やしぶきは光を受けて白く見えるだけなので、浴室の明かりに比例させる
const lit: any = live.bath.mul(.62).add(.012)
const bowl = new T.Vector3(toilet.x, .252, bath.z1 - .436)
const spoutEnd = new T.Vector3(toilet.x, .886, bath.z1 - .0925)
const basin = { y: vanity.top + .036, z: 3.882 }

function water(color: number, opacity: number, finish: (m: any) => void) {
  const m = new T.MeshStandardMaterial({ color, roughness: .03, metalness: 0, transparent: true, opacity, depthWrite: false })
  m.userData.dress = finish
  return m
}
const graze: any = dot(normalView, positionViewDirection).abs().oneMinus()
const toView = (n: any): any => cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize()

// 蛇口から落ちる一本の水。表面のうねりは流れと一緒に落ちていく
export function stream(from: T.Vector3, to: number, r: number, on: any, floorAt: any = null) {
  const tall = from.y - to
  const m = water(0xffffff, .5, n => {
    const p: any = positionWorld
    const ripple = (k: number): any => mx_noise_float(vec3(p.x.mul(130).add(k), p.y.mul(17).add(clock.mul(24)), p.z.mul(130)))
    n.positionNode = (positionLocal as any).mul(vec3(sqrt(on as any), 1, sqrt(on as any))).add((normalLocal as any).mul(ripple(0).mul(r * .22)))
    n.normalNode = normalize((normalView as any).add(vec3(ripple(5), ripple(9).mul(.5), 0).mul(.75)))
    const cut = floorAt ? step(floorAt, p.y) : float(1)
    n.opacityNode = clamp(graze.pow(1.6).mul(.7).add(.16).add(smoothstep(.1, .5, ripple(13)).mul(.42)), 0, .92).mul(smoothstep(.02, .3, on)).mul(cut)
  })
  const g = new T.CylinderGeometry(r, r * .78, tall, 18, 36, true)
  const mesh = new T.Mesh(g, m)
  mesh.position.set(from.x, (from.y + to) / 2, from.z)
  return mesh
}

// 水面。一点から広がる輪と、ゆっくりしたうねりを法線だけで表す
export function pool(shape: T.BufferGeometry, color: number, body: number, hit: T.Vector3, drop: any, spin: any = null) {
  const m = water(color, .6, n => {
    const p: any = positionWorld
    const d: any = p.xz.sub(vec2(hit.x, hit.z)), r: any = length(d).max(.004)
    const ring: any = cos(r.mul(150).sub(clock.mul(26))).mul(smoothstep(.5, 0, r)).mul(drop).mul(.34)
    let slope: any = d.div(r).mul(ring)
    const wave = (k: number, v: number): any => vec2(mx_noise_float(vec3(p.xz.mul(k), clock.mul(v))), mx_noise_float(vec3(p.zx.mul(k).add(7), clock.mul(v))))
    slope = slope.add(wave(5, .35).mul(.022)).add(wave(26, 2.4).mul(drop).mul(.16))
    let foam: any = smoothstep(.12, .02, r).mul(drop).mul(.5)
    if (spin) {
      const a: any = atan(d.y, d.x), arms: any = sin(a.mul(3).add(r.mul(58)).sub(clock.mul(13)))
      slope = slope.add(vec2(d.y.negate(), d.x).div(r).mul(arms).mul(spin).mul(.5)).add(d.div(r).mul(spin).mul(.5))
      foam = foam.add(smoothstep(.35, 1, arms.add(mx_noise_float(vec3(p.xz.mul(60), clock.mul(5))))).mul(spin).mul(.55))
    }
    n.normalNode = toView(normalize(vec3(slope.x.negate(), 1, slope.y.negate())))
    n.colorNode = mix(vec3(...new T.Color(color).toArray()), vec3(.95), foam.min(1))
    n.opacityNode = clamp(graze.pow(3).mul(.6).add(body).add(foam), 0, .96)
  })
  const mesh = new T.Mesh(shape, m)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

export function rounded(w: number, d: number, r: number) {
  const s = new T.Shape(), a = w / 2, b = d / 2
  s.moveTo(-a + r, -b)
  s.lineTo(a - r, -b)
  s.absarc(a - r, -b + r, r, -Math.PI / 2, 0, false)
  s.lineTo(a, b - r)
  s.absarc(a - r, b - r, r, 0, Math.PI / 2, false)
  s.lineTo(-a + r, b)
  s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(-a, -b + r)
  s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5, false)
  return new T.ShapeGeometry(s, 16)
}

export const facing = (at: any, size: any) => {
  const away = normalize(cameraPosition.sub(at)), side = normalize(cross(vec3(0, 1, 0), away)), up = cross(away, side), local: any = positionGeometry
  return at.add(side.mul(local.x).add(up.mul(local.y)).mul(size))
}
const disc = (a: any, r: any): any => vec2(cos(a), sin(a)).mul(r)

// 落ちた水が跳ねる粒
export function splash(count: number, at: T.Vector3, ground: any, spread: number, lift: number, reach: number, on: any, bright: any = lit) {
  return swarm(count, (seed, m: MeshBasicNodeMaterial) => {
    const life: any = seed(1).mul(.16).add(.2), turn: any = clock.div(life).add(seed(2)), t: any = fract(turn).mul(life)
    const salt = hash(floor(turn).mul(37).add(seed(3).mul(911)))
    const a = salt.mul(6.283), start = disc(seed(4).mul(6.283), sqrt(seed(5) as any).mul(spread))
    const push = disc(a, hash(salt.mul(517)).mul(reach)), v: any = hash(salt.mul(91)).mul(.6).add(.4).mul(lift)
    const p = vec3(start.x.add(push.x.mul(t)).add(at.x), max(v.mul(t).sub(t.mul(t).mul(4.9)), 0).add(ground).add(.003), start.y.add(push.y.mul(t)).add(at.z))
    m.positionNode = facing(p, seed(6).mul(.0034).add(.0022))
    m.colorNode = vec3(1.1).mul(bright)
    m.opacityNode = smoothstep(.5, .15, length((uv() as any).sub(.5))).mul(.6).mul(on)
  })
}

function downfall() {
  const on: any = live.shower, top = shower.y - .005
  const drops = swarm(620, (seed, m) => {
    const life = Math.sqrt(top / 4.9 + .1) * .86, t: any = fract(clock.div(life).add(seed(1))).mul(life)
    const a: any = floor(seed(2).mul(48)).mul(2.4), r: any = sqrt(floor(seed(3).mul(6)).add(.5).div(6) as any)
    const start = disc(a, r.mul(shower.r - .01)), out = disc(a, r.mul(.16).add(seed(5).sub(.5).mul(.05)))
    const speed = t.mul(9.8).add(1.6), fall = t.mul(1.6).add(t.mul(t).mul(4.9))
    const p: any = vec3(start.x.add(out.x.mul(t)).add(shower.x), float(top).sub(fall), start.y.add(out.y.mul(t)).add(shower.z))
    const dir = normalize(vec3(out.x, speed.negate(), out.y)), away = cameraPosition.sub(p), local: any = positionGeometry
    const side = normalize(cross(dir, away)), far = length(away)
    m.positionNode = p.add(side.mul(local.x).mul(max(float(.0021), far.mul(.0013)))).add(dir.mul(local.y).mul(speed.mul(.011).add(.012)))
    const st: any = uv()
    m.colorNode = mix(vec3(.8, .88, .92), vec3(1.5), seed(7).pow(3)).mul(lit)
    m.opacityNode = smoothstep(0, .3, st.y).mul(smoothstep(1, .7, st.y)).mul(smoothstep(.5, .1, st.x.sub(.5).abs())).mul(seed(8).mul(.3).add(.22)).mul(step(seed(9), on)).mul(step(.004, p.y))
  })
  const rings = swarm(46, (seed, m) => {
    const turn: any = clock.mul(3.8).add(seed(1)), t: any = fract(turn), salt: any = hash(floor(turn).mul(53).add(seed(2).mul(733)))
    const at = disc(salt.mul(6.283), sqrt(hash(salt.mul(311)) as any).mul(.24)), local: any = positionGeometry
    m.positionNode = vec3(local.x.mul(t.mul(.1).add(.012)).add(at.x).add(shower.x), .0045, local.y.mul(t.mul(.1).add(.012)).add(at.y).add(shower.z))
    const r: any = length((uv() as any).sub(.5)).mul(2)
    m.colorNode = vec3(.9).mul(lit)
    m.opacityNode = smoothstep(.7, .88, r).mul(smoothstep(1, .9, r)).mul(t.oneMinus().pow(2)).mul(.15).mul(on)
  })
  return [drops, rings, splash(240, new T.Vector3(shower.x, 0, shower.z), float(0), .23, 1.15, .7, on)]
}

function vapour() {
  return swarm(54, (seed, m) => {
    const tubby: any = step(.55, seed(1)), life = seed(2).mul(5).add(7), t: any = fract(clock.div(life).add(seed(3)))
    const a = seed(4).mul(6.283).add(t.mul(1.4))
    const at = disc(a, seed(5).mul(.34).add(t.mul(.22)))
    const x = mix(float(shower.x), float(tub.x), tubby).add(at.x), z = mix(float(shower.z - .15), float(tub.z), tubby).add(at.y.mul(mix(1, 1.9, tubby)))
    const p = vec3(max(x, bath.x0 + .12), mix(float(.35), float(.55), tubby).add(t.mul(1.6)), z.min(bath.z1 - .1))
    m.positionNode = facing(p, t.mul(.55).add(.4))
    const st: any = (uv() as any).sub(.5), far = length(cameraPosition.sub(p))
    const cloud = mx_noise_float(vec3(st.mul(3.2).add(seed(6).mul(40)), clock.mul(.22).add(seed(7).mul(9)))).mul(.5).add(.62)
    m.colorNode = vec3(.95, .97, 1).mul(lit).mul(.9)
    m.opacityNode = smoothstep(.5, .05, length(st)).mul(cloud).mul(sin(t.mul(Math.PI))).mul(wash.steam).mul(.17).mul(smoothstep(.25, 1, far))
  })
}

// 湯気で曇り、しぶきの筋が流れるガラス
pane.userData.dress = (n: any) => {
  const p: any = positionWorld
  const streak: any = mx_noise_float(vec3(p.z.mul(44), p.y.mul(3).add(clock.mul(.16)), 2)), dots: any = mx_noise_float(p.mul(vec3(0, 95, 95)))
  const fog: any = (wash.steam as any).mul(smoothstep(-.2, 1.1, p.y.add(mx_noise_float(p.mul(2.4)).mul(.35)))).mul(smoothstep(.3, .46, streak).mul(.75).oneMinus())
  const near: any = smoothstep(1.1, .4, p.z.sub(shower.z).abs()).mul(wash.soak)
  n.opacityNode = clamp(graze.pow(4).mul(.5).add(.045).add(fog.mul(.62)).add(smoothstep(.3, .42, dots).mul(near).mul(.3)), 0, .9)
  n.roughnessNode = mix(.03, .6, fog)
}

type Parts = { toy: T.Group, lid: T.Group, lever: T.Group, roll: T.Group, tail: T.Group }
type Noise = { flush(): void, paper(): void, squeak(): void, rub(): void }

export function plumbing(sound: Noise) {
  const group = new T.Group()
  const tap: any = live.tap, fill: any = wash.fill, spout: any = wash.spout, level: any = wash.level
  const surface: any = level.mul(tub.high - tub.low).add(tub.low)
  const bathwater = pool(rounded(1, 1, .2), 0x9fcfc6, .34, tubEnd, fill)
  const bowlwater = pool(rounded(1, 1, .46), 0xdfeaea, .2, bowl, float(0), wash.swirl)
  const puddle = pool(rounded(.25, .16, .06), 0xe6efef, .12, new T.Vector3(tapEnd.x, 0, tapEnd.z - .02), tap)
  puddle.position.set(vanity.x, basin.y, basin.z)
  const topup = pool(rounded(.22, .085, .04), 0xe6efef, .12, spoutEnd, spout)
  topup.position.set(toilet.x, .774, bath.z1 - .108)
  const solids = [
    bathwater, bowlwater, puddle, topup,
    stream(tapEnd, basin.y, .0068, tap), stream(tubEnd, tub.low, .0125, fill, surface), stream(spoutEnd, .772, .0034, spout),
  ]
  const sprays = [
    splash(46, tapEnd, float(basin.y), .012, .62, .22, tap), splash(90, tubEnd, surface, .025, .8, .34, fill), splash(16, spoutEnd, float(.774), .006, .35, .1, spout),
    ...downfall(), vapour(),
  ]
  solids.forEach(m => m.renderOrder = 1)
  group.add(...solids, ...sprays)

  let flushed = 99, pulled = 0, wiped = 99, squeezed = 0, spin = 0, plug = true, running = false
  return {
    group, solids,
    get filling() { return running },
    get full() { return wash.level.value > .62 },
    get busy() { return flushed < 9 },
    get misty() { return wash.steam.value > .3 && wiped > 2 },
    flush() {
      if (flushed < 9) return
      flushed = 0
      sound.flush()
    },
    // 湯を張る、止める、抜く
    turn() {
      if (running) running = false
      else if (wash.level.value > .62) plug = false
      else {
        plug = true
        running = true
      }
    },
    get draining() { return !plug },
    pull() {
      pulled = 1
      sound.paper()
    },
    wipe() {
      wiped = 0
      sound.rub()
    },
    squeeze() {
      squeezed = 1
      sound.squeak()
    },
    warm(on: boolean) {
      for (const m of [...solids, ...sprays]) m.visible = on
      for (const m of solids) m.frustumCulled = !on
      bowlwater.visible = true
    },
    update(dt: number, parts: Parts) {
      const set = (u: { value: number }, v: number) => u.value = v
      wash.clock.value = (wash.clock.value + dt) % 600
      const { level, steam, soak } = wash
      set(wash.fill, damp(wash.fill.value, running ? 1 : 0, 6, dt))
      if (level.value >= 1) running = false
      level.value = within(level.value + (running ? dt / 26 : plug ? 0 : -dt / 13), 0, 1)
      if (!level.value && !running) plug = true
      const hot = Math.min(1, live.shower.value + wash.fill.value * .6 + level.value * .16)
      const leave = .022 + live.fan.value * .09 + live.privy.value * .05
      set(steam, hot > steam.value ? damp(steam.value, hot, .085, dt) : damp(steam.value, hot, leave * 2, dt))
      set(soak, within(soak.value + (target.shower ? dt * .8 : -dt * .025), 0, 1))
      flushed += dt
      const f = flushed
      set(wash.swirl, f < 7 ? T.MathUtils.smoothstep(f, .1, .8) * (1 - T.MathUtils.smoothstep(f, 3.2, 5.5)) : 0)
      set(wash.dip, f < 9 ? T.MathUtils.smoothstep(f, 1.2, 3) * (1 - T.MathUtils.smoothstep(f, 4.2, 8.5)) : 0)
      set(wash.spout, damp(wash.spout.value, f > .7 && f < 8.2 ? 1 : 0, 9, dt))
      wiped += dt
      // 拭いた跡は二十秒ほどでまた曇る
      set(wash.wipe, wiped < 1.6 ? wiped / 1.6 * 1.05 : Math.max(0, 1.05 - Math.max(0, wiped - 14) / 14))

      bathwater.position.set(tub.x, T.MathUtils.lerp(tub.low - .006, tub.high, level.value), tub.z)
      bathwater.scale.set(T.MathUtils.lerp(.46, .572, level.value), T.MathUtils.lerp(1.21, 1.47, level.value), 1)
      const low = 1 - wash.dip.value * .42
      bowlwater.position.set(bowl.x, bowl.y - wash.dip.value * .055, bowl.z)
      bowlwater.scale.set(.196 * low, .284 * low, 1)
      bathwater.visible = level.value > .004
      puddle.visible = solids[4].visible = sprays[0].visible = live.tap.value > .01
      solids[5].visible = sprays[1].visible = wash.fill.value > .01
      topup.visible = solids[6].visible = sprays[2].visible = wash.spout.value > .01
      for (const i of [3, 4, 5]) sprays[i].visible = live.shower.value > .01
      sprays[6].visible = steam.value > .01

      const t = wash.clock.value, afloat = Math.min(1, level.value * 6)
      const squash = 1 - Math.sin(Math.min(1, squeezed) * Math.PI) * .28
      squeezed = Math.max(0, squeezed - dt * 3)
      parts.toy.position.set(tub.x + .05 + Math.sin(t * .31) * .05 * afloat, T.MathUtils.lerp(tub.low - .004, tub.high - .012, level.value) + Math.sin(t * 1.5) * .003 * afloat, 3.2 + Math.sin(t * .23 + 1) * .11 * afloat)
      parts.toy.rotation.set(Math.sin(t * 1.3) * .05 * afloat, 2.2 + Math.sin(t * .17) * .9 * afloat, Math.sin(t * 1.7) * .06 * afloat)
      parts.toy.scale.set(1.5 * (2 - squash), 1.5 * squash, 1.5 * (2 - squash))
      parts.lever.rotation.x = live.tap.value * -.5
      pulled = Math.max(0, pulled - dt * 1.1)
      const tug = pulled > 0 ? Math.sin((1 - pulled) * Math.PI) : 0
      spin += tug * dt * 9
      parts.roll.rotation.z = spin
      parts.tail.scale.y = 1 + tug * 1.5
      parts.tail.rotation.z = tug * -.16
    },
  }
}
export type Plumbing = ReturnType<typeof plumbing>

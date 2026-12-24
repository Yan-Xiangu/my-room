import * as T from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import {
  cameraPosition, cross, exp, float, fract, hash, instanceIndex, length, max, mix, normalize, positionGeometry, select, sin,
  smoothstep, uv, varying, vec2, vec3,
} from 'three/tsl'
import { uniform } from 'three/tsl'
import { balcony, roof, street } from './layout'
import { live } from './state'
import { air } from './weather'

// 手すりの外側だけに降らせる範囲。屋上に居るときは西へずらして屋上にも降らせる
const from = [balcony.x1 + .12, street, -19], size = [38, 24, 38]
const start = uniform(from[0])
export const sheltered = from[0], aloft = roof.x0 - 5

export function swarm(count: number, build: (seed: (k: number) => any, material: MeshBasicNodeMaterial) => void) {
  const g = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(1, 1)
  g.setIndex(quad.index)
  for (const key of ['position', 'normal', 'uv']) g.setAttribute(key, quad.attributes[key])
  g.instanceCount = count
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, fog: false })
  build(k => hash(instanceIndex.add(k * 7919)), m)
  const mesh = new T.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  return mesh
}

// 手前ほど密になるよう奥行きを偏らせる
const spot = (seed: (k: number) => any) => vec2(seed(1).pow(1.7).mul(size[0]).add(start), seed(2).mul(size[2]).add(from[2]))

export function downpour() {
  const rain = swarm(15000, (seed, m) => {
    const p: any = spot(seed), speed = seed(4).mul(4).add(11)
    const y: any = fract(seed(3).sub(air.clock.mul(speed).div(size[1]))).mul(size[1]).add(from[1])
    const lean = vec3(-.07, -1, .1).normalize()
    const at: any = vec3(p.x, y, p.y)
    const away = cameraPosition.sub(at), dist: any = length(away)
    const side = normalize(cross(lean, away))
    const local: any = positionGeometry
    m.positionNode = at.add(side.mul(local.x).mul(max(float(.0022), dist.mul(.00078)))).add(lean.mul(local.y).mul(seed(5).mul(.4).add(.45)))
    const st: any = uv()
    const soft = smoothstep(0, .35, st.y).mul(smoothstep(1, .65, st.y))
    const bright = mix(vec3(.66, .72, .8), vec3(.17, .16, .17), live.night).add(vec3(.6, .7, .9).mul(air.flash))
    m.colorNode = bright
    m.opacityNode = soft.mul(.42).mul(smoothstep(.8, 3.2, dist)).mul(varying(select(seed(6).lessThan(air.rain), float(1), float(0)) as any)).mul(exp(dist.mul(-.035) as any))
  })
  const snow = swarm(6000, (seed, m) => {
    const p: any = spot(seed), speed = seed(4).mul(.7).add(.75)
    const y: any = fract(seed(3).sub(air.drift.mul(speed).div(size[1]))).mul(size[1]).add(from[1])
    const phase = seed(7).mul(6.28), sway = sin(air.clock.mul(seed(8).mul(.8).add(.5)).add(phase))
    const at: any = vec3(p.x.add(sway.mul(.35)), y, p.y.add(sin(air.clock.mul(.6).add(phase.mul(2))).mul(.4)))
    const away = normalize(cameraPosition.sub(at)), dist: any = length(cameraPosition.sub(at))
    const side = normalize(cross(vec3(0, 1, 0), away)), up = cross(away, side)
    const local: any = positionGeometry
    const glow = air.motes.greaterThan(air.snow)
    const grow = max(seed(5).mul(.016).add(.014), dist.mul(.0019))
    m.positionNode = at.add(side.mul(local.x).add(up.mul(local.y)).mul(grow).mul(2))
    const dot: any = smoothstep(.5, .12, length((uv() as any).sub(.5)))
    const flake = mix(vec3(.95, .98, 1.04), vec3(.2, .2, .23), live.night)
    const ember = mix(vec3(1.3, 1.05, .62), vec3(.32, .9, 1), live.night).mul(sin(air.clock.mul(1.7).add(phase)).mul(.4).add(.8))
    m.colorNode = select(glow, ember, flake)
    m.opacityNode = dot.mul(.85).mul(smoothstep(.9, 2.4, dist)).mul(varying(select(seed(6).lessThan(max(air.snow, air.motes.mul(.45))), float(1), float(0)) as any)).mul(exp(dist.mul(-.022) as any))
  })
  const group = new T.Group()
  group.add(rain, snow)
  return {
    group,
    warm() {
      rain.visible = snow.visible = true
    },
    // 屋上かどうかで降らせる範囲を切り替える
    over(top: boolean) {
      start.value = top ? aloft : sheltered
    },
    update() {
      rain.visible = air.rain.value > .01
      snow.visible = Math.max(air.snow.value, air.motes.value) > .01
    },
  }
}

import * as T from 'three'
import { HalfFloatType, RGFormat, RenderPipeline, type WebGPURenderer } from 'three/webgpu'
import {
  Fn, If, Loop, agxToneMapping, clamp, dot, exp, float, floor, fract, getViewPosition, length, max, min, mix, mrt, normalize,
  output, pass, perspectiveDepthToViewZ, rtt, select, sRGBTransferOETF, screenCoordinate, screenSize, screenUV, sin, smoothstep, step, texture, uniform, vec2, vec3, vec4, velocity,
} from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { traa } from 'three/addons/tsl/display/TRAANode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { opening, room, sunDir } from './layout'
import type { Detail } from './quality'
import { compileLater } from './startup'
import { live } from './state'
import { air } from './weather'

const gradientNoise = (p: any) => fract(fract(dot(p, vec2(.06711056, .00583715))).mul(52.9829189))

export function optics(renderer: WebGPURenderer, scene: T.Scene, camera: T.PerspectiveCamera, sun: T.DirectionalLight) {
  const time = uniform(0), exposure = uniform(1), vignette = uniform(1)
  // 第一夜の画面。fear は色が抜けて縁が沈む度合い、tear は像が横に裂ける度合い
  const fear = uniform(0), tear = uniform(0)
  const world = uniform(camera.matrixWorld), unproject = uniform(camera.projectionMatrixInverse)
  const eye = uniform(new T.Vector3())
  const toSun = uniform(sun.shadow.matrix)
  const steps = uniform(14)

  const view = pass(scene, camera)
  view.setMRT(mrt({ output, velocity }))
  const track = view.getTexture('velocity')
  track.format = RGFormat
  track.type = HalfFloatType
  const color = view.getTextureNode('output')
  const depth = view.getTextureNode('depth')
  const motion = view.getTextureNode('velocity')

  const occlusion = ao(depth, null as any, camera)
  occlusion.resolutionScale = .5
  occlusion.radius.value = .32
  occlusion.thickness.value = .6
  occlusion.useTemporalFiltering = true

  // 窓から差す光の筋。ノイズは後段の TRAA が均す
  const shafts = Fn(([st]: [any]) => {
    const total = float(0).toVar()
    If(live.night.lessThan(.98), () => {
      const p = getViewPosition(st, depth.sample(st).r, unproject)
      const ray: any = world.mul(vec4(p, 0)).xyz
      const dir: any = normalize(ray).toVar()
      // 視線が部屋の中を通る区間だけを刻む
      const safe = select(dir.abs().lessThan(vec3(1e-4)), vec3(1e-4), dir)
      const a: any = vec3(room.x0 - .05, 0, room.z0).sub(eye).div(safe), b: any = vec3(room.x1 + .1, room.h, room.z1).sub(eye).div(safe)
      const lo: any = min(a, b), hi: any = max(a, b)
      const from: any = max(lo.x, lo.y, lo.z, 0).toVar()
      const reach: any = min(hi.x, hi.y, hi.z, length(ray), 8).sub(from).toVar()
      If(reach.greaterThan(0), () => {
        const stride = reach.div(steps)
        const jitter = gradientNoise(screenCoordinate.xy.add(fract(time.mul(7.3)).mul(190)))
        Loop(steps.toInt(), ({ i }: any) => {
          const at: any = eye.add(dir.mul(stride.mul(float(i).add(jitter)).add(from)))
          const s: any = toSun.mul(vec4(at, 1)).xyz
          const lit: any = texture(sun.shadow.map!.depthTexture!, vec2(s.x, s.y.oneMinus())).compare(s.z)
          total.addAssign(lit.mul(smoothstep(room.x1 + .1, room.x1 - .2, at.x)))
        })
        const facing: any = max(0, dot(dir, vec3(sunDir.x, sunDir.y, sunDir.z)))
        const phase = float(.35).add(facing.pow(5).mul(1.5))
        total.mulAssign(stride.mul(phase).mul(live.night.oneMinus()).mul(air.gloom.oneMinus()).mul(air.veil.mul(.8).oneMinus()))
      })
    })
    return vec3(1, .74, .5).mul(total).mul(.02)
  })

  // 半解像度の遮蔽を、奥行きの近い画素だけで均す
  const softened = Fn(([st]: [any]) => {
    const far: any = (at: any) => perspectiveDepthToViewZ(depth.sample(at).r, float(camera.near), float(camera.far))
    const here = far(st).toVar(), texel: any = vec2(3.4).div(screenSize)
    const sum = float(0).toVar(), weight = float(0).toVar()
    for (const i of [-1, 0, 1]) {
      for (const j of [-1, 0, 1]) {
        const at: any = st.add(texel.mul(vec2(i, j)))
        const w: any = exp(far(at).sub(here).abs().div(here.abs()).mul(-60)).toVar()
        sum.addAssign((occlusion as any).getTextureNode().sample(at).r.mul(w))
        weight.addAssign(w)
      }
    }
    return sum.div(max(weight, .001))
  })

  // 窓ガラスの水滴。窓の面との交点から求めるので、手前の家具には掛からない
  const droplets = Fn(([st]: [any]) => {
    const shift = vec3(0).toVar()
    If(air.wet.greaterThan(.02).and(eye.x.lessThan(room.x1 + .05)), () => {
      const ray: any = world.mul(vec4(getViewPosition(st, depth.sample(st).r, unproject), 0)).xyz
      const t: any = float(room.x1 + .07).sub(eye.x).div(ray.x)
      const hit: any = eye.add(ray.mul(t))
      const pane = t.greaterThan(0).and(t.lessThan(.995)).and(hit.y.greaterThan(.05)).and(hit.y.lessThan(opening.h - .05))
        .and(hit.z.lessThan(opening.z1 - .05)).and(hit.z.greaterThan(live.door.mul(1.25).add(opening.z0 + .05)))
      If(pane, () => {
        const layer = (cell: number, speed: number, tall: number, rate: number) => {
          const q: any = vec2(hit.z, hit.y).mul(cell).toVar()
          const column: any = floor(q.x), slip: any = fract(sin(column.mul(91.7)).mul(4375.5))
          q.y.addAssign(air.clock.mul(speed).mul(slip.add(.35)).add(slip.mul(17)))
          q.y.divAssign(tall)
          const id: any = floor(q), f: any = (fract(q) as any).sub(.5)
          const h: any = fract(sin(dot(id, vec2(127.1, 311.7))).mul(43758.5453)), h2: any = fract(h.mul(57.31))
          const rel: any = vec2(f.x.sub(h.sub(.5).mul(.5)), f.y.sub(h2.sub(.5).mul(.4)).mul(tall))
          const r = h2.mul(.16).add(.1), d: any = length(rel)
          const bead = smoothstep(r, r.mul(.35), d).mul(step(h as any, air.wet.mul(rate)))
          shift.addAssign(vec3(rel.mul(bead).div(r), bead))
        }
        layer(26, 0, 1, .55)
        layer(52, 0, 1, .4)
        layer(13, 1.5, 2.6, .5)
        layer(17, 0, 1, .22)
      })
    })
    return shift
  })

  const lit = Fn(() => {
    const st = screenUV
    const drop: any = droplets(st).toVar()
    // 水滴はレンズのように上下左右が逆に映る
    const bent: any = clamp(st.add(drop.xy.mul(vec2(-.03, .045))), 0, 1)
    const c: any = color.sample(bent).rgb.toVar()
    c.mulAssign(mix(1, drop.y.mul(-.34).add(1.16), min(drop.z, 1)))
    const luma = dot(c, vec3(.2126, .7152, .0722))
    const shade = softened(st)
    c.mulAssign(mix(shade, 1, smoothstep(.5, 2, luma.mul(exposure))))
    c.addAssign(shafts(st))
    return vec4(min(c, vec3(60)), 1)
  })()

  const bare = { depthBuffer: false }
  const steady: any = (traa(rtt(lit, null as any, null as any, bare) as any, depth, motion, camera) as any).getTextureNode()
  const haze = bloom(steady.mul(exposure), .07, .55, 1.4)

  const film = Fn(() => {
    const lens = screenUV.mul(2).sub(1)
    const r2 = dot(lens, lens)
    const shown: any = vec3(steady.rgb).toVar()
    If(tear.greaterThan(0), () => {
      const row: any = floor(screenUV.y.mul(46).add(fract(time.mul(17)).mul(60))), slip: any = fract(sin(row.mul(12.9898).add(floor(time.mul(24)).mul(3.1))).mul(43758.5453)).sub(.5)
      const off: any = vec2(slip.mul(tear).mul(step(.32, slip.abs())).mul(.14), 0), split: any = vec2(tear.mul(.012), 0)
      const at: any = clamp(screenUV.add(off), 0, 1)
      shown.assign(vec3(steady.sample(clamp(at.add(split), 0, 1)).r, steady.sample(at).g, steady.sample(clamp(at.sub(split), 0, 1)).b))
    })
    const x: any = shown.mul(exposure).add((haze as any).rgb).mul(float(1).sub(r2.mul(.13).mul(vignette))).toVar()
    x.mulAssign(mix(vec3(.9, 1, 1.17), vec3(.9, 1, 1.19), live.night))
    const tone: any = (sRGBTransferOETF(clamp(agxToneMapping(x, float(1)) as any, 0, 1) as any) as any).toVar()
    const luma = dot(tone, vec3(.23, .69, .08))
    tone.assign(mix(vec3(luma), tone, 1.14))
    tone.assign(mix(tone, smoothstep(0, 1, tone), .34))
    If(fear.greaterThan(0), () => {
      const cold: any = vec3(dot(tone, vec3(.23, .69, .08))).mul(vec3(.93, 1, 1.02))
      tone.assign(mix(tone, cold, fear.mul(.62)).mul(smoothstep(.25, 1.75, r2).mul(fear).mul(.85).oneMinus()))
      const speck: any = fract(sin(dot(floor(screenCoordinate.xy.mul(.7)).add(fract(time).mul(911)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(.5)
      tone.addAssign(speck.mul(fear).mul(.055))
    })
    const grain = gradientNoise(floor(screenCoordinate.xy).add(fract(time.mul(13)).mul(243))).sub(.5)
    return vec4((clamp(tone, 0, 1) as any).add(grain.mul(.01)), 1)
  })()

  const pipeline = new RenderPipeline(renderer, film)
  pipeline.outputColorTransform = false
  return {
    exposure, vignette, fear, tear,
    tune(detail: Detail) {
      occlusion.samples.value = detail.occlusion
      steps.value = detail.shafts
    },
    prepare: (group: T.Object3D, urgent = false, dress?: () => () => void) => compileLater(urgent, renderer, group, scene, camera, view.renderTarget, view.getMRT(), dress),
    draw(seconds: number) {
      time.value = seconds
      camera.updateMatrixWorld()
      eye.value.setFromMatrixPosition(camera.matrixWorld)
      pipeline.render()
    },
  }
}

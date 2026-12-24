import * as T from 'three'
import { EnvironmentNode, MeshStandardNodeMaterial, PhysicalLightingModel } from 'three/webgpu'
import {
  If, attribute, cameraPosition, cameraWorldMatrix, clamp, diffuseColor, dot, float, floor, hash, max, mix, mx_noise_float, normalView, normalViewGeometry, normalWorld,
  normalize, pmremTexture, positionViewDirection, positionWorld, pow4, roughness, select, smoothstep, step, texture,
  texture3D, uniform, uv, vec2, vec3,
} from 'three/tsl'
import { caves, fridge } from './appliances'
import type { Openness } from './canopy'
import { captureEye, cells, door, elevator, glass, hall, hallEye, hallGrid, origin, pitch, room, shower, slabs, tube, unitNames, units, unitSlab, type UnitName } from './layout'
import { away as offFloor, gates, live, shine, torch, wash } from './state'
import { air } from './weather'

export type Kind = 'room' | 'city' | 'hall' | UnitName
export const perKind = <V>(make: (kind: Kind) => V) =>
  Object.fromEntries((['room', 'city', 'hall', ...unitNames] as Kind[]).map(k => [k, make(k)])) as Record<Kind, V>
export type Rig = { field: T.Texture, reflection: Record<Kind, T.Texture>, lights: Record<Kind, any>, open: Openness }

export const screenGain = uniform(1)
export const reflectionGain = perKind(() => uniform(1))

// 庫内灯のひとつの光源から、面の向きと隅の暗さを求める
function cavern(name: keyof typeof caves, shine: number) {
  const { lamp, fall, lo, hi, levels } = caves[name], p: any = positionWorld, n: any = normalWorld
  const to: any = vec3(...lamp as [number, number, number]).sub(p), away: any = dot(to, to), dir: any = to.div(away.sqrt())
  const within: any = step(lo[2], p.z)
  const corner = (d: any, lean: any) => mix(float(1), smoothstep(-.02, .075, d).mul(.5).add(.5), lean.abs().oneMinus().mul(within))
  let rise: any = p.y.sub(lo[1]).min(float(hi[1]).sub(p.y))
  for (const y of levels) rise = rise.min(p.y.sub(y).abs())
  const nook = corner(p.x.sub(lo[0]).min(float(hi[0]).sub(p.x)), n.x).mul(corner(rise, n.y)).mul(corner(float(hi[2]).sub(p.z), n.z))
  const reach: any = away.mul(fall).add(1).reciprocal(), face: any = max(0, dot(n, dir).mul(.72).add(.28))
  const view: any = cameraPosition.sub(p).normalize(), glint: any = max(0, dot(n, view.add(dir).normalize())).pow(mix(18, 90, shine)).mul(shine)
  return { body: face.mul(1.15).add(.34).mul(reach).mul(nook), glint: glint.mul(reach) }
}

const gains: Record<string, any> = {
  ceiling: live.ceiling,
  lamp: live.lamp,
  fairy: live.night.mul(.94).add(.06).mul(live.fairy),
  screen: screenGain,
  street: live.night.mul(7).add(.4),
  sign: live.night.mul(1.5).add(.35),
  hall: float(1),
  cab: shine.cab,
  lens: shine.tint,
  flicker: shine.tint.mul(shine.flicker),
  ...Object.fromEntries(unitNames.map(name => [name, live[name]])),
  radio: live.radio.mul(.95).add(.04),
  stir: live.stir,
  fridge: smoothstep(.015, .09, live.fridge).mul(screenGain).mul(3),
  oven: live.oven.mul(screenGain).mul(3),
  cool: live.cool,
  pane: live.night.oneMinus().mul(air.gloom.mul(.45).oneMinus()).add(.012),
  // 1〜3 階の戸の下から漏れる灯り。homes は昼も薄く、late は夜だけ、day は昼だけ
  homes: live.night.mul(.8).add(.2),
  late: live.night,
  day: live.night.oneMinus().mul(.9).add(.1),
}
// 外の明かりのほかは、停電で消える
const outdoors = ['street', 'sign', 'pane']
const lampGain = Object.fromEntries(Object.entries(gains).map(([k, v]) => [k, outdoors.includes(k) ? v : v.mul(shine.power)]))

// 手に持った懐中電灯。影は目のすぐ脇から出るのでほとんど見えず、省く
export function torchLight(n: any = normalWorld): any {
  const to: any = torch.at.sub(positionWorld), away: any = dot(to, to), dir: any = to.div(away.sqrt())
  const aim: any = dot(dir.negate(), torch.to), spot: any = smoothstep(.88, .985, aim).mul(.85).add(smoothstep(.74, .95, aim).mul(.15))
  return vec3(1, .95, .86).mul(max(0, dot(dir, n)).mul(.85).add(.15)).mul(spot).div(away.add(.55)).mul(torch.on).mul(9)
}

// 反射を壁の位置で補正するための箱
const boxes = {
  room: { eye: captureEye, lo: new T.Vector3(room.x0, 0, room.z0), hi: new T.Vector3(room.x1, room.h, room.z1) },
  hall: { eye: hallEye, lo: new T.Vector3(hall.x0, 0, hall.z0), hi: new T.Vector3(hall.x1, hall.h, hall.z1) },
  ...Object.fromEntries(unitNames.map(name => {
    const u = units[name]
    return [name, { eye: u.eye, lo: new T.Vector3(u.x0, 0, u.z0), hi: new T.Vector3(u.x1, u.h, u.z1) }]
  })) as Record<UnitName, { eye: T.Vector3, lo: T.Vector3, hi: T.Vector3 }>,
  cab: { eye: new T.Vector3(elevator.x, 1.3, (elevator.z0 + elevator.z1) / 2), lo: new T.Vector3(elevator.x0, 0, elevator.z0), hi: new T.Vector3(elevator.x1, elevator.h, elevator.z1) },
}

class Reflection extends EnvironmentNode {
  private map: T.Texture
  private gain: any
  private kind: Kind
  private open: Openness
  private matte: boolean
  private cab: boolean
  constructor(map: T.Texture, gain: any, kind: Kind, open: Openness, matte: boolean, cab = false) {
    super(null as any)
    this.map = map
    this.gain = gain
    this.kind = kind
    this.open = open
    this.matte = matte
    this.cab = cab
  }
  setup(builder: any): any {
    const bounced: any = mix(positionViewDirection.negate().reflect(normalView), normalView, pow4(roughness)).normalize()
    const dir: any = bounced.transformDirection(cameraWorldMatrix)
    let ray = dir
    const boxed = this.kind !== 'city'
    if (this.kind !== 'city') {
      const b = this.cab ? boxes.cab : boxes[this.kind]
      const eye = vec3(b.eye.x, b.eye.y, b.eye.z)
      const lo = vec3(b.lo.x, b.lo.y, b.lo.z), hi = vec3(b.hi.x, b.hi.y, b.hi.z)
      const safe = select(dir.abs().lessThan(vec3(1e-4)), vec3(1e-4), dir)
      const far = max(lo.sub(positionWorld).div(safe), hi.sub(positionWorld).div(safe))
      const reach = far.x.min(far.y).min(far.z)
      ray = select(this.kind === 'room' ? positionWorld.x.lessThan(room.x1 + .02) : float(1).greaterThan(0), positionWorld.add(dir.mul(reach)).sub(eye), dir).normalize()
    }
    // 建物に囲まれた場所では空が映り込まない
    const seen: any = boxed ? float(1) : this.open(positionWorld, dir).pow(1.3).mul(this.matte ? .12 : 1)
    builder.context.radiance.addAssign(pmremTexture(this.map, ray, roughness).mul(this.gain).mul(seen).mul(this.kind === 'city' ? 1 : shine.power.mul(.94).add(.06)))
    return null
  }
}

function probeLight(field: T.Texture, kind: Kind, n: any = normalWorld, site: any = positionWorld) {
  const n2 = n.mul(n)
  const size = vec3(cells.x, cells.y, slabs)
  const at: any = site.add(n.mul(pitch)).sub(vec3(origin.x, origin.y, origin.z)).div(pitch)
  // 窓側の壁をまたいで補間すると外光が漏れる
  const wall = (room.x1 + .07 - origin.x) / pitch
  const inner = site.x.lessThan(room.x1 + .07)
  const x = select(inner, at.x.min(Math.floor(wall - .5)), at.x.max(Math.ceil(wall + .5)))
  const main: any = clamp(vec3(x, at.y, at.z), vec3(0), vec3(cells.x, cells.y, cells.z).sub(1))
  const p: any = site.add(n.mul(hallGrid.pitch))
  const side: any = clamp(vec3(p.z.sub(hallGrid.z).div(hallGrid.pitch), at.y, p.x.sub(hallGrid.x).div(pitch)), vec3(0), vec3(cells.x, cells.y, hallGrid.slabs).sub(1))
  const u = kind in units ? units[kind as UnitName] : null
  let spot: any
  if (u) {
    const q: any = positionWorld.add(n.mul(vec3(u.grid.pitch, pitch, .12)))
    spot = clamp(vec3(q.x.sub(u.grid.x).div(u.grid.pitch), at.y, q.z.sub(u.grid.z).div(pitch)), vec3(0), vec3(cells.x, cells.y, u.grid.slabs).sub(1)).add(vec3(0, 0, unitSlab[kind as UnitName]))
  } else spot = select(site.x.lessThan(hall.x1 + .07), side.add(vec3(0, 0, cells.z)), main)
  const st: any = spot.add(.5).div(size)
  const face = (value: any, lobe: number) => {
    const side = select(value.greaterThanEqual(0), float(lobe), float(lobe + 1))
    return texture3D(field as any, vec3(side.add(st.x).div(6), st.y, st.z)).level(float(0)).rgb
  }
  // 稲光は窓から差し込み、奥へ行くほど弱まる
  const depth = room.x1 - origin.x
  const near = smoothstep(origin.x - depth * .25, room.x1, positionWorld.x)
  const bolt = vec3(.55, .68, 1).mul(air.flash).mul(near.mul(near)).mul(n.x.mul(.45).add(.55)).mul(.2)
    .mul(select(inner, live.curtain.mul(.86).oneMinus(), float(1)))
  // 開いた玄関から廊下の明かりがこぼれる
  const gap: any = vec3(room.x0 - .05, door.h * .5, door.z).sub(positionWorld), far = dot(gap, gap)
  const aim = gap.div(far.sqrt())
  const spill = vec3(1, .86, .68).mul(max(0, dot(aim, n)).mul(max(0, aim.x.negate()))).div(far.add(.35)).mul(live.entry)
    .mul(step(room.x0, positionWorld.x)).mul(.15).mul(shine.power)
  let sum: any = face(n.x, 0).mul(n2.x).add(face(n.y, 2).mul(n2.y)).add(face(n.z, 4).mul(n2.z))
  // 戸口を通り抜ける明かり。戸の開き具合に比例する。out は戸口から光が出ていく向き
  const pass = (name: UnitName, axis: 'x' | 'z', out: number) => {
    const d = units[name].door, hole: any = vec3(d.x, d.h * .5, d.z).sub(positionWorld), away: any = dot(hole, hole), toward: any = hole.div(away.sqrt())
    return max(0, dot(toward, n)).div(away.add(.4)).mul(live[gates[name]]).mul(max(0, toward[axis].mul(-out)))
  }
  const own = (name: UnitName) => vec3(...new T.Color(units[name].lamps[0].color).toArray()).mul(live[name]).mul(shine.power)
  if (kind === 'bath') {
    const day = mix(vec3(1, .74, .55), vec3(.7, .8, 1), air.gloom).mul(live.night.oneMinus()).mul(.09)
    return sum.add(day.add(vec3(1, .85, .68).mul(live.ceiling.mul(.07).add(live.lamp.mul(.02)))).mul(pass('bath', 'z', 1))).mul(Math.PI)
  }
  if (kind === 'washitsu') {
    const set: any = vec3(tube.x, tube.y, tube.z).sub(positionWorld), away: any = dot(set, set), flicker = mx_noise_float(vec3(wash.clock.mul(9), 0, 0)).mul(.45).add(.8)
    sum = sum.add(vec3(.55, .74, 1).mul(max(0, dot(set.div(away.sqrt()), n))).div(away.add(.3)).mul(flicker).mul(live.tv).mul(.07))
  }
  if (u) return sum.add(vec3(1, .86, .68).mul(pass(kind as UnitName, 'x', -u.door.s)).mul(.16)).mul(Math.PI)
  if (kind === 'hall') {
    for (const name of ['atelier', 'washitsu', 'darkroom'] as const) sum = sum.add(own(name).mul(pass(name, 'x', units[name].door.s)).mul(.1).mul(offFloor.oneMinus()))
    return sum.mul(Math.PI)
  }
  const leak = own('bath').mul(pass('bath', 'z', -1)).mul(step(positionWorld.z, room.z1 + .08)).mul(.1)
  // 開けた冷蔵庫からこぼれる庫内灯
  const box: any = vec3(fridge.x, 1.02, fridge.front + .04).sub(positionWorld), away: any = dot(box, box), toward: any = box.div(away.sqrt())
  const cold = vec3(.86, .94, 1).mul(max(0, dot(toward, n))).mul(max(0, toward.z)).div(away.add(.22)).mul(live.fridge).mul(.045)
  return sum.add(bolt).add(spill).add(leak).add(cold).mul(Math.PI)
}

// かごの中。廊下の灯りの真下の明るさを借り、天井の照明を足す
function cabLight(field: T.Texture) {
  const p: any = positionWorld, n: any = normalWorld, { x, z0, z1, h } = elevator
  const borrowed: any = probeLight(field, 'hall', n, vec3(p.x, p.y, p.z.sub(z0).mul(.45).add(3.72)))
  const to: any = vec3(x, h - .05, (z0 + z1) / 2).sub(p), away2: any = dot(to, to), dir: any = to.div(away2.sqrt())
  const panel = vec3(1, .95, .86).mul(max(0, dot(n, dir)).mul(.8).add(.2)).div(away2.add(.5)).mul(.8)
  return borrowed.add(panel.mul(Math.PI))
}

function streetLight(open: Openness) {
  const p: any = positionWorld
  const up = normalWorld.y.mul(.5).add(.5)
  const sky: any = open(p, normalWorld), hidden = sky.oneMinus()
  const lit = (dome: any, bounce: any) => dome.mul(sky).add(bounce.mul(hidden))
  const dusk = lit(mix(vec3(.58, .4, .31), vec3(.47, .57, .76), up), vec3(.105, .07, .054))
  const night = lit(mix(vec3(.034, .026, .022), vec3(.013, .016, .026), up), vec3(.021, .015, .011))
  const lamp = vec3(16.22, -.3, floor(p.z.add(85).div(16.5).add(.5)).mul(16.5).sub(85))
  const to = lamp.sub(p)
  const facing = max(0, dot(normalize(to), normalWorld)).mul(.8).add(.2)
  const pool = vec3(1, .74, .46).mul(facing).mul(8).div(dot(to, to).add(4))
  const shops = vec3(1, .6, .32).mul(smoothstep(6, 0, p.y.add(7.5))).mul(.14)
  const grey = lit(mix(vec3(.26, .285, .31), vec3(.38, .425, .49), up), vec3(.036, .037, .038)).mul(mix(1, .66, air.rain))
  const violet = lit(mix(vec3(.2, .12, .14), vec3(.16, .15, .31), up), vec3(.03, .02, .027))
  const day = mix(mix(dusk, grey, air.gloom), violet, air.veil.mul(.85))
  return mix(day, night.add(pool).add(shops), live.night).add(vec3(.4, .5, .72).mul(air.flash).mul(sky.mul(.9).add(.05))).mul(Math.PI)
}

class RoomLighting extends PhysicalLightingModel {
  private ambient: () => any
  constructor(ambient: () => any) {
    super()
    this.ambient = ambient
  }
  indirectSpecular(builder: any) {
    builder.context.iblIrradiance.assign(this.ambient().add(torchLight()))
    super.indirectSpecular(builder)
  }
}

// 光が肌の中へ染み込み、影との境が赤くにじむ
class SkinLighting extends RoomLighting {
  direct(input: any, builder: any) {
    super.direct(input, builder)
    const facing: any = dot(normalView, input.lightDirection), wrap = vec3(.2, .09, .06)
    const soaked: any = clamp(facing.add(wrap).div(wrap.add(1)), 0, 1).sub(clamp(facing, 0, 1)).max(0)
    input.reflectedLight.directDiffuse.addAssign(soaked.mul(input.lightColor).mul(diffuseColor.rgb).div(Math.PI))
  }
}

export class RoomMaterial extends MeshStandardNodeMaterial {
  private kind: Kind
  private rig: Rig
  private damp: { up: any, puddle: any } | null = null

  constructor(source: T.MeshStandardMaterial, kind: Kind, rig: Rig) {
    super()
    this.kind = kind
    this.rig = rig
    for (const key of ['roughness', 'metalness', 'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaTest',
      'transparent', 'opacity', 'depthWrite', 'side', 'vertexColors', 'polygonOffset', 'polygonOffsetFactor',
      'polygonOffsetUnits', 'emissiveMap', 'emissiveIntensity'] as const) {
      (this as any)[key] = source[key]
    }
    this.color.copy(source.color)
    this.emissive.copy(source.emissive)
    this.normalScale.copy(source.normalScale)
    this.userData = source.userData
    this.lightsNode = rig.lights[kind]
    // 葉の板は樹冠の丸みに沿った法線を裏返さずに使う
    if (source.userData.organic) this.normalNode = normalViewGeometry as any
    if (source.userData.painted) {
      this.roughnessNode = uv().x
      this.metalnessNode = uv().y
    }
    if (source.userData.grain) {
      const tone: any = texture(source.map!, uv()).g
      this.roughnessNode = clamp(float(source.roughness).add(tone.oneMinus().mul(source.userData.grain)), .05, 1)
    }
    source.userData.dress?.(this)
    const { layer, nightMap } = source.userData
    if (layer) {
      const base = source.emissiveMap ? texture(source.emissiveMap, uv()).rgb : vec3(source.emissive.r, source.emissive.g, source.emissive.b)
      const { cave } = source.userData
      let light: any = base.mul(source.emissiveIntensity)
      if (cave) {
        const { body, glint } = cavern(layer, cave)
        light = light.mul(body).add(glint.mul(.35))
        if (layer === 'oven') light = light.mul(vec3(1.75, 1.02, .46))
      }
      this.emissiveNode = light.mul(lampGain[layer])
    }
    // 夜にだけ灯る絵。昼の絵に足して使う
    const { dusk } = source.userData
    if (dusk) this.emissiveNode = ((this.emissiveNode ?? vec3(0)) as any).add(texture(dusk, uv()).rgb.mul(live.night).mul(source.userData.duskGain ?? 1))
    if (nightMap) {
      const seed: any = attribute('seed', 'float')
      const on = step(seed, .46)
      const warm = mix(vec3(1, .62, .31), vec3(.78, .9, 1), step(.36, seed))
      const base = source.emissiveMap
        ? texture(source.emissiveMap, uv()).rgb.mul(source.emissiveIntensity) : vec3(0)
      this.emissiveNode = mix(base, texture(nightMap, uv()).rgb.mul(warm).mul(on).mul(hash(seed.mul(931)).add(.35)).mul(1.5), live.night)
    }
  }

  // 雨に濡れた路面と、上を向いた面に積もる雪
  setupDiffuseColor(builder: any) {
    super.setupDiffuseColor(builder)
    const c: any = diffuseColor
    // 起毛した布は斜めから見ると白くけぶる
    if (this.userData.fuzz) {
      const graze: any = dot(normalView, positionViewDirection).abs().oneMinus().pow(3)
      c.rgb.assign(mix(c.rgb, c.rgb.mul(1.25).add(.045), graze))
    }
    this.damp = null
    if (this.kind !== 'room' && this.kind !== 'city' && this.kind !== 'bath') return
    if (this.kind === 'bath') {
      if (this.transparent) return
      // 湯のかかる床と壁の裾だけが濡れる
      const reach: any = positionWorld.xz.sub(vec2(shower.x, shower.z)).length()
      const patch: any = mx_noise_float(positionWorld.xz.mul(9)).mul(.09)
      const up: any = smoothstep(.95, .5, reach.add(patch)).mul(smoothstep(1.7, .3, positionWorld.y)).mul(step(positionWorld.x, glass.x)).mul(wash.soak).toVar()
      const puddle: any = smoothstep(.5, .95, normalWorld.y).toVar()
      c.rgb.mulAssign(mix(1, mix(.9, .66, puddle), up))
      this.damp = { up, puddle }
      return
    }
    // 葉は板ごとに向きが違うので、面の向きではなく場所でまだらにする
    const leafy = this.kind === 'city' && this.alphaTest > 0
    const flat = normalWorld.y.toVar(), up: any = float(0).toVar(), puddle: any = float(0).toVar()
    const exposed: any = air.wet.add(air.cover).greaterThan(.001)
    If(this.kind === 'city' ? exposed : exposed.and(positionWorld.x.greaterThan(4.3)), () => {
      up.assign(leafy
        ? smoothstep(-.25, .5, mx_noise_float(positionWorld.mul(vec3(2.6, 5.5, 2.6)))).mul(air.cover).mul(.62)
        : smoothstep(.55, .95, flat).mul(this.kind === 'city' ? float(1) : smoothstep(4.3, 4.4, positionWorld.x)))
      puddle.assign(smoothstep(-.3, .42, mx_noise_float(positionWorld.xz.mul(.42))))
      c.rgb.mulAssign(mix(1, mix(.68, .5, puddle), air.wet.mul(up)))
      const drift: any = smoothstep(mix(1.05, .28, air.cover), mix(1.25, .62, air.cover), up.add(mx_noise_float(positionWorld.mul(1.7)).mul(.16)))
      c.rgb.assign(mix(c.rgb, vec3(.82, .86, .92), drift.mul(air.cover.mul(6).min(1))))
    })
    this.damp = { up, puddle }
  }

  setupVariants(builder: any) {
    super.setupVariants(builder)
    if (!this.damp) return
    const { up, puddle } = this.damp
    if (this.kind === 'bath') {
      (roughness as any).assign(mix(roughness, .045, up))
      return
    }
    ;(roughness as any).assign(mix(roughness, mix(.34, .07, puddle), air.wet.mul(up).mul(air.cover.oneMinus())))
  }

  setupEnvironment(): any {
    return new Reflection(this.rig.reflection[this.kind], reflectionGain[this.kind], this.kind, this.rig.open, !!this.userData.organic, !!this.userData.cab)
  }

  setupLightingModel(): any {
    if (this.userData.skin) return new SkinLighting(() => {
      // 赤は肌の中を通って裏へ回るので、向きによる差が小さい
      const here: any = probeLight(this.rig.field, this.kind), there: any = probeLight(this.rig.field, this.kind, normalWorld.negate())
      return mix(here.add(there).mul(.5), here, vec3(.78, .94, 1))
    })
    if (this.userData.cab) return new RoomLighting(() => cabLight(this.rig.field))
    return new RoomLighting(this.kind === 'city' ? () => streetLight(this.rig.open) : () => probeLight(this.rig.field, this.kind))
  }
}

export function lightMaterials(model: T.Object3D, kind: Kind, rig: Rig) {
  const converted = new Map<T.Material, RoomMaterial>()
  model.traverse(o => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
    const m = o.material
    if (!converted.has(m)) converted.set(m, new RoomMaterial(m, kind, rig))
    o.material = converted.get(m)!
  })
}


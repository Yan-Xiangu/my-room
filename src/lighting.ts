import * as T from 'three'
import { CubeRenderTarget, PMREMGenerator, PointShadowNode, ShadowNode, Storage3DTexture, type WebGPURenderer } from 'three/webgpu'
import { Fn, If, dot, float, instanceIndex, lights, mix, select, texture3D, textureStore, uniform, uvec3, vec3, vec4 } from 'three/tsl'
import {
  captureEye, cells, ceilingColor, ceilingLamp, ceilingPower, deskLamp, deskLampAim, hallColor, hallCone, hallEdge, hallEye, hallLamps, hallPower,
  lampColor, lampPower, layers, origin, pitch, room, slabs, solar, sunDir, unitNames, units, unitSlab, type Lamp, type UnitName,
} from './layout'
import { fetchPacked } from './packed'
import { compileLater } from './startup'
import { live, shine } from './state'
import { air } from './weather'
import { perKind, reflectionGain, type Kind, type Rig } from './materials'

const count = cells.x * cells.y * slabs * 6

// 層ごとの間接光を開閉状態の重みで合成する
export async function probeField(renderer: WebGPURenderer) {
  const missing = '光照数据缺失，请先执行 npm run bake'
  const raw = new Uint16Array(await fetchPacked(import.meta.env.BASE_URL + 'light.bin', missing))
  if (raw.length !== count * 3 * layers.length) throw Error(missing)
  const wide = cells.x * 6, tall = cells.y
  const data = new Uint16Array(count * layers.length * 4).fill(T.DataUtils.toHalfFloat(1))
  for (let i = 0; i < raw.length / 3; i++) for (let c = 0; c < 3; c++) data[i * 4 + c] = raw[i * 3 + c]
  const source = new T.Data3DTexture(data, wide, tall, slabs * layers.length)
  source.format = T.RGBAFormat
  source.type = T.HalfFloatType
  source.minFilter = source.magFilter = T.NearestFilter
  source.needsUpdate = true
  const field = new Storage3DTexture(wide, tall, slabs)
  field.type = T.HalfFloatType
  field.minFilter = field.magFilter = T.LinearFilter
  field.generateMipmaps = false
  const weight = layers.map(() => uniform(0)), cool = uniform(0), lit = unitNames.map(() => uniform(0)), drawn = uniform(1), pale = uniform(new T.Vector3())
  const mixer = Fn(() => {
    const i: any = instanceIndex
    const at = uvec3(i.mod(wide), i.div(wide).mod(tall), i.div(wide * tall))
    const st: any = vec3(at).add(.5)
    const layer = (l: number): any => texture3D(source, st.add(vec3(0, 0, slabs * l)).div(vec3(wide, tall, slabs * layers.length))).level(float(0)).rgb
    const dusk = layer(0)
    // 引いたカーテンは、窓より内側に届く外の光だけを遮る
    const open: any = select(at.z.lessThan(cells.z).and(at.x.mod(cells.x).lessThan(Math.floor((room.x1 + .07 - origin.x) / pitch) + 1)), drawn, float(1)).toVar()
    const sum = mix(dusk, pale.mul(dot(dusk, vec3(.23, .69, .08))), cool).mul(weight[0]).mul(open).toVar()
    for (let l = 1; l < layers.length - 1; l++) sum.addAssign(layer(l).mul(weight[l]).mul(l === 1 ? open : float(1)))
    // 最後の層は部屋ごとの灯り。奥行きの区画で点き消えを分ける
    let own: any = float(0)
    unitNames.forEach((name, k) => own = select(at.z.greaterThanEqual(unitSlab[name]).and(at.z.lessThan(unitSlab[name] + units[name].grid.slabs)), lit[k], own))
    sum.addAssign(layer(layers.length - 1).mul(own))
    textureStore(field, at, vec4(sum, 1)).toWriteOnly()
  })().compute(wide * tall * slabs)
  const blend = () => {
    const night = live.night.value, power = shine.power.value
    const gloom = air.gloom.value, veil = air.veil.value * .8
    drawn.value = 1 - live.curtain.value * .84
    cool.value = Math.min(1, gloom * .85 + veil * .9)
    pale.value.set(.84 + veil * .2, .98 - veil * .2, 1.2 + veil * .15)
    ;[(1 - night) * (1 - gloom * .55) * (1 - veil * .6), night, live.ceiling.value * power, live.lamp.value * power, (1 - .5 * night - .3 * night * (1 - live.fairy.value)) * power, power]
      .forEach((v, i) => weight[i].value = v)
    unitNames.forEach((name, k) => lit[k].value = live[name].value * power)
    renderer.compute(mixer)
  }
  return { texture: field, blend }
}

// 影を落とす物の組。灯りごとに届く範囲の組だけを描く
export const casts = { home: 1, hall: 2, city: 3, bath: 4, atelier: 5, washitsu: 6, darkroom: 7 } as const

// 影の色は使わないので一成分に絞り、消えている灯りでは影を調べない
function shade(light: T.Light & { shadow: T.LightShadow }, on: any) {
  const node: any = light instanceof T.PointLight ? new PointShadowNode(light, null) : new ShadowNode(light, null)
  const { setupRenderTarget, setupShadowFilter } = node
  node.setupRenderTarget = (...given: any[]) => {
    const made = setupRenderTarget.apply(node, given)
    made.shadowMap.texture.format = T.RedFormat
    return made
  }
  node.setupShadowFilter = (builder: any, input: any) => setupShadowFilter.call(node, builder, {
    ...input,
    filterFn: Fn(({ depthTexture, shadowCoord, bd3D, dp, distance }: any) => {
      const lit = float(0).toVar()
      If(on.greaterThan(0), () => {
        lit.assign(input.filterFn({ depthTexture, shadowCoord, bd3D, dp, distance, shadow: light.shadow }))
      })
      return lit
    }),
  })
  return node
}

function still(light: T.Light & { shadow: T.LightShadow }, size: number, near: number, far: number, from: (keyof typeof casts)[], on: any = float(1), tall = size) {
  light.castShadow = true
  light.shadow.mapSize.set(size, tall)
  ;(light.shadow as any).shadowNode = shade(light, on)
  light.shadow.camera.layers.disableAll()
  for (const k of from) light.shadow.camera.layers.enable(casts[k])
  light.shadow.autoUpdate = false
  light.shadow.needsUpdate = true
  ;(light.shadow.camera as T.PerspectiveCamera).near = near
  ;(light.shadow.camera as T.PerspectiveCamera).far = far
}

export function createLights(scene: T.Scene) {
  const sun = new T.DirectionalLight(new T.Color(...solar), 1)
  still(sun, 4096, 1, 90, ['home', 'city', 'bath'], live.night.oneMinus(), 2848)
  Object.assign(sun.shadow.camera, { left: -4.6, right: 4.6, bottom: -3, top: 3.4 })
  sun.target.position.set(.7, 1.1, 0)
  sun.position.copy(sunDir).multiplyScalar(60).add(sun.target.position)
  sun.shadow.normalBias = .006
  sun.shadow.bias = -.0002
  sun.shadow.radius = 2

  const far = new T.DirectionalLight(new T.Color(...solar), 1)
  still(far, 4096, 10, 520, ['home', 'city'], live.night.oneMinus(), 1656)
  Object.assign(far.shadow.camera, { left: -130, right: 130, bottom: -45, top: 60 })
  far.target.position.set(30, 0, 0)
  far.position.copy(sunDir).multiplyScalar(260).add(far.target.position)
  far.shadow.normalBias = .12
  far.shadow.bias = -.0006

  const ceiling = new T.PointLight(ceilingColor, ceilingPower, 0, 2)
  ceiling.position.copy(ceilingLamp)
  still(ceiling, 1024, .06, 9, ['home'], live.ceiling)
  ceiling.shadow.normalBias = .02
  ceiling.shadow.radius = 5

  const lamp = new T.SpotLight(lampColor, lampPower, 0, 1.02, .7, 2)
  lamp.position.copy(deskLamp)
  lamp.target.position.copy(deskLampAim)
  still(lamp, 1024, .03, 7, ['home'], live.lamp)
  lamp.shadow.normalBias = .004
  lamp.shadow.radius = 4

  const row = hallLamps.map(at => {
    const l = new T.SpotLight(hallColor, hallPower, 0, hallCone, hallEdge, 2)
    l.position.copy(at)
    l.target.position.set(at.x, 0, at.z)
    still(l, 1024, .05, 6, ['hall'])
    l.shadow.normalBias = .012
    l.shadow.radius = 3
    return l
  })

  const own = Object.fromEntries(unitNames.map(name => [name, units[name].lamps.map(({ at, power, color, cone, edge }: Lamp) => {
    const l = cone ? new T.SpotLight(color, power, 0, cone, edge, 2) : new T.PointLight(color, power, 0, 2)
    l.position.copy(at)
    if (l instanceof T.SpotLight) l.target.position.set(at.x, 0, at.z)
    still(l, 1024, .05, 7, [name], live[name])
    l.shadow.normalBias = .008
    l.shadow.radius = 3
    return { l, power }
  })])) as Record<UnitName, { l: T.SpotLight | T.PointLight, power: number }[]>
  const rooms = Object.values(own).flat().map(({ l }) => l)

  const all = [sun, far, ceiling, lamp, ...row, ...rooms]
  for (const l of all) scene.add(l)
  for (const l of all) if ('target' in l) scene.add(l.target as T.Object3D)
  const stale = new Set<T.Light & { shadow: T.LightShadow }>()
  return {
    sun, rig: perKind(k => lights((k === 'room' ? [sun, ceiling, lamp] : k === 'city' ? [far] : k === 'hall' ? row : [...k === 'bath' ? [sun] : [], ...own[k].map(({ l }) => l)]) as any)),
    update(day: number) {
      sun.intensity = far.intensity = day
      const mains = shine.power.value
      ceiling.intensity = ceilingPower * live.ceiling.value * mains
      lamp.intensity = lampPower * live.lamp.value * mains
      row.forEach((l, i) => l.intensity = hallPower * mains * (i ? 1 : shine.flicker.value))
      for (const name of unitNames) for (const { l, power } of own[name]) l.intensity = power * live[name].value * mains
      // 消えている灯りの影は、次に点くまで描き直さない
      for (const l of stale) {
        if (!l.intensity) continue
        l.shadow.needsUpdate = true
        stale.delete(l)
      }
    },
    // 影の解像度。変えた灯りはすぐ描き直す
    tune(scale: number) {
      for (const [l, wide, tall] of [[sun, 4096, 2848], [far, 4096, 1656]] as const) {
        if (l.shadow.mapSize.x === wide * scale) continue
        l.shadow.mapSize.set(wide * scale, tall * scale)
        l.shadow.needsUpdate = true
      }
    },
    refresh() {
      for (const l of [sun, ceiling, lamp]) stale.add(l)
    },
    // 遠くの日差しの影を描き直す。屋上へ上がったとき、屋上の物の影を足す
    // 屋上では深度の偏りを小さくして、手すり壁の根元から光が漏れないようにする
    refreshFar(up: boolean) {
      far.shadow.bias = up ? -.00012 : -.0006
      if (up) far.shadow.needsUpdate = true
    },
    refreshUnit(name: UnitName) {
      for (const { l } of own[name]) stale.add(l)
    },
    // z を渡すと、その近くの灯りだけを描き直す
    refreshHall(z?: number) {
      for (const l of row) if (z === undefined || Math.abs(l.position.z - z) < 2.2) l.shadow.needsUpdate = true
    },
    // 階ごとの色味。灯りの色と、灯具の発光の両方に掛ける
    tintHall(tint: T.Color) {
      shine.tint.value.copy(tint)
      for (const l of row) l.color.setHex(hallColor).multiply(tint)
    },
    // 突き当たりの一灯の明るさ。3 階で接触が悪いときに下げる
    flickerHall(k: number) {
      shine.flicker.value = k
      row[0].intensity = hallPower * k * shine.power.value
    },
  }
}

// 部屋の中央から反射用の環境を撮る。重いので一面ずつに分けて進める
export function reflections(renderer: WebGPURenderer, scene: T.Scene, sky: T.Mesh, stage: (kind: Kind, shoot: () => void) => void) {
  const filter = new PMREMGenerator(renderer)
  const cube = new CubeRenderTarget(384, { type: T.HalfFloatType, colorSpace: T.LinearSRGBColorSpace })
  const camera = new T.CubeCamera(.05, 3000, cube)
  camera.coordinateSystem = renderer.coordinateSystem
  camera.updateCoordinateSystem()
  const outside = new T.Scene()
  const blank = new T.Scene()
  const made = perKind(() => filter.fromScene(blank))
  const eyes: Record<Kind, T.Vector3> = perKind(k => k === 'hall' ? hallEye : k === 'room' || k === 'city' ? captureEye : units[k].eye)
  const shoot = (kind: Kind, face: number) => stage(kind, () => {
    camera.position.copy(eyes[kind])
    camera.updateMatrixWorld()
    const gain = reflectionGain[kind].value, parent = sky.parent!
    reflectionGain[kind].value = 0
    if (kind === 'city') outside.add(sky)
    cube.texture.mipmapsAutoUpdate = face === 5
    const back = renderer.getRenderTarget()
    renderer.setRenderTarget(cube, face)
    renderer.render(kind === 'city' ? outside : scene, camera.children[face] as T.Camera)
    renderer.setRenderTarget(back)
    if (kind === 'city') parent.add(sky)
    reflectionGain[kind].value = gain
    if (face === 5) filter.fromCubemap(cube.texture, made[kind])
  })
  let jobs: [Kind, number][] = []
  const step = () => {
    const job = jobs.shift()
    if (job) shoot(...job)
    return jobs.length > 0
  }
  return {
    rig: perKind(k => made[k].texture) as Rig['reflection'],
    get busy() { return jobs.length > 0 },
    start(kinds: Kind[]) {
      jobs = [...jobs.filter(([k]) => !kinds.includes(k)), ...kinds.flatMap(k => Array.from({ length: 6 }, (_, i) => [k, i] as [Kind, number]))]
    },
    step,
    prepare: (group: T.Object3D, urgent = false) => compileLater(urgent, renderer, group, scene, camera.children[0] as T.Camera, cube, null),
    finish() { while (step()); },
  }
}

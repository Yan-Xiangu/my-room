import * as T from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { abs, cameraPosition, cos, cross, float, floor, fract, instanceIndex, length, mix, mx_noise_float, normalize, positionGeometry, sin, smoothstep, sqrt, uniform, uv, vec2, vec3 } from 'three/tsl'
import { burner, counter, fridge, sink, spoutEnd } from './appliances'
import { swarm } from './downpour'
import type { buildModel } from './model'
import { gather } from './room'
import type { Sound } from './sound'
import { gain, live, steamy, target, wash } from './state'
import { facing, pool, rounded, splash, stream } from './water'
import { hour } from './timing'

const { damp, lerp, clamp, smoothstep: ease } = T.MathUtils
const clock: any = wash.clock
const boil = gain(0)
// しぶきや湯気の明るさ。部屋の明かりに比例させる
const bright: any = live.night.oneMinus().mul(live.curtain.mul(.8).oneMinus()).mul(.11).add(live.ceiling.mul(.3)).add(.012)

function flames() {
  const on: any = live.stove
  return swarm(26, (seed, m: MeshBasicNodeMaterial) => {
    const a: any = float(instanceIndex).mul(.2417), out = vec3(cos(a), 0, sin(a)), local: any = positionGeometry
    const tall: any = mx_noise_float(vec3(seed(3).mul(40), clock.mul(9), 0)).mul(.3).add(1).mul(.04).mul(on)
    const base = vec3(burner.x, burner.y + .001, burner.z).add(out.mul(.047)), up = normalize(vec3(0, .55, 0).add(out))
    const side = normalize(cross(up, cameraPosition.sub(base)))
    m.positionNode = base.add(side.mul(local.x).mul(.013)).add(up.mul(local.y.add(.5)).mul(tall))
    const st: any = uv(), wide: any = abs(st.x.sub(.5)).mul(2).div(st.y.oneMinus().pow(.7).mul(.85).add(.06))
    m.colorNode = mix(vec3(.02, .1, .62), vec3(.1, .3, .7), smoothstep(.45, 0, st.y))
    m.opacityNode = smoothstep(1, .35, wide).mul(smoothstep(1, .55, st.y)).mul(.8).mul(smoothstep(.02, .3, on))
    m.blending = T.AdditiveBlending
  })
}

function steam() {
  return swarm(22, (seed, m: MeshBasicNodeMaterial) => {
    const life = seed(1).mul(.7).add(1.1), t: any = fract(clock.div(life).add(seed(2)))
    const sway: any = vec2(mx_noise_float(vec3(clock.mul(.5), seed(3).mul(20), 0)), mx_noise_float(vec3(clock.mul(.5), seed(3).mul(20), 9))).mul(t).mul(.07)
    const p = vec3(burner.x - .142, 1.062, burner.z).add(vec3(t.mul(-.035).add(sway.x), t.mul(.42), sway.y))
    m.positionNode = facing(p, t.mul(.17).add(.016))
    const st: any = (uv() as any).sub(.5)
    const puff = mx_noise_float(vec3(st.mul(3.4).add(seed(4).mul(40)), clock.mul(.6))).mul(.5).add(.6)
    m.colorNode = vec3(1).mul(bright).mul(1.6)
    m.opacityNode = smoothstep(.5, .04, length(st)).mul(puff).mul(t.oneMinus().pow(1.4)).mul(smoothstep(0, .015, t)).mul(smoothstep(.7, 1, boil)).mul(.3)
  })
}

// カップから立つ細い湯気。庫内では天井で行き場を失って横へ逃げる
function wisp(from: any, amount: any, roof: any) {
  return swarm(18, (seed, m: MeshBasicNodeMaterial) => {
    const life = seed(1).mul(.9).add(1.5), t: any = fract(clock.div(life).add(seed(2))), a = seed(3).mul(6.283)
    const drift: any = vec2(mx_noise_float(vec3(clock.mul(.45), seed(4).mul(20), 0)), mx_noise_float(vec3(clock.mul(.45), seed(4).mul(20), 9))).mul(t).mul(.045)
    const high: any = t.mul(.2), over: any = high.sub(roof).max(0)
    const ring: any = (sqrt(seed(5) as any) as any).mul(.02).add(over)
    const turn: any = vec2(cos(a), sin(a)).mul(ring).add(drift), p = from.add(vec3(turn.x, high.min(roof), turn.y))
    m.positionNode = facing(p, t.mul(.062).add(.018))
    const st: any = (uv() as any).sub(.5), puff = mx_noise_float(vec3(st.mul(3.2).add(seed(6).mul(40)), clock.mul(.5))).mul(.5).add(.6)
    m.colorNode = vec3(1).mul(bright).mul(1.5).add(vec3(.5, .36, .2).mul(live.oven).mul(smoothstep(.3, .05, roof)).mul(.35))
    m.opacityNode = smoothstep(.5, .04, length(st)).mul(puff).mul(t.oneMinus()).mul(smoothstep(0, .12, t)).mul(amount).mul(.34)
  })
}

// 開けた瞬間に足元へ流れ落ちる冷気
const gust = gain(0), breath = gain(0)
function chill(count: number, low: number, high: number, amount: any, forward: any) {
  return swarm(count, (seed, m: MeshBasicNodeMaterial) => {
    const life = seed(1).mul(1.1).add(1.5), t: any = fract(clock.div(life).add(seed(2)))
    const p = vec3(seed(3).sub(.5).mul(.42).add(fridge.x).add(mx_noise_float(vec3(clock.mul(.3), seed(4).mul(30), 0)).mul(t).mul(.16)),
      (mix(float(low), float(high), seed(5)) as any).add(t.mul(.03)).sub(t.mul(t).mul(.42)).max(.03), float(fridge.front + .05).sub(forward).sub(t.mul(.24)))
    m.positionNode = facing(p, t.mul(.2).add(.11))
    const st: any = (uv() as any).sub(.5), puff = mx_noise_float(vec3(st.mul(2.6).add(seed(6).mul(40)), clock.mul(.35))).mul(.6).add(.5)
    m.colorNode = vec3(.86, .94, 1).mul((bright as any).mul(1.1).add(smoothstep(.02, .1, live.fridge).mul(.05)))
    m.opacityNode = smoothstep(.5, .03, length(st)).mul(puff).mul(sin(t.mul(Math.PI))).mul(amount).mul(.15)
  })
}

type Model = ReturnType<typeof buildModel>

// 自分の部屋の家事と道具
export function chores(model: Model, sound: Sound, say: (text: string) => void) {
  const part = (g: T.Group) => g.userData.live as T.Group
  const lid = part(model.lid), bins = part(model.bins), inside = part(model.inside), bottles = model.bottles.map(part), oranges = model.oranges.map(part)
  const platter = part(model.platter), arm = part(model.arm), kettle = part(model.kettle), knob = part(model.knob), lever = part(model.lever), flap = part(model.flap), camera = part(model.camera)
  const cabin = part(model.cabin), plate = part(model.plate), mug = part(model.mug), milk = part(model.milk), hatch = part(model.hatch), start = part(model.start)
  const drawer = part(model.drawer), ice = part(model.ice), pops = model.pops.map(part)
  const letters = { table: part(model.letters.table), held: part(model.letters.held), placed: false }
  const drapes = model.drapes.map(({ hung, tie, s }) => ({ cloth: (part(hung).children[0] as T.Mesh).geometry, tie: part(tie), s }))
  const group = new T.Group(), on: any = live.sink
  const puddle = pool(rounded(sink.w - .06, sink.d - .06, .04), 0xe6efef, .1, new T.Vector3(spoutEnd.x, 0, spoutEnd.z), on.mul(.16))
  puddle.position.set(sink.x, sink.floor + .006, sink.z)
  const running = [stream(spoutEnd, sink.floor + .005, .0066, on), puddle], spray = splash(40, spoutEnd, float(sink.floor + .006), .012, .6, .2, on, bright)
  const fire = flames(), mist = steam()
  // 天板に映る青い照り返し
  const halo = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }), ring: any = length((uv() as any).sub(.5)).mul(2)
  halo.colorNode = vec3(.004, .015, .055)
  halo.opacityNode = ring.min(1).oneMinus().pow(1.6).mul(live.stove)
  const gleam = new T.Mesh(new T.PlaneGeometry(.34, .34), halo)
  gleam.rotation.x = -Math.PI / 2
  gleam.position.set(burner.x, .9165, burner.z)
  running.forEach(m => m.renderOrder = 1)
  const cup: any = uniform(new T.Vector3()), heatOf = gain(0), roof = gain(.1)
  const vapour = wisp(cup, heatOf, roof), cold = chill(34, .74, 1.3, gust, float(0)), spill = chill(22, .44, .5, breath, live.freezer.mul(.22))
  group.add(...running, spray, fire, gleam, mist, vapour, cold, spill)

  const homes = { kettle: kettle.position.clone(), arm: arm.rotation.y, mug: mug.position.clone(), drawer: drawer.position.z, start: start.position.z }
  // カップの通り道。扉の前、皿の上、調理台
  const seat = homes.mug.clone().add(plate.position), doorway = seat.clone().add(new T.Vector3(-.02, .03, -.42)), rest = new T.Vector3(counter.x + .03, .8885, counter.z - .1), path = new T.Vector3()
  let stage: 'empty' | 'putting' | 'heating' | 'waiting' | 'taking' | 'served' = 'empty', since = 0, warmth = 0, whirl = 0, gulps = 0, sinking = 0, ajar = 0, degrees = 3, licked = 0, told = ''
  const gauge = (model.gauge.image as HTMLCanvasElement).getContext('2d')!
  const showDegrees = (text: string) => {
    if (text === told) return
    told = text
    gauge.fillStyle = '#081013'
    gauge.fillRect(0, 0, 128, 64)
    gauge.fillStyle = '#8fe6ff'
    gauge.font = '700 46px "Menlo", monospace'
    gauge.textAlign = 'center'
    gauge.textBaseline = 'middle'
    gauge.fillText(text, 64, 35)
    model.gauge.needsUpdate = true
  }
  const go = (next: typeof stage) => {
    stage = next
    since = 0
  }
  const swing = (open: boolean) => {
    if (!!target.hatch === open) return
    target.hatch = open ? 1 : 0
    sound.hatch(open)
  }
  const press = () => {
    start.position.z = homes.start + .003
    sound.beep(true)
  }
  mug.visible = false
  const face = model.face.image as HTMLCanvasElement, ink = face.getContext('2d')!
  let heat = 0, boiled = false, left = 0, shown = '', chirp = 0, spin = 0, turn = 0, held = false, waiting = false, bites = 0, sips = 0, knocked = 0
  const digits = (text: string) => {
    if (text === shown) return
    shown = text
    ink.fillStyle = '#050706'
    ink.fillRect(0, 0, 192, 72)
    ink.fillStyle = '#86f0b4'
    ink.font = '700 56px "Menlo", monospace'
    ink.textAlign = 'center'
    ink.textBaseline = 'middle'
    ink.fillText(text, 96, 39)
    model.face.needsUpdate = true
  }
  return {
    group,
    get held() { return held },
    get stage() { return stage },
    get heating() { return stage === 'heating' },
    get pops() { return pops.length - licked },
    get oranges() { return oranges.length - bites },
    get drinks() { return bottles.length - sips },
    warm(visible: boolean) {
      for (const m of group.children) m.visible = visible
      for (const m of running) m.frustumCulled = !visible
      inside.visible = bins.visible = ice.visible = mug.visible = visible
      letters.held.visible = visible
      letters.table.visible = visible || letters.placed
    },
    // 妹が持って上がってきた郵便
    letters,
    fridge() {
      target.fridge = target.fridge ? 0 : 1
      sound.seal(!!target.fridge)
      ajar = 0
      if (target.fridge) gust.value = 1
    },
    freezer() {
      target.freezer = target.freezer ? 0 : 1
      sound.drawer(!!target.freezer)
      if (target.freezer) breath.value = 1
    },
    pop() {
      if (licked >= pops.length) return
      pops[licked].visible = false
      sound.paper()
      say(['草莓味的，咬下去咯吱一声。', '橘子味，舌头染成了橙色。', '最后一根是哈密瓜味。'][licked++])
    },
    drink() {
      if (sips >= bottles.length) return
      bottles[sips++].visible = false
      sound.fizz()
      say(sips < bottles.length ? '汽水冰得刚好。' : '最后一瓶也喝完了，该去买了。')
    },
    // 妹が自分で一本取る。空き瓶は台に置いていく
    take() {
      return sips < bottles.length ? bottles[sips++] : null
    },
    leave(bottle: T.Object3D, at: T.Vector3) {
      group.attach(bottle)
      bottle.position.copy(group.worldToLocal(at.clone()))
      bottle.quaternion.identity()
    },
    // 妹に一本渡す
    treat() {
      if (sips >= bottles.length) return
      bottles[sips++].visible = false
      sound.fizz()
    },
    // 温めた牛乳や蜜柑を妹に渡す
    offerMilk() {
      if (stage !== 'served') return
      gulps = 3
      sound.click()
    },
    offerOrange() {
      if (bites >= oranges.length) return
      oranges[oranges.length - ++bites].visible = false
      sound.paper()
    },
    oven() {
      if (stage === 'empty') {
        go('putting')
        swing(true)
        warmth = gulps = sinking = 0
        milk.position.y = 0
        milk.scale.setScalar(1)
      } else if (stage === 'heating') {
        press()
        target.oven = 0
        go('waiting')
      } else if (stage === 'waiting') {
        chirp = 0
        go('taking')
        swing(true)
      }
    },
    sip() {
      if (stage !== 'served') return
      gulps++
      sound.sip()
      const hot = warmth > .55
      say(gulps < 3 ? [hot ? '吹一吹，小口喝。热气扑在脸上。' : '有点凉，不过也能喝。', hot ? '从喉咙一直暖到胃里。' : '早知道多热一会儿。'][gulps - 1] : '喝完了。杯子冲一冲，放回架子上。')
    },
    stove() {
      target.stove = target.stove ? 0 : 1
      target.stove ? sound.ignite() : sound.click()
    },
    sink() {
      target.sink = target.sink ? 0 : 1
      sound.valve()
    },
    cool() {
      target.cool = target.cool ? 0 : 1
      sound.beep(!!target.cool)
    },
    curtain() {
      target.curtain = target.curtain ? 0 : 1
      sound.swish()
    },
    // 食べ切ったら台所から足す
    orange() {
      if (bites >= oranges.length) {
        bites = 0
        oranges.forEach(o => o.visible = true)
        sound.click()
        return say('又从厨房拿了几个橘子。')
      }
      oranges[oranges.length - ++bites].visible = false
      sound.paper()
      say(['剥开一个橘子，很甜。', '这个有点酸。', '不知不觉又吃了一个。', '最后一个了。'][bites - 1])
    },
    bell() {
      sound.bell()
      knocked++
      say(knocked % 3 ? '是自己家的门铃。里面没有人。' : '……刚才屋里，好像有人应了一声。')
    },
    carry() {
      held = !held
      camera.visible = !held
      document.body.classList.toggle('shooting', held)
      sound.click()
      say(held ? '拿起相机。对着想拍的地方按 E。' : '把相机放回了书架。')
    },
    shoot() {
      waiting = true
    },
    // 描き終えた直後の画面を写真にして、書架の写真立てへ入れる
    expose(canvas: HTMLCanvasElement) {
      if (!waiting) return
      waiting = false
      const paper = model.album.image as HTMLCanvasElement, c = paper.getContext('2d')!, { width: W, height: H } = paper
      const w = W - 48, h = H - 108, k = Math.min(canvas.width / w, canvas.height / h)
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.fillStyle = '#f7f3ea'
      c.fillRect(0, 0, W, H)
      c.filter = 'brightness(1.3)'
      c.drawImage(canvas, (canvas.width - w * k) / 2, (canvas.height - h * k) / 2, w * k, h * k, 24, 24, w, h)
      c.filter = 'none'
      c.fillStyle = '#5a5148'
      c.font = '30px "Hiragino Sans", sans-serif'
      c.textAlign = 'center'
      const now = hour.now()
      c.fillText(`${now.getMonth() + 1}.${now.getDate()}  高円寺`, W / 2, H - 32)
      model.album.needsUpdate = true
      sound.shutter()
      const flash = document.getElementById('flash')!
      flash.classList.remove('on')
      void flash.offsetWidth
      flash.classList.add('on')
      say('照片放进了书架上的相框。')
    },
    applyCurtain() {
      const k = live.curtain.value
      for (const { cloth, tie, s } of drapes) {
        gather(cloth, s, k)
        tie.visible = k < .02
      }
    },
    update(dt: number) {
      const open = live.fridge.value, t = clock.value
      lid.rotation.y = -1.85 * open
      inside.visible = bins.visible = open > 0
      lever.rotation.z = live.sink.value * .55
      for (const m of [...running, spray]) m.visible = live.sink.value > .01
      knob.rotation.z = live.stove.value * -1.5
      flap.rotation.x = lerp(.5, 1.25, live.cool.value) + (live.cool.value > .9 ? Math.sin(t * .7) * .22 : 0)

      // 開けっぱなしだと庫内が温まり、扉が鳴って知らせる
      drawer.position.z = homes.drawer - live.freezer.value * .33
      ice.visible = live.freezer.value > 0
      gust.value = damp(gust.value, target.fridge ? .07 : 0, target.fridge ? .45 : 3, dt)
      breath.value = damp(breath.value, target.freezer ? .5 : 0, target.freezer ? .4 : 3, dt)
      cold.visible = gust.value > .01
      spill.visible = breath.value > .01
      const before = ajar
      ajar = target.fridge ? ajar + dt : 0
      if (before < 30 && ajar >= 30) {
        sound.remind()
        say('冰箱在响：门开太久了。')
      }
      degrees = clamp(degrees + (target.fridge ? dt / 7 : -dt / 12), 3, 9)
      showDegrees(`${Math.round(degrees)}°C`)

      heat = clamp(heat + (target.stove ? dt / 13 : -dt / 24), 0, 1)
      if (heat >= 1 && !boiled) {
        boiled = true
        say('水开了。')
      }
      if (heat < .6) boiled = false
      // 火を止めれば笛はすぐに弱まる
      boil.value = damp(boil.value, target.stove ? heat : Math.min(heat, .72), 3, dt)
      fire.visible = gleam.visible = live.stove.value > .01
      mist.visible = boil.value > .7
      const shake = ease(boil.value, .82, 1)
      kettle.position.copy(homes.kettle)
      kettle.position.y += Math.abs(Math.sin(t * 41)) * .0011 * shake
      kettle.rotation.z = Math.sin(t * 57) * .006 * shake

      since += dt
      hatch.rotation.y = -1.8 * live.hatch.value
      const openness = live.hatch.value
      if (stage === 'putting') {
        const k = ease(since, .55, 1.55)
        if (since > .4 && !mug.visible) {
          mug.visible = true
          group.attach(mug)
        }
        mug.position.lerpVectors(doorway, seat, k)
        mug.position.y += Math.sin(k * Math.PI) * .012
        mug.rotation.y = 2.5
        if (since > 1.8) swing(false)
        if (since > 2.6) {
          plate.attach(mug)
          press()
          left = 20
          go('heating')
        }
      }
      if (stage === 'heating') {
        left -= dt
        warmth = Math.min(1, warmth + dt / 18)
        if (left <= 0) {
          left = 0
          chirp = 4
          sound.ding()
          say('叮。牛奶热好了。')
          go('waiting')
        }
      }
      if (stage === 'taking') {
        if (mug.parent !== group) group.attach(mug)
        const out = ease(since, .6, 1.35), over = ease(since, 1.25, 2.35)
        path.lerpVectors(seat, doorway, out)
        mug.position.copy(path).lerp(rest, over)
        mug.position.y += Math.sin(over * Math.PI) * .07
        if (since > 2.1) swing(false)
        if (since > 2.5) {
          sound.clink()
          go('served')
        }
      }
      if (stage === 'served') {
        sinking = damp(sinking, gulps, 5, dt)
        milk.position.y = sinking * -.0205
        milk.scale.setScalar(1 - sinking * .008)
        if (gulps >= 3 && sinking > 2.97) {
          mug.visible = false
          plate.attach(mug)
          mug.position.copy(homes.mug)
          go('empty')
        }
      }
      if (stage !== 'heating') warmth = Math.max(0, warmth - dt / 110)
      target.oven = stage === 'heating' || target.hatch || openness > .06 ? 1 : 0
      start.position.z = damp(start.position.z, homes.start, 9, dt)
      whirl = damp(whirl, stage === 'heating' ? .72 : 0, stage === 'heating' ? 2.5 : 4, dt)
      plate.rotation.y += whirl * dt
      const shut = stage === 'heating' || stage === 'waiting'
      steamy.value = damp(steamy.value, shut ? ease(warmth, .3, .95) : 0, shut ? 2 : .9, dt)
      heatOf.value = mug.visible ? ease(warmth, .25, .9) : 0
      vapour.visible = heatOf.value > .01
      mug.getWorldPosition(cup.value)
      cup.value.y += .08 - sinking * .0205
      roof.value = damp(roof.value, stage === 'served' || stage === 'taking' && since > 1.2 ? .4 : .1, 4, dt)

      const ticking = Math.max(0, chirp - dt), now = hour.now(), secs = Math.ceil(left)
      chirp = ticking
      digits(stage === 'heating' ? `0:${String(secs).padStart(2, '0')}` : chirp && chirp % 1 > .5 ? 'End' : `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`)

      const playing = sound.player.playing
      turn = damp(turn, playing ? 1 : 0, playing ? 1.8 : 1.1, dt)
      if (turn > .002) platter.rotation.y -= dt * 3.49 * turn
      spin = playing ? Math.min(1, spin + dt / 240) : 0
      arm.rotation.y = damp(arm.rotation.y, playing ? -.2 - spin * .24 : homes.arm, 3.2, dt)
      return { whistle: shake * live.stove.value, simmer: ease(heat, .3, .95) * live.stove.value }
    },
  }
}
export type Chores = ReturnType<typeof chores>

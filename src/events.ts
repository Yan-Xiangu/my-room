import * as T from 'three'
import { MeshBasicNodeMaterial, type WebGPURenderer } from 'three/webgpu'
import { vec3 } from 'three/tsl'
import { giant } from './giant'
import { street, sunDir } from './layout'
import { random } from './parts'
import { planet } from './sky'
import type { Sound } from './sound'
import { air, type Climate } from './weather'
import { whale } from './whale'

export const events = { whale: '天空巨鲸', planet: '巨行星升起', giant: '雨中巨影' } as const
export type EventName = keyof typeof events
const notes: Record<EventName, string> = {
  whale: '远处传来低沉的歌声，去阳台看看', planet: '天色变了，有什么正从楼后升起来，去阳台看看', giant: '雷声里夹着脚步声，窗外有东西在走',
}
const names = Object.keys(events) as EventName[]
const { smoothstep, lerp } = T.MathUtils
const key = 'my-room.events'
const pace = .42
// smoothstep の積分
const ramp = (t: number, a: number, b: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return (b - a) * (u ** 3 - u ** 4 / 2) + Math.max(0, t - b)
}

function bolts() {
  const m = new MeshBasicNodeMaterial({ fog: false, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })
  m.colorNode = vec3(22, 25, 34).mul(air.flash)
  const rand = random(77)
  return Array.from({ length: 4 }, () => {
    const pos: number[] = []
    const fork = (x: number, y: number, w: number, end: number, depth: number) => {
      let dx = (rand() - .5) * .5
      while (y > end) {
        const step = 1.2 + rand() * rand() * 7, nx = x + (dx + (rand() - .5) * 2.3) * step, ny = y - step, nw = w * .988
        pos.push(0, y, x - w, 0, y, x + w, 0, ny, nx - nw, 0, ny, nx - nw, 0, y, x + w, 0, ny, nx + nw)
        if (depth && rand() < .1) fork(nx, ny, w * .42, ny - 12 - rand() * 38, depth - 1)
        x = nx
        y = ny
        w = nw
      }
    }
    fork(0, 170, .3, street, 2)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, m)
    mesh.frustumCulled = false
    mesh.visible = false
    return mesh
  })
}

export function spectacle(renderer: WebGPURenderer, panorama: T.Texture, sky: Climate, sound: Sound, announce: (text: string) => void) {
  const group = new T.Group()
  const fish = whale(panorama), walker = giant(renderer, panorama), forks = bolts()
  for (const g of [fish.group, walker.group]) {
    g.visible = false
    group.add(g)
  }
  group.add(...forks)
  let now: EventName | null = null, age = 0, rest = 100, last: EventName | null = null, quake = 0, struck = 0, marks = 0
  let steps = 0
  let auto = true
  // 恐怖モードの間だけ止める。設定は書き換えない
  let idle = false
  try { auto = localStorage.getItem(key) !== 'off' } catch { /* 保存できない環境では既定値のまま */ }
  const listeners: (() => void)[] = []
  const to = new T.Vector3()

  const acts: Record<EventName, { length: number, begin(): void, run(t: number, dt: number, eye: T.Vector3): void, end(): void }> = {
    whale: {
      length: 84,
      begin() {
        sky.stage({ cloud: .56, low: 1, mist: .12, motes: 1 })
        fish.group.visible = true
      },
      run(t, dt, eye) {
        const k = t / this.length, z = lerp(1020, -1130, k)
        fish.swim.value += dt * .62
        fish.group.scale.setScalar(560)
        fish.group.position.set(700 - Math.sin(k * Math.PI) * 150, 285 + Math.sin(k * 5) * 22, z)
        fish.group.rotation.set(Math.cos(k * 5) * -.07, Math.PI + Math.cos(k * Math.PI) * .1, Math.sin(k * 7) * .06)
        fish.fade.value = smoothstep(t, 0, 7) * (1 - smoothstep(t, this.length - 8, this.length))
        // 夕日の前を通るあいだ部屋が翳る
        to.copy(fish.group.position).sub(eye)
        const away = Math.abs(Math.atan2(to.z, to.x) - Math.atan2(sunDir.z, sunDir.x))
        sky.shade = (1 - smoothstep(away, .2, .48)) * .92 * fish.fade.value
        if (t > [3, 26, 48, 66][marks]) {
          marks++
          sound.song()
        }
      },
      end() {
        sky.shade = 0
        fish.group.visible = false
      },
    },
    planet: {
      length: 96,
      begin() {
        sky.stage({ cloud: .42, veil: 1 })
      },
      run(t) {
        const up = smoothstep(t, 2, 34), down = smoothstep(t, this.length - 24, this.length)
        const high = lerp(-.36, .37, up) - down * .7
        planet.at.value.set(.98, high, -.02 + t * .0011).normalize()
        planet.fade.value = smoothstep(t, 2, 12) * (1 - smoothstep(t, this.length - 8, this.length))
      },
      end() {
        planet.fade.value = 0
      },
    },
    giant: {
      length: 88,
      begin() {
        sky.stage({ cloud: 1, gloom: 1, rain: 1, mist: .24, lightning: true })
        walker.group.visible = true
        steps = 0
      },
      run(t, _dt, eye) {
        // 途中で立ち止まり、こちらを見る
        const halt = smoothstep(t, 38, 43) * (1 - smoothstep(t, 56, 61))
        const walked = pace * (t - ramp(t, 38, 43) + ramp(t, 56, 61))
        const landed = Math.floor(walked / Math.PI + .5)
        if (landed !== steps) {
          steps = landed
          quake = 1
          sound.thump(1)
        }
        walker.group.position.set(262, street, 290 - walked * walker.stride / Math.PI / 2)
        walker.group.rotation.y = Math.PI
        const look = smoothstep(t, 41, 46) * (1 - smoothstep(t, 54, 58))
        walker.pose(walked, 1 - halt, look * 1.3, Math.sin(t * 1.1))
        walker.draw(eye)
        walker.gaze.value = look
        walker.fade.value = smoothstep(t, 4, 14) * (1 - smoothstep(t, this.length - 9, this.length))
        if (t > [12, 47, 50.5][marks]) {
          marks++
          sky.strike(1.25)
        }
      },
      end() {
        walker.group.visible = false
      },
    },
  }

  const api = {
    group, listeners,
    get now() { return now },
    set idle(on: boolean) { idle = on },
    get auto() { return auto },
    set auto(on: boolean) {
      auto = on
      rest = 60
      try { localStorage.setItem(key, on ? 'on' : 'off') } catch { /* 今回だけ有効 */ }
      listeners.forEach(f => f())
    },
    // 起動中に一度描いておき、初回の引っかかりを避ける
    warm(on: boolean) {
      for (const g of [fish.group, walker.group, ...forks]) g.visible = on
      if (on) for (let i = 0; i < 4; i++) walker.draw(new T.Vector3(0, 2, 0))
    },
    start(name: EventName) {
      if (now) api.stop()
      now = last = name
      age = marks = 0
      acts[name].begin()
      announce(notes[name])
      listeners.forEach(f => f())
    },
    stop() {
      if (!now) return
      acts[now].end()
      now = null
      rest = 150 + Math.random() * 150
      sky.stage(null)
      listeners.forEach(f => f())
    },
    next() {
      api.start(names[(names.indexOf(last ?? 'giant') + 1) % names.length])
    },
    seek(seconds: number) { age = seconds - .001 },
    update(dt: number, eye: T.Vector3, running: boolean) {
      if (now) {
        age += dt
        if (age >= acts[now].length) api.stop()
        else acts[now].run(age, dt, eye)
      } else if (running && auto && !idle && (rest -= dt) < 0) {
        const pool = names.filter(n => n !== last)
        api.start(pool[Math.floor(Math.random() * pool.length)])
      }
      if (struck !== sky.strikes) {
        struck = sky.strikes
        const f = forks[Math.floor(Math.random() * forks.length)]
        f.position.set(420 + Math.random() * 160, 0, (Math.random() - .5) * 460)
        f.scale.setScalar(2.4)
        for (const other of forks) other.visible = other === f
      }
      if (!air.flash.value) for (const f of forks) f.visible = false
      quake = Math.max(0, quake - dt * 1.1)
    },
    // 足音に合わせた揺れ
    shake(camera: T.Camera) {
      if (!quake) return
      const q = quake ** 2 * .011, t = air.clock.value
      camera.position.y += Math.sin(t * 46) * q
      camera.position.z += Math.sin(t * 37) * q * .6
      camera.rotateZ(Math.sin(t * 41) * q * .25)
    },
  }
  return api
}
export type Spectacle = ReturnType<typeof spectacle>

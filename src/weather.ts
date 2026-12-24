import * as T from 'three'
import { uniform } from 'three/tsl'
import { gain, live } from './state'

export const weathers = { clear: '晴', rain: '雨', storm: '雷雨', snow: '雪', fog: '雾' } as const
export type Weather = keyof typeof weathers
type Air = { cloud: number, low: number, gloom: number, rain: number, snow: number, mist: number, veil: number, motes: number }

const calm: Air = { cloud: .3, low: 0, gloom: 0, rain: 0, snow: 0, mist: 0, veil: 0, motes: 0 }
const presets: Record<Weather, Partial<Air>> = {
  clear: {},
  rain: { cloud: .86, gloom: .92, rain: .6, mist: .28 },
  storm: { cloud: 1, gloom: 1, rain: 1, mist: .34 },
  snow: { cloud: .84, gloom: .86, snow: 1, mist: .42 },
  fog: { cloud: .7, gloom: .8, mist: 1 },
}

// シェーダーが読む空気の状態
export const air = {
  cloud: gain(0), low: gain(0),
  gloom: gain(0), rain: gain(0), snow: gain(0), mist: gain(0), veil: gain(0), motes: gain(0),
  wet: gain(0), cover: gain(0), flash: gain(0), clock: gain(0), drift: gain(0),
  haze: uniform(new T.Color()),
}
const dusk = new T.Color(.6, .48, .4), dark = new T.Color(.034, .027, .031)
const grey = new T.Color(.36, .39, .43), murk = new T.Color(.03, .032, .041)
const violet = new T.Color(.2, .13, .27), white = new T.Color(.42, .5, .68)
const tint = new T.Color()

export function climate(thunder: (delay: number, power: number) => void) {
  let chosen: Weather = 'clear', goal: Air = { ...calm }, lightning = false, special = false
  let wait = 3, flashes: number[] = [], age = 0
  const apply = (next: Partial<Air>, bolt: boolean) => {
    goal = { ...calm, ...next }
    lightning = bolt
  }
  const api = {
    // 太陽を遮る割合。巨大なものが前を横切るときに使う
    shade: 0,
    strikes: 0,
    listeners: [] as (() => void)[],
    get chosen() { return chosen },
    choose(next: Weather) {
      chosen = next
      if (!special) apply(presets[next], next === 'storm')
      api.listeners.forEach(f => f())
    },
    next() {
      const all = Object.keys(weathers) as Weather[]
      api.choose(all[(all.indexOf(chosen) + 1) % all.length])
    },
    // 出来事の間だけ上書きし、null で選んだ天気に戻す
    stage(next: (Partial<Air> & { lightning?: boolean }) | null) {
      special = !!next
      if (next) {
        const { lightning: bolt = false, ...rest } = next
        apply(rest, bolt)
      } else api.choose(chosen)
    },
    strike(power = 1) {
      flashes = [0, .09 + Math.random() * .05, .24 + Math.random() * .12].map(t => t + age)
      api.strikes++
      thunder(.5 + Math.random() * 1.8, power)
    },
    jump() {
      for (const key of Object.keys(goal) as (keyof Air)[]) air[key].value = goal[key]
      air.wet.value = goal.rain > .3 ? 1 : 0
      air.cover.value = goal.snow > .3 ? 1 : 0
    },
    sun() {
      return (1 - live.night.value) * (1 - air.gloom.value) ** 1.4 * (1 - air.veil.value * .82) * (1 - api.shade)
    },
    update(dt: number) {
      age += dt
      air.clock.value += dt
      air.drift.value += dt * (air.motes.value > air.snow.value ? -.16 : 1)
      let changed = false
      for (const key of Object.keys(goal) as (keyof Air)[]) {
        const now = air[key]
        if (now.value === goal[key]) continue
        const next = T.MathUtils.damp(now.value, goal[key], .62, dt)
        now.value = Math.abs(next - goal[key]) < .004 ? goal[key] : next
        changed ||= key === 'gloom' || key === 'veil'
      }
      const soak = (u: { value: number }, to: number, rise: number, fall: number) => {
        u.value = T.MathUtils.clamp(u.value + dt * (to > .3 ? rise : -fall), 0, 1)
      }
      soak(air.wet, air.rain.value, .16, .03)
      soak(air.cover, air.snow.value, .035, .05)
      if (lightning && air.gloom.value > .7) {
        wait -= dt
        if (wait < 0) {
          wait = 5 + Math.random() * 9
          api.strike()
        }
      }
      air.flash.value = 0
      for (const t of flashes) if (age >= t) air.flash.value += Math.exp(-(age - t) * 13) * .8
      if (air.flash.value < .003) air.flash.value = 0
      const n = live.night.value, g = air.gloom.value
      tint.lerpColors(dusk, dark, n)
      air.haze.value.lerpColors(grey, murk, n).multiplyScalar(1 - .42 * air.rain.value)
      air.haze.value.lerp(tint, 1 - g).lerp(violet, air.veil.value * (1 - n * .75) * .8)
      air.haze.value.add(tint.copy(white).multiplyScalar(air.flash.value * .5))
      return changed
    },
  }
  return api
}
export type Climate = ReturnType<typeof climate>

import * as T from 'three'
import { abs, float, floor, fract, hash, length, mix, mx_noise_float, normalView, normalize, sin, smoothstep, step, texture, uniform, uv, vec2, vec3 } from 'three/tsl'
import { neighbours, type Neighbour } from './hall'
import { units } from './layout'
import type { buildModel } from './model'
import { ghost, rolls } from './pictures'
import type { Sound } from './sound'
import { develop, gates, live, target, wash } from './state'
import { crt, print, tank, trace } from './units'

const clock: any = wash.clock
const frame = uniform(0)
// 砂嵐の人影を、消えずに立たせ続ける度合い。第一夜で使う
export const lurk = uniform(0)

// 砂嵐。ときおり人の形がにじむ
crt.userData.dress = (n: any) => {
  const st: any = uv(), shadow = ghost()
  const roll: any = fract(st.y.add(clock.mul(.13))), cell: any = floor(st.mul(vec2(210, 158)))
  const snow: any = hash(cell.x.add(cell.y.mul(211)).add(floor(clock.mul(24)).mul(37.7))).pow(1.6)
  const bent: any = st.add(vec2(mx_noise_float(vec3(st.y.mul(9), clock.mul(2.6), 1)).mul(.035), 0))
  const seen: any = texture(shadow, bent).r.mul((smoothstep(.12, .5, mx_noise_float(vec3(clock.mul(.16), 4, 0))) as any).max(lurk))
  const lines: any = sin(st.y.mul(158 * 6.283)).mul(.12).add(.88)
  const edge: any = smoothstep(.5, .4, length(st.sub(.5).mul(vec2(.98, .98))).mul(.74))
  n.emissiveNode = vec3(.72, .86, 1).mul(snow.mul(seen.mul(.72).oneMinus()).mul(.95).add(.05).add(smoothstep(.94, 1, roll).mul(.18))).mul(lines).mul(edge).mul(live.tv).mul(1.5)
}

// 現像液の揺れと、浮かび上がる像
tank.userData.dress = (n: any) => {
  const p: any = uv(), wave = (k: number): any => mx_noise_float(vec3(p.mul(7).add(k), clock.mul(.7)))
  n.normalNode = normalize((normalView as any).add(vec3(wave(0), wave(5), 0).mul(.07)))
}
print.userData.dress = (n: any) => {
  const st: any = uv(), seen: any = texture(rolls(), vec2(st.x, st.y.add(float(3).sub(frame)).div(4))).r
  // 暗い所から先に現れる
  const ready: any = smoothstep(seen.mul(.75), seen.mul(.75).add(.3), (develop as any).mul(1.2))
  n.colorNode = vec3(mix(.9, seen, ready))
}

// 受信した音の波形
trace.userData.dress = (n: any) => {
  const st: any = uv().sub(.5).mul(2), x: any = st.x
  const swell: any = sin(clock.mul(.55)).mul(.5).add(.5).mul(live.radio)
  const y: any = sin(x.mul(19).add(clock.mul(7))).mul(sin(x.mul(4.3).sub(clock.mul(1.7)))).mul(.42).mul(swell).add(mx_noise_float(vec3(x.mul(26), clock.mul(12), 0)).mul(.035).mul(live.radio.mul(.8).add(.2)))
  const beam: any = smoothstep(.055, .004, abs(st.y.sub(y)))
  const grid: any = step(.94, abs(fract(st.x.mul(4)).sub(.5)).mul(2)).add(step(.94, abs(fract(st.y.mul(4)).sub(.5)).mul(2))).mul(.035)
  n.emissiveNode = vec3(.25, 1, .48).mul(beam.mul(1.8).add(grid)).mul(smoothstep(1, .93, length(st)))
}

type Model = ReturnType<typeof buildModel>

// 隣人たちの部屋。戸と鍵と、それぞれの仕掛け
export function residents(model: Model, sound: Sound, say: (text: string) => void) {
  const part = (g: T.Group) => g.userData.live as T.Group
  const { atelier, washitsu, darkroom } = model.units
  const doors = neighbours.map(name => ({
    name, u: units[name].door, gate: model.units[name].gate, wing: model.units[name].wing, ajar: model.units[name].ajar, shut: model.units[name].shut,
    leaves: [model.hall.outers[name], model.units[name].inner].map(part),
  }))
  const art = atelier.art.map(part), key = part(washitsu.key), doll = part(washitsu.doll), paper = part(darkroom.prints[0])
  let canvas = 0, held = false, open = false, knocks = 0, wobble = 0, song = 6, waiting = 0
  let settling = 1
  const hang = () => art.forEach((g, i) => g.visible = i === canvas)
  hang()

  return {
    get held() { return held },
    // 画架に掛かっている絵の番号
    get canvas() { return canvas },
    get locked() { return !open },
    get developing() { return settling < 1 },
    // 皿に入っている印画紙の番号。rolls() の上から何枚目か
    get frame() { return frame.value },
    apply() {
      for (const { name, u, gate, wing, ajar, shut, leaves } of doors) {
        const v = live[gates[name]].value
        for (const leaf of leaves) leaf.rotation.y = u.s * u.hinge * 1.66 * v
        gate.z = v > .3 ? 99 : shut
        wing.z = v > .3 ? ajar : 99
      }
    },
    door(name: Neighbour) {
      if (name === 'darkroom' && !open) {
        if (!held) {
          sound.rattle()
          return say('门锁着。门缝里透出一点红光，钥匙也许在别人手里。')
        }
        open = true
        sound.unlock()
        say('钥匙转了半圈，406 的门开了。')
      }
      const k = gates[name]
      target[k] = target[k] ? 0 : 1
      sound.latch(!!target[k])
    },
    take() {
      held = true
      key.visible = false
      sound.keys()
      say('拿到一把钥匙，牌子上写着 406。')
    },
    knock() {
      sound.knock()
      waiting = 1.5
    },
    turn() {
      canvas = (canvas + 1) % art.length
      hang()
      sound.paper()
    },
    poke() {
      wobble = 1
      sound.click()
    },
    print() {
      frame.value = (frame.value + 1) % 4
      settling = develop.value = 0
      sound.dip()
    },
    update(dt: number) {
      wobble *= Math.exp(-dt * .9)
      if (wobble > .004) {
        doll.rotation.z = Math.sin(clock.value * 8.4) * wobble * .42
        doll.rotation.x = Math.cos(clock.value * 7.1) * wobble * .16
      }
      if (settling < 1) {
        settling = Math.min(1, settling + dt / 9)
        develop.value = settling
        paper.position.y = paper.userData.rest + Math.sin(clock.value * 2.2) * .003 * (1 - settling)
      }
      if (live.radio.value > .5 && (song -= dt) < 0) {
        song = 13 + Math.random() * 6
        sound.call()
      }
      if (waiting > 0 && (waiting -= dt) <= 0) {
        const replies = ['屋里的脚步声走到门口，停住了。', '门缝下的光暗了一下，又亮了。没有人说话。', '“……今晚别看天上。”', '里面很安静，像是有人屏住了呼吸。']
        target.stir = target.stir ? 0 : 1
        sound.prowl()
        say(replies[knocks++ % replies.length])
      }
    },
    // 起動時に一度だけ、動かす物の元の位置を覚える
    rest() {
      paper.userData.rest = paper.position.y
      develop.value = 1
    },
  }
}
export type Residents = ReturnType<typeof residents>

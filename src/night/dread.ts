// 第一夜の音。低い唸り、鼓動、自分の息、足音、壁越しの物音、驚かす音。録音は変調した声だけに使う
import * as T from 'three'
import type { Sound } from '../sound'

type Out = { input: GainNode, set(at: T.Vector3, muffled: number): void }

// felt は、戸を叩いた時に呼ばれる。lag 秒後に、kick の強さで戸が震え、turn まで取っ手が下がる
export function dread(sound: Sound, camera: T.Camera, gentle: () => boolean, felt: (at: T.Vector3, lag: number, kick: number, turn?: number) => void) {
  let ctx: AudioContext, bus: GainNode, echo: ConvolverNode, noise: AudioBuffer, drone: GainNode, beatTone: OscillatorNode, high: GainNode, own: GainNode, air: BiquadFilterNode
  let ready = false, heart = 0, next = 0, tension = 0, breathing = 0, inhale = 0, wheeze: { g: GainNode, f: BiquadFilterNode } | null = null, near: Out | null = null, wet: GainNode
  const local = new T.Vector3(), takes = new Map<string, Promise<AudioBuffer>>()
  const start = () => {
    const w = sound.wires
    if (ready || !w) return ready
    ;({ ctx, echo, noise } = w)
    ready = true
    bus = ctx.createGain()
    bus.gain.value = 1
    // 驚かす音が重なっても割れないよう、0.8 を超えないところで丸める
    const roof = ctx.createWaveShaper(), bend = new Float32Array(2049)
    for (let i = 0; i < 2049; i++) {
      const x = (i / 1024 - 1) * 4, m = Math.abs(x)
      bend[i] = Math.sign(x) * (m < .5 ? m : .5 + .3 * Math.tanh((m - .5) / .3))
    }
    roof.curve = bend
    // 波形の変換は ±1 しか受けないので、四分の一にして通す
    const before = ctx.createGain()
    before.gain.value = .25
    bus.connect(before).connect(roof).connect(w.master)
    wet = ctx.createGain()
    wet.gain.value = .5
    wet.connect(echo)
    // 二つの低音をわずかにずらし、うなりを作る
    drone = ctx.createGain()
    drone.gain.value = 0
    drone.connect(bus)
    drone.connect(wet)
    for (const [f, g, type] of [[38, .5, 'sine'], [57.4, .22, 'sine'], [76.6, .09, 'triangle'], [113, .03, 'sawtooth']] as const) {
      const o = ctx.createOscillator(), l = ctx.createGain()
      o.type = type
      o.frequency.value = f
      l.gain.value = g
      o.connect(l).connect(drone)
      o.start()
      if (f === 38) {
        const p = ctx.createOscillator(), pg = ctx.createGain()
        p.frequency.value = 38.9
        pg.gain.value = .45
        p.connect(pg).connect(drone)
        p.start()
        beatTone = p
      }
    }
    // 近づくほど強くなる、不協和な高い弦
    high = ctx.createGain()
    high.gain.value = 0
    const comb = ctx.createBiquadFilter()
    comb.type = 'bandpass'
    comb.frequency.value = 1900
    comb.Q.value = .7
    comb.connect(high)
    high.connect(bus)
    high.connect(wet)
    for (const f of [1046, 1109, 1175, 1244, 1318]) {
      const o = ctx.createOscillator(), l = ctx.createGain(), v = ctx.createOscillator(), vg = ctx.createGain()
      o.type = 'sawtooth'
      o.frequency.value = f
      v.frequency.value = 4 + f % 3
      vg.gain.value = 9
      v.connect(vg).connect(o.frequency)
      l.gain.value = .05
      o.connect(l).connect(comb)
      o.start()
      v.start()
    }
    // 自分の息
    own = ctx.createGain()
    own.gain.value = 0
    air = ctx.createBiquadFilter()
    air.type = 'bandpass'
    air.frequency.value = 700
    air.Q.value = 1.1
    loop(1).connect(air).connect(own).connect(bus)
    // それの息
    near = spot()
    const f = ctx.createBiquadFilter(), g = ctx.createGain()
    f.type = 'bandpass'
    f.frequency.value = 420
    f.Q.value = 3
    g.gain.value = 0
    loop(.55).connect(f).connect(g).connect(near.input)
    wheeze = { g, f }
    return true
  }
  const loop = (rate: number) => {
    const s = ctx.createBufferSource()
    s.buffer = noise
    s.loop = true
    s.playbackRate.value = rate
    s.start(0, Math.random() * 3)
    return s
  }
  // 世界の一点から鳴る出口。muffled は壁や床を隔てた度合い
  const spot = (): Out => {
    const input = ctx.createGain(), wall = ctx.createBiquadFilter(), p = ctx.createPanner()
    wall.type = 'lowpass'
    Object.assign(p, { panningModel: 'HRTF', refDistance: 1.1, rolloffFactor: 1 })
    input.connect(wall).connect(p)
    p.connect(bus)
    p.connect(wet)
    return {
      input,
      set(at, muffled) {
        camera.worldToLocal(local.copy(at))
        p.positionX.value = local.x
        p.positionY.value = local.y
        p.positionZ.value = local.z
        wall.frequency.value = 18000 * (.02 ** Math.min(1, muffled))
      },
    }
  }
  // 鳴っている間に振り向いても、音は元の場所に残る
  const placed = new Set<{ o: Out, at: T.Vector3, muffled: number }>()
  const once = (at: T.Vector3 | null, muffled = 0, keep = 6) => {
    if (!at) return bus
    const o = spot()
    const here = { o, at: at.clone(), muffled }
    o.set(here.at, muffled)
    placed.add(here)
    setTimeout(() => {
      placed.delete(here)
      o.input.disconnect()
    }, keep * 1000)
    return o.input
  }
  const hit = (to: AudioNode, lag: number, freq: number, length: number, gain: number, type: BiquadFilterType = 'bandpass', q = 1) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), at = ctx.currentTime + lag
    s.buffer = noise
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    g.gain.setValueAtTime(gain, at)
    g.gain.exponentialRampToValueAtTime(.0001, at + length)
    s.connect(f).connect(g).connect(to)
    s.start(at, Math.random() * 3)
    s.stop(at + length + .02)
  }
  const tone = (to: AudioNode, lag: number, from: number, till: number, length: number, gain: number, type: OscillatorType = 'sine', rise = .01) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + lag
    o.type = type
    o.frequency.setValueAtTime(from, at)
    o.frequency.exponentialRampToValueAtTime(till, at + length)
    g.gain.setValueAtTime(.0001, at)
    g.gain.linearRampToValueAtTime(gain, at + rise)
    g.gain.exponentialRampToValueAtTime(.0001, at + length)
    o.connect(g).connect(to)
    o.start(at)
    o.stop(at + length + .02)
  }
  const take = (id: string) => {
    let t = takes.get(id)
    if (!t) takes.set(id, t = fetch(`${import.meta.env.BASE_URL}voice/${id}.mp3`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)))
    return t
  }

  // 今の声。口の動きを合わせるのに使う
  const wave = new Float32Array(1024)
  let mouth: AnalyserNode | null = null, until = 0
  // 鳴らした録音の名前。検査で使う
  const heard: string[] = []
  const api = {
    heard,
    // 声は使う前に読んでおく。初めての一言が遅れないように
    async fetch(ids: string[]) {
      if (start()) for (const id of ids) await take(id).catch(() => {})
    },
    start,
    get ready() { return ready },
    get talking() { return ready && ctx.currentTime < until },
    // 今の声の大きさ 0〜1
    get loud() {
      if (!mouth || ctx.currentTime >= until) return 0
      mouth.getFloatTimeDomainData(wave)
      return Math.min(1, Math.sqrt(wave.reduce((s, v) => s + v * v, 0) / wave.length) * 5)
    },
    // 毎フレーム。level は今の怖さ、close はそれまでの近さ、breath は自分の息の荒さ、holding は息を止めているか
    update(dt: number, s: { level: number, close: number, breath: number, holding: boolean, at: T.Vector3 | null, muffled: number }) {
      if (!start()) return
      const now = ctx.currentTime
      for (const { o, at, muffled } of placed) o.set(at, muffled)
      tension = T.MathUtils.damp(tension, s.level, 1.4, dt)
      drone.gain.setTargetAtTime(.03 + tension * .27, now, .3)
      beatTone.frequency.setTargetAtTime(38.6 + tension * 3.4, now, .5)
      high.gain.setTargetAtTime(s.close ** 2 * .34, now, .15)
      // 鼓動は怖いほど速い
      heart -= dt
      if (heart < 0 && tension > .22) {
        heart = 1.05 - tension * .55
        const g = .25 + tension * .7
        tone(bus, 0, 62, 34, .16, g)
        tone(bus, .19, 54, 30, .15, g * .7)
      }
      breathing = T.MathUtils.damp(breathing, s.holding ? 0 : s.breath, s.holding ? 14 : 3, dt)
      inhale += dt * (1.6 + breathing * 3.4)
      const wave = Math.sin(inhale)
      own.gain.setTargetAtTime(breathing * .2 * Math.max(0, Math.abs(wave) - .25), now, .04)
      air.frequency.setTargetAtTime(wave > 0 ? 1150 : 620, now, .05)
      if (near && wheeze) {
        if (s.at) near.set(s.at, s.muffled)
        const rasp = Math.max(0, Math.sin(now * 2.1)) ** 2
        wheeze.g.gain.setTargetAtTime(s.at ? rasp * .9 : 0, now, .06)
        wheeze.f.frequency.setTargetAtTime(330 + rasp * 260, now, .06)
      }
      next -= dt
      // ときどき、建物のどこかが鳴る
      if (next < 0) {
        next = 9 + Math.random() * 16
        const p = camera.position.clone().add(new T.Vector3((Math.random() - .5) * 8, Math.random() < .5 ? 2.6 : 0, (Math.random() - .5) * 8)), to = once(p, .7)
        if (Math.random() < .5) for (let i = 0; i < 3; i++) tone(to, i * .13, 210 - i * 22, 160 - i * 20, .2, .12, 'sawtooth')
        else hit(to, 0, 130, .3, .8, 'lowpass')
      }
    },
    // 裸足の足音。crawl は手足で這う音
    step(at: T.Vector3, muffled: number, loud = 1, crawl = false) {
      if (!start()) return
      const to = once(at, muffled, 1)
      hit(to, 0, crawl ? 420 : 260, .11, (crawl ? 4.2 : 5) * loud, 'lowpass')
      hit(to, .012, crawl ? 1900 : 900, .05, 1.1 * loud)
      if (crawl) hit(to, .06, 320, .07, 2.6 * loud, 'lowpass')
    },
    // 聞き覚えのある自分の足音
    mine(at: T.Vector3, muffled: number) {
      if (start()) hit(once(at, muffled, 1), 0, 260, .1, 4.4, 'lowpass')
    },
    knock(at: T.Vector3, muffled: number, times = 3, hard = 1) {
      if (!start()) return
      const to = once(at, muffled)
      for (let i = 0; i < times; i++) {
        felt(at, i * .24, .16 * hard)
        hit(to, i * .24, 230, .1, 3.2 * hard, 'lowpass')
        hit(to, i * .24, 1000, .03, .8 * hard)
      }
    },
    bang(at: T.Vector3, muffled = 0) {
      if (!start()) return
      const to = once(at, muffled)
      const k = gentle() ? .4 : 1
      felt(at, 0, k)
      hit(to, 0, 110, .5, 6 * k, 'lowpass')
      hit(to, 0, 700, .12, 2 * k)
      tone(to, 0, 74, 32, .4, 2.4 * k)
      for (let i = 0; i < 4; i++) hit(to, .06 + i * .05, 2300 + Math.random() * 1600, .04, .5)
    },
    handle(at: T.Vector3, muffled = 0) {
      if (!start()) return
      const to = once(at, muffled)
      for (let i = 0; i < 7; i++) felt(at, i * .11, .08, i % 2 ? .4 : 1)
      felt(at, .77, 0, 0)
      for (let i = 0; i < 7; i++) hit(to, i * .11 + Math.random() * .05, i % 2 ? 1700 : 480, .06, 1.1, 'bandpass', 3)
    },
    // 爪で戸を掻く
    scratch(at: T.Vector3, muffled = 0, times = 3) {
      if (!start()) return
      const to = once(at, muffled)
      for (let i = 0; i < times; i++) for (let k = 0; k < 16; k++) hit(to, i * .62 + k * .026 + Math.random() * .012, 2700 - k * 60 + Math.random() * 700, .03, 2.6, 'bandpass', 5)
    },
    // 関節が鳴る
    crack(at: T.Vector3, muffled = 0, n = 5) {
      if (!start()) return
      const to = once(at, muffled)
      for (let i = 0; i < n; i++) {
        const lag = i * .07 + Math.random() * .06
        hit(to, lag, 1500 + Math.random() * 1500, .018, 3, 'bandpass', 2)
        hit(to, lag, 330, .04, 1.8, 'lowpass')
      }
    },
    // 蝶番がゆっくり軋む
    creak(at: T.Vector3) {
      if (!start()) return
      const to = once(at, 0)
      for (let i = 0, t = 0; i < 26; i++) {
        t += .03 + Math.random() * .035
        const f = 410 + i * 9 + Math.random() * 60
        hit(to, t, f, .035, 2.4, 'bandpass', 14)
        hit(to, t, f * 2.7, .02, 1.1, 'bandpass', 16)
      }
    },
    // 爪の先で硝子を叩く。hard が大きいと、掌で叩く
    tap(at: T.Vector3, times = 2, hard = 1) {
      if (!start()) return
      const to = once(at, .04)
      for (let i = 0; i < times; i++) {
        hit(to, i * .3, 2900, .018, 1.5 * hard, 'bandpass', 6)
        hit(to, i * .3, 5200, .03, .5 * hard, 'bandpass', 12)
        if (hard > 1) hit(to, i * .3, 150, .16, 2.6 * (hard - 1), 'lowpass')
      }
    },
    // 耳のすぐ後ろで、ひと息
    breath(at: T.Vector3) {
      if (!start()) return
      const to = once(at, 0, 1)
      for (let i = 0; i < 9; i++) hit(to, i * .09, 900 - i * 45, .2, .35 * Math.sin((i + 1) / 10 * Math.PI), 'bandpass', 1.2)
    },
    // 濡れた足が床に貼り付いて、離れる
    wet(at: T.Vector3, loud = 1) {
      if (!start()) return
      const to = once(at, 0, 1)
      hit(to, 0, 240, .09, 3.6 * loud, 'lowpass')
      hit(to, .01, 1500, .05, 1.3 * loud, 'bandpass', .8)
      hit(to, .13, 2600, .05, .55 * loud, 'bandpass', 2)
    },
    // 画面に砂嵐が走る
    hiss(at: T.Vector3, length = .5) {
      if (!start()) return
      const to = once(at, 0, length + 1)
      hit(to, 0, 4200, length, .5, 'highpass')
      tone(to, 0, 7800, 7700, length, .02, 'square')
    },
    // 紙が戸の下から滑り込む
    slip(at: T.Vector3) {
      if (start()) hit(once(at, 0), 0, 3200, .45, .5, 'highpass')
    },
    // 紙を一枚めくる
    page(at: T.Vector3) {
      if (!start()) return
      const to = once(at, 0)
      hit(to, 0, 3000, .22, .8, 'highpass')
      hit(to, .18, 1900, .14, .7)
    },
    buzz(level: number) {
      if (start()) tone(bus, 0, 100, 99, .12, .1 * level, 'sawtooth')
    },
    // 電気が落ちる、戻る
    power(on: boolean) {
      if (!start()) return
      hit(bus, 0, 160, .35, 1.6, 'lowpass')
      hit(bus, 0, 1200, .05, .8)
      if (on) for (const f of [50, 100, 150]) tone(bus, .04, f * .6, f, .9, .12, 'sawtooth', .3)
      else tone(bus, .02, 120, 24, 1.9, .5, 'sawtooth')
    },
    click(at: T.Vector3 | null = null) {
      if (start()) hit(once(at, 0, 1), 0, 2600, .03, .5)
    },
    // 驚かす音。strength は 0〜1
    sting(strength = 1, at: T.Vector3 | null = null) {
      if (!start()) return
      const k = strength * (gentle() ? .32 : 1), to = ctx.createGain(), drive = ctx.createWaveShaper(), curve = new Float32Array(257)
      for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 2.6)
      drive.curve = curve
      to.gain.value = .9 * k
      to.connect(drive)
      const out = ctx.createGain()
      out.gain.value = .75 * Math.min(1, k * 1.2)
      drive.connect(out).connect(at ? once(at) : bus)
      out.connect(wet)
      for (const f of [233, 247, 311, 466, 494, 740, 1480, 1568, 2217]) tone(to, Math.random() * .02, f * 1.5, f * (.92 + Math.random() * .1), 1.5 + Math.random() * .8, .17, 'sawtooth', .004)
      hit(to, 0, 900, .5, 1.3, 'highpass')
      hit(to, 0, 90, .9, 2, 'lowpass')
      tone(to, 0, 95, 24, 1.3, 1.4)
      setTimeout(() => out.disconnect(), 4000)
    },
    // 息を吐き切った時の喘ぎ
    gasp() {
      if (!start()) return
      hit(bus, 0, 1300, .5, .5)
      hit(bus, .55, 700, .6, .4)
    },
    // 録音を歪めて、好きな所から鳴らす。rate は 1 で元の声、back で逆回し
    async voice(id: string, at: T.Vector3 | null, { rate = 1, back = false, gain = 1, muffled = 0, cut = 0, speaker = false } = {}) {
      if (!start()) return 0
      heard.push(id)
      try {
        const buffer = await take(id), src = ctx.createBufferSource(), g = ctx.createGain(), long = buffer.duration / rate
        if (back) {
          const flip = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate)
          for (let c = 0; c < buffer.numberOfChannels; c++) flip.copyToChannel(buffer.getChannelData(c).slice().reverse(), c)
          src.buffer = flip
        } else src.buffer = buffer
        src.playbackRate.value = rate
        g.gain.value = gain
        if (speaker) {
          // テレビやかごの天井の、小さなスピーカー越しの声
          const low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter()
          low.type = 'highpass'
          low.frequency.value = 480
          high.type = 'lowpass'
          high.frequency.value = 2900
          src.connect(low).connect(high).connect(g)
        } else src.connect(g)
        g.connect(once(at, muffled, long + 2))
        if (rate < .99) {
          // 半音下の声をもう一つ重ねる
          const low = ctx.createBufferSource(), lg = ctx.createGain()
          low.buffer = src.buffer
          low.playbackRate.value = rate * .94
          lg.gain.value = gain * .6
          low.connect(lg).connect(once(at, muffled, long + 3))
          low.start()
          if (cut) low.stop(ctx.currentTime + cut)
        }
        mouth ??= new AnalyserNode(ctx, { fftSize: 1024 })
        src.connect(mouth)
        until = ctx.currentTime + (cut || long)
        src.start()
        if (cut) src.stop(ctx.currentTime + cut)
        return cut || long
      } catch (e) {
        console.warn('声の読み込みに失敗', e)
        return 0
      }
    },
  }
  return api
}
export type Dread = ReturnType<typeof dread>

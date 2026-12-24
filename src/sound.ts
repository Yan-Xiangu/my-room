import { tracks } from './config'
import { random } from './parts'
import { target } from './state'
import type { Ground } from './layout'
import type { Footfall } from './walk'

type Appliance = 'sink' | 'stove' | 'simmer' | 'cool' | 'oven' | 'fridge' | 'whistle'
const floors: Record<Ground, [number, number, number, number, number, number]> = {
  wood: [190, .09, .2, 520, .05, 0], rug: [130, .08, .13, 300, .02, 0], tile: [260, .07, .15, 1500, .05, .05], tatami: [150, .1, .15, 2400, .025, 0],
  stone: [230, .075, .17, 1100, .045, .05], metal: [125, .13, .2, 760, .05, .03], deck: [420, .09, .16, 900, .03, 0],
}
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)

export function soundscape() {
  let ctx: AudioContext | undefined
  let master: GainNode, limiter: DynamicsCompressorNode, city: GainNode, muffle: BiquadFilterNode, music: GainNode, echo: ConvolverNode
  let noise: AudioBuffer, rain: GainNode, wind: GainNode, hum: GainNode, tiles: GainNode
  let taps: Record<'tap' | 'shower' | 'fill' | 'spout' | 'fan', GainNode>, veil: BiquadFilterNode
  let den: Record<'tv' | 'radio', GainNode>
  // 1〜3 階の扉の向こう。壁越しなので低い帯域だけ届く
  let wall: BiquadFilterNode, beyond: Record<'radio' | 'tv', GainNode>
  const due = { kids: 0, cartoon: 0, laugh: 0 }
  let home: Record<Appliance, GainNode>
  let motor: GainNode | null = null, fan: GainNode | null = null
  let timer = 0, nextBeat = 0, beat = 0
  const player = { track: 0, playing: false, volume: .6 }
  type Saying = { src?: AudioBufferSourceNode, fade?: GainNode, at: number }
  // 人の声。src が空の間は読み込み中。door は戸の向こうで聞く時のこもり
  type Cast = { folder: string, voice?: { panner: PannerNode, level: GainNode, door?: BiquadFilterNode }, saying: Saying | null, takes: Map<string, Promise<AudioBuffer>> }
  const her: Cast = { folder: '', saying: null, takes: new Map() }, artist: Cast = { folder: 'painter/', saying: null, takes: new Map() }
  const listeners: (() => void)[] = []
  const notify = () => listeners.forEach(f => f())

  function start() {
    if (ctx) {
      void ctx.resume()
      return
    }
    ctx = new AudioContext()
    master = ctx.createGain()
    limiter = ctx.createDynamicsCompressor()
    master.connect(limiter).connect(ctx.destination)
    const rand = random(1234)
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1
    const tail = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = tail.getChannelData(c)
      for (let i = 0; i < d.length; i++) d[i] = (rand() * 2 - 1) * (1 - i / d.length) ** 3.2
    }
    echo = ctx.createConvolver()
    echo.buffer = tail
    const wet = ctx.createGain()
    wet.gain.value = .28
    echo.connect(wet).connect(master)
    const near = ctx.createGain()
    near.gain.value = .16
    near.connect(echo)
    for (const c of [her, artist]) {
      const voice = c.voice = { panner: ctx.createPanner(), level: ctx.createGain() }
      Object.assign(voice.panner, { panningModel: 'HRTF', refDistance: 1.4, rolloffFactor: .9 })
      voice.level.connect(voice.panner).connect(master)
      voice.panner.connect(near)
    }
    const { panner, level } = artist.voice!, door = artist.voice!.door = ctx.createBiquadFilter()
    door.type = 'lowpass'
    door.frequency.value = 20000
    level.disconnect()
    level.connect(door).connect(panner)

    // 街のざわめき
    city = ctx.createGain()
    city.gain.value = 0
    muffle = ctx.createBiquadFilter()
    muffle.type = 'lowpass'
    muffle.frequency.value = 240
    city.connect(muffle).connect(master)
    for (const [type, freq, q, gain, sway] of [
      ['lowpass', 170, .4, .5, .06], ['bandpass', 520, .5, .075, .11], ['bandpass', 2400, .4, .012, .17],
    ] as const) {
      const src = ctx.createBufferSource()
      src.buffer = noise
      src.loop = true
      src.playbackRate.value = .8 + sway
      const f = ctx.createBiquadFilter()
      f.type = type
      f.frequency.value = freq
      f.Q.value = q
      const g = ctx.createGain()
      g.gain.value = gain
      const lfo = ctx.createOscillator(), depth = ctx.createGain()
      lfo.frequency.value = sway
      depth.gain.value = gain * .45
      lfo.connect(depth).connect(g.gain)
      lfo.start()
      src.connect(f).connect(g).connect(city)
      src.start()
    }
    const bed = (type: BiquadFilterType, freq: number, q: number, rate: number, out: AudioNode) => {
      const src = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain()
      src.buffer = noise
      src.loop = true
      src.playbackRate.value = rate
      f.type = type
      f.frequency.value = freq
      f.Q.value = q
      g.gain.value = 0
      src.connect(f).connect(g).connect(out)
      src.start()
      return { g, f }
    }
    rain = bed('highpass', 900, .3, 1, muffle).g
    const gust = bed('bandpass', 330, 1.4, .5, master)
    wind = gust.g
    const sway = ctx.createOscillator(), reach = ctx.createGain()
    sway.frequency.value = .09
    reach.gain.value = 130
    sway.connect(reach).connect(gust.f.frequency)
    sway.start()
    // 水まわり。硬い壁に囲まれた短い響きを足す
    tiles = ctx.createGain()
    veil = ctx.createBiquadFilter()
    veil.type = 'lowpass'
    veil.frequency.value = 500
    const ring = ctx.createBuffer(2, ctx.sampleRate * .7, ctx.sampleRate), room = ctx.createConvolver(), back = ctx.createGain()
    for (let c = 0; c < 2; c++) {
      const d = ring.getChannelData(c)
      for (let i = 0; i < d.length; i++) d[i] = (rand() * 2 - 1) * (1 - i / d.length) ** 4
    }
    room.buffer = ring
    back.gain.value = .22
    tiles.connect(veil)
    tiles.connect(room).connect(back).connect(veil)
    veil.connect(master)
    const pour = (parts: [BiquadFilterType, number, number, number, number][]) => {
      const out = ctx!.createGain()
      out.gain.value = 0
      out.connect(tiles)
      for (const [type, freq, q, rate, level] of parts) {
        const { g, f } = bed(type, freq, q, rate, out)
        g.gain.value = level
        // 泡の弾けるむらを周波数の揺れで出す
        const lfo = ctx!.createOscillator(), depth = ctx!.createGain()
        lfo.frequency.value = 3.1 + freq % 7
        depth.gain.value = freq * .16
        lfo.connect(depth).connect(f.frequency)
        lfo.start()
      }
      return out
    }
    taps = {
      tap: pour([['bandpass', 1500, .7, .9, .34], ['bandpass', 520, 2.4, .6, .3], ['highpass', 4200, .4, 1, .07]]),
      shower: pour([['highpass', 1900, .3, 1, .3], ['bandpass', 800, .5, .8, .3], ['lowpass', 260, .4, .6, .22]]),
      fill: pour([['bandpass', 420, 1.3, .6, .62], ['bandpass', 1150, .8, .8, .24], ['lowpass', 180, .5, .5, .4]]),
      spout: pour([['bandpass', 1900, 1.6, 1, .16], ['bandpass', 900, 3, .8, .12]]),
      fan: pour([['lowpass', 210, 1.2, .5, .42], ['bandpass', 640, 1.1, .7, .05]]),
    }
    // 砂嵐と短波放送
    const snow = bed('highpass', 1600, .3, 1, master).g, wave = bed('bandpass', 1250, 1.8, .7, master)
    const fade = ctx.createOscillator(), depth = ctx.createGain()
    fade.frequency.value = .21
    depth.gain.value = 520
    fade.connect(depth).connect(wave.f.frequency)
    fade.start()
    den = { tv: snow, radio: wave.g }
    wall = ctx.createBiquadFilter()
    wall.type = 'lowpass'
    wall.frequency.value = 1100
    wall.connect(master)
    // 話し声らしく、音節の速さで音量を揺らす
    const talk = (freq: number, rate: number, syllable: number) => {
      const mouth = ctx!.createGain(), lfo = ctx!.createOscillator(), depth = ctx!.createGain()
      mouth.gain.value = .55
      lfo.frequency.value = syllable
      depth.gain.value = .45
      lfo.connect(depth).connect(mouth.gain)
      lfo.start()
      mouth.connect(wall)
      return bed('bandpass', freq, 1.7, rate, mouth).g
    }
    beyond = { radio: talk(950, .7, 3.6), tv: talk(680, .55, 2.7) }
    // 台所と空調
    const drone = (parts: [OscillatorType, number, number][]) => {
      const out = ctx!.createGain()
      out.gain.value = 0
      out.connect(master)
      for (const [type, freq, level] of parts) {
        const osc = ctx!.createOscillator(), g = ctx!.createGain()
        osc.type = type
        osc.frequency.value = freq
        g.gain.value = level
        osc.connect(g).connect(out)
        osc.start()
      }
      return out
    }
    const kettle = drone([['sine', 2310, .5], ['sine', 2338, .4], ['triangle', 1160, .06]])
    const breath = bed('bandpass', 2300, 5, 1, kettle).g
    breath.gain.value = 1.6
    home = {
      sink: bed('bandpass', 1300, .5, .9, master).g, stove: bed('bandpass', 420, .6, .7, master).g, simmer: bed('lowpass', 330, 2.2, .6, master).g,
      cool: bed('lowpass', 520, .5, .6, master).g, oven: drone([['sawtooth', 100, .05], ['sine', 120, .5], ['sine', 60, .5]]), fridge: drone([['sine', 50, .6], ['sine', 100, .3]]), whistle: kettle,
    }
    motor = drone([['sine', 46, .7], ['sine', 92, .3], ['triangle', 184, .04]])
    bed('lowpass', 260, .8, .5, motor).g.gain.value = .6
    // かごの換気扇
    fan = drone([['sine', 118, .3], ['sine', 236, .07]])
    bed('bandpass', 760, .5, .6, fan).g.gain.value = .55
    // 惑星の低い唸り
    hum = ctx.createGain()
    hum.gain.value = 0
    hum.connect(master)
    hum.connect(echo)
    for (const [f, g] of [[41, .5], [61.6, .3], [82.3, .16], [123.4, .07]]) {
      const osc = ctx.createOscillator(), level = ctx.createGain()
      osc.frequency.value = f
      level.gain.value = g
      osc.connect(level).connect(hum)
      osc.start()
    }
    music = ctx.createGain()
    music.gain.value = player.volume
    const warm = ctx.createBiquadFilter()
    warm.type = 'lowpass'
    warm.frequency.value = 3400
    music.connect(warm)
    warm.connect(master)
    warm.connect(echo)
  }

  // 話す人ごとの声。同時に話しても互いを止めない
  const actor = (c: Cast) => ({
    speak(id: string) {
      const last = c.saying
      c.saying = null
      if (last?.fade && ctx) {
        // 言いかけの声は、ぶつりと切らずに短く絞る
        last.fade.gain.setTargetAtTime(0, ctx.currentTime, .03)
        last.src!.stop(ctx.currentTime + .2)
      } else last?.src?.stop()
      if (!ctx) return
      const mine: Saying = c.saying = { at: 0 }, now = ctx
      let take = c.takes.get(id)
      if (!take) c.takes.set(id, take = fetch(`${import.meta.env.BASE_URL}voice/${c.folder}${id}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(Error(`${r.status} ${id}`))).then(b => now.decodeAudioData(b)))
      take.then(buffer => {
        if (c.saying !== mine) return
        const src = now.createBufferSource()
        src.buffer = buffer
        const fade = c.voice!.door && now.createGain()
        if (fade) src.connect(fade).connect(c.voice!.level)
        else src.connect(c.voice!.level)
        src.start()
        Object.assign(mine, { src, fade, at: now.currentTime })
      }).catch(e => {
        console.warn('声の読み込みに失敗', e)
        c.takes.delete(id)
        if (c.saying === mine) c.saying = null
      })
    },
    // いま何秒目を話しているか。音を出せない時は undefined
    spoken() {
      if (!ctx || ctx.state !== 'running' || !c.saying) return
      return c.saying.src ? Math.max(0, ctx.currentTime - c.saying.at) : 0
    },
    // 聞き手から見た声の位置。clear は 0 で戸が閉まった向こう、1 で同じ部屋
    mouth(at: { x: number, y: number, z: number }, level: number, clear = 1) {
      if (!ctx) return
      const now = ctx.currentTime, { positionX, positionY, positionZ } = c.voice!.panner
      positionX.setTargetAtTime(at.x, now, .03)
      positionY.setTargetAtTime(at.y, now, .03)
      positionZ.setTargetAtTime(at.z, now, .03)
      c.voice!.level.gain.setTargetAtTime(level, now, .08)
      c.voice!.door?.frequency.setTargetAtTime(clear < 1 ? 480 * 20 ** clear : 20000, now, .08)
    },
  })

  function tone(note: number, at: number, length: number, gain: number, type: OscillatorType, cutoff: number) {
    const osc = ctx!.createOscillator(), g = ctx!.createGain(), f = ctx!.createBiquadFilter()
    osc.type = type
    osc.frequency.value = hz(note)
    osc.detune.value = Math.sin(at * 1.7 + note) * 7
    f.type = 'lowpass'
    f.frequency.setValueAtTime(cutoff * 2.2, at)
    f.frequency.exponentialRampToValueAtTime(cutoff, at + .5)
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(gain, at + .018)
    g.gain.exponentialRampToValueAtTime(gain * .35, at + length * .45)
    g.gain.exponentialRampToValueAtTime(.0001, at + length)
    osc.connect(f).connect(g).connect(music)
    osc.start(at)
    osc.stop(at + length + .05)
  }

  function hit(at: number, freq: number, length: number, gain: number, out: AudioNode, type: BiquadFilterType = 'bandpass') {
    const src = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain()
    src.buffer = noise
    f.type = type
    f.frequency.value = freq
    g.gain.setValueAtTime(gain, at)
    g.gain.exponentialRampToValueAtTime(.0001, at + length)
    src.connect(f).connect(g).connect(out)
    src.start(at, Math.random() * 3)
    src.stop(at + length + .02)
  }

  function chime(notes: number[], gap: number, length: number, gain: number, type: OscillatorType) {
    if (!ctx) return
    notes.forEach((freq, i) => {
      const at = ctx!.currentTime + i * gap, osc = ctx!.createOscillator(), g = ctx!.createGain()
      osc.type = type
      osc.frequency.value = freq
      g.gain.setValueAtTime(.0001, at)
      g.gain.linearRampToValueAtTime(type === 'square' ? gain * .4 : gain, at + .006)
      g.gain.exponentialRampToValueAtTime(.0001, at + length)
      osc.connect(g).connect(master)
      osc.start(at)
      osc.stop(at + length + .02)
    })
  }

  function schedule() {
    if (!ctx || !player.playing) return
    const t = tracks[player.track], eighth = 30 / t.bpm
    while (nextBeat < ctx.currentTime + .4) {
      const step = beat % 32, at = nextBeat + (beat % 2 ? eighth * .14 : 0)
      const bar = Math.floor(step / 8)
      const chord = t.chords[bar % t.chords.length]
      if (step % 8 === 0 || step % 8 === 5) {
        const soft = step % 8 ? .6 : 1
        chord.forEach((n, i) => tone(n, at + i * .016, eighth * (step % 8 ? 3 : 5.4), .07 * soft, 'triangle', 900))
        tone(chord[0] - 12, at, eighth * 4, .13 * soft, 'sine', 400)
      }
      const lead = t.lead[beat % t.lead.length]
      if (lead && Math.floor(beat / 32) % 4 !== 0) tone(lead, at, eighth * 3.2, .045, 'sine', 2200)
      if (t.mood !== 'ambient') {
        if (step % 8 === 0 || step % 8 === 5) {
          const osc = ctx.createOscillator(), g = ctx.createGain()
          osc.frequency.setValueAtTime(110, at)
          osc.frequency.exponentialRampToValueAtTime(42, at + .12)
          g.gain.setValueAtTime(.3, at)
          g.gain.exponentialRampToValueAtTime(.0001, at + .24)
          osc.connect(g).connect(music)
          osc.start(at)
          osc.stop(at + .26)
        }
        if (step % 8 === 4) hit(at, 1500, .16, .13, music)
        hit(at, 7200, .035, beat % 2 ? .022 : .038, music, 'highpass')
      }
      if (Math.random() < .5) hit(at + Math.random() * eighth, 3200, .006, .03, music, 'highpass')
      nextBeat += eighth
      beat++
    }
  }

  const api = {
    start, player, listeners,
    // 第一夜の音を同じ出口へつなぐための線
    get wires() { return ctx ? { ctx, master, limiter, echo, noise } : null },
    play(index = player.track) {
      start()
      if (index !== player.track) beat = 0
      player.track = (index + tracks.length) % tracks.length
      player.playing = true
      nextBeat = Math.max(nextBeat, ctx!.currentTime + .08)
      clearInterval(timer)
      timer = window.setInterval(schedule, 90)
      schedule()
      notify()
    },
    pause() {
      player.playing = false
      clearInterval(timer)
      notify()
    },
    volume(value: number) {
      player.volume = value
      if (ctx) music.gain.setTargetAtTime(value, ctx.currentTime, .05)
    },
    mute(on: boolean) {
      if (ctx) master.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, .05)
    },
    ...actor(her),
    painter: actor(artist),
    // 自分の足音。踵が先に着き、少し遅れて爪先が着く。床ごとに [踵の高さ, 長さ, 大きさ, 爪先の高さ, 大きさ, 響き]
    tread({ ground, loud, side }: Footfall) {
      if (!ctx) return
      const [heel, length, gain, toe, tap, ring] = floors[ground], at = ctx.currentTime, vary = 1 + side * .04 + (Math.random() - .5) * .14, k = loud * (.9 + Math.random() * .2)
      hit(at, heel * vary, length, gain * k, master, 'lowpass')
      // 速いほど、踵と爪先の間が詰まる
      hit(at + .1 - Math.min(.06, loud * .05), toe * vary, .035, tap * k, master)
      if (ring) hit(at, heel * 1.6 * vary, length, ring * k, echo, 'lowpass')
    },
    step(outside: boolean, loud = 1) {
      if (ctx) hit(ctx.currentTime, outside ? 420 : 190, .09, (outside ? .16 : .2) * loud, master, 'lowpass')
    },
    valve() {
      if (!ctx) return
      hit(ctx.currentTime, 1700, .03, .2, tiles)
      hit(ctx.currentTime + .05, 620, .07, .14, tiles)
    },
    // 陶器の蓋が当たる音
    lid(open: boolean) {
      if (!ctx) return
      const at = ctx.currentTime + (open ? .42 : .5)
      hit(at, open ? 760 : 520, .07, .4, tiles)
      hit(at + .05, 1500, .03, .14, tiles)
    },
    flush() {
      if (!ctx) return
      const at = ctx.currentTime
      hit(at, 900, .05, .4, tiles)
      for (const [lag, from, to, rise, length, gain, q] of [[.15, 500, 900, .5, 4.2, .75, .6], [.3, 1800, 1100, .7, 3.6, .3, .5], [2.6, 320, 130, .5, 2.4, .8, 2.6]]) {
        const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
        src.buffer = noise
        src.loop = true
        f.type = 'bandpass'
        f.Q.value = q
        f.frequency.setValueAtTime(from, at + lag)
        f.frequency.exponentialRampToValueAtTime(to, at + lag + length)
        g.gain.setValueAtTime(.0001, at + lag)
        g.gain.linearRampToValueAtTime(gain, at + lag + rise)
        g.gain.exponentialRampToValueAtTime(.0001, at + lag + length)
        src.connect(f).connect(g).connect(tiles)
        src.start(at + lag, Math.random() * 3)
        src.stop(at + lag + length + .1)
      }
      // 最後に空気を吸い込む音
      for (let i = 0; i < 7; i++) hit(at + 4.1 + i * .11 + Math.random() * .05, 190 + Math.random() * 160, .1, .4 - i * .045, tiles, 'lowpass')
    },
    paper() {
      if (!ctx) return
      for (let i = 0; i < 6; i++) hit(ctx.currentTime + i * .07, 340 + (i % 2) * 120, .05, .16, tiles)
      hit(ctx.currentTime + .5, 4200, .12, .16, tiles, 'highpass')
    },
    rub() {
      if (!ctx) return
      for (let i = 0; i < 5; i++) hit(ctx.currentTime + i * .3, 1300 + (i % 2) * 500, .26, .07, tiles)
    },
    squeak() {
      if (!ctx) return
      for (const [lag, from, to, length] of [[0, 900, 1650, .13], [.2, 1500, 780, .2]]) {
        const at = ctx.currentTime + lag, osc = ctx.createOscillator(), g = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(from, at)
        osc.frequency.exponentialRampToValueAtTime(to, at + length)
        g.gain.setValueAtTime(.0001, at)
        g.gain.linearRampToValueAtTime(.16, at + .02)
        g.gain.exponentialRampToValueAtTime(.0001, at + length)
        osc.connect(g).connect(tiles)
        osc.start(at)
        osc.stop(at + length + .02)
      }
    },
    water(flow: Record<'tap' | 'shower' | 'fill' | 'spout' | 'fan', number>, near: number, door: number) {
      if (!ctx) return
      const now = ctx.currentTime, open = Math.max(near, door * .6)
      for (const key of Object.keys(taps) as (keyof typeof taps)[]) taps[key].gain.setTargetAtTime(flow[key] * .5, now, .07)
      tiles.gain.setTargetAtTime(.22 + open * .78, now, .12)
      veil.frequency.setTargetAtTime(420 + open ** 1.6 * 14000, now, .12)
    },
    house(levels: Record<Appliance, number>) {
      if (!ctx) return
      const loud = { sink: .2, stove: .07, simmer: .5, cool: .09, oven: .07, fridge: .035, whistle: .045 }
      for (const key of Object.keys(home) as (keyof typeof home)[]) home[key].gain.setTargetAtTime(levels[key] * loud[key], ctx.currentTime, .1)
    },
    // パッキンの離れる音と、閉まる音
    seal(open: boolean) {
      if (!ctx) return
      const at = ctx.currentTime
      if (open) {
        hit(at, 300, .12, .4, master, 'lowpass')
        hit(at + .03, 1400, .07, .12, master)
        for (let i = 0; i < 4; i++) hit(at + .3 + i * .05 + Math.random() * .03, 3800 + Math.random() * 1600, .05, .05, master)
      } else {
        hit(at + .42, 130, .2, .7, master, 'lowpass')
        hit(at + .46, 3600, .06, .06, master)
      }
    },
    hatch(open: boolean) {
      if (!ctx) return
      const at = ctx.currentTime, lag = open ? 0 : .34
      hit(at + lag, 950, .035, .5, master)
      hit(at + lag + .012, 210, .11, .6, master, 'lowpass')
      hit(at + lag + .05, 2500, .03, .16, master)
    },
    drawer(open: boolean) {
      if (!ctx) return
      const at = ctx.currentTime
      hit(at, 620, .5, .16, master)
      if (open) {
        hit(at, 280, .1, .4, master, 'lowpass')
        for (let i = 0; i < 5; i++) hit(at + .2 + i * .06 + Math.random() * .03, 2700 + Math.random() * 1500, .04, .06, master)
      } else hit(at + .46, 140, .18, .65, master, 'lowpass')
    },
    sip() {
      if (!ctx) return
      hit(ctx.currentTime, 2100, .34, .1, master)
      hit(ctx.currentTime + .5, 320, .1, .2, master)
    },
    clink() {
      if (!ctx) return
      hit(ctx.currentTime, 2900, .07, .22, master)
      hit(ctx.currentTime, 420, .06, .25, master, 'lowpass')
    },
    remind() {
      chime([1760, 1760], .3, .16, .07, 'sine')
    },
    fizz() {
      if (!ctx) return
      const at = ctx.currentTime
      hit(at, 1300, .05, .5, master)
      hit(at + .02, 5200, 1.5, .16, master, 'highpass')
      for (let i = 0; i < 3; i++) hit(at + 1 + i * .42, 360 + i * 30, .12, .2, master)
    },
    // 蓋を開ける音と、飲み込む音
    uncap() {
      if (!ctx) return
      hit(ctx.currentTime, 1300, .05, .5, master)
      hit(ctx.currentTime + .02, 5200, 1.2, .14, master, 'highpass')
    },
    gulp() {
      if (!ctx) return
      hit(ctx.currentTime, 340 + Math.random() * 60, .12, .18, master)
    },
    ignite() {
      if (!ctx) return
      for (const lag of [0, .13, .26]) hit(ctx.currentTime + lag, 3400, .018, .3, master)
      hit(ctx.currentTime + .3, 260, .32, .45, master, 'lowpass')
    },
    swish() {
      if (!ctx) return
      for (let i = 0; i < 15; i++) hit(ctx.currentTime + i * .052 + Math.random() * .03, 2600 + Math.random() * 1800, .04, .09, master)
      hit(ctx.currentTime, 900, .95, .12, master)
    },
    leaf() {
      if (!ctx) return
      hit(ctx.currentTime, 3000, .2, .12, master, 'highpass')
      hit(ctx.currentTime + .17, 1900, .14, .12, master)
    },
    shutter() {
      if (!ctx) return
      for (const [lag, freq, length, gain] of [[0, 2400, .025, .45], [.05, 700, .05, .35], [.13, 1900, .03, .35], [.4, 480, .3, .05]]) hit(ctx.currentTime + lag, freq, length, gain, master)
    },
    beep(on: boolean) {
      chime(on ? [1180, 1570] : [1180], .09, .13, .07, 'square')
    },
    // かごの走る唸りと、着いた合図
    lift(level: number) {
      if (ctx && motor) motor.gain.setTargetAtTime(level * .07, ctx.currentTime, .25)
    },
    cabin(level: number) {
      if (ctx && fan) fan.gain.setTargetAtTime(level * .045, ctx.currentTime, .3)
    },
    // 戸が閉まり始める合図
    closing() {
      chime([1175, 880], .26, .55, .045, 'sine')
    },
    // 戸の開け閉め。滑る音に開閉機の唸りを重ねる
    doors(opening: boolean) {
      if (!ctx) return
      api.slide()
      const at = ctx.currentTime, osc = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(opening ? 80 : 95, at)
      osc.frequency.linearRampToValueAtTime(opening ? 150 : 140, at + .35)
      osc.frequency.linearRampToValueAtTime(opening ? 95 : 70, at + .95)
      f.type = 'lowpass'
      f.frequency.value = 420
      g.gain.setValueAtTime(.0001, at)
      g.gain.linearRampToValueAtTime(.03, at + .12)
      g.gain.linearRampToValueAtTime(.022, at + .75)
      g.gain.exponentialRampToValueAtTime(.0001, at + 1.05)
      osc.connect(f).connect(g).connect(master)
      osc.start(at)
      osc.stop(at + 1.1)
    },
    // 上りは一つ、下りは二つ鳴らす
    arrive(dir = 0) {
      chime(dir < 0 ? [880, 880] : [1047], .42, 1.4, .09, 'sine')
    },
    ding() {
      chime([1975, 1975, 1975], .5, .85, .12, 'sine')
    },
    bell() {
      chime([660, 523], .52, 1.5, .16, 'sine')
    },
    den(levels: { tv: number, radio: number }) {
      if (!ctx) return
      den.tv.gain.setTargetAtTime(levels.tv * .05, ctx.currentTime, .08)
      den.radio.gain.setTargetAtTime(levels.radio * .07, ctx.currentTime, .1)
    },
    // 1〜3 階の扉の向こうの物音。levels は扉からの近さ
    storeys(levels: { kids: number, cartoon: number, radio: number, tv: number }) {
      if (!ctx) return
      const now = ctx.currentTime
      beyond.radio.gain.setTargetAtTime(levels.radio * .22, now, .15)
      beyond.tv.gain.setTargetAtTime(levels.tv * .14, now, .15)
      // 子どもが走り回る足音
      if (levels.kids > .02 && now > due.kids) {
        const steps = 4 + Math.floor(Math.random() * 6)
        for (let i = 0; i < steps; i++) hit(now + i * (.16 + Math.random() * .05), 110, .12, .5 * levels.kids, wall, 'lowpass')
        due.kids = now + steps * .2 + 1.5 + Math.random() * 4
      }
      // アニメの効果音と歌
      if (levels.cartoon > .02 && now > due.cartoon) {
        const osc = ctx.createOscillator(), g = ctx.createGain(), a = 400 + Math.random() * 500, length = .12 + Math.random() * .3
        osc.type = Math.random() < .5 ? 'square' : 'triangle'
        osc.frequency.setValueAtTime(a, now)
        osc.frequency.exponentialRampToValueAtTime(a * (Math.random() < .5 ? 1.6 : .6), now + length)
        g.gain.setValueAtTime(.0001, now)
        g.gain.linearRampToValueAtTime(.05 * levels.cartoon, now + .02)
        g.gain.exponentialRampToValueAtTime(.0001, now + length)
        osc.connect(g).connect(wall)
        osc.start(now)
        osc.stop(now + length + .05)
        due.cartoon = now + .15 + Math.random() * (Math.random() < .2 ? 1.4 : .35)
      }
      // 寄席の笑い声
      if (levels.radio > .02 && now > due.laugh) {
        for (let i = 0; i < 14; i++) hit(now + i * .11 + Math.random() * .05, 700 + Math.random() * 900, .09, .5 * levels.radio * (1 - i / 16), wall)
        due.laugh = now + 5 + Math.random() * 8
      }
    },
    // ラジオ越しの鯨。小さなスピーカーの帯域だけを通す
    call() {
      if (!ctx) return
      let at = ctx.currentTime + .1
      const f = ctx.createBiquadFilter(), out = ctx.createGain()
      f.type = 'bandpass'
      f.frequency.value = 760
      f.Q.value = .9
      out.gain.value = .34 * target.radio
      f.connect(out).connect(master)
      for (const [a, b, c, length] of [[420, 700, 330, 1.9], [340, 260, 560, 1.5], [620, 880, 390, 2.4]]) {
        const osc = ctx.createOscillator(), g = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(a, at)
        osc.frequency.exponentialRampToValueAtTime(b, at + length * .4)
        osc.frequency.exponentialRampToValueAtTime(c, at + length)
        g.gain.setValueAtTime(.0001, at)
        g.gain.linearRampToValueAtTime(.3, at + length * .3)
        g.gain.linearRampToValueAtTime(.0001, at + length)
        osc.connect(g).connect(f)
        osc.start(at)
        osc.stop(at + length + .05)
        at += length + .4
      }
    },
    knock() {
      if (!ctx) return
      for (const lag of [0, .19, .4]) {
        hit(ctx.currentTime + lag, 260, .09, .8, master, 'lowpass')
        hit(ctx.currentTime + lag, 1100, .03, .2, master)
      }
    },
    // 扉の向こうの足音
    prowl() {
      if (!ctx) return
      for (let i = 0; i < 5; i++) hit(ctx.currentTime + .1 + i * .46, 120, .13, .16 + i * .07, master, 'lowpass')
    },
    rattle() {
      if (!ctx) return
      for (const [lag, freq, gain] of [[0, 1800, .3], [.07, 420, .5], [.2, 1600, .24], [.27, 380, .42]]) hit(ctx.currentTime + lag, freq, .05, gain, master)
    },
    keys() {
      if (!ctx) return
      for (let i = 0; i < 7; i++) hit(ctx.currentTime + i * .055 + Math.random() * .02, 4200 + Math.random() * 2600, .05, .2, master)
    },
    unlock() {
      if (!ctx) return
      for (const [lag, freq, length, gain] of [[0, 3600, .04, .2], [.12, 2500, .05, .25], [.34, 900, .06, .5], [.36, 2300, .03, .3]]) hit(ctx.currentTime + lag, freq, length, gain, master)
    },
    // 筆が画布をなでる音と、絵の具を練る音。level は聞き手との近さ
    bristle(level: number, length: number) {
      if (!ctx || level <= .01) return
      const at = ctx.currentTime + .02
      hit(at, 3400 + Math.random() * 900, length * .6, .05 * level, master)
      for (let i = 0; i < 5; i++) hit(at + i * length * .11 + Math.random() * .02, 2300 + Math.random() * 1500, .05, .032 * level, master)
    },
    dab(level: number) {
      if (!ctx || level <= .01) return
      for (const lag of [0, .24, .52, .8]) hit(ctx.currentTime + lag + Math.random() * .04, 760 + Math.random() * 300, .11, .05 * level, master)
    },
    dip() {
      if (!ctx) return
      for (const [lag, freq, length, gain] of [[0, 900, .16, .16], [.12, 1500, .2, .1], [.5, 700, .22, .12], [1.1, 1100, .2, .07]]) hit(ctx.currentTime + lag, freq, length, gain, master)
    },
    click() {
      if (ctx) hit(ctx.currentTime, 2600, .022, .22, master)
    },
    // 階段室のコンクリートに響く足音。上りは重く、下りは軽く速い
    stairs(dir: number) {
      if (!ctx) return
      const at = ctx.currentTime, count = 9, gap = dir > 0 ? .19 : .16
      for (let i = 0; i < count; i++) {
        const t = at + i * gap + (i >= 4 ? .32 : 0) + Math.random() * .02
        const loud = .34 * (1 - Math.abs(i - 4) * .06)
        hit(t, dir > 0 ? 170 : 210, .1, loud, master, 'lowpass')
        hit(t, dir > 0 ? 170 : 210, .1, loud * 1.6, echo, 'lowpass')
        hit(t + .01, 1300, .02, .05, echo)
      }
    },
    slide() {
      if (!ctx) return
      const at = ctx.currentTime
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
      src.buffer = noise
      f.type = 'bandpass'
      f.frequency.setValueAtTime(300, at)
      f.frequency.linearRampToValueAtTime(620, at + .7)
      g.gain.setValueAtTime(.0001, at)
      g.gain.linearRampToValueAtTime(.16, at + .12)
      g.gain.exponentialRampToValueAtTime(.0001, at + .95)
      src.connect(f).connect(g).connect(master)
      src.start(at)
      src.stop(at + 1)
      hit(at + .86, 240, .12, .3, master, 'lowpass')
    },
    latch(open: boolean) {
      if (!ctx) return
      const at = ctx.currentTime
      for (const [lag, freq, length, gain, type] of open
        ? [[0, 1900, .03, .3, 'bandpass'], [.09, 760, .06, .3, 'bandpass'], [.16, 210, .3, .12, 'lowpass']] as const
        : [[.5, 120, .22, .75, 'lowpass'], [.52, 900, .05, .35, 'bandpass'], [.6, 2100, .03, .25, 'bandpass']] as const) hit(at + lag, freq, length, gain, master, type)
    },
    thunder(delay: number, power: number) {
      if (!ctx) return
      const at = ctx.currentTime + delay
      hit(at, 900, .5, .5 * power, muffle, 'lowpass')
      for (const [lag, freq, length, gain] of [[0, 130, 3.6, 1], [.35, 90, 4.4, .8], [1.1, 70, 3.8, .55]]) hit(at + lag, freq, length, gain * power, master, 'lowpass')
    },
    // 地響き。遠いほど遅れて届く
    thump(power: number) {
      if (!ctx) return
      const at = ctx.currentTime + .25, osc = ctx.createOscillator(), g = ctx.createGain()
      osc.frequency.setValueAtTime(58, at)
      osc.frequency.exponentialRampToValueAtTime(27, at + .5)
      g.gain.setValueAtTime(.0001, at)
      g.gain.linearRampToValueAtTime(.85 * power, at + .02)
      g.gain.exponentialRampToValueAtTime(.0001, at + 1.3)
      osc.connect(g).connect(master)
      osc.start(at)
      osc.stop(at + 1.4)
      hit(at, 150, 1.1, .5 * power, master, 'lowpass')
    },
    // 鯨の歌
    song() {
      if (!ctx) return
      let at = ctx.currentTime + .1
      for (const [a, b, c, length] of [[190, 310, 150, 2.6], [150, 120, 245, 2.1], [330, 420, 170, 3.2]]) {
        const osc = ctx.createOscillator(), low = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain()
        osc.type = 'triangle'
        low.type = 'sine'
        for (const [o, k] of [[osc, 1], [low, .5]] as const) {
          o.frequency.setValueAtTime(a * k, at)
          o.frequency.exponentialRampToValueAtTime(b * k, at + length * .4)
          o.frequency.exponentialRampToValueAtTime(c * k, at + length)
          o.connect(f)
          o.start(at)
          o.stop(at + length + .1)
        }
        f.type = 'lowpass'
        f.frequency.value = 720
        g.gain.setValueAtTime(.0001, at)
        g.gain.linearRampToValueAtTime(.16, at + length * .25)
        g.gain.linearRampToValueAtTime(.11, at + length * .75)
        g.gain.linearRampToValueAtTime(.0001, at + length)
        f.connect(g)
        g.connect(echo)
        g.connect(muffle)
        at += length + .7 + Math.random() * .6
      }
    },
    weather(rainfall: number, gale: number, planet: number, shut: number) {
      if (!ctx) return
      rain.gain.setTargetAtTime(rainfall * .5 * (1 - shut * .8), ctx.currentTime, .3)
      wind.gain.setTargetAtTime(gale * .1 * (1 - shut * .7), ctx.currentTime, .5)
      hum.gain.setTargetAtTime(planet * .2, ctx.currentTime, .8)
    },
    update(door: number, outside: number, night: number, shut: number) {
      if (!ctx) return
      const open = Math.max(door * .55, outside)
      city.gain.setTargetAtTime((.1 + open * .42) * (1 - night * .35) * (1 - shut * .8), ctx.currentTime, .12)
      muffle.frequency.setTargetAtTime(240 + open ** 1.5 * 7000 * (1 - shut), ctx.currentTime, .12)
    },
  }
  return api
}
export type Sound = ReturnType<typeof soundscape>

// 第一夜を実際のキー操作で確かめる。引数 logic / scenes / haunts / omens / endings などで一部だけ走らせる
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, readFile, stat } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { unlock } from './unlock.mjs'

const part = process.argv[2] ?? 'all', port = { scenes: 5393, endings: 5394, haunts: 5392, omens: 5391 }[part] ?? 5395
const server = await createServer({ cacheDir: '.cache/vite-' + part, server: { host: '127.0.0.1', port, strictPort: true, watch: null, hmr: false } })
const does = name => part === 'all' || part === name

if (does('logic')) {
  const { asks, dossier, names, rules } = await server.ssrLoadModule('/src/night/case.ts')
  let fakes = { sister: 0, painter: 0 }
  for (let i = 0; i < 400; i++) {
    const c = dossier()
    fakes[c.fake]++
    const early = dossier()
    early.answer(early.fake, early.slip)
    assert.equal(early.sources, 0, '只问一句不算线索，也不能提前露馅')
    const odd = Object.keys(names).flatMap(who => asks[who].map((_, n) => [who, n, c.answer(who, n).odd])).filter(a => a[2])
    assert.equal(odd.length, 1, '一晚只有一句答错')
    assert.equal(odd[0][0], c.fake)
    assert.equal(c.answer(...odd[0].slice(0, 2)).odd, false, '第二遍就学会了')
    // 正しい掟でテレビを読めば、必ず偽物に行き着く
    assert.equal(c.tv === 'it' ? c.shown : Object.keys(names).find(w => w !== c.shown), c.fake)
    assert.deepEqual(c.original, rules(c.tv))
    assert.equal(c.posted.filter((r, n) => r !== c.original[n]).length, 1, '门口那张只改了一条')
    assert.equal(c.judge(c.fake), 'right')
    assert.equal(c.sources, 1)
    c.add({ kind: 'rule' })
    assert.equal(c.sources, 1, '守则不算线索')
    c.add({ kind: 'tv', who: c.shown })
    assert.equal(c.sources, 2)
    assert.equal(c.add({ kind: 'tv', who: c.shown }), false)
  }
  assert.ok(Math.min(fakes.sister, fakes.painter) > 120, '两个人都可能是假的')
  // 声。字幕、日本語、録音が揃っている
  const load = async f => JSON.parse(await readFile(f, 'utf8')), lines = Object.keys(await load('src/night/lines.json'))
  assert.deepEqual(lines, Object.keys(await load('voice-sources/night/ja.json')))
  for (const k of lines) assert.ok((await stat(`public/voice/night/${k}.mp3`)).size > 8000, k + ' 没有录音')
  console.log('规则和推理：通过')
}

const errors = []
let browser
if (part !== 'logic') {
  await server.listen()
  await mkdir('previews', { recursive: true })
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--mute-audio'] })
}
async function play(query) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await context.newPage()
  await unlock(page)
  page.on('crash', () => {
    console.error('页面崩溃')
    process.exit(1)
  })
  page.on('pageerror', e => errors.push(String(e.stack ?? e)))
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 500)))
  await page.goto(`http://127.0.0.1:${port}/?debug&scale=1&${query}`)
  await page.locator('body.ready').waitFor({ timeout: 90000 })
  await page.locator('#night').click()
  await page.locator('#fall:not([disabled])').click({ timeout: 90000 })
  await page.waitForTimeout(500)
  const night = () => page.evaluate(() => app.night.state)
  const g = {
    page, night,
    wait: ms => page.waitForTimeout(ms),
    run: (f, a) => page.evaluate(f, a),
    press: async (key, ms = 400) => {
      await page.keyboard.press(key)
      await page.waitForTimeout(ms)
    },
    prompt: () => page.evaluate(() => document.querySelector('#prompt.on span')?.textContent ?? ''),
    words: () => page.evaluate(() => document.querySelector('.nightly .words').textContent),
    look: (x, z, to) => page.evaluate(([x, z, to]) => {
      const dx = to[0] - x, dz = to[2] - z
      app.walk.view(x, z, Math.atan2(-dx, -dz), Math.atan2(to[1] - 1.54, Math.hypot(dx, dz)))
    }, [x, z, to]),
    async aim(x, z, to, text) {
      log(text)
      await g.look(x, z, to)
      await page.waitForTimeout(200)
      // 家具に押し戻された所から、もう一度狙い直す
      const [px, pz] = await page.evaluate(() => [app.walk.pos.x, app.walk.pos.y])
      await g.look(px, pz, to)
      // 画面が重い時も、照準が合うまで待つ
      for (let i = 0; i < 25 && await g.prompt() !== text; i++) await page.waitForTimeout(80)
      if (await g.prompt() !== text) await g.shot('failed')
      assert.equal(await g.prompt(), text, JSON.stringify([await page.evaluate(() => [app.camera.position.toArray(), app.her.face.toArray(), app.her.busy, app.night.ui.busy, app.chat.on, app.visit.on]), await night()]))
    },
    until: async (what, f, ms = 20000) => {
      log(what)
      const end = Date.now() + ms
      for (;;) {
        const s = await night()
        if (f(s)) return s
        if (Date.now() > end) assert.fail(`${what}：等了 ${ms / 1000} 秒没等到 ${JSON.stringify(s)}`)
        await page.waitForTimeout(80)
      }
    },
    shot: name => page.screenshot({ path: `previews/night-${name}.jpg` }),
    // 場面を飛ばして、その先だけを試す
    skip: (...names) => page.evaluate(names => {
      const t = app.night.tools
      t.clear()
      for (const n of ['letter', 'caller', 'gap', 'outside', 'above', 'echo', 'trail', 'vacant', 'feed', ...names]) t.done.add(n)
    }, names),
    // もう鳴らした声
    heard: async (...keys) => {
      const all = await page.evaluate(() => app.night.tools.noise.heard)
      for (const k of keys) assert.ok(all.some(id => id.endsWith(k)), `没有听到 ${k}：${all}`)
    },
    face: who => page.evaluate(who => app[who === 'sister' ? 'her' : 'host'].face.toArray(), who),
    close: () => context.close(),
  }
  return g
}

async function scenes() {
  let g = await play('seed=18')
  // 張り紙から猫眼まで
  await g.run(() => { app.night.tools.haste = 4 })
  await g.page.locator('.nightly .task', { hasText: '门缝' }).waitFor({ timeout: 9000 })
  await g.aim(-2, -.1, [-2.72, .05, -.45], '捡起门缝里的纸')
  await g.press('e')
  assert.equal(await g.page.locator('.nightly .paper li').count(), 6)
  await g.shot('rules')
  await g.press('e')
  await g.run(() => { app.night.tools.haste = 8 })
  await g.until('敲门', s => s.knocker)
  await g.run(() => { app.night.tools.haste = 1 })
  await g.aim(-2.1, -.5, [-3.08, 1.5, -.5], '看猫眼')
  await g.press('e', 700)
  // 最初から、戸の外に立っている
  assert.ok(await g.run(() => Math.hypot(app.night.tools.it.face.x + 4.12, app.night.tools.it.face.z + .5) < .3), '猫眼外一开始就要有人')
  await g.wait(4250)
  await g.shot('peephole')
  await g.heard('sister/look')
  await g.until('看完猫眼', s => s.done.includes('peeked') && !s.view)
  await g.wait(1300)
  await g.run(() => app.night.tools.foe.gone())

  // 問い。偽物は一度だけ妙な返事をし、二度目には覚えている
  await g.skip('power', 'portrait', 'mirror')
  const { fake, slip } = await g.run(() => ({ fake: app.night.file.fake, slip: app.night.file.slip }))
  assert.equal(fake, 'sister')
  const her = await g.face('sister')
  await g.until('妹妹说完', async () => true)
  await g.wait(2500)
  await g.aim(her[0] - 1.2, her[2] + .2, her, '问妹妹')
  await g.press('e')
  await g.press('Digit' + (slip + 1))
  assert.match(await g.words(), /“/)
  // 吹き出しも字幕も、選択肢に重ならない
  await g.wait(3000)
  const [talk, words, list] = await g.run(() => ['.talk', '.nightly .words', '.nightly .replies'].map(s => document.querySelector(s).getBoundingClientRect()).map(r => ({ top: r.top, bottom: r.bottom })))
  assert.ok(talk.bottom < list.top && words.bottom < list.top, '字幕压住了选项')
  await g.press('Digit' + (slip + 1), 1500)
  assert.match(await g.words(), /一字不差/)
  await g.wait(600)
  await g.press('Digit4')
  assert.equal((await g.night()).busy, '')
  await g.press('Tab')
  assert.equal(await g.page.locator('.nightly .book li').count(), 1)
  await g.press('Tab')
  assert.equal(await g.page.locator('.nightly .paper').count(), 0)

  // 写真を二枚撮り、406 で焼く
  await g.run(() => { app.night.tools.pending = 0 })
  await g.aim(-.7, -1.1, [-.99, .85, -2.05], '拿起相机')
  await g.press('e', 700)
  await g.look(her[0] - 1.3, her[2] + .2, her)
  await g.wait(400)
  await g.press('e', 900)
  assert.equal((await g.night()).film, 2)
  await g.run(() => app.own.carry())
  await g.run(() => { app.target.gateW = 1 })
  await g.wait(900)
  await g.aim(-7.5, -3.4, [-7.54, .99, -4.42], '拿起 406 的钥匙')
  await g.press('e')
  await g.aim(-7.1, -3.4, [-7.16, .99, -4.42], '看看柜子上的纸')
  await g.press('e')
  assert.match(await g.page.locator('.nightly .paper footer').textContent(), /被换过一条/)
  await g.press('e')
  // テレビ
  await g.aim(-7.6, -1.5, [-8.45, .6, -.97], '打开电视')
  await g.press('e', 2400)
  await g.heard('painter/news')
  await g.until('电视里有人', () => true)
  for (let i = 0; i < 60 && !await g.run(() => app.night.file.facts.some(f => f.kind === 'tv')); i++) await g.wait(100)
  assert.ok((await g.run(() => app.night.file.facts)).some(f => f.kind === 'tv'))
  await g.wait(600)
  assert.match(await g.page.locator('.nightly .task').textContent(), /再找一种线索/, '拿到线索后，提示要跟着变')
  await g.shot('tv')
  await g.run(() => { app.night.tools.pending = 0; app.target.gateD = 1 })
  await g.wait(900)
  await g.aim(-6.95, .45, [-7.77, .93, .17], '冲洗胶卷')
  await g.press('e')
  await g.until('第一张照片', s => s.tray === 'ready')
  await g.aim(-6.95, .45, [-7.77, .93, .17], '拿起照片')
  await g.press('e')
  await g.shot('print')
  await g.press('e', 100)
  await g.look(-6.95, .45, [-5.9, 1.3, 2.6])
  await g.wait(700)
  await g.shot('darkroom')
  // 逃げ道を空けてから追ってくる
  await g.page.locator('.nightly .words', { hasText: '跑。' }).waitFor({ timeout: 9000 })
  assert.deepEqual(await g.run(() => {
    const { it, nav } = app.night.tools, p = app.walk.pos, out = nav.path([p.x, p.y], [-4.4, 1.9]) ?? []
    return [app.night.state.foe, out.length > 0, [[p.x, p.y], ...out].every(([x, z]) => Math.hypot(x - it.at.x, z - it.at.z) > .8)]
  }), ['puppet', true, true], '暗房要留出逃跑的路和时间')
  await g.until('它追过来', s => s.foe === 'chase')
  await g.run(() => app.night.tools.foe.gone())
  await g.aim(-6.95, .45, [-7.77, .93, .17], '冲洗胶卷')
  await g.press('e')
  await g.until('第二张照片', s => s.tray === 'ready')
  await g.press('e')
  await g.shot('portrait')
  await g.press('e')
  assert.ok((await g.run(() => app.night.file.facts)).some(f => f.kind === 'photo' && f.who === 'sister' && f.odd))

  // 停電。3 階から帰るまで
  await g.run(() => {
    const t = app.night.tools
    t.clear()
    t.pending = 0
    app.walk.view(-3.9, 4, Math.PI / 2, -.1)
    t.done.delete('power')
  })
  await g.until('停电', s => !s.mains)
  await g.wait(1800)
  await g.aim(-3.9, 4, [-4.72, 1.1, 4.1], '走楼梯去 3 楼')
  await g.press('e', 3300)
  assert.equal(await g.run(() => app.storey.floor), 3)
  await g.aim(-3.8, -3.4, [-4.67, 1.42, -3.55], '合上电闸')
  await g.shot('breaker')
  await g.press('e')
  await g.until('来电', s => s.mains === 1, 4000)
  await g.aim(-3.7, 4.4, [-3.37, 1.12, 5], '按上行键')
  await g.press('e')
  await g.look(-3.99, 4.3, [-3.99, 1.3, -5])
  await g.until('电梯开门', () => true)
  for (let i = 0; i < 300 && !await g.run(() => app.lift.opened); i++) await g.wait(80)
  await g.shot('hall3')
  await g.look(-4.09, 5.7, [-4.09, 1.4, -5])
  await g.until('回到 4 楼', s => s.done.includes('outage'), 30000)
  assert.equal(await g.run(() => app.storey.floor), 4)
  await g.heard('painter/lift')
  await g.close()

  g = await play('seed=18')
  await g.skip('power', 'mirror', 'hunt')
  // どの部屋からどの部屋へも歩けて、壁は抜けない
  const stuck = await g.run(() => {
    const { nav } = app.night.tools, spots = { 402: [-.3, 0], 浴室: [-.3, 3], 走廊: [-3.99, 2], 401: [-1.9, -3.7], 405: [-5.98, -2.42], 406: [-7, 1.6] }, bad = []
    for (const [a, from] of Object.entries(spots)) for (const [b, to] of Object.entries(spots)) {
      const path = nav.path(from, to)
      if (a !== b && !path?.length) bad.push(a + '→' + b)
      let at = from
      for (const p of path ?? []) {
        for (let i = 1; i < 20; i++) if (!nav.free(at[0] + (p[0] - at[0]) * i / 20, at[1] + (p[1] - at[1]) * i / 20) && at !== from) bad.push(`${a}→${b} 穿墙`)
        at = p
      }
    }
    if (nav.clear([-.3, 0], [-1.9, -3.7], () => true)) bad.push('隔着墙看见 401')
    return [...new Set(bad)]
  })
  assert.deepEqual(stuck, [], '走不通的地方')

  // 401 の絵。目を離すたびに描き変わる
  const print = () => g.run(() => app.night.tools.dump.canvas().length + app.night.tools.dump.canvas().slice(20000, 20080))
  await g.look(.35, -3.7, [-.55, 1.16, -4.86])
  await g.run(() => { app.night.tools.minutes = 23 * 60 + 20 })
  await g.until('画开始变', s => s.done.includes('portrait'))
  await g.wait(1800)
  const seen = new Set([await print()])
  await g.shot('painting')
  for (let i = 0; i < 3; i++) {
    await g.look(.35, -3.7, [-2.8, 1.2, -3.2])
    await g.wait(1300)
    seen.add(await print())
    await g.look(.35, -3.7, [-.55, 1.16, -4.86])
    await g.wait(1900)
  }
  assert.equal(seen.size, 4, '每次移开视线，画都不一样')
  await g.until('画播完', s => s.acts === 0)

  // 浴室へ逃げ込むと、戸の外で芝居を打つ
  await g.run(() => {
    app.target.privy = 0
    app.target.entry = 1
    app.walk.view(-.3, 3, 0, -.05)
    app.night.tools.foe.rush(1, [-2.6, -.4])
  })
  await g.until('它堵在浴室门口', s => s.siege || s.done.includes('siege'))
  await g.run(() => { app.night.tools.haste = 3 })
  await g.wait(6500)
  await g.run(() => { app.night.tools.haste = 1 })
  await g.heard('/bath', '/gone')
  await g.aim(-.3, 3, [-.3, 1.1, 2.32], '打开浴室门')
  await g.press('e', 500)
  await g.shot('bath')
  await g.until('开门太早，它扑进来', s => s.foe === 'chase' || s.caught > 0, 6000)
  await g.close()
}

// 部屋に来たそれを、本物は目で追い、偽物は気にも留めない
async function gazes() {
  for (const seed of [2, 18]) {
    const g = await play('seed=' + seed)
    await g.skip('power', 'portrait', 'mirror', 'hunt', 'caller')
    const fake = await g.run(() => app.night.file.fake)
    for (const [who, room, me, it] of [['sister', 'room', [.2, 1.1], [-2.2, -.4]], ['painter', 'atelier', [.35, -3.7], [-2.3, -3.7]]]) {
      const top = await g.run(([who, room, me, it]) => new Promise(done => {
        Object.assign(app.target, { lamp: 1, ceiling: 1, entry: 1 })
        app.walk.view(...me, 0, 0)
        app.night.tools.foe.come(1, [room], null, it)
        let top = 0, seen = 0, n = 0
        const step = () => {
          // 見つめている間、それは動かない
          const p = app.night.tools.it.at
          app.walk.view(...me, Math.atan2(me[0] - p.x, me[1] - p.z), 0)
          if (app.night.notice(who)) seen++
          if (n > 40) top = Math.max(top, (who === 'sister' ? app.her : app.host).looking)
          if (++n < 110) return requestAnimationFrame(step)
          app.night.tools.foe.gone()
          done({ seen, top })
        }
        step()
      }), [who, room, me, it])
      log(seed, who, fake, top)
      if (who === fake) assert.equal(top.seen, 0, who + ' 是假的，不该看它')
      else assert.ok(top.seen > 60 && top.top > .7, who + ' 是真人，应该盯着它')
      await g.wait(600)
    }
    await g.close()
  }
}

// 絵を見かけのまま部屋を出ても、夜は止まらない
async function pacing() {
  const g = await play('seed=18')
  await g.skip('power', 'mirror')
  await g.look(.35, -3.7, [-.55, 1.16, -4.86])
  await g.run(() => { app.night.tools.minutes = 23 * 60 + 20 })
  await g.until('画开始变', s => s.done.includes('portrait'))
  await g.wait(1500)
  await g.look(.5, -.2, [2, 1, -1])
  await g.run(() => { app.target.entry = 0; app.night.tools.haste = 6 })
  await g.wait(6000)
  await g.run(() => { app.night.tools.haste = 1; app.night.tools.pending = .001 })
  assert.ok((await g.night()).acts > 0, '看画的场面还在等')
  await g.until('有人上楼', s => s.coming, 4000)
  await g.wait(900)
  assert.match(await g.page.locator('.nightly .task').textContent(), /躲起来/)
  await g.until('它来了', s => s.foe === 'prowl', 12000)
  await g.run(() => app.night.tools.foe.gone())
  await g.wait(1300)
  assert.match(await g.page.locator('.nightly .task').textContent(), /找线索/, '走了以后，目标要换回来')
  // 続けては来ない
  await g.run(() => { app.night.tools.pending = .001 })
  await g.wait(5000)
  assert.equal((await g.night()).coming, false, '刚走就又来了')
  await g.close()
}

// 何も起きない間の静かな場面。見れば消え、後に何も残さない
// 声と戸。字幕は言い終わるまで残り、振り向くと声の向きが変わり、叩かれた戸は動く
async function voices() {
  const g = await play('seed=18')
  await g.skip('power', 'portrait', 'mirror', 'hunt', 'gap', 'outside', 'above', 'extra')
  await g.run(() => app.night.tools.noise.fetch(['night/sister/floor']))
  await g.look(0, 0, [0, 1.5, -3])
  await g.wait(500)
  const listen = turn => g.run(async turn => {
    const { ctx, limiter } = app.sound.wires, split = ctx.createChannelSplitter(2), ears = [0, 1].map(i => {
      const a = ctx.createAnalyser(), f = ctx.createBiquadFilter()
      f.type = 'highpass'
      f.frequency.value = 700
      split.connect(f, i)
      f.connect(a)
      return a
    })
    limiter.connect(split)
    const { noise } = app.night.tools, at = app.camera.position.clone(), sum = [0, 0], buffer = new Float32Array(2048)
    at.x -= 2.5
    if (turn) app.walk.view(0, 0, Math.PI, 0)
    await new Promise(done => setTimeout(done, 200))
    const long = await noise.voice('night/sister/floor', at, { gain: 3 })
    if (!turn) setTimeout(() => app.walk.view(0, 0, Math.PI, 0), 50)
    let loud = 0
    while (noise.talking) {
      await new Promise(requestAnimationFrame)
      loud = Math.max(loud, noise.loud)
      ears.forEach((a, i) => {
        a.getFloatTimeDomainData(buffer)
        sum[i] += buffer.reduce((s, v) => s + v * v, 0)
      })
    }
    limiter.disconnect(split)
    return { long, loud, lean: 10 * Math.log10(sum[0] / sum[1]) }
  }, turn)
  // 左で鳴り始めた声は、後ろを向けば右から聞こえる
  const { long, loud, lean } = await listen(false)
  assert.ok(long > 3.5 && loud > .5, `声の大きさ ${loud}`)
  assert.ok(lean < -1, `转身后声音应该在右边，左右差 ${lean}`)
  log('声音方向')
  // 取っ手と板
  await g.look(-1.6, -.5, [-3.2, 1, -.5])
  const move = (name, ...rest) => g.run(async ([name, rest]) => {
    const { live, lever } = app.model.inner.userData, at = app.camera.position.clone().set(-3.25, 1.25, -.5)
    app.night.tools.noise[name](at, ...rest)
    let leaf = 0, turn = 0
    for (const end = performance.now() + 1500; performance.now() < end;) {
      await new Promise(requestAnimationFrame)
      leaf = Math.max(leaf, Math.abs(live.rotation.y))
      turn = Math.max(turn, -lever.userData.live.rotation.x)
    }
    return { leaf, turn, rest: [Math.abs(live.rotation.y), Math.abs(lever.userData.live.rotation.x)] }
  }, [name, rest])
  const bang = await move('bang', 0), handle = await move('handle', 0)
  assert.ok(bang.leaf > .004 && bang.leaf < .02 && !bang.turn, '撞门时门板震')
  assert.ok(handle.turn > .4, '拧门把手')
  for (const v of [...bang.rest, ...handle.rest]) assert.ok(v < 1e-6, '停下来以后回到原位')
  await g.close()
}

async function hushes() {
  const g = await play('seed=18')
  await g.skip('power', 'portrait', 'mirror', 'hunt')
  const spots = {
    gap: [[-.6, -.2, [2, 1.2, -.8]], [-3.2, 1.3, -.2], 2600],
    outside: [[.6, .9, [-2, 1.2, .3]], [3.05, 1.25, .35], 900],
    above: [[-3.99, 2.2, [-3.99, 1.6, -4]], null, 1200],
  }
  // 字幕が消えるまでの秒数を控える
  await g.run(async () => {
    window.shown = []
    const words = document.querySelector('.nightly .words')
    let since = 0
    setInterval(() => {
      const on = words.classList.contains('on')
      if (on && !since) since = performance.now()
      if (!on && since) shown.push([words.textContent, (performance.now() - since) / 1000]), since = 0
    }, 50)
  })
  for (const [name, [from, to, wait]] of Object.entries(spots)) {
    log(name)
    await g.look(...from)
    await g.wait(400)
    // 自分で選ばれて始まることも確かめる
    await g.run(name => {
      const t = app.night.tools
      t.done.delete(name)
      t.lull = 0
      t.pending = 0
    }, name)
    await g.until('开始 ' + name, s => s.done.includes(name), 9000)
    await g.wait(wait)
    if (to) await g.look(from[0], from[1], to)
    await g.wait(450)
    assert.ok(await g.run(() => app.night.tools.it.group.visible), name + ' 看得见它')
    await g.shot('hush-' + name)
    await g.until('消失 ' + name, s => s.foe === 'gone' && s.acts === 0, 12000)
    assert.deepEqual(await g.run(() => [app.night.tools.it.group.visible, app.target.entry, app.night.state.caught]), [false, 0, 0])
    await g.run(() => { app.night.tools.lull = 60 })
    if (to) await g.heard(name === 'gap' ? '/door' : '/floor')
    if (name === 'outside') {
      await g.wait(1200)
      const line = await g.run(() => shown.at(-1))
      assert.ok(line[1] > 4.3, `字幕比声音先消失：${line}`)
    }
  }
  // 歩いて止まるを三度。最後は耳元で囁く
  await g.look(-3.99, 3.6, [-3.99, 1.5, -5])
  await g.run(() => app.night.tools.run(app.night.tools.extraStep(), true))
  for (let i = 0; i < 3; i++) {
    await g.page.keyboard.down('w')
    await g.wait(1900)
    await g.page.keyboard.up('w')
    await g.wait(3600)
    await g.look(-3.99, 3.6, [-3.99, 1.5, -5])
  }
  await g.wait(1500)
  await g.heard('/back')
  log('多一步')
  // 気づかれずに待っている間も、戸口で決められる。決めたら場面は残らない
  await g.look(-2, -.45, [-3.08, .82, -.5])
  await g.run(() => {
    const t = app.night.tools
    t.minutes = 29 * 60 - 40
    t.run(t.outside())
  })
  await g.wait(700)
  assert.equal(await g.run(() => app.night.tools.it.group.visible), true)
  assert.equal(await g.prompt(), '挂上门链，决定不给谁开门')
  await g.run(() => app.night.tools.run(app.night.tools.verdict('painter')))
  await g.wait(3200)
  assert.deepEqual(await g.run(() => [app.night.tools.it.group.visible, app.night.state.acts]), [false, 1], '决定以后还留着别的场面')
  await g.close()
}

// 姿の見えない足跡、403 の覗き穴、十秒早い画面、呼んでいないかご
async function haunts() {
  const g = await play('seed=18')
  await g.skip('power', 'portrait', 'mirror', 'hunt', 'rider')
  const wet = () => g.run(() => app.night.tools.wet.count), idle = () => g.until('场面结束', s => s.acts === 0 && s.foe === 'gone', 16000)
  // 足跡。自分で選ばれて始まり、姿は一度も見えない
  await g.look(-3.99, 2.6, [-3.99, 1, -2])
  await g.run(() => { app.night.tools.done.delete('trail'); app.night.tools.lull = 0 })
  await g.until('脚印', s => s.done.includes('trail'), 6000)
  await g.wait(5200)
  await g.look(-3.99, 2.6, [-3.99, .2, 1.3])
  await g.wait(300)
  await g.shot('trail')
  assert.ok(await wet() >= 6, '地上要有一串脚印')
  assert.equal(await g.run(() => app.night.tools.it.group.visible), false, '只有脚印，没有人')
  await idle()

  // 403。覗くと自分の背中が見え、終わると視点も人形も元に戻る
  await g.look(-3.95, 3.6, [-3.26, 1.5, 4])
  await g.run(() => { app.night.tools.done.delete('vacant'); app.night.tools.lull = 0 })
  await g.until('403 敲门', s => s.done.includes('vacant'), 6000)
  await g.aim(-3.95, 3.6, [-3.26, 1.5, 4], '看 403 的猫眼')
  await g.press('e', 1200)
  assert.deepEqual(await g.run(() => [app.night.state.view, app.night.tools.lab.you.visible]), [true, true])
  await g.page.waitForFunction(() => { const { it, lab } = app.night.tools; return it.group.visible && it.at.z < 3.4 }, null, { timeout: 12000 })
  await g.wait(260)
  await g.shot('vacant')
  await idle()
  assert.deepEqual(await g.run(() => [app.night.state.view, app.night.tools.lab.you.visible, Math.abs(app.camera.position.x + 3.95) < .15]), [false, false, true])
  await g.look(-3.99, 3, [-3.99, 1.5, -5])
  await g.page.keyboard.down('w')
  await g.wait(600)
  await g.page.keyboard.up('w')
  assert.ok(await g.run(() => app.walk.pos.y) < 2.7, '看完猫眼以后走不动了')
  assert.notEqual(await g.prompt(), '看 403 的猫眼')

  await g.close()
}

async function omens() {
  const g = await play('seed=18')
  await g.skip('power', 'portrait', 'mirror', 'hunt', 'rider')
  // 画面。映した通りに、十秒ほど後で本当に戸が開く
  await g.run(() => { app.night.tools.done.delete('feed'); app.night.tools.done.add('caller') })
  await g.look(1.1, .9, [1.38, 1.135, 1.87])
  await g.run(() => { app.night.tools.lull = 90; app.night.tools.pending = .001; app.night.tools.haste = 5 })
  await g.page.waitForFunction(() => app.night.screening && (app.night.tools.haste = 1), null, { timeout: 40000 })
  await g.page.waitForFunction(() => app.night.tools.shown > .9, null, { timeout: 12000 })
  assert.equal(await g.run(() => app.live.entry.value), 0, '画面里的门开了，真的门还关着')
  const start = Date.now()
  await g.wait(2900)
  await g.shot('feed')
  await g.page.waitForFunction(() => !app.night.screening, null, { timeout: 9000 })
  assert.match(await g.page.locator('.nightly .words').textContent(), /还没有/)
  await g.page.waitForFunction(() => app.live.entry.value > .1, null, { timeout: 15000 })
  const late = (Date.now() - start) / 1000
  log('真的开门晚了', late)
  assert.ok(late > 7 && late < 11.5, `画面说快十秒，实际差 ${late}`)
  assert.ok(['prowl', 'chase'].includes((await g.night()).foe))
  await g.run(() => { app.night.tools.foe.gone(); app.target.entry = 0 })

  // かご。戸が開いた時には、もう乗っている
  await g.look(-3.99, 1, [-4.09, 1.4, 5])
  await g.run(() => { const t = app.night.tools; t.clear(); t.run(t.arrive('lift')) })
  await g.page.waitForFunction(() => app.lift.car === 4 && app.live.lift.value > .9, null, { timeout: 14000 })
  await g.shot('rider')
  assert.ok(await g.run(() => app.night.tools.it.group.visible && app.night.tools.it.at.z > 5.2))
  await g.look(-3.99, -1.5, [-3.99, 1.2, -5])
  await g.page.waitForFunction(() => app.night.tools.it.at.z < 4.6, null, { timeout: 9000 })
  await g.run(() => app.night.tools.foe.gone())
  await g.close()
}

const log = (...a) => process.env.VERBOSE && console.log(Math.round((Date.now() - started) / 1000), ...a)
async function hiding() {
  const g = await play('seed=3')
  await g.skip('power', 'portrait', 'mirror', 'hunt')
  // 息を止めれば気づかれず、吐けば見つかる
  await g.run(() => { app.target.gateW = 1 })
  await g.wait(700)
  await g.aim(-6.6, -2.4, [-7.3, .3, -2.4], '钻到被炉底下')
  await g.press('e')
  await g.until('躲进被炉', s => s.refuge === 'den', 6000)
  await g.run(() => app.night.tools.foe.come(1, ['washitsu'], 'den', [-5, -2.45]))
  await g.until('它蹲下来听', s => s.foe === 'listen')
  await g.page.keyboard.down('Space')
  await g.wait(1200)
  await g.shot('hiding')
  await g.until('屏住呼吸，它走了', s => s.foe === 'leave' || s.over, 12000)
  await g.page.keyboard.up('Space')
  await g.heard('/hide', '/breath')
  assert.equal((await g.night()).caught, 0)
  await g.run(() => app.night.tools.foe.come(1, ['washitsu'], 'den', [-5, -2.45]))
  await g.until('不屏息会被抓', s => s.caught === 1, 15000)
  await g.until('醒来', s => !s.over, 12000)
  await g.heard('/found')
  assert.equal(await g.run(() => app.walk.place), 'room')

  // 見ている間は動かず、目を離すと寄ってくる
  await g.run(() => { app.target.entry = 1; app.night.tools.foe.rush(1, [-4, -.5]) })
  await g.look(1, .2, [-4, 1.2, -.5])
  // 戸が開き切り、目に入ってから測る
  await g.until('看见它', s => s.watched, 6000)
  const where = () => g.run(() => app.night.tools.it.at.toArray())
  // 近づくと灯りがときどき瞬き、その暗い間だけ寄ってくる。見えている齣では少しも動かない
  const held = await g.run(() => new Promise(done => {
    const { it } = app.night.tools
    let was = it.at.clone(), seen = 0, slips = 0, n = 0
    const step = () => {
      if (app.night.state.watched) {
        seen++
        if (it.at.distanceTo(was) > 1e-6) slips++
      }
      was = it.at.clone()
      ++n < 45 ? requestAnimationFrame(step) : done({ seen, slips })
    }
    requestAnimationFrame(step)
  }))
  assert.ok(held.seen > 15, '大部分时间看得见它')
  assert.equal(held.slips, 0, '看着它，它不动')
  const a = await where()
  await g.look(1, .2, [2.5, 1.5, .6])
  await g.wait(700)
  const b = await where()
  assert.ok(Math.hypot(b[0] - a[0], b[2] - a[2]) > .5, '移开视线，它就过来')
  // 二度目に捕まると終わり
  await g.run(() => { app.night.tools.haste = 5 })
  await g.until('第二次被抓', s => s.caught === 2, 9000)
  await g.page.locator('#finale').waitFor({ timeout: 30000 })
  assert.equal(await g.run(() => app.night.ending), 'taken')
  await closing(g)
  await g.shot('taken')
  await g.close()
}

// 結末の写真が写っていて、手記が多くてもボタンが画面の外へ出ない
async function closing(g) {
  const s = await g.run(() => {
    const f = document.querySelector('#finale'), c = f.querySelector('canvas'), d = c?.getContext('2d').getImageData(0, 0, c.width, c.height).data
    let low = 255, high = 0
    for (let i = 0; i < (d?.length ?? 0); i += 404) [low, high] = [Math.min(low, d[i]), Math.max(high, d[i])]
    return { range: high - low, below: Math.max(...[...f.querySelectorAll('button')].map(b => b.getBoundingClientRect().bottom)) - innerHeight }
  })
  assert.ok(s.range > 90, '结局照片是空的')
  assert.ok(s.below < 0, '结局按钮在屏幕外')
}

async function verdicts() {
  for (const [seed, right] of [[18, true], [18, false]]) {
    const g = await play('seed=' + seed)
    await g.skip('power', 'portrait', 'mirror', 'outage', 'siege', 'hurry')
    const pick = await g.run(right => {
      const { note } = app.night.tools, { fake, shown } = app.night.file
      for (const who of ['sister', 'painter']) for (let n = 0; n < 3; n++) note({ kind: 'ask', who, n, odd: false })
      note({ kind: 'photo', who: fake, odd: true })
      note({ kind: 'tv', who: shown })
      app.night.tools.pending = 0
      return (fake === 'sister') === right ? 1 : 2
    }, right)
    await g.aim(-2, -.45, [-3.08, .82, -.5], '挂上门链，决定不给谁开门')
    await g.press('e')
    await g.press('Digit' + pick)
    await g.run(() => { app.night.tools.haste = 5 })
    await g.page.locator('#finale').waitFor({ timeout: 40000 })
    assert.equal(await g.run(() => app.night.ending), right ? 'right' : 'wrong')
    await g.heard(...right ? ['/cold', '/like', '/morning'] : ['/please', '/found'])
    await closing(g)
    await g.shot(right ? 'right' : 'wrong')
    if (!right) {
      // もう一度遊ぶと、注意書きから始まる
      await g.page.getByText('再来一局').click()
      await g.page.locator('#fall').waitFor({ timeout: 60000 })
    }
    await g.close()
  }
  const g = await play('seed=2')
  await g.skip('power', 'portrait', 'mirror', 'outage')
  await g.run(() => { app.night.tools.minutes = 29 * 60 - 1 })
  await g.page.locator('#finale').waitFor({ timeout: 30000 })
  assert.equal(await g.run(() => app.night.ending), 'none')
  await closing(g)
  await g.close()
}

const started = Date.now()
// ページが固まったら、いつまでも待たずに落とす
const limit = setTimeout(() => {
  console.error('检查超时', errors.slice(0, 5))
  process.exit(1)
}, part === 'all' ? 600000 : 240000)
try {
  if (does('scenes')) {
    await scenes()
    console.log('场景：通过')
  }
  if (does('pacing')) {
    await pacing()
    console.log('节奏：通过')
  }
  if (does('voices')) {
    await voices()
    console.log('声音和门：通过')
  }
  if (does('hushes')) {
    await hushes()
    console.log('安静的场面：通过')
  }
  if (does('haunts')) {
    await haunts()
    console.log('脚印和 403：通过')
  }
  if (does('omens')) {
    await omens()
    console.log('屏幕和电梯：通过')
  }
  if (does('gazes')) {
    await gazes()
    console.log('真人和假人的视线：通过')
  }
  if (does('endings')) {
    if (!process.env.ONLY) await hiding()
    await verdicts()
    console.log('躲藏和结局：通过')
  }
  assert.deepEqual(errors, [])
  console.log('第一夜检查通过', Math.round((Date.now() - started) / 1000), '秒')
} catch (e) {
  console.error(e)
  if (errors.length) console.error('页面报错', errors.slice(0, 5))
  process.exitCode = 1
} finally {
  clearTimeout(limit)
  await browser?.close()
  await server.close()
  process.exit()
}

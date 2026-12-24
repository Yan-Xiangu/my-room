// 「今天有点不一样」の検査。logic は規則だけ、day と night と ends は実際のキーで遊ぶ
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { unlock } from './unlock.mjs'

const part = process.argv[2] ?? 'all', does = name => part === 'all' || part === name, started = Date.now(), errors = []
const port = { logic: 5380, day: 5381, night: 5382, ask: 5385, ends: 5383 }[part] ?? 5384
const server = await createServer({ cacheDir: '.cache/vite-days-' + part, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' })

async function logic() {
  const { diary, things, kinds, chances } = await server.ssrLoadModule('/src/days/memory.ts')
  const N = 10000, pick = n => Math.floor(Math.random() * n)
  let inside = 0, open = 0, lucky = 0, solved = 0
  for (let i = 0; i < N; i++) {
    const d = diary()
    // 猫と晩ごはんは必ず起きる。片方は戸を閉めて、もう片方は開けて
    const closed = Math.random() < .5 ? 'cat' : 'dinner', first = {}
    for (const kind of kinds) {
      const must = kind === 'cat' || kind === 'dinner'
      if (!must && Math.random() < .5) continue
      const value = pick(3), here = must || kind === 'drink' || kind === 'photo' || Math.random() < .6, heard = must ? kind !== closed : Math.random() < .5
      d.add(kind, value, { here, heard })
      first[kind] = value
      if (Math.random() < .4) d.add(kind, pick(3), { here: true, heard: true })
    }
    // 最初の一度だけが残る
    for (const e of d.events) {
      assert.equal(e.value, first[e.kind])
      assert.ok(!e.later.includes(e.value), '后来的事里不能有第一次的答案')
    }
    assert.ok(d.events.some(d.telling), '每局至少有一件事能分辨真假')
    assert.ok(d.events.some(e => e.here && !e.heard), '至少有一件只有你们俩知道的事')
    inside += d.real === 'inside'
    open += d.judge(true)
    // 全部覚えている人は、見分けのつくことを一つ訊けば足りる
    const e = d.events.filter(d.telling)[0], side = Math.random() < .5 ? 'inside' : 'outside', said = d.ask(e.kind, side)
    const honest = e.here ? said.value === e.value : said.value === null
    assert.equal(honest, side === d.real, '记得全的人应该能看穿')
    solved++
    assert.equal(d.ask(e.kind, side === 'inside' ? 'outside' : 'inside'), null, '同一个问题不能再问另一个')
    // 残りも訊く。本物は決して間違えず、偽物はまぐれで当てない
    for (const o of d.events) if (d.left) d.ask(o.kind, Math.random() < .5 ? 'inside' : 'outside')
    assert.ok(d.replies.length <= chances)
    for (const r of d.replies) {
      if (r.real) assert.equal(r.said, r.here ? r.value : null)
      else if (r.heard) assert.equal(r.said, r.value)
      else assert.ok(r.said !== null && r.said !== r.value)
      if (!r.real && !r.heard && r.later.length) assert.ok(r.later.includes(r.said), '编的时候先用当天真的出现过的')
    }
    // 両方が知っていることは、どちらに訊いても同じ
    for (const r of d.replies) if (r.here && r.heard) assert.equal(r.said, r.value)
    lucky += d.judge(Math.random() < .5)
    assert.equal(d.notes.length, d.events.length)
  }
  for (const [name, n] of Object.entries({ 真的在屋里: inside, 总是开门的胜率: open, 乱猜的胜率: lucky })) {
    assert.ok(Math.abs(n / N - .5) < .03, `${name} ${n / N}`)
    console.log(name, (n / N * 100).toFixed(1) + '%')
  }
  for (const k of kinds) assert.ok(things[k].values.length === 3 && things[k].says.length === 3)
  assert.equal(solved, N)
}

let browser
async function play(query) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await context.newPage()
  await unlock(page)
  page.on('crash', () => { console.error('页面崩溃'); process.exit(1) })
  page.on('pageerror', e => errors.push(String(e.stack ?? e)))
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 500)))
  await page.goto(`http://127.0.0.1:${port}/?debug&scale=1&${query}`)
  await page.locator('body.ready').waitFor({ timeout: 90000 })
  await page.locator('#days').click()
  await page.locator('#fall:not([disabled])').click({ timeout: 90000 })
  await page.waitForTimeout(400)
  const log = text => process.env.VERBOSE && console.log(Math.round((Date.now() - started) / 1000), text)
  const g = {
    page, log,
    wait: ms => page.waitForTimeout(ms),
    run: (f, a) => page.evaluate(f, a),
    state: () => page.evaluate(() => app.night.state),
    press: async (key, ms = 350) => { await page.keyboard.press(key); await page.waitForTimeout(ms) },
    prompt: () => page.evaluate(() => document.querySelector('#prompt.on span')?.textContent ?? ''),
    said: () => page.evaluate(() => document.querySelector('#talk p').textContent),
    words: () => page.evaluate(() => document.querySelector('.nightly .words').textContent),
    look: (x, z, to) => page.evaluate(([x, z, to]) => {
      const dx = to[0] - x, dz = to[2] - z
      app.walk.view(x, z, Math.atan2(-dx, -dz), Math.atan2(to[1] - 1.54, Math.hypot(dx, dz)))
    }, [x, z, to]),
    face: () => page.evaluate(() => app.her.face.toArray()),
    async aim(x, z, to, text) {
      log(text)
      for (let n = 0; n < 2; n++) {
        const [px, pz] = n ? await page.evaluate(() => [app.walk.pos.x, app.walk.pos.y]) : [x, z]
        await g.look(px, pz, to)
        await page.waitForTimeout(200)
      }
      for (let i = 0; i < 25 && await g.prompt() !== text; i++) await page.waitForTimeout(80)
      if (await g.prompt() !== text) await g.shot('failed')
      assert.equal(await g.prompt(), text, JSON.stringify(await g.state()))
    },
    // 話しかけられた時の選択肢
    options: () => page.evaluate(() => [...document.querySelectorAll('#talk li button, .nightly .replies button')].map(b => b.lastChild.textContent)),
    async until(what, f, ms = 25000) {
      log(what)
      for (const end = Date.now() + ms;;) {
        const v = await f(await g.state())
        if (v) return v
        if (Date.now() > end) { await g.shot('failed'); assert.fail(`${what}：没等到 ${JSON.stringify(await g.state())} ${await g.said()}`) }
        await page.waitForTimeout(80)
      }
    },
    shot: name => page.screenshot({ path: `previews/days-${name}.jpg`, type: 'jpeg', quality: 88 }),
    close: () => context.close(),
  }
  return g
}

async function daytime() {
  const g = await play('seed=5'), { log } = g
  await g.wait(4500)
  await g.shot('start')
  const about = { cat: '街角那只猫又来了', dinner: '对了，晚饭想吃什么' }
  // 二つの話は、こちらが何もしなくても必ず来る。片方は戸を閉めて、片方は開けて
  await g.look(.2, -.95, await g.face())
  for (let n = 0; n < 2; n++) {
    await g.run(() => { app.night.tools.haste = 5 })
    const kind = await g.until('她来问', async () => { const t = await g.said(); return Object.keys(about).find(k => t.includes(about[k])) }, 70000)
    await g.run(() => { app.night.tools.haste = 1 })
    // 说出口以后不会自己收回去
    await g.wait(1500)
    assert.equal((await g.options()).length, 3)
    await g.shot('ask-' + kind)
    await g.press('Digit' + (n + 2), 700)
    const e = (await g.state()).events.find(e => e.kind === kind)
    assert.equal(e.value, n + 1)
    assert.ok(e.here)
    log(kind + (e.heard ? ' 开着门' : ' 关着门'))
    if (n === 0) {
      // 飲み物を渡す。二度目は数えない
      await g.until('空下来', async () => g.run(() => app.her.reading && !app.life.now && !app.her.line), 110000)
      const her = await g.face()
      for (const [i, gift] of [[0, '汽水'], [1, '橘子']]) {
        await g.aim(her[0] - 1.2, her[2] + .5, her, '和妹妹说话')
        await g.press('e')
        await g.press('Digit1', 600)
        const list = await g.options()
        await g.press('Digit' + (list.indexOf(gift) + 1), 600)
        await g.until('说完', async () => g.run(() => !app.her.line && !app.chat.on))
        const d = (await g.state()).events.find(e => e.kind === 'drink')
        assert.equal(d.value, 0)
        assert.deepEqual(d.later, i ? [2] : [])
      }
      // 相機。屋内で撮る
      await g.run(() => app.own.carry())
      await g.look(her[0] - 1.3, her[2] + .4, her)
      await g.wait(400)
      await g.press('e', 700)
      await g.run(() => app.own.carry())
      assert.equal((await g.state()).events.find(e => e.kind === 'photo')?.value, 0)
      // 戸を開けたまま唱片を鳴らすと、廊下に聞こえる
      await g.run(() => { app.target.entry = 1 })
      await g.wait(900)
      await g.run(() => app.sound.play())
      await g.wait(300)
      const song = (await g.state()).events.find(e => e.kind === 'song')
      assert.ok(song.heard && song.here)
      await g.run(() => app.sound.pause())
      await g.look(.2, -.95, her)
    }
  }
  const s = await g.state(), pair = s.events.filter(e => about[e.kind])
  assert.deepEqual(pair.map(e => e.heard).sort(), [false, true], '一件关着门说，一件开着门说')
  // 403 の前で、さっきの言葉が返ってくる
  await g.until('她办完事', async () => g.run(() => !app.life.now), 110000)
  // 之后不再安排新的事，免得她又说了别的话
  await g.run(() => { app.night.tools.acts.length = 0 })
  await g.run(() => { app.target.entry = 1; app.her.speak('leave') })
  await g.until('说完', async () => g.run(() => !app.her.line))
  const before = await g.run(() => app.night.noise?.heard.length ?? app.night.tools.noise.heard.length)
  await g.look(-3.9, 3.4, [-3.26, 1.4, 4])
  await g.until('403 里的声音', s => s.echoed)
  assert.equal(await g.run(n => app.night.tools.noise.heard[n], before), 'leave')
  // 信箱
  if (!(await g.state()).events.some(e => e.kind === 'mail')) {
    await g.run(() => { app.post.state = 'hand' })
    await g.until('记下信', s => s.events.some(e => e.kind === 'mail' && !e.here && e.heard))
  }
  await g.shot('hall')
  await g.close()
}

// 決まった出来事を入れて、夜から始める。猫の名前だけが、二人しか知らないこと
async function dark(query, quick = true) {
  const g = await play(query)
  await g.run(quick => {
    const { book } = app.night.tools
    book.add('cat', 0, { here: true, heard: false })
    book.add('dinner', 1, { here: true, heard: true })
    book.add('drink', 2, { here: true, heard: true })
    book.add('mail', 0, { here: false, heard: true })
    app.night.tools.dusk(quick)
  }, quick)
  return g
}
const inDoor = { inside: '问屋里的妹妹', outside: '看猫眼，问门外的妹妹' }
async function letter(g) {
  await g.until('门外有人', s => s.knocked, 90000)
  await g.until('纸塞进来', () => g.run(() => document.querySelector('.nightly .task').textContent.includes('一张纸')))
  await g.aim(-2, -.1, [-2.72, .05, -.45], '捡起门缝里的纸')
  await g.press('e')
  assert.equal(await g.page.locator('.nightly .paper li').count(), 4)
  await g.shot('rules')
  await g.press('e')
}
async function dusk() {
  const g = await dark('seed=5', false)
  await g.until('妹妹出门', () => g.run(() => app.her.place === 'hall'), 40000)
  // 夜は廊下へ出られない
  await g.run(() => app.walk.view(-2.6, -.5, Math.PI / 2, 0))
  await g.page.keyboard.down('w')
  await g.wait(900)
  await g.page.keyboard.up('w')
  assert.ok(await g.run(() => app.walk.pos.x > -3.1), '晚上不能出 402')
  await g.shot('stroll')
  await g.close()
}
async function asking() {
  const g = await dark('seed=5')
  await letter(g)
  await g.shot('inside')
  // 中の人に猫の名前を訊く
  await g.wait(800)
  const her = await g.face()
  await g.aim(her[0] - 1.3, her[2] + .3, her, inDoor.inside)
  await g.press('e')
  assert.deepEqual(await g.options(), ['我今天第一次给你拿的是什么？', '街角那只猫叫什么？', '晚饭说好吃什么？', '今天信箱里来了什么？', '没事'])
  await g.shot('questions')
  await g.press('Digit2', 900)
  let s = await g.state()
  assert.equal(s.replies.length, 1)
  assert.equal(s.replies[0].side, 'inside')
  const names = ['团子', '半夜', '店长']
  assert.ok((await g.said()).includes(names[s.replies[0].said]), await g.said())
  assert.equal(s.replies[0].said === 0, s.real === 'inside')
  await g.until('答完', s => !s.busy)
  // 外の人に訊く。猫の名前は、もう選べない
  await g.aim(-2.1, -.5, [-3.08, 1.5, -.5], inDoor.outside)
  await g.press('e', 1300)
  assert.ok((await g.state()).view)
  await g.shot('peep')
  await g.press('Digit2', 500)
  assert.equal((await g.state()).replies.length, 1, '问过的不能再问')
  await g.press('Digit3', 900)
  s = await g.state()
  assert.equal(s.replies[1].side, 'outside')
  assert.equal(s.replies[1].said, 1, '两边都知道的事，谁都答得对')
  assert.match(await g.words(), /火锅/)
  await g.until('可以再问', async s => !s.busy || (await g.options()).length > 0, 9000)
  await g.until('选项回来', async () => (await g.options()).length > 0)
  await g.press('Digit4', 900)
  s = await g.state()
  assert.equal(s.replies[2].said, s.real === 'outside' ? null : 0, '她不在场的事，真的会说不知道')
  await g.until('离开猫眼', s => !s.view, 9000)
  await g.until('问完', () => g.run(() => document.querySelector('.nightly .task').textContent.includes('问完')), 4000)
  await g.aim(-2.1, -.5, [-3.08, .82, -.5], '决定让谁留下')
  await g.press('e')
  await g.press('Digit3')
  assert.equal((await g.state()).decided, false)
  // 時間が経つと、灯りが落ち、中の人が近づく
  const far = await g.run(() => app.her.face.x)
  await g.run(() => { app.night.tools.night.hurry(150); app.walk.view(-1.9, -.9, -1.4, 0) })
  await g.wait(9000)
  await g.shot('strain')
  assert.ok(await g.run(() => app.night.tools.k.mains) < 1)
  assert.ok(await g.run(() => app.her.face.x) < far - .3, '屋里的那个要靠近')
  await g.close()
}
async function ends(only) {
  for (const kind of only ? [only] : ['right', 'wrong', 'none', 'taken']) {
    // 5 は外が本物、6 か 7 に中が本物の番がある
    const g = await dark('seed=' + (process.env.SEED ?? 5))
    g.log('—— ' + kind)
    await letter(g)
    const real = (await g.state()).real
    if (kind === 'none') await g.run(() => app.night.tools.night.hurry(236))
    else {
      const open = (real === 'outside') !== (kind === 'wrong')
      await g.aim(-2.1, -.5, [-3.08, .82, -.5], '决定让谁留下')
      await g.press('e')
      await g.press(open ? 'Digit1' : 'Digit2', 2600)
      if (kind === 'wrong') assert.match(await g.until('最后一句', async () => (await g.words()) || ''), /团子/)
      await g.shot('last-' + kind)
      if (kind !== 'wrong') {
        await g.until('开始追', s => s.foe === 'chase', 40000)
        await g.shot('chase')
        if (kind === 'right') {
          await g.run(() => { app.walk.view(-.7, 3.1, 0, 0); app.target.privy = 0 })
          await g.until('贴着门听', s => s.foe === 'listen', 40000)
          await g.page.keyboard.down('Space')
          await g.until('走开', s => s.foe !== 'listen', 12000)
          await g.page.keyboard.up('Space')
          await g.run(() => { app.night.tools.haste = 3 })
        } else await g.run(() => app.walk.view(-1.4, .1, -1.4, 0))
      }
    }
    assert.equal(await g.until('结局 ' + kind, s => s.ending, 60000), kind)
    await g.wait(3600)
    await g.shot('end-' + kind)
    const notes = await g.page.locator('#finale li').allTextContents()
    assert.equal(notes.length, 5)
    assert.ok(notes[0].includes(real === 'inside' ? '屋里' : '门外'))
    await g.close()
  }
}

const limit = setTimeout(() => { console.error('检查超时'); process.exit(1) }, 200000)
try {
  if (does('logic')) {
    await logic()
    console.log('规则：一万局通过')
  }
  if (part !== 'logic') {
    await server.listen()
    mkdirSync('previews', { recursive: true })
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--mute-audio'] })
  }
  if (does('day')) {
    await daytime()
    console.log('白天：通过')
  }
  if (does('night')) {
    await dusk()
    console.log('入夜：通过')
  }
  if (does('ask')) {
    await asking()
    console.log('晚上：通过')
  }
  if (does('ends')) {
    await ends(process.env.ONLY)
    console.log('四种结局：通过')
  }
  assert.deepEqual(errors, [])
  console.log('新玩法检查通过', Math.round((Date.now() - started) / 1000), '秒')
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

// フレーム上限を外して、場面ごとの実時間とテクスチャ容量を測る
// 例: npm run profile -- size=1920x1080 query=quality=high only=走廊
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { unlock } from './unlock.mjs'

const arg = Object.fromEntries(process.argv.slice(2).map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]))
const [width, height] = (arg.size ?? '1920x1080').split('x').map(Number)
const server = await createServer({ cacheDir: '.cache/vite-test', server: { host: '127.0.0.1', port: 5396, strictPort: true, watch: null, hmr: false } })
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--enable-gpu', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
})
const scenes = [
  ['室内 晴', 'app.target.entry = 0; app.weather.choose("clear"); app.weather.jump(); app.walk.view(-.6, .5, -1.5, -.05)'],
  ['室内 夜', 'app.target.night = app.target.lamp = 1'],
  ['厨房 关着', 'app.target.night = app.target.lamp = 0; app.walk.view(-1.35, .6, Math.PI, -.12)'],
  ['厨房 冰箱开着', 'app.target.fridge = 1'],
  ['厨房 加热中', 'app.target.fridge = 0; app.own.oven?.()', 6000],
  ['阳台 晴', 'app.target.night = app.target.lamp = 0; app.walk.view(4.1, -.2, -1.65, .16)'],
  ['阳台 雷雨', 'app.weather.choose("storm"); app.weather.jump()'],
  ['阳台 雪', 'app.weather.choose("snow"); app.weather.jump()'],
  ['阳台 鲸鱼', 'app.show.start("whale"); app.weather.jump(); app.show.seek(44)'],
  ['阳台 行星', 'app.show.stop(); app.show.start("planet"); app.weather.jump(); app.show.seek(44)'],
  ['阳台 巨影', 'app.show.stop(); app.show.start("giant"); app.weather.jump(); app.show.seek(44)'],
  ['走廊 关门', 'app.show.stop(); app.weather.choose("clear"); app.weather.jump(); app.walk.view(-3.95, 4.2, 0, -.05)'],
  ['走廊 开门', 'app.target.entry = 1; app.walk.view(-4.3, .4, -1.1, -.05)'],
  ['浴室 关门', 'app.target.entry = 0; app.target.privy = 0; app.walk.view(.5, 2.9, 2.6, -.2)'],
  ['浴室 淋浴', 'app.target.shower = app.target.tap = 1; app.wash.steam.value = .9; app.wash.soak.value = 1'],
  ['浴室 开门', 'app.target.privy = 1'],
  ['室内 看浴室', 'app.walk.view(-.4, .6, 3.1, -.05)'],
  ['隔壁 画室', 'app.target.privy = app.target.shower = app.target.tap = 0; app.walk.view(-2.6, -3.6, -1.2, -.1)'],
  ['隔壁 画室开门', 'app.target.gateA = 1'],
  ['隔壁 和室', 'app.target.gateA = 0; app.target.tv = 1; app.walk.view(-6.7, -2.6, 1.3, -.2)'],
  ['隔壁 暗房', 'app.target.tv = 0; app.target.radio = 1; app.walk.view(-6.3, 2.8, .9, -.1)'],
  ['瞬间 关房门', 'app.target.radio = 0; app.target.privy = app.target.shower = app.target.tap = 0; app.target.entry = 0; app.walk.view(-.6, .5, 1.5, -.05)', 0],
  ['瞬间 入夜', 'app.target.night = app.target.lamp = 1; app.walk.view(-.6, .5, -1.5, -.05)', 0],
  ['瞬间 变天', 'app.target.night = app.target.lamp = 0; app.weather.choose("rain")', 0],
]
setTimeout(() => browser.close().finally(() => process.exit(2)), 240000).unref()
try {
  const page = await browser.newPage({ viewport: { width, height } })
  await unlock(page)
  page.on('pageerror', e => console.log(String(e)))
  await page.addInitScript(() => {
    const made = window.made = new Map()
    const bits = f => /^bc[2-7]/.test(f) ? 8 : /^bc1|^bc4/.test(f) ? 4 : /rgba32/.test(f) ? 128 : /rgba16|rg32/.test(f) ? 64 : /^r8/.test(f) ? 8 : /rg8|r16|depth16/.test(f) ? 16 : 32
    const create = GPUDevice.prototype.createTexture, destroy = GPUTexture.prototype.destroy
    GPUDevice.prototype.createTexture = function (d) {
      const t = create.call(this, d), s = d.size, w = s.width ?? s[0], h = s.height ?? s[1] ?? 1, n = s.depthOrArrayLayers ?? s[2] ?? 1
      let bytes = 0
      for (let i = 0; i < (d.mipLevelCount ?? 1); i++) bytes += Math.max(1, w >> i) * Math.max(1, h >> i) * n * bits(d.format) / 8 * (d.sampleCount ?? 1)
      made.set(t, { key: `${w}x${h}${n > 1 ? 'x' + n : ''} ${d.format} ${d.label ?? ''}`, bytes })
      return t
    }
    GPUTexture.prototype.destroy = function () {
      made.delete(this)
      return destroy.call(this)
    }
  })
  await page.goto(`http://127.0.0.1:5396/?debug&scale=1&${arg.query ?? ''}`)
  await page.locator('body.ready').waitFor({ timeout: 90000 })
  await page.waitForTimeout(4000)
  for (const [name, code, wait = 1500] of scenes) {
    const skip = arg.only && !arg.only.split(',').some(k => name.includes(k))
    const r = await page.evaluate(async ([code, skip, wait]) => {
      new Function(code)()
      const next = () => new Promise(requestAnimationFrame)
      const settle = performance.now()
      while (performance.now() - settle < (skip ? 100 : wait)) await next()
      if (skip) return
      const list = []
      let draw = 0, tri = 0
      const rounds = []
      const start = performance.now()
      let prev = start, mark = start, from = 0
      while (prev - start < 3000) {
        await next()
        const now = performance.now()
        list.push(now - prev)
        prev = now
        if (now - mark > 500) {
          rounds.push((now - mark) / (list.length - from))
          mark = now
          from = list.length
        }
        draw = Math.max(draw, app.renderer.info.render.drawCalls)
        tri = Math.max(tri, app.renderer.info.render.triangles)
      }
      list.sort((a, b) => a - b)
      return {
        best: Math.min(...rounds), ms: list.reduce((a, b) => a + b) / list.length, mid: list[list.length >> 1], p95: list[Math.floor(list.length * .95)], top: list.at(-1), draw, tri,
      }
    }, [code, skip, wait])
    if (!r) continue
    console.log(`${name}  ${(1000 / r.ms).toFixed(0)} 帧  最好 ${r.best.toFixed(1)}ms  平均 ${r.ms.toFixed(1)}ms  中位 ${r.mid.toFixed(1)}  95% ${r.p95.toFixed(1)}  最长 ${r.top.toFixed(0)}  绘制 ${r.draw}  三角形 ${r.tri}`)
  }
  const stock = await page.evaluate(() => {
    const groups = {}
    for (const { key, bytes } of made.values()) {
      const g = groups[key] ??= { count: 0, bytes: 0 }
      g.count++
      g.bytes += bytes
    }
    return Object.entries(groups).sort((a, b) => b[1].bytes - a[1].bytes)
  })
  console.log(`贴图合计 ${(stock.reduce((a, b) => a + b[1].bytes, 0) / 2 ** 20).toFixed(0)}MB`)
  for (const [key, g] of stock.slice(0, Number(arg.top ?? 24))) console.log(`   ${(g.bytes / 2 ** 20).toFixed(1).padStart(6)}MB  ×${g.count}  ${key}`)
} finally {
  await browser.close()
  await server.close()
}

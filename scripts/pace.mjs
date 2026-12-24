// 天気・出来事ごとのフレーム時間を測る
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { unlock } from './unlock.mjs'

const port = 5394
const server = await createServer({ cacheDir: '.cache/vite-test', server: { host: '127.0.0.1', port, strictPort: true, watch: null, hmr: false } })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  await unlock(page)
  await page.goto(`http://127.0.0.1:${port}/?debug&scale=${process.argv[2] ?? 1}`)
  await page.locator('body.ready').waitFor({ timeout: 90000 })
  await page.waitForTimeout(1500)
  const run = (label, ms, act, arg) => page.evaluate(async ([ms, code, arg]) => {
    await new Promise(requestAnimationFrame)
    new Function('arg', code)(arg)
    const list = []
    let prev = performance.now()
    const end = prev + ms
    while (prev < end) {
      await new Promise(requestAnimationFrame)
      const now = performance.now()
      list.push(now - prev)
      prev = now
    }
    list.sort((a, b) => a - b)
    const avg = list.reduce((a, b) => a + b) / list.length
    return `${(1000 / avg).toFixed(0)} 帧  95%:${list[Math.floor(list.length * .95)].toFixed(0)}ms  最长:${list.at(-1).toFixed(0)}ms`
  }, [ms, act, arg]).then(r => console.log(label.padEnd(10), r))
  for (const [name, v] of [['室内', [-.6, .5, -1.5, -.05]], ['阳台', [4.1, -.2, -1.65, .16]]]) {
    await run(name + ' 晴', 3000, 'app.walk.view(...arg); app.weather.choose("clear"); app.weather.jump()', v)
    await run(name + ' 转雷雨', 9000, 'app.weather.choose("storm")')
    await run(name + ' 雷雨', 3000, '')
    await run(name + ' 雪', 3000, 'app.weather.choose("snow"); app.weather.jump()')
    for (const e of [...(process.argv[3]?.split(',') ?? ['whale', 'planet', 'giant'])]) {
      await run(`${name} ${e}`, 3500, 'app.show.start(arg); app.weather.jump(); app.show.seek(44)', e)
      await page.evaluate(() => app.show.stop())
    }
  }
  await run('走廊 关门', 3000, 'app.weather.choose("clear"); app.weather.jump(); app.target.entry = 0; app.walk.view(-3.95, 4.2, 0, -.05)')
  await run('走廊 开门', 3000, 'app.target.entry = 1; app.walk.view(-4.3, .4, -1.1, -.05)')
  await run('室内 开门', 3000, 'app.walk.view(-.6, .5, 1.5, -.05)')
} finally {
  await browser.close()
  await server.close()
}

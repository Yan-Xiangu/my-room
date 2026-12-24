// 雲や出来事を一つのページで続けて撮る。引数は JSON の配列 [{ name, stage, view, event, at, night }]
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { unlock } from './unlock.mjs'
const server = await createServer({ cacheDir: '.cache/vite-test', server: { host: '127.0.0.1', port: 5395, strictPort: true, watch: null, hmr: false } })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
await unlock(page)
const seen = new Set()
page.on('console', m => ['error', 'warning'].includes(m.type()) && seen.add(m.text().slice(0, 1200)))
page.on('pageerror', e => seen.add(String(e)))
await page.goto('http://127.0.0.1:5395/?debug&scale=1')
await page.locator('body.ready, body.failed').waitFor({ timeout: 90000 })
await page.addStyleTag({ content: '#intro,#notice,#zoom,#dot{display:none!important}' })
for (const shot of JSON.parse(process.argv[2])) {
  await page.evaluate(({ stage, view, event, at, night = 0, weather, entry = 0 }) => {
    app.show.stop()
    app.target.night = app.target.lamp = app.live.night.value = app.live.lamp.value = night
    app.walk.view(...view)
    app.target.entry = entry
    app.weather.stage(null)
    if (weather) app.weather.choose(weather)
    if (stage) app.weather.stage(stage)
    if (event) app.show.start(event)
    app.weather.jump()
    if (event) {
      app.show.seek(at)
      app.show.update(.001, app.camera.position, true)
    }
    app.weather.update(.001)
    app.clouds.whole()
    app.clouds.whole()
  }, shot)
  await page.waitForTimeout(shot.wait ?? 1500)
  await page.screenshot({ path: `previews/p-${shot.name}.jpg`, quality: 90 })
}
console.log([...seen].join('\n'))
await browser.close()
await server.close()

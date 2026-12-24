// 天気と出来事を名前・時刻・視点を指定して撮る。例: node scripts/sky.mjs rain:balcony:0 whale@40:balcony:1
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { unlock } from './unlock.mjs'

const port = 5393
const views = { window: [.2, -.2, -1.5, .06], bed: [-.6, .9, -1.35, -.02], balcony: [4.1, -.2, -1.65, .16], up: [4.1, .4, -1.6, .42], street: [4.2, .3, -.6, -.2], left: [4.2, 0, -2.3, .12], right: [4.2, .2, -.95, .12] }
const server = await createServer({ cacheDir: '.cache/vite-test', server: { host: '127.0.0.1', port, strictPort: true, watch: null, hmr: false } })
await server.listen()
await mkdir('previews', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
const errors = []
try {
  for (const shot of process.argv.slice(2)) {
    const [what, view, night = '0'] = shot.split(':'), [name, at] = what.split('@')
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    await unlock(page)
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 900)))
    await page.goto(`http://127.0.0.1:${port}/?debug&scale=1&night=${night}${at ? '' : '&weather=' + name}`)
    await page.locator('body.ready, body.failed').waitFor({ timeout: 90000 })
    await page.addStyleTag({ content: '#intro,#notice{display:none!important}' })
    await page.evaluate(([v, name, at]) => {
      app.walk.view(...v)
      if (at) {
        app.show.start(name)
        app.weather.jump()
        app.show.seek(Number(at))
        app.show.update(.001, app.camera.position, true)
        app.clouds.whole()
        app.clouds.whole()
      }
    }, [views[view], name, at])
    await page.waitForTimeout(2500)
    await page.screenshot({ path: `previews/sky-${name}${at ?? ''}-${view}-${night === '1' ? 'night' : 'dusk'}.jpg`, quality: 88 })
    await page.close()
  }
} finally {
  if (errors.length) console.error([...new Set(errors)].slice(0, 6).join('\n'))
  await browser.close()
  await server.close()
}

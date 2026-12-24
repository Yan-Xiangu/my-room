// 各視点のスクリーンショットを previews/ に保存し、エラーがあれば失敗させる
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { unlock } from './unlock.mjs'

const port = 5391
const only = process.argv[2]
const views = {
  entry: [-2.6, .3, -1.62, -.1], window: [-.6, .5, -1.5, -.05], desk: [.3, .2, -2.45, -.1], bed: [.6, .9, -.55, -.25],
  back: [2.3, -.4, 1.45, -.12], shelf: [-.2, .8, .0, -.1], kitchen: [-1.2, .2, 2.5, -.1],
  balcony: [3.7, -.4, -1.75, -.05], street: [4.2, .3, -.5, -.25], look: [4.2, .2, 1.0, -.05],
}
const server = await createServer({ cacheDir: '.cache/vite-test', server: { host: '127.0.0.1', port, strictPort: true, watch: null, hmr: false } })
await server.listen()
await mkdir('previews', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
const errors = []
try {
  for (const night of [0, 1]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    await unlock(page)
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 600)))
    await page.goto(`http://127.0.0.1:${port}/?debug&scale=1&night=${night}`)
    await page.locator('body.ready, body.failed').waitFor({ timeout: 90000 })
    if (await page.locator('body.failed').count()) throw Error([await page.locator('#status').textContent(), ...errors].join('\n'))
    await page.addStyleTag({ content: '#intro{display:none!important}' })
    for (const [name, [x, z, yaw, pitch]] of Object.entries(views)) {
      if (only && !only.split(',').includes(name)) continue
      await page.evaluate(([x, z, yaw, pitch]) => window.app.walk.view(x, z, yaw, pitch), [x, z, yaw, pitch])
      await page.waitForTimeout(1500)
      await page.screenshot({ path: `previews/${name}-${night ? 'night' : 'dusk'}.jpg`, quality: 88 })
    }
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
if (errors.length) {
  console.error([...new Set(errors)].join('\n'))
  process.exitCode = 1
}

// 任意の位置に寄って撮る: node scripts/closeup.mjs [名前,...] [scale]
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { unlock } from './unlock.mjs'

const port = 5394
const only = process.argv[2]
const views = {
  // eye, target, fov
  deskwide: [[1.3, 1.45, .75], [1.45, .85, 1.95], 50],
  keyboard: [[1.35, 1.08, 1.2], [1.3, .73, 1.65], 40],
  right: [[1.55, 1.05, 1.25], [1.98, .85, 1.95], 42],
  left: [[1.2, 1.0, 1.25], [.85, .85, 1.95], 42],
  code: [[1.05, 1.2, 1.4], [.86, 1.14, 1.88], 46],
  shelf: [[1.5, 1.6, 1.2], [1.5, 1.65, 2.2], 46],
  table: [[.25, 1.0, .45], [-.35, .35, -.35], 42],
  books: [[-.3, 1.2, -.9], [-.35, .75, -2.1], 46],
  bed: [[.9, 1.35, -.3], [1.9, .5, -1.8], 50],
  kitchen: [[-1.9, 1.35, .9], [-2.3, 1.0, 2.1], 50],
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
    await page.addStyleTag({ content: '#intro{display:none!important}' })
    for (const [name, [eye, at, fov]] of Object.entries(views)) {
      if (only && only !== 'all' && !only.split(',').includes(name)) continue
      await page.evaluate(([eye, at, fov]) => {
        const c = app.camera
        app.walk.update = () => {
          c.position.set(...eye)
          c.lookAt(...at)
          c.fov = fov
          c.updateProjectionMatrix()
        }
      }, [eye, at, fov])
      await page.waitForTimeout(1600)
      await page.screenshot({ path: `previews/close-${name}-${night ? 'night' : 'dusk'}.jpg`, quality: 90 })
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

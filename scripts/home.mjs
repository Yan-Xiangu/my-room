// 自室の仕掛けを続けて撮る: node scripts/home.mjs [名前,...]
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { unlock } from './unlock.mjs'

const only = process.argv[2]?.split(',')
// eye, target, fov, 状態
const views = {
  kitchen: [[-1.75, 1.5, .55], [-1.95, 1.05, 2.1], 64, {}],
  fridge: [[-1.35, 1.35, .72], [-1.12, 1.0, 2.1], 56, { fridge: 1 }],
  shelves: [[-1.22, 1.22, 1.05], [-1.2, 1.0, 2.1], 50, { fridge: 1 }],
  cold: [[-.9, 1.5, -.6], [-1.3, .9, 2.1], 62, { fridge: 1, night: 1, fairy: 0 }],
  sink: [[-2.5, 1.5, 1.4], [-2.72, .82, 2.0], 52, { sink: 1 }],
  stove: [[-1.95, 1.06, 1.5], [-1.8, .95, 1.97], 42, { stove: 1 }, '', 1500],
  boil: [[-1.6, 1.35, 1.2], [-1.85, 1.1, 1.97], 46, { stove: 1, ceiling: 1 }, '', 14500],
  oven: [[-1.17, 1.54, 1.28], [-1.17, 1.49, 1.85], 46, {}, 'app.own.oven()', 1000],
  heating: [[-1.12, 1.55, 1.4], [-1.15, 1.49, 1.9], 46, {}, '', 10000],
  done: [[-1.12, 1.55, 1.4], [-1.15, 1.49, 1.9], 46, {}, '', 9500],
  taking: [[-1.5, 1.55, 1.1], [-1.4, 1.35, 1.9], 60, {}, 'app.own.oven()', 900],
  served: [[-2.2, 1.3, 1.45], [-2.27, .95, 1.87], 40, { ceiling: 1 }, '', 1500],
  shelf1: [[-1.2, 1.35, 1.2], [-1.2, 1.15, 2.0], 46, { fridge: 1 }, '', 900],
  shelf2: [[-1.2, 1.05, 1.25], [-1.2, .83, 2.0], 46, { fridge: 1 }, '', 900],
  bins: [[-1.35, 1.25, 1.0], [-.87, .95, 1.5], 46, { fridge: 1 }, '', 900],
  gust: [[-1.6, 1.4, .5], [-1.2, .95, 1.8], 52, { night: 1 }, 'app.own.fridge()', 1300],
  freezer: [[-1.25, 1.54, .95], [-1.2, .42, 1.55], 46, { ceiling: 1 }, 'app.own.freezer()', 1600],
  record: [[-.3, 1.55, -1.5], [-.28, 1.2, -2.1], 46, {}, 'app.sound.play()', 2500],
  half: [[-.6, 1.5, .6], [2.9, 1.2, -.1], 66, { curtain: .5 }],
  curtain: [[-.6, 1.5, .6], [2.9, 1.2, -.1], 66, { curtain: 1 }, '', 1500],
  drawn: [[2.5, 1.5, 1.2], [-1.6, .9, -1.2], 66, { curtain: 1 }, '', 1500],
  oranges: [[.1, 1.2, .1], [-.35, .38, -.5], 48, {}, 'app.own.orange()'],
  bell: [[-3.95, 1.5, -.1], [-3.24, 1.34, .12], 50, {}, 'app.own.bell()', 500],
  finder: [[1.9, 1.5, -.9], [-.4, 1.0, -1.6], 60, {}, 'app.own.carry(); app.own.shoot()', 900],
  album: [[.05, 1.4, -1.55], [.07, 1.22, -2.1], 40, {}],
}
const server = await createServer({ cacheDir: '.cache/vite-test', server: { host: '127.0.0.1', port: 5394, strictPort: true, watch: null, hmr: false } })
await server.listen()
await mkdir('previews', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
const seen = new Set()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  await unlock(page)
  page.on('pageerror', e => seen.add(String(e)))
  page.on('console', m => ['error', 'warning'].includes(m.type()) && seen.add(m.text().slice(0, 900)))
  await page.goto('http://127.0.0.1:5394/?debug&scale=1')
  await page.locator('body.ready, body.failed').waitFor({ timeout: 90000 })
  await page.addStyleTag({ content: '#intro,#notice,#zoom,#dot,#prompt{display:none!important}' })
  for (const [name, [eye, at, fov, state, code = '', wait = 1300]] of Object.entries(views)) {
    if (only && !only.includes(name)) continue
    await page.evaluate(([eye, at, fov, state]) => {
      const c = app.camera
      app.walk.update = () => {
        c.position.set(...eye)
        c.lookAt(...at)
        c.fov = fov
        c.updateProjectionMatrix()
      }
      Object.assign(app.target, { night: 0, ceiling: 0, lamp: 0, curtain: 0, fairy: 1, fridge: 0, sink: 0, stove: 0, cool: 0, freezer: 0 }, state)
    }, [eye, at, fov, state])
    await page.waitForTimeout(1500)
    await page.evaluate(code)
    await page.waitForTimeout(wait)
    await page.screenshot({ path: `previews/home-${name}.jpg`, quality: 90 })
  }
} finally {
  if (seen.size) console.error([...seen].join('\n'))
  await browser.close()
  await server.close()
}

// 隣人の部屋を一つのページで続けて撮る: node scripts/units.mjs [名前,...]
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { unlock } from './unlock.mjs'

const only = process.argv[2]?.split(',')
// eye, target, fov, 状態
const views = {
  hall: [[-3.75, 1.54, .4], [-4.2, 1.2, -5], 66, { gateA: 1, gateW: 1 }],
  hallSouth: [[-4.2, 1.54, -.9], [-4.0, 1.25, 5], 66, { gateD: 1 }],
  a1: [[-2.6, 1.54, -3.6], [.6, 1.0, -4.8], 72, {}],
  a2: [[1.2, 1.5, -5.4], [-2.4, 1.0, -3.2], 72, {}],
  easel: [[-.95, 1.5, -3.7], [-.5, 1.12, -4.9], 52, {}],
  bench: [[-1.1, 1.5, -4.95], [-1.15, .86, -5.95], 62, {}],
  sofa: [[-.1, 1.4, -4.6], [.3, .45, -2.8], 60, {}],
  a3: [[-2.6, 1.54, -3.6], [.6, 1.0, -4.8], 72, { night: 1, gateA: 1 }],
  w1: [[-5.15, 1.54, -2.7], [-9, .75, -2.3], 70, {}],
  w2: [[-6.65, 1.5, -2.6], [-8.6, .4, -1.9], 70, {}],
  kotatsu: [[-7.1, 1.15, -1.75], [-7.75, .42, -2.5], 52, {}],
  chest: [[-7.2, 1.45, -3.3], [-7.2, .85, -4.5], 56, {}],
  key: [[-7.45, 1.35, -3.95], [-7.54, .97, -4.4], 38, {}],
  tv: [[-7.5, 1.1, -1.75], [-8.6, .6, -.7], 52, { tv: 1 }],
  w3: [[-8.6, 1.4, -3.9], [-5.4, .9, -1.2], 72, {}],
  w4: [[-6.65, 1.5, -2.6], [-8.6, .4, -1.9], 70, { night: 1, tv: 1, washitsu: 0 }],
  d0: [[-5.1, 1.54, 1.7], [-6.2, 1.1, 2.9], 70, {}],
  d1: [[-6.2, 1.54, 2.85], [-8.0, 1.0, .4], 72, { radio: 1 }],
  dishes: [[-7.45, 1.5, .9], [-7.5, .88, .1], 58, {}, 'app.next.print()', 5200],
  map: [[-6.9, 1.5, 1.75], [-8.3, 1.45, 1.75], 60, {}],
  desk: [[-7.3, 1.45, 2.35], [-7.4, .85, 3.3], 60, { radio: 1 }, '', 3000],
  log: [[-7.38, 1.2, 2.85], [-7.33, .78, 3.03], 40, {}],
  d2: [[-7.9, 1.5, 2.9], [-5.9, 1.0, .5], 72, {}],
}
const server = await createServer({ cacheDir: '.cache/vite-test', server: { host: '127.0.0.1', port: 5397, strictPort: true, watch: null, hmr: false } })
await server.listen()
await mkdir('previews', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
const seen = new Set()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  await unlock(page)
  page.on('pageerror', e => seen.add(String(e)))
  page.on('console', m => ['error', 'warning'].includes(m.type()) && seen.add(m.text().slice(0, 900)))
  await page.goto('http://127.0.0.1:5397/?debug&scale=1')
  await page.locator('body.ready, body.failed').waitFor({ timeout: 90000 })
  const t = Date.now()
  await page.waitForFunction(() => app.prepared, null, { timeout: 120000 })
  console.log('后台准备', Date.now() - t, 'ms')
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
      Object.assign(app.target, { night: 0, lamp: 0, entry: 0, gateA: 0, gateW: 0, gateD: 0, atelier: 1, washitsu: 1, darkroom: 1, tv: 0, radio: 0 }, state)
    }, [eye, at, fov, state])
    await page.waitForTimeout(1500)
    await page.evaluate(code)
    await page.waitForTimeout(wait)
    await page.screenshot({ path: `previews/unit-${name}.jpg`, quality: 90 })
  }
} finally {
  if (seen.size) console.error([...seen].join('\n'))
  await browser.close()
  await server.close()
}

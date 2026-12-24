// 浴室を一つのページで続けて撮る: node scripts/bath.mjs [名前,...]
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { unlock } from './unlock.mjs'

const only = process.argv[2]?.split(',')
// eye, target, fov, 状態
const views = {
  enter: [[-.3, 1.54, 2.0], [-.28, 1.2, 4.0], 66, { privy: 1 }],
  door: [[.4, 1.5, -.6], [-.2, 1.1, 2.3], 62, { privy: 1 }],
  shut: [[.1, 1.5, .2], [-.1, 1.15, 2.3], 62, {}],
  wide: [[.95, 1.6, 2.55], [-1.0, .85, 3.9], 72, {}],
  sink: [[-.25, 1.5, 3.2], [-.25, .98, 4.0], 56, { tap: 1 }],
  bowl: [[-.02, 1.3, 3.52], [-.26, .88, 3.94], 40, { tap: 1 }],
  mirror: [[-.1, 1.54, 3.0], [-.3, 1.5, 4.0], 60, {}],
  toilet: [[.2, 1.35, 2.75], [.68, .55, 3.95], 56, {}],
  flush: [[.55, 1.3, 3.1], [.64, .4, 3.75], 50, { lid: 1 }, 'app.water.flush()', 2600],
  paper: [[.5, 1.1, 3.1], [1.08, .82, 3.52], 46, { lid: 1 }],
  shower: [[-.62, 1.5, 2.62], [-1.25, 1.0, 3.85], 66, { stall: 1 }],
  running: [[-.62, 1.5, 2.62], [-1.25, 1.0, 3.85], 66, { stall: 1, shower: 1 }, 'app.wash.steam.value = .35; app.wash.soak.value = 1', 1500],
  misty: [[.5, 1.54, 2.75], [-.7, 1.2, 4.0], 66, { shower: 1 }, 'app.wash.steam.value = .9; app.wash.soak.value = 1; app.water.wipe()', 2600],
  tub: [[-1.05, 1.5, 2.75], [-1.95, .45, 3.55], 60, { stall: 1 }],
  soak: [[-1.95, .82, 2.82], [-1.5, .62, 4.0], 64, { stall: 1 }, 'app.wash.level.value = .999; app.wash.steam.value = .3'],
  fill: [[-1.2, 1.35, 3.1], [-1.93, .45, 3.8], 50, { stall: 1 }, 'app.wash.level.value = .35; app.water.turn()', 1600],
  north: [[-.1, 1.5, 3.7], [.45, 1.0, 2.4], 66, {}],
  dark: [[.95, 1.6, 2.55], [-1.0, .85, 3.9], 72, { bath: 0, privy: 1 }],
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
      Object.assign(app.target, { privy: 0, stall: 0, lid: 0, tap: 0, shower: 0, bath: 1 }, state)
      for (const k of ['steam', 'soak', 'level']) app.wash[k].value = 0
    }, [eye, at, fov, state])
    await page.waitForTimeout(1500)
    await page.evaluate(code)
    await page.waitForTimeout(wait)
    await page.screenshot({ path: `previews/bath-${name}.jpg`, quality: 90 })
  }
} finally {
  if (seen.size) console.error([...seen].join('\n'))
  await browser.close()
  await server.close()
}

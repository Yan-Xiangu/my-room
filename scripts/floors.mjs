// エレベーターと 1〜3 階を一つのページで続けて撮る: node scripts/floors.mjs [名前,...]
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { unlock } from './unlock.mjs'

const only = process.argv[2]?.split(',')
// eye, target, fov, 階, 撮る前に実行するコード, 待ち時間
const dark = 'app.target.night = 1; app.live.night.value = 1'
const wet = 'app.weather.choose("rain"); app.weather.jump()'
const views = {
  cabPanel: [[-3.92, 1.5, 5.95], [-3.5, 1.08, 5.42], 56, 4],
  cabBack: [[-3.85, 1.54, 5.25], [-4.5, 1.2, 6.42], 72, 4],
  cabCeiling: [[-3.9, 1.4, 5.4], [-4.55, 2.28, 6.3], 70, 4],
  cabDoor: [[-4.09, 1.54, 6.25], [-4.09, .9, 5.0], 66, 4],
  landing: [[-3.95, 1.54, 3.1], [-4.05, 1.5, 5], 62, 4, 'app.lift.spots[0].use()', 6500],
  lobby: [[-3.99, 1.54, 4.3], [-3.99, 1.2, -5], 70, 1],
  entrance: [[-4.1, 1.54, -2.6], [-3.99, 1.2, -5], 70, 1],
  mail: [[-4.45, 1.54, -.3], [-3.24, 1.15, -.5], 64, 1],
  lockers: [[-4.55, 1.54, 2.4], [-3.24, 1.1, 4.0], 66, 1],
  office: [[-4.55, 1.54, -2.2], [-3.24, 1.25, -3.7], 66, 1],
  board1: [[-3.55, 1.54, -.2], [-4.74, 1.55, -.2], 52, 1],
  floor2: [[-3.99, 1.54, 4.4], [-3.99, 1.0, -5], 70, 2],
  kids: [[-3.95, 1.54, -2.1], [-4.15, .5, -4.6], 70, 2],
  board2: [[-3.55, 1.54, -.2], [-4.74, 1.55, -.2], 52, 2],
  floor3: [[-3.99, 1.54, 4.4], [-3.99, 1.0, -5], 70, 3],
  plants: [[-3.9, 1.54, -2.1], [-4.25, .6, -4.7], 70, 3],
  rods: [[-3.55, 1.54, 2.1], [-4.7, .8, 3.5], 66, 3],
  board3: [[-3.55, 1.54, -.2], [-4.74, 1.55, -.2], 52, 3],
  mark: [[-3.95, 1.54, 3.7], [-3.4, 1.55, 5], 58, 3],
  entranceNight: [[-4.1, 1.54, -2.6], [-3.99, 1.2, -5], 70, 1, dark],
  entranceRain: [[-3.99, 1.4, -3.9], [-3.99, 1.1, -5], 60, 1, wet],
  windowRain: [[-3.99, 1.54, -3.6], [-3.99, 1.4, -5], 60, 4, wet],
  windowNight: [[-3.99, 1.54, -3.6], [-3.99, 1.4, -5], 60, 3, dark],
  gaps2: [[-3.99, .9, 3.2], [-3.99, .05, -2.6], 76, 2, dark],
  gaps3: [[-3.99, .9, 3.2], [-3.99, .05, -2.6], 76, 3, dark],
  roof: [[3.9, 5.0, 6.5], [-4, 2.9, -4], 70, 5],
  roofDoor: [[-4.6, 4.45, -.6], [-5, 3.9, 3.3], 66, 5],
  roofLaundry: [[1.4, 4.4, -.9], [1.5, 3.9, -4.6], 66, 5],
  roofCorner: [[-6.2, 4.3, -2.6], [-8.3, 3.2, -5.4], 66, 5],
  roofBench: [[1.6, 4.45, 3.2], [4.2, 3.5, 1.6], 66, 5],
  roofSeat: [[3.56, 4.07, 1.8], [30, 1.2, 1.8], 66, 5],
  roofEast: [[3.6, 4.49, .4], [40, -3, -2], 66, 5],
  roofWest: [[-7.9, 4.49, .4], [-60, 2, -4], 66, 5],
  roofNight: [[3.9, 5.0, 6.5], [-4, 2.9, -4], 70, 5, dark],
  roofRain: [[-8.6, 4.7, 6.3], [1.5, 3.2, -3.5], 70, 5, wet, 4000],
  roofSnow: [[-8.6, 4.7, 6.3], [1.5, 3.2, -3.5], 70, 5, 'app.weather.choose("snow"); app.weather.jump()', 4000],
}
const server = await createServer({ cacheDir: '.cache/vite-test', server: { host: '127.0.0.1', port: 5398, strictPort: true, watch: null, hmr: false } })
await server.listen()
await mkdir('previews', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
const seen = new Set()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  await unlock(page)
  page.on('pageerror', e => seen.add(String(e)))
  page.on('console', m => ['error', 'warning'].includes(m.type()) && seen.add(m.text().slice(0, 900)))
  await page.goto('http://127.0.0.1:5398/?debug&scale=1')
  await page.locator('body.ready, body.failed').waitFor({ timeout: 90000 })
  await page.waitForFunction(() => app.prepared, null, { timeout: 120000 })
  await page.addStyleTag({ content: '#intro,#notice,#zoom,#dot,#prompt{display:none!important}' })
  await page.evaluate(() => { app.show.auto = app.life.auto = false })
  for (const [name, [eye, at, fov, floor, code = '', wait = 1300]] of Object.entries(views)) {
    if (only && !only.includes(name)) continue
    await page.evaluate(([eye, at, fov, floor]) => {
      const c = app.camera
      app.walk.update = () => {
        c.position.set(...eye)
        c.lookAt(...at)
        c.fov = fov
        c.updateProjectionMatrix()
      }
      if (app.storey.floor !== floor) app.relay(floor)
    }, [eye, at, fov, floor])
    await page.evaluate(() => {
      app.target.night = 0
      app.live.night.value = 0
      app.weather.choose('clear')
      app.weather.jump()
    })
    await page.waitForTimeout(1500)
    await page.evaluate(code)
    await page.waitForTimeout(wait)
    await page.screenshot({ path: `previews/floor-${name}.jpg`, quality: 88 })
  }
} finally {
  if (seen.size) console.error([...seen].join('\n'))
  await browser.close()
  await server.close()
}

// 起動にかかる時間、ダウンロード量、メモリ、初めて各階へ行った時の引っかかりを測る
// 本番ビルドで測る: node scripts/budget.mjs [runs=3]
// 結果は previews/budget.json にも書き出すので、細部を足した前後で比べられる
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'
import { writeFile, mkdir } from 'node:fs/promises'
import { unlock } from './unlock.mjs'

const runs = Number(process.argv[2] ?? 3)
await build({ logLevel: 'warn' })
const server = await preview({ preview: { host: '127.0.0.1', port: 5397, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
const MB = b => (b / 1048576).toFixed(1)
const median = list => [...list].sort((a, b) => a - b)[list.length >> 1]

// GPU の確保と、2D キャンバスに描いた画素を時刻付きで記録する
function hooks() {
  const log = window.budget = { textures: [], buffers: [], pipelines: [], canvases: [] }
  const bits = f => /^bc[2-7]/.test(f) ? 8 : /^bc1|^bc4/.test(f) ? 4 : /rgba32/.test(f) ? 128 : /rgba16|rg32/.test(f) ? 64 : /^r8/.test(f) ? 8 : /rg8|r16|depth16/.test(f) ? 16 : 32
  const alive = new Map()
  const { createTexture, createBuffer, createRenderPipeline, createRenderPipelineAsync, createComputePipeline, createComputePipelineAsync } = GPUDevice.prototype
  GPUDevice.prototype.createTexture = function (d) {
    const t = createTexture.call(this, d), s = d.size, w = s.width ?? s[0], h = s.height ?? s[1] ?? 1, n = s.depthOrArrayLayers ?? s[2] ?? 1
    let bytes = 0
    for (let i = 0; i < (d.mipLevelCount ?? 1); i++) bytes += Math.max(1, w >> i) * Math.max(1, h >> i) * n * bits(d.format) / 8 * (d.sampleCount ?? 1)
    const entry = { t: performance.now(), bytes, gone: 0, key: `${w}x${h}${n > 1 ? 'x' + n : ''} ${d.format}${(d.mipLevelCount ?? 1) > 1 ? ' mip' : ''}${(d.sampleCount ?? 1) > 1 ? ' msaa' + d.sampleCount : ''}` }
    log.textures.push(entry)
    alive.set(t, entry)
    return t
  }
  const destroy = GPUTexture.prototype.destroy
  GPUTexture.prototype.destroy = function () {
    const e = alive.get(this)
    if (e) e.gone = performance.now()
    return destroy.call(this)
  }
  GPUDevice.prototype.createBuffer = function (d) {
    log.buffers.push({ t: performance.now(), bytes: d.size })
    return createBuffer.call(this, d)
  }
  for (const [name, f] of Object.entries({ createRenderPipeline, createRenderPipelineAsync, createComputePipeline, createComputePipelineAsync })) {
    GPUDevice.prototype[name] = function (...a) {
      log.pipelines.push({ t: performance.now() })
      return f.apply(this, a)
    }
  }
  const getContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (kind, ...a) {
    if (kind === '2d') log.canvases.push({ t: performance.now(), px: this.width * this.height })
    return getContext.call(this, kind, ...a)
  }
}

// 場面グラフから、テクスチャと形状のおおよその容量を数える。共有している物は一度だけ
function weigh(groups) {
  const seen = new Set()
  const texBytes = t => {
    if (t.mipmaps?.length && t.mipmaps[0].data) return t.mipmaps.reduce((s, m) => s + m.data.byteLength, 0)
    const i = t.image
    if (i?.data) return i.data.byteLength
    const w = i?.width ?? 0, h = i?.height ?? 0
    return w * h * 4 * (t.generateMipmaps === false ? 1 : 4 / 3)
  }
  const out = {}
  for (const [name, g] of Object.entries(groups)) {
    let tex = 0, geo = 0, meshes = 0, canvasTex = 0
    g?.traverse(o => {
      if (!o.isMesh) return
      meshes++
      const gm = o.geometry
      if (!seen.has(gm)) {
        seen.add(gm)
        for (const a of Object.values(gm.attributes)) geo += a.array.byteLength
        if (gm.index) geo += gm.index.array.byteLength
      }
      for (const m of [o.material].flat()) for (const v of [...Object.values(m), ...Object.values(m.userData ?? {})]) {
        if (!v?.isTexture || seen.has(v)) continue
        seen.add(v)
        tex += texBytes(v)
        if (v.isCanvasTexture) canvasTex++
      }
    })
    out[name] = { meshes, tex, geo, canvasTex }
  }
  return out
}

const results = []
try {
  for (let run = 0; run < runs; run++) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    await unlock(page)
    const errors = []
    page.on('pageerror', e => errors.push(String(e)))
    await page.addInitScript(hooks)
    const t0 = Date.now()
    await page.goto('http://127.0.0.1:5397/?debug&scale=1')
    await page.locator('body.ready, body.failed').waitFor({ timeout: 180000 })
    const ready = Date.now() - t0
    await page.waitForFunction(() => app.prepared, null, { timeout: 180000 })
    const prepared = Date.now() - t0
    const boot = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0]
      const measures = performance.getEntriesByType('measure').map(m => ({ name: m.name, start: m.startTime, end: m.startTime + m.duration, ms: m.duration }))
      const marks = Object.fromEntries(performance.getEntriesByType('mark').map(m => [m.name, m.startTime]))
      const files = performance.getEntriesByType('resource').map(r => ({ name: r.name.replace(location.origin, ''), wire: r.transferSize, size: r.decodedBodySize, ms: r.duration }))
      const { textures, buffers, pipelines, canvases } = window.budget
      // 計測区間ごとのキャンバスの画素数
      const inside = (list, m) => list.filter(e => e.t >= m.start && e.t <= m.end)
      const per = measures.map(m => ({ ...m, canvases: inside(canvases, m).length, px: inside(canvases, m).reduce((s, e) => s + e.px, 0) }))
      const sum = list => list.reduce((s, e) => s + e.bytes, 0)
      const at = marks['就绪']
      return {
        nav: nav.responseEnd, measures: per, marks, files,
        canvases: { count: canvases.length, px: canvases.reduce((s, e) => s + e.px, 0) },
        gpu: {
          ready: { textures: sum(textures.filter(e => e.t <= at && (!e.gone || e.gone > at))), buffers: sum(buffers.filter(e => e.t <= at)), pipelines: pipelines.filter(e => e.t <= at).length },
          prepared: { textures: sum(textures.filter(e => !e.gone)), buffers: sum(buffers), pipelines: pipelines.length },
        },
        heap: performance.memory?.usedJSHeapSize ?? 0,
        kinds: Object.entries(textures.filter(e => !e.gone).reduce((o, e) => {
          o[e.key] ??= { n: 0, bytes: 0 }
          o[e.key].n++
          o[e.key].bytes += e.bytes
          return o
        }, {})).sort((a, c) => c[1].bytes - a[1].bytes).slice(0, 14),
      }
    })
    const weights = run ? null : await page.evaluate(weigh.toString().replace(/^function weigh\(groups\)/, '(groups) =>').concat('').replace(/^/, '(') + ')(app.model ? (() => { const f = app.model.floors.groups, live = g => g.userData.live ?? g; return { 一楼: live(f[1]), 二楼: live(f[2]), 三楼: live(f[3]), 房间: app.home, 走廊和4楼: app.hall, 街道: app.city, 浴室: app.bath, ...Object.fromEntries(Object.entries(app.rooms)), 妹妹: app.her.group } })() : {})')
    // 初めて各階へ行った時の引っかかり。2 回目の 1 階と比べる
    await page.locator('#enter').click()
    await page.evaluate(() => { app.show.auto = app.life.auto = false })
    const visits = []
    for (const floor of [1, 2, 3, 4, 1]) {
      visits.push(await page.evaluate(async floor => {
        const before = { p: window.budget.pipelines.length, t: window.budget.textures.length }
        app.relay(floor)
        app.walk.view(-3.99, 4.3, Math.PI * 0 + 0, -.05)
        const gaps = []
        let last = performance.now()
        await new Promise(done => {
          const end = last + 2500
          requestAnimationFrame(function f(now) {
            gaps.push(now - last)
            last = now
            now < end ? requestAnimationFrame(f) : done()
          })
        })
        return { floor, worst: Math.max(...gaps), slow: gaps.filter(g => g > 50).length, pipelines: window.budget.pipelines.length - before.p, textures: window.budget.textures.length - before.t, draws: app.renderer.info.render.drawCalls }
      }, floor))
    }
    results.push({ ready, prepared, boot, weights, visits, errors })
    await page.close()
  }
} finally {
  await browser.close()
  await new Promise(r => server.httpServer.close(r))
}

const first = results[0], b = first.boot
await mkdir('previews', { recursive: true })
await writeFile('previews/budget.json', JSON.stringify({ when: new Date().toISOString(), results }, null, 1))

console.log(`\n== 启动（生产构建，${runs} 次取中位数）==`)
console.log('可以进屋', median(results.map(r => r.ready)), 'ms   后台准备完', median(results.map(r => r.prepared)), 'ms')
const names = [...new Set(b.measures.map(m => m.name))]
for (const name of names) {
  const ms = median(results.map(r => r.boot.measures.find(m => m.name === name)?.ms ?? 0))
  const m = b.measures.find(m => m.name === name)
  console.log(`  ${name.padEnd(12, '　')} ${ms.toFixed(0).padStart(6)} ms${m.canvases ? `   画布 ${m.canvases} 张 ${(m.px / 1e6).toFixed(1)} M 像素` : ''}`)
}
console.log('\n== 下载 ==')
const wire = b.files.reduce((s, f) => s + f.wire, 0)
console.log(`共 ${b.files.length} 个请求，传输 ${MB(wire)} MB`)
for (const f of [...b.files].sort((x, y) => y.wire - x.wire).slice(0, 8)) console.log(`  ${MB(f.wire).padStart(5)} MB  ${f.name}`)
console.log('\n== 内存 ==')
console.log(`2D 画布 ${b.canvases.count} 张，共 ${(b.canvases.px / 1e6).toFixed(1)} M 像素`)
console.log(`显存（就绪时）贴图 ${MB(b.gpu.ready.textures)} MB，缓冲 ${MB(b.gpu.ready.buffers)} MB，管线 ${b.gpu.ready.pipelines} 个`)
console.log(`显存（后台准备完）贴图 ${MB(b.gpu.prepared.textures)} MB，缓冲 ${MB(b.gpu.prepared.buffers)} MB，管线 ${b.gpu.prepared.pipelines} 个`)
console.log(`JS 堆 ${MB(b.heap)} MB`)
console.log('显存贴图最大的几类（尺寸 格式 × 数量）：')
for (const [key, k] of b.kinds) console.log(`  ${MB(k.bytes).padStart(6)} MB  ${key} × ${k.n}`)
console.log('按场景估算（贴图 / 几何体 / 网格数 / 画布贴图数）：')
for (const [name, w] of Object.entries(first.weights)) console.log(`  ${name.padEnd(6, '　')} ${MB(w.tex).padStart(6)} MB  ${MB(w.geo).padStart(6)} MB  ${String(w.meshes).padStart(5)}  ${w.canvasTex}`)
console.log('\n== 第一次去各楼层（2.5 秒内）==')
for (const v of first.visits) console.log(`  ${v.floor} 楼  最长一帧 ${v.worst.toFixed(0)} ms，超过 50ms 的帧 ${v.slow} 个，新建管线 ${v.pipelines}，新建贴图 ${v.textures}，绘制调用 ${v.draws}`)
if (results.some(r => r.errors.length)) console.log('\n页面错误：', results.flatMap(r => r.errors))

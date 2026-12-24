import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { resolve } from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'
import { constants, zstdCompressSync } from 'node:zlib'

const port = 5390
const server = await createServer({ configFile: false, cacheDir: '.cache/vite-bake', server: { host: '127.0.0.1', port, strictPort: true, watch: null, hmr: false } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
  const page = await browser.newPage({ acceptDownloads: true })
  page.on('console', m => console.log(m.text()))
  const done = new Promise((ok, fail) => {
    page.once('pageerror', fail)
    page.once('download', ok)
    page.once('crash', () => fail(new Error('烘焙页面崩溃')))
  })
  await page.goto(`http://127.0.0.1:${port}/scripts/bake.html`)
  const file = await (await done).path()
  const packed = zstdCompressSync(await readFile(file), { params: { [constants.ZSTD_c_compressionLevel]: 19, [constants.ZSTD_c_contentSizeFlag]: 1 } })
  await writeFile(resolve('public/light.bin.zst'), packed)
} finally {
  await browser?.close()
  await server.close()
}

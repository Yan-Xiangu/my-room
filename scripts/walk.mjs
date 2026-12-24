// 歩き方の計算だけを確かめる。画面は使わない。引数にフォルダーを渡すと、そこの src を測るだけで判定しない
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import * as T from 'three'

const root = process.argv[2], heard = {}
globalThis.addEventListener = (name, f) => (heard[name] ??= []).push(f)
globalThis.HTMLTextAreaElement = globalThis.HTMLInputElement = class {}
globalThis.document = { pointerLockElement: null }
globalThis.matchMedia = () => ({ matches: false })
const server = await createServer({ root: root ?? process.cwd(), configFile: false, appType: 'custom', cacheDir: '/tmp/vite-walk-' + process.pid, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } })
const { walker } = await server.ssrLoadModule('/src/walk.ts'), { obstacles } = await server.ssrLoadModule('/src/parts.ts')
const fire = (name, code, more = {}) => heard[name]?.forEach(f => f({ code, target: null, ...more }))
const camera = new T.PerspectiveCamera(60, 1.6), walk = walker({ addEventListener() {} }, camera)
const falls = []
walk.steps.push(s => falls.push({ at: t, ...s }))
let t = 0
// 60 齣で進め、目の動きと足の着いた時を控える
const go = (keys, seconds, dt = 1 / 60) => {
  keys.forEach(k => fire('keydown', k))
  const from = walk.pos.clone(), eyes = [], start = t
  falls.length = 0
  for (let i = 0; i < seconds / dt; i++) {
    t += dt
    walk.update(dt)
    eyes.push({ t, y: camera.position.y, x: camera.position.x - walk.pos.x })
  }
  const loud = walk.loud
  keys.forEach(k => fire('keyup', k))
  const dips = eyes.filter((e, i) => i && i < eyes.length - 1 && e.y <= eyes[i - 1].y && e.y < eyes[i + 1].y).map(e => e.t)
  return { far: walk.pos.distanceTo(from), loud, eyes, falls: falls.map(f => ({ ...f, at: f.at - start })), dips: dips.map(d => d - start) }
}
const rest = () => {
  const n = go([], 1.2)
  return n.falls
}
// 廊下を奥へ。何も置いていないので、当たりは自分で足す
const begin = (x = -4, z = 4.5, yaw = 0) => {
  obstacles.length = 0
  walk.view(x, z, yaw, 0)
  rest()
}
const out = {}, gaps = r => r.falls.slice(1).map((f, i) => f.at - r.falls[i].at)
for (const [name, keys] of Object.entries({ 走: ['KeyW'], 跑: ['KeyW', 'ShiftLeft'], 蹲: ['KeyW', 'KeyC'], 蹲跑: ['KeyW', 'KeyC', 'ShiftLeft'], 后退: ['KeyS'], 横走: ['KeyA'] })) {
  name === '横走' ? begin(-4, 4.5, -Math.PI / 2) : begin(-4, name === '后退' ? -4.5 : 4.5)
  const r = go(keys, 3), g = gaps(r), sync = r.falls.slice(2, -1).map(f => Math.min(...r.dips.map(d => Math.abs(d - f.at))))
  out[name] = { 米每秒: r.far / 3, 第一步: r.falls[0]?.at, 步间隔: g.reduce((a, b) => a + b, 0) / g.length, 声: r.falls[2]?.loud ?? 1, 它听到: r.loud, 脚与最低点差: Math.max(...sync), 停下后: rest().length }
}
// 壁へ押し続ける
begin(-4, -4)
go(['KeyW'], 1.5)
const wall = go(['KeyW'], 1.5)
out.顶墙 = { 它听到: wall.loud, 脚步: wall.falls.length, 晃: Math.max(...wall.eyes.map(e => e.y)) - Math.min(...wall.eyes.map(e => e.y)) }
// 物と物の隙間の隅
begin(-4, 0)
obstacles.push({ x: -4, z: -1, w: .5, d: .1 }, { x: -3.55, z: -.8, w: .1, d: .5 })
let deep = 0
fire('keydown', 'KeyW'), fire('keydown', 'KeyD')
for (let i = 0; i < 240; i++) {
  walk.update(1 / 60)
  for (const o of obstacles) deep = Math.max(deep, .2 - Math.hypot(walk.pos.x - T.MathUtils.clamp(walk.pos.x, o.x - o.w, o.x + o.w), walk.pos.y - T.MathUtils.clamp(walk.pos.y, o.z - o.d, o.z + o.d)))
}
fire('keyup', 'KeyW'), fire('keyup', 'KeyD')
out.墙角陷入 = deep
// 齣が落ちても薄い板を抜けない
begin(-4, 0)
obstacles.push({ x: -4, z: -1, w: .7, d: .01 })
go(['KeyW', 'ShiftLeft'], 2, .2)
out.卡顿时穿板 = walk.pos.y < -1
// ⌘ を押したまま離したキー
begin()
fire('keydown', 'KeyW'), fire('keydown', 'MetaLeft', { metaKey: true }), fire('keyup', 'MetaLeft')
out.按过命令键后还在走 = go([], 1).far
fire('keyup', 'KeyW')
console.log(JSON.stringify(out, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v, 1).replace(/\n {2,}/g, ' '))
if (!root) {
  const { 走, 跑, 蹲, 蹲跑, 后退, 横走, 顶墙 } = out
  assert.ok(Math.abs(走.米每秒 - 1.45) < .1 && 跑.米每秒 > 2.2, '走和跑的速度')
  assert.ok(蹲.米每秒 < 走.米每秒 * .7 && 蹲跑.米每秒 < 1, '蹲着走得慢，也跑不起来')
  assert.ok(后退.米每秒 < 横走.米每秒 && 横走.米每秒 < 走.米每秒, '后退和横走慢一些')
  assert.ok(蹲.声 < 走.声 * .4 && 跑.声 > 走.声, '脚步声的轻重')
  assert.ok(蹲.它听到 < .12 && 走.它听到 > .2, '蹲着走不会被听见')
  for (const r of [走, 跑, 蹲]) assert.ok(r.脚与最低点差 < .035, '脚落地时镜头在最低处')
  assert.ok(走.第一步 < .5 && 走.停下后 <= 1)
  assert.ok(跑.步间隔 < 走.步间隔 && 走.步间隔 < 蹲.步间隔, '步频')
  assert.ok(顶墙.它听到 < .02 && !顶墙.脚步 && 顶墙.晃 < .001, '顶着墙不算走路')
  assert.ok(out.墙角陷入 < .002 && !out.卡顿时穿板, '碰撞')
  assert.ok(out.按过命令键后还在走 < .2, '松开的键不会卡住')
  console.log('行走：通过')
}
await server.close()
process.exit(0)

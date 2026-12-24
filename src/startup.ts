import * as T from 'three'
import type { WebGPURenderer } from 'three/webgpu'

export function yieldPage() {
  return new Promise<void>(resolve => setTimeout(resolve, 0))
}

// 支度のどれか一つが返ってこなくても、入口で止まらない。遅れた分は後から届く
export const within = (seconds: number, name: string, job: Promise<unknown>) => new Promise<void>((done, failed) => {
  const late = setTimeout(() => {
    console.warn(`${name}：${seconds} 秒内没有完成，先继续`)
    done()
  }, seconds * 1000)
  job.then(() => done(), failed).finally(() => clearTimeout(late))
})

let aim: { target: any, mrt: any } | null = null
const point = (renderer: WebGPURenderer, at: typeof aim) => {
  renderer.setRenderTarget(at?.target ?? null)
  renderer.setMRT(at?.mrt ?? null)
}

// 描画を止めずに、まだ見えていない組の材質を裏で準備する
// 描画先は一つしか預かれないので、一つずつ準備する。急ぐものは列の先頭に入る
const jobs: (() => Promise<void>)[] = []
let working = false
export function compileLater(urgent: boolean, ...job: Parameters<typeof compile>) {
  return new Promise<void>((done, failed) => {
    const run = () => compile(...job).then(done, failed)
    urgent ? jobs.unshift(run) : jobs.push(run)
    void work()
  })
}
async function work() {
  if (working) return
  working = true
  for (let run; run = jobs.shift();) await run()
  working = false
}

async function compile(renderer: WebGPURenderer, group: T.Object3D, scene: T.Scene, camera: T.Camera, target: T.RenderTarget, mrt: any, dress?: () => () => void) {
  const shown = group.visible, culled: T.Object3D[] = []
  group.traverse(o => {
    if (!(o instanceof T.Mesh) || !o.frustumCulled) return
    o.frustumCulled = false
    culled.push(o)
  })
  group.visible = true
  // 普段は隠れている物も、拾い上げる間だけ出しておく
  const undress = dress?.()
  aim = { target, mrt }
  point(renderer, aim)
  const job = renderer.compileAsync(group, camera, scene)
  undress?.()
  group.visible = shown
  culled.forEach(o => o.frustumCulled = true)
  await job
  aim = null
  point(renderer, null)
}

// 準備の合間に一コマ描く。描画先は準備の側が持っているので、描く間だけ預かる
export function between(renderer: WebGPURenderer, draw: () => void) {
  if (!aim) return draw()
  point(renderer, null)
  draw()
  point(renderer, aim)
}

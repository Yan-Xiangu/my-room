import * as T from 'three'
import { MeshBasicNodeMaterial, RenderTarget, type WebGPURenderer } from 'three/webgpu'
import { clamp, float, max, mix, mx_noise_float, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl'
import { mirror } from './layout'
import { compileLater } from './startup'
import { wash } from './state'

const { x, y, z, w, h } = mirror
export const onlyMirror = 20

// 手で拭いた跡。赤は拭く順番、緑は拭き取れた量
function strokes() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = Math.round(256 * h / w)
  const ctx = c.getContext('2d')!, n = 420, H = c.height
  for (let i = 0; i < n; i++) {
    const t = i / n, sway = Math.sin(t * Math.PI * 5 - 1.2)
    const px = 128 + sway * 66, py = H * (.22 + t * .5) + Math.cos(t * 17) * 5
    const g = ctx.createRadialGradient(px, py, 0, px, py, 30)
    const red = Math.round(t * 235)
    g.addColorStop(0, `rgba(${red},255,0,.5)`)
    g.addColorStop(.7, `rgba(${red},255,0,.3)`)
    g.addColorStop(1, `rgba(${red},255,0,0)`)
    ctx.fillStyle = g
    ctx.fillRect(px - 30, py - 30, 60, 60)
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.NoColorSpace
  return map
}

// 鏡を窓に見立て、裏側へ写した視点から枠ちょうどの範囲だけを描く
export function looking(renderer: WebGPURenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
  const rt = new RenderTarget(2, 2, { type: T.HalfFloatType, samples: 4 })
  rt.texture.generateMipmaps = true
  rt.texture.minFilter = T.LinearMipmapLinearFilter
  const behind = new T.PerspectiveCamera()
  behind.coordinateSystem = renderer.coordinateSystem
  // 鏡にだけ写るもの
  behind.layers.enable(onlyMirror)
  const material = new MeshBasicNodeMaterial({ fog: false })
  const st: any = vec2((uv() as any).x.oneMinus(), (uv() as any).y.oneMinus())
  const trace: any = texture(strokes(), uv())
  const beads: any = mx_noise_float(vec3(st.mul(vec2(46, 40)), 3)), runs: any = mx_noise_float(vec3(st.x.mul(38), st.y.mul(2.2).add(wash.clock.mul(.05)), 7))
  // 湯気は上から曇り、拭いた所だけ写る。時間がたつとまた曇る
  const cleared: any = smoothstep(.05, .5, trace.g).mul(smoothstep(0, .06, (wash.wipe as any).sub(trace.r.mul(.9))))
  const mist: any = clamp((wash.steam as any).mul(1.7).sub((uv() as any).y.oneMinus().mul(.55)), 0, 1).mul(cleared.mul(.94).oneMinus()).mul(smoothstep(.34, .5, runs).mul(.6).oneMinus()).toVar()
  const sharp: any = texture(rt.texture, st).rgb
  const blurred: any = texture(rt.texture, st.add(beads.mul(.004))).level(mist.mul(4.6)).rgb
  const mean: any = texture(rt.texture, vec2(.5, .5)).level(float(8)).rgb
  const veil = mean.mul(.72).add(blurred.mul(.22)).mul(beads.mul(.06).add(1))
  const rim: any = max((uv() as any).x.sub(.5).abs().mul(2 * w).sub(w - .012), (uv() as any).y.sub(.5).abs().mul(2 * h).sub(h - .012))
  material.colorNode = vec4(mix(mix(sharp, blurred, mist.mul(3).min(1)), veil, mist.mul(.88)).mul(vec3(.9, .925, .915)).mul(smoothstep(0, .002, rim).mul(.3).add(1)), 1)
  const plane = new T.Mesh(new T.PlaneGeometry(w, h), material)
  plane.position.set(x, y, z - .0005)
  plane.rotation.y = Math.PI
  plane.updateMatrixWorld()
  plane.geometry.computeBoundingSphere()
  const frustum = new T.Frustum(), m = new T.Matrix4()
  let size = 0
  return {
    mesh: plane,
    prepare: (group: T.Object3D) => compileLater(false, renderer, group, scene, behind, rt, null),
    tune(pixels: number) {
      if (pixels === size) return
      size = pixels
      rt.setSize(pixels, Math.round(pixels * h / w))
    },
    get seen() {
      if (camera.position.z > z - .06) return false
      return frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem).intersectsObject(plane)
    },
    draw() {
      const { x: ex, y: ey, z: ez } = camera.position, near = z - ez
      behind.position.set(ex, ey, z + near)
      behind.near = near
      behind.far = 900
      behind.projectionMatrix.makePerspective(x - w / 2 - ex, x + w / 2 - ex, y + h / 2 - ey, y - h / 2 - ey, near, 900, behind.coordinateSystem)
      behind.projectionMatrixInverse.copy(behind.projectionMatrix).invert()
      behind.updateMatrixWorld()
      const back = renderer.getRenderTarget()
      plane.visible = false
      renderer.setRenderTarget(rt)
      renderer.render(scene, behind)
      renderer.setRenderTarget(back)
      plane.visible = true
    },
  }
}

// 照片、油画、テレビの人影。どれも今の部屋を実際に写したものから作る
import * as T from 'three'
import { MeshBasicNodeMaterial, RenderTarget, type WebGPURenderer } from 'three/webgpu'
import { color, normalView, normalWorld, uniform } from 'three/tsl'
import { mesh } from '../parts'
import type { Thing } from './thing'
import type { Who } from './case'

type Ctx = CanvasRenderingContext2D
const W = 480, H = 352
const sheet = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
const context = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!

// 自分の後ろ姿。上着の頭巾をかぶった人
function mannequin() {
  // 廊下の灯りの下に置く時だけ、上から少し照らす
  const lamp = uniform(0)
  // ほとんど影に沈み、窓側の縁だけが細く光る
  const shaded = (hex: number) => {
    const m = new MeshBasicNodeMaterial()
    m.colorNode = (color(hex) as any).mul((normalView as any).x.max(0).pow(5).mul(1.1).add((normalWorld as any).y.max(0).mul(.22)).add(.07).add(lamp.mul((normalWorld as any).y.mul(.5).add(.5).pow(1.6))))
    return m
  }
  const g = new T.Group(), cloth = shaded(0x090a0d), skin = shaded(0x3f322b)
  // 裾から頭巾の先まで一続きの輪郭。胴は平たく、頭は丸く、布のしわを付ける
  const line = new T.CatmullRomCurve3(([[.176, .8], [.192, .86], [.182, 1], [.186, 1.14], [.2, 1.27], [.203, 1.36], [.18, 1.415], [.125, 1.455], [.1, 1.49], [.106, 1.54], [.122, 1.6], [.122, 1.67], [.1, 1.735], [.055, 1.775], [.001, 1.785]] as const).map(([r, y]) => new T.Vector3(r, y, 0)))
  const body = new T.LatheGeometry(line.getPoints(90).map(p => new T.Vector2(Math.max(0, p.x), p.y)), 56), p = body.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), turn = Math.atan2(z, x), head = T.MathUtils.smoothstep(y, 1.42, 1.54)
    const fold = 1 + (1 - head * .6) * (.02 * Math.sin(y * 46 + 2.4 * Math.sin(turn * 2 + y * 5)) + .012 * Math.sin(turn * 7 + y * 19)), slouch = .035 * T.MathUtils.smoothstep(y, 1.1, 1.6)
    p.setXYZ(i, x * fold * T.MathUtils.lerp(1.16, .94, head), y, z * fold * T.MathUtils.lerp(.66, 1.1, head) - slouch)
  }
  body.computeVertexNormals()
  mesh(g, body, cloth, 0, 0, 0)
  mesh(g, new T.SphereGeometry(.085, 20, 16), skin, 0, 1.6, -.075)
  for (const s of [-1, 1]) {
    const tube = (points: [number, number, number][], r: number) => mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x * s, y, z))), 30, r, 14), cloth, 0, 0, 0)
    // 肩から袖口、ポケットへ
    tube([[.15, 1.385, 0], [.215, 1.33, .005], [.25, 1.18, .015], [.262, 1.02, .01], [.235, .9, -.06], [.19, .87, -.1]], .057)
    tube([[.09, .86, 0], [.1, .5, 0], [.105, .06, .01]], .078)
  }
  g.visible = false
  return Object.assign(g, { lamp })
}

export function prints(renderer: WebGPURenderer, scene: T.Scene, it: Thing) {
  const rt = new RenderTarget(W, H, { type: T.HalfFloatType, samples: 4 }), lens = new T.PerspectiveCamera(58, W / H, .05, 60)
  lens.coordinateSystem = renderer.coordinateSystem
  const you = mannequin(), stage = new T.Scene()
  stage.background = new T.Color(0)
  scene.add(you)

  // いま見えている組をそのまま別の所から撮る。明るさは写真らしく揃える
  async function develop(shot: () => void, from: T.Scene, lift = .3) {
    const back = renderer.getRenderTarget(), mrt = renderer.getMRT()
    renderer.setMRT(null)
    renderer.setRenderTarget(rt)
    shot()
    renderer.render(from, lens)
    renderer.setRenderTarget(back)
    renderer.setMRT(mrt)
    const raw = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, W, H) as unknown as Uint16Array | Float32Array
    const read = raw instanceof Uint16Array ? (i: number) => T.DataUtils.fromHalfFloat(raw[i]) : (i: number) => raw[i]
    const light = new Float32Array(W * H * 3)
    let mean = 0
    for (let i = 0; i < W * H; i++) {
      for (let c = 0; c < 3; c++) light[i * 3 + c] = Math.max(0, read(i * 4 + c) || 0)
      mean += Math.min(1.5, light[i * 3 + 1])
    }
    const gain = lift < 0 ? 1 : lift / (mean / (W * H) + .002), out = sheet(W, H), c = context(out), img = c.createImageData(W, H)
    for (let i = 0; i < W * H; i++) {
      for (let k = 0; k < 3; k++) {
        const v = light[i * 3 + k] * gain
        img.data[i * 4 + k] = 255 * (v / (v + .62) * 1.32) ** (1 / 2.2)
      }
      img.data[i * 4 + 3] = 255
    }
    c.putImageData(img, 0, 0)
    return out
  }
  const aim = (eye: T.Vector3, at: T.Vector3, fov: number) => {
    lens.position.copy(eye)
    lens.lookAt(at)
    lens.fov = fov
    lens.updateProjectionMatrix()
    lens.updateMatrixWorld()
  }
  const place = (x: number, z: number, yaw: number) => {
    you.position.set(x, 0, z)
    you.rotation.y = yaw
    you.visible = true
  }

  // 白黒の印画紙に焼く。粒子を乗せ、縁を焼き込む
  function burn(source: CanvasImageSource, w = 944, h = 688, smear: { x: number, y: number, r: number } | null = null) {
    const out = sheet(w, h), c = context(out)
    c.filter = 'grayscale(1) contrast(1.35) brightness(1.08)'
    c.drawImage(source, 0, 0, w, h)
    c.filter = 'none'
    if (smear) {
      // 顔のあった所だけ、長く露光したように流れる
      const { x, y, r } = smear, face = sheet(Math.ceil(r * 4), Math.ceil(r * 4)), f = context(face), px = x * w, py = y * h
      for (let i = 0; i < 26; i++) {
        const t = i / 25 - .5
        f.globalAlpha = 1 / (i + 1)
        f.drawImage(out, px - r * 2, py - r * 2, r * 4, r * 4, Math.sin(t * 7) * r * .5, t * r * 1.5, r * 4, r * 4)
      }
      f.globalAlpha = 1
      f.globalCompositeOperation = 'destination-in'
      const g = f.createRadialGradient(r * 2, r * 2, r * .75, r * 2, r * 2, r * 1.5)
      g.addColorStop(0, '#000')
      g.addColorStop(1, '#0000')
      f.fillStyle = g
      f.fillRect(0, 0, r * 4, r * 4)
      c.drawImage(face, px - r * 2, py - r * 2)
      // 目と口のあった所は、穴のように暗い
      c.filter = `blur(${r * .16}px)`
      c.fillStyle = '#060606e8'
      for (const [dx, dy, a, b] of [[-.3, -.08, .15, .26], [.3, -.12, .14, .3], [.02, .52, .2, .44]]) {
        c.beginPath()
        c.ellipse(px + dx * r, py + dy * r, a * r, b * r, 0, 0, 7)
        c.fill()
      }
      c.filter = 'none'
    }
    const img = c.getImageData(0, 0, w, h)
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - .5) * 34, x = (i / 4 % w) / w - .5, y = Math.floor(i / 4 / w) / h - .5, edge = 1 - Math.min(1, (x * x + y * y) * 1.25)
      for (let k = 0; k < 3; k++) img.data[i + k] = (img.data[i + k] + n) * edge
    }
    c.putImageData(img, 0, 0)
    return out
  }

  // 写したものの色を拾って、筆で描き直す
  function brush(under: HTMLCanvasElement, to: Ctx, size: number) {
    const px = context(under).getImageData(0, 0, W, H).data
    to.setTransform(1, 0, 0, 1, 0, 0)
    to.drawImage(under, 0, 0, size, size)
    to.lineCap = 'round'
    for (const [count, wide, long] of [[900, .026, .06], [3600, .0095, .03], [9000, .0042, .014], [9000, .0024, .008]]) for (let k = 0; k < count; k++) {
      const x = Math.random(), y = Math.random(), at = (Math.floor(y * H) * W + Math.floor(x * W)) * 4, tone = 1 + (Math.random() - .5) * .22
      const turn = Math.sin(x * 6) * .7 + Math.cos(y * 8) * .6 + (Math.random() - .5) * .6, dx = Math.cos(turn) * long / 2, dy = Math.sin(turn) * long / 2
      to.strokeStyle = `rgba(${px[at] * tone},${px[at + 1] * tone},${px[at + 2] * tone},.8)`
      to.lineWidth = wide * size * (.6 + Math.random() * .5)
      to.beginPath()
      to.moveTo((x - dx) * size, (y - dy) * size)
      to.lineTo((x + dx) * size, (y + dy) * size)
      to.stroke()
    }
  }

  return {
    you, lens, burn, brush, place,
    // 今の構えで写真のどこに写るか。枠の外や背後なら null
    project(p: T.Vector3) {
      const s = p.clone().project(lens)
      return s.z < 1 && Math.abs(s.x) < .82 && Math.abs(s.y) < .82 ? { x: s.x * .5 + .5, y: .5 - s.y * .5 } : null
    },
    aim,
    // lens を構えて撮る。set で人の立ち位置を決め、写し終えたら元に戻す
    shoot(eye: T.Vector3, at: T.Vector3, fov: number, set: () => () => void, lift?: number) {
      return develop(() => {
        aim(eye, at, fov)
        const undo = set()
        queueMicrotask(() => {
          undo()
          you.visible = false
        })
      }, scene, lift)
    },
    // テレビに映る人影。白抜きにして、少しぼかす
    async shade(who: Who, to: Ctx, w: number, h: number) {
      const home = it.group.parent!, was = it.at.clone()
      const shot = await develop(() => {
        stage.add(it.group)
        it.at.set(0, 0, 0)
        it.facing = Math.PI
        it.wear(who, .35)
        it.pose('stand', true)
        it.look(null, .5)
        it.light({ x: 9, y: 9, z: 9 }, null, { x: 0, y: 0, z: 0 })
        it.update(0, false, true)
        it.group.visible = true
        aim(new T.Vector3(0, .98, 2.9), new T.Vector3(0, .93, 0), 34)
        queueMicrotask(() => {
          home.add(it.group)
          it.at.copy(was)
          it.group.visible = false
        })
      }, stage, -1)
      to.setTransform(1, 0, 0, 1, 0, 0)
      to.fillStyle = '#000'
      to.fillRect(0, 0, w, h)
      to.filter = 'blur(2px) brightness(3) grayscale(1)'
      to.drawImage(shot, 0, 0, w, h)
      to.filter = 'none'
    },
  }
}
export type Prints = ReturnType<typeof prints>

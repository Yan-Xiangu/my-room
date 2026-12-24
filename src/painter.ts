import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { acting, type Line } from './acting'
import { batch } from './batch'
import { faceKeys, looks, skeleton, type Feel } from './figure'
import { where } from './layout'
import { ball, block, mesh, paint, random, rod } from './parts'
import voices from './painter-voice.json'
import type { Sound } from './sound'
import { springs } from './springs'

const { damp, clamp, lerp, smoothstep } = T.MathUtils
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const wrap = (a: number) => T.MathUtils.euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI

export const loadPainter = (): Promise<GLTF> => new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}painter.glb`)

// 腰の高さと足首の高さは、靴を履いた姿に合わせてある
const height = .872, ankle = .118
// 画布からの距離と、画布の中心から左へずれて立つ幅
const gap = .56, aside = .2
const hues = [0xb5342a, 0x27508c, 0xe2b035, 0x3d7a4d, 0x7a3f7d, 0xe98a3a, 0xf0ece0, 0x58a0a8]
// 右手の座標で見た、筆をつまむ所と穂先の向き
const pinch = V(.098, -.034, -.03), slant = V(.8, -.5, .06).normalize(), reachOut = .165
const nib = pinch.clone().addScaledVector(slant, reachOut)

function brush() {
  const g = new T.Group(), p = (d: number) => slant.clone().multiplyScalar(d).add(pinch).toArray()
  rod(g, paint(0x9c5a2c, .35, 0), ...p(-.13), ...p(.115), .0036, 12)
  rod(g, paint(0xc8c4b8, .25, .9), ...p(.105), ...p(.138), .0046, 12)
  const out = batch(g), up = new T.Vector3(0, 1, 0)
  // 穂は含ませた絵の具の色に変わるので、ほかと合わせずに自分の材質を持つ
  const hair = mesh(out, new T.CylinderGeometry(.0014, .0044, reachOut - .136, 12), new T.MeshStandardMaterial({ color: 0x33241c, roughness: .42, metalness: 0 }), ...p((reachOut + .136) / 2))
  hair.quaternion.setFromUnitVectors(up, slant)
  return { group: out, hair }
}

// 置いたばかりの筆触。画布の上に薄く重なり、乾くにつれて絵に馴染んで消える
const most = 32, wet = 7, dry = 30
function strokes(surface: T.Matrix4) {
  const w = 128, h = 32, data = new Uint8Array(w * h * 4).fill(255), rand = random(401)
  for (let y = 0; y < h; y++) {
    const side = 1 - Math.abs(y / (h - 1) * 2 - 1), hair = .55 + rand() * .45, from = rand() * .1, to = 1 - rand() * .22
    for (let x = 0; x < w; x++) data[(y * w + x) * 4 + 3] = 255 * hair * smoothstep(side, 0, .3) * smoothstep(x / w, from, from + .05) * (1 - smoothstep(x / w, to - .12, to))
  }
  const map = new T.DataTexture(data, w, h)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const g = new T.BufferGeometry(), pos = new T.BufferAttribute(new Float32Array(most * 12), 3), tint = new T.BufferAttribute(new Float32Array(most * 16), 4), index: number[] = [], uv: number[] = [], flat: number[] = []
  for (let i = 0; i < most; i++) {
    index.push(...[0, 1, 2, 2, 1, 3].map(k => i * 4 + k))
    uv.push(0, 0, 1, 0, 0, 1, 1, 1)
    for (let k = 0; k < 4; k++) flat.push(0, 0, 1)
  }
  for (const a of [pos, tint]) a.setUsage(T.DynamicDrawUsage)
  g.setIndex(index).setAttribute('position', pos).setAttribute('color', tint).setAttribute('uv', new T.Float32BufferAttribute(uv, 2)).setAttribute('normal', new T.Float32BufferAttribute(flat, 3))
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, roughness: .34, metalness: 0 }))
  m.matrixAutoUpdate = false
  m.matrix.copy(surface)
  m.frustumCulled = false
  m.receiveShadow = true
  m.renderOrder = 1
  const list = Array.from({ length: most }, () => ({ age: dry, x: 0, y: 0, wide: 0 }))
  let last = 0
  return {
    mesh: m, list,
    begin(x: number, y: number, color: T.Color) {
      last = (last + 1) % most
      Object.assign(list[last], { age: 0, x, y, wide: .0065 + Math.random() * .004 })
      for (let k = 0; k < 4; k++) tint.setXYZ(last * 4 + k, color.r, color.g, color.b)
      this.extend(x + .001, y)
    },
    extend(x: number, y: number) {
      const s = list[last], dx = x - s.x, dy = y - s.y, long = Math.hypot(dx, dy) || 1, wide = Math.min(s.wide, long * .16), nx = -dy / long * wide, ny = dx / long * wide, z = .0008 + last * 1e-5
      pos.setXYZ(last * 4, s.x - nx, s.y - ny, z).setXYZ(last * 4 + 1, x - nx, y - ny, z).setXYZ(last * 4 + 2, s.x + nx, s.y + ny, z).setXYZ(last * 4 + 3, x + nx, y + ny, z)
      pos.needsUpdate = true
    },
    clear() {
      for (const s of list) s.age = Math.max(s.age, dry - .01)
    },
    update(dt: number) {
      list.forEach((s, i) => {
        if (s.age >= dry) return
        s.age += dt
        const a = .92 * (1 - smoothstep(s.age, wet, dry))
        for (let k = 0; k < 4; k++) tint.setW(i * 4 + k, a)
        tint.needsUpdate = true
      })
    },
  }
}

// 絵を粗く縮めて、画布の上の点の色を引けるようにする
const grain = 48
function swatch(art: T.Object3D) {
  let image: CanvasImageSource | undefined
  art.traverse(o => { if (o instanceof T.Mesh) image ??= (o.material as T.MeshStandardMaterial).map?.image as CanvasImageSource })
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  c.canvas.width = c.canvas.height = grain
  c.imageSmoothingQuality = 'high'
  if (image) c.drawImage(image, 0, 0, grain, grain)
  const { data } = c.getImageData(0, 0, grain, grain), cell = (v: number) => clamp(Math.floor(v * grain), 0, grain - 1)
  return (x: number, y: number, to: T.Color) => {
    const k = (cell(.5 - y / .99) * grain + cell(x / 1.05 + .5)) * 4
    return to.setRGB(data[k] / 255, data[k + 1] / 255, data[k + 2] / 255, T.SRGBColorSpace)
  }
}

// 左手に載せる調色板。手のひらは初期姿勢で下を向くので、裏返して横向きに付ける
const board = new T.Matrix4().makeRotationFromEuler(new T.Euler(Math.PI, Math.PI / 2, 0, 'YXZ')).setPosition(-.145, -.034, -.02)
const wellAt = (i: number) => 2 + i * .54
function palette() {
  const g = new T.Group(), shape = new T.Shape()
  shape.absellipse(0, 0, .15, .108, 0, Math.PI * 2, false, 0)
  shape.holes.push(new T.Path().absellipse(.03, .072, .02, .016, 0, Math.PI * 2, true, 0))
  mesh(g, new T.ExtrudeGeometry(shape, { depth: .005, bevelEnabled: false, curveSegments: 40 }), paint(0x8a6238, .4, 0), 0, 0, 0, -Math.PI / 2)
  hues.forEach((c, i) => {
    const a = wellAt(i)
    ball(g, paint(c, .25, 0), Math.cos(a) * .108, .006, -Math.sin(a) * .073, .013, .005, .011)
  })
  const out = batch(g)
  board.decompose(out.position, out.quaternion, out.scale)
  return out
}

// 台詞ごとの録音の長さと口の形
const feelAt = (id: Line, t: number): Feel => {
  const f = acting[id].feel
  return typeof f === 'string' ? f : f.reduce((was, [k, from]) => t >= from ? k : was, f[0][0])
}
const vowels = ['A', 'I', 'U', 'E', 'O'] as const
function recorded({ time, mouth }: { time: number, mouth: Record<string, string> }) {
  // 1 秒 30 個の数字の間をなめらかにつなぐ
  const open = (key: string, now: number) => {
    const track = mouth[key], f = now * 30, i = Math.floor(f)
    return track ? lerp(+(track[i] ?? 0), +(track[i + 1] ?? 0), f - i) / 9 : 0
  }
  return { time, open }
}

// 401 号室で絵を描いている人。arts は画架に掛け替える絵。どれも画布の面にあり、x が右、y が上、z が手前
export function painter(gltf: GLTF, arts: T.Object3D[], sound: Sound) {
  const easel = arts[0], group = new T.Group(), figure = gltf.scene, { joint, pose, place, map, reach } = skeleton(figure)
  group.add(figure)
  easel.updateWorldMatrix(true, false)
  const surface = easel.matrixWorld.clone(), across = V(0, 0, 0), out = V(0, 0, 0)
  surface.extractBasis(across, V(0, 0, 0), out)
  out.setY(0).normalize()
  const home = Math.atan2(out.x, out.z), stand = V(0, 0, 0).setFromMatrixPosition(surface).setY(0).addScaledVector(out, gap).addScaledVector(across, -aside)
  group.position.copy(stand)
  block(stand.x, stand.z, .34, .34)

  const faces: T.SkinnedMesh[] = []
  figure.traverse(o => {
    if (!(o instanceof T.SkinnedMesh)) return
    const m = o.material as T.MeshStandardMaterial, name = m.name
    o.frustumCulled = false
    if (o.morphTargetDictionary) faces.push(o)
    if (!m.roughnessMap) m.roughness = name.includes('HAIR') ? .5 : name.includes('SKIN') ? .62 : name.includes('EyeIris') ? .22 : name.includes('Shoes') ? .5 : .85
    if (name.includes('SKIN')) m.userData.skin = true
    m.map!.anisotropy = 8
    o.castShadow = !m.transparent
    o.receiveShadow = true
    if (m.transparent) {
      m.depthWrite = false
      o.renderOrder = name.includes('Highlight') ? 2 : 1
    }
  })
  const express = (key: string, value: number) => {
    for (const f of faces) {
      const i = f.morphTargetDictionary![key]
      if (i !== undefined) f.morphTargetInfluences![i] = value
    }
  }

  const L = V(-1, 0, 0), R = V(1, 0, 0), down = V(0, -1, 0), up = V(0, 1, 0)
  const turnX = (a: number) => new T.Quaternion().setFromAxisAngle(R, a), turnY = (a: number) => new T.Quaternion().setFromAxisAngle(up, a)
  // 左手は板を支えて軽く開き、右手は筆をつまむ
  const curls = { L: [[.12, .2, .15], [.14, .22, .16], [.18, .26, .18], [.22, .3, .2]], R: [[.55, .62, .3], [.72, .75, .4], [1.0, 1.0, .6], [1.1, 1.05, .6]] }
  const thumbs = { L: [[-.66, -.5, -.56], [-.8, -.45, -.4], [-.85, -.45, -.25]], R: [[.62, -.45, -.64], [.86, -.44, -.26], [.95, -.3, .05]] }
  for (const [s, e] of [['L', 1], ['R', -1]] as const) {
    ;['Index', 'Middle', 'Ring', 'Little'].forEach((f, i) => curls[s][i].forEach((a, k) => joint(`${s}_${f}${k + 1}`).bone.rotation.set(0, e * (.07 - i * .05) * +!k, e * a)))
    let held = new T.Quaternion()
    thumbs[s].forEach((to, k) => {
      const j = joint(`${s}_Thumb${k + 1}`), from = j.bone.children[0].position.clone().normalize()
      const q = new T.Quaternion().setFromUnitVectors(from, V(to[0], to[1], to[2]).normalize())
      j.bone.quaternion.copy(held.clone().invert()).multiply(q)
      held = q
    })
  }
  const { group: held, hair: tuft } = brush()
  joint('R_Hand').bone.add(held)
  joint('L_Hand').bone.add(palette())
  // 揺れるもの。後ろの長い髪、左右に結んだ髪、前髪と横髪、リボン、スカートの裾
  const hair = joint('C_Head').bone.children.filter(o => o.name.startsWith('HairJoint')), deep = (o: T.Object3D): number => 1 + Math.max(0, ...o.children.map(deep))
  const tied = (test: (o: T.Object3D) => boolean) => ({ bones: hair.filter(test), anchor: joint('C_Head') })
  const loose = springs(group, joint('C_Chest'), [
    { ...tied(o => deep(o) === 6), kind: { rate: 9, damp: .55, ease: [.5, .55], most: [.7, .22], back: true } },
    { ...tied(o => deep(o) === 4), kind: { rate: 11, damp: .4, ease: [.3, .3], most: [.45, .3] } },
    { ...tied(o => deep(o) < 4 && o.children[0].position.y < 0), kind: { rate: 15, damp: .4, ease: [.2, .3], most: [.25, .2] } },
    { ...tied(o => deep(o) < 4 && o.children[0].position.y > 0), kind: { rate: 19, damp: .3, ease: [0, 0], most: [.25, .25] } },
    ...['L', 'R'].map(s => ({ bones: ['Back', 'Front', 'Side'].map(k => figure.getObjectByName(`J_Sec_${s}_Skirt${k}`)!), anchor: joint(`${s}_UpperLeg`), kind: { rate: 13, damp: .35, ease: [0, 0] as [number, number], most: [.2, .2] as [number, number] } })),
  ])
  const eyes = ['L', 'R'].map(s => figure.getObjectByName(`J_Adj_${s}_FaceEye`)!)
  const hips = joint('C_Hips')

  // 描く、絵の具を取る、離れて眺める、を繰り返す
  type Act = { kind: 'stroke' | 'dip' | 'study', time: number, x: number, y: number, dx: number, dy: number }
  let act: Act = { kind: 'study', time: 2, x: 0, y: 0, dx: 0, dy: 0 }, spent = 0, left = 0, well = 0
  // いま手を入れている所。しばらく同じ辺りを塗る
  const area = new T.Vector2(.1, .05)
  const marks = strokes(surface), colors = hues.map(c => new T.Color(c)), swatches = arts.map(() => null as ReturnType<typeof swatch> | null), under = new T.Color(), wetColor = new T.Color()
  let hung = 0, touching = false, dabbed = false, ear = 0
  const at0 = (x: number, y: number) => (swatches[hung] ??= swatch(arts[hung]))(x, y, under)
  // 次に手を入れる所を決め、そこの色にいちばん近い絵の具を選ぶ。明るさより色味を重く見る
  const pick = () => {
    area.set(lerp(-.2, .24, Math.random()), lerp(-.12, .24, Math.random()))
    const a = at0(area.x, area.y), sum = a.r + a.g + a.b + .05
    let best = Infinity
    colors.forEach((c, i) => {
      const s = c.r + c.g + c.b + .05, d = Math.hypot(a.r / sum - c.r / s, a.g / sum - c.g / s, a.b / sum - c.b / s) + Math.abs(sum - s) * .16 + Math.random() * .05
      if (d < best) [best, well] = [d, i]
    })
  }
  const plan = () => {
    spent = 0
    const next = (kind: Act['kind'], time: number) => act = { kind, time, x: 0, y: 0, dx: 0, dy: 0 }
    if (act.kind === 'stroke' && left <= 0) {
      if (Math.random() < .45) {
        // 眺める時の半分は、腕を伸ばして筆で比率を測る
        const measure = Math.random() < .5
        next('study', measure ? 5.5 + Math.random() : 3 + Math.random() * 3.5)
        act.x = +measure
        return
      }
      pick()
      dabbed = false
      return next('dip', 1.7 + Math.random() * .7)
    }
    if (act.kind !== 'stroke') {
      if (act.kind === 'study') {
        pick()
        dabbed = false
        return next('dip', 1.7 + Math.random() * .7)
      }
      left = 4 + Math.floor(Math.random() * 5)
    }
    left--
    next('stroke', .75 + Math.random() * .5)
    // 筆触の向きは、絵そのものの筆の流れ（pictures.ts の painting）に合わせる
    const x = area.x + (Math.random() - .5) * .14, y = area.y + (Math.random() - .5) * .12
    const long = .05 + Math.random() * .07, lean = -(Math.sin((x / 1.05 + .5) * 1024 * .006 + hung) * .7 + Math.cos((.5 - y / .99) * 1024 * .008) * .6) + (Math.random() - .5) * .4
    Object.assign(act, { x, y, dx: Math.cos(lean) * long, dy: Math.sin(lean) * long })
  }

  const inward = surface.clone().invert()
  const face = V(0, 0, 0), toLocal = new T.Matrix4(), tmp = V(0, 0, 0), seen = V(0, 0, 0), seen2 = V(0, 0, 0), eye = V(0, 0, 0)
  const wrist = V(.15, .95, -.2), aim = V(-.1, .5, -.85).normalize(), palm = V(-1, -.2, 0), goal = V(0, 0, 0), goalAim = V(0, 0, 0), goalPalm = V(0, 0, 0), tip = V(0, 0, 0)
  const headQ = new T.Quaternion(), neckQ = new T.Quaternion(), euler = new T.Euler(0, 0, 0, 'YXZ')
  let clock = Math.random() * 40, facing = home, step = 0, yaw = 0, pitch = -.1, yawTo = 0, pitchTo = -.1, gaze = 0, notice = 0, retreat = 0, squint = 0, task = '', since = 0, close = false, attend = false, blink = 2, shut = 0, leanIn = 0, twist = 0
  let line: ReturnType<typeof recorded> & { id: Line } | null = null, at = 0, talk = 0, loud = 0, slow = 0, hush = 0, point = 0, glance = 0, glanceTo = 0, nodding = 0, feel: Feel = 'calm', keep = 0, tilted = 0, chin = 0
  const shown = Object.fromEntries(faceKeys.map(k => [k, 0])) as Record<typeof faceKeys[number], number>, lips = Object.fromEntries(vowels.map(k => [k, 0])) as Record<typeof vowels[number], number>

  // 画布の上の点を、人物の座標に直す。lift は面から浮かせる距離
  const onCanvas = (x: number, y: number, lift: number, to: T.Vector3) => to.set(x, y, lift).applyMatrix4(surface).applyMatrix4(toLocal)

  const measuring = (working: boolean) => working && act.kind === 'study' && act.x > 0 && spent > .9 && spent < act.time - .7

  function settle(dt: number, working: boolean) {
    const breath = Math.sin(clock * 1.45), sway = Math.sin(clock * .37) * .5 + Math.sin(clock * .21 + 1) * .5
    group.rotation.y = facing
    group.position.copy(stand).addScaledVector(out, retreat)
    group.updateMatrix()
    toLocal.copy(group.matrix).invert()

    // 体。筆を伸ばす時は少し乗り出し、眺める時は重心を後ろへ引く
    const back = act.kind === 'study' && working ? 1 : 0
    leanIn = damp(leanIn, working ? act.kind === 'stroke' ? 1 : .35 : 0, 2.2, dt)
    hips.bone.position.copy(hips.p.set(sway * .014, height - Math.abs(sway) * .003, -.004 + back * .008))
    const roll = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), -sway * .024), bow = -.05 * leanIn + back * .02
    pose('C_Hips', turnY(twist * .15).multiply(turnX(-.02)).multiply(roll))
    pose('C_Spine', turnY(twist * .35).multiply(turnX(.03 + bow)).multiply(roll))
    pose('C_Chest', turnY(twist * .6).multiply(turnX(.045 + bow * 1.4 + breath * .006)))
    const chest = pose('C_UpperChest', turnY(twist * .8).multiply(turnX(-.01 + bow * 1.4 + breath * .01)))

    // 足。向きを変える間だけ、交互に踏みかえる
    for (const [s, e] of [['L', -1], ['R', 1]] as const) {
      const pad = Math.max(0, Math.sin(step * Math.PI * 2) * -e) * .035
      const foot = V(e * .082, ankle + pad, .012 - e * .025)
      reach([`${s}_UpperLeg`, `${s}_LowerLeg`, `${s}_Foot`], foot, V(e * .1, .3, -1), down, L)
      pose(`${s}_Foot`, turnY(-e * .16))
    }

    // 頭
    headQ.setFromEuler(euler.set(pitch + chin * gaze - Math.sin(Math.PI * nodding / .55) * .07 + Math.max(0, loud - slow) * .09 * talk, yaw * .86 + glance * .32, tilted + sway * .015))
    pose('C_Neck', neckQ.copy(chest.q).slerp(headQ, .5))
    pose('C_Head', headQ)
    for (const e of eyes) e.rotation.set(clamp(pitch * .16, -.1, .1) + Math.abs(glance) * .1, clamp(yaw * .12, -.14, .14) + Math.sin(clock * .7) * .02 + glance * .2, 0)
    face.copy(joint('C_Head').p).add(tmp.set(0, .05, -.05)).applyMatrix4(group.matrix)

    // 左手の調色板
    pose('L_Shoulder', chest.q)
    const turned = turnY(twist * .5), rest = V(-.15, .975 + breath * .003, -.19).applyQuaternion(turned), along = V(.3, .06, -.95).applyQuaternion(turned).normalize(), flat = V(.1, 1, .12).normalize()
    reach(['L_UpperArm', 'L_LowerArm', 'L_Hand'], rest, V(-.55, -1, .45), L, down, flat)
    const left = pose('L_Hand', map(L, down, along, flat))

    // 右手。穂先の行き先と筆の向きを決め、そこから手首を逆算する
    pose('R_Shoulder', chest.q)
    const shoulder = place(joint('R_UpperArm'))
    if (working && act.kind === 'stroke') {
      const k = clamp(spent / act.time, 0, 1), run = smoothstep(k, .28, .85), lift = .003 + .05 * (1 - smoothstep(k, .08, .28) * (1 - smoothstep(k, .86, 1)))
      onCanvas(act.x + act.dx * (run - .5), act.y + act.dy * (run - .5), lift, tip)
      goalAim.copy(tip).sub(shoulder).normalize().lerp(tmp.set(0, .05, -1), .45).normalize()
      goalPalm.set(-.9, -.45, 0)
    } else if (working && act.kind === 'dip') {
      const a = wellAt(well), stir = clock * 7
      tip.set(Math.cos(a) * .1 + Math.cos(stir) * .008, .012 + Math.max(0, Math.sin(clock * 3.1)) * .012, -Math.sin(a) * .066 + Math.sin(stir) * .008)
      // 板の座標から、手の座標、人物の座標へ
      tip.applyMatrix4(board).applyQuaternion(left.q).add(left.p)
      goalAim.set(-.42, -.72, -.4).normalize()
      goalPalm.set(-.55, -.4, .6)
    } else if (measuring(working)) {
      // 腕を伸ばし、目の高さで筆を立てる。後半は横に倒して幅を測る
      const flat = smoothstep(spent / act.time, .52, .62) * Math.PI / 2, slide = Math.sin(clock * 1.7) * .02
      eye.copy(joint('C_Head').p).add(tmp.set(0, .05, -.05))
      onCanvas(.04, .1, 0, tip)
      tip.sub(eye).normalize().multiplyScalar(.4).add(eye)
      goalAim.set(-Math.sin(flat), Math.cos(flat), -.1).normalize()
      tip.addScaledVector(goalAim, .08 + slide)
      goalPalm.set(-Math.cos(flat), -Math.sin(flat), -.15)
    } else {
      // 筆先を上げて、肘を体に寄せる
      tip.set(.13 + sway * .006, 1.12 + breath * .004 + talk * Math.sin(clock * 2.3) * .018, -.33 - talk * .03)
      goalAim.set(-.18, .62, -.72).normalize()
      goalPalm.set(-.95, .1, -.3)
      // 絵の話をする時は、筆の先で画布を指す。面には触れさせない
      if (point > .01) {
        onCanvas(-.34 + Math.sin(clock * 1.3) * .05, .16 + Math.sin(clock * .9) * .04, .07, seen2)
        const way = tmp.copy(seen2).sub(shoulder), far = way.length()
        way.divideScalar(far)
        // 体の前を横切る時は、顔に掛からない高さまで下げる。肩より後ろへは腕を回さない
        const cross = smoothstep(-way.x, -.3, .2)
        way.set(way.x, way.y - cross * .2, Math.min(way.z, .12 - cross * .5)).normalize()
        tip.lerp(seen2.copy(shoulder).addScaledVector(way, Math.min(far, .56)), point)
        goalAim.lerp(way, point).normalize()
        // 掌は前へ。腕の向きと重なると、手首の回りが定まらない
        goalPalm.lerp(tmp.set(.15, -.3, -1), point)
      }
    }
    // 動作が替わるたびに、手はゆっくり動き出す
    const doing = working ? `${act.kind} ${act.x} ${act.y} ${measuring(working)}` : 'rest'
    if (doing !== task) {
      task = doing
      since = 0
    }
    since += dt
    const quick = 1 - Math.exp(-(working && act.kind === 'stroke' ? 11 : point > .02 ? 4 : 5.5) * smoothstep(since, -.03, .32) * dt)
    aim.lerp(goalAim, quick).normalize()
    palm.lerp(goalPalm, quick).normalize()
    const hand = map(slant, down, aim, palm)
    goal.copy(tip).sub(tmp.copy(nib).applyQuaternion(hand))
    wrist.lerp(goal, quick)
    // 動きの途中で穂先が画布に潜ったら、面の手前まで押し戻す
    const depth = tmp.copy(nib).applyQuaternion(hand).add(wrist).applyMatrix4(group.matrix).applyMatrix4(inward).z
    const { x: px, y: py } = tmp
    if (depth < .002 && depth > -.2) wrist.addScaledVector(tmp.setFromMatrixColumn(surface, 2).normalize().transformDirection(toLocal), .002 - depth)
    // 腕の骨は軸から少しずれているので、一度解いて外れた分を足し、もう一度解く
    const arm = ['R_UpperArm', 'R_LowerArm', 'R_Hand'], pole = V(.6, -1, .35), outer = palm.clone().negate()
    reach(arm, wrist, pole, R, up, outer)
    reach(arm, tmp.copy(wrist).multiplyScalar(2).sub(joint('R_Hand').p), pole, R, up, outer)
    pose('R_Hand', hand)

    // 穂先が面に着いている間だけ、色が残る
    const touch = working && act.kind === 'stroke' && depth < .006 && spent > act.time * .2
    if (touch && !touching) {
      // 絵の具は下の色と混ざる。暗い所では、混ざる色も暗く沈める
      const base = at0(px, py), c = colors[well], dim = Math.min(1, (base.r + base.g + base.b + .03) / (c.r + c.g + c.b) * 1.9)
      marks.begin(px, py, wetColor.copy(c).multiplyScalar(dim).lerp(base, .45))
      sound.bristle(ear, act.time)
    } else if (touch) marks.extend(px, py)
    touching = touch
    loose.update(dt)
  }
  settle(1, true)

  // 窓の外を見る。体もそちらへ向ける
  const window = V(1.6, 1.75, -4.35), spots = { window, door: V(-3.15, 1.35, -4), stack: V(-2, .55, -2.8), sofa: V(.1, .5, -2.96) }
  // 台詞の途中で目を向ける所。無ければ相手を見る
  const cue = () => line && acting[line.id].look?.find(([, from, to]) => at >= from && at < to)?.[0]
  let outside = 0

  return {
    group, face, marks: marks.mesh, tuft,
    get tint() { return hues[well] },
    get strokes() { return marks.list.filter(s => s.age < dry).length },
    get gazing() { return outside > 0 },
    lookOut(time: number) {
      outside = time
    },
    get looking() { return gaze },
    get speaking() { return !!line },
    get loose() { return loose },
    get cue() { return cue() ?? null },
    get painting() { return act.kind },
    get measuring() { return squint > .5 },
    // 話している間は手を止めて、相手のほうを向く
    attend(on: boolean) {
      attend = on
    },
    speak(id: Line) {
      line = { ...recorded(voices[id]), id }
      sound.painter.speak(id)
      at = 0
      glanceTo = 0
      notice = Math.max(notice, line.time + 1.4)
    },
    // lit は手元が見える明るさかどうか
    update(dt: number, viewer: T.Vector3, awake: boolean, lit: boolean) {
      clock += dt
      const same = awake && where(viewer.x, viewer.z) === 'atelier', far = Math.hypot(viewer.x - stand.x, viewer.z - stand.z), near = same && far < 2.1
      ear = same ? clamp(1.15 - far / 5, 0, 1) ** 1.5 : 0
      // 絵が掛け替えられたら、前の絵の筆触は残さない
      const now = arts.findIndex(a => a.visible)
      if (now >= 0 && now !== hung) {
        hung = now
        marks.clear()
        left = 0
        if (act.kind === 'stroke') spent = act.time
      }
      marks.update(dt)
      outside = Math.max(0, outside - dt)
      if (near && !close) notice = Math.max(notice, 2.8)
      close = same && far < (close ? 2.6 : 2.1)
      notice = Math.max(0, notice - dt)
      if (line) at = sound.painter.spoken() ?? at + dt
      if (line && at > line.time) {
        line = null
        nodding = .55
        keep = 1.6
      }
      const away = outside > 0 && !attend, busy = attend || !!line, watch = same && !away && (attend || notice > 0), working = lit && !busy && !away && !(watch && gaze > .4 && notice > .4)
      if (working && (spent += dt) > act.time) plan()
      if (working && act.kind === 'dip' && spent > .55) {
        ;(tuft.material as T.MeshStandardMaterial).color.lerp(colors[well], 1 - Math.exp(-6 * dt))
        if (!dabbed) sound.dab(ear)
        dabbed = true
      }

      // 話す時は体ごと、通りかかっただけなら顔だけ向ける
      const goal = away ? window : viewer, toward = Math.atan2(stand.x - goal.x, stand.z - goal.z), off = wrap(toward - home)
      const heading = away || busy && same ? home + Math.sign(off) * Math.max(0, Math.abs(off) - .35) : home
      point = damp(point, same && cue() === 'canvas' && lit ? 1 : 0, 3.4, dt)
      const rest = wrap(heading - facing)
      if (Math.abs(rest) > .004) {
        facing = wrap(facing + clamp(rest * 3, -1.9, 1.9) * dt)
        step += dt * 1.5 * Math.min(1, Math.abs(rest) * 4)
      } else step = 0
      // 眺める間は半歩さがる
      const behind = working && act.kind === 'study' ? .16 : 0
      if (Math.abs(behind - retreat) > .015) step += dt * 1.4
      retreat = damp(retreat, behind, 1.9, dt)

      gaze = damp(gaze, watch ? 1 : 0, watch ? 4.5 : 2.6, dt)
      group.updateMatrix()
      toLocal.copy(group.matrix).invert()
      eye.copy(joint('C_Head').p).add(tmp.set(0, .06, -.05))
      const spot = same ? cue() : null
      if (spot === 'canvas') onCanvas(0, .08, 0, seen)
      else if (spot === 'palette') seen.set(-.12, 1.02, -.34)
      else if (spot === 'floor') seen.copy(viewer).setY(0).lerp(stand, .35).applyMatrix4(toLocal)
      else if (spot === 'up') seen.copy(viewer).setY(2.2).applyMatrix4(toLocal)
      else if (spot) seen.copy(spots[spot]).applyMatrix4(toLocal)
      else if (watch) seen.copy(viewer).applyMatrix4(toLocal)
      else if (away) seen.copy(window).applyMatrix4(toLocal)
      else if (!lit) onCanvas(.1, .1, 0, seen)
      else if (act.kind === 'dip') seen.set(-.12, 1.02, -.34)
      else if (act.kind === 'stroke') onCanvas(act.x, act.y, 0, seen)
      else if (measuring(working)) onCanvas(.04, .1, 0, seen)
      else onCanvas(Math.sin(clock * .5) * .28, .12 + Math.sin(clock * .33) * .16, 0, seen)
      seen.sub(eye)
      // 話の途中で目をやる時は、顔が相手から隠れるほどは向けない
      const quick = watch ? 5 : 3.4, side = spot ? .8 : 1.25
      // 二段で追うので、頭は動き出しもゆっくりになる
      yawTo = damp(yawTo, clamp(Math.atan2(-seen.x, -seen.z), -side, side), quick * 2, dt)
      yaw = damp(yaw, yawTo, quick * 1.7, dt)
      pitchTo = damp(pitchTo, clamp(Math.atan2(seen.y, Math.hypot(seen.x, seen.z)) * .8, spot ? -.2 : -.55, .45), quick * 2, dt)
      pitch = damp(pitch, pitchTo, quick * 1.7, dt)
      twist = damp(twist, clamp(yaw * .45, -.35, .35), 3, dt)

      blink -= dt
      if (blink < 0) {
        shut = 1
        blink = 1.8 + Math.random() * 3.6
      }
      shut = Math.max(0, shut - dt / .2)
      const lid = smoothstep(Math.sin(shut * Math.PI), 0, .8)
      express('Blink', lid)
      squint = damp(squint, measuring(working) ? 1 : 0, 7, dt)
      express('EYE_Close_L', squint * .92 * (1 - lid))
      talk = damp(talk, line ? 1 : 0, 5, dt)
      let swell = 0
      for (const k of vowels) {
        const v = line?.open(k, at) ?? 0
        swell += v
        express(k, lips[k] = damp(lips[k], v * .85, 45, dt))
      }
      loud = damp(loud, swell, 14, dt)
      slow = damp(slow, swell, 2.5, dt)
      // 息継ぎでまばたきし、長い台詞ではたまに視線を外す
      hush = line && at > .2 && swell < .03 ? hush + dt : 0
      if (hush > .16 && hush - dt <= .16 && line) {
        if (Math.random() < .4) shut = 1
        if (line.time > 4 && !cue() && Math.random() < .35) glanceTo = (Math.random() < .5 ? -1 : 1) * (.5 + Math.random() * .5)
      }
      if (!line || cue() || glanceTo && hush === 0 && Math.random() < dt * 1.5) glanceTo = 0
      glance = damp(glance, glanceTo, 6, dt)
      if (line) feel = feelAt(line.id, at)
      nodding = Math.max(0, nodding - dt)

      // 気持ちの顔。描いている間は真顔に近い
      if (!line) keep = Math.max(0, keep - dt)
      const held = line ? 1 : smoothstep(keep, 0, 1.6), look: Partial<Record<string, number>> = looks[feel], lip = 1 - clamp(loud * 1.3, 0, .75)
      for (const k of faceKeys) {
        // この顔は笑いの形が大きめに作られているので、控えめに掛ける
        let to = (look[k] ?? 0) * held * (k === 'MTH_Fun' ? .5 : 1)
        if (k === 'Fun') to = lerp(.05 + gaze * .18, (look.Fun ?? 0) * .5, held) * (1 - talk * .35)
        if (k.startsWith('MTH')) to *= lip
        shown[k] = damp(shown[k], to + (k === 'EYE_Spread' ? Math.max(0, loud - slow) * .25 : 0), 7, dt)
        express(k, shown[k])
      }
      const ponder = act.kind === 'study' && working ? .09 : 0
      tilted = damp(tilted, (look.tilt ?? 0) * held + ponder, 3, dt)
      chin = damp(chin, (look.chin ?? 0) * held, 3, dt)
      settle(dt, working)
    },
  }
}
export type Painter = ReturnType<typeof painter>

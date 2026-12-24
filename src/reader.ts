import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { batch } from './batch'
import { faceKeys, looks, skeleton, type Feel } from './figure'
import { openBook } from './furniture'
import { roof, room, where, type Place } from './layout'
import lines from './lines.json'
import { block } from './parts'
import type { Sound } from './sound'
import voices from './voice.json'

const { damp, clamp, lerp, smoothstep } = T.MathUtils
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const turnX = (a: number) => new T.Quaternion().setFromAxisAngle(V(1, 0, 0), a)

export const readerAt = V(2.4, .47, -1.71)
export const loadReader = (look: string): Promise<GLTF> => new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}reader${look === 'nocturne' ? '-nocturne' : ''}.glb`)

export type Line = keyof typeof lines
// 台詞ごとの気持ち。途中で変わるものは [気持ち, 秒] を並べる
const feelings: Partial<Record<Line, Feel | [Feel, number][]>> = {
  hello1: [['happy', 0], ['warm', 1]], hello2: 'happy', leave: [['surprise', 0], ['tease', .9]], night: 'calm', dark: 'worry', light: 'happy',
  rain: [['surprise', 0], ['worry', .7]], snow: [['surprise', 0], ['happy', 1]], whale: [['surprise', 0], ['eerie', 1.9], ['surprise', 4]],
  planet: [['surprise', 0], ['eerie', 1.9], ['tired', 3.9]], giant: 'eerie', music: 'happy', breeze: 'happy',
  idle1: [['calm', 0], ['surprise', 1.75]], idle2: 'warm', idle3: 'tired', idle4: 'warm', rise: 'warm', back: 'warm', space: 'tease',
  pose: [['surprise', 0], ['worry', 2.2]], shot: [['happy', 0], ['calm', 1.7], ['tease', 4.5]], soda: 'happy', stretch: 'tired', view: 'calm',
  school1: [['calm', 0], ['tired', 1.2]], school2: 'pout', school3: [['calm', 0], ['warm', 5.3]],
  book1: [['calm', 0], ['eerie', 5.3]], book2: [['worry', 0], ['tease', 1.3]], book3: [['tease', 0], ['calm', 1.7], ['eerie', 5.4]],
  knit1: [['surprise', 0], ['happy', .8], ['warm', 3]], knit2: 'tease', knit3: 'warm', noise1: [['surprise', 0], ['eerie', 2.5]], noise2: 'eerie', noise3: 'worry',
  food1: 'happy', food2: [['pout', 0], ['tease', 1.4]], food3: 'tease', visit1: [['calm', 0], ['warm', 2.4]], visit2: 'tease', visit3: 'pout',
  door403: 'eerie', ask: 'warm', bye: 'warm', occupied: 'surprise', fresh: 'happy', home: 'happy', air: 'happy', thirst: 'tired', pardon: 'warm',
}
const feelAt = (id: Line, t: number): Feel => {
  const f = feelings[id] ?? 'calm'
  return typeof f === 'string' ? f : f.reduce((was, [k, from]) => t >= from ? k : was, f[0][0])
}
// 本を読み聞かせる台詞。この秒から本に目を落とし、この秒でまた顔を上げる
const aloud: Partial<Record<Line, [number, number]>> = { book3: [1.7, 5.4] }
// 言い終えた後に片目をつむる
const winks = new Set<Line>(['knit2', 'visit2', 'food3', 'space'])
// 口の動き。表情の名前ごとに 1 秒 30 個、0 から 9。書き出しは scripts/lips.py
const takes: Record<Line, { time: number, mouth: Record<string, string> }> = voices
const sounds = [...new Set(Object.values(takes).flatMap(t => Object.keys(t.mouth)))]
const shape = (track: string, at: number) => {
  const i = Math.floor(at * 30), k = at * 30 - i
  return lerp(+(track[i] ?? 0), +(track[i + 1] ?? 0), k) / 9
}

// 起き上がる流れの中で、from から to の間に 0 から 1 へ進む
const phase = (t: number, from: number, to: number) => smoothstep(t, from, to)
const bump = (t: number, from: number, to: number) => Math.sin(Math.PI * clamp((t - from) / (to - from), 0, 1))
const bedside = -1.33, feet = -.9, ankle = .092, height = .797, span = 4.6
const wrap = (a: number) => T.MathUtils.euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI
// 歩く速さ、その時の歩幅二つぶんの長さ、足が床に付いている割合、脚の長さ
const pace = .9, cycle = 1, planted = .62, leg = .762
// ベランダの椅子。腰の位置と、腰掛ける前に立つ位置、向き
const chair = { x: 3.69, z: 1.41, y: .352, facing: 1.18 }
export const beforeChair: Step = [chair.x + Math.sin(chair.facing) * .47, chair.z + Math.cos(chair.facing) * .47]
export type Step = [x: number, z: number]

export function reader(gltf: GLTF, sound: Sound, blanket: T.Group[]) {
  const group = new T.Group(), figure = gltf.scene, rig = skeleton(figure), { joint, pose, place, map, reach } = rig
  group.position.copy(readerAt)
  group.rotation.y = Math.PI / 2
  group.add(figure)
  joint('C_Head').bone.scale.setScalar(.96)
  // 立っている間だけ通り道をふさぐ
  const body = block(0, 99, .3, .3)
  const faces: T.SkinnedMesh[] = [], skins: T.SkinnedMesh[] = []
  figure.traverse(o => {
    if (!(o instanceof T.SkinnedMesh)) return
    skins.push(o)
    const m = o.material as T.MeshStandardMaterial, name = m.name
    o.frustumCulled = false
    if (o.morphTargetDictionary) faces.push(o)
    if (!m.roughnessMap) m.roughness = name.includes('HAIR') ? .5 : name.includes('SKIN') ? .62 : .92
    if (name.includes('Tops')) m.userData.fuzz = true
    if (name.includes('SKIN')) {
      // 顔と首で地の色が違うので揃える
      name.startsWith('Face_') ? m.color.setRGB(1.12, 1, .99) : m.color.setRGB(1.04, 1.02, 1.06)
      m.userData.skin = true
    } else if (o.morphTargetDictionary) m.color.setScalar(name.includes('Highlight') ? 1.3 : 1.06)
    if (name.includes('EyeIris')) m.roughness = .22
    m.map!.anisotropy = 8
    o.castShadow = !m.transparent
    o.receiveShadow = true
    if (m.transparent) {
      m.depthWrite = false
      o.renderOrder = name.includes('Highlight') ? 2 : 1
    }
  })
  // 部屋ごとに受ける明かりが違うので、同じ骨で動く写しを場所の数だけ持つ
  const outfits: Partial<Record<Place, T.Group>> = { room: new T.Group(), hall: new T.Group(), bath: new T.Group(), roof: new T.Group() }
  for (const [name, g] of Object.entries(outfits)) {
    for (const m of skins) {
      if (name === 'room') {
        g.add(m)
        continue
      }
      const twin = m.clone()
      twin.morphTargetInfluences = m.morphTargetInfluences
      g.add(twin)
    }
    g.visible = name === 'room'
    figure.add(g)
  }
  const express = (key: string, value: number) => {
    for (const f of faces) {
      const i = f.morphTargetDictionary![key]
      if (i !== undefined) f.morphTargetInfluences![i] = value
    }
  }

  // 本
  const { group: open, leaf, w, d } = openBook(), book = new T.Group()
  book.add(batch(open))
  const sheet = new T.PlaneGeometry(w, d, 14, 1).rotateX(-Math.PI / 2), page = new T.Mesh(sheet, leaf), flat = sheet.attributes.position.clone()
  page.frustumCulled = page.visible = false
  page.castShadow = page.receiveShadow = true
  book.add(page)
  // 本はベッドに残すので、人とは別の組に入れる
  const props = new T.Group()
  props.position.copy(readerAt)
  props.rotation.y = Math.PI / 2
  props.add(book)
  const bend = (t: number) => {
    const p = sheet.attributes.position, a = Math.PI * t
    for (let i = 0; i < p.count; i++) {
      const u = flat.getX(i) / w + .5, k = a - Math.sin(a) * u * .9
      p.setXYZ(i, -Math.cos(k) * u * w, Math.sin(k) * u * w + .012, flat.getZ(i))
    }
    p.needsUpdate = true
    sheet.computeVertexNormals()
  }

  const L = V(-1, 0, 0), R = V(1, 0, 0), down = V(0, -1, 0), up = V(0, 1, 0)
  const hips = joint('C_Hips')
  hips.bone.position.copy(hips.p.set(0, .1, .03))
  const hair = figure.getObjectByName('J_Bip_C_Head')!.children.filter(o => o.name.startsWith('HairJoint'))
  const eyes = ['L', 'R'].map(s => figure.getObjectByName(`J_Adj_${s}_FaceEye`)!)
  // 指の曲げ
  for (const [s, e] of [['L', 1], ['R', -1]] as const) {
    ;['Index', 'Middle', 'Ring', 'Little'].forEach((f, i) => [.1, .26, .2].forEach((a, k) => joint(`${s}_${f}${k + 1}`).bone.rotation.set(0, e * (.1 - i * .07) * +!k, e * (a + i * .05))))
    // 親指は紙の手前へ回す
    let held = new T.Quaternion()
    ;[[-.66, -.66, -.36], [-.95, -.14, -.28], [-.97, .14, -.2]].forEach((to, k) => {
      const j = joint(`${s}_Thumb${k + 1}`), from = j.bone.children[0].position.clone().normalize()
      const q = new T.Quaternion().setFromUnitVectors(from, V(e * to[0], to[1], to[2]).normalize())
      j.bone.quaternion.copy(held.clone().invert()).multiply(q)
      held = q
    })
  }

  // ピース。人差し指と中指を伸ばし、残りを畳む
  const victory = (k: number) => {
    ;['Index', 'Middle', 'Ring', 'Little'].forEach((f, i) => [.1, .26, .2].forEach((a, n) => {
      const fan = n ? 0 : .1 - i * .07
      joint(`R_${f}${n + 1}`).bone.rotation.set(0, -lerp(fan, i < 2 && !n ? i * .46 - .24 : 0, k), -lerp(a + i * .05, i < 2 ? .02 : 1.45, k))
    }))
  }

  // 毛布。二つの形を頂点ごとに混ぜる
  const meshesOf = (g: T.Object3D) => g.children as T.Mesh[]
  const draped = meshesOf(blanket[0].userData.live), folded = meshesOf(batch(blanket[1]))
  const weave = draped.map((m, i) => (['position', 'normal'] as const).map(key => {
    const now = m.geometry.attributes[key] as T.BufferAttribute
    return { now, from: now.array.slice(), to: folded[i].geometry.attributes[key].array, lift: key === 'position' ? .15 : 0 }
  })).flat()
  for (const m of draped) m.frustumCulled = false
  let slid = 0
  const slide = (k: number) => {
    if (k === slid) return
    slid = k
    const high = Math.sin(Math.PI * k)
    for (const { now, from, to, lift } of weave) {
      const out = now.array
      for (let i = 0; i < out.length; i++) out[i] = from[i] + (to[i] - from[i]) * k
      if (lift) for (let i = 1; i < out.length; i += 3) out[i] += high * lift
      now.needsUpdate = true
    }
  }

  const eye = new T.Vector3(), local = new T.Vector3(), tmp = new T.Vector3(), headQ = new T.Quaternion(), neckQ = new T.Quaternion(), euler = new T.Euler(0, 0, 0, 'YXZ')
  let clock = 0, gaze = 0, yaw = 0, pitch = 0, notice = 0, close = false, blink = 2, shut = 0, leafing = 0, wait = 9
  // rise は 0 で読書、1 で直立。facing は立ってからの体の向き
  let rise = 0, goal = 0, spot = 2.42, facing = 0, heading = 0, stride = 0
  // 歩く道筋と速さ。bound は立ち止まった時に向く方角、perch は椅子に腰掛けた度合い
  const stand = new T.Vector2(spot, feet + .046), toward = new T.Vector2()
  let path: Step[] = [], speed = 0, gait = 0, span2 = cycle, peek = 0, bound: number | null = null, perch = 0, perched = false, ground = 0, hidden = false, knob: T.Vector3 | null = null, grab = 0, blocked = 0, begged = 0, area: Place = 'room', topside = false
  const handle = new T.Vector3(), steps: (() => void)[] = []
  // 手に持つ物。hold は持つ構えの重み、sip と twist は飲む・蓋を開ける動きの経過秒
  let carry: T.Object3D | null = null, hold = 0, sip = -1, capping = -1, hand: 'L' | 'R' = 'R', firm = false
  const clasp = new T.Vector3(), upright2 = new T.Vector3(), headTilt = new T.Quaternion(), lips = new T.Vector3(), mend = new T.Vector3()
  // 話している台詞と、その何秒目か
  let line: Line | null = null, at = 0, talk = 0, posing = false
  const sights = new T.Vector3(), shown = Object.fromEntries(faceKeys.map(k => [k, 0])) as Record<typeof faceKeys[number], number>
  let sighted = 0, kept: Feel = 'calm', keep = 0, loud = 0, slow = 0, hush = 0, nod = 0, nodding = 0, tilt = 0, tilted = 0, chin = 0, averted = 0, glance = 0, glanceTo = 0, wink = 0, onBook = false, spoke: Line | null = null
  // 手を振る、伸びをする、ピースをする。それぞれの残り時間と重み
  let waving = 0, stretching = 0, wave = 0, stretch = 0, peace = 0
  const face = V(2.56, 1.02, -1.71), lap = V(2.22, .86, -1.71), waist = V(1.98, .74, -1.62)
  const toLocal = new T.Matrix4()
  const held = new T.Quaternion(), laid = new T.Quaternion().setFromEuler(new T.Euler(-.04, .35, .03))
  const rested = V(.285, -.005, -.1)

  function settle() {
    const breath = Math.sin(clock * 1.55), idle = Math.sin(clock * .31) * .5 + Math.sin(clock * .17 + 2) * .5
    // 椅子への腰掛けは、ベッドから立つ流れの後半を逆にたどる
    const rising = rise === 1 ? lerp(1, .57, perch) : rise, resting = smoothstep(perch, 0, 1)
    const turn = phase(rise, .26, .6), lift = phase(rising, .67, .95), ahead = phase(rising, .61, .86), lean = bump(rising, .57, .95)
    const sway = (Math.sin(clock * .42) * .5 + Math.sin(clock * .23 + 1) * .5) * (1 - gait), upright = phase(rising, .6, .95)
    const beat = stride * Math.PI * 2, seat = perch ? chair : { x: spot, z: bedside, y: .485 }
    // 前の脚が伸び切らない高さまで、両足が着く間だけ腰を落とす
    const reachOut = span2 * planted / 2, front = reachOut - .06, low = height - (ankle + Math.sqrt(leg * leg - front * front) - .062)
    const dip = .003 + (Math.max(.003, low) - .003) * (1 - Math.cos(beat * 2 - 3.77)) / 2
    group.position.set(
      lerp(lerp(readerAt.x, seat.x, turn), stand.x, ahead),
      lerp(lerp(readerAt.y, seat.y, turn) + bump(rise, .26, .6) * .025, ground + height - gait * dip, lift),
      lerp(lerp(readerAt.z, seat.z, turn), stand.y, ahead))
    group.rotation.y = lerp(Math.PI / 2, Math.PI, turn) + facing
    group.updateMatrixWorld()
    toLocal.copy(group.matrixWorld)
    if (group.parent) toLocal.copy(group.matrix)
    toLocal.invert()

    hips.bone.position.copy(hips.p.set(sway * .012 * lift + Math.cos(beat - 1.88) * .014 * gait, .1 - Math.abs(sway) * .002 * lift, .03))
    const bow = -.42 * lean + stretch * .07 - gait * .025, twist = (k: number) => new T.Quaternion().setFromAxisAngle(up, Math.cos(beat) * k * gait)
    const roll = twist(.09).multiply(new T.Quaternion().setFromAxisAngle(V(0, 0, 1), -sway * .022 * lift))
    const spine = (recline: number, rest: number, share: number) => turnX(lerp(lerp(recline, -.02, turn), rest, upright) + bow * share)
    pose('C_Hips', spine(.34, -.02, .8).multiply(roll))
    pose('C_Spine', spine(.42, .035, 1))
    pose('C_Chest', spine(.4 + breath * .008, .05 + breath * .006, 1))
    const chest = pose('C_UpperChest', twist(-.07).multiply(spine(.27 + breath * .014, -.01 + breath * .01, 1)))

    const swing = bump(rise, .24, .62)
    for (const [s, e, sit, knee, tilt] of [['L', -1, V(-.062, .16, -.635), -.05, -.12], ['R', 1, V(.062, .15, -.68), .03, -.2]] as const) {
      // 足裏は腰を掛けた時から床に付けたままにし、歩く間は床に付いた足を体の進む分だけ後ろへ送る
      const at = T.MathUtils.euclideanModulo(stride + (e > 0 ? 0 : .5), 1), air = (at - planted) / (1 - planted), off = at > planted
      const fore = off ? lerp(reachOut, -reachOut, smoothstep(air, 0, 1)) : lerp(-reachOut, reachOut, at / planted)
      const toe = off ? lerp(-.62, .3, smoothstep(air, 0, .9)) : lerp(.3, 0, Math.min(1, at / .1)) - smoothstep(at, planted * .62, planted) * .62
      const pad = Math.max(0, Math.sin(beat) * -e) * .035 * (1 - gait) + gait * ((off ? Math.sin(Math.PI * air) * .05 : 0) + Math.max(0, -toe) * .12)
      const turned = turn === 1 ? group.rotation.y : Math.PI, fx = e * lerp(.05, .046, gait), fz = .046 + (fore + .05) * gait
      const floor = V(stand.x + fx * Math.cos(turned) + fz * Math.sin(turned), ground + ankle + pad, stand.y - fx * Math.sin(turned) + fz * Math.cos(turned)).applyMatrix4(toLocal)
      const to = sit.clone().lerp(floor, turn)
      to.y += swing * .17
      to.z -= swing * .05
      reach([`${s}_UpperLeg`, `${s}_LowerLeg`, `${s}_Foot`], to, V(knee * (1 - turn) + e * .06 * turn, 1 - turn * .55, -turn), down, L)
      pose(`${s}_Foot`, turnX(lerp(tilt, 0, turn) - swing * .35 + toe * gait).premultiply(new T.Quaternion().setFromAxisAngle(up, -e * lerp(.13, .06, gait) * turn)))
    }

    const read = 1 - phase(rise, .02, .2), study = lerp(-.28 * lean - .05 * turn, -.4, read) + breath * .006
    const wander = upright * (1 - gaze)
    // 話す勢いで小さくうなずき、気持ちに合わせて首を傾げる
    const say = talk * (onBook ? .3 : 1), lifted = sip >= 0 ? bump(clamp(sip / 2.9, 0, 1), 0, 1) ** .6 : 0, tipped = lifted * smoothstep(sip, .4, 1.4)
    const heard = lerp(lerp(study, pitch * .8, gaze) + chin * gaze - nod * say + Math.max(0, loud - slow) * .07 * say, .32, tipped)
    headQ.setFromEuler(euler.set(heard, yaw * gaze * .86 * (1 - lifted) + peek * (1 - gaze) + idle * lerp(.03, .34, wander) * (1 - gait) + averted * gaze + glance * .35, -yaw * gaze * .08 + idle * .02 + sway * .02 * lift + tilted * gaze))
    pose('C_Neck', neckQ.copy(chest.q).slerp(headQ, .55))
    pose('C_Head', headQ)
    // うつむいた分だけ髪は真下へ垂れる
    for (const h of hair) h.rotation.x = clamp(-euler.x * .62, -.3, .34)
    const scan = wait / 11 - .5
    for (const e of eyes) e.rotation.set(lerp(lerp(0, -.1 + Math.sin(clock * 2.3) * .02, read), clamp(pitch * .2 - chin * .8, -.12, .12) + Math.abs(glance) * .12, gaze), lerp(lerp(idle * .1, scan * .16, read), clamp(yaw * .14, -.16, .16), gaze) + glance * .22, 0)

    // 本は脇に置き、布団の上に残していく
    const put = phase(rise, .03, .19)
    book.position.set(0, .418 + breath * .002 * read, -.172).lerp(rested, put)
    book.position.y += Math.sin(Math.PI * put) * .07
    held.setFromAxisAngle(R, .87).slerp(laid, put)
    const raise = leafing > 0 ? Math.sin(Math.PI * clamp(leafing, 0, 1)) : 0
    const grips = (['L', 'R'] as const).map((s, i) => {
      const e = i * 2 - 1, raised = s === 'L' ? raise : 0
      return {
        along: V(-e * .93, -.05, -.36 - raised * .3).applyQuaternion(held).normalize(), palm: V(0, 1, 0).applyQuaternion(held),
        wrist: V(e * (.155 + raised * .012), -.022 + raised * .03, .062 - raised * .03).applyQuaternion(held).add(book.position),
      }
    })
    book.quaternion.copy(held)

    const pull = bump(rise, .07, .3)
    for (const [s, e, rest] of [['L', -1, L], ['R', 1, R]] as const) {
      pose(`${s}_Shoulder`, chest.q)
      const shoulder = place(joint(`${s}_UpperArm`)), grip = grips[+(s === 'R')]
      const free = s === 'L' ? phase(rise, .02, .13) : phase(rise, .17, .27)
      // 離した手は毛布をよけ、腰の脇に突いてから、立つと自然に下ろす
      const side = V(e * .225, .105, -.07), talking = s === 'R' ? talk * lift * .8 : 0
      if (s === 'L') side.lerp(V(-.11, .4, -.34), pull)
      side.lerp(V(e * .07, .205, -.25), resting)
      const arm = Math.cos(beat) * e * gait
      const hang = V(shoulder.x + e * (.085 - sway * e * .006), shoulder.y - .452 + breath * .003, shoulder.z - .055 + Math.sin(clock * .5 + e) * .004 + arm * .17)
      hang.lerp(V(shoulder.x + .05, shoulder.y - .2 + Math.sin(clock * 2.1) * .012, shoulder.z - .27), talking)
      const wrist = grip.wrist.lerp(side, free).lerp(hang, upright)
      const along = grip.along.lerp(V(e * lerp(.25, -.5, resting), lerp(-.25, -.12, resting), -.95), free).lerp(V(e * .04, -1, -.16 + arm * .25).lerp(V(-.25, .5, -.8), talking), upright).normalize()
      const palm = grip.palm.lerp(V(0, -1, -.25), free).lerp(V(-e, -.05, .25).lerp(V(-.6, .75, .3), talking), upright)
      const elbow = V(e * .75, -1, .35).lerp(V(e * .6, -.2, 1), free).lerp(V(e * .35, -.25 * talking, 1), upright)
      const hail = s === 'R' ? Math.max(wave, peace) : 0
      if (hail > .001) {
        // 手のひらは相手に向ける
        const beat = Math.sin(clock * 9) * .34 * wave, to = yaw * .85, across = V(Math.cos(to), 0, -Math.sin(to))
        wrist.lerp(V(shoulder.x + lerp(.13, .06, peace) + beat * .12, shoulder.y + lerp(.1, .06, peace), shoulder.z - .2), hail)
        along.lerp(across.multiplyScalar(beat + lerp(.12, -.06, peace)).add(V(0, 1, -.1)), hail).normalize()
        palm.lerp(V(-Math.sin(to), -.08, -Math.cos(to)), hail)
        elbow.lerp(V(.75, -1, .1), hail)
      }
      // 瓶は親指側を上にして、手のひらを内へ向けて握る
      if (s === 'R' && hold > .001) {
        wrist.lerp(V(shoulder.x - .01, shoulder.y - .37 + bump(clamp(capping / 1.3, 0, 1), 0, 1) * .1, shoulder.z - .21), hold)
        along.lerp(V(-.1, -.05, -1), hold).normalize()
        palm.lerp(V(-1, 0, -.1), hold)
        elbow.lerp(V(.35, -1, .5), hold)
      }
      const drinking = s === 'R' && sip >= 0 ? bump(clamp(sip / 2.9, 0, 1), 0, 1) ** .6 : 0
      if (drinking > .001) {
        // 口に瓶の口を当て、底を持ち上げていく
        const tip = lerp(1.25, 1.95, smoothstep(sip, .6, 2.2)), up = V(0, Math.cos(tip), Math.sin(tip)).applyQuaternion(headTilt.setFromAxisAngle(R, euler.x))
        const mouth = tmp.copy(joint('C_Head').p).add(V(0, -.004, -.097).applyQuaternion(headQ)).addScaledVector(up, .004)
        const side = up.clone(), inward = V(-1, 0, 0), toward = inward.clone().cross(side).normalize()
        const fist = mouth.clone().addScaledVector(side, -.07)
        lips.copy(mouth)
        wrist.lerp(fist.addScaledVector(toward, -.055).addScaledVector(inward, -.03).add(mend), drinking)
        along.lerp(toward, drinking).normalize()
        palm.lerp(inward, drinking)
        elbow.lerp(V(.55, -1, -.5), drinking)
      }
      const opening = s === 'L' && capping >= 0 ? bump(clamp(capping / 1.3, 0, 1), 0, 1) ** .5 : 0
      if (opening > .001 && carry) {
        // 左手で蓋をつまんでひねる
        const top = tmp.copy(clasp).addScaledVector(upright2, .075), turn = Math.sin(smoothstep(capping, .35, .95) * Math.PI * 3) * .5
        wrist.lerp(V(top.x + .05, top.y + .05, top.z + .03), opening)
        along.lerp(V(.8, -.5, -.3).applyAxisAngle(up, turn), opening).normalize()
        palm.lerp(V(0, -1, 0), opening)
        elbow.lerp(V(-1, -.6, .2), opening)
      }
      if (s === hand && grab > .001) {
        const to = tmp.copy(knob ?? handle).applyMatrix4(toLocal)
        if (firm) {
          const a = V(-.12 * e, -.12, -1).normalize(), n = V(-e, 0, 0)
          wrist.lerp(to.addScaledVector(a, -.08).addScaledVector(n, -.03), grab)
          along.lerp(a, grab).normalize()
          palm.lerp(n, grab)
        } else {
          wrist.lerp(V(to.x, to.y, to.z + .1), grab)
          along.lerp(V(0, .1, -1), grab).normalize()
          palm.lerp(V(-.5 * e, -.85, 0), grab)
        }
        elbow.lerp(V(.6 * e, -1, .2), grab)
      }
      if (stretch > .001) {
        wrist.lerp(V(e * .07, shoulder.y + .44, shoulder.z + .02), stretch)
        along.lerp(V(-e * .35, 1, .1), stretch).normalize()
        palm.lerp(V(-e, 0, -.4), stretch)
        elbow.lerp(V(e, .3, .2), stretch)
      }
      reach([`${s}_UpperArm`, `${s}_LowerArm`, `${s}_Hand`], wrist, elbow, rest, s === 'L' ? down : up, s === 'L' ? palm : palm.clone().negate())
      pose(`${s}_Hand`, map(rest, down, along, palm))
      if (s === 'R' && carry) {
        // 指の付け根の並びから握りこぶしの向きを出し、瓶をそこへ収める
        const wristAt = place(joint('R_Hand')).clone(), mid = place(joint('R_Middle1')).clone().sub(wristAt)
        const across = place(joint('R_Index1')).clone().sub(place(joint('R_Little1'))), length = mid.length()
        mid.normalize()
        upright2.copy(across).addScaledVector(mid, -across.dot(mid)).normalize()
        const inside = upright2.clone().cross(mid)
        clasp.copy(wristAt).addScaledVector(mid, length * .95).addScaledVector(inside, .03)
        carry.position.copy(clasp).addScaledVector(upright2, -.058)
        carry.quaternion.setFromUnitVectors(up, upright2)
        // 狙いと実際の瓶の口のずれを、次の回で手の位置から差し引く
        if (sip >= 0) mend.add(tmp.copy(lips).sub(clasp).addScaledVector(upright2, -.069).multiplyScalar(.35))
        else mend.multiplyScalar(.9)
      }
    }
    slide(phase(rise, .09, .33))
    face.copy(joint('C_Head').p).add(tmp.set(0, .05, -.05)).applyMatrix4(group.matrix)
    if (rise) waist.set(0, .14, -.08).applyMatrix4(group.matrix)
    else waist.set(1.98, .74, -1.62)
  }

  const turnPage = () => {
    if (leafing > 0) return
    leafing = 1e-4
    wait = 11 + Math.random() * 5
  }
  // look を渡すと、話しながらそちらを見る
  const speak = (id: Line, look?: T.Vector3) => {
    line = id
    at = 0
    notice = Math.max(notice, takes[id].time + 1.4)
    sighted = look ? takes[id].time + .6 : 0
    if (look) sights.copy(look)
    sound.speak(id)
  }
  // 立つ場所は、相手から遠いほうを選ぶ
  const rouse = (viewer: T.Vector3) => {
    const room = (x: number) => Math.hypot(viewer.x - x, viewer.z - feet)
    spot = room(2.42) >= room(1.7) ? 2.42 : 1.7
    if (room(spot) < .5) return false
    goal = 1
    leafing = 0
    stand.set(spot, feet + .046)
    return true
  }
  const rest = () => {
    goal = 0
    bound = null
  }
  // 相手が行く手に立っている
  const barred = (viewer: T.Vector3) => {
    toward.set(viewer.x - stand.x, viewer.z - stand.y)
    const d = toward.length()
    return d < .62 && (viewer.y > roof.y) === topside && (topside || where(viewer.x, viewer.z) === area) && (toward.x * Math.sin(facing) + toward.y * Math.cos(facing)) / (d || 1) > .45
  }
  // 歩く。曲がる間は足をゆるめ、塞がれたら声をかけて待つ
  function stroll(dt: number, viewer: T.Vector3) {
    begged -= dt
    const next = path[0]
    let want = 0, d = 0, far = 0
    if (next && !perch) {
      d = Math.hypot(next[0] - stand.x, next[1] - stand.y)
      // 曲がり角の手前から次の道へ目標をずらし、立ち止まらずに弧を描いて曲がる
      let tx = next[0], ty = next[1]
      const after = path[1]
      if (after && d < .55) {
        const ax = after[0] - next[0], ay = after[1] - next[1], k = (.55 - d) / (Math.hypot(ax, ay) || 1)
        tx += ax * k
        ty += ay * k
      }
      const aim = Math.atan2(tx - stand.x, ty - stand.y), off = Math.abs(wrap(aim - facing)), last = path.length === 1
      far = after && d < 1.1 ? Math.atan2(after[0] - stand.x, after[1] - stand.y) : aim
      heading = last && d < .05 ? facing : aim
      want = pace * clamp(1.35 - off / .8, 0, 1)
      if (last) want = Math.min(want, Math.sqrt(1.8 * d) + .04)
      blocked = barred(viewer) ? blocked + dt : 0
      if (blocked && blocked < 9) want = 0
      if (blocked > .7 && begged < 0 && !line) {
        begged = 12
        speak('pardon')
      }
      d = Math.hypot(tx - stand.x, ty - stand.y)
      toward.set(tx - stand.x, ty - stand.y)
    } else if (bound !== null) heading = bound
    speed = damp(speed, want, 6, dt)
    // ゆっくりな時は歩幅も縮める
    span2 = cycle * lerp(.6, 1, clamp(speed / pace, 0, 1))
    peek = damp(peek, next && !perch ? clamp(wrap(far - facing) * .7, -.6, .6) : 0, 4, dt)
    if (next && !perch) {
      const go = Math.min(speed * dt, d)
      if (d > 1e-5) stand.addScaledVector(toward, go / d)
      const was = stride
      stride += go / span2
      if (Math.floor(stride * 2) !== Math.floor(was * 2)) steps.forEach(f => f())
      const left = Math.hypot(next[0] - stand.x, next[1] - stand.y)
      const after = path[1]
      // 角を回り込んだら、その角は済んだことにする
      if (left < (after ? .12 : .012) || after && left < .55 && Math.hypot(after[0] - stand.x, after[1] - stand.y) < Math.hypot(after[0] - next[0], after[1] - next[1])) path.shift()
    }
    gait = damp(gait, clamp(speed / .5, 0, 1), 8, dt)
    if (gait < .002) gait = 0
    area = topside ? 'roof' : where(stand.x, stand.y)
    ground = topside ? roof.y : damp(ground, stand.x > room.x1 + .07 ? -.06 : 0, 12, dt)
  }
  settle()

  return {
    group, props, face, lap, waist,
    get looking() { return gaze },
    get rise() { return rise },
    get busy() { return rise !== goal || path.length > 0 || hidden || perched !== perch > 0 || perch > 0 && perch < 1 },
    get standing() { return rise === 1 && goal === 1 && !path.length && !perch },
    get reading() { return rise === 0 && goal === 0 },
    get line() { return line },
    speak,
    wave() { waving = 2.2 },
    stretch() { if (rise === 1 && !perch) stretching = 4 },
    // 写真を撮られる間はこちらを見てピースする
    pose(on: boolean) { posing = on },
    leaf() {
      turnPage()
      sound.leaf()
    },
    get walking() { return path.length > 0 || bound !== null && Math.abs(wrap(bound - facing)) > .06 },
    get perched() { return perched && perch === 1 },
    get place() { return area },
    get hidden() { return hidden },
    // 屋上に居るかどうか
    get aloft() { return topside },
    // 階段を上り下りしたあと、別の場所に置き直す。top は屋上かどうか
    warp(x: number, z: number, yaw: number, top: boolean) {
      stand.set(x, z)
      facing = heading = yaw
      path = []
      bound = null
      topside = top
      ground = top ? roof.y : 0
      body.top = top
      area = top ? 'roof' : where(x, z)
    },
    get spot(): Step { return [spot, feet + .046] },
    outfits, steps,
    // 用事の最中かどうか。daily.ts が出し入れする
    errand: false,
    toggle(viewer: T.Vector3) {
      if (rise !== goal) return
      if (goal) rest()
      else if (!rouse(viewer)) return speak('space')
      speak(goal ? 'rise' : 'back')
    },
    rouse, rest,
    // 道筋に沿って歩き、着いたら end の方角を向く。方角は 0 が +z、π/2 が +x
    go(to: Step[], end: number | null = null) {
      path = [...to]
      bound = end
    },
    sit(on: boolean) {
      perched = on
    },
    hide(on: boolean) {
      hidden = on
    },
    // at を渡し続ければ、動く物にも手が付いていく。firm は瓶のように握る
    touch(at: T.Vector3 | null, side: 'L' | 'R' = 'R', grasp = false) {
      knob = at
      if (at) {
        handle.copy(at)
        hand = side
        firm = grasp
      }
    },
    hold(o: T.Object3D | null) {
      const was = carry
      if (o) group.attach(o)
      carry = o
      return was
    },
    drink() {
      sip = 0
    },
    uncap() {
      capping = 0
    },
    get sipping() { return sip >= 0 || capping >= 0 },
    // 姿を描かない間も、台詞の終わりだけは進める
    tick(dt: number) {
      if (!line) return
      at = sound.spoken() ?? at + dt
      if (at > takes[line].time) line = null
    },
    get holding() { return hold > .98 },
    update(dt: number, viewer: T.Vector3, awake: boolean) {
      clock += dt
      let moved = rise !== goal || perched !== perch > 0 || perch > 0 && perch < 1 || gait > 0
      // 座る前に、体の向きをベッドを背にした姿勢へ戻す
      if (moved && (goal || Math.abs(facing) < .015)) {
        if (!goal) facing = heading = 0
        rise = clamp(rise + (goal ? dt : -dt) / span, 0, 1)
      }
      if (rise === 1) {
        stroll(dt, viewer)
        // 椅子を背にしてから腰を下ろす
        if (!perched || !path.length && Math.abs(wrap(facing - chair.facing)) < .03) perch = clamp(perch + (perched ? dt : -dt) / 2.1, 0, 1)
      }
      body.x = stand.x
      body.z = rise && !hidden ? stand.y : 99
      grab = damp(grab, knob ? 1 : 0, 7, dt)
      hold = damp(hold, carry ? 1 : 0, 5, dt)
      if (hold < .002) hold = 0
      if (sip >= 0) {
        const was = sip
        sip += dt
        for (const t of [1.05, 1.5, 1.95]) if (was < t && sip >= t) sound.gulp()
        if (sip > 2.9) {
          sip = -1
          kept = 'happy'
          keep = 2.2
        }
      }
      if (capping >= 0) {
        const was = capping
        capping += dt
        if (was < .95 && capping >= .95 && carry) {
          sound.uncap()
          for (const m of carry.children) if (new T.Box3().setFromObject(m).min.y - carry.getWorldPosition(tmp).y > .1) m.visible = false
        }
        if (capping > 1.3) capping = -1
      }
      if (grab > .01 || hold > 0) moved = true
      eye.copy(joint('C_Head').p).add(tmp.set(0, .06, -.05))
      const far = group.worldToLocal(local.copy(viewer)).sub(eye).length(), range = lerp(1.75, 2.4, rise), near = awake && far < range
      // 近づいた人には一度顔を上げ、また本に戻る
      if (near && !close) notice = Math.max(notice, 2.8)
      close = awake && far < (close ? range + .45 : range)
      notice = Math.max(0, notice - dt)
      sighted = Math.max(0, sighted - dt)
      if (line) {
        at = sound.spoken() ?? at + dt
        if (at > takes[line].time) line = null
      }
      const track = line && takes[line].mouth
      talk = damp(talk, line ? 1 : 0, 5, dt)
      waving = Math.max(0, waving - dt)
      stretching = goal ? Math.max(0, stretching - dt) : 0
      const facingYou = posing && near && !sighted && rise === goal && !path.length
      if (facingYou) notice = Math.max(notice, .5)
      wave = damp(wave, waving > 0 && rise === goal ? 1 : 0, 6, dt)
      stretch = damp(stretch, stretching > 0 ? 1 : 0, 3, dt)
      const was = peace
      peace = damp(peace, facingYou ? 1 : 0, 5, dt)
      if (peace > .001 || was > .001) victory(peace)
      if (sighted) group.worldToLocal(local.copy(sights)).sub(eye)
      const aside = Math.atan2(-local.x, -local.z)
      yaw = damp(yaw, clamp(aside, -1.15, 1.15), 5, dt)
      pitch = damp(pitch, clamp(Math.atan2(local.y, Math.hypot(local.x, local.z)), -.5, .6), 5, dt)
      if (rise === 1 && close && !path.length) notice = Math.max(notice, .5)
      const cue = line && !rise ? aloud[line] : undefined
      onBook = !!cue && at > cue[0] && at < cue[1]
      const watch = notice > 0 && Math.abs(aside) < 2.2 && (rise === 0 || rise === 1) && !onBook
      gaze = damp(gaze, watch ? 1 : 0, notice > 0 ? 4.5 : 2.6, dt)
      // 首だけで追えない時は、足を踏みかえて向き直る
      if (!goal) heading = 0
      else if (rise === 1 && notice > 0 && Math.abs(aside) > .7 && !path.length && bound === null) heading = facing + aside
      const left = wrap(heading - facing)
      if (rise === 1 && Math.abs(left) > .004) {
        facing = wrap(facing + (path.length ? clamp(left * 7, -3.2, 3.2) : clamp(left * 3.2, -1.9, 1.9)) * dt)
        if (gait < .2) stride += dt * 1.5 * Math.min(1, Math.abs(left) * 4)
        moved = true
      } else if (!gait) stride = 0

      blink -= dt
      if (blink < 0) {
        shut = 1
        blink = 1.8 + Math.random() * 3.6
      }
      shut = Math.max(0, shut - dt / .2)
      const gulping = sip >= 0 ? bump(clamp(sip / 2.9, 0, 1), 0, 1) * smoothstep(sip, .5, 1) : 0
      express('Blink', Math.max(.22 * (1 - gaze) * (1 - rise), smoothstep(Math.sin(shut * Math.PI), 0, .8), gulping * .8) * (1 - wink * 2))
      // 声の強さ。急に強まった所を重音とみなす
      let open = 0
      for (const key of sounds) {
        const v = track?.[key] ? shape(track[key], at) : 0
        open += v
        express(key, v * .85)
      }
      loud = damp(loud, open, 16, dt)
      slow = damp(slow, open, 2.5, dt)
      // 息継ぎで目を閉じ、たまに視線を外す
      hush = line && open < .03 ? hush + dt : 0
      if (hush > .16 && hush - dt <= .16) {
        if (Math.random() < (kept === 'eerie' ? .15 : .45)) shut = 1
        tilt = (Math.random() - .5) * .08
        if (line && takes[line].time > 3 && Math.random() < .35 && !aloud[line]) glanceTo = (Math.random() < .5 ? -1 : 1) * (.5 + Math.random() * .5)
      }
      if (glanceTo && hush === 0 && Math.random() < dt * 1.5) glanceTo = 0
      glance = damp(glance, line ? glanceTo : 0, 6, dt)
      if (!line) glanceTo = 0
      // 言い終えたら小さくうなずき、少しの間その気持ちを顔に残す
      if (line) {
        kept = feelAt(line, at)
        keep = 1.6
      } else keep = Math.max(0, keep - dt)
      if (spoke && !line) {
        nodding = .55
        if (winks.has(spoke)) wink = .45
      }
      spoke = line
      nodding = Math.max(0, nodding - dt)
      nod = Math.sin(Math.PI * nodding / .55) * .07
      wink = Math.max(0, wink - dt)
      const feel: Partial<Record<string, number>> = keep > 0 ? looks[kept] : {}, held = smoothstep(keep, 0, 1.6), lip = 1 - clamp(loud * 1.3, 0, .75)
      for (const k of faceKeys) {
        let goalOf = (feel[k] ?? 0) * held
        if (k === 'Fun') goalOf = lerp(.2 + gaze * .35, feel.Fun ?? 0, held) * (1 - talk * .35)
        if (k.startsWith('MTH')) goalOf *= lip
        shown[k] = damp(shown[k], goalOf + (k === 'EYE_Spread' ? Math.max(0, loud - slow) * .3 : 0), 7, dt)
        express(k, shown[k])
      }
      express('EYE_Close_L', smoothstep(Math.sin(Math.PI * wink / .45), 0, .7))
      tilted = damp(tilted, ((feel.tilt ?? 0) + tilt * talk) * held, 3, dt)
      chin = damp(chin, (feel.chin ?? 0) * held, 3, dt)
      averted = damp(averted, (feel.turn ?? 0) * held, 3, dt)

      if (gaze < .2 && !rise) wait -= dt
      if (wait < 0) turnPage()
      if (leafing > 0) leafing += dt / 1.15
      if (leafing > 1) leafing = 0
      page.visible = leafing > 0
      if (page.visible) bend(smoothstep(leafing, 0, 1))
      settle()
      return moved || wave > .02 || stretch > .02 || peace > .02 && peace < .98
    },
  }
}
export type Reader = ReturnType<typeof reader>

// 「それ」の体。妹か画家の姿を借り、遠くでは人に、近くでは人でないものに見える
import * as T from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { dot, float, max, mix, normalWorld, positionWorld, sin, smoothstep as edge, texture, uniform, uv, vec3, vec4 } from 'three/tsl'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { skeleton } from '../figure'
import { casts } from '../lighting'
import { torchLight } from '../materials'
import { onlyMirror } from '../mirror'
import type { Who } from './case'

const { clamp, damp, lerp, smoothstep, euclideanModulo } = T.MathUtils
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const L = V(-1, 0, 0), R = V(1, 0, 0), up = V(0, 1, 0), down = V(0, -1, 0), fore = V(0, 0, 1)
const spin = (axis: T.Vector3, a: number) => new T.Quaternion().setFromAxisAngle(axis, a)
export const wrap = (a: number) => euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI
// 腰と足首の高さ
const build: Record<Who, { hips: number, ankle: number }> = { sister: { hips: .895, ankle: .092 }, painter: { hips: .872, ankle: .118 } }

// 受ける光は、その場の薄明かり、いちばん近い灯り、懐中電灯だけ。どの部屋でも同じ材質で済む
const glim = uniform(new T.Vector3(.02, .02, .025)), lampAt = uniform(new T.Vector3(0, 2.3, 0)), lampTint = uniform(new T.Vector3())
const pale = uniform(0), hollow = uniform(0), ink = uniform(0)
// 両目の位置と、頭の右と下。目のまわりの隈と、流れ落ちる水の跡に使う
const sockets = [uniform(new T.Vector3()), uniform(new T.Vector3())], across = uniform(new T.Vector3(1, 0, 0)), below = uniform(new T.Vector3(0, -1, 0))
function skin(m: T.MeshStandardMaterial) {
  const name = m.name, out = new MeshBasicNodeMaterial({ transparent: m.transparent, alphaTest: m.alphaTest, side: m.side, depthWrite: !m.transparent })
  const t: any = m.map ? texture(m.map, uv()) : vec4(1), n: any = normalWorld
  let base: any = t.rgb.mul(vec3(m.color.r, m.color.g, m.color.b))
  if (name.includes('SKIN')) {
    base = mix(base, vec3(dot(base, vec3(.3, .6, .1))).mul(vec3(.86, .9, .88)), pale.mul(.7))
    for (const [i, eye] of sockets.entries()) {
      const off: any = positionWorld.sub(eye), u: any = dot(off, across), v: any = dot(off, below), away: any = off.length()
      // 落ちくぼんだ隈。下の方へ長く伸びる
      const hole: any = edge(.034, .012, u.mul(u).add(v.sub(.004).mul(v.sub(.004)).mul(1.5)).sqrt())
      // 目尻から顎へ垂れた、黒い水の筋
      const bend: any = sin(v.mul(70).add(i * 2.4)).mul(.0022), run: any = edge(.0052, .0012, u.sub(bend).add(i ? -.004 : .005).abs().sub(v.mul(-.012))).mul(edge(.004, .016, v)).mul(edge(i ? .088 : .062, i ? .05 : .03, v))
      base = base.mul(max(hole.mul(.82), run.mul(.8)).mul(hollow).mul(edge(.13, .1, away)).oneMinus())
    }
  }
  else if (name.includes('EyeIris') || name.includes('EyeWhite')) base = base.mul(hollow.mul(name.includes('Iris') ? .97 : .9).oneMinus())
  // 服と髪は水を吸ったように、色が抜けて黒ずむ
  else base = mix(base, mix(base, vec3(dot(base, vec3(.3, .6, .1))), .72).mul(vec3(.4, .43, .45)), pale)
  const to: any = lampAt.sub(positionWorld), away: any = dot(to, to), lamp = lampTint.mul(max(0, dot(n, to.div(away.sqrt())).mul(.86).add(.14))).div(away.add(.25))
  const light: any = glim.mul(n.y.mul(.3).add(.7)).add(lamp).add(torchLight(n).mul(1 / Math.PI))
  out.colorNode = vec4(base.mul(light).mul(ink.oneMinus()), t.a.mul(float(m.opacity)))
  out.name = name
  return out
}

export type Stance = 'stand' | 'walk' | 'crawl' | 'squat' | 'peer' | 'reach'

export function thing(models: Record<Who, GLTF>) {
  const group = new T.Group(), bodies = Object.fromEntries(Object.entries(models).map(([who, gltf]) => {
    const figure = gltf.scene, rig = skeleton(figure), faces: T.SkinnedMesh[] = [], glints: T.Object3D[] = [], tongues: T.Object3D[] = [], made = new Map<T.Material, T.Material>()
    figure.traverse(o => {
      if (!(o instanceof T.SkinnedMesh)) return
      const m = o.material as T.MeshStandardMaterial
      if (!made.has(m)) made.set(m, skin(m))
      o.material = made.get(m)!
      o.frustumCulled = false
      o.castShadow = !m.transparent
      if (o.morphTargetDictionary) faces.push(o)
      if (m.name.includes('Highlight')) glints.push(o)
      if (m.name.includes('FaceMouth')) tongues.push(o)
      if (m.transparent) o.renderOrder = m.name.includes('Highlight') ? 2 : 1
      for (const k of ['home', 'hall', 'bath', 'atelier', 'washitsu', 'darkroom'] as const) o.layers.enable(casts[k])
    })
    const skirts = ['L', 'R'].flatMap(s => ['Back', 'Front', 'Side'].map(k => figure.getObjectByName(`J_Sec_${s}_Skirt${k}`))).filter(o => !!o)
    const hair = rig.joint('C_Head').bone.children.filter(o => o.name.startsWith('HairJoint'))
    // 伸ばす骨。指は細長くなる
    const long = [['LowerArm', 1.34], ['Hand', 1.38], ...['Index', 'Middle', 'Ring', 'Little'].flatMap(f => [[f + '2', 1.55], [f + '3', 1.6]]), ['LowerLeg', 1.06]] as [string, number][]
    const bones = [...(['L', 'R'].flatMap(s => long.map(([n, k]) => [`${s}_${n}`, k])) as [string, number][]), ['C_Neck', 1.12], ['C_Head', 1.75]] as [string, number][]
    const limbs = bones.map(([n, k]) => ({ j: rig.joint(n), k, rest: rig.joint(n).rest.clone() }))
    figure.visible = false
    group.add(figure)
    return [who, { figure, ...rig, faces, glints, tongues, hair, skirts, limbs, ...build[who as Who], eyes: ['L', 'R'].map(s => figure.getObjectByName(`J_Adj_${s}_FaceEye`)!) }]
  })) as unknown as Record<Who, ReturnType<typeof skeleton> & { figure: T.Object3D, faces: T.SkinnedMesh[], glints: T.Object3D[], tongues: T.Object3D[], hair: T.Object3D[], skirts: T.Object3D[], limbs: { j: ReturnType<ReturnType<typeof skeleton>['joint']>, k: number, rest: T.Vector3 }[], hips: number, ankle: number, eyes: T.Object3D[] }>
  let who: Who = 'sister', clock = Math.random() * 50, stance: Stance = 'stand', stride = 0, low = 0, squat = 0, lean = 0, grab = 0, gait = 0, held = 0
  // wrong は人からの外れ具合。gaze は首が向く先、turn は首だけで回れる限り
  let wrong = 0, grin = 0, jaw = 0, headTo: T.Vector3 | null = null, roll = 0, rollTo = 0, yaw = 0, pitch = 0, limp = 0, ceiling = false, twitch = 0
  const at = V(0, 0, 0), face = V(0, 1.5, 0), chest = V(0, 1.2, 0), inv = new T.Matrix4(), tmp = V(0, 0, 0), euler = new T.Euler(0, 0, 0, 'YXZ')
  let facing = 0
  // 閉まる戸の縁に掛けた両手。at は戸の合わせ目、half は隙間の半分
  let grip: { at: T.Vector3, half: number } | null = null

  const express = (key: string, value: number) => {
    for (const f of bodies[who].faces) {
      const i = f.morphTargetDictionary![key]
      if (i !== undefined) f.morphTargetInfluences![i] = value
    }
  }

  function settle(now = false) {
    const b = bodies[who], { joint, pose, place, map, reach } = b
    for (const { j, k, rest } of b.limbs) j.bone.position.copy(j.rest.copy(rest).multiplyScalar(lerp(1, k, wrong)))
    for (const g of b.glints) g.visible = wrong < .5
    // 舌も歯も無い。口はただの穴になる
    for (const g of b.tongues) g.visible = wrong < .8
    group.position.copy(at)
    group.rotation.set(0, facing, ceiling ? Math.PI : 0)
    if (ceiling) group.position.y += 2.3
    group.updateMatrixWorld()
    inv.copy(group.matrixWorld).invert()

    const beat = stride * Math.PI * 2, breath = Math.sin(clock * 1.1), shiver = wrong * twitch
    // 腰。這う時は床すれすれ、しゃがむ時は踵の上
    const hipY = lerp(lerp(b.hips - .035 * gait * (1 - Math.cos(beat * 2)) / 2 - .03 * wrong, .33, squat), .4 + Math.sin(beat * 2) * .02, low), hipZ = lerp(lerp(.004 + lean * .16, .12, squat), .3, low)
    joint('C_Hips').bone.position.copy(joint('C_Hips').p.set(Math.sin(beat) * .02 * gait * (1 + limp * 2), hipY, hipZ))
    const bend = (tall: number, crouched: number, crawl: number) => lerp(lerp(tall - lean * .17, crouched, squat), crawl, low)
    const side = spin(fore, Math.sin(beat) * (.03 + limp * .12) * gait + Math.sin(beat) * .16 * low + shiver * .05)
    const coil = spin(up, Math.cos(beat) * .1 * gait + Math.cos(beat) * .2 * low)
    pose('C_Hips', spin(R, bend(-.02 - wrong * .05, -.25, -1.28)).multiply(coil).multiply(side))
    pose('C_Spine', spin(R, bend(.02 - wrong * .14, -.55, -1.42)).multiply(side))
    pose('C_Chest', spin(R, bend(.05 - wrong * .24, -.8, -1.5) + breath * .012))
    const torso = pose('C_UpperChest', spin(R, bend(-.01 - wrong * .3, -.9, -1.46) + breath * .016).multiply(coil.clone().invert()))

    // 足
    for (const [s, e] of [['L', -1], ['R', 1]] as const) {
      const t = euclideanModulo(stride + (e > 0 ? 0 : .5), 1), air = Math.max(0, (t - .6) / .4), off = t > .6
      const span = .3 * (1 - limp * .5 * +(e > 0)), step = off ? lerp(span, -span, smoothstep(air, 0, 1)) : lerp(-span, span, t / .6), lift = off ? Math.sin(Math.PI * air) * (limp && e > 0 ? .015 : .07) : 0
      const foot = V(e * lerp(.08, .12, wrong), b.ankle + lift * gait, .012 + step * gait)
      foot.lerp(V(e * .24, b.ankle, -.02), squat)
      foot.lerp(V(e * .33, b.ankle + (off ? Math.sin(Math.PI * air) * .11 : 0), .42 + step * .85), low)
      const knee = V(e * .1, .3, -1).lerp(V(e * .9, .6, -1), Math.max(squat, low))
      reach([`${s}_UpperLeg`, `${s}_LowerLeg`, `${s}_Foot`], foot, knee, down, L)
      pose(`${s}_Foot`, spin(up, -e * lerp(.12, wrong ? .5 : .12, Math.max(low, squat))).multiply(spin(R, off ? -.4 * Math.sin(Math.PI * air) * gait : 0)))
    }

    // 首。体が背を向けていても、顔だけはこちらを追う
    const head = joint('C_Head')
    tmp.copy(place(joint('C_Neck'))).add(V(0, .1, 0))
    let yawTo = 0, pitchTo = 0
    if (headTo) {
      const see = headTo.clone().applyMatrix4(inv).sub(tmp)
      yawTo = Math.atan2(-see.x, -see.z)
      pitchTo = clamp(Math.atan2(see.y, Math.hypot(see.x, see.z)), -.9, .9)
      const most = lerp(1.1, Math.PI, wrong)
      yawTo = clamp(yawTo, -most, most)
    }
    yaw += wrap(yawTo - yaw) * (now ? 1 : .5)
    pitch = lerp(pitch, pitchTo, now ? 1 : .5)
    const headQ = new T.Quaternion().setFromEuler(euler.set(pitch + shiver * .12, yaw + shiver * .1, roll * wrong))
    pose('C_Neck', torso.q.clone().slerp(headQ, lerp(.5, .35, low)))
    pose('C_Head', headQ)
    for (const o of b.eyes) o.rotation.set(0, 0, 0)
    for (const o of b.hair) o.rotation.x = clamp(-pitch * .5 - low * .35, -.7, .4)
    for (const o of b.skirts) o.rotation.x = -Math.max(low * .7, squat * .5)

    // 腕。人なら振る。それは振らずにぶら下げる
    for (const [s, e, rest] of [['L', -1, L], ['R', 1, R]] as const) {
      pose(`${s}_Shoulder`, torso.q)
      const arm = place(joint(`${s}_UpperArm`)), size = lerp(1, 1.36, wrong), swing = Math.cos(beat) * e * gait * (1 - wrong * .85), t = euclideanModulo(stride + (e > 0 ? .5 : 0), 1), off = t > .6, air = Math.max(0, (t - .6) / .4)
      const wrist = V(arm.x + e * lerp(.08, .03, wrong), arm.y - .45 * size, arm.z - .05 + swing * .17 - wrong * .06)
      const along = V(e * .04, -1, -.12 + swing * .25), palm = V(-e, -.05, .25), elbow = V(e * .35, -.2, 1)
      if (squat) {
        wrist.lerp(V(e * .2, .1, -.42), squat)
        along.lerp(V(-e * .1, -.75, -.7), squat)
        palm.lerp(V(0, -.7, .7), squat)
        elbow.lerp(V(e * 1.2, .5, .4), squat)
      }
      if (low) {
        const step = off ? lerp(.3, -.3, smoothstep(air, 0, 1)) : lerp(-.3, .3, t / .6)
        wrist.lerp(V(e * .3, .075 + (off ? Math.sin(Math.PI * air) * .16 : 0), -.72 + step * .8), low)
        along.lerp(V(e * .15, -.25, -1), low)
        palm.lerp(V(0, -1, .1), low)
        // 肘は背中より高く張る
        elbow.lerp(V(e * .9, 1.4, .5), low)
      }
      if (grab) {
        const goal = headTo ? headTo.clone().applyMatrix4(inv) : V(0, 1.4, -.8)
        wrist.lerp(goal.add(V(e * .13, -.03, .12)), grab)
        along.lerp(goal.clone().sub(arm).normalize(), grab)
        palm.lerp(V(-e, -.1, -.2), grab)
        elbow.lerp(V(e, .1, .3), grab)
      }
      if (grip) {
        // 手首は隙間を通り、指だけがこちら側の面に張り付く。左右の高さは揃えない
        const seam = grip.at.clone().applyMatrix4(inv)
        wrist.set(seam.x + e * (grip.half - .012), seam.y + e * .09, seam.z)
        along.set(e, .1 - e * .12, .02)
        palm.set(0, 0, 1)
        elbow.set(e * .6, -1, .4)
      }
      along.normalize()
      reach([`${s}_UpperArm`, `${s}_LowerArm`, `${s}_Hand`], wrist, elbow, rest, s === 'L' ? down : up, s === 'L' ? palm : palm.clone().negate())
      pose(`${s}_Hand`, map(rest, down, along, palm))
      const thumb = joint(`${s}_Thumb1`).bone
      thumb.userData.rest ??= thumb.quaternion.clone()
      thumb.quaternion.copy(thumb.userData.rest)
      if (grip) thumb.rotateY(e * .9)
      const curl = grip ? .06 + .05 * Math.sin(clock * 9 + e) : lerp(lerp(.16, .3 + Math.sin(clock * .7 + e) * .12, wrong), .1, Math.max(low, grab)) * (1 + held)
      for (const [i, f] of ['Index', 'Middle', 'Ring', 'Little'].entries()) for (let k = 1; k <= 3; k++) joint(`${s}_${f}${k}`).bone.rotation.set(0, k === 1 ? -e * (.1 - i * .07) * (1 + wrong * 1.6) : 0, -e * (curl + i * .04))
    }
    // 顔。まばたきをしない
    express('Blink', 0)
    express('EYE_Spread', wrong)
    express('MTH_Fun', grin * 1.15)
    express('Fun', grin * .25)
    express('A', jaw)
    express('O', jaw * .5)
    face.copy(head.p).add(tmp.set(0, .05, -.06).applyQuaternion(headQ)).applyMatrix4(group.matrixWorld)
    chest.copy(torso.p).applyMatrix4(group.matrixWorld)
    b.figure.updateWorldMatrix(false, true)
    b.eyes.forEach((o, i) => o.getWorldPosition(sockets[i].value))
    tmp.set(1, 0, 0).applyQuaternion(headQ).transformDirection(group.matrixWorld)
    across.value.copy(tmp)
    below.value.copy(tmp.set(0, -1, 0).applyQuaternion(headQ).transformDirection(group.matrixWorld))
  }

  let owed = 0
  const api = {
    group, at, face, chest,
    get who() { return who },
    get facing() { return facing },
    set facing(a: number) { facing = a },
    get stance() { return stance },
    get wrong() { return wrong },
    // いま着いた足。左 -1、右 1
    get side() { return Math.floor(stride * 2) % 2 ? -1 : 1 },
    // 姿を借りる。wrong は 0 で人、1 で人でないもの
    wear(next: Who, k: number) {
      who = next
      wrong = k
      pale.value = k * .9
      hollow.value = smoothstep(k, .55, 1)
      for (const [n, b] of Object.entries(bodies)) b.figure.visible = n === who
    },
    pose(next: Stance, now = false) {
      grip = null
      stance = next
      if (!now) return
      low = +(next === 'crawl')
      squat = +(next === 'squat')
      lean = +(next === 'peer')
      grab = +(next === 'reach')
      gait = +(next === 'walk')
    },
    look(at: T.Vector3 | null, tilt = roll) {
      headTo = at
      rollTo = tilt
    },
    mouth(g: number, j = 0) {
      grin = g
      jaw = j
    },
    set limp(k: number) { limp = k },
    set grip(g: typeof grip) { grip = g },
    set ceiling(on: boolean) { ceiling = on },
    set ink(k: number) { ink.value = k },
    // 進んだ距離だけ脚を送る。足が着くたびに true
    walk(d: number) {
      const was = stride
      stride += d / (stance === 'crawl' ? 1.05 : .98)
      return Math.floor(stride * 2) !== Math.floor(was * 2)
    },
    // その場の明るさ
    light(ambient: T.Vector3Like, lamp: T.Vector3 | null, tint: T.Vector3Like) {
      glim.value.copy(ambient as T.Vector3)
      if (lamp) lampAt.value.copy(lamp)
      lamp ? lampTint.value.copy(tint as T.Vector3) : lampTint.value.setScalar(0)
    },
    // 鏡にだけ写す
    set mirrored(on: boolean) {
      group.traverse(o => {
        if (!(o instanceof T.SkinnedMesh)) return
        if (on) o.layers.set(onlyMirror)
        else {
          o.layers.set(0)
          for (const k of ['home', 'hall', 'bath', 'atelier', 'washitsu', 'darkroom'] as const) o.layers.enable(casts[k])
        }
      })
    },
    // choppy の間は、こま送りのように飛び飛びに動く
    update(dt: number, choppy = false, snap = false) {
      clock += dt
      owed += dt
      if (snap || !choppy) held = 0
      if (choppy && !snap && owed < held) return
      const t = snap ? 99 : owed
      owed = 0
      held = choppy ? .05 + Math.random() * .09 : 0
      twitch = Math.random() < .12 ? (Math.random() - .5) * 2 : twitch * .4
      low = damp(low, +(stance === 'crawl'), 6, t)
      squat = damp(squat, +(stance === 'squat'), 6, t)
      lean = damp(lean, +(stance === 'peer'), 5, t)
      grab = damp(grab, +(stance === 'reach'), 7, t)
      gait = damp(gait, +(stance === 'walk'), 8, t)
      roll = damp(roll, rollTo, 5, t)
      settle(snap)
    },
  }
  api.wear('sister', 0)
  settle()
  return api
}
export type Thing = ReturnType<typeof thing>

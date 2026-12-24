// VRoid の骨組みで立つ人物（妹、401 の画家）に共通の、骨の求解と表情
import * as T from 'three'

const { clamp } = T.MathUtils

type Joint = { bone: T.Object3D, up: Joint | null, rest: T.Vector3, p: T.Vector3, q: T.Quaternion }

// 骨は初期姿勢で回転を持たない。向きはすべて人物の座標で決め、親の分を差し引いて渡す。正面は -z、左手は -x
export function skeleton(root: T.Object3D) {
  const joints = new Map<string, Joint>()
  const joint = (name: string): Joint => {
    if (!joints.has(name)) {
      const bone = root.getObjectByName('J_Bip_' + name)!, up = bone.parent!.name.replace('J_Bip_', '')
      joints.set(name, { bone, up: up === 'Root' || name === 'C_Hips' ? null : joint(up), rest: bone.position.clone(), p: new T.Vector3(), q: new T.Quaternion() })
    }
    return joints.get(name)!
  }
  const inverse = new T.Quaternion(), m = new T.Matrix4(), side = new T.Vector3(), flat = new T.Vector3()
  const place = (j: Joint) => j.up ? j.p.copy(j.rest).applyQuaternion(j.up.q).add(j.up.p) : j.p
  const pose = (name: string, q: T.Quaternion) => {
    const j = joint(name)
    place(j)
    j.q.copy(q)
    if (j.up) j.bone.quaternion.copy(inverse.copy(j.up.q).invert()).multiply(q)
    else j.bone.quaternion.copy(q)
    return j
  }
  const frame = (along: T.Vector3, normal: T.Vector3) => {
    flat.copy(normal).addScaledVector(along, -normal.dot(along)).normalize()
    return new T.Quaternion().setFromRotationMatrix(m.makeBasis(along, flat, side.crossVectors(along, flat)))
  }
  // 初期の向き from と面 face を、to と onto に重ねる回転
  const map = (from: T.Vector3, face: T.Vector3, to: T.Vector3, onto: T.Vector3) => frame(to, onto).multiply(frame(from, face).invert())
  // 二本の骨で goal に届かせる。pole は肘や膝を張り出す向き
  function reach([a, b, c]: string[], goal: T.Vector3, pole: T.Vector3, from: T.Vector3, face: T.Vector3, twist?: T.Vector3) {
    const A = joint(a), B = joint(b), C = joint(c), l1 = B.rest.length(), l2 = C.rest.length()
    place(A)
    const to = goal.clone().sub(A.p), d = clamp(to.length(), .05, (l1 + l2) * .998)
    to.normalize()
    const out = pole.clone().addScaledVector(to, -pole.dot(to)).normalize()
    const k = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), first = to.clone().multiplyScalar(k).addScaledVector(out, Math.sqrt(Math.max(0, 1 - k * k)))
    const second = to.clone().multiplyScalar(d).addScaledVector(first, -l1).normalize()
    const hinge = first.clone().cross(second).normalize()
    pose(a, map(from, face, first, hinge))
    pose(b, map(from, face, second, twist ? hinge.clone().lerp(twist, .55) : hinge))
    place(C)
  }
  return { joint, pose, place, map, reach }
}

// 気持ちごとの顔と首の傾げ方。口元の形は、口を開けている間は弱める
export const looks = {
  calm: { Fun: .25 },
  warm: { Fun: .42, MTH_Fun: .25, tilt: .05 },
  happy: { Fun: .35, MTH_Fun: .5, EYE_Joy: .42, chin: .03 },
  tease: { Fun: .5, MTH_Fun: .4, EYE_Joy: .18, tilt: .1 },
  surprise: { Surprised: .6, EYE_Spread: .7, chin: .06 },
  worry: { EYE_Sorrow: .7, MTH_Sorrow: .45, tilt: -.07, chin: -.04 },
  eerie: { EYE_Spread: .6, EYE_Sorrow: .3, MTH_Sorrow: .25, chin: -.11 },
  pout: { EYE_Angry: .55, MTH_Angry: .5, MTH_Sorrow: .15, tilt: -.06, turn: .14 },
  tired: { EYE_Sorrow: .32, Fun: .1, chin: -.03 },
} satisfies Record<string, Partial<Record<string, number>>>
export type Feel = keyof typeof looks
export const faceKeys = ['Fun', 'Surprised', 'EYE_Joy', 'EYE_Sorrow', 'EYE_Spread', 'EYE_Angry', 'MTH_Fun', 'MTH_Sorrow', 'MTH_Angry'] as const

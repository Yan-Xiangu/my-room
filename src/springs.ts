// 髪や裾の揺れ。骨の先に重りを付け、元の形へ戻るばねで引く。頭や体が動くと少し遅れて付いてくる
import * as T from 'three'

// rate は戻る速さ（rad/s）、damp は揺れの収まりやすさ、ease は根元と先が体の傾きに付いていかず垂れる割合、most は曲がりの上限（rad）、back は背中に垂れるもの
type Kind = { rate: number, damp: number, ease: [root: number, tip: number], most: [root: number, tip: number], back?: boolean }
type Link = { bone: T.Object3D, up: Link | null, q: T.Quaternion, p: T.Vector3, rest: T.Vector3, away: number, kind: Kind, ease: number, most: number, tail: T.Vector3, speed: T.Vector3 }
type Pose = { p: T.Vector3, q: T.Quaternion }

const step = 1 / 90

// group は人物の置き場所。anchor は根元の骨が付いている関節、body は垂れる時の基準と、めり込みを防ぐ胴
export function springs(group: T.Object3D, body: Pose, roots: { bones: T.Object3D[], anchor: Pose, kind: Kind }[]) {
  const links: { link: Link, anchor: Pose }[] = []
  for (const { bones, anchor, kind } of roots) for (const root of bones) {
    const chain: T.Object3D[] = []
    for (let b: T.Object3D | undefined = root; b; b = b.children.find(c => (c as T.Bone).isBone)) if (!b.name.endsWith('_end')) chain.push(b)
    let up: Link | null = null
    chain.forEach((bone, i) => {
      const next = bone.children.find(c => (c as T.Bone).isBone), rest = (next ?? bone).position.clone()
      const along = chain.length > 1 ? i / (chain.length - 1) : 0
      const link: Link = { bone, up, q: new T.Quaternion(), p: new T.Vector3(), rest, away: 0, kind, ease: T.MathUtils.lerp(...kind.ease, along), most: T.MathUtils.lerp(...kind.most, along), tail: new T.Vector3(), speed: new T.Vector3() }
      links.push({ link, anchor })
      up = link
    })
  }
  const base = new T.Quaternion(), swing = new T.Quaternion(), turn = new T.Quaternion(), back = new T.Quaternion()
  const aim = new T.Vector3(), dir = new T.Vector3(), want = new T.Vector3(), torso = new T.Vector3()
  let fresh = true

  // 人物の座標で、根元から順に骨の位置と元の向きを求める
  const root = ({ link: l, anchor }: { link: Link, anchor: Pose }) => {
    const from = l.up ?? anchor
    l.p.copy(l.bone.position).applyQuaternion(from.q).add(from.p)
    base.copy(from.q).slerp(body.q, l.ease)
    aim.copy(l.rest).applyQuaternion(base)
  }
  const aimAt = (l: Link) => {
    dir.copy(l.tail).applyMatrix4(inward).sub(l.p).normalize()
    want.copy(aim).normalize()
    // 元の向きから離れすぎないようにする
    const off = want.angleTo(dir)
    if (off > l.most) dir.lerpVectors(want, dir, l.most / off).normalize()
  }
  const inward = new T.Matrix4()

  function pass(h: number) {
    for (const item of links) {
      const { link: l } = item, long = l.rest.length()
      root(item)
      want.copy(l.p).add(aim).applyMatrix4(group.matrix)
      if (h) {
        l.speed.addScaledVector(want.sub(l.tail), l.kind.rate ** 2 * h).multiplyScalar(Math.exp(-2 * l.kind.damp * l.kind.rate * h))
        torso.copy(l.tail)
        l.tail.addScaledVector(l.speed, h)
      } else {
        l.tail.copy(want)
        l.speed.setScalar(0)
      }
      aimAt(l)
      // 背中に垂れる髪は、胴の後ろの面より前へ入れない。ばねの行き先がもっと前なら、そこまでは許す
      want.copy(l.p).addScaledVector(dir, long)
      if (l.away) {
        back.copy(body.q).invert()
        const line = Math.min(l.away, aim.add(l.p).sub(body.p).applyQuaternion(back).z), deep = line - aim.copy(want).sub(body.p).applyQuaternion(back).z
        if (deep > 0) {
          dir.copy(want.add(aim.set(0, 0, deep).applyQuaternion(body.q))).sub(l.p).normalize()
          want.copy(l.p).addScaledVector(dir, long)
        }
      }
      root(item)
      l.q.copy(swing.setFromUnitVectors(aim.normalize(), dir)).multiply(base)
      want.applyMatrix4(group.matrix)
      if (h) l.speed.copy(want).sub(torso).divideScalar(h)
      l.tail.copy(want)
    }
  }

  return {
    // 骨組みの姿勢を決めた後に呼ぶ
    update(dt: number) {
      inward.copy(group.matrix).invert()
      if (fresh || dt > .2) {
        pass(0)
        if (fresh) for (const { link: l } of links) {
          // 最初の姿勢で、胴の後ろへの離れ方を覚える
          if (!l.kind.back) continue
          aim.copy(l.p).add(want.copy(l.rest).applyQuaternion(l.q)).sub(body.p).applyQuaternion(back.copy(body.q).invert())
          l.away = aim.z * .9
        }
        fresh = false
      } else {
        // 一こまを等分する。端数を次へ回すと、こまごとに進む量が変わって震える
        const n = Math.ceil(dt / step)
        for (let i = 0; i < n; i++) pass(dt / n)
      }
      for (const { link: l, anchor } of links) l.bone.quaternion.copy(turn.copy((l.up ?? anchor).q).invert()).multiply(l.q)
    },
    // 検査用。骨ごとの先端の位置と、親の骨からの曲がり
    get tails() { return links.map(({ link: l }) => l.tail) },
    get bends() { return links.map(({ link: l }) => 2 * Math.acos(Math.min(1, Math.abs(l.bone.quaternion.w)))) },
  }
}

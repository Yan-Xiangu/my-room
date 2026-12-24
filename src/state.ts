import { uniform, renderGroup } from 'three/tsl'
import { Color, MathUtils, Vector3 } from 'three'

export const gain = (v: number) => uniform(v).setGroup(renderGroup)

// 目標値と現在値。現在値はシェーダーが直接読む
export const target = { night: 0, ceiling: 0, lamp: 0, door: 0, entry: 0, bath: 1, privy: 0, stall: 0, lid: 0, tap: 0, shower: 0, fan: 0,
  gateA: 0, gateW: 0, gateD: 0, atelier: 1, washitsu: 1, darkroom: 1, tv: 0, radio: 0, stir: 0,
  curtain: 0, fairy: 1, fridge: 0, oven: 0, sink: 0, stove: 0, cool: 0, hatch: 0, freezer: 0, lift: 0 }
export const live = {
  night: gain(0), ceiling: gain(0), lamp: gain(0), door: gain(0), entry: gain(0),
  bath: gain(1), privy: gain(0), stall: gain(0), lid: gain(0), tap: gain(0), shower: gain(0), fan: gain(0),
  gateA: gain(0), gateW: gain(0), gateD: gain(0), atelier: gain(1), washitsu: gain(1), darkroom: gain(1), tv: gain(0), radio: gain(0), stir: gain(0),
  curtain: gain(0), fairy: gain(1), fridge: gain(0), oven: gain(0), sink: gain(0), stove: gain(0), cool: gain(0), hatch: gain(0), freezer: gain(0), lift: gain(0),
}
// 廊下とかごの灯り。cab はかごの天井灯、flicker は 3 階の接触の悪い灯、tint は階ごとの色味、power は建物全体の電気
export const shine = { power: gain(1), cab: gain(1), flicker: gain(1), tint: uniform(new Color(1, 1, 1)).setGroup(renderGroup) }
// 第一夜で使う懐中電灯。普段は 0。at は光の出る所、to は照らす向き
export const torch = { on: gain(0), at: uniform(new Vector3()).setGroup(renderGroup), to: uniform(new Vector3(0, 0, -1)).setGroup(renderGroup) }
// 自分の階に居ない間は 1。4 階の部屋の明かりや音を止める
export const away = gain(0)
// 印画紙に像が浮かぶ度合い
export const develop = gain(0)
// 電子レンジの中の牛乳の温まり具合
export const steamy = gain(0)
// 部屋ごとの戸と灯りの鍵
export const gates = { bath: 'privy', atelier: 'gateA', washitsu: 'gateW', darkroom: 'gateD' } as const
// 水まわりの経過。water.ts が毎フレーム進める
export const wash = {
  clock: gain(0), steam: gain(0), soak: gain(0), level: gain(0), fill: gain(0), swirl: gain(0), dip: gain(0), spout: gain(0), wipe: gain(0),
}
type Key = keyof typeof target

const rate: Record<Key, number> = { night: 1.6, ceiling: 14, lamp: 14, door: 4.2, entry: 3.4, bath: 14, privy: 4.4, stall: 4, lid: 5, tap: 12, shower: 5, fan: 2,
  gateA: 3.4, gateW: 3.4, gateD: 3.4, atelier: 14, washitsu: 14, darkroom: 14, tv: 9, radio: 4, stir: 5,
  curtain: 2.4, fairy: 9, fridge: 4.4, oven: 12, sink: 12, stove: 7, cool: 3, hatch: 6, freezer: 4.6, lift: 3.2 }

export function advance(dt: number) {
  const changed = new Set<Key>()
  for (const key of Object.keys(target) as Key[]) {
    const now = live[key]
    if (now.value === target[key]) continue
    const next = MathUtils.damp(now.value, target[key], rate[key], dt)
    now.value = Math.abs(next - target[key]) < .002 ? target[key] : next
    changed.add(key)
  }
  return changed
}

export function toggleNight() {
  const night = target.night ? 0 : 1
  target.night = night
  target.lamp = night
  target.ceiling = 0
}

export function settle() {
  for (const key of Object.keys(target) as Key[]) live[key].value = target[key]
}

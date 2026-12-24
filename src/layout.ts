import { Vector3 } from 'three'

export const room = { x0: -3.1, x1: 3, z0: -2.25, z1: 2.25, h: 2.45 }
export const wall = .14
export const opening = { z0: -1.3, z1: 1.3, h: 2.06 }
export const hall = { x0: -4.74, x1: -3.24, z0: -5, z1: 5, h: 2.36 }
// 廊下の突き当たりのエレベーター。かごは突き当たりの壁の奥にある。x は戸口の中心
export const elevator = { x: -4.09, w: .9, top: 2.06, x0: -4.68, x1: -3.5, z0: hall.z1 + .1, z1: 6.42, h: 2.28, floors: [1, 2, 3, 4] }
export const door = { z: -.5, w: .86, h: 2.02, thick: .04, hinge: { x: hall.x1 - .015, z: -.93 }, swing: -2.98 }
export const bath = { x0: -2.3, x1: 1.1, z0: 2.39, z1: 4.15, h: 2.25 }
export const privy = { x: -.3, w: .74, h: 2.0, z: 2.32, travel: -.71 }
export const glass = { x: -.78, split: 3.2, h: 2.02, travel: .77 }
export const vanity = { x: -.25, w: .84, d: .5, top: .81 }
export const mirror = { x: -.25, y: 1.56, z: 4.012, w: .84, h: .74 }
export const toilet = { x: .64, seat: .43 }
export const tub = { x: -1.93, z: 3.27, low: .1, high: .43 }
export const shower = { x: -1.17, y: 2.0, z: 3.72, r: .105 }
export const tapEnd = new Vector3(vanity.x, 1.0, 3.925)
export const tubEnd = new Vector3(tub.x, .66, 3.94)
export const balcony = { x1: 4.45, floor: -.06 }
export const street = -7.5
// 屋上。建物の真上にあり、中では 5 階として扱う。y は屋上の床の高さ、wall は手すり壁の高さ
export const roof = { x0: -9.2, x1: 4.55, z0: -6.95, z1: 6.95, y: 2.95, wall: 1.1, floor: 5 }
// 階段室の塔屋。北の面に扉がある
export const penthouse = { x0: -6.4, x1: -3.3, z0: 3.3, z1: 6.79, h: 2.4, door: { x: -5.0, w: .85, h: 2.0 } }

export const screen = { x: 1.38, y: 1.135, z: 1.872, w: .62, h: .349 }
export const deskTop = .72

export const ceilingLamp = new Vector3(-.1, 2.26, 0)
export const deskLamp = new Vector3(2.0, 1.19, 1.84)
export const deskLampAim = new Vector3(1.86, .72, 1.68)

export const hallLamps = [-4, -2, 0, 2, 4].map(z => new Vector3(-3.99, hall.h - .02, z))
export const hallPower = 5.6, hallColor = 0xffe6c8, hallCone = 1.12, hallEdge = .72

export const sunDir = new Vector3(.84, .255, -.44).normalize()

export const cells = new Vector3(40, 14, 25)
export const captureEye = new Vector3(.2, 1.35, .1)
export const origin = new Vector3(-3.13, -.1, -2.32)
export const pitch = .2
export const layers = ['dusk', 'night', 'ceiling', 'lamp', 'glow', 'hall', 'own'] as const
// 廊下の格子は部屋の格子の奥に継ぎ足す。廊下の奥行きをテクスチャの横に寝かせる
export const hallGrid = { x: -4.79, z: -4.875, pitch: .25, slabs: 9 }

// 廊下の先の部屋と浴室。それぞれ自分の灯りと格子を持ち、戸が閉まっている間は描かない。
// door.s は部屋から廊下へ向かう向き、hinge は蝶番の側。灯りの cone が無いものは全方向を照らす
export type Lamp = { at: Vector3, power: number, color: number, cone?: number, edge?: number }
export type Door = { x: number, z: number, w: number, h: number, s: number, hinge: number }
export type Unit = {
  x0: number, x1: number, z0: number, z1: number, h: number, eye: Vector3, door: Door
  grid: { x: number, z: number, pitch: number, slabs: number }, lamps: Lamp[], slot: number, aim: number, dark: number
}
const entrance = { w: door.w, h: door.h }
const spot = (x: number, y: number, z: number, power: number, color: number, cone: number, edge = .75): Lamp => ({ at: new Vector3(x, y, z), power, color, cone, edge })
export const units = {
  bath: {
    ...bath, eye: new Vector3(-.55, 1.3, 3.1), door: { x: privy.x, z: privy.z, w: privy.w, h: privy.h, s: 0, hinge: 0 },
    grid: { x: -2.355, z: 2.47, pitch: .09, slabs: 9 }, slot: 0, aim: 1.75, dark: 4.2,
    lamps: [.1, -1.42].map(x => spot(x, bath.h - .015, 3.14, 3.4, 0xffeedb, 1.26)),
  },
  atelier: {
    x0: -3.1, x1: 1.7, z0: -6.2, z1: -2.5, h: 2.6, eye: new Vector3(-.9, 1.4, -4.2), door: { x: hall.x1, z: -4, s: -1, hinge: -1, ...entrance },
    grid: { x: -3.19, z: -6.14, pitch: .126, slabs: 19 }, slot: 1, aim: 2.1, dark: 4.6,
    lamps: [spot(-1.75, 2.26, -4.35, 4.2, 0xffe2bd, 1.18), spot(.25, 2.26, -4.35, 4.2, 0xffe2bd, 1.18)],
  },
  washitsu: {
    x0: -9, x1: -4.88, z0: -4.7, z1: -.35, h: 2.35, eye: new Vector3(-7.6, 1.2, -2.3), door: { x: hall.x0, z: -2.45, s: 1, hinge: 1, ...entrance },
    grid: { x: -9.1, z: -4.66, pitch: .11, slabs: 22 }, slot: 2, aim: 2.1, dark: 4.6,
    lamps: [{ at: new Vector3(-7.75, 1.86, -2.45), power: 2.6, color: 0xffcf98 }, spot(-5.62, 2.3, -2.2, 2.4, 0xffdcb4, 1.3)],
  },
  darkroom: {
    x0: -8.3, x1: -4.88, z0: -.2, z1: 3.55, h: 2.35, eye: new Vector3(-7.2, 1.35, 1.6), door: { x: hall.x0, z: 1.9, s: 1, hinge: -1, ...entrance },
    grid: { x: -8.42, z: -.12, pitch: .095, slabs: 19 }, slot: 3, aim: 3.4, dark: 6,
    lamps: [{ at: new Vector3(-7.2, 2.14, 1.55), power: 3.6, color: 0xff3a1c }, spot(-5.42, 2.2, 1.6, 3.4, 0xff4022, 1.4)],
  },
} satisfies Record<string, Unit>
export type UnitName = keyof typeof units
export const unitNames = Object.keys(units) as UnitName[]
// 部屋と廊下の格子のさらに奥へ継ぎ足す
export const unitSlab = unitNames.reduce((all, name) => {
  all[name] = all.next
  all.next += units[name].grid.slabs
  return all
}, { next: cells.z + hallGrid.slabs } as Record<UnitName | 'next', number>)
export const slabs = unitSlab.next
export const hallEye = new Vector3(-3.99, 1.35, -.2)

export const solar = [8.6, 6.1, 3.9] as const
export const ceilingPower = 4.6, ceilingColor = 0xffe4c6
export const lampPower = 2.5, lampColor = 0xffe2c0

// 405 号室のブラウン管の前
export const tube = new Vector3(-8.45, .6, -.97)

// 立っている場所。壁越しに物へ触れたり見えたりしないように使う
export type Place = 'room' | 'hall' | 'roof' | UnitName
// 足元の床。足音を変える
export type Ground = 'wood' | 'rug' | 'tile' | 'tatami' | 'stone' | 'metal' | 'deck'
// 部屋の絨毯。w と d は半分の幅。mats は 405 の板の間と畳の境
export const carpet = { x: -.3, z: -.15, w: 1, d: .75 }, mats = -6.42
export function ground(x: number, z: number, aloft: boolean): Ground {
  if (aloft) return 'stone'
  const place = where(x, z)
  if (place === 'hall') return z > elevator.z0 ? 'metal' : 'stone'
  if (place === 'bath') return 'tile'
  if (place === 'washitsu') return x < mats ? 'tatami' : 'wood'
  if (place !== 'room') return 'stone'
  return x > room.x1 + .07 ? 'deck' : Math.abs(x - carpet.x) < carpet.w && Math.abs(z - carpet.z) < carpet.d ? 'rug' : 'wood'
}

export function where(x: number, z: number): Exclude<Place, 'roof'> {
  if (x > hall.x1 + .07) return z > privy.z ? 'bath' : z < -2.4 ? 'atelier' : 'room'
  if (x > hall.x0 - .07) return 'hall'
  return z < -.28 ? 'washitsu' : 'darkroom'
}

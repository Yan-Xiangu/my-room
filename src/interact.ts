import * as T from 'three'
import { burner, counter, fridge, sink } from './appliances'
import type { Chores } from './chores'
import { bath, ceilingLamp, deskLamp, door, glass, hall, privy, roof, room, screen, shower, toilet, tub, tube, units, vanity, where } from './layout'
import type { Residents } from './neighbours'
import type { Daily } from './daily'
import type { Reader } from './reader'
import type { Talk } from './talk'
import { storey } from './lift'
import { gates, target, toggleNight, wash } from './state'
import { seats, type Seat } from './walk'
import type { Plumbing } from './water'

export type Spot = { tag?: string, at: T.Vector3, reach: number, size: number, through?: boolean, top?: boolean, tap?: boolean, show?: () => boolean, text: () => string, use: () => void }

export function interactions(actions: { sit(seat: Seat): void, door(): void, entry(): void, privy(): void, stall(): void, lid(): void, valve(): void, play(): void, playing(): boolean, say(text: string): void, click(): void }, water: Plumbing, next: Residents, own: Chores, her: Reader, chat: Talk, life: Daily) {
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  const flip = (key: 'ceiling' | 'lamp' | 'bath' | 'fan' | 'atelier' | 'washitsu' | 'darkroom' | 'tv' | 'radio' | 'fairy') => () => {
    target[key] = target[key] ? 0 : 1
    actions.click()
  }
  const { atelier, washitsu, darkroom } = units
  const lit = (key: 'atelier' | 'washitsu' | 'darkroom') => () => target[key] ? '关灯' : '开灯'
  const here = new T.Vector3(), inside = (x: number) => here.x < x
  // 4 階の廊下にある物は、ほかの階に居る間は触れない
  const home = () => storey.floor === 4
  const spots: Spot[] = [
    { tag: 'pc', at: v(screen.x, screen.y - .05, screen.z), reach: 1.9, size: .42, text: () => '使用电脑', use: () => actions.sit(seats.desk) },
    { tag: 'mains', at: v(deskLamp.x + .03, deskLamp.y - .05, deskLamp.z + .04), reach: 1.7, size: .16, text: () => target.lamp ? '关台灯' : '开台灯', use: flip('lamp') },
    { tag: 'mains', at: v(-3.08, 1.2, .16), reach: 1.6, size: .22, text: () => target.ceiling ? '关顶灯' : '开顶灯', use: flip('ceiling') },
    { tag: 'mains', at: ceilingLamp, reach: 1.9, size: .3, text: () => target.ceiling ? '关顶灯' : '开顶灯', use: flip('ceiling') },
    { at: v(3.07, 1.1, -.2), reach: 1.9, size: .62, text: () => target.door ? '关上阳台门' : '打开阳台门', use: actions.door },
    { tag: 'entry', at: v(-3.17, 1.1, door.z), reach: 1.8, size: .55, through: true, show: home, text: () => target.entry ? '关上房门' : '打开房门', use: actions.entry },
    { at: v(3.7, .55, 1.42), reach: 1.7, size: .36, show: () => !her.perched, text: () => '坐一会儿', use: () => actions.sit(seats.balcony) },
    { tag: 'privy', at: v(privy.x, 1.1, privy.z), reach: 1.6, size: .42, through: true, text: () => life.locked ? '敲敲门' : target.privy ? '关上浴室门' : '打开浴室门', use: () => life.locked ? life.knock() : actions.privy() },
    { tag: 'mains', at: v(.2, 1.2, privy.z - .07), reach: 1.4, size: .13, text: () => target.bath ? '关浴室灯' : '开浴室灯', use: flip('bath') },
    { tag: 'mains', at: v(.194, 1.24, bath.z0 + .02), reach: 1.4, size: .09, text: () => target.bath ? '关浴室灯' : '开浴室灯', use: flip('bath') },
    { tag: 'mains', at: v(.246, 1.24, bath.z0 + .02), reach: 1.4, size: .09, text: () => target.fan ? '关换气扇' : '开换气扇', use: flip('fan') },
    { at: v(vanity.x, .96, 4.02), reach: 1.4, size: .26, text: () => target.tap ? '关上水龙头' : '打开水龙头', use: () => {
      target.tap = target.tap ? 0 : 1
      actions.valve()
    } },
    { at: v(vanity.x, 1.5, 4.01), reach: 1.4, size: .34, show: () => water.misty, text: () => '擦一擦镜子', use: water.wipe },
    { at: v(toilet.x, .46, 3.68), reach: 1.6, size: .24, text: () => target.lid ? '坐下' : '掀开马桶盖', use: () => target.lid ? actions.sit(seats.toilet) : actions.lid() },
    { at: v(toilet.x, .7, 3.9), reach: 1.5, size: .16, show: () => !!target.lid, text: () => '盖上马桶盖', use: actions.lid },
    { at: v(toilet.x, .86, 4.04), reach: 1.5, size: .16, show: () => !water.busy, text: () => '冲水', use: water.flush },
    { at: v(bath.x1 - .06, .68, 3.5), reach: 1.3, size: .12, text: () => '扯一张纸', use: water.pull },
    { at: v(glass.x, 1.1, 3.12), reach: 1.5, size: .34, text: () => target.stall ? '拉上玻璃门' : '拉开玻璃门', use: actions.stall },
    { at: v(shower.x, 1.12, 4.1), reach: 1.6, size: .26, show: () => inside(glass.x), text: () => target.shower ? '关掉淋浴' : '打开淋浴', use: () => {
      target.shower = target.shower ? 0 : 1
      actions.valve()
    } },
    { at: v(tub.x, .68, 4.04), reach: 1.7, size: .22, show: () => inside(glass.x), text: () => water.filling ? '停止放水' : water.draining ? '塞上浴缸塞' : water.full ? '放掉洗澡水' : '往浴缸放热水', use: () => {
      water.turn()
      actions.valve()
    } },
    { at: v(tub.x, .45, 2.95), reach: 1.5, size: .36, show: () => inside(glass.x), text: () => wash.level.value > .5 ? '泡个澡' : '坐进浴缸', use: () => actions.sit(seats.tub) },
    { at: v(tub.x + .05, .3, 3.3), reach: 1.5, size: .12, show: () => inside(glass.x), text: () => '捏一下小黄鸭', use: water.squeeze },
    { at: v(1.08, .55, -1.5), reach: 1.5, size: .36, text: () => '在床边坐下', use: () => actions.sit(seats.bed) },
    // 台所
    { at: v(fridge.x, 1, fridge.front), reach: 1.7, size: .34, show: () => !target.fridge, text: () => '打开冰箱', use: own.fridge },
    { at: v(fridge.x + .33, 1, fridge.front - .2), reach: 1.8, size: .3, show: () => !!target.fridge, text: () => '关上冰箱', use: own.fridge },
    { at: v(fridge.x - .02, 1.12, fridge.front + .14), reach: 1.7, size: .24, show: () => !!target.fridge && own.drinks > 0, text: () => '喝一瓶汽水', use: own.drink },
    { at: v(fridge.x, .42, fridge.front), reach: 2, size: .3, show: () => !target.freezer, text: () => '拉开冷冻室', use: own.freezer },
    { at: v(fridge.x + .08, .55, fridge.front - .3), reach: 2, size: .26, show: () => !!target.freezer, text: () => '推回冷冻室', use: own.freezer },
    { at: v(fridge.x - .1, .44, fridge.front - .17), reach: 2, size: .18, show: () => !!target.freezer && own.pops > 0, text: () => '拿一根冰棒', use: own.pop },
    { tag: 'mains', at: v(fridge.x, 1.5, room.z1 - .45), reach: 1.6, size: .22, show: () => ['empty', 'heating', 'waiting'].includes(own.stage), text: () => ({ empty: '热一杯牛奶', heating: '停止加热' } as Record<string, string>)[own.stage] ?? '拿出牛奶', use: own.oven },
    { at: v(counter.x + .03, .95, counter.z - .1), reach: 1.6, size: .2, show: () => own.stage === 'served', text: () => '喝热牛奶', use: own.sip },
    { at: v(burner.x, 1.0, burner.z), reach: 1.6, size: .24, text: () => target.stove ? '关火' : '烧一壶水', use: own.stove },
    { at: v(sink.x, .98, sink.z + .08), reach: 1.6, size: .26, text: () => target.sink ? '关上水龙头' : '打开水龙头', use: own.sink },
    // 棚まわり
    { tag: 'mains', at: v(-.3, 1.24, room.z0 + .15), reach: 1.7, size: .2, text: () => actions.playing() ? '抬起唱针' : '放一张唱片', use: actions.play },
    { tag: 'camera', at: v(-.99, .85, room.z0 + .2), reach: 1.9, size: .15, text: () => own.held ? '放回相机' : '拿起相机', use: own.carry },
    { tag: 'mains', at: v(-.2, 2.04, room.z0 + .03), reach: 2.1, size: .42, text: () => target.fairy ? '关掉串灯' : '点亮串灯', use: flip('fairy') },
    { tag: 'mains', at: v(1.95, 2.16, room.z0 + .2), reach: 2.4, size: .4, text: () => target.cool ? '关空调' : '开空调', use: own.cool },
    { at: v(-.33, .41, -.57), reach: 1.7, size: .17, text: () => own.oranges ? '吃个橘子' : '再拿几个橘子', use: own.orange },
    { tag: 'sister', at: her.face, reach: 2, size: .22, tap: true, show: () => !her.busy && !own.held, text: () => '和妹妹说话', use: () => chat.open() },
    { tag: 'sister', at: her.lap, reach: 2, size: .16, tap: true, show: () => her.reading && !own.held, text: () => '问她在读什么', use: () => chat.open('book') },
    { tag: 'sister', at: her.waist, reach: 2.1, size: .3, tap: true, show: () => !her.busy && !own.held && (!her.errand || life.idle), text: () => her.errand ? '叫她回来' : her.standing ? '让她坐回去看书' : '叫她站起来', use: () => her.errand ? life.recall() : her.toggle(here) },
    ...[-1, 1].map(s => ({ at: v(room.x1 - .1, 1.3, s * 1.64), reach: 1.8, size: .34, text: () => target.curtain ? '拉开窗帘' : '拉上窗帘', use: own.curtain })),
    { tag: 'bell', at: v(hall.x1 - .02, 1.34, door.z + .62), reach: 1.4, size: .13, show: home, text: () => '按一下门铃', use: own.bell },
    ...(['atelier', 'washitsu', 'darkroom'] as const).map(name => ({
      tag: name, at: v(units[name].door.x - units[name].door.s * .07, 1.1, units[name].door.z), reach: 1.8, size: .5, through: true, show: home,
      text: () => target[gates[name]] ? '关上房门' : name === 'darkroom' && next.locked ? next.held ? '用钥匙开门' : '试着开门' : `打开 ${{ atelier: 401, washitsu: 405, darkroom: 406 }[name]} 的门`,
      use: () => next.door(name),
    })),
    { tag: '403', at: v(-3.26, 1.2, 4), reach: 1.7, size: .5, show: home, text: () => '敲敲 403 的门', use: next.knock },
    { tag: 'mains', at: v(atelier.x0 + .02, 1.2, -3.42), reach: 1.5, size: .14, text: lit('atelier'), use: flip('atelier') },
    { tag: 'easel', at: v(-.55, 1.16, -4.86), reach: 2.1, size: .5, text: () => '换一幅画', use: next.turn },
    { at: v(.1, .5, -2.96), reach: 1.8, size: .5, text: () => '在沙发上坐下', use: () => actions.sit(seats.sofa) },
    { tag: 'mains', at: v(atelier.x0 + .2, .9, -3.12), reach: 1.4, size: .16, text: () => actions.playing() ? '关掉收录机' : '打开收录机', use: actions.play },
    { tag: 'mains', at: v(washitsu.x1 - .02, 1.2, -3.15), reach: 1.4, size: .14, text: lit('washitsu'), use: flip('washitsu') },
    { tag: 'mains', at: v(-7.75, 1.3, -2.45), reach: 1.7, size: .14, text: lit('washitsu'), use: flip('washitsu') },
    { tag: 'key', at: v(-7.54, .99, -4.42), reach: 1.6, size: .12, show: () => !next.held, text: () => '拿起 406 的钥匙', use: next.take },
    { at: v(-6.84, 1.06, -4.44), reach: 1.6, size: .12, text: () => '碰一下达摩', use: next.poke },
    { tag: 'tv', at: v(tube.x, tube.y, tube.z), reach: 1.9, size: .3, text: () => target.tv ? '关掉电视' : '打开电视', use: flip('tv') },
    { tag: 'kotatsu', at: v(-7.45, .35, -2.4), reach: 1.6, size: .4, text: () => '钻进被炉', use: () => actions.sit(seats.kotatsu) },
    { tag: 'mains', at: v(darkroom.x1 - .02, 1.2, 2.52), reach: 1.4, size: .14, text: lit('darkroom'), use: flip('darkroom') },
    { tag: 'print', at: v(-7.77, .93, .17), reach: 1.6, size: .24, show: () => !next.developing, text: () => '冲洗一张照片', use: next.print },
    { tag: 'mains', at: v(-7.8, .9, 3.2), reach: 1.6, size: .22, text: () => target.radio ? '关掉收音机' : '打开收音机', use: flip('radio') },
    { at: v(-7.34, .78, 3.0), reach: 1.5, size: .14, text: () => '看看观测日志', use: () => actions.say('“6/19，带环的星星，12 分钟。第二天早上，没有人记得。”') },
    { at: v(darkroom.x0 + .02, 1.5, 1.75), reach: 1.9, size: .5, text: () => '看墙上的地图', use: () => actions.say('白线把七次目击连在一起，圈出来的最后一处，就是这栋楼。') },
  ]
  const to = new T.Vector3(), ahead = new T.Vector3()
  let current: Spot | null = null, allow: ((s: Spot) => boolean) | null = null
  return {
    spots,
    // 第一夜の間、触れてよい物を絞る
    set allow(f: ((s: Spot) => boolean) | null) { allow = f },
    get current() { return current },
    find(camera: T.Camera) {
      camera.getWorldDirection(ahead)
      let best = Infinity
      here.copy(camera.position)
      const place = where(here.x, here.z), aloft = storey.floor === roof.floor
      current = null
      for (const s of spots) {
        // 屋上の物は屋上でだけ、ほかの物は屋上以外でだけ触れる
        if (!!s.top !== aloft || allow && !allow(s)) continue
        // 壁越しの物には触れない。戸そのものは両側から触れる
        if (!s.top && !s.through && where(s.at.x, s.at.z) !== place || s.show && !s.show()) continue
        to.subVectors(s.at, camera.position)
        const d = to.length()
        if (d > s.reach) continue
        const along = to.dot(ahead)
        if (along <= 0) continue
        const off = Math.sqrt(Math.max(0, d * d - along * along))
        const score = off / s.size
        if (score < 1 && score < best) {
          best = score
          current = s
        }
      }
      return current
    },
    night: () => {
      toggleNight()
      actions.click()
    },
  }
}
export type Interactions = ReturnType<typeof interactions>

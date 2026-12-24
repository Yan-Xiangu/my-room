import * as T from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { fog, normalize, positionView, positionWorld, cameraPosition, exp, length, max, vec3, uniform } from 'three/tsl'
import { batch } from './batch'
import { canopy } from './canopy'
import { loadCloth } from './cloth'
import { look } from './config'
import { desktop, monitorScreen } from './desktop'
import { loadSurfaces } from './finishes'
import { interactions } from './interact'
import { readTexture, supportsTextures } from './ktx'
import { door, glass, hall as corridor, privy, roof, screen, unitNames, units, where, type Place, type UnitName } from './layout'
import { casts, createLights, probeField, reflections } from './lighting'
import { lightMaterials, screenGain } from './materials'
import { buildCity } from './city'
import { downpour } from './downpour'
import { spectacle } from './events'
import { chores } from './chores'
import { looking } from './mirror'
import { buildModel } from './model'
import { breeze } from './roof'
import { floorLife, post } from './floors'
import { span, spanning } from './timing'
import { neighbours } from './hall'
import { again, days, type Days } from './days/days'
import { nightfall, type House, type Night } from './night/night'
import { liftControl, storey } from './lift'
import { counted } from './download'
import { residents } from './neighbours'
import { optics } from './optics'
import { loadPainter, painter } from './painter'
import { loadReader, reader } from './reader'
import { heaven, skyDome } from './sky'
import { picture } from './quality'
import { soundscape } from './sound'
import { daily } from './daily'
import { between, within, yieldPage } from './startup'
import { studio } from './studio'
import { advance, away, gates, live, settle, shine, target, torch, wash } from './state'
import { talk } from './talk'
import { vapor } from './vapor'
import { seats, walker } from './walk'
import { plumbing } from './water'
import { air, climate, weathers, type Weather } from './weather'

const params = new URLSearchParams(location.search)
const $ = (id: string) => document.getElementById(id)!
const progress = (value: number, text: string) => {
  $('bar').style.width = value + '%'
  $('status').textContent = text
}
const unsupported = '这个页面需要 WebGPU，请用电脑上最新版的 Chrome 或 Edge 打开。\nThis page needs WebGPU. Please open it in the latest desktop Chrome or Edge.'
const handheld = '这个游戏要用键盘和鼠标，请在电脑上打开。\nThis game needs a keyboard and mouse. Please open it on a computer.'

async function boot() {
  const canvas = document.querySelector('canvas')!
  // 携帯では動かせないので、大きな素材を落とす前に断る
  if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) throw Error(handheld)
  if (!('gpu' in navigator)) throw Error(unsupported)
  const renderer = new WebGPURenderer({ canvas, powerPreference: 'high-performance' })
  await spanning('渲染器初始化', () => renderer.init())
  if (!(renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend || !supportsTextures(renderer)) throw Error(unsupported)
  renderer.onDeviceLost = () => fail(Error('显卡连接中断，请刷新页面。'))
  renderer.outputColorSpace = T.LinearSRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap

  if (params.get('night') === '1') target.night = target.lamp = 1
  if (params.get('door') === '1') target.door = 1
  if (params.get('entry') === '1') target.entry = 1
  settle()

  progress(8, '搬运材料')
  const mega = (n: number) => (n / 1048576).toFixed(0)
  const fetching = (loaded: number, total: number) => progress(8 + (total ? Math.min(1, loaded / total) * 17 : 0), `搬运材料 ${mega(loaded)}${total ? ' / ' + mega(total) : ''} MB`)
  const [panorama, probes, person, artist] = await spanning('下载/全部', () => counted(fetching, () => Promise.all([spanning('下载/天空', () => readTexture('sunrise')), spanning('下载/光照探针', () => probeField(renderer)), spanning('下载/人物', () => loadReader(params.get('look') ?? look)), spanning('下载/画家', loadPainter), spanning('下载/材质贴图', () => loadSurfaces(readTexture)), spanning('下载/布料', () => loadCloth())])))
  const face = monitorScreen()
  progress(26, '布置房间')
  await yieldPage()
  const model = span('建模/全部', () => buildModel(face.texture))
  const home = span('合批/房间', () => batch(model.group)), hall = span('合批/走廊和各楼层', () => batch(model.hall.group)), bath = span('合批/浴室', () => batch(model.bath.group))
  const rooms = span('合批/邻居家', () => Object.fromEntries(neighbours.map(name => [name, batch(model.units[name].group)]))) as Record<typeof neighbours[number], T.Group>
  const flats: Record<UnitName, T.Group> = { bath, ...rooms }
  progress(40, '搭建街道')
  await yieldPage()
  const rawCity = new T.Group()
  await spanning('建模/街道', () => buildCity(rawCity))
  const city = span('合批/街道', () => batch(rawCity, 70))
  const top = span('合批/天台', () => batch(model.roof.group))
  progress(58, '打开灯光')
  await yieldPage()

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(62, innerWidth / innerHeight, .05, 3000)
  scene.add(camera)
  // 霞は見る方向の空の色に溶ける
  const murk = uniform(.0034)
  const gaze: any = normalize((positionWorld as any).sub(cameraPosition))
  const distant = heaven(panorama, normalize(vec3(gaze.x, max(gaze.y, .03), gaze.z))).sky.mul(air.rain.mul(.14).oneMinus()).add(vec3(.3, .36, .5).mul(air.flash))
  ;(scene as any).fogNode = fog(distant, exp(length(positionView as any).mul(murk).negate()).oneMinus())
  const clouds = vapor(renderer)
  const sky = skyDome(panorama)
  const sound = soundscape()
  const weather = climate(sound.thunder)
  const water = plumbing(sound)
  const shower = downpour()
  const toast = $('notice')
  let hush = 0
  const say = (text: string) => {
    toast.textContent = text
    toast.classList.add('on')
    clearTimeout(hush)
    hush = window.setTimeout(() => toast.classList.remove('on'), 5200)
  }
  const show = spectacle(renderer, panorama, weather, sound, say)
  const next = residents(model, sound, say)
  next.rest()
  const own = chores(model, sound, say)
  const her = reader(person, sound, model.blanket)
  home.add(own.group, her.props)
  const chat = talk($('talk'), her, own, sound, weather, show)
  // 401 の画家は部屋の一部として扱い、明かり・影・写り込み・表示の切り替えを部屋と共にする
  const host = painter(artist, model.units.atelier.art.map(a => a.userData.live), sound)
  rooms.atelier.add(host.group, host.marks)
  const visit = studio($('studio'), host, next, sound, weather, show)
  const wish = params.get('weather')
  if (wish && wish in weathers) {
    weather.choose(wish as Weather)
    weather.jump()
  }
  weather.update(0)
  clouds.start()
  const glance = looking(renderer, scene, camera)
  bath.add(glance.mesh, water.group)
  // 第一夜だけに現れるものの入れ物。普段は空
  const haunt = new T.Group()
  haunt.visible = false
  let night: Night | Days | null = null
  scene.add(sky, home, hall, city, top, her.group, ...Object.values(flats), shower.group, show.group, haunt)
  const lamps = createLights(scene)
  for (const [k, group] of Object.entries({ home, hall, city, ...flats })) group.traverse(o => o.layers.enable(casts[k as keyof typeof casts]))
  // 屋上は街と同じ遠くの日差しで影を落とす
  top.traverse(o => o.layers.enable(casts.city))
  her.group.traverse(o => (['home', 'hall', 'bath'] as const).forEach(k => o.layers.enable(casts[k])))
  // 粒子や稲光は写り込みに残さない
  const mirror = reflections(renderer, scene, sky, (kind, shoot) => {
    const seen = [hall, home, city, her.group, ...Object.values(flats), shower.group, show.group, water.group, glance.mesh, haunt].map(g => [g, g.visible] as const)
    const flash = air.flash.value, beam = torch.on.value, power = shine.power.value
    air.flash.value = torch.on.value = 0
    shine.power.value = 1
    const keep: T.Object3D[] = kind === 'hall' ? [hall] : kind === 'room' || kind === 'city' ? her.place === 'room' ? [home, city, her.group] : [home, city] : [flats[kind]]
    for (const [g] of seen) g.visible = keep.includes(g)
    shoot()
    for (const [g, on] of seen) g.visible = on
    air.flash.value = flash
    torch.on.value = beam
    shine.power.value = power
  })
  const rig = { field: probes.texture, reflection: mirror.rig, lights: lamps.rig, open: canopy(city) }
  lightMaterials(home, 'room', rig)
  for (const [kind, g] of Object.entries(her.outfits)) lightMaterials(g, kind === 'roof' ? 'city' : kind as 'room' | 'hall' | 'bath', rig)
  lightMaterials(hall, 'hall', rig)
  lightMaterials(city, 'city', rig)
  lightMaterials(top, 'city', rig)
  for (const name of unitNames) lightMaterials(flats[name], name, rig)

  const slide = model.slide.userData.live as T.Group
  const closed = slide.position.z
  const applyDoor = () => {
    slide.position.z = closed + model.travel * live.door.value
    model.gate.z = closed + model.travel * live.door.value
  }
  const leaves = [model.inner, model.hall.outer].map(g => g.userData.live as T.Group)
  const levers = [model.inner, model.hall.outer].map(g => g.userData.lever.userData.live as T.Group)
  const applyEntry = () => {
    for (const leaf of leaves) leaf.rotation.y = door.swing * live.entry.value
    // 開け閉めの初めと終わりに、取っ手が下がる
    for (const g of levers) g.rotation.x = -.62 * Math.sin(Math.PI * Math.min(1, live.entry.value / .16))
    model.hall.gate.z = live.entry.value > .3 ? 99 : door.z
  }
  const part = (g: T.Group) => g.userData.live as T.Group
  const fittings = { toy: part(model.bath.toy), lid: part(model.bath.lid), lever: part(model.bath.lever), roll: part(model.bath.roll), tail: part(model.bath.tail) }
  const sliding = [model.panel, model.bath.panel].map(part), stall = part(model.bath.door), shut = stall.position.z, gap = model.bath.stall.z
  const applyBath = () => {
    for (const leaf of sliding) leaf.position.x = privy.x + privy.travel * live.privy.value
    model.bath.gate.z = live.privy.value > .7 ? 99 : privy.z
    stall.position.z = shut + glass.travel * live.stall.value
    model.bath.stall.z = gap + glass.travel * live.stall.value
    fittings.lid.rotation.x = live.lid.value * 1.68
  }
  const applyLight = () => {
    probes.blend()
    lamps.update(weather.sun())
  }
  applyDoor()
  applyEntry()
  applyBath()
  own.applyCurtain()
  next.apply()
  applyLight()
  const film = optics(renderer, scene, camera, lamps.sun)
  const walk = walker(canvas, camera)
  const view = picture(detail => {
    film.tune(detail)
    lamps.tune(detail.shadow)
    glance.tune(detail.mirror)
    layout()
  }, Number(params.get('scale')) || undefined)
  const life = daily(her, water, own, sound, weather, walk, () => lift)
  const pc = desktop(sound, stand, weather, show, view, life)
  // SVG 経由の描画に失敗しても壁紙は残る
  const project = () => face.capture().catch(e => console.warn('画面の転写に失敗', e))
  let minute = pc.clock()
  sound.listeners.push(() => walk.seat?.locked || project())

  let hidden = false
  function sit(seat: Parameters<typeof walk.sit>[0]) {
    walk.sit(seat)
    if (seat.locked && document.pointerLockElement) document.exitPointerLock()
  }
  function stand() {
    if (!walk.seat) return
    const locked = walk.seat.locked
    if (locked) void project()
    pc.show(false)
    hidden = false
    walk.stand()
    if (locked) capture()
  }
  function capture() {
    // 直前に解除された場合は失敗するが、ドラッグ操作で代替できる
    Promise.resolve(canvas.requestPointerLock()).catch(() => {})
  }
  const use = interactions({
    sit, click: sound.click,
    door() {
      target.door = target.door ? 0 : 1
      sound.slide()
    },
    entry() {
      target.entry = target.entry ? 0 : 1
      sound.latch(!!target.entry)
    },
    privy() {
      target.privy = target.privy ? 0 : 1
      sound.slide()
    },
    stall() {
      target.stall = target.stall ? 0 : 1
      sound.slide()
    },
    lid() {
      target.lid = target.lid ? 0 : 1
      sound.lid(!!target.lid)
    },
    valve: sound.valve, say,
    play: () => sound.player.playing ? sound.pause() : sound.play(),
    playing: () => sound.player.playing,
  }, water, next, own, her, chat, life)
  // ほかの階へ移ると、4 階だけの物を隠して当たりを入れ替える
  const reveal = (g: T.Object3D, on: boolean) => ((g.userData.live ?? g) as T.Object3D).visible = on
  const parked = (list: { z: number }[]) => list.map(o => ({ o, z: o.z }))
  const fourth = parked(model.hall.spare), sealed = parked(model.floors.seal), others = Object.fromEntries(Object.entries(model.floors.spare).map(([n, list]) => [n, parked(list)]))
  // 階ごとの灯りの色味。1 階は白、2 階は暖かく、3 階はやや青い
  const tints: Record<number, T.Color> = { 1: new T.Color(.96, 1, 1.08), 2: new T.Color(1.05, .98, .87), 3: new T.Color(.92, .98, 1.12), 4: new T.Color(1, 1, 1), 5: new T.Color(1, 1, 1) }
  const relay = (floor: number, quiet = false) => {
    storey.floor = floor
    // 屋上は 5 階として扱う。当たりと雨の範囲を屋上に切り替え、遠くの影に屋上の物を描き足す
    const up = floor === roof.floor
    if (up !== walk.aloft) lamps.refreshFar(up)
    walk.aloft = up
    shower.over(up)
    away.value = floor === 4 ? 0 : 1
    lamps.tintHall(tints[floor])
    reveal(model.hall.four, floor === 4)
    reveal(model.hall.pane, floor !== 1)
    for (const leaf of [model.hall.outer, ...Object.values(model.hall.outers)]) reveal(leaf, floor === 4)
    for (const [n, g] of Object.entries(model.floors.groups)) reveal(g, +n === floor)
    for (const { o, z } of fourth) o.z = floor === 4 ? z : 99
    for (const { o, z } of sealed) o.z = floor === 4 ? 99 : z
    for (const [n, list] of Object.entries(others)) for (const { o, z } of list) o.z = +n === floor ? z : 99
    if (quiet) return
    lamps.refreshHall()
    mirror.start(['hall'])
  }
  const lift = liftControl(model.lift, sound, say, relay)
  const storeys = floorLife(model.floors, sound, say)
  // 階段。暗転のあいだに足音を聞かせ、上か下の階の階段室の扉の前に出る
  const blackout = $('blackout')
  let climbing = false
  const climb = (dir: number) => {
    if (climbing || lift.inside || walk.seat) return
    climbing = true
    sound.latch(true)
    blackout.classList.add('on')
    setTimeout(() => sound.stairs(dir), 450)
    setTimeout(() => {
      relay(storey.floor + dir)
      // 屋上では塔屋の扉から出て、屋上の奥を向く
      if (walk.aloft) walk.view(model.roof.exit[0], model.roof.exit[1], 0, -.05)
      else walk.view(corridor.x0 + .45, 4.1, -.35, 0)
      sound.latch(false)
    }, 2300)
    setTimeout(() => {
      blackout.classList.remove('on')
      climbing = false
    }, 2900)
  }
  const stairDoor = (dir: number) => ({
    at: new T.Vector3(corridor.x0 + .02, dir > 0 ? 1.45 : .7, 4.1), reach: 1.7, size: .3,
    show: () => !climbing && (dir > 0 ? storey.floor < roof.floor : storey.floor > 1),
    text: () => dir > 0 ? storey.floor === 4 ? '走楼梯上天台' : '走楼梯上楼' : '走楼梯下楼',
    use: () => climb(dir),
  })
  // 屋上の物。塔屋の扉と、東の縁のベンチ
  const above = [
    { at: model.roof.door, reach: 1.8, size: .35, top: true, show: () => !climbing, text: () => '走楼梯下楼', use: () => climb(-1) },
    { at: new T.Vector3(seats.bench.eye.x + .05, roof.y + .45, seats.bench.eye.z), reach: 1.7, size: .4, top: true, text: () => '坐到长椅上', use: () => sit(seats.bench) },
  ]
  const artistSpot = { at: host.face, reach: 2, size: .24, tap: true, show: () => !own.held, text: () => '和画家说话', use: visit.open }
  const tagged = <S extends object>(list: S[], tag: string) => list.map(s => Object.assign(s, { tag }))
  use.spots.push(...tagged([artistSpot], 'painter'), ...tagged(lift.spots, 'lift'), ...tagged(storeys.spots, 'floor'), ...tagged([stairDoor(1)], 'up'), ...tagged([stairDoor(-1)], 'down'), ...tagged(above, 'roof'))
  relay(4, true)
  const elsewhere = new T.Vector3(-3.99, 1.5, -60)
  walk.steps.push(sound.tread)
  her.steps.push(() => {
    if (storey.floor !== (her.aloft ? roof.floor : 4)) return
    const loud = her.place === walk.place ? 1 : her.place === 'hall' && live.entry.value > .3 ? .6 : .2
    sound.step(false, loud * .55 / (1 + camera.position.distanceTo(her.face) * .35))
  })

  function layout() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, view.detail.ratio))
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  view.start()
  addEventListener('resize', layout)

  progress(72, '擦亮窗户')
  walk.update(0)
  camera.updateMatrixWorld()
  await yieldPage()
  // 初めての人は、数百のシェーダーをここで変換することになる。入口では今いる部屋の分だけを、実際に描く時と同じ描画先で用意する
  const first = [home, city, her.group, sky]
  let made = 0
  const count = <R,>(job: Promise<R>) => job.then(v => {
    progress(72 + Math.round(18 * ++made / first.length), made > 1 ? '第一次打开要多准备一会儿，之后会快很多' : '擦亮窗户')
    return v
  })
  await Promise.all([within(8, '投影贴图', spanning('投影贴图', project)), within(90, '编译着色器', spanning('编译着色器', () => Promise.all(first.map(g => count(film.prepare(g, true))))))])
  // 部屋の写り込みは少しだけ待つ。間に合わなければ、入った後に裏で仕上げる
  let glossy = false
  const gloss = Promise.all([home, city, her.group].map(g => mirror.prepare(g, true))).then(() => { glossy = true })
  await Promise.race([gloss, new Promise(done => setTimeout(done, 3000))])
  // 一番早く開けられる扉の先は、残りの写り込みより先に用意する
  if (!glossy) void film.prepare(hall, true)
  progress(90, '马上就好')
  await yieldPage()
  span('反射探针', () => between(renderer, () => {
    mirror.start(glossy ? ['room', 'city'] : ['city'])
    mirror.finish()
  }))
  if (!glossy) void gloss.then(() => mirror.start(['room']))
  lamps.refresh()
  lamps.refreshUnit('bath')
  lamps.refreshHall()

  let muted = false, started = false
  function begin() {
    if (!started) {
      started = true
      document.body.classList.add('started')
    }
    sound.start()
  }
  canvas.addEventListener('click', () => {
    if (night?.click()) return
    begin()
    if (!walk.seat && !chat.on && !visit.on && document.pointerLockElement === canvas && use.current?.tap) use.current.use()
    else if (!walk.seat?.locked && document.pointerLockElement !== canvas) capture()
  })
  $('intro').addEventListener('click', () => {
    begin()
    capture()
  })
  // 恐怖モード。選んだ時に初めて支度をし、始めたら読み込み直すまで戻らない
  let near = () => {}
  const ready = new Promise<void>(done => near = done), settled = () => within(90, '走廊和浴室', ready)
  const dusk = (mode: 'night' | 'days' = 'night') => {
    if (started || night) return
    const house: House = {
      renderer, scene, camera, model, sound, walk, use, lift, her, host, chat, visit, own, next, show, life, weather, film, look: params.get('look') ?? look, holder: haunt, screen: face,
      groups: { home, hall, ...flats },
      relight: applyLight,
      dress(group, kind) {
        const layer = casts[kind === 'room' ? 'home' : kind]
        lightMaterials(group, kind, rig)
        group.traverse(o => o.layers.enable(layer))
      },
      relay: () => relay(4), sit, stand, capture, begin, climb, say, settled,
    }
    night = mode === 'night' ? nightfall(house) : days(house)
    if (debug) Object.assign((window as any).app, { night })
    night.warn(() => {
      night!.ui.root.remove()
      night = null
    })
  }
  const debug = params.has('debug')
  $('night').addEventListener('click', e => {
    e.stopPropagation()
    dusk()
  })
  $('days').addEventListener('click', e => {
    e.stopPropagation()
    dusk('days')
  })
  addEventListener('keyup', e => night?.release(e.code))
  addEventListener('keydown', e => {
    const typing = e.target instanceof HTMLTextAreaElement
    if (e.code === 'Escape' && walk.seat?.locked && walk.zoom > 1) return magnify()
    if (e.code === 'Escape' && walk.seat) return stand()
    if (night?.on && ['Tab', 'Space'].includes(e.code)) e.preventDefault()
    if (typing || e.repeat || !started || e.metaKey || e.ctrlKey) return
    if (night?.key(e.code)) return
    if (chat.key(e.code) || visit.key(e.code)) return
    if (e.code === 'KeyE') {
      if (walk.seat) stand()
      else if (use.current) use.current.use()
      else if (own.held) {
        own.shoot()
        chat.snap(camera)
      }
    } else if (e.code === 'KeyT') use.night()
    else if (e.code === 'KeyR') {
      weather.next()
      sound.click()
    } else if (e.code === 'KeyG') show.now ? show.stop() : show.next()
    else if (e.code === 'KeyZ') magnify()
    else if (e.code === 'KeyM') sound.mute(muted = !muted)
    else if (walk.seat && !walk.seat.locked && /^(Key[WASD]|Arrow)/.test(e.code)) stand()
  })

  const lens = $('zoom')
  const magnify = () => {
    walk.zoom = walk.zoom > 1 ? 1 : 2.5
    sound.click()
  }
  lens.addEventListener('click', () => {
    magnify()
    lens.blur()
    if (!walk.seat?.locked) capture()
  })
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    if (started && !walk.seat?.locked) walk.zoom *= Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016))
  }, { passive: false })

  const corner = new T.Vector3()
  function placeDesktop() {
    const px = (x: number, y: number) => {
      corner.set(x, y, screen.z - .003).project(camera)
      return [(corner.x * .5 + .5) * innerWidth, (.5 - corner.y * .5) * innerHeight]
    }
    const [l, t] = px(screen.x + screen.w / 2, screen.y + screen.h / 2), [r] = px(screen.x - screen.w / 2, screen.y)
    pc.fit(l, t, r - l)
  }

  const prompt = $('prompt')
  let prev = performance.now(), elapsed = 0, recapture = false, beat = 0, step = 0, busy = false, shown = '', focus = ''
  const relit = new Set<UnitName>()
  const bright = { value: 1.2 }
  function frame(now: number) {
    const raw = (now - prev) / 1000, dt = Math.min(raw, .06)
    prev = now
    if (document.hidden) return
    elapsed += dt
    const changed = advance(dt)
    if (changed.has('door')) {
      applyDoor()
      lamps.refresh()
    }
    if (changed.has('entry')) {
      applyEntry()
      lamps.refresh()
      lamps.refreshHall()
    }
    if (changed.has('privy') || changed.has('stall') || changed.has('lid')) applyBath()
    if (changed.has('privy')) lamps.refresh()
    if (changed.has('lid')) lamps.refreshUnit('bath')
    water.update(dt, fittings)
    const kettle = own.update(dt)
    if (changed.has('curtain')) {
      own.applyCurtain()
      lamps.refresh()
    }
    if (changed.has('fairy')) probes.blend()
    next.update(dt)
    // 妹が屋上に居て自分も屋上なら、同じ場所に居るものとして見る
    const eye = storey.floor === 4 || storey.floor === roof.floor && her.aloft ? camera.position : elsewhere
    life.update(dt, eye, started, chat.on)
    if (!home.visible && !her.errand) her.tick(dt)
    else {
      const moved = her.update(dt, night?.notice('sister') ?? eye, started), settled = her.busy !== busy
      busy = her.busy
      if (moved && step++ % 2 === 0 || settled) {
        if (her.place === 'room') lamps.refresh()
        else if (her.place === 'hall') lamps.refreshHall(her.group.position.z)
        else if (live.privy.value) lamps.refreshUnit('bath')
      }
    }
    for (const name of neighbours) if (changed.has(gates[name])) {
      next.apply()
      lamps.refreshUnit(name)
      lamps.refreshHall()
    }
    if (rooms.atelier.visible) {
      host.update(dt, night?.notice('painter') ?? camera.position, started, live.atelier.value > .5)
      if (step++ % 2 === 0) lamps.refreshUnit('atelier')
    }
    const switched = unitNames.filter(name => changed.has(name))
    if (switched.length) {
      probes.blend()
      switched.forEach(name => relit.add(name))
    } else if (relit.size && !mirror.busy && !recapture) {
      mirror.start([...relit])
      relit.clear()
    }
    const turning = weather.update(dt)
    if (turning || changed.has('curtain') || changed.has('night') || changed.has('ceiling') || changed.has('lamp')) {
      applyLight()
      recapture = true
      if (!mirror.busy) mirror.start(['room', 'city'])
      if (beat++ % 2 === 0) mirror.step()
    } else if (recapture) {
      recapture = false
      mirror.start(['room', 'city', 'hall'])
    } else if (mirror.busy) mirror.step()
    walk.update(dt)
    lift.update(dt, camera.position)
    lamps.flickerHall(storeys.update(dt, camera.position))
    sound.storeys(storeys.levels)
    camera.position.y += lift.sway
    night?.look(dt)
    // 扉が閉まっている間は向こう側を描かない
    const through = live.entry.value > 0, ajar = live.privy.value > 0
    // 屋上では屋上と街、それに下を覗いたときの自分の建物の外壁 (home) だけを描く
    const aloft = walk.aloft
    const place: Place = aloft ? 'roof' : where(camera.position.x, camera.position.z), inner = place === 'atelier' || place === 'washitsu' || place === 'darkroom' ? place : null
    const upstairs = storey.floor === 4
    hall.visible = !aloft && (place === 'hall' || (inner ? live[gates[inner]].value > 0 : through && (place === 'room' || ajar)))
    home.visible = city.visible = aloft || place === 'room' || (place === 'bath' ? ajar : through && hall.visible && upstairs)
    bath.visible = !aloft && (place === 'bath' || ajar && home.visible)
    top.visible = aloft
    for (const name of neighbours) rooms[name].visible = place === name || hall.visible && upstairs && live[gates[name]].value > 0
    show.group.visible = shower.group.visible = home.visible
    const around = her.place
    her.group.visible = !her.hidden && (around === 'roof' ? top.visible : around === 'hall' ? hall.visible && upstairs : (around === 'bath' ? bath : home).visible)
    for (const [name, g] of Object.entries(her.outfits)) g.visible = name === around
    night?.update(dt, p => (p === 'room' ? home : p === 'hall' ? hall : p === 'roof' ? top : flats[p]).visible)
    chat.update(dt, camera, started, place, !!walk.seat?.locked)
    visit.update(dt, camera, started, place, walk.seat === seats.sofa && walk.arrived)
    show.update(dt, camera.position, started)
    shower.update()
    if (!walk.seat?.locked) show.shake(camera)
    lamps.update(weather.sun())
    murk.value = .0021 + air.mist.value ** 1.5 * .014
    if (home.visible) clouds.update()
    water.group.visible = bath.visible
    sky.position.copy(camera.position)
    model.clock()
    if (!walk.seat?.locked && minute !== pc.clock() && !night?.screening) {
      minute = pc.clock()
      // 第一夜は時計が速い。焼き付けは重いので、五分ごとに留める
      if (!night?.on || +minute.slice(-1) % 5 === 0) void project()
    }
    const n = live.night.value, lit = live.ceiling.value, dim = (1 - n) * Math.max(air.gloom.value, air.veil.value)
    const inside = T.MathUtils.lerp(3.2, T.MathUtils.lerp(7, 1.6, lit), n) * (1 - .25 * lit * (1 - n)) * (1 + live.curtain.value * (1 - n) * (1 - lit * .6) * .9)
    const out = T.MathUtils.lerp(1.15, 2.4, n)
    const goal = T.MathUtils.lerp(inside * (1 + dim * .55), out * (1 + dim * .75), walk.outside)
    let aim = T.MathUtils.lerp(goal, 1.9, walk.hall), closed = 0
    if (place in units) {
      const name = place as UnitName, depth = walk.inside(name)
      aim = T.MathUtils.lerp(aim, T.MathUtils.lerp(units[name].dark, units[name].aim, live[name].value), depth)
      closed = depth * (1 - live[gates[name]].value * .6)
    } else if (place === 'hall') closed = .45 * (1 - live.entry.value)
    aim = night?.bright(aim) ?? aim
    bright.value = elapsed < .2 ? aim : T.MathUtils.damp(bright.value, aim, 2.4, dt)
    film.exposure.value = bright.value
    screenGain.value = (walk.outside > .5 ? .5 : .62) / bright.value * shine.power.value
    sound.update(live.door.value, walk.outside, n, closed)
    sound.water({ tap: live.tap.value, shower: live.shower.value, fill: wash.fill.value, spout: wash.spout.value, fan: live.fan.value }, walk.inside('bath'), live.privy.value)
    const near = (name: typeof neighbours[number]) => upstairs ? Math.max(walk.inside(name), hall.visible ? live[gates[name]].value * .4 : 0, .05 * +(place === 'hall')) : 0
    const heard = aloft ? 0 : place === 'room' ? 1 : home.visible ? .28 : .04
    sound.house({ sink: live.sink.value * heard, stove: live.stove.value * heard, simmer: kettle.simmer * heard, whistle: kettle.whistle * heard, cool: live.cool.value * heard, oven: live.oven.value * heard, fridge: (.35 + live.fridge.value * .65) * heard })
    sound.den({ tv: live.tv.value * near('washitsu'), radio: live.radio.value * near('darkroom') })
    // 屋上の風。天気が荒れるほど強く、ゆっくり息をつくように強弱をつける
    const storm = Math.max(air.rain.value, air.snow.value * .8, air.gloom.value * .5)
    breeze.value = (.35 + storm * .55) * (.8 + .2 * Math.sin(elapsed * .37) * Math.sin(elapsed * .11 + 1))
    const gale = Math.max(air.rain.value * .7, air.snow.value * .5, air.mist.value * .4)
    sound.weather(air.rain.value, aloft ? Math.max(gale, .25 + breeze.value * .5) : gale, show.now === 'planet' ? air.veil.value : 0, closed)

    const spot = started && !walk.seat && !chat.on && !visit.on ? use.find(camera) : null
    const text = spot ? spot.text() : walk.seat && !walk.seat.locked && walk.arrived ? '起身' : started && own.held && !walk.seat && !chat.on && !visit.on ? '拍一张' : ''
    if (text !== shown) {
      shown = text
      prompt.classList.toggle('on', !!text)
      if (text) prompt.lastElementChild!.textContent = text
    }
    const power = walk.zoom === 1 ? '放大' : walk.seat?.locked ? '还原' : `还原 ${walk.zoom.toFixed(1)}×`
    if (power !== focus) {
      focus = power
      lens.querySelector('span')!.textContent = power
      lens.setAttribute('aria-pressed', String(walk.zoom > 1))
    }
    if (walk.seat?.locked && walk.arrived) {
      placeDesktop()
      if (!hidden && walk.settled) {
        hidden = true
        pc.show(true)
      }
    }
    if (bath.visible && glance.seen) {
      const veiled = shower.group.visible
      shower.group.visible = false
      glance.draw()
      shower.group.visible = veiled
    }
    film.draw(elapsed)
    own.expose(canvas)
    night?.expose()

    if (started) view.watch(raw)
  }
  for (let i = 0; i < 3; i++) {
    between(renderer, () => frame(performance.now()))
    await new Promise(requestAnimationFrame)
  }
  // 初回はシェーダーの変換が裏で続くので、描き終わるまで待つ
  const patience = setTimeout(() => progress(95, '第一次打开要多准备一会儿，之后会快很多'), 1200)
  await spanning('首帧/等显卡', () => (renderer.backend as any).device.queue.onSubmittedWorkDone())
  clearTimeout(patience)
  prev = performance.now()
  void renderer.setAnimationLoop((now: number) => between(renderer, () => frame(now)))
  progress(100, '')
  document.body.classList.add('ready')
  try {
    // 結末の画面から「もう一度」を選んだ時
    if (sessionStorage.getItem('my-room.night')) {
      sessionStorage.removeItem('my-room.night')
      setTimeout(dusk)
    }
    if (sessionStorage.getItem(again)) {
      sessionStorage.removeItem(again)
      setTimeout(() => dusk('days'))
    }
  } catch { /* 選び直せばよい */ }
  performance.mark('就绪')
  // 隣の部屋は、入口の画面を眺めている間に準備しておく
  let prepared = false
  void (async () => {
    // 今いる部屋の外と、普段は隠れている物。描く時と違う組み合わせを残さないよう、写り込みと鏡の分も済ませる
    const reveal = () => {
      for (const it of [show, water, own]) it.warm(true)
      shower.warm()
      return () => { for (const it of [show, water, own]) it.warm(false) }
    }
    try {
      for (const g of [hall, bath, home, show.group, shower.group, water.group]) await film.prepare(g, false, reveal)
      performance.mark('走廊和浴室准备完成')
      for (const [name, group] of [['hall', hall], ['bath', bath]] as const) {
        await mirror.prepare(group)
        mirror.start([name])
      }
      for (const g of [bath, home, her.outfits.bath!]) await glance.prepare(g)
      for (const name of ['hall', 'bath', 'roof'] as const) await film.prepare(her.outfits[name]!)
    } finally {
      near()
    }
    for (const name of neighbours) {
      await film.prepare(rooms[name])
      await mirror.prepare(rooms[name])
      mirror.start([name])
    }
    prepared = true
    performance.mark('后台准备完成')
  })()
  if (params.has('debug')) Object.assign(window, { app: { get prepared() { return prepared }, lift, top, climb, storey, post, storeys, relay, walk, target, live, sit, stand, use, renderer, camera, scene, sound, film, model, weather, show, air, clouds, home, hall, city, bath, rooms, next, own, her, life, chat, host, visit, water, wash, view, mirror, lamps, glance, dusk } })
}

function fail(error: unknown) {
  console.error(error)
  document.body.classList.add('failed')
  $('status').textContent = error instanceof Error ? error.message : '启动失败'
}
boot().catch(fail)

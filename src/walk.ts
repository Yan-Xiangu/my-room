import * as T from 'three'
import { balcony, bath, elevator, hall, ground, privy, roof, room, screen, toilet, tub, units, where, type Ground, type Place, type UnitName } from './layout'
import { obstacles } from './parts'

const { damp, clamp } = T.MathUtils
const radius = .2, closest = 6
// 一歩の長さ。速いほど大股になり、しゃがむと小刻みになる
const reach = (v: number, crouch: number) => (.42 + .21 * v) * (1 - crouch * .2)
// 足が着いた時に渡すもの。loud は 0〜1.4、side は左 -1 右 1
export type Footfall = { ground: Ground, loud: number, side: number }
export type Seat = { eye: T.Vector3, yaw: number, pitch: number, fov?: number, locked?: boolean, exit: [number, number] }

export const seats: Record<'desk' | 'balcony' | 'bed' | 'toilet' | 'tub' | 'sofa' | 'kotatsu' | 'bench', Seat> = {
  desk: { eye: new T.Vector3(screen.x, screen.y, screen.z - .56), yaw: Math.PI, pitch: 0, fov: 42, locked: true, exit: [.75, .85] },
  balcony: { eye: new T.Vector3(3.74, 1.02, 1.38), yaw: -1.18, pitch: .02, exit: [3.6, .7] },
  bed: { eye: new T.Vector3(1.12, 1.08, -1.4), yaw: -1.5, pitch: -.06, exit: [1.0, -.75] },
  toilet: { eye: new T.Vector3(toilet.x, 1.1, bath.z1 - .5), yaw: .12, pitch: -.06, exit: [.45, 3.12] },
  tub: { eye: new T.Vector3(tub.x - .02, .82, 2.82), yaw: -Math.PI + .42, pitch: -.1, exit: [-1.17, 3.1] },
  sofa: { eye: new T.Vector3(.02, 1.06, -2.98), yaw: .3, pitch: -.04, exit: [.4, -3.66] },
  kotatsu: { eye: new T.Vector3(-6.98, .86, -2.4), yaw: 1.75, pitch: -.08, exit: [-6.82, -2.4] },
  // 屋上の東の縁に置いたベンチ。街のほうを向いて座る
  bench: { eye: new T.Vector3(3.56, roof.y + 1.12, 1.8), yaw: -Math.PI / 2, pitch: -.12, exit: [3.0, 1.8] },
}
// 屋上の手すり壁の内側
const edge = .16 + radius

export function walker(canvas: HTMLCanvasElement, camera: T.PerspectiveCamera) {
  const pos = new T.Vector2(-2.2, .25), speed = new T.Vector2(), wish = new T.Vector2()
  const keys = new Set<string>()
  const eye = new T.Vector3(), look = new T.Euler(0, 0, 0, 'YXZ'), aim = new T.Quaternion()
  let yaw = -Math.PI / 2 - .12, pitch = -.06, smoothYaw = yaw, smoothPitch = pitch
  // stride は歩数。整数になった時に足が着く。gait は歩いている度合い、landed は最後に着いてからの歩数
  let stride = 0, gait = 0, landed = 0, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, level = 0, crouch = 0, aloft = false
  let seat: Seat | null = null, sit = 0, fov = 60, zoom = 1, settled = false
  let dragging = false
  const held = { eye: new T.Vector3(), yaw: 0, pitch: 0 }
  // 第一夜で使う。still は足を止め、lure は視線を引く相手、drag は足の重さ
  let still = false, lure: T.Vector3 | null = null, drag = 1
  const steps: ((step: Footfall) => void)[] = []

  const turn = (dx: number, dy: number) => {
    yaw -= dx * .0021 / zoom
    pitch = clamp(pitch - dy * .0021 / zoom, -1.45, 1.4)
  }
  addEventListener('keydown', e => {
    if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return
    // macOS は ⌘ を押している間、ほかのキーを離しても知らせてこない。歩き続けないよう数えない
    if (e.metaKey) return keys.clear()
    keys.add(e.code)
  })
  addEventListener('keyup', e => keys.delete(e.code))
  addEventListener('blur', () => keys.clear())
  addEventListener('mousemove', e => {
    if (seat?.locked) return
    if (document.pointerLockElement === canvas || dragging) turn(e.movementX, e.movementY)
  })
  canvas.addEventListener('pointerdown', () => dragging = document.pointerLockElement !== canvas)
  addEventListener('pointerup', () => dragging = false)

  // 画面がちょうど窓に収まる画角
  function fill() {
    const reach = screen.z - .003 - seats.desk.eye.z
    return 2 * Math.atan(Math.max(screen.h, screen.w / camera.aspect) / 2 / reach) * T.MathUtils.RAD2DEG
  }

  // 壁の内側へ戻す
  function bound() {
    const place = where(pos.x, pos.y)
    if (aloft) {
      pos.x = clamp(pos.x, roof.x0 + edge, roof.x1 - edge)
      pos.y = clamp(pos.y, roof.z0 + edge, roof.z1 - edge)
    } else pos.x = clamp(pos.x, units.washitsu.x0 + radius, balcony.x1 - .12)
    if (aloft) { /* 屋上は手すり壁と置き物の当たりだけ */ } else if (place !== 'room' && place !== 'hall' && place !== 'bath') {
      const u = units[place]
      pos.x = u.door.s > 0 ? Math.max(pos.x, u.x0 + radius) : Math.min(pos.x, u.x1 - radius)
      pos.y = clamp(pos.y, u.z0 + radius, u.z1 - radius)
    } else if (place === 'bath') {
      pos.x = clamp(pos.x, bath.x0 + radius, bath.x1 - radius)
      pos.y = Math.min(pos.y, bath.z1 - radius)
    } else {
      const area = place === 'hall' ? hall : room, doorway = area === room && Math.abs(pos.x - privy.x) < privy.w / 2
      // 廊下の突き当たりはエレベーターのかごへ続く。戸と壁は当たりで塞ぐ
      const cab = area === hall && Math.abs(pos.x - elevator.x) < elevator.x1 - elevator.x
      pos.y = clamp(pos.y, area.z0 + radius, doorway ? Infinity : cab ? elevator.z1 - radius : area.z1 - radius)
    }
  }
  // 置き物から押し出す。押されたら true
  function push() {
    let hit = false
    for (const { x, z, w, d, top } of obstacles) {
      if (!!top !== aloft) continue
      const dx = pos.x - clamp(pos.x, x - w, x + w), dz = pos.y - clamp(pos.y, z - d, z + d)
      const dist = dx * dx + dz * dz
      if (dist >= radius * radius - 1e-7) continue
      hit = true
      if (dist > 1e-9) {
        const out = radius / Math.sqrt(dist) - 1
        pos.x += dx * out
        pos.y += dz * out
      } else {
        // 中に入ってしまったら近い面へ押し出す
        const ox = w - Math.abs(pos.x - x), oz = d - Math.abs(pos.y - z)
        if (ox < oz) pos.x = x + Math.sign(pos.x - x || 1) * (w + radius)
        else pos.y = z + Math.sign(pos.y - z || 1) * (d + radius)
      }
    }
    return hit
  }
  // 隅では、一つから押し出された先がもう一つの中のことがある
  function collide() {
    bound()
    for (let i = 0; i < 4 && push(); i++) bound()
  }
  const land = (loud: number) => {
    landed = 0
    const step = { ground: ground(pos.x, pos.y, aloft), loud: loud * (1 - crouch * .72), side: Math.round(stride) % 2 ? 1 : -1 }
    steps.forEach(f => f(step))
  }

  return {
    get seat() { return seat },
    set still(on: boolean) { still = on },
    set lure(at: T.Vector3 | null) { lure = at },
    set drag(k: number) { drag = k },
    // 画面の揺れを止める
    set calm(on: boolean) { calm = on },
    // 足音の大きさ。止まっていれば 0、歩けば 0.5 前後、走れば 1、しゃがめば小さい
    get loud() { return Math.min(1, speed.length() / 2.5) ** 1.3 * (1 - crouch * .72) },
    get crouch() { return crouch },
    get yaw() { return yaw },
    get outside() { return aloft ? 1 : clamp((camera.position.x - 2.7) / .7, 0, 1) },
    get hall() { return aloft ? 0 : clamp((room.x0 + .1 - camera.position.x) / .5, 0, 1) },
    get place(): Place { return aloft ? 'roof' : where(camera.position.x, camera.position.z) },
    // 屋上に居るかどうか。切り替えると目の高さもすぐに移す
    get aloft() { return aloft },
    set aloft(on: boolean) {
      aloft = on
      level = on ? roof.y : 0
    },
    // 戸口をくぐってどれだけ奥へ入ったか
    inside(name: UnitName) {
      const { x, s } = units[name].door
      if (name === 'bath') return this.place === 'bath' ? clamp((camera.position.z - room.z1 + .1) / .4, 0, 1) : 0
      return this.place === name ? clamp((x - camera.position.x) * s / .5, 0, 1) : 0
    },
    get zoom() { return zoom },
    get settled() { return settled },
    set zoom(value: number) {
      zoom = value < 1.06 ? 1 : Math.min(closest, value)
    },
    pos, steps,
    view(x: number, z: number, y: number, p: number) {
      pos.set(x, z)
      yaw = smoothYaw = y
      pitch = smoothPitch = p
    },
    sit(next: Seat) {
      held.eye.copy(camera.position)
      held.yaw = smoothYaw
      held.pitch = smoothPitch
      seat = next
      zoom = 1
      sit = 0
      speed.set(0, 0)
      const spin = Math.round((yaw - next.yaw) / (Math.PI * 2)) * Math.PI * 2
      yaw = next.yaw + spin
      pitch = next.pitch
    },
    stand() {
      if (!seat) return
      pos.set(...seat.exit)
      held.eye.copy(camera.position)
      held.yaw = smoothYaw
      held.pitch = smoothPitch
      smoothYaw = yaw
      smoothPitch = pitch
      seat = null
      zoom = 1
      sit = 0
    },
    get arrived() { return sit >= 1 },
    update(dt: number) {
      const on = (...codes: string[]) => codes.some(c => keys.has(c)) ? 1 : 0
      wish.set(on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp'))
      if (seat || still) wish.set(0, 0)
      const low = !seat && !!on('KeyC', 'ControlLeft')
      // 後ろ歩きと横歩きは少し遅い。しゃがんだままは走れない
      if (wish.lengthSq()) {
        wish.normalize()
        const run = !low && on('ShiftLeft', 'ShiftRight') && wish.y <= 0
        wish.multiplyScalar((run ? 2.5 : 1.5) * (1 - .22 * Math.max(0, wish.y) - .1 * Math.abs(wish.x)) * (1 - crouch * .45) * drag)
      }
      if (lure) {
        const dx = lure.x - camera.position.x, dz = lure.z - camera.position.z, k = 1 - Math.exp(-9 * dt)
        yaw += (T.MathUtils.euclideanModulo(Math.atan2(-dx, -dz) - yaw + Math.PI, Math.PI * 2) - Math.PI) * k
        pitch += (Math.atan2(lure.y - camera.position.y, Math.hypot(dx, dz)) - pitch) * k
      }
      wish.rotateAround({ x: 0, y: 0 } as T.Vector2, -yaw)
      speed.x = damp(speed.x, wish.x, 11, dt)
      speed.y = damp(speed.y, wish.y, 11, dt)
      const before = pos.clone(), parts = Math.max(1, Math.ceil(speed.length() * dt / .08))
      for (let i = 0; i < parts; i++) {
        pos.addScaledVector(speed, dt / parts)
        if (!seat) collide()
      }
      const moved = pos.distanceTo(before)
      // 壁に向かって押し続けても、進んだ分しか歩いたことにしない
      if (dt && moved / dt < speed.length()) speed.subVectors(pos, before).divideScalar(dt)
      const pace = speed.length(), walking = wish.lengthSq() > 0
      // 歩き出しは、半歩ほどで最初の足が着く
      if (gait < .04 && walking) stride = Math.floor(stride) + .55
      const phase = Math.floor(stride), forward = moved / reach(pace, crouch)
      stride += forward
      landed += forward
      if (Math.floor(stride) !== phase) land(.55 + Math.min(1, pace / 2.5) * .75)
      // 止まる時は、浮いている足をそっと揃える
      else if (!walking && pace < .45 && landed > .3 && landed < 1) land(.4)
      gait = damp(gait, Math.min(1, pace / 1.5), 9, dt)
      smoothYaw = damp(smoothYaw, yaw, 28, dt)
      smoothPitch = damp(smoothPitch, pitch, 28, dt)
      level = aloft ? roof.y : damp(level, pos.x > room.x1 + .07 ? balcony.floor : 0, 12, dt)
      crouch = damp(crouch, low ? 1 : 0, 9, dt)
      // 足が着く時に一番低く、片足に乗る時に一番高い。左右には二歩で一往復する。拡大中は揺れも大きく見えるので抑える
      const swing = calm ? 0 : gait * (.75 + Math.min(1, pace / 2.5) * .55) / zoom
      const bob = -Math.cos(stride * Math.PI * 2) * .011 * swing, sway = Math.sin(stride * Math.PI) * .008 * swing
      eye.set(pos.x + Math.cos(smoothYaw) * sway, 1.54 + level - crouch * .62 + bob, pos.y - Math.sin(smoothYaw) * sway)
      look.set(smoothPitch, smoothYaw, -sway * .22)
      let wide = clamp(70 - (camera.aspect - 1) * 11, 54, 72)
      sit = Math.min(1, sit + dt / .95)
      const k = sit * sit * (3 - 2 * sit)
      if (seat) {
        eye.copy(held.eye).lerp(seat.eye, k)
        look.set(T.MathUtils.lerp(held.pitch, smoothPitch, k), T.MathUtils.lerp(held.yaw, smoothYaw, k), 0)
        if (seat.fov) wide = seat.fov
      } else if (sit < 1 && held.eye.lengthSq()) {
        eye.lerpVectors(held.eye, eye, k)
        look.set(T.MathUtils.lerp(held.pitch, smoothPitch, k), T.MathUtils.lerp(held.yaw, smoothYaw, k), 0)
      }
      camera.position.copy(eye)
      camera.quaternion.copy(aim.setFromEuler(look))
      if (zoom > 1) {
        wide = seat?.locked ? fill() : 2 * Math.atan(Math.tan(wide * T.MathUtils.DEG2RAD / 2) / zoom) * T.MathUtils.RAD2DEG
      }
      fov = damp(fov, wide, zoom > 1 ? 9 : 6, dt)
      settled = Math.abs(fov - wide) < .25
      if (Math.abs(camera.fov - fov) > .001) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
    },
  }
}

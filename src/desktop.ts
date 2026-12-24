import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'
import { defaultNote, owner, projects, tracks } from './config'
import { levels, type Level, type Picture } from './quality'
import { habits, type Daily, type Habit } from './daily'
import type { Sound } from './sound'
import { target, toggleNight } from './state'
import { events, type EventName, type Spectacle } from './events'
import { wallpaper } from './wallpaper'
import { weathers, type Climate, type Weather } from './weather'
import { hour } from './timing'

const width = 1440, height = 811
const apps = { projects: '项目', music: '音乐', notes: '便签', room: '房间' } as const
type App = keyof typeof apps
const glyphs = {
  projects: '<path d="M3.5 7.2c0-1 .8-1.7 1.7-1.7h4.2l2 2.2h7.4c1 0 1.7.8 1.7 1.7v8c0 1-.8 1.7-1.7 1.7H5.2c-1 0-1.7-.8-1.7-1.7z"/>',
  music: '<path d="M9.5 17.5V6.5l9-2v11"/><circle cx="7.2" cy="17.5" r="2.3"/><circle cx="16.2" cy="15.5" r="2.3"/>',
  notes: '<path d="M6 4.5h12v15H6zM9 9h6M9 12.5h6M9 16h3.5"/>',
  room: '<path d="M4.5 11L12 4.8 19.5 11v8.2h-5v-5.4h-5v5.4h-5z"/>',
  leave: '<path d="M12 4v7.5M7.3 6.8a7.2 7.2 0 1 0 9.4 0"/>',
  ceiling: '<path d="M12 3v4M5 14a7 7 0 0 1 14 0zM9.5 17a2.5 2.5 0 0 0 5 0"/>',
  lamp: '<path d="M8 20h8M12 20v-4L7 11l4-5M9 4l6 5.5-2.5 2z"/>',
  door: '<path d="M4 4h16v16H4zM12 4v16M9.5 11v2M14.5 11v2"/>',
  night: '<path d="M19 14.5A7.8 7.8 0 0 1 9.5 5a7.8 7.8 0 1 0 9.5 9.5z"/>',
  wifi: '<path d="M4 10a12 12 0 0 1 16 0M7 13.5a7.5 7.5 0 0 1 10 0M10 16.8a3 3 0 0 1 4 0"/>',
  sound: '<path d="M5 10v4h3l4 3.5v-11L8 10zM15 9.5a4 4 0 0 1 0 5M17.5 7.5a7 7 0 0 1 0 9"/>',
}
const svg = (name: keyof typeof glyphs) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${glyphs[name]}</svg>`
const clock = () => hour.now().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
const day = () => new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' })
const escape = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
const noteKey = 'my-room.note'

function readNote() {
  try { return localStorage.getItem(noteKey) ?? defaultNote } catch { return defaultNote }
}

// 机の上のモニターに映る画面。操作後の DOM をそのまま焼き付ける
export function monitorScreen() {
  const canvas = document.createElement('canvas')
  canvas.width = 2560
  canvas.height = 1440
  const c = canvas.getContext('2d')!
  const paper = wallpaper()
  c.drawImage(paper, 0, 0, canvas.width, canvas.height)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 16
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  const root = document.getElementById('desktop')
  root?.style.setProperty('--wall', `url(${paper.toDataURL('image/jpeg', .9)})`)
  let order = 0
  return {
    texture,
    async capture() {
      if (!root) return
      const turn = ++order
      const copy = root.cloneNode(true) as HTMLElement
      copy.className = 'on still'
      copy.style.transform = 'none'
      const typed = root.querySelectorAll('textarea')
      copy.querySelectorAll('textarea').forEach((t, i) => t.textContent = typed[i].value)
      const holder = document.createElement('div')
      const style = document.createElement('style')
      style.textContent = document.querySelector('head style')!.textContent
      holder.append(style, copy)
      const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${width} ${height}"><foreignObject width="${width}" height="${height}">${new XMLSerializer().serializeToString(holder)}</foreignObject></svg>`
      const image = new Image()
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup)
      await image.decode()
      if (turn !== order) return
      c.drawImage(image, 0, 0, canvas.width, canvas.height)
      texture.needsUpdate = true
    },
  }
}

export function desktop(sound: Sound, leave: () => void, weather: Climate, show: Spectacle, view: Picture, life: Daily) {
  let sync = () => {}
  weather.listeners.push(() => sync())
  show.listeners.push(() => sync())
  view.listeners.push(() => sync())
  life.listeners.push(() => sync())
  const root = document.getElementById('desktop')!
  root.innerHTML = `
    <header><span><b>${escape(owner)}</b><i id="front"></i></span><span class="tray">${svg('sound')}${svg('wifi')}<i id="now"></i></span></header>
    <div class="windows"></div>
    <nav>${(Object.keys(apps) as App[]).map(a => `<button data-app="${a}" aria-label="${apps[a]}" title="${apps[a]}">${svg(a)}</button>`).join('')}
    <hr><button data-leave aria-label="离开电脑" title="离开">${svg('leave')}</button></nav>`
  const area = root.querySelector<HTMLElement>('.windows')!
  const front = root.querySelector('#front')!
  const open = new Map<App, HTMLElement>()
  let top = 1
  const raise = (app: App) => {
    const w = open.get(app)!
    w.style.zIndex = String(++top)
    open.forEach((el, key) => el.classList.toggle('front', key === app))
    front.textContent = apps[app]
  }
  const dots = () => root.querySelectorAll<HTMLElement>('nav [data-app]').forEach(b => b.classList.toggle('open', open.has(b.dataset.app as App)))

  const cover = (color: string, i: number) => `<span class="cover" style="--tint:${escape(color)};--turn:${i * 47}deg"></span>`
  const body: Record<App, (el: HTMLElement) => void> = {
    projects(el) {
      const kinds = [...new Set(projects.map(p => p.kind))]
      let kind = ''
      const render = () => {
        const list = projects.filter(p => !kind || p.kind === kind)
        el.innerHTML = `<aside><small>分类</small>${['', ...kinds].map(k =>
          `<button data-kind="${escape(k)}" class="${k === kind ? 'on' : ''}">${escape(k || '全部项目')}<em>${k ? projects.filter(p => p.kind === k).length : projects.length}</em></button>`).join('')}</aside>
          <div class="cards">${list.map(p => `<article>${cover(p.color, projects.indexOf(p))}<h3>${escape(p.name)}</h3><small>${escape(p.kind)}</small><p>${escape(p.text)}</p>
          ${p.link?.startsWith('https://') ? `<a href="${escape(p.link)}" target="_blank" rel="noopener noreferrer">打开链接</a>` : ''}</article>`).join('')}</div>`
      }
      el.addEventListener('click', e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-kind]')
        if (!b) return
        kind = b.dataset.kind!
        render()
      })
      render()
    },
    music(el) {
      const render = () => {
        const { track, playing, volume } = sound.player, t = tracks[track]
        el.innerHTML = `<div class="player">${cover(t.color, track + 2)}
          <div><h3>${escape(t.title)}</h3><small>${escape(t.mood)} · ${t.bpm} BPM</small>
          <div class="keys"><button data-go="-1" aria-label="上一首"><svg viewBox="0 0 24 24"><path d="M6 5h2.5v14H6zM19 5v14L9 12z"/></svg></button><button data-toggle aria-label="${playing ? '暂停' : '播放'}"><svg viewBox="0 0 24 24"><path d="${playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M7 4.5v15l12-7.5z'}"/></svg></button><button data-go="1" aria-label="下一首"><svg viewBox="0 0 24 24"><path d="M15.5 5H18v14h-2.5zM5 5v14l10-7z"/></svg></button></div>
          <label>${svg('sound')}<input type="range" aria-label="音量" min="0" max="1" step=".01" value="${volume}"></label></div></div>
          <ol>${tracks.map((x, i) => `<li><button data-track="${i}" class="${i === track ? 'on' : ''}"><span>${i === track && playing ? '<b class="bars"><i></i><i></i><i></i></b>' : i + 1}</span>${escape(x.title)}<small>${escape(x.mood)}</small></button></li>`).join('')}</ol>`
      }
      el.addEventListener('click', e => {
        const b = (e.target as HTMLElement).closest('button')
        if (!b) return
        if (b.dataset.go) sound.play(sound.player.track + Number(b.dataset.go))
        else if (b.dataset.track) sound.play(Number(b.dataset.track))
        else sound.player.playing ? sound.pause() : sound.play()
      })
      el.addEventListener('input', e => sound.volume(Number((e.target as HTMLInputElement).value)))
      sound.listeners.push(() => el.isConnected && render())
      render()
    },
    notes(el) {
      el.innerHTML = `<time>${day()}</time>`
      const text = document.createElement('textarea')
      text.value = readNote()
      text.spellcheck = false
      text.setAttribute('aria-label', '便签')
      text.addEventListener('input', () => {
        try { localStorage.setItem(noteKey, text.value) } catch { text.title = '浏览器禁止了本地存储，内容不会保存' }
      })
      el.append(text)
    },
    room(el) {
      const render = () => {
        const tiles = [['ceiling', '顶灯', '开', '关'], ['lamp', '台灯', '开', '关'], ['door', '阳台门', '打开', '关闭'], ['night', '夜晚', '夜晚', '黄昏']] as const
        el.innerHTML = tiles.map(([k, name, on, off]) =>
          `<button class="tile" data-key="${k}" role="switch" aria-checked="${!!target[k]}">${svg(k)}<span>${name}<small>${target[k] ? on : off}</small></span></button>`).join('') +
          `<h4>天气${show.now ? '<small>事件结束后生效</small>' : ''}</h4><div class="picks" role="group" aria-label="天气">${(Object.keys(weathers) as Weather[]).map(k =>
            `<button data-weather="${k}" aria-pressed="${weather.chosen === k}">${weathers[k]}</button>`).join('')}</div>` +
          `<h4>天空事件<label><input type="checkbox" data-auto="sky" ${show.auto ? 'checked' : ''}>随机出现</label></h4><div class="picks" role="group" aria-label="天空事件">${(Object.keys(events) as EventName[]).map(k =>
            `<button data-event="${k}" aria-pressed="${show.now === k}">${events[k]}</button>`).join('')}</div>` +
          `<h4>妹妹的日常<label><input type="checkbox" data-auto="life" ${life.auto ? 'checked' : ''}>自动进行</label></h4><div class="picks" role="group" aria-label="妹妹的日常">${(Object.keys(habits) as Habit[]).map(k =>
            `<button data-habit="${k}" aria-pressed="${life.now === k}"${life.now ? ' disabled' : ''}>${habits[k]}</button>`).join('')}</div>` +
          `<h4>画质</h4><div class="picks" role="group" aria-label="画质">${(Object.keys(levels) as Level[]).map(k =>
            `<button data-level="${k}" aria-pressed="${view.level === k}">${levels[k]}</button>`).join('')}</div>`
      }
      sync = render
      el.addEventListener('change', e => {
        const { dataset, checked } = e.target as HTMLInputElement
        if (dataset.auto === 'life') life.auto = checked
        else show.auto = checked
      })
      el.addEventListener('click', e => {
        const data = (e.target as HTMLElement).closest('button')?.dataset
        if (data?.weather) weather.choose(data.weather as Weather)
        if (data?.event) show.now === data.event ? show.stop() : show.start(data.event as EventName)
        if (data?.level) view.choose(data.level as Level)
        if (data?.habit) life.start(data.habit as Habit)
        if (data?.weather || data?.event || data?.level || data?.habit) return sound.click()
        const key = data?.key as keyof typeof target | undefined
        if (!key) return
        if (key === 'night') toggleNight()
        else target[key] = target[key] ? 0 : 1
        if (key === 'door') sound.slide()
        else sound.click()
        render()
      })
      render()
    },
  }
  const place: Record<App, [number, number, number, number]> = {
    projects: [72, 62, 830, 590], music: [946, 62, 424, 372], notes: [946, 458, 424, 226], room: [500, 70, 400, 612],
  }

  function launch(app: App) {
    if (open.has(app)) return raise(app)
    const w = document.createElement('section')
    const [x, y, ww, hh] = place[app]
    Object.assign(w.style, { left: x + 'px', top: y + 'px', width: ww + 'px', height: hh + 'px' })
    w.innerHTML = `<h2><button aria-label="关闭"></button><span>${apps[app]}</span></h2><div class="body ${app}"></div>`
    w.addEventListener('pointerdown', () => open.has(app) && raise(app))
    const bar = w.querySelector('h2')!
    bar.querySelector('button')!.addEventListener('click', () => {
      w.remove()
      open.delete(app)
      front.textContent = ''
      dots()
    })
    bar.addEventListener('pointerdown', e => {
      if ((e.target as HTMLElement).closest('button')) return
      bar.setPointerCapture(e.pointerId)
      const scale = root.getBoundingClientRect().width / width
      const from = [e.clientX, e.clientY, w.offsetLeft, w.offsetTop]
      const move = (m: PointerEvent) => {
        w.style.left = Math.min(width - 80, Math.max(80 - w.offsetWidth, from[2] + (m.clientX - from[0]) / scale)) + 'px'
        w.style.top = Math.min(height - 100, Math.max(32, from[3] + (m.clientY - from[1]) / scale)) + 'px'
      }
      bar.addEventListener('pointermove', move)
      bar.addEventListener('lostpointercapture', () => bar.removeEventListener('pointermove', move), { once: true })
    })
    area.append(w)
    open.set(app, w)
    body[app](w.querySelector('.body')!)
    raise(app)
    dots()
  }

  root.querySelector('nav')!.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b) return
    sound.click()
    if (b.dataset.app) launch(b.dataset.app as App)
    else leave()
  })
  const now = root.querySelector('#now')!
  const tick = () => now.textContent = day() + '  ' + clock()
  tick()
  setInterval(tick, 5000)

  ;(['notes', 'music', 'projects'] as const).forEach(launch)

  return {
    clock,
    show(on: boolean) {
      if (on) sync()
      root.classList.toggle('on', on)
      root.inert = !on
      if (!on) (document.activeElement as HTMLElement | null)?.blur()
    },
    fit(left: number, topEdge: number, w: number) {
      root.style.transform = `translate(${left}px,${topEdge}px) scale(${w / width})`
    },
  }
}

// 第一夜の画面。注意書き、時計、目的、紙、手帳、選択肢、息、結末
const css = `
.nightly{position:fixed;inset:0;z-index:11;pointer-events:none;color:#e9e4da;font-family:"Hiragino Mincho ProN","Songti SC",serif;letter-spacing:.06em}
.nightly>*{position:absolute}
.nightly button{font:inherit;color:inherit;letter-spacing:inherit}
.nightly .clock{left:28px;top:20px;font-size:26px;opacity:0;transition:opacity 1s;text-shadow:0 1px 6px #000}
.nightly .task{text-wrap:balance;left:29px;top:62px;max-width:330px;font-size:15px;line-height:1.7;opacity:0;transition:opacity 1s;text-shadow:0 1px 5px #000}
.nightly .clock.on{opacity:.85}.nightly .task.on{opacity:.75}
.nightly .hint{left:29px;bottom:24px;font-size:13px;opacity:.5;text-shadow:0 1px 4px #000}
.nightly .hint kbd{font-size:11px;margin:0 5px 0 12px}
.nightly .words{left:50%;bottom:17vh;transform:translateX(-50%);max-width:min(720px,86vw);font-size:20px;line-height:1.8;text-align:center;opacity:0;transition:opacity .35s;text-shadow:0 0 8px #000,0 1px 3px #000}
.nightly .words.on{opacity:1}
.nightly .replies{left:50%;bottom:7vh;transform:translateX(-50%);display:grid;gap:7px;width:min(360px,86vw);margin:0;padding:0;list-style:none;pointer-events:auto}
.nightly .replies:empty{display:none}
.nightly .replies button{width:100%;padding:8px 14px;border-radius:3px;background:#0b0a0bd9;text-align:left;font-size:16px}
.nightly .replies button:hover{background:#3a1614e8}
.nightly .replies kbd{margin-right:12px}
.nightly .replies button:disabled{opacity:.38;pointer-events:none}
.nightly .lungs{left:50%;bottom:5vh;width:180px;height:3px;margin-left:-90px;background:#fff2;opacity:0;transition:opacity .3s}
.nightly .lungs.on{opacity:1}
.nightly .lungs i{display:block;height:100%;background:#d8d2c4;transform-origin:0 50%}
.nightly .lungs.low i{background:#b3261e}
.nightly .veil{inset:0;background:#000;opacity:0;transition:opacity var(--fade,.5s)}
.nightly .peep{inset:0;opacity:0;background:radial-gradient(circle at 50% 50%,#0000 0 31vh,#000c 38vh,#000 42vh)}
.nightly .peep.on{opacity:1}
.nightly .paper{left:50%;top:50%;width:min(560px,88vw);max-height:88vh;overflow:auto;padding:44px 50px 38px;transform:translate(-50%,-50%) rotate(var(--tilt,-1deg));background:#e4dcc8 linear-gradient(100deg,#0000 0 49.6%,#b9ae9444 50%,#0000 50.6%);color:#27211c;box-shadow:0 20px 80px #000;pointer-events:auto;font-size:18px;line-height:1.95;letter-spacing:.03em}
.nightly .paper h2{margin:0 0 14px;font-size:25px;font-weight:600;letter-spacing:.2em}
.nightly .paper ol{margin:0;padding-left:1.5em}.nightly .paper li{margin:0 0 9px;padding-left:.3em}
.nightly .paper em{font-style:normal;color:#8e1f17}
.nightly .paper footer{margin-top:18px;font-size:14px;opacity:.65}
.nightly .paper canvas{position:static;width:100%;height:auto;display:block;background:#ddd;border:14px solid #efece4}
.nightly .paper.bare{padding:0;background:none}
.nightly .paper.bare footer{color:#e9e4da;text-align:center;opacity:.8}
.nightly .paper.book{background:#22201f;color:#e2dccf;--tilt:.4deg}
.nightly .front{inset:0;box-sizing:border-box;overflow:auto;display:grid;place-content:safe center;justify-items:center;gap:18px;padding:30px;background:#060506;text-align:center;pointer-events:auto;font-size:17px;line-height:2}
.nightly .front h1{margin:0;font-size:46px;font-weight:400;letter-spacing:.42em;text-indent:.42em}
.nightly .front p{margin:0;max-width:560px;opacity:.82;white-space:pre-line}
.nightly .front .row{display:flex;gap:14px;align-items:center;justify-content:center;flex-wrap:wrap}
.nightly .front button{padding:8px 26px;border:1px solid #e9e4da55;border-radius:2px}
.nightly .front button:hover{background:#8e1f17;border-color:#8e1f17}
.nightly .front button[aria-pressed=true]{background:#e9e4da;color:#0a0909}
.nightly .front button:disabled{opacity:.35;pointer-events:none}
.nightly .front ul{margin:0;padding:0;list-style:none;font-size:15px;opacity:.7}
.nightly .front canvas{position:static;display:block;width:min(400px,80vw,38vh);height:auto;border:10px solid #efece4;transform:rotate(-1.2deg);box-shadow:0 10px 50px #000;animation:develop 3.5s both}
#finale{gap:14px;line-height:1.8}#finale h1{font-size:min(46px,6vh)}#finale ul{max-height:20vh;overflow:auto;padding:0 14px;line-height:1.75;scrollbar-width:thin;scrollbar-color:#e9e4da44 #0000}
@keyframes develop{from{filter:brightness(0)}}
body.nightfall #notice{font-family:"Hiragino Mincho ProN","Songti SC",serif;background:#0b0a0bcc}
body.nightfall #zoom{display:none}
body.hiding #prompt{top:auto;bottom:9vh;opacity:.45}
body.hiding #prompt:not(.on){opacity:0}
/* 選択肢は普段 4 行まで。多い時は --rows で押し上げる。画面の高さに関わらず、その上へ逃がす */
.asking .nightly .words{bottom:calc(7vh + 92px + var(--rows,4)*47px)}
.asking .talk{bottom:calc(7vh + 18px + var(--rows,4)*47px)}
/* 猫眼を覗きながら選ぶ時は、顔を隠さない */
.asking.peeping .nightly .replies{left:auto;right:4vw;bottom:26vh;transform:none;width:min(300px,30vw)}
.asking.peeping .nightly .words,.peeping .nightly .words{bottom:9vh}
.peeping .talk{visibility:hidden}
`
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name = '', text = '') => {
  const e = document.createElement(tag)
  e.className = name
  e.textContent = text
  return e
}

export function page() {
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  const root = make('div', 'nightly'), peep = make('div', 'peep'), veil = make('div', 'veil'), clock = make('div', 'clock'), task = make('div', 'task'), hint = make('div', 'hint'), words = make('div', 'words'), picks = make('ol', 'replies'), lungs = make('div', 'lungs'), bar = make('i')
  words.setAttribute('role', 'status')
  hint.innerHTML = '<kbd>Tab</kbd>笔记<kbd>空格</kbd>屏息<kbd>C</kbd>蹲下<kbd>F</kbd>手电'
  hint.hidden = true
  lungs.append(bar)
  root.append(peep, veil, clock, task, hint, words, lungs, picks)
  document.body.append(root)
  let paper: HTMLElement | null = null, onClose: (() => void) | null = null, choice: (((i: number) => void) | null) = null, count = 0, hush = 0, shownClock = '', shownTask = ''
  // マウスを固定している間、ホイールは画面側に届く。紙を開いていれば紙を送る
  addEventListener('wheel', e => {
    if (!paper || paper.contains(e.target as Node)) return
    e.stopPropagation()
    paper.scrollTop += e.deltaY
  }, { capture: true, passive: true })
  const front = (title: string, build: (box: HTMLElement) => void) => {
    root.querySelector('.front')?.remove()
    const box = make('div', 'front')
    box.append(make('h1', '', title))
    build(box)
    root.append(box)
    return box
  }
  const button = (text: string, act: () => void) => {
    const b = make('button', '', text)
    b.addEventListener('click', e => {
      e.stopPropagation()
      act()
    })
    return b
  }
  const api = {
    root,
    get busy() { return !!paper || !!choice },
    get reading() { return !!paper },
    get choosing() { return !!choice },
    // 始める前の注意書き。支度が済むまで始められない
    warn(ready: Promise<unknown>, go: (gentle: boolean) => void, back: () => void, title = '第一夜', lead = '') {
      let gentle = matchMedia('(prefers-reduced-motion: reduce)').matches
      const box = front(title, b => {
        b.append(make('p', '', lead + '请戴上耳机，把音量调到平时听音乐的大小。\n这个模式里有突然的巨响、追逐、扭曲的人体和闪烁的灯光。没有血腥画面。'))
        const row = make('div', 'row'), start = button('准备中……', () => {
          box.remove()
          go(gentle)
        })
        const levels = [['正常', false], ['减弱', true]] as const, set = levels.map(([text, value]) => button(text, () => {
          gentle = value
          show()
        }))
        const show = () => set.forEach((b, i) => b.setAttribute('aria-pressed', String(levels[i][1] === gentle)))
        show()
        row.append(make('span', '', '惊吓强度'), ...set)
        start.disabled = true
        start.id = 'fall'
        void ready.then(() => {
          start.disabled = false
          start.textContent = '开始'
        })
        const last = make('div', 'row')
        last.append(start, button('回去', () => {
          box.remove()
          back()
        }))
        b.append(row, last)
      })
    },
    end(title: string, text: string, notes: string[], picture: HTMLCanvasElement | null, again: () => void, home: () => void) {
      front(title, b => {
        if (picture) b.prepend(picture)
        b.append(make('p', '', text))
        const ul = make('ul')
        ul.append(...notes.map(n => make('li', '', n)))
        const row = make('div', 'row')
        row.append(button('再来一局', again), button('回到日常', home))
        b.append(ul, row)
      }).id = 'finale'
    },
    // book は Tab で開く物の名前
    start(book = '笔记') {
      hint.childNodes[1].textContent = book
      document.body.classList.add('nightfall')
      hint.hidden = false
    },
    clock(text: string) {
      if (text === shownClock) return
      clock.textContent = shownClock = text
      clock.classList.toggle('on', !!text)
    },
    task(text: string) {
      if (text === shownTask) return
      shownTask = text
      task.classList.remove('on')
      setTimeout(() => {
        task.textContent = text
        task.classList.toggle('on', !!text)
      }, 500)
    },
    say(text: string, seconds = 0) {
      words.textContent = text
      words.classList.toggle('on', !!text)
      clearTimeout(hush)
      if (text) hush = window.setTimeout(() => words.classList.remove('on'), (seconds || 1.6 + text.length * .13) * 1000)
    },
    lungs(level: number, on: boolean) {
      lungs.classList.toggle('on', on)
      lungs.classList.toggle('low', level < .3)
      bar.style.transform = `scaleX(${level.toFixed(3)})`
    },
    dark(on: boolean, fade = .5) {
      veil.style.setProperty('--fade', fade + 's')
      veil.style.opacity = on ? '1' : '0'
    },
    peep(on: boolean) {
      peep.classList.toggle('on', on)
      document.body.classList.toggle('peeping', on)
    },
    // 紙を読む
    read(title: string, lines: string[], foot: string, then: (() => void) | null = null, kind = '') {
      api.fold()
      paper = make('div', 'paper ' + kind)
      if (title) paper.append(make('h2', '', title))
      const list = make('ol')
      list.append(...lines.map(l => make('li', '', l)))
      if (!lines.length) list.append(make('li', '', '还什么都没记下。'))
      paper.append(list, make('footer', '', foot))
      root.append(paper)
      onClose = then
    },
    photo(picture: HTMLCanvasElement, foot: string, then: (() => void) | null = null) {
      api.fold()
      paper = make('div', 'paper bare')
      paper.append(picture, make('footer', '', foot))
      root.append(paper)
      onClose = then
    },
    fold() {
      if (!paper) return false
      paper.remove()
      paper = null
      const f = onClose
      onClose = null
      f?.()
      return true
    },
    // off は、見せるが選べない行
    choose(options: string[], done: (i: number) => void, off: number[] = []) {
      count = options.length
      document.body.classList.add('asking')
      document.body.style.setProperty('--rows', String(Math.max(4, count)))
      choice = i => {
        if (off.includes(i)) return
        choice = null
        document.body.classList.remove('asking')
        picks.replaceChildren()
        done(i)
      }
      picks.replaceChildren(...options.map((text, i) => {
        const li = make('li'), b = button('', () => choice?.(i))
        b.append(make('kbd', '', String(i + 1)), text)
        b.disabled = off.includes(i)
        li.append(b)
        return li
      }))
    },
    cancel() {
      choice = null
      document.body.classList.remove('asking')
      picks.replaceChildren()
    },
    // 紙や選択肢が受け取るキー
    key(code: string) {
      if (paper) {
        if (['KeyE', 'Escape', 'Tab', 'Space', 'Enter'].includes(code)) api.fold()
        return true
      }
      const digit = choice && /^(?:Digit|Numpad)([1-9])$/.exec(code)
      if (digit && +digit[1] <= count) choice!(+digit[1] - 1)
      else if (choice && (code === 'KeyE' || code === 'Escape')) choice(count - 1)
      else return false
      return true
    },
  }
  return api
}
export type Page = ReturnType<typeof page>

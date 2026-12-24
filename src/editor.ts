import source from './deskware.ts?raw'
import { label } from './parts'

const ink = { text: '#c9d1d9', key: '#d08bd6', name: '#7fb4f0', type: '#74c7b8', text2: '#a3c98a', number: '#dda56a', note: '#6f7b88', sign: '#93a1b0' }
const words = /(\/\/.*$)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)|\b(import|from|export|function|const|let|return|for|of|if|else|new|type|while|as|continue)\b|\b(\d*\.?\d+|0x[\da-f]+)\b|([A-Za-z_]\w*)(?=\()|\b([A-Z]\w*)\b|([A-Za-z_]\w*|\s+|.)/gm

function paintLine(c: CanvasRenderingContext2D, line: string, x: number, y: number, limit: number) {
  for (const m of line.matchAll(words)) {
    c.fillStyle = m[1] ? ink.note : m[2] ? ink.text2 : m[3] ? ink.key : m[4] ? ink.number : m[5] ? ink.name : m[6] ? ink.type
      : /\w/.test(m[7]) ? ink.text : ink.sign
    const w = c.measureText(m[0]).width
    if (x + w > limit) return
    c.fillText(m[0], x, y)
    x += w
  }
}

// 縦置きの画面：このプロジェクトのソースとターミナル
export function codeScreen() {
  const W = 1080, H = 1920
  const face = label(W, H, c => {
    const ui = '"Helvetica Neue", "PingFang SC", sans-serif', mono = 'Menlo, "SF Mono", Consolas, monospace'
    const fill = (color: string, x: number, y: number, w: number, h: number) => {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    const write = (text: string, x: number, y: number, color: string, font = `20px ${ui}`) => {
      c.font = font
      c.fillStyle = color
      c.fillText(text, x, y)
    }
    c.textBaseline = 'middle'
    fill('#171b21', 0, 0, W, H)
    fill('#0f1216', 0, 0, W, 46)
    ;['#ec6a5e', '#f4bf4f', '#61c554'].forEach((color, i) => {
      c.fillStyle = color
      c.beginPath()
      c.arc(26 + i * 26, 23, 8, 0, 7)
      c.fill()
    })
    c.textAlign = 'center'
    write('my-room', W / 2, 24, '#8d98a5')
    c.textAlign = 'left'
    // 左の列
    const top = 46, bottom = 1880, panel = 1430, left = 64
    fill('#0f1216', 0, top, left, bottom - top)
    c.lineWidth = 2.6
    c.lineJoin = 'round'
    const icons: [string, boolean][] = [['M-10-13h12l8 8v18h-20zM2-13v8h8', true], ['M9 9l6 6M-12-3a11 11 0 1 0 22 0a11 11 0 1 0-22 0', false], ['M-8-12v24M-8 4c12 0 16-4 16-12M4-12h8v5h-8z', false], ['M-8-12l20 12-20 12z', false]]
    icons.forEach(([path, on], i) => {
      c.save()
      c.translate(left / 2, top + 42 + i * 62)
      c.strokeStyle = on ? '#e6ebf0' : '#5f6a76'
      c.stroke(new Path2D(path))
      c.restore()
    })
    fill('#d9825f', 0, top + 14, 3, 54)
    // タブとパンくず
    fill('#12161b', left, top, W - left, 48)
    let x = left
    for (const [name, on] of [['deskware.ts', true], ['computer.ts', false], ['layout.ts', false]] as const) {
      const w = 190
      if (on) {
        fill('#171b21', x, top, w, 48)
        fill('#d9825f', x, top, w, 2)
      }
      write('TS', x + 18, top + 25, '#5b9bd5', `700 15px ${ui}`)
      write(name, x + 46, top + 25, on ? '#e6ebf0' : '#7a8592', `19px ${ui}`)
      write('×', x + w - 24, top + 25, on ? '#a7b1bc' : '#4c5661')
      x += w
    }
    write('src  ›  deskware.ts  ›  keyboard', left + 24, top + 70, '#7a8592', `18px ${ui}`)
    const lines = source.split('\n'), from = lines.findIndex(l => l.startsWith('export function keyboard('))
    const step = 27.5, first = top + 110, count = Math.floor((panel - first) / step)
    const active = 12
    fill('#1f252d', left, first + active * step - step / 2, W - left - 110, step)
    for (let i = 0; i < count; i++) {
      const y = first + i * step
      c.textAlign = 'right'
      write(String(from + i + 1), left + 62, y, i === active ? '#c9d1d9' : '#47515d', `18px ${mono}`)
      c.textAlign = 'left'
      const text = lines[from + i] ?? '', pad = text.search(/\S/)
      for (let k = 2; k < pad; k += 2) fill('#262d36', left + 88 + k * 10.8, y - step / 2, 1, step)
      c.font = `18px ${mono}`
      paintLine(c, text, left + 88, y, W - 128)
    }
    fill('#d9825f', left + 88 + 10.84 * (lines[from + active]?.length ?? 0), first + active * step - 12, 2, 24)
    // ミニマップ
    for (let i = 0; i < 330; i++) {
      const text = lines[from - 40 + i] ?? ''
      const pad = Math.max(0, text.search(/\S/))
      c.globalAlpha = .5
      fill(['#7fb4f0', '#c9d1d9', '#a3c98a', '#d08bd6'][(text.length * 7 + i) % 4], W - 96 + pad * 1.2, first - 14 + i * 3.7, Math.min(86, text.trim().length) * .95, 2)
      c.globalAlpha = 1
    }
    fill('#ffffff10', W - 102, first + 40 * 3.7 - 14, 102, count * 3.7)
    // ターミナル
    fill('#12161b', left, panel, W - left, bottom - panel)
    fill('#2a313b', left, panel, W - left, 1)
    ;['终端', '问题', '输出'].forEach((s, i) => write(s, left + 24 + i * 78, panel + 28, i ? '#6b7683' : '#e6ebf0', `19px ${ui}`))
    fill('#d9825f', left + 24, panel + 46, 40, 2)
    const log: [string, string][][] = [
      [['my-room ', ink.type], ['main ', ink.key], ['❯ ', ink.text2], ['npm run check', ink.text]],
      [['启动 2336 ms', ink.text]],
      [['帧率 60 / 绘制调用 104', ink.text]],
      [['✓ ', ink.text2], ['全部通过', ink.text]],
      [],
      [['my-room ', ink.type], ['main ', ink.key], ['❯ ', ink.text2], ['npm run dev', ink.text]],
      [],
      [['  VITE v8.4.1', '#8fd18a'], ['  ready in ', ink.note], ['138 ms', ink.text]],
      [],
      [['  ➜  ', ink.text2], ['Local:   ', ink.text], ['http://localhost:5327/', ink.type]],
      [['  ➜  Network: use --host to expose', ink.note]],
      [['  ➜  press h + enter to show help', ink.note]],
    ]
    log.forEach((parts, i) => {
      let at = left + 24
      for (const [text, color] of parts) {
        write(text, at, panel + 80 + i * 29, color, `18px ${mono}`)
        at += c.measureText(text).width
      }
    })
    fill('#e6ebf0', left + 24, panel + 80 + log.length * 29 - 11, 10, 22)
    fill('#1f2731', 0, bottom, W, H - bottom)
    write('⎇ main', 22, bottom + 21, '#a7b1bc', `17px ${ui}`)
    c.textAlign = 'right'
    write(`行 ${from + active + 1}    空格: 2    UTF-8    TypeScript`, W - 22, bottom + 21, '#a7b1bc', `17px ${ui}`)
  }, 1)
  face.userData = { layer: 'screen', soft: 1 }
  face.color.set(0x060607)
  face.map = null
  face.roughness = .34
  return face
}

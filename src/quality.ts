export const levels = { auto: '自动', low: '低', mid: '中', high: '高' } as const
export type Level = keyof typeof levels
export type Detail = { ratio: number, occlusion: number, shafts: number, shadow: number, mirror: number }

const details: Record<Exclude<Level, 'auto'>, Detail> = {
  low: { ratio: .8, occlusion: 6, shafts: 7, shadow: .5, mirror: 448 },
  mid: { ratio: 1.1, occlusion: 9, shafts: 10, shadow: .75, mirror: 704 },
  high: { ratio: 1.5, occlusion: 12, shafts: 14, shadow: 1, mirror: 960 },
}
const key = 'my-room.quality'

// 自動では高から始め、重ければ解像度、次に効果の順で下げる
export function picture(apply: (detail: Detail) => void, fixed?: number) {
  let level: Level = 'auto', detail = { ...details.high }
  try {
    const saved = localStorage.getItem(key)
    if (saved && saved in levels) level = saved as Level
  } catch { /* 保存できない環境では自動のまま */ }
  let pace = 1 / 60, slow = 0
  const set = (next: Detail) => {
    detail = fixed ? { ...next, ratio: fixed } : next
    pace = 1 / 60
    slow = 0
    apply(detail)
  }
  const listeners: (() => void)[] = []
  return {
    listeners,
    get level() { return level },
    get detail() { return detail },
    start() { set({ ...details[level === 'auto' ? 'high' : level] }) },
    choose(next: Level) {
      level = next
      try { localStorage.setItem(key, next) } catch { /* 今回だけ有効 */ }
      this.start()
      listeners.forEach(f => f())
    },
    watch(seconds: number) {
      if (level !== 'auto' || fixed) return
      pace += (Math.min(seconds, .1) - pace) * .04
      slow = pace > .0185 ? slow + seconds : 0
      if (slow < 1.5 || detail.ratio <= .8) return
      const ratio = Math.max(.8, detail.ratio - .2)
      set({ ...details[ratio <= .8 ? 'low' : ratio <= 1.1 ? 'mid' : 'high'], ratio })
    },
  }
}
export type Picture = ReturnType<typeof picture>

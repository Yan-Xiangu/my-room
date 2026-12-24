// 昼の記憶。何があったか、妹が居たか、それに聞かれたか。夜の問いに、本物と偽物がどう答えるか。画面には触れない
export type Kind = 'drink' | 'cat' | 'dinner' | 'photo' | 'song' | 'mail'
export type Side = 'inside' | 'outside'
export type Said = { value: number | null, text: string }

// ask は夜に選ぶ問い、values は起こりうる三つ、says はそれぞれの答え方
export const things: Record<Kind, { name: string, ask: string, values: string[], says: string[] }> = {
  drink: { name: '第一次给她拿的', ask: '我今天第一次给你拿的是什么？', values: ['汽水', '热牛奶', '橘子'], says: ['汽水。刚从冰箱里拿出来的。', '热牛奶。杯子有点烫手。', '橘子。挺甜的。'] },
  cat: { name: '街角那只猫', ask: '街角那只猫叫什么？', values: ['团子', '半夜', '店长'], says: ['团子。你给取的。', '半夜。你给取的。', '店长。你给取的。'] },
  dinner: { name: '说好的晚饭', ask: '晚饭说好吃什么？', values: ['咖喱', '火锅', '蛋包饭'], says: ['咖喱。你答应我的。', '火锅。你答应我的。', '蛋包饭。你答应我的。'] },
  photo: { name: '第一次给她拍照', ask: '我第一次给你拍照，是在哪儿？', values: ['屋里', '阳台', '走廊'], says: ['在屋里。', '在阳台上。', '在走廊里。'] },
  song: { name: '第一首歌', ask: '今天第一首放的是什么歌？', values: ['放学后的阳台', '深夜两点的高圆寺', '雨停之后'], says: ['《放学后的阳台》。', '《深夜两点的高圆寺》。', '《雨停之后》。'] },
  mail: { name: '信箱里的东西', ask: '今天信箱里来了什么？', values: ['电费单', '披萨传单', '明信片'], says: ['一张电费单。', '披萨店的传单。', '一张明信片。'] },
}
export const kinds = Object.keys(things) as Kind[]
export const blank = ['不知道。那时候我不在。', '这个我不知道，没人跟我说过。']
export const chances = 3

// first が正しい答え。here は妹がその場に居たか、heard は廊下まで聞こえたか。later は、その後に起きた似たこと
export type Event = { kind: Kind, value: number, here: boolean, heard: boolean, later: number[] }
export type Reply = Event & { side: Side, real: boolean, said: number | null }

export function diary(random: () => number = Math.random) {
  // 本物がどちら側に居るか。部屋の中と外で半々
  const real: Side = random() < .5 ? 'inside' : 'outside'
  const events: Event[] = [], replies: Reply[] = []
  const find = (kind: Kind) => events.find(e => e.kind === kind)
  // 見分けがつく出来事。本物も偽物も同じ答えになるのは、両方が知っている時だけ
  const telling = (e: Event) => !(e.here && e.heard)
  return {
    real, fake: (real === 'inside' ? 'outside' : 'inside') as Side, events, replies, find, telling,
    // 同じことが何度あっても、数えるのは最初の一度だけ
    add(kind: Kind, value: number, { here, heard }: { here: boolean, heard: boolean }) {
      const e = find(kind)
      if (!e) return void events.push({ kind, value, here, heard, later: [] })
      if (value !== e.value && !e.later.includes(value)) e.later.push(value)
    },
    get left() { return chances - replies.length },
    asked: (kind: Kind) => replies.some(r => r.kind === kind),
    // 一つの問いは、一人にしか訊けない
    ask(kind: Kind, side: Side): Said | null {
      const e = find(kind)
      if (!e || replies.length >= chances || replies.some(r => r.kind === kind)) return null
      const honest = side === real
      let value: number | null = e.value
      if (honest) value = e.here ? e.value : null
      else if (!e.heard) {
        // 聞いていないことは作る。その日に本当に出てきた物を優先し、まぐれでは当てない
        const lies = e.later.length ? e.later : things[kind].values.map((_, i) => i).filter(i => i !== e.value)
        value = lies[Math.floor(random() * lies.length)]
      }
      replies.push({ ...e, side, real: honest, said: value })
      return { value, text: value === null ? blank[Math.floor(random() * blank.length)] : things[kind].says[value] }
    },
    // 開ければ外の人が、開けなければ中の人が残る
    judge: (open: boolean) => (open ? 'outside' : 'inside') === real,
    // 結末に載せる種明かし
    get notes() {
      return events.map(e => {
        const { name, values } = things[e.kind], r = replies.find(r => r.kind === e.kind)
        const she = e.here ? '她在场' : '她不在场', it = e.heard ? '它听见了' : '它没听见'
        const answer = r ? `　你问了${r.side === 'inside' ? '屋里' : '门外'}的：${r.said === null ? '“不知道”' : `“${values[r.said]}”`}` : ''
        return `${name}：${values[e.value]}（${she}，${it}）${answer}`
      })
    },
  }
}
export type Diary = ReturnType<typeof diary>

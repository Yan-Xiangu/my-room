// 昼。妹と過ごしながら、起きたことを黙って覚えていく
import * as T from 'three'
import { post } from '../floors'
import { hall, room } from '../layout'
import { storey } from '../lift'
import { label } from '../parts'
import type { Line } from '../reader'
import { live, target } from '../state'
import type { Spot } from '../interact'
import type { Act, Kit } from './kit'
import { things, type Kind } from './memory'

const door403 = new T.Vector3(hall.x1 - .02, 1.4, 4)
const plans: Record<'cat' | 'dinner', { ask: string, reply: (x: string) => string }> = {
  cat: { ask: '街角那只猫又来了。你给它取个名字吧？', reply: x => `“${x}”……嗯，以后就这么叫它。` },
  dinner: { ask: '对了，晚饭想吃什么？我来做。', reply: x => `好，那就${x}。说定了啊。` },
}

export function daytime(k: Kit) {
  const { h, diary, eye, ahead } = k, { her, chat, life, own, sound, walk } = h
  // 402 の外に居る時や、戸が開いている間のことは、廊下に筒抜け
  const heard = () => storey.floor !== 4 || k.place !== 'room' && k.place !== 'bath' || live.entry.value > .05
  const together = () => storey.floor === 4 && !her.hidden && her.place === k.place
  const note = (kind: Kind, value: number, here = together()) => diary.add(kind, value, { here, heard: heard() })

  // ---- 渡す ----
  const give = (value: number, reply: Line | string, act: () => void) => () => {
    act()
    note('drink', value, true)
    if (reply === 'soda') her.speak('soda')
    else {
      k.murmur(her.face)
      chat.tell(reply)
    }
  }
  const gifts = () => [
    ...own.drinks > 0 ? [{ ask: '汽水', act: give(0, 'soda', own.treat) }] : [],
    ...own.stage === 'served' ? [{ ask: '热牛奶', act: give(1, '谢谢。好香，就是有点烫。', own.offerMilk) }] : [],
    ...own.oranges > 0 ? [{ ask: '橘子', act: give(2, '帮我剥好了？真难得。谢谢。', own.offerOrange) }] : [],
  ]
  chat.hidden.add('soda').add('food')
  chat.first.push({ ask: '给你拿点什么？', show: () => gifts().length > 0, act: () => {
    k.murmur(her.face)
    chat.tell(own.stage === 'served' ? '嗯？都有什么？' : '嗯？都有什么？要是有热牛奶就好了。', [...gifts(), { ask: '没什么' }])
  } })

  // ---- 郵便。決まった一通だけが届いている ----
  const letter = Math.floor(k.random() * 3)
  const slip = document.getElementById('letters')!, card = document.createElement('div')
  card.className = 'card'
  card.innerHTML = '<b>郵便はがき</b>402 号室の方へ<br>お元気ですか。<br>こちらは、みんな元気です。<small>差出人の名前は、にじんで読めない</small>'
  const style = document.createElement('style')
  style.textContent = '#letters .card{width:250px;height:165px;padding:16px 18px;background:#f6f0df;color:#3a332a;box-shadow:0 8px 24px #0007;transform:rotate(-3deg) translateY(6px);font:14px/1.9 "Hiragino Mincho ProN",serif}#letters .card b{display:block;color:#a8322a;font-size:13px;letter-spacing:.3em}'
    + ['.flyer,#letters .card', '.bill,#letters .card', '.bill,#letters .flyer'].map((s, i) => `#letters.only${i} ${s}{display:none}`).join('')
  document.head.append(style)
  slip.append(card)
  slip.classList.add('only' + letter)
  post.only = things.mail.values[letter]
  post.state = 'box'
  // 手に持つ物と机に置く物も、同じ一通だけにする
  const postcards: T.Mesh[] = []
  for (const g of [own.letters.table, own.letters.held]) {
    const papers: T.Mesh[] = []
    g.traverse(o => { if (o instanceof T.Mesh) papers.push(o) })
    const wide = (m: T.Mesh) => ((m.material as T.MeshStandardMaterial).map?.image as HTMLCanvasElement | undefined)?.width
    const bill = papers.find(m => wide(m) === 460), flyer = papers.find(m => wide(m) === 300)
    if (!bill || !flyer) continue
    bill.visible = letter !== 1
    flyer.visible = letter === 1
    if (letter !== 2) continue
    const face = label(460, 240, c => {
      c.fillStyle = '#f6f0df'
      c.fillRect(0, 0, 460, 240)
      c.fillStyle = '#a8322a'
      c.font = '600 24px "Hiragino Mincho ProN", serif'
      c.textAlign = 'center'
      c.fillText('郵便はがき', 230, 34)
      c.strokeStyle = '#a8322a'
      c.strokeRect(24, 18, 46, 58)
      c.fillStyle = '#3a332a'
      c.font = '22px "Hiragino Mincho ProN", serif'
      ;['402 号室の方へ', 'お元気ですか。', 'こちらは、みんな元気です。'].forEach((t, i) => c.fillText(t, 250, 98 + i * 40))
    })
    face.side = T.DoubleSide
    bill.material = face
    postcards.push(bill)
  }
  let mailed = false

  // ---- 403 の向こうから、聞こえた言葉がそのまま返ってくる。一度だけ ----
  let echo: Line | '' = '', echoed = false, by = 0

  let playing = sound.player.playing
  sound.player.track = Math.floor(k.random() * 3)

  const spots: Spot[] = [
    { at: own.letters.table.getWorldPosition(new T.Vector3()).setY(.4), reach: 1.7, size: .2, show: () => k.phase === 'day' && own.letters.placed, text: () => '看看桌上的信', use: () => {
      sound.paper()
      h.say(`是${things.mail.values[letter]}。`)
    } },
  ]

  // 話しかけてくる。答えるまで何度でも訊く
  function* asking(kind: 'cat' | 'dinner', far: number, ready: () => boolean): Act {
    const p = plans[kind]
    while (!diary.find(kind)) {
      yield () => ready() && !chat.on && !her.busy && !her.line && !own.held && !walk.seat?.locked
      k.murmur(her.face)
      chat.tell(p.ask, things[kind].values.map((x, i) => ({ ask: x, act: () => {
        note(kind, i, true)
        k.murmur(her.face)
        chat.tell(p.reply(x))
      } })), far, 60)
      yield () => !chat.on
      if (diary.find(kind)) return
      chat.tell('……喂，在听吗？')
      yield k.pause(4)
    }
  }
  const shut = () => !target.entry && live.entry.value < .02
  const inRoom = () => k.place === 'room' && eye.x < room.x1
  // 戸を閉めてから話す
  function* secret(kind: 'cat' | 'dinner'): Act {
    yield () => inRoom() && her.reading && !life.now && !chat.on && !her.line
    while (!diary.find(kind)) {
      if (!shut()) {
        k.murmur(her.face)
        chat.tell('有点冷。把门关上好不好？')
        const w = k.pause(12)
        yield () => shut() || w()
        if (!shut()) {
          life.shut()
          yield () => !life.now
        }
        yield k.pause(1)
        continue
      }
      if (eye.distanceTo(her.face) > 3) {
        k.murmur(her.face)
        chat.tell('过来一下。')
        const w = k.pause(9)
        yield () => eye.distanceTo(her.face) < 3 && inRoom() || w() || !shut()
      }
      yield* asking(kind, 5, () => inRoom() && shut() && her.reading || !shut())
      yield k.pause(.2)
    }
  }
  // 出かける時に、開けた戸口で振り返って訊く
  function* leaving(kind: 'cat' | 'dinner'): Act {
    yield () => inRoom() && her.reading && !life.now && !chat.on && !her.line
    let done = false
    life.cue.gate = () => done
    life.cue.errand = 8
    life.cue.forget = k.random() < .5
    const out = life.free('mail') ? 'mail' : 'stroll'
    while (!life.start(out)) yield k.pause(1.5)
    yield () => life.cue.waiting || !life.now
    yield k.pause(.3)
    yield* asking(kind, 7, () => inRoom())
    yield k.pause(1.4)
    done = true
    yield () => !life.now
    life.cue.forget = false
  }
  function* balcony(): Act {
    yield () => !life.now && !chat.on && !her.line && her.reading
    // 一度出ると八十秒ほど戻らない。遅い時間なら、もう出ない
    if (k.minutes > 19.6 * 60 || !life.start('balcony')) return
    yield () => !life.now
  }

  function* script(): Act {
    yield k.pause(6.5)
    k.ui.say('妹妹下午没课，过来坐坐。天黑之前，随便做点什么。', 6)
    const [open, closed] = k.random() < .5 ? ['cat', 'dinner'] as const : ['dinner', 'cat'] as const, whisper = k.random() < .5
    const first = k.pause(24), later = k.pause(105), last = k.pause(205)
    yield first
    yield* whisper ? secret(closed) : leaving(open)
    yield later
    yield* whisper ? leaving(open) : secret(closed)
    yield last
    yield* balcony()
  }

  return {
    script, spots, heard, postcards,
    get echoed() { return echoed },
    // 決まった話が済むまで、日は暮れない
    get settled() { return !!diary.find('cat') && !!diary.find('dinner') && !life.now },
    // 相機を構えて E を押した
    snap() {
      const to = her.face.clone().sub(eye), far = to.length()
      if (her.hidden || far > 4.6 || to.normalize().dot(ahead) < .88 || storey.floor !== 4) return
      const at = her.place === 'hall' ? 2 : her.place !== 'room' ? -1 : her.face.x > room.x1 ? 1 : 0
      if (at >= 0 && (her.place === k.place)) note('photo', at, true)
    },
    update(dt: number) {
      const now = sound.player.playing
      if (now !== playing) {
        playing = now
        if (now) {
          h.say(`唱片转起来了：《${things.song.values[sound.player.track]}》。`)
          note('song', sound.player.track)
        } else sound.player.track = (sound.player.track + 1) % 3
      }
      if (!mailed && (post.state === 'hand' || post.state === 'fetched')) {
        mailed = true
        // 自分で取ってきた分は、妹は知らない
        diary.add('mail', letter, { here: post.state === 'fetched', heard: true })
      }
      if (her.line && heard() && her.place !== 'roof') echo = her.line
      by = echo && !echoed && !her.line && storey.floor === 4 && k.place === 'hall' && eye.distanceTo(door403) < 2 ? by + dt : 0
      if (by > .5) {
        echoed = true
        void k.noise.voice(echo, door403, { rate: .9, gain: .8, muffled: .3 })
      }
    },
    close() {
      chat.first.length = 0
      slip.classList.remove('on')
    },
  }
}
export type Daytime = ReturnType<typeof daytime>

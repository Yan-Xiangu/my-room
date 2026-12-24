// 第一夜の謎。誰が偽物か、掟、問いと答え、集めた手がかり、結末の判定。画面には触れない
import type { Line as Hers } from '../reader'
import type { Line as Theirs } from '../acting'

export type Who = 'sister' | 'painter'
export const names: Record<Who, string> = { sister: '妹妹', painter: '画家' }
export const other = (w: Who): Who => w === 'sister' ? 'painter' : 'sister'

type Ask<L> = { ask: string, right: [L, string], wrong: [L, string] }
export const asks: { sister: Ask<Hers>[], painter: Ask<Theirs>[] } = {
  sister: [
    { ask: '你在哪儿打工来着？', right: ['knit3', '学校旁边的旧书店。老板养了一只猫，它才是真正的店长。'], wrong: ['thirst', '有点渴了。'] },
    { ask: '你今天怎么过来的？', right: ['visit1', '下午没课，就过来了。钥匙还是你上次给我的那把。'], wrong: ['home', '我回来啦。'] },
    { ask: '晚饭想吃什么？', right: ['food1', '咖喱！土豆多放一点，不要青椒。'], wrong: ['occupied', '有人——'] },
  ],
  painter: [
    { ask: '406 住的是谁？', right: ['watcher', '一个整天盯着天空的人，来问过我，画上的东西是哪天看见的。最近没怎么碰到。'], wrong: ['dark', '哎，灯——我手里还拿着笔呢。'] },
    { ask: '403 有人住吗？', right: ['door403', '有灯，有脚步声，就是没见过人。我往门口放过一张小画，第二天就不见了。'], wrong: ['lit', '好多了，谢谢。'] },
    { ask: '你见过我妹妹吗？', right: ['sister', '常在走廊碰到，那个头发颜色真好看。哪天有空，我想给她画一张。'], wrong: ['sketch', '别动，就这个姿势……好了，记住了，下次画进去。'] },
  ],
}

// 掟。三つ目の意味は毎晩変わる。402 の戸口の紙は、そこだけ書き換えられている
const tvRule = { it: '电视雪花里站着的，就是它。', prey: '电视雪花里站着的，是它下一个要的人。不是它。' }
export function rules(tv: 'it' | 'prey') {
  return [
    '今晚这栋楼里，有一个人不是人。它会住进那个人的身子里，也会借别人的样子出来走。看见脸，不算数。',
    '你看着它，它就不动。别看太久，灯会受不了。躲着偷看不算。',
    tvRule[tv],
    '照片不会骗人。',
    '同一句话别问两遍。问第二遍的时候，它已经学会了。',
    '它是听着找人的。躲好以后，别喘气。',
  ]
}

export type Fact =
  | { kind: 'ask', who: Who, n: number, odd: boolean }
  | { kind: 'photo', who: Who, odd: boolean }
  | { kind: 'tv', who: Who }
  | { kind: 'rule' }
export type Verdict = 'right' | 'wrong'

export function dossier(random: () => number = Math.random) {
  const fake: Who = random() < .5 ? 'sister' : 'painter', tv: 'it' | 'prey' = random() < .5 ? 'it' : 'prey', slip = Math.min(2, Math.floor(random() * 3))
  const facts: Fact[] = [], asked = new Set<string>()
  const add = (f: Fact) => {
    const same = facts.some(o => JSON.stringify(o) === JSON.stringify(f))
    if (!same) facts.push(f)
    return !same
  }
  return {
    fake, slip, tv, facts, add,
    posted: rules(tv === 'it' ? 'prey' : 'it'), original: rules(tv),
    shown: (tv === 'it' ? fake : other(fake)) as Who,
    asked: (who: Who, n: number) => asked.has(who + n),
    // 偽物は三つの問いのうち一つだけしくじる。二度目からは覚えてしまう
    answer(who: Who, n: number) {
      const again = asked.has(who + n), odd = who === fake && n === slip && !again
      asked.add(who + n)
      return { odd, again, fresh: !again && add({ kind: 'ask', who, n, odd }) }
    },
    // 手がかりの種類の数。二つ揃えば決められる。問いは、同じ人に三つとも訊き終えて一つと数える。
    // 妙な答えが出た時点で数えると、目的の表示が変わって答えが割れる
    get sources() {
      const heard = (['sister', 'painter'] as const).some(who => facts.filter(f => f.kind === 'ask' && f.who === who).length === 3)
      return +heard + new Set(facts.filter(f => f.kind === 'photo' || f.kind === 'tv').map(f => f.kind)).size
    },
    judge: (accused: Who): Verdict => accused === fake ? 'right' : 'wrong',
    // 手帳に書くのは見聞きしたことだけ
    get notes() {
      return facts.map(f => {
        if (f.kind === 'ask') {
          const q = asks[f.who][f.n]
          return `问${names[f.who]}“${q.ask}”，答：“${(f.odd ? q.wrong : q.right)[1]}”`
        }
        if (f.kind === 'photo') return f.odd ? `照片上，${names[f.who]}的脸是糊的。` : `照片上，${names[f.who]}好好的。`
        if (f.kind === 'tv') return `405 的电视雪花里站着一个人，是${names[f.who]}的样子。`
        return '405 柜子上还有一张守则。电视那一条，和 402 门口的正好相反。背面写着：“门口那张被换过。以这张为准。”'
      })
    },
  }
}
export type Case = ReturnType<typeof dossier>

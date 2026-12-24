"""台詞の音声に仮名の拍を割り当て、母音ごとの口の形を src/voice.json に書き込む。scripts/voice.py の後に実行する。
python3 scripts/lips.py          妹（ffmpeg と numpy が必要）
python3 scripts/lips.py painter  401 の画家
voice-sources/ja.json      台詞と読み。読みは発音どおりの平仮名で、読点は息継ぎ
voice-sources/timing.json  一拍ごとの開始秒の目安。無い台詞は声の長さで均等に置く"""
import json, pathlib, subprocess, sys
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
WHO = sys.argv[1] if len(sys.argv) > 1 else ''
SOURCE, CLIPS, TRACK = ROOT / 'voice-sources' / WHO, ROOT / 'public/voice' / WHO, ROOT / f"src/{WHO + '-' if WHO else ''}voice.json"
RATE, HOP, FPS = 16000, 160, 30
SHAPES = 'AIUEO'
ROWS = {'': 'あいうえお', 'k': 'かきくけこ', 'g': 'がぎぐげご', 's': 'さ　すせそ', 'z': 'ざ　ずぜぞ', 't': 'た　　てと', 'd': 'だ　　でど', 'n': 'なにぬねの', 'h': 'はひ　へほ',
        'b': 'ばびぶべぼ', 'p': 'ぱぴぷぺぽ', 'm': 'まみむめも', 'r': 'らりるれろ', 'y': 'や　ゆ　よ', 'w': 'わ　　　　', 'sh': '　し　　　', 'j': '　じ　　　', 'ch': '　ち　　　', 'ts': '　　つ　　', 'f': '　　ふ　　'}
KANA = {c: (head, 'aiueo'[i]) for head, row in ROWS.items() for i, c in enumerate(row) if c != '　'} | {'を': ('', 'o'), 'づ': ('z', 'u'), 'ぢ': ('j', 'i')}
SMALL = {'ゃ': 'a', 'ゅ': 'u', 'ょ': 'o', 'ぁ': 'a', 'ぃ': 'i', 'ぅ': 'u', 'ぇ': 'e', 'ぉ': 'o'}
# 音ごとの口。A I U E O の順
VOWELS = {'a': (1, 0, 0, 0, 0), 'i': (0, .95, 0, .05, 0), 'u': (0, .12, .85, 0, 0), 'e': (.15, .12, 0, .75, 0), 'o': (0, 0, .12, 0, .9), 'N': (0, .2, 0, .12, 0)}
CONSONANTS = {**dict.fromkeys('bpm', 0), **dict.fromkeys('tdnr', (.05, .1, 0, .2, 0)), **dict.fromkeys('kghq', None), **dict.fromkeys(('s', 'z', 'ts'), (0, .4, 0, 0, 0)),
              **dict.fromkeys(('sh', 'ch', 'j'), (0, .3, .15, 0, 0)), 'f': (0, .1, .4, 0, 0), 'y': (0, .5, 0, .1, 0), 'w': (0, 0, .6, 0, 0)}


def morae(phrase):
    """読みを (子音の並び, 母音, 伸ばすか) に分ける。っ は q、ん は N"""
    out = []
    for c in phrase:
        if c == 'ー': out[-1][2] = True
        elif c in SMALL:
            if c in 'ゃゅょ' and out[-1][0][0] not in ('sh', 'ch', 'j'): out[-1][0].append('y')
            out[-1][1] = SMALL[c]
        elif c in 'っん': out.append([[], 'q' if c == 'っ' else 'N', False])
        else: out.append([[KANA[c][0]] * bool(KANA[c][0]), KANA[c][1], False])
    return out


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def mel(n=26, size=512):
    to, back = (lambda f: 2595 * np.log10(1 + f / 700)), (lambda m: 700 * (10 ** (m / 2595) - 1))
    edge = back(np.linspace(to(80), to(7600), n + 2)) / RATE * size
    k = np.arange(size // 2 + 1)
    return np.stack([np.clip(np.minimum((k - a) / (b - a), (c - k) / (c - b)), 0, None) for a, b, c in zip(edge, edge[1:], edge[2:])])


BANK, DCT = mel(), np.cos(np.pi / 26 * (np.arange(26) + .5) * np.arange(13)[:, None])


def listen(wave):
    n = len(wave) // HOP
    pad = np.pad(wave, 200)
    frames = np.stack([pad[i * HOP:i * HOP + 400] for i in range(n)])
    power = np.abs(np.fft.rfft(frames * np.hanning(400), 512)) ** 2
    loud = np.sqrt((frames ** 2).mean(1))
    feat = np.log(power @ BANK.T + 1e-5) @ DCT.T / 26
    feat = (feat - feat[loud > .01].mean(0))
    move = np.pad(feat, ((2, 2), (0, 0)), 'edge')
    high = power[:, 110:].sum(1) / (power.sum(1) + 1e-9)
    return np.concatenate([feat, (move[4:] - move[:-4]) * .5], 1), loud, high


def units(text):
    """(音, 何拍目か, 最短と最長のフレーム数)。'_' は無音で、読点と両端にだけ入る"""
    out, at = [('_', -1, 0, 9999)], 0
    for phrase in text.split('、'):
        beats = morae(phrase)
        for i, (heads, tail, long) in enumerate(beats):
            out += [(h + '-', at, 2 if h in 'bpmdtkgry' else 3, 16) for h in heads]
            if tail == 'q': out.append(('q-', at, 4, 22))
            else: out.append((tail, at, 7 if long else 3, 75 if i == len(beats) - 1 else 45 if long else 22))
            at += 1
        out.append(('_', -1, 0, 9999))
    return out


def align(feat, loud, seq, start, models, window):
    """単調な経路を Viterbi で求める。拍の頭は目安から window 秒まで"""
    n, m = len(feat), len(seq)
    cost = np.full((n, m), 1e9)
    for j, (u, at, *_) in enumerate(seq):
        mean, var = models[u]
        cost[:, j] = .5 * (((feat - mean) ** 2 / var) + np.log(var)).sum(1)
        if u == '_': cost[:, j] += np.where(loud > .012, 30, -10)
        else:
            t = np.arange(n) / 100
            end = start[at + 1] if at + 1 < len(start) else n / 100
            cost[(t < start[at] - window) | (t > end + window), j] += 400
            cost[:, j] += np.where(loud < .004, 8, 0)
    total = np.vstack([np.zeros(m), np.cumsum(cost, 0)])
    best, back = np.full((n + 1, m + 1), np.inf), np.zeros((n + 1, m + 1), int)
    best[0, 0] = 0
    for j, (_, _, least, most) in enumerate(seq):
        # 区間の終わり t に対し、始まりは t - most から t - least まで。子音とわたり音は短く切る
        score = best[:, j] - total[:, j]
        for t in range(least, n + 1):
            low = max(0, t - most)
            arg = low + int(score[low:t - least + 1].argmin())
            best[t, j + 1], back[t, j + 1] = score[arg] + total[t, j], arg
    t, spans = n, []
    for j in range(m, 0, -1):
        s = back[t, j]
        spans.append((s, t))
        t = s
    return spans[::-1]


def main():
    lines, hint = (json.loads(p.read_text()) if p.exists() else {} for p in (SOURCE / 'ja.json', SOURCE / 'timing.json'))
    takes = {}
    for key, (_, reading) in lines.items():
        feat, loud, high = listen(load(CLIPS / f'{key}.mp3'))
        seq, count = units(reading), sum(len(morae(p)) for p in reading.split('、'))
        start, window = hint.get(key), .12
        if not start or len(start) != count:
            talk, window = np.flatnonzero(loud > .012) / 100, 1
            start = [talk[int(i / count * len(talk))] for i in range(count)]
        spans = []
        for j, (u, at, *_) in enumerate(seq):
            if u == '_':
                spans.append((0, 0))
                continue
            a, b = start[at], start[at + 1] if at + 1 < count else len(feat) / 100 - .1
            b = min(b, a + .3)
            same = [i for i, s in enumerate(seq) if s[1] == at]
            k = same.index(j)
            spans.append((int((a + (b - a) * k / len(same)) * 100), int((a + (b - a) * (k + 1) / len(same)) * 100)))
        takes[key] = dict(feat=feat, loud=loud, high=high, seq=seq, start=start, window=window, spans=spans)

    # 声は一人分なので、割り当てと音の平均を交互に更新すれば揃う
    for turn in range(10):
        heap = {'_': []}
        for t in takes.values():
            heap['_'].append(t['feat'][t['loud'] < .006])
            for (u, *_), (a, b) in zip(t['seq'], t['spans']):
                if u != '_' and b > a: heap.setdefault(u, []).append(t['feat'][a:b])
        every = np.concatenate([x for v in heap.values() for x in v])
        wide = every.var(0)
        models = {}
        for u, v in heap.items():
            x = np.concatenate(v)
            k = len(x) / (len(x) + 20)
            models[u] = (x.mean(0) * k + every.mean(0) * (1 - k), np.maximum(x.var(0) * k + wide * (1 - k), wide * .1))
        for t in takes.values():
            t['spans'] = align(t['feat'], t['loud'], t['seq'], t['start'], models, t['window'])

    moved, hiss, tone = [], [], []
    voice = json.loads(TRACK.read_text())
    for key, t in takes.items():
        n, seq, spans = len(t['feat']), t['seq'], t['spans']
        pose, power = np.zeros((n, 5)), np.clip((t['loud'] / .17) ** .45, .4, 1.1) * np.clip(t['loud'] / .012 - .5, 0, 1)
        for j, ((u, at, *_), (a, b)) in enumerate(zip(seq, spans)):
            if u == '_' or b <= a: continue
            first = j == 0 or seq[j - 1][1] != at
            if first: moved.append(abs(a / 100 - t['start'][at]))
            (hiss if u in ('s-', 'sh-', 'ch-', 'ts-', 'j-', 'z-') else tone if u in VOWELS else []).append(t['high'][a:b].mean())
            # 唇を閉じる音の前の ん は、先に閉じておく
            if u == 'N' and j + 1 < len(seq) and seq[j + 1][0] in ('b-', 'p-', 'm-'): continue
            if u in VOWELS: pose[a:b] = np.array(VOWELS[u]) * power[a:b, None]
            else:
                shape = CONSONANTS[u[:-1]]
                if shape is None: shape = np.array(VOWELS[next(v for v, *_ in seq[j + 1:] if v in VOWELS)]) * .5
                pose[a:b] = shape
        # 口は音より少し先に動き、なめらかにつながる。唇を閉じる音だけは潰さない
        ease = np.exp(-.5 * (np.arange(-9, 10) / 2.8) ** 2)
        soft = np.stack([np.convolve(np.pad(c, 9, 'edge'), ease / ease.sum(), 'valid') for c in pose.T], 1)
        for (u, *_), (a, b) in zip(seq, spans):
            if u in ('b-', 'p-', 'm-'):
                mid = (a + b) / 2
                soft *= 1 - np.exp(-.5 * ((np.arange(n) - mid) / max(2.4, (b - a) / 2.4)) ** 2)[:, None]
        at = np.arange(int(n / 100 * FPS)) / FPS * 100 + 3
        voice[key]['mouth'] = {s: ''.join(str(int(v)) for v in np.clip(np.interp(at, np.arange(n), soft[:, i]) * 11, 0, 9).round()) for i, s in enumerate(SHAPES)}
        t['text'] = ' '.join(f'{u}{a / 100:.2f}' for (u, *_), (a, b) in zip(seq, spans) if b > a)
    TRACK.write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(voice[k])}' for k in lines) + '\n}\n')
    print('目安からのずれ 中央値 %.0f ms / 90%% %.0f ms' % tuple(np.percentile(moved, (50, 90)) * 1000))
    print('高い音の割合 擦れる子音 %.2f / 母音 %.2f' % (np.median(hiss), np.median(tone)))
    return takes


if __name__ == '__main__':
    main()

"""まとめて生成した音声を台詞ごとに切り分け、口の動きと一緒に書き出す。
python3 scripts/voice.py          妹（ffmpeg と numpy が必要）
python3 scripts/voice.py painter  401 の画家。元は voice-sources/painter、書き出し先は public/voice/painter と src/painter-voice.json
python3 scripts/voice.py night    第一夜。口は動かさないので音だけを書き出す
voice-sources/N.mp3 は voice-sources/ja.json の順に台詞が入っていて、CUTS が切れ目の秒。末尾の効果音は捨てる。"""
import json, pathlib, subprocess, sys
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
WHO = sys.argv[1] if len(sys.argv) > 1 else ''
SOURCE, CLIPS, TRACK = ROOT / 'voice-sources' / WHO, ROOT / 'public/voice' / WHO, ROOT / f"src/{WHO + '-' if WHO else ''}voice.json"
RATE, FPS, PAUSE = 44100, 30, .42
CUTS = {'': [
    [0, 7, 12.5, 16.8, 23.2, 28.8, 33.5, 39.2, 43.9, 52, 59.9, 69.1, 74.6],
    [0, 6.2, 12.7, 17.5, 21.2, 25, 29.5, 33.1, 37.1, 43.4, 53.5, 59.5, 64.7],
    [0, 5, 12.1, 17.4, 26.6, 36.3, 42, 57, 64.7, 68.3, 75.9, 84.4, 90.6],
    [.5, 6.5, 13.3, 20, 26.3, 33.8, 38.3, 45.4, 53.4, 58.1, 63.1, 67.3, 69.95],
    [0, 3, 9.5, 14.4, 20.8, 24.2, 28.6, 33.8, 38.2, 41.15],
], 'painter': [
    [0, 11.64, 16.16, 28.16, 35.9, 46.3, 54.2, 63.39, 67.49, 72.86, 77.74, 83.59],
    [0, 8.44, 16.14, 26.76, 33.49, 41.16, 51.36, 58.42, 64.68, 73.94, 80.34, 88.37],
    [0, 7.42, 15.24, 23.47, 31.3, 39.55, 50.45, 59.02, 66.73, 77.71, 84.67, 90.43],
    [0, 6.66, 12.88, 15.61, 24.15, 30.86, 35.67, 39.82, 44.3, 51.65, 62.92, 70.61, 77.89, 87.88, 100.1],
], 'night': [
    [0, 5.8, 11.28, 16.44, 20.49, 25.2, 29.52, 32.93, 36.48, 41.01, 43.58, 45.96, 51],
    [0, 2.76, 5.12, 8.26, 14.02, 19.25],
    [0, 3.68, 9.87, 15.82, 20.2, 23.19, 27.04, 31.59, 34.17, 36.59, 41.78],
    [0, 2.94, 5.81, 9.36, 16.32, 23.29, 29.84, 33.86],
]}[WHO]
# 読み間違いの録り直し。最後の mp3 の末尾にこの順で入っていて、前の録音を上書きする
AGAIN = {'': [], 'painter': ['whale', 'snow', 'giantSame', 'sister3', 'door403'], 'night': []}[WHO]


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def mark(path):
    """生成元が付けた AI 生成の印。切り分けた音にも残す"""
    return subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format_tags=AIGC', '-of', 'default=nw=1:nk=1', path], capture_output=True, check=True, text=True).stdout.strip()


def level(wave, hop):
    n = len(wave) // hop
    return np.sqrt((wave[:n * hop].reshape(n, hop) ** 2).mean(1))


def voiced(wave):
    """声のある区間。短い隙間はつなぐ"""
    hop = RATE // 100
    on = level(wave, hop) > 10 ** (-46 / 20)
    edges = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0])).reshape(-1, 2)
    runs = []
    for a, b in edges:
        if runs and a - runs[-1][1] < 12: runs[-1][1] = b
        else: runs.append([a, b])
    return [(a * hop, b * hop) for a, b in runs if b - a > 5]


def clip(wave, runs):
    """句の中の長い間を詰める"""
    lead, tail, out = int(.04 * RATE), int(.12 * RATE), []
    for i, (a, b) in enumerate(runs):
        piece = wave[max(0, a - lead):b + tail].copy()
        fade = np.linspace(0, 1, lead // 2)
        piece[:len(fade)] *= fade
        piece[-len(fade):] *= fade[::-1]
        out.append(piece)
        if i + 1 < len(runs):
            gap = (runs[i + 1][0] - b) / RATE
            out.append(np.zeros(int(max(0, min(gap, PAUSE) - .16) * RATE), np.float32))
    return np.concatenate(out)


def main():
    ids, track = iter([*json.loads((SOURCE / 'ja.json').read_text()), *AGAIN]), {}
    CLIPS.mkdir(exist_ok=True)
    if WHO == 'night':
        for who in ('sister', 'painter'): (CLIPS / who).mkdir(exist_ok=True)
    for n, cuts in enumerate(CUTS, 1):
        wave, aigc = load(SOURCE / f'{n}.mp3'), mark(SOURCE / f'{n}.mp3')
        for lo, hi in zip(cuts, cuts[1:]):
            key, part = next(ids), wave[int(lo * RATE):int(hi * RATE)]
            take = clip(part, voiced(part))
            loud = level(take, RATE // 100)
            take *= .13 / np.sqrt((loud[loud > .01] ** 2).mean())
            take /= max(1, np.abs(take).max() / .95)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-metadata', f'AIGC={aigc}', '-b:a', '80k', CLIPS / f'{key}.mp3'], input=take.astype(np.float32).tobytes(), check=True)
            # 口の開き。1 秒 30 個、0 から 9
            open_ = np.clip((level(take, RATE // FPS) / .2) ** .75 * 9, 0, 9).round().astype(int)
            track[key] = {'time': round(len(take) / RATE, 2), 'mouth': {'A': ''.join(map(str, open_))}}
    if WHO == 'night': return print(sum(t['time'] for t in track.values()), {k: t['time'] for k, t in track.items()})
    TRACK.write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in track.items()) + '\n}\n')


main()

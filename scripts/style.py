# figure.py の出力に着替えと髪型、顔立ちの調整を加える
# python3 -I scripts/style.py texture-sources/reader-base.glb public/reader.glb
import io
import json
import struct
import sys

import numpy as np
from PIL import Image, ImageFilter

KINDS = {5123: np.uint16, 5126: np.float32}
WIDTHS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

raw = open(sys.argv[1], 'rb').read()
size = struct.unpack('<I', raw[12:16])[0]
doc = json.loads(raw[20:20 + size])
data = raw[28 + size:]
blobs = [bytearray(data[v['byteOffset']:v['byteOffset'] + v['byteLength']]) for v in doc['bufferViews']]
meshes = {m['name']: m['primitives'][0] for m in doc['meshes']}


def read(i):
    a = doc['accessors'][i]
    return np.frombuffer(bytes(blobs[a['bufferView']]), KINDS[a['componentType']]).reshape(-1, WIDTHS[a['type']]).copy()


def write(i, values):
    a = doc['accessors'][i]
    blobs[a['bufferView']] = bytearray(values.astype(KINDS[a['componentType']]).tobytes())
    if 'min' in a:
        a.update(min=values.min(0).tolist(), max=values.max(0).tolist())


def repaint(name, draw):
    texture = doc['materials'][meshes[name]['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
    view = doc['images'][doc['textures'][texture]['extensions']['EXT_texture_webp']['source']]['bufferView']
    im = Image.open(io.BytesIO(bytes(blobs[view])))
    mode = im.mode
    full = np.asarray(im.convert('RGBA'), np.float32) / 255
    rgb = draw(full[..., :3].copy(), full[..., 3])
    im = Image.fromarray((np.concatenate([rgb, full[..., 3:]], 2).clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA').convert(mode)
    out = io.BytesIO()
    im.save(out, 'WEBP', quality=92, method=6, exact=True)
    blobs[view] = bytearray(out.getvalue())


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, r):
    for axis in (0, 1):
        pad = [(r + 1, r) if k == axis else (0, 0) for k in (0, 1)]
        s = np.cumsum(np.pad(a.astype(np.float64), pad), axis=axis)
        n = s.shape[axis]
        a = (np.take(s, range(r * 2 + 1, n), axis) - np.take(s, range(n - r * 2 - 1), axis)) / (r * 2 + 1)
    return a


def grow(mask, r):
    return np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(r * 2 + 1))) > 127


# 黒いニット。飾り紐を消し、皺の濃淡だけを残して編み目を足す
def cardigan(rgb, alpha):
    y, x = np.mgrid[:rgb.shape[0], :rgb.shape[1]]
    button = grow((rgb[..., 0] - rgb[..., 2] > .2) & (rgb[..., 0] > .5), 5) & (alpha > .9) & (np.abs(x - 1024) < 190)
    ribbon = grow((rgb[..., 2] - rgb[..., 0] > .03) & (alpha > .9), 17) & ~button
    light = rgb.mean(2)
    keep = (alpha > .9) & ~ribbon
    fill, cover = np.where(keep, light, 0), keep.astype(np.float32)
    total, weight = np.zeros_like(light), np.zeros_like(light)
    for r in (8, 24, 70):
        k = 1 / r ** 3
        total += blur(fill, r) * k
        weight += blur(cover, r) * k
    light = np.where(ribbon, total / np.maximum(weight, 1e-12), light)
    fold = np.clip((light - .62) / .33, 0, 1.05)
    row, col = y / 9, x / 8
    stitch = .5 + .5 * np.cos((row + np.abs((col % 1) - .5) * 1.1) * 2 * np.pi)
    groove = np.abs((col % 1) - .5) * 2
    weave = .8 + .26 * stitch * (1 - groove ** 3)
    tone = (.075 + .115 * fold ** 1.5) * weave
    out = tone[..., None] * np.array([1, .985, 1.03])
    wood = rgb.mean(2)[..., None] * np.array([.36, .34, .33])
    return np.where(button[..., None], wood, out)


# 肌着を無地のリブ編みにして、襟ぐりを鎖骨の下まで上げる
def base(rgb, alpha):
    y, x = np.mgrid[:1024, :1024]
    rib = np.repeat(rgb[236:252].mean(0)[None], 1024, 0)
    # 展開図で隣り合う腕の面には塗らない
    reach = 512 - np.interp(y, [100, 135, 165, 183, 200, 228], [429, 417, 417, 410, 402, 368])
    front = (np.abs(x - 512) < reach) & (y < 228)
    line = 126 - ((x - 512) / 88) ** 2 * 24
    edge = np.clip(y - line, 0, 1)
    out = rgb.copy()
    k = front * edge
    band = .72 + .28 * step(5, 7, y - line)
    out = out * (1 - k[..., None]) + rib * (k * band)[..., None]
    back = ((x > 278) & (x < 330) | (x > 700) & (x < 742)) & (y > 160) & (y < 240)
    dark = grow((rgb.mean(2) < .55) & back, 1) & back
    # 腕の付け根は上着に隠れる半袖にする
    sleeve = ((x < 243) | (x > 780)) & (y < 170)
    return np.where((dark | sleeve)[..., None], np.where(sleeve[..., None], np.roll(rib, 512, 1), rib), out)


def dye(rgb, alpha):
    light = rgb.mean(2, keepdims=True)
    return light * np.array([1.02, .9, .86]) * (.5 + .22 * light)


repaint('Tops_01_CLOTH', cardigan)
repaint('Body_00_SKIN', base)
for name in ('00_HAIR_01', '00_HAIR_02', '00_HAIR_03', '00_HAIR_04'):
    repaint(name, dye)


# 目を少し細く、顎を少し長くして大人びた顔にする
def mature(p):
    q = p.copy()
    x, y, z = p.T
    eye = 1 - step(.03, .062, np.hypot((np.abs(x) - .037) * .8, y - 1.407))
    q[:, 1] -= (y - 1.406) * .13 * eye * step(-.03, -.055, z)
    front = step(-.015, -.06, z)
    q[:, 1] -= .0045 * step(1.375, 1.325, y) * front
    q[:, 0] *= 1 - .03 * step(1.4, 1.36, y) * front
    return q


for name, prim in meshes.items():
    if 'targets' not in prim:
        continue
    at = prim['attributes']['POSITION']
    p = read(at)
    q = mature(p)
    for t in prim['targets']:
        write(t['POSITION'], mature(p + read(t['POSITION'])) - q)
    write(at, q)


# 胴の表面。伸ばした髪が服に沿うよう、前後の面の位置を格子に控える
CELL = .006
front, back = np.full((90, 80), 9.), np.full((90, 80), -9.)
for name in ('Tops_01_CLOTH', 'Body_00_SKIN'):
    prim = meshes[name]
    p, tri = read(prim['attributes']['POSITION']), read(prim['indices'])[:, 0].reshape(-1, 3)
    a, b, c = (p[tri[:, k]] for k in range(3))
    for u in np.linspace(0, 1, 9):
        for v in np.linspace(0, 1 - u, 9):
            s = a * u + b * v + c * (1 - u - v)
            i, j = np.floor((s[:, 1] - .9) / CELL).astype(int), np.floor((s[:, 0] + .24) / CELL).astype(int)
            ok = (i >= 0) & (i < 90) & (j >= 0) & (j < 80) & (s[:, 1] < 1.345)
            np.minimum.at(front, (i[ok], j[ok]), s[ok, 2])
            np.maximum.at(back, (i[ok], j[ok]), s[ok, 2])


def surface(x, y, side):
    i, j = np.clip(((y - .9) / CELL).astype(int), 1, 88), np.clip(((x + .24) / CELL).astype(int), 1, 78)
    grid, pick = (front, np.minimum) if side < 0 else (back, np.maximum)
    out = grid[i, j]
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            out = pick(out, grid[i + di, j + dj])
    return out


def strands(p, tri):
    _, weld = np.unique(p.round(5), axis=0, return_inverse=True)
    group = weld.ravel().copy()
    while True:
        low = np.minimum.reduce([group[tri[:, k]] for k in range(3)])
        before = group.copy()
        for k in range(3):
            np.minimum.at(group, tri[:, k], low)
        best = np.full(len(p), len(p))
        np.minimum.at(best, weld.ravel(), group)
        group = best[weld.ravel()]
        if (group == before).all():
            return [np.flatnonzero(group == g) for g in np.unique(group)]


TOP = 1.43
for name, node in ((n['name'], n) for n in doc['nodes'] if 'HAIR' in n.get('name', '')):
    prim = meshes[name]
    at = prim['attributes']
    p, tri = read(at['POSITION']), read(prim['indices'])[:, 0].reshape(-1, 3)
    joints, weights = read(at['JOINTS_0']), read(at['WEIGHTS_0'])
    chest = [doc['nodes'][j]['name'] for j in doc['skins'][node['skin']]['joints']].index('J_Bip_C_UpperChest')
    for s in strands(p, tri):
        q = p[s].copy()
        low = q[:, 1].min()
        if low > 1.345:
            continue
        tip = q[q[:, 1] < low + .02].mean(0)
        wide = q[np.abs(q[:, 1] - 1.4) < .025].mean(0)
        ahead = wide[2] < -.035
        # 肩の真上に来る房は元の長さのまま残し、段にする
        if abs(wide[2]) < .04 and abs(wide[0]) > .05:
            continue
        # 毛先を斜めに揃えすぎないよう、房ごとに長さを散らす
        spread = np.sin(wide[0] * 211 + wide[2] * 157) * .5 + .5
        goal = (1.185 if ahead else 1.085) + spread * .035 + abs(wide[0]) * (.0 if ahead else .35)
        t = np.clip((TOP - q[:, 1]) / (TOP - low), 0, 1)
        y = np.where(t > 0, TOP - (TOP - goal) * t ** 1.12, q[:, 1])
        # 内巻きをほどいて、肩から下は前か後ろへ流す
        fall = step(.35, 1, t)
        centre = wide[[0, 2]]
        own = q[:, [0, 2]] - np.stack([np.interp(q[:, 1], [low, 1.4], [tip[0], wide[0]]), np.interp(q[:, 1], [low, 1.4], [tip[2], wide[2]])], 1)
        loose = step(.15, .4, t)
        x = q[:, 0] + (centre[0] + own[:, 0] - q[:, 0]) * loose
        z = q[:, 2] + (centre[1] + own[:, 1] - q[:, 2]) * loose
        x = x * (1 - fall * (.1 if ahead else .2))
        side = -1 if ahead else 1
        z = z + fall * (-.012 if ahead else max(0, .07 - wide[2]) * .8)
        near = step(1.42, 1.29, y)
        wall = surface(x, y, side) + side * (.009 + .006 * spread + own[:, 1] * side * .5)
        z = np.where(np.abs(wall) < 1, z + (np.maximum(z * side, wall * side) * side - z) * near, z)
        p[s] = np.stack([x, y, z], 1)
        hold = step(1.335, 1.235, y)
        for i, k in zip(s, hold):
            if k <= 0:
                continue
            w, j = weights[i] * (1 - k), joints[i]
            slot = int(np.argmin(w))
            w[slot], j[slot] = k, chest
            weights[i], joints[i] = w / w.sum(), j
    write(at['POSITION'], p)
    write(at['JOINTS_0'], joints)
    write(at['WEIGHTS_0'], weights)
    # 伸ばした分の法線を作り直す。縫い目は同じ位置どうしで平均する
    a, b, c = (p[tri[:, k]] for k in range(3))
    face = np.cross(b - a, c - a)
    _, weld = np.unique(p.round(5), axis=0, return_inverse=True)
    weld = weld.ravel()
    total = np.zeros((weld.max() + 1, 3))
    for k in range(3):
        np.add.at(total, weld[tri[:, k]], face)
    n = total[weld]
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    old = read(at['NORMAL'])
    write(at['NORMAL'], np.where((np.linalg.norm(n, axis=1) > .5)[:, None], n, old))

body = bytearray()
for v, blob in zip(doc['bufferViews'], blobs):
    body.extend(b'\0' * (-len(body) % 4))
    v.update(byteOffset=len(body), byteLength=len(blob))
    body.extend(blob)
body.extend(b'\0' * (-len(body) % 4))
doc['buffers'] = [{'byteLength': len(body)}]
head = json.dumps(doc, separators=(',', ':')).encode()
head += b' ' * (-len(head) % 4)
with open(sys.argv[2], 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(body)))
    f.write(struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(body), b'BIN\0') + body)

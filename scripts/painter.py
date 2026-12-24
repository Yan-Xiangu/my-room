# 401 の画家。figure.py の出力の顔を細かくし、妹と同じ起伏・唇・つやを付ける
# python3 -I scripts/figure.py texture-sources/painter/AvatarSample_B.vrm painter-base.glb
# python3 -I scripts/painter.py painter-base.glb texture-sources/reader-base.glb public/painter.glb
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from visage import MOUTH, blob, chart, relief, sculpt, smooth

KINDS = {5123: np.uint16, 5126: np.float32}
CODES = {np.dtype(v): k for k, v in KINDS.items()}
WIDTHS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
# 頭上の灯りで影が強く出るので、起伏は妹より浅くする
DEPTH = .6


def load(path):
    raw = open(path, 'rb').read()
    size = struct.unpack('<I', raw[12:16])[0]
    return json.loads(raw[20:20 + size]), raw[28 + size:]


def read(glb, i):
    doc, data = glb
    a = doc['accessors'][i]
    return np.frombuffer(data, KINDS[a['componentType']], a['count'] * WIDTHS[a['type']], doc['bufferViews'][a['bufferView']]['byteOffset']).reshape(-1, WIDTHS[a['type']]).copy()


src, model = load(sys.argv[1]), load(sys.argv[2])
doc = src[0]
like = {m['name']: m['primitives'][0]['attributes'] for m in model[0]['meshes']}
blobs = [src[1][v['byteOffset']:v['byteOffset'] + v['byteLength']] for v in doc['bufferViews']]


def write(values, shape, bounds=False):
    values = np.ascontiguousarray(values)
    blobs.append(values.tobytes())
    a = {'bufferView': len(blobs) - 1, 'componentType': CODES[values.dtype], 'count': len(values), 'type': shape}
    if bounds:
        a.update(min=values.min(0).tolist(), max=values.max(0).tolist())
    doc['accessors'].append(a)
    return len(doc['accessors']) - 1


# 辺の中点を足して三角形を四つに割る。値はすべて両端の平均
def split(tri, fields, times):
    for _ in range(times):
        edge = np.sort(np.stack([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]], 1).reshape(-1, 2), 1)
        edge, at = np.unique(edge, axis=0, return_inverse=True)
        n = len(next(iter(fields.values())))
        ab, bc, ca = (at.reshape(-1, 3) + n).T
        a, b, c = tri.T
        tri = np.concatenate([np.stack(t, 1) for t in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))])
        fields = {k: np.concatenate([v, (v[edge[:, 0]] + v[edge[:, 1]]) / 2]) for k, v in fields.items()}
    return tri, fields


# 頬の斜線と前髪の影を薄め、唇、目の縁、小鼻に色を置く。肌の色が濃いので、元の色に掛けて調える
def complexion(image, where):
    c = np.asarray(image.convert('RGB')).astype(float)
    x, y, z = np.moveaxis(np.nan_to_num(where, nan=-999), -1, 0)
    a, on = np.abs(x), (z > -200) & (z < -30)
    skin = on * smooth(60, 110, c[..., 0] - c[..., 2] * .55)
    both = lambda at, s: blob(a, y, at, s)
    def toward(tone, w):
        c[:] += (np.array(tone) - c) * (w * skin)[..., None]
    def tint(tone, w):
        c[:] *= 1 + (np.array(tone) - 1) * (w * on)[..., None]
    toward((207, 168, 146), np.clip(1.5 * both((38, 1378), (13, 10)), 0, .85))
    toward((207, 168, 146), np.clip(1.6 * blob(x, y, (0, 1373), (5, 5)), 0, .85))
    toward((203, 162, 139), .5 * smooth(1418, 1434, y))
    tint((1, .92, .9), .8 * both((43, 1377), (15, 9)) + .4 * blob(x, y, (0, 1374), (6, 4)))
    tint((.9, .78, .76), .55 * both((39, 1424), (15, 2.2)) + .4 * both((19, 1410), (4, 6)) + .3 * both((8.4, 1371.5), (1.8, 3)) + .4 * blob(x, y, (0, 1342), (7, 1.8)))
    tint((.7, .5, .47), .7 * both((2.4, 1368), (1.1, .7)))
    wide = np.clip(1 - (a / 12.6) ** 2, 0, 1) ** .5
    bow = 4.7 + .9 * np.exp(-.5 * ((a - 2.9) / 1.5) ** 2) - .5 * np.exp(-.5 * (a / 1.1) ** 2)
    t = np.where(y > MOUTH, (y - MOUTH) / (bow * wide + .01), (MOUTH - y) / (5.4 * wide + .01))
    lip = on * (a < 12.5) * smooth(1.12, .55, t)
    tint((.93, .68, .7), .75 * lip)
    tint((.8, .6, .6), .5 * lip * smooth(.45, 0, t))
    gloss = .56 - .13 * blob(x, y, (0, 1385), (6, 18)) - .08 * smooth(1425, 1440, y) - .05 * both((38, 1382), (12, 8))
    gloss = np.where(on, gloss * (1 - lip) + .34 * lip, .6)
    grain = np.random.default_rng(5).normal(size=gloss.shape)
    grain = sum(np.roll(grain, (i, j), (0, 1)) for i in (0, 1) for j in (0, 1)) / 2
    gloss = np.clip(gloss + grain * .035, .2, 1)
    shine = np.stack([np.zeros_like(gloss), gloss, np.zeros_like(gloss)], -1)
    return Image.fromarray(c.clip(0, 255).astype(np.uint8)), Image.fromarray((shine * 255).astype(np.uint8))


def encode(im, quality):
    out = io.BytesIO()
    im.save(out, 'WEBP', quality=quality, method=6, exact=True)
    return out.getvalue()


for mesh in doc['meshes']:
    name, prim = mesh['name'], mesh['primitives'][0]
    if 'FACE' not in name and 'EYE' not in name and name != 'Face_00_SKIN':
        continue
    at = {k: read(src, v) for k, v in prim['attributes'].items()}
    assert np.abs(at['TEXCOORD_0'] - read(model, like[name]['TEXCOORD_0'])).max() < 1e-5, name
    old = read(model, like[name]['POSITION']).astype(float) * 1000
    if name == 'Face_00_SKIN':
        tri = read(src, prim['indices'])[:, 0].reshape(-1, 3).astype(int)
        # 顔は頭の骨だけに付くので、骨の番号は平均しても変わらない
        assert (np.ptp(at['JOINTS_0'], 0) == 0).all(), '顔が複数の骨に付いている'
        fields = {'like': old, **{k: v.astype(float) for k, v in at.items()}, **{i: read(src, t['POSITION']).astype(float) for i, t in enumerate(prim['targets'])}}
        tri, fields = split(tri, fields, 2)
        where = chart(fields['like'].astype(np.float32) / 1000, fields['TEXCOORD_0'], tri, 1024)
        fields['NORMAL'] /= np.linalg.norm(fields['NORMAL'], axis=1, keepdims=True)
        fields['POSITION'], fields['NORMAL'] = sculpt(fields['POSITION'].astype(np.float32), fields['NORMAL'].astype(np.float32), tri, fields['like'], DEPTH)
        prim['indices'] = write(tri.reshape(-1, 1).astype(np.uint16), 'SCALAR')
        for k, shape in (('POSITION', 'VEC3'), ('NORMAL', 'VEC3'), ('TEXCOORD_0', 'VEC2'), ('WEIGHTS_0', 'VEC4')):
            prim['attributes'][k] = write(fields[k].astype(np.float32), shape, k == 'POSITION')
        prim['attributes']['JOINTS_0'] = write(fields['JOINTS_0'].astype(np.uint16), 'VEC4')
        prim['targets'] = [{'POSITION': write(fields[i].astype(np.float32), 'VEC3', True)} for i in range(len(prim['targets']))]
        pbr = doc['materials'][prim['material']]['pbrMetallicRoughness']
        view = doc['images'][doc['textures'][pbr['baseColorTexture']['index']]['extensions']['EXT_texture_webp']['source']]['bufferView']
        paint, shine = complexion(Image.open(io.BytesIO(blobs[view])), where)
        blobs[view] = encode(paint, 90)
        blobs.append(encode(shine, 80))
        doc['images'].append({'mimeType': 'image/webp', 'bufferView': len(blobs) - 1})
        doc['textures'].append({'extensions': {'EXT_texture_webp': {'source': len(doc['images']) - 1}}})
        pbr.update(metallicRoughnessTexture={'index': len(doc['textures']) - 1}, metallicFactor=0, roughnessFactor=1)
        print(name, len(tri), len(fields['POSITION']))
    elif 'FACE' in name and 'Mouth' not in name:
        prim['attributes']['POSITION'] = write((at['POSITION'] - np.stack([old[:, 0] * 0, old[:, 0] * 0, relief(old[:, 0], old[:, 1]) * DEPTH / 1000], 1)).astype(np.float32), 'VEC3', True)
    dark = None
    if 'Mouth' in name:
        # 口の奥ほど暗い
        dark = smooth(-99, -78, old[:, 2:]) * np.array([.62, .74, .74])
    elif 'EYE' in name and 'Highlight' not in name:
        # 上まぶたとまつげが目に落とす影
        lid = smooth(1404, 1419, old[:, 1]) * (.62 if 'White' in name else .4) + smooth(1397, 1392, old[:, 1]) * .15
        dark = lid[:, None] * np.array([.75, .95, .9])
    if dark is not None:
        prim['attributes']['COLOR_0'] = write(np.concatenate([1 - dark, np.ones((len(dark), 1))], 1).astype(np.float32), 'VEC4')

# 使わなくなった元の頂点データを落として詰め直す
used = set()
for mesh in doc['meshes']:
    p = mesh['primitives'][0]
    used |= {p['indices'], *p['attributes'].values(), *(t['POSITION'] for t in p.get('targets', []))}
used |= {s['inverseBindMatrices'] for s in doc['skins']}
number = {old: new for new, old in enumerate(sorted(used))}
doc['accessors'] = [doc['accessors'][i] for i in sorted(used)]
for mesh in doc['meshes']:
    p = mesh['primitives'][0]
    p['indices'] = number[p['indices']]
    p['attributes'] = {k: number[v] for k, v in p['attributes'].items()}
    for t in p.get('targets', []):
        t['POSITION'] = number[t['POSITION']]
for s in doc['skins']:
    s['inverseBindMatrices'] = number[s['inverseBindMatrices']]
body, views = bytearray(), []
for holder in (*doc['accessors'], *doc['images']):
    blob = blobs[holder['bufferView']]
    body.extend(b'\0' * (-len(body) % 4))
    holder['bufferView'] = len(views)
    views.append({'buffer': 0, 'byteOffset': len(body), 'byteLength': len(blob)})
    body.extend(blob)
body.extend(b'\0' * (-len(body) % 4))
doc.update(bufferViews=views, buffers=[{'byteLength': len(body)}])
head = json.dumps(doc, separators=(',', ':')).encode()
head += b' ' * (-len(head) % 4)
with open(sys.argv[3], 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(body)))
    f.write(struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(body), b'BIN\0') + body)

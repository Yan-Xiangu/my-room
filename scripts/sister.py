# 渡されたモデルに I・U・E の口の形を足し、ブラウザ向けに詰める
# python3 -I scripts/style.py texture-sources/reader-base.glb shapes.glb
# python3 -I scripts/sister.py texture-sources/sister/Sister-Iris-II.glb shapes.glb public/reader.glb
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from visage import MOUTH, blob, chart, relief, sculpt, smooth

KINDS = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
CODES = {np.dtype(v): k for k, v in KINDS.items()}
WIDTHS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
DROP = ('Shoes', 'Hat')
NAMES = ('Blink', 'A', 'I', 'U', 'E', 'O', 'Fun', 'Joy', 'Surprised', 'EYE_Joy', 'EYE_Sorrow', 'EYE_Spread', 'EYE_Angry', 'EYE_Close_L', 'EYE_Close_R', 'MTH_Fun', 'MTH_Sorrow', 'MTH_Angry')
# 話す間の表情は目元だけにし、口は台詞に任せる
EYES = ('Joy', 'Surprised')
QUALITY = {'normal': 88, 'mr': 80}


def load(path):
    raw = open(path, 'rb').read()
    size = struct.unpack('<I', raw[12:16])[0]
    return json.loads(raw[20:20 + size]), raw[28 + size:]


def read(glb, i):
    doc, data = glb
    a = doc['accessors'][i]
    v, kind, width = doc['bufferViews'][a['bufferView']], np.dtype(KINDS[a['componentType']]), WIDTHS[a['type']]
    assert v.get('byteStride', kind.itemsize * width) == kind.itemsize * width
    return np.frombuffer(data, kind, a['count'] * width, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, width)


# 足された髪は面の巻きが法線と逆で、両面描画で裏から照らされる。法線に合わせて巻き直す
def rewind(index, at, normal):
    tri = index.reshape(-1, 3).copy()
    a, b, c = (at[tri[:, k]] for k in range(3))
    wrong = (np.cross(b - a, c - a) * normal[tri].sum(1)).sum(1) < 0
    tri[wrong] = tri[wrong][:, ::-1]
    return tri.ravel(), wrong.mean()


# 描き込まれた頬紅や影を薄め、唇と、くぼみにたまる影と赤みを置く。つやの強さも返す
def complexion(image, where):
    c = np.asarray(image.convert('RGB')).astype(float)
    size = len(c)
    x, y, z = np.moveaxis(np.nan_to_num(where, nan=-999), -1, 0)
    a = np.abs(x)
    on = (z > -200) & (z < -30)
    skin = on * smooth(60, 120, c[..., 0] - c[..., 2] * .55)
    both = lambda at, s: blob(a, y, at, s)
    def toward(tone, w):
        c[:] += (np.array(tone) - c) * (w * skin)[..., None]
    def tint(tone, w):
        c[:] *= 1 + (np.array(tone) - 1) * (w * on)[..., None]
    toward((253, 233, 224), np.clip(1.5 * both((39, 1376), (12, 9)), 0, .82))
    toward((251, 228, 214), np.clip(1.6 * blob(x, y, (0, 1373), (5, 5)), 0, .9))
    toward((250, 220, 205), .55 * smooth(1418, 1432, y))
    toward((250, 218, 204), .45 * both((39, 1420), (19, 6)))
    # 地の色が黄みの白なので、血色を足す。目の下の線は薄める
    toward((251, 224, 212), .5 * smooth(1440, 1400, y))
    toward((251, 226, 216), .5 * both((38, 1391), (16, 3)))
    tint((1, .935, .93), .9 * both((43, 1377), (15, 9)) + .45 * blob(x, y, (0, 1374), (6, 4)) + .3 * blob(x, y, (0, 1326), (9, 6)))
    tint((.9, .78, .76), .55 * both((39, 1424), (15, 2.2)) + .4 * both((19, 1410), (4, 6)) + .25 * both((8.4, 1371.5), (1.8, 3)) + .4 * blob(x, y, (0, 1342), (7, 1.8)))
    tint((.72, .5, .47), .7 * both((2.4, 1368), (1.1, .7)))
    wide = np.clip(1 - (a / 12.6) ** 2, 0, 1) ** .5
    bow = 4.7 + .9 * np.exp(-.5 * ((a - 2.9) / 1.5) ** 2) - .5 * np.exp(-.5 * (a / 1.1) ** 2)
    t = np.where(y > MOUTH, (y - MOUTH) / (bow * wide + .01), (MOUTH - y) / (5.4 * wide + .01))
    lip = on * (a < 12.5) * smooth(1.12, .55, t)
    tint((.97, .72, .74), .72 * lip)
    tint((.8, .6, .6), .5 * lip * smooth(.45, 0, t))
    gloss = .6 - .13 * blob(x, y, (0, 1385), (6, 18)) - .08 * smooth(1425, 1440, y) - .05 * both((38, 1382), (12, 8)) + .05 * both((45, 1350), (12, 10))
    gloss = np.where(on, gloss * (1 - lip) + .34 * lip, .62)
    # 毛穴ほどの細かなむら
    grain = np.random.default_rng(5).normal(size=(size, size))
    grain = sum(np.roll(grain, (i, j), (0, 1)) for i in (0, 1) for j in (0, 1)) / 2
    gloss = np.clip(gloss + grain * .035, .2, 1)
    shine = np.stack([np.zeros_like(gloss), gloss, np.zeros_like(gloss)], -1)
    return Image.fromarray(c.clip(0, 255).astype(np.uint8)), Image.fromarray((shine * 255).astype(np.uint8))


# 細分で増えた頂点が、元のどの三角形のどこにあるかを UV から求める
def barycentric(uv, coarse, tri, known):
    a, b, c = (coarse[tri[:, k]] for k in range(3))
    e, f = b - a, c - a
    det = e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]
    ok = np.abs(det) > 1e-12
    a, e, f, det, tri = a[ok], e[ok], f[ok], det[ok], tri[ok]
    out, weight = np.zeros((len(uv), 3), int), np.zeros((len(uv), 3))
    for i, p in enumerate(uv):
        d = p - a
        u = (d[:, 0] * f[:, 1] - d[:, 1] * f[:, 0]) / det
        v = (e[:, 0] * d[:, 1] - e[:, 1] * d[:, 0]) / det
        w = np.stack([1 - u - v, u, v], 1)
        # UV が重なる所は、既にある表情のずれが合う三角形を選ぶ
        near = np.flatnonzero(w.min(1) > -.02)
        if not len(near):
            near = np.argsort(-w.min(1))[:4]
        miss = [np.abs(known[0][i] - np.einsum('k,kj->j', w[n], known[1][tri[n]])).sum() for n in near]
        best = near[np.argmin(miss)]
        out[i], weight[i] = tri[best], w[best]
    return out, weight


src, shapes = load(sys.argv[1]), load(sys.argv[2])
doc = src[0]
body, views, accessors = bytearray(), [], []


def store(blob):
    while len(body) % 4:
        body.append(0)
    views.append({'buffer': 0, 'byteOffset': len(body), 'byteLength': len(blob)})
    body.extend(blob)
    return len(views) - 1


def write(values, shape, bounds=False, normalized=False):
    values = np.ascontiguousarray(values)
    a = {'bufferView': store(values.tobytes()), 'componentType': CODES[values.dtype], 'count': len(values), 'type': shape}
    if bounds:
        a.update(min=values.min(0).tolist(), max=values.max(0).tolist())
    if normalized:
        a['normalized'] = True
    accessors.append(a)
    return len(accessors) - 1


images, textures, seen = [], [], {}


def embed(name, im):
    out = io.BytesIO()
    im.save(out, 'WEBP', quality=QUALITY.get(name.split('_')[-1], 90), method=6, exact=True)
    images.append({'name': name, 'mimeType': 'image/webp', 'bufferView': store(out.getvalue())})
    textures.append({'extensions': {'EXT_texture_webp': {'source': len(images) - 1}}})
    seen[name] = len(textures) - 1


def picture(index, remake=None):
    image = doc['images'][doc['textures'][index]['source']]
    if image['name'] not in seen:
        v = doc['bufferViews'][image['bufferView']]
        im = Image.open(io.BytesIO(src[1][v.get('byteOffset', 0):][:v['byteLength']]))
        if im.mode == 'RGBA' and im.getextrema()[3][0] == 255:
            im = im.convert('RGB')
        embed(image['name'], remake(im) if remake else im)
    return {'index': seen[image['name']]}


coarse = {m['name']: m for m in shapes[0]['meshes']}
meshes, materials, places = [], [], {}
for at, mesh in enumerate(doc['meshes']):
    if any(d in mesh['name'] for d in DROP):
        continue
    prim = mesh['primitives'][0]
    get = {k: read(src, v) for k, v in prim['attributes'].items()}
    tri, where = read(src, prim['indices'])[:, 0].reshape(-1, 3).astype(int), None
    if mesh['name'] == 'Face_00_SKIN':
        where = chart(get['POSITION'], get['TEXCOORD_0'], tri, 1024)
        get['POSITION'], get['NORMAL'] = sculpt(get['POSITION'], get['NORMAL'], tri)
    elif mesh['name'].startswith('Face') and 'Mouth' not in mesh['name']:
        x, y, _ = get['POSITION'].T * 1000
        get['POSITION'] = get['POSITION'] - np.stack([x * 0, x * 0, relief(x, y) / 1000], 1).astype(np.float32)
    if mesh['name'].startswith('FaceMouth'):
        # 口の奥ほど暗い
        deep = smooth(-.099, -.078, get['POSITION'][:, 2:])
        get['COLOR_0'] = 1 - deep * np.array([.62, .74, .74])
    if 'EYE' in mesh['name'] and 'Highlight' not in mesh['name']:
        # 上まぶたとまつげが目に落とす影
        x, y, _ = get['POSITION'].T * 1000
        lid = smooth(1404, 1419, y) * (.62 if 'White' in mesh['name'] else .4) + smooth(1397, 1392, y) * .15
        get['COLOR_0'] = 1 - lid[:, None] * np.array([.75, .95, .9])
    if mesh['name'] == 'Body_00_SKIN':
        # 首に描かれた影が濃すぎて、顔だけ浮いて見える
        lift = smooth(1.27, 1.31, get['POSITION'][:, 1:2]) * .5
        get['COLOR_0'] = get['COLOR_0'] * (1 - lift) + lift
    weights = np.round(get['WEIGHTS_0'] / get['WEIGHTS_0'].sum(1, keepdims=True) * 255).astype(int)
    weights[np.arange(len(weights)), weights.argmax(1)] += 255 - weights.sum(1)
    attributes = {
        'POSITION': write(get['POSITION'], 'VEC3', True), 'NORMAL': write(get['NORMAL'], 'VEC3'), 'TEXCOORD_0': write(get['TEXCOORD_0'], 'VEC2'),
        'JOINTS_0': write(get['JOINTS_0'].astype(np.uint8), 'VEC4'), 'WEIGHTS_0': write(weights.astype(np.uint8), 'VEC4', normalized=True),
    }
    if 'COLOR_0' in get:
        tint = np.ones((len(get['COLOR_0']), 4), np.float32)
        tint[:, :get['COLOR_0'].shape[1]] = get['COLOR_0']
        attributes['COLOR_0'] = write((tint.clip(0, 1) * 255 + .5).astype(np.uint8), 'VEC4', normalized=True)
    index = read(src, prim['indices'])[:, 0]
    if 'HAIR' in mesh['name']:
        index, wrong = rewind(index, get['POSITION'], get['NORMAL'])
        print(mesh['name'], '巻き直した面 %.1f%%' % (wrong * 100))
    new = {'attributes': attributes, 'indices': write(index, 'SCALAR'), 'material': len(materials)}
    made = {'name': mesh['name'], 'primitives': [new]}
    if prim.get('targets'):
        have = dict(zip(mesh['extras']['targetNames'], (read(src, t['POSITION']) for t in prim['targets'])))
        old = coarse[mesh['name']]
        small = old['primitives'][0]
        base = dict(zip(old['extras']['targetNames'], (read(shapes, t['POSITION']) for t in small['targets'])))
        n, total = len(base['A']), len(have['A'])
        assert all(np.abs(have[k][:n] - base[k]).max() < 1e-5 for k in have), mesh['name']
        extra = {k: base[k] for k in NAMES if k not in have}
        if total > n:
            both = [np.concatenate([g[k] for k in have], 1) for g in (have, base)]
            tri = read(shapes, small['indices']).reshape(-1, 3).astype(int)
            who, share = barycentric(get['TEXCOORD_0'][n:], read(shapes, small['attributes']['TEXCOORD_0']), tri, (both[0][n:], both[1]))
            spread = lambda d: np.concatenate([d, np.einsum('ik,ikj->ij', share, d[who]).astype(np.float32)])
            print(mesh['name'], '既知の表情で照合した誤差 %.5f mm' % (max(np.abs(spread(base[k]) - have[k]).max() for k in have) * 1000))
            extra = {k: spread(d) for k, d in extra.items()}
        have.update(extra)
        # 口と目の間を境に、上だけ残す
        y = get['POSITION'][:, 1:2]
        upper = smooth(1.368, 1.385, y) if 'Mouth' not in mesh['name'] else np.zeros_like(y)
        for k in EYES:
            have[k] = (have[k] * upper).astype(np.float32)
        new['targets'] = [{'POSITION': write(have[k].astype(np.float32), 'VEC3', True)} for k in NAMES]
        made['extras'] = {'targetNames': list(NAMES)}
    material = json.loads(json.dumps(doc['materials'][prim['material']]))
    # 自己発光は夜の部屋で浮くので外す
    for k in ('emissiveTexture', 'emissiveFactor'):
        material.pop(k, None)
    pbr = material['pbrMetallicRoughness']
    if where is not None:
        shine = []
        def remake(im):
            im, gloss = complexion(im, where)
            shine.append(gloss)
            return im
        pbr['baseColorTexture'] = {**pbr['baseColorTexture'], **picture(pbr['baseColorTexture']['index'], remake)}
        embed('Face_00_SKIN_mr', shine[0])
        pbr['metallicRoughnessTexture'] = {'index': seen['Face_00_SKIN_mr']}
        pbr['metallicFactor'], pbr['roughnessFactor'] = 0, 1
    for holder, key in ((pbr, 'baseColorTexture'), (pbr, 'metallicRoughnessTexture'), (material, 'normalTexture')):
        if key in holder and not (where is not None and holder is pbr):
            holder[key] = {**holder[key], **picture(holder[key]['index'])}
    materials.append(material)
    places[at] = len(meshes)
    meshes.append(made)

nodes = json.loads(json.dumps(doc['nodes']))
for node in nodes:
    if 'mesh' in node:
        if node['mesh'] in places:
            node['mesh'] = places[node['mesh']]
        else:
            del node['mesh'], node['skin']
skins = [{**s, 'inverseBindMatrices': write(read(src, s['inverseBindMatrices']), 'MAT4')} for s in doc['skins']]
out = {
    'asset': {'version': '2.0', 'copyright': 'Based on AvatarSample_A (c) pixiv Inc., modified'}, 'scene': 0, 'scenes': doc['scenes'],
    'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'],
    'nodes': nodes, 'meshes': meshes, 'skins': skins, 'materials': materials, 'textures': textures, 'images': images,
    'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(body)}],
}
head = json.dumps(out, separators=(',', ':'), ensure_ascii=True).encode()
head += b' ' * (-len(head) % 4)
body.extend(b'\0' * (-len(body) % 4))
with open(sys.argv[3], 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(body)))
    f.write(struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(body), b'BIN\0') + body)
print(sys.argv[3], '%.1f MB' % ((28 + len(head) + len(body)) / 1e6), '画像 %.1f MB' % (sum(views[i['bufferView']]['byteLength'] for i in images) / 1e6))

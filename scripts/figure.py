# VRM から使う部分だけを取り出し、材質ごとに結合して public/reader.glb に書き出す
# python3 -I scripts/figure.py AvatarSample_A.vrm public/reader.glb
# 401 の画家は、この出力を painter.py に渡す
import io
import json
import struct
import sys

import numpy as np
from PIL import Image

KINDS = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTHS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
SIZES = {'Body_00_SKIN': 1024, 'Tops': 2048, 'Bottoms': 1024, 'Face_00_SKIN': 1024, 'HAIR': 1024}
DROP = ('EyeExtra',)
MORPHS = ('Blink', 'A', 'O', 'Fun', 'Joy', 'Surprised', 'I', 'U', 'E', 'EYE_Joy', 'EYE_Sorrow', 'EYE_Spread', 'EYE_Angry', 'EYE_Close_L', 'EYE_Close_R', 'MTH_Fun', 'MTH_Sorrow', 'MTH_Angry')

raw = open(sys.argv[1], 'rb').read()
size = struct.unpack('<I', raw[12:16])[0]
src = json.loads(raw[20:20 + size])
data = raw[28 + size:]
vrm = src['extensions']['VRM']


def read(i):
    a = src['accessors'][i]
    v = src['bufferViews'][a['bufferView']]
    kind, width = np.dtype(KINDS[a['componentType']]), WIDTHS[a['type']]
    start, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or kind.itemsize * width
    rows = np.frombuffer(data, np.uint8, (a['count'] - 1) * step + kind.itemsize * width, start)
    at = np.arange(a['count'])[:, None] * step + np.arange(kind.itemsize * width)
    return rows[at].copy().view(kind).reshape(-1, width)


body, views, accessors = bytearray(), [], []


def store(blob):
    while len(body) % 4:
        body.append(0)
    views.append({'buffer': 0, 'byteOffset': len(body), 'byteLength': len(blob)})
    body.extend(blob)
    return len(views) - 1


def write(values, kind, code, shape, bounds=False):
    values = np.ascontiguousarray(values, kind)
    a = {'bufferView': store(values.tobytes()), 'componentType': code, 'count': len(values), 'type': shape}
    if bounds:
        a.update(min=values.min(0).tolist(), max=values.max(0).tolist())
    accessors.append(a)
    return len(accessors) - 1


images, textures, materials, seen = [], [], [], {}


# 透明な部分に近くの色を広げ、縮小しても縁が白く濁らないようにする
def bleed(im):
    full = np.asarray(im, np.float32) / 255
    color, alpha = full[..., :3] * full[..., 3:], full[..., 3:]
    out, cover = color.copy(), alpha.copy()
    size = im.size
    while min(size) > 4:
        size = (size[0] // 2, size[1] // 2)
        small = [np.asarray(Image.fromarray(c).resize(size, Image.BOX).resize(im.size, Image.BILINEAR)) for c in np.moveaxis(np.concatenate([color, alpha], 2), 2, 0)]
        small = np.stack(small, 2)
        rest = 1 - cover
        out += small[..., :3] * rest
        cover += small[..., 3:] * rest
    rgb = np.where(alpha > .99, full[..., :3], out / np.maximum(cover, 1e-5))
    return Image.fromarray((np.concatenate([rgb, alpha], 2).clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA')


def picture(index, limit):
    if index not in seen:
        v = src['bufferViews'][src['images'][src['textures'][index]['source']]['bufferView']]
        im = Image.open(io.BytesIO(data[v.get('byteOffset', 0):][:v['byteLength']])).convert('RGBA')
        k = min(1, limit / max(im.size))
        im = im.resize([round(s * k) for s in im.size], Image.LANCZOS)
        if im.getextrema()[3][0] == 255:
            im = im.convert('RGB')
        else:
            im = bleed(im)
        out = io.BytesIO()
        im.save(out, 'WEBP', quality=90, method=6, exact=True)
        images.append({'mimeType': 'image/webp', 'bufferView': store(out.getvalue())})
        textures.append({'extensions': {'EXT_texture_webp': {'source': len(images) - 1}}})
        seen[index] = len(textures) - 1
    return {'index': seen[index]}


binds = {g['name']: g['binds'][0]['index'] for g in vrm['blendShapeMaster']['blendShapeGroups'] if g['binds']}
# 眉・目・口を別々に動かす形は、表情グループに入っていないので名前から拾う
for m in src['meshes']:
    for i, n in enumerate(m.get('extras', {}).get('targetNames') or m['primitives'][0].get('extras', {}).get('targetNames', [])):
        if '_Fcl_' in n:
            binds.setdefault(n.split('_Fcl_')[1], i)
meshes, nodes = [], [{k: n[k] for k in ('name', 'children', 'translation', 'rotation', 'scale') if k in n} for n in src['nodes']]
for node in [n for n in src['nodes'] if 'mesh' in n]:
    groups = {}
    for p in src['meshes'][node['mesh']]['primitives']:
        groups.setdefault(p['material'], []).append(p)
    for m, prims in groups.items():
        name = src['materials'][m]['name']
        if any(d in name for d in DROP):
            continue
        index = np.concatenate([read(p['indices'])[:, 0] for p in prims]).astype(np.uint32)
        used, index = np.unique(index, return_inverse=True)
        at = {k: read(v)[used] for k, v in prims[0]['attributes'].items()}
        attributes = {
            'POSITION': write(at['POSITION'], np.float32, 5126, 'VEC3', True),
            'NORMAL': write(at['NORMAL'], np.float32, 5126, 'VEC3'),
            'TEXCOORD_0': write(at['TEXCOORD_0'], np.float32, 5126, 'VEC2'),
            'JOINTS_0': write(at['JOINTS_0'], np.uint16, 5123, 'VEC4'),
            'WEIGHTS_0': write(at['WEIGHTS_0'], np.float32, 5126, 'VEC4'),
        }
        prim = {'attributes': attributes, 'indices': write(index, np.uint16, 5123, 'SCALAR'), 'material': len(materials)}
        mesh = {'name': '_'.join(name.split('_')[3:]), 'primitives': [prim]}
        if prims[0].get('targets'):
            prim['targets'] = [{'POSITION': write(read(prims[0]['targets'][binds[k]]['POSITION'])[used], np.float32, 5126, 'VEC3', True)} for k in MORPHS]
            mesh['extras'] = {'targetNames': list(MORPHS)}
        props = vrm['materialProperties'][m]
        limit = next((v for k, v in SIZES.items() if k in name), 512)
        blend = props['floatProperties']['_BlendMode']
        material = {
            'name': mesh['name'], 'doubleSided': props['floatProperties']['_CullMode'] == 0,
            'alphaMode': 'BLEND' if blend == 2 else 'MASK' if blend == 1 else 'OPAQUE',
            'pbrMetallicRoughness': {'baseColorTexture': picture(props['textureProperties']['_MainTex'], limit), 'metallicFactor': 0, 'roughnessFactor': .9},
        }
        bump = props['textureProperties'].get('_BumpMap')
        if bump is not None and 'NoneNormal' not in src['images'][src['textures'][bump]['source']]['name']:
            material['normalTexture'] = picture(bump, limit)
        materials.append(material)
        meshes.append(mesh)
        nodes.append({'name': mesh['name'], 'mesh': len(meshes) - 1, 'skin': node['skin']})
        print(mesh['name'], len(index) // 3, len(used))

skins = [{'joints': s['joints'], 'skeleton': s.get('skeleton', s['joints'][0]), 'inverseBindMatrices': write(read(s['inverseBindMatrices']), np.float32, 5126, 'MAT4')} for s in src['skins']]
first = len(src['nodes'])
scene = src['scenes'][0]['nodes'] + list(range(first, len(nodes)))
bones = {h['bone']: src['nodes'][h['node']]['name'] for h in vrm['humanoid']['humanBones']}
out = {
    'asset': {'version': '2.0', 'copyright': vrm['meta']['title'] + ' (c) pixiv Inc.', 'extras': {'bones': bones}}, 'scene': 0, 'scenes': [{'nodes': scene}],
    'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'],
    'nodes': nodes, 'meshes': meshes, 'skins': skins, 'materials': materials, 'textures': textures, 'images': images,
    'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(body)}],
}
head = json.dumps(out, separators=(',', ':')).encode()
head += b' ' * (-len(head) % 4)
body.extend(b'\0' * (-len(body) % 4))
with open(sys.argv[2], 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(body)))
    f.write(struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(body), b'BIN\0') + body)

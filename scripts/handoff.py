# 他の人に渡すための GLB を書き出す。貼り絵を PNG に戻し、WebP の拡張を外す
# python3 -I scripts/handoff.py public/reader.glb export/sister
import io
import json
import struct
import sys
from pathlib import Path

from PIL import Image

raw, out = open(sys.argv[1], 'rb').read(), Path(sys.argv[2])
size = struct.unpack('<I', raw[12:16])[0]
doc, data = json.loads(raw[20:20 + size]), raw[28 + size:]
blobs = [data[v['byteOffset']:v['byteOffset'] + v['byteLength']] for v in doc['bufferViews']]
(out / 'textures').mkdir(parents=True, exist_ok=True)

names = {}
for m in doc['materials']:
    for key, t in (('color', m['pbrMetallicRoughness'].get('baseColorTexture')), ('normal', m.get('normalTexture'))):
        if t:
            names.setdefault(doc['textures'][t['index']]['extensions']['EXT_texture_webp']['source'], f"{m['name']}_{key}")
for i, image in enumerate(doc['images']):
    buffer = io.BytesIO()
    Image.open(io.BytesIO(blobs[image['bufferView']])).save(buffer, 'PNG', optimize=True)
    blobs[image['bufferView']] = buffer.getvalue()
    image.update(mimeType='image/png', name=names[i])
    (out / 'textures' / f'{names[i]}.png').write_bytes(buffer.getvalue())
doc['textures'] = [{'source': t['extensions']['EXT_texture_webp']['source']} for t in doc['textures']]
for key in ('extensionsUsed', 'extensionsRequired'):
    doc.pop(key, None)
doc['asset']['copyright'] = 'Based on AvatarSample_A (c) pixiv Inc., modified'

body = bytearray()
for v, blob in zip(doc['bufferViews'], blobs):
    body.extend(b'\0' * (-len(body) % 4))
    v.update(byteOffset=len(body), byteLength=len(blob))
    body.extend(blob)
body.extend(b'\0' * (-len(body) % 4))
doc['buffers'] = [{'byteLength': len(body)}]
head = json.dumps(doc, separators=(',', ':')).encode()
head += b' ' * (-len(head) % 4)
(out / 'sister.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(body)) + struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(body), b'BIN\0') + body)
print('三角形', sum(doc['accessors'][m['primitives'][0]['indices']]['count'] for m in doc['meshes']) // 3, '骨', len(doc['skins'][0]['joints']), [len(s['joints']) for s in doc['skins']], '绘', len(doc['images']))

import * as T from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { ZSTDDecoder } from 'three/addons/libs/zstddec.module.js'
import { read, VK_FORMAT_BC5_UNORM_BLOCK, VK_FORMAT_BC6H_UFLOAT_BLOCK, VK_FORMAT_BC7_SRGB_BLOCK } from 'ktx-parse'

const decoder = new ZSTDDecoder()
const formats = new Map<number, T.CompressedPixelFormat>([
  [VK_FORMAT_BC5_UNORM_BLOCK, T.RED_GREEN_RGTC2_Format],
  [VK_FORMAT_BC6H_UFLOAT_BLOCK, T.RGB_BPTC_UNSIGNED_Format],
  [VK_FORMAT_BC7_SRGB_BLOCK, T.RGBA_BPTC_Format],
])

export const supportsTextures = (renderer: WebGPURenderer) => renderer.hasFeature('texture-compression-bc')

export async function readTexture(name: string): Promise<T.Texture> {
  const url = import.meta.env.BASE_URL + 'textures/' + name + '.ktx2'
  const [bytes] = await Promise.all([
    fetch(url).then(r => {
      if (!r.ok) throw Error('贴图加载失败 ' + url)
      return r.arrayBuffer()
    }),
    decoder.init(),
  ])
  const file = read(new Uint8Array(bytes))
  const { pixelWidth: w, pixelHeight: h, vkFormat } = file
  const format = formats.get(vkFormat)
  if (!format) throw Error('不支持的 KTX2 格式 ' + name)
  const hdr = vkFormat === VK_FORMAT_BC6H_UFLOAT_BLOCK
  const levels = file.levels.map(({ levelData }, i) => {
    const width = Math.max(1, w >> i), height = Math.max(1, h >> i)
    return { data: decoder.decode(levelData, 16 * Math.ceil(width / 4) * Math.ceil(height / 4)), width, height }
  })
  const map = new T.CompressedTexture(levels, w, h, format)
  map.name = name
  map.colorSpace = hdr ? T.LinearSRGBColorSpace
    : vkFormat === VK_FORMAT_BC7_SRGB_BLOCK ? T.SRGBColorSpace : T.NoColorSpace
  map.wrapS = T.RepeatWrapping
  if (hdr) map.minFilter = T.LinearFilter
  else {
    map.wrapT = T.RepeatWrapping
    map.anisotropy = 8
  }
  map.needsUpdate = true
  return map
}

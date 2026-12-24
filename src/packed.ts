import { ZSTDDecoder } from 'three/addons/libs/zstddec.module.js'

// zstd で縮めて置いたデータを落として戻す。元の大きさは圧縮側が書き込んでいる
const decoder = new ZSTDDecoder()

export async function fetchPacked(url: string, missing: string): Promise<ArrayBuffer> {
  const [response] = await Promise.all([fetch(url + '.zst'), decoder.init()])
  if (!response.ok) throw Error(missing)
  const bytes = decoder.decode(new Uint8Array(await response.arrayBuffer()))
  return bytes.buffer.byteLength === bytes.byteLength ? bytes.buffer as ArrayBuffer : bytes.slice().buffer as ArrayBuffer
}

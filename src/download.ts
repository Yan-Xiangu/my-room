// 素材をまとめて読む間、届いた量を知らせる。回線が遅い時に、止まって見えないように
export async function counted<R>(show: (loaded: number, total: number) => void, load: () => Promise<R>): Promise<R> {
  const plain = window.fetch
  let loaded = 0, total = 0, sure = true, at = 0
  const tell = () => {
    const now = performance.now()
    if (now - at < 90) return
    at = now
    show(loaded, sure ? total : 0)
  }
  window.fetch = async (...args) => {
    const r = await plain.apply(window, args)
    // モデルの中の画像や展開器は、もう手元にある
    if (!r.ok || !r.body || !r.url.startsWith('http')) return r
    // 圧縮して送られてくる物は、書いてある長さと届く長さが合わない
    const size = r.headers.get('content-encoding') ? 0 : +(r.headers.get('content-length') ?? 0)
    if (size) total += size
    else sure = false
    const body = r.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(chunk, out) {
        loaded += chunk.byteLength
        tell()
        out.enqueue(chunk)
      },
    }))
    return new Response(body, { status: r.status, statusText: r.statusText, headers: r.headers })
  }
  try {
    return await load()
  } finally {
    window.fetch = plain
  }
}

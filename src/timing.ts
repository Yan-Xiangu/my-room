// 起動の各段階にかかった時間を performance の measure として残す。scripts/budget.mjs が読む
export function span<V>(name: string, run: () => V): V {
  const start = performance.now()
  const out = run()
  performance.measure(name, { start, end: performance.now() })
  return out
}

export async function spanning<V>(name: string, run: () => Promise<V>): Promise<V> {
  const start = performance.now()
  const out = await run()
  performance.measure(name, { start, end: performance.now() })
  return out
}

// 部屋の時計が指す時刻。第一夜の間だけ、進み方の違う夜に差し替える
export const hour = { now: () => new Date() }

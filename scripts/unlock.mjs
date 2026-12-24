// 検査中のページが本物のマウスを奪わないよう、ポインターの固定をページの中だけの見せかけに替える
export const unlock = page => page.addInitScript(() => {
  let held = null
  const change = to => {
    held = to
    document.dispatchEvent(new Event('pointerlockchange'))
  }
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => held })
  Element.prototype.requestPointerLock = function () {
    change(this)
    return Promise.resolve()
  }
  Document.prototype.exitPointerLock = () => change(null)
})

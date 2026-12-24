// 床や棚に置かれた手書きの紙
import * as T from 'three'
import { label } from '../parts'

export function sheet(ink: string) {
  const m = label(420, 594, c => {
    c.fillStyle = '#e9e1cc'
    c.fillRect(0, 0, 420, 594)
    c.fillStyle = ink
    c.font = '600 44px "Hiragino Mincho ProN", serif'
    c.textAlign = 'center'
    c.fillText('守則', 210, 78)
    for (let i = 0; i < 6; i++) {
      c.fillRect(48, 132 + i * 72, 300 + (i * 37 % 24), 7)
      c.fillRect(48, 156 + i * 72, 190 + (i * 53 % 90), 7)
    }
  })
  m.roughness = .95
  return m
}
export function flat(g: T.Object3D, ink: string, w: number) {
  const m = new T.Mesh(new T.PlaneGeometry(w, w * 1.414), sheet(ink))
  m.rotation.set(-Math.PI / 2, 0, -Math.PI / 2)
  g.add(m)
}

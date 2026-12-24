import {
  BufferGeometry, DoubleSide, Euler, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Shape, Vector3,
} from 'three'
import { box, glow, label, paint, random, rod } from './parts'
import { concrete } from './finishes'
import { texture } from './cityAtlas'

type Random = () => number
const shades = ['#5f7433', '#4b6229', '#3e5325', '#6d8038', '#7d8a40', '#334722']
function leaves(rand: Random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')!
  const leaf = (x: number, y: number, angle: number, size: number, shade: string) => {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.scale(size, size)
    const g = c.createLinearGradient(-9, 0, 9, 0)
    g.addColorStop(0, shade)
    g.addColorStop(.48, '#1d2c12')
    g.addColorStop(.52, shade)
    g.addColorStop(1, shade)
    c.fillStyle = g
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(-11, -9, -9, -25, 0, -36)
    c.bezierCurveTo(9, -25, 11, -9, 0, 0)
    c.fill()
    c.restore()
  }
  // 一枚ずつ離れた葉を小枝に付ける
  const twig = (x: number, y: number, angle: number, length: number, level: number) => {
    const n = level ? 5 : 8
    for (let i = 1; i <= n; i++) {
      const t = i / n, px = x + Math.sin(angle) * length * t, py = y - Math.cos(angle) * length * t
      c.strokeStyle = '#3a3122'
      c.lineWidth = 2 + level * 3
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(px, py)
      c.stroke()
      for (const side of [-1, 1]) {
        const turn = angle + side * (.7 + rand() * .5)
        if (level) twig(px, py, turn, length * (.52 + rand() * .14), level - 1)
        else leaf(px, py, turn + (rand() - .5) * .6, 1.15 + rand() * .75, shades[Math.floor(rand() * shades.length)])
      }
    }
    leaf(x + Math.sin(angle) * length, y - Math.cos(angle) * length, angle, 1.6, shades[1])
  }
  for (const a of [-.95, -.3, .35, 1]) twig(512, 880, a, 420, 1)
  const map = texture(c)
  const m = new MeshStandardMaterial({ map, alphaTest: .42, roughness: .62, side: DoubleSide })
  m.userData = { organic: true, finish: 'crown' }
  return m
}

// 葉の板をまとめ、法線を樹冠の外向きに揃える
function cluster(rand: Random, centre: Vector3, spots: [Vector3, number][]) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = []
  const p = new Vector3(), n = new Vector3(), q = new Quaternion(), e = new Euler()
  for (const [at, radius] of spots) {
    const outward = new Vector3().subVectors(at, centre).normalize().multiplyScalar(.7)
    for (let i = 0; i < 26; i++) {
      const a = rand() * 6.283, y = rand() * 1.7 - .7, r = Math.sqrt(Math.max(0, 1 - y * y)), deep = .55 + .45 * Math.sqrt(rand())
      n.set(Math.cos(a) * r, y * .72, Math.sin(a) * r).multiplyScalar(radius * deep)
      const s = radius * (.62 + rand() * .42), base = pos.length / 3
      q.setFromEuler(e.set(rand() * 2 - 1, rand() * 6.283, rand() * 6.283))
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        p.set(u - .5, v - .5, 0).multiplyScalar(s).applyQuaternion(q).add(n).add(at)
        pos.push(p.x, p.y, p.z)
        uv.push(u, v)
        p.sub(at).normalize().add(outward).normalize()
        nor.push(p.x, p.y + .25, p.z)
      }
      index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

function avenue(scene: Group, rand: Random) {
  const branch = paint(0x45372a, .82)
  const own = random(5521)
  const crown = leaves(own)
  // 電柱の並びを変えないよう、以前の葉と同じ数だけ乱数を進める
  for (let i = 0; i < 40455; i++) rand()
  return (x: number, y: number, z: number, h: number) => {
    rod(scene, branch, x, y, z, x, y + .81 * h, z, .18, 7)
    const spots: [Vector3, number][] = []
    for (let i = 0; i < 12; i++) {
      const angle = 2.4 * i
      const reach = (1 - i / 15) * h * (.175+.107*rand())
      const px = x + reach * Math.cos(angle)
      const pz = z + reach * Math.sin(angle)
      const py = y + h * (.5 + .032 * i)
      rod(scene, branch, x, py - .17 * h, z, px, py, pz, .069, 5)
      for (let j = 0; j < 15; j++) rand()
      spots.push([new Vector3(px, py + .05 * h, pz), h * (.115 + own() * .05)])
    }
    scene.add(new Mesh(cluster(own, new Vector3(x, y + h * .6, z), spots), crown))
  }
}

function distribution(scene: Group, x: number, rand: Random) {
  const pole = paint(0x958f81, .89)
  const insulator = paint(0xc1c2af, .4)
  const arm = paint(0x767775, .45, .45)
  const line = paint(0x222425, .55)
  const transformer = paint(0x848888, .56, .5)
  const rungs = [.1, -.1]
  const circuits = [
    [-1.24, .19, .014], [.12, .19, .013], [1.24, .19, .014],
    [-.82, -2.49, .035], [-.54, -2.5, .019], [.92, -2.53, .025],
    [.52, -3.58, .029], [.32, -4.18, .031], [.48, -4.46, .017],
  ]
  let last: { z: number, h: number } | undefined
  for (let z = -108; z < 130; z += 22 + rand() * 6) {
    const h = 5.4 + rand() * 1.7
    const near = Math.abs(z) < 82
    rod(scene, pole, x, -7.5, z, x, h + .4, z, .148, 9)
    box(scene, arm, x, h, z + .16, 2.84, .12, .09)
    box(scene, arm, x, h - 2.69, z + .17, 2.17, .1, .1)
    box(scene, arm, x + .29, h - 4.18, z + .19, 1.15, .1, .09)
    for (const s of [-1, 1]) {
      rod(scene, arm, x, h - 1, z + .16, x + s * 1.16, h, z + .16, .035, 5)
      if (!near || rand() < .27) continue
      const tx = x + s * .63
      rod(scene, transformer, tx, h - 2.61, z, tx, h - 1.54, z, .36, 10)
      rod(scene, arm, tx, h - 1.55, z, tx, h - 1.45, z, .39, 10)
      for (const a of [-1, 1]) {
        const dx = a * .16
        rod(scene, insulator, tx + dx, h - 1.5, z, tx + dx, h - 1.27, z, .061, 6)
        rod(scene, line, tx + dx, h - 1.27, z, tx + dx * 2, h, z + .16, .017, 5)
      }
    }
    if (near) {
      box(scene, transformer, x, h - 3.48, z + .27, .57, .53, .29)
      for (let i = 0; i < 13; i++) {
        box(scene, arm, x + rungs[i % 2] * 2, h - 5.2 + .36 * i, z, .29, .033, .034)
      }
      for (let i = 0; i < 8; i++) {
        rod(scene, arm, x, h - i * .76, z, x, h - i * .76 + .07, z, .17)
      }
    }
    for (const [offset, dy, radius] of circuits) {
      const cx = x + offset
      if (dy > -3) rod(scene, insulator, cx, h + dy - .23, z + .16, cx, h + dy, z + .16, .062)
      if (!last) continue
      const sag = .28 + radius * 11 + rand() * .18
      const steps = near ? 7 : 4
      const height = (t: number) => last!.h + (h - last!.h) * t + dy - sag * 4 * t * (1 - t)
      const span = z - last.z
      for (let j = 0; j < steps; j++) {
        const a = j / steps
        const b = (j + 1) / steps
        rod(scene, line, cx, height(a), last.z + a * span + .16,
          cx, height(b), last.z + b * span + .16, radius, 4)
      }
    }
    last = { z, h }
  }
}
function shoppingStreet(scene: Group) {
  const g = new Group()
  scene.add(g)
  g.position.set(29, .12, -3.18)
  g.rotation.y = -Math.PI / 2
  const rust = paint(0xb54b28, .63, .23)
  const steel = paint(0x563a32, .61, .45)
  const ivory = paint(0xe7daba, .73)
  const bulb = glow(0xffebc1, .88, 'street')
  const ribbon = new Shape()
  ribbon.moveTo(-3.46, .01)
  ribbon.quadraticCurveTo(-2.84, 1.93, 0, 3.05)
  ribbon.quadraticCurveTo(2.84, 1.93, 3.46, .01)
  ribbon.lineTo(3, .01)
  ribbon.quadraticCurveTo(2.26, 1.73, 0, 2.67)
  ribbon.quadraticCurveTo(-2.26, 1.73, -3, .01)
  ribbon.closePath()
  const arch = new Mesh(new ExtrudeGeometry(ribbon, {
    bevelSize: .033, bevelThickness: .03, bevelSegments: 1, depth: .75,
  }), rust)
  g.add(arch)
  const panel = new Shape()
  panel.moveTo(-3.1, .29)
  panel.lineTo(-2.91, .6)
  panel.quadraticCurveTo(-1.17, 2.24, 0, 2.58)
  panel.quadraticCurveTo(1.17, 2.24, 2.91, .6)
  panel.lineTo(3.1, .29)
  panel.closePath()
  const board = new Mesh(new ExtrudeGeometry(panel, { depth: .42, bevelEnabled: false }), ivory)
  board.position.z = .15
  g.add(board)
  for (const side of [-1, 1]) {
    rod(g, steel, side * 3.92, -7.62, .29, side * 3.92, .72, .29, .158, 12)
    box(g, rust, side * 3.92, .71, .33, .72, 2.15, .82)
    box(g, rust, side * 3.44, .82, .29, .64, .88, .57)
    for (const x of [side * .57, side * 1.77]) {
      box(g, steel, x, .252, .34, .42, .09, .39)
      box(g, bulb, x, .146, .34, .31, .22, .31)
    }
  }
  rod(g, steel, -3.92, -.74, .28, 3.92, -.74, .28, .041)
  function letters(text: string, color: string, width: number, height: number, y: number) {
    const material = label(1024, 224, c => {
      c.font = '900 200px "Yu Mincho", "Meiryo", serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const dx = 1024 / text.length
      for (let i = 0; i < text.length; i++) {
        c.fillStyle = '#564739'
        c.fillText(text[i], dx * (i + .5) + 6, 135, dx * .9)
        c.fillStyle = color
        c.fillText(text[i], dx * (i + .5), 119, dx * .9)
      }
    }, .13)
    material.alphaTest = .42
    const mesh = new Mesh(new PlaneGeometry(width, height), material)
    mesh.position.set(0, y, .62)
    g.add(mesh)
  }
  letters('高円寺', '#cb501f', 2.14, .76, 1.67)
  letters('純情商店街', '#0085a8', 4.57, .82, .82)
}

export function streets(scene: Group, rand: Random) {
  const asphalt = concrete('asphalt_02', 0x8b8884, .86, .4, 5)
  const curb = paint(0xb7b4ae, .81)
  const ivory = paint(0xd8d5c3, .8)
  const chrome = paint(0x9c9e9d, .45, .52)
  const lamp = glow(0xffd9ab, 1.21, 'street')
  const tree = avenue(scene, rand)
  const road = new Mesh(new PlaneGeometry(516, 530), asphalt)
  road.rotation.x = -Math.PI / 2
  road.position.y = -7.5
  scene.add(road)
  for (const side of [1]) {
    const center = 13.95
    distribution(scene, 10.5, rand)
    for (const lane of [-1, 1]) {
      box(scene, curb, center + lane * 4.1, -7.443, 0, 1.44, .14, 278)
      box(scene, ivory, center + lane * 3.05, -7.485, 0, .132, .02, 278)
    }
    for (let z = -117; z < 120; z += 9) box(scene, ivory, center, -7.48, z, .14, .025, 4.43)
    for (const z of [-50, -11, 39]) {
      for (let i = -4; i <= 4; i++) {
        box(scene, ivory, center + i * .7, -7.463, z, .37, .019, 2.94)
      }
    }
    for (let z = -85; z < 96; z += 16.5) {
      const px = center + side * 3.76
      rod(scene, chrome, px, -7.5, z, px, -.41, z, .081)
      rod(scene, chrome, px, -.53, z, px - side * 1.46, -.04, z, .055)
      box(scene, chrome, px - side * 1.49, -.08, z, .74, .16, .37)
      box(scene, lamp, px - side * 1.49, -.17, z, .625, .068, .33)
      tree(px, -7.36, z + 5.4, 6.61 + rand() * 3.14)
    }
  }
  shoppingStreet(scene)
  for (const [x, z] of [[21, 4.35], [22, -9.83], [25, -10.4], [26, 3.95]]) {
    tree(x, -7.5, z, 8.9 + rand() * 2.34)
  }
}

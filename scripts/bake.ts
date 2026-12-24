import * as T from 'three'
import { BVHShaderGLSL as glsl, MeshBVH, MeshBVHUniformStruct, FloatVertexAttributeTexture, SAH } from 'three-mesh-bvh'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import {
  ceilingColor, ceilingLamp, ceilingPower, cells, deskLamp, deskLampAim, hall, hallColor, hallCone, hallEdge, hallGrid, hallLamps, hallPower,
  lampColor, lampPower, layers, origin, pitch, room, slabs, solar, sunDir, unitNames, units, unitSlab, type Lamp,
} from '../src/layout'
import { loadCloth } from '../src/cloth'
import { buildModel } from '../src/model'
import { skyGLSL } from './skyGLSL'

const bulbs = unitNames.flatMap(name => units[name].lamps as Lamp[])
const rays = 4096, rows = 64
const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
ctx.canvas.width = ctx.canvas.height = 8

const means = new Map<T.Texture, T.Color>()
function mean(map: T.Texture) {
  if (!means.has(map)) {
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(map.image as CanvasImageSource, 0, 0, 8, 8)
    const px = ctx.getImageData(0, 0, 8, 8).data
    const sum = new T.Color(0, 0, 0), c = new T.Color()
    for (let i = 0; i < px.length; i += 4) {
      sum.add(c.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, T.SRGBColorSpace))
    }
    means.set(map, sum.multiplyScalar(1 / 64))
  }
  return means.get(map)!
}

function geometryOf(group: T.Group) {
  group.updateWorldMatrix(true, true)
  const positions: number[] = [], albedo: number[] = [], emission: number[] = []
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), p = new T.Vector3(), q = new T.Vector3()
  group.traverse(o => {
    if (!(o instanceof T.Mesh) || !o.parent!.visible) return
    const m = o.material as T.MeshStandardMaterial
    if (m.transparent) return
    const tint = m.color.clone()
    if (m.map?.image) tint.multiply(mean(m.map))
    tint.multiplyScalar(1 - .5 * m.metalness)
    const lit = new T.Color(0, 0, 0)
    if (m.userData.soft) lit.copy(m.emissiveMap ? mean(m.emissiveMap) : m.emissive).multiplyScalar(m.emissiveIntensity)
    const pos = o.geometry.attributes.position, ix = o.geometry.index
    const n = ix?.count ?? pos.count
    for (let k = 0; k < n; k += 3) {
      a.fromBufferAttribute(pos, ix?.getX(k) ?? k).applyMatrix4(o.matrixWorld)
      b.fromBufferAttribute(pos, ix?.getX(k + 1) ?? k + 1).applyMatrix4(o.matrixWorld)
      c.fromBufferAttribute(pos, ix?.getX(k + 2) ?? k + 2).applyMatrix4(o.matrixWorld)
      if (p.subVectors(b, a).cross(q.subVectors(c, a)).lengthSq() < 4e-9) continue
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
      for (let i = 0; i < 3; i++) {
        albedo.push(tint.r, tint.g, tint.b, 1)
        emission.push(lit.r, lit.g, lit.b, m.userData.soft ?? 0)
      }
    }
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const paint = new FloatVertexAttributeTexture(), glow = new FloatVertexAttributeTexture()
  const bvh = new MeshBVHUniformStruct()
  const tree = new MeshBVH(geo, { strategy: SAH, maxLeafSize: 5 } as any)
  // BVH は index を並べ替えるので、頂点順のまま読む
  paint.updateFrom(new T.Float32BufferAttribute(albedo, 4))
  glow.updateFrom(new T.Float32BufferAttribute(emission, 4))
  bvh.updateFrom(tree)
  console.log('三角形 ' + positions.length / 9)
  return { bvh, paint, glow }
}

// 部屋ごとの格子の置き方と、その部屋の灯りの範囲
let from = 0
const place = unitNames.map(name => {
  const { grid: { x, z, pitch: across }, lamps } = units[name], first = from
  from += lamps.length
  return `if(grid.z>=${unitSlab[name]}.) { at=vec3(${x.toFixed(4)}+grid.x*${across},at.y,${z.toFixed(4)}+(grid.z-${unitSlab[name]}.)*pitch); range=ivec2(${first},${from}); }`
}).join('\n    ') + `\n    if(slab>=${hallGrid.slabs}.) {}`
const shader = /* glsl */`
  precision highp usampler2D;
  precision highp isampler2D;
  ${glsl.common_functions}
  ${glsl.bvh_struct_definitions}
  ${glsl.bvh_ray_functions}
  ${skyGLSL}
  uniform BVH sceneBVH;
  uniform sampler2D swatches, emission, directions;
  uniform vec3 solar, origin, cells, lightPos, lightColor, lightAim;
  uniform float pitch, firstRow;
  uniform int mode;
  uniform vec3 hallPos[5], hallColor;
  uniform vec2 hallCone, hallGrid;
  uniform vec3 bulbPos[${bulbs.length}], bulbColor[${bulbs.length}];
  uniform vec2 bulbCone[${bulbs.length}];
  ivec2 range;
  float seed;
  float rng() {
    seed=fract(seed*.1031+17.071);
    seed*=seed+33.33;
    seed*=seed+seed;
    return fract(seed);
  }
  vec3 skyAt(vec3 dir) {
    if(mode==0){
      vec3 sky=clamp(panoramaAt(dir),vec3(0.),vec3(3.2))*vec3(.66,.77,.95);
      return mix(vec3(.2,.175,.16),sky,smoothstep(-.09,.12,dir.y));
    }
    if(mode==1) return mix(mix(vec3(.17,.115,.07),vec3(.13,.1,.095),smoothstep(-.4,0.,dir.y)),vec3(.018,.028,.062),smoothstep(0.,.5,dir.y));
    return vec3(0.);
  }
  bool blocked(vec3 pos,vec3 dir,float reach) {
    uvec4 ids; vec3 n,uv; float side,dist;
    return bvhIntersectFirstHit(sceneBVH,pos,dir,ids,n,uv,side,dist) && dist<reach;
  }
  vec3 direct(vec3 pos,vec3 n) {
    if(mode==0){
      float c=dot(sunDir,n);
      return c>0. && !blocked(pos,sunDir,1e6) ? solar*c : vec3(0.);
    }
    if(mode==2 || mode==3){
      vec3 to=lightPos-pos;
      float d=length(to);
      to/=d;
      float c=dot(to,n);
      if(mode==3) c*=smoothstep(cos(1.02),cos(1.02*.3),dot(-to,lightAim));
      return c>0. && !blocked(pos,to,d-.03) ? lightColor*c/(d*d) : vec3(0.);
    }
    if(mode==6){
      vec3 sum=vec3(0.);
      for(int i=0;i<${bulbs.length};i++) {
        if(i<range.x || i>=range.y) continue;
        vec3 to=bulbPos[i]-pos;
        float d=length(to);
        to/=d;
        float c=dot(to,n)*smoothstep(bulbCone[i].x,bulbCone[i].y,to.y);
        if(c>0. && d<6. && !blocked(pos,to,d-.03)) sum+=bulbColor[i]*c/(d*d);
      }
      return sum;
    }
    if(mode==5){
      vec3 sum=vec3(0.);
      for(int i=0;i<5;i++) {
        vec3 to=hallPos[i]-pos;
        float d=length(to);
        to/=d;
        float c=dot(to,n)*smoothstep(hallCone.x,hallCone.y,to.y);
        if(c>0. && d<6. && !blocked(pos,to,d-.03)) sum+=hallColor*c/(d*d);
      }
      return sum;
    }
    return vec3(0.);
  }
  vec3 trace(vec3 pos,vec3 dir) {
    vec3 sum=vec3(0.), weight=vec3(1.);
    uvec4 ids=uvec4(0);
    vec3 n=vec3(0.),uv=vec3(0.);
    float side=0.,dist=0.;
    for(int bounce=0;bounce<5;bounce++) {
      if(!bvhIntersectFirstHit(sceneBVH,pos,dir,ids,n,uv,side,dist)){
        sum+=weight*skyAt(dir);
        break;
      }
      if(bounce==0 && side<0. && dist<.24) return vec3(-1.);
      pos+=dir*dist+n*.001;
      vec4 glow=texelFetch1D(emission,ids.x);
      if(mode==4 && glow.a<1.5) sum+=weight*glow.rgb;
      if(glow.a>3.5) { if(mode==6) sum+=weight*glow.rgb; }
      else if(glow.a>2.5) sum+=weight*glow.rgb*(mode==0 ? 1. : mode==1 ? .012 : 0.);
      weight*=min(texelFetch1D(swatches,ids.x).rgb,vec3(.88));
      sum+=weight*direct(pos,n)*.31830989;
      if(bounce==4) break;
      float y=rng()*2.-1., phi=rng()*6.2831853;
      vec2 xz=vec2(cos(phi),sin(phi))*sqrt(1.-y*y);
      dir=normalize(n+vec3(xz.x,y,xz.y)*.999);
    }
    return min(sum,vec3(12.));
  }
  void main() {
    float k=firstRow+floor(gl_FragCoord.y);
    vec3 grid=vec3(mod(k,cells.x),mod(floor(k/cells.x),cells.y),floor(k/(cells.x*cells.y)));
    vec3 dir=texelFetch(directions,ivec2(int(gl_FragCoord.x),0),0).xyz;
    seed=fract(sin(dot(gl_FragCoord.xy+firstRow*.37,vec2(31.3,1.24)))*689.43);
    vec3 at=origin+grid*pitch;
    float slab=grid.z-cells.z;
    range=ivec2(0);
    ${place}
    else if(slab>=0.) at=vec3(hallGrid.x+slab*pitch,at.y,hallGrid.y+grid.x*${hallGrid.pitch});
    gl_FragColor=vec4(trace(at,dir),1.);
  }`

const total = cells.x * cells.y * slabs

const owner = (slab: number) => [...unitNames].reverse().find(name => slab >= unitSlab[name])

// 建物の外に出た点は使わない
function indoors(k: number) {
  const x = origin.x + (k % cells.x) * pitch, y = origin.y + (Math.floor(k / cells.x) % cells.y) * pitch
  const slab = Math.floor(k / (cells.x * cells.y)), z = origin.z + slab * pitch
  const name = owner(slab)
  if (name) {
    const u = units[name], side = u.grid.x + (k % cells.x) * u.grid.pitch, deep = u.grid.z + (slab - unitSlab[name]) * pitch
    return side > u.x0 && side < u.x1 && y > 0 && y < u.h && deep > u.z0 && deep < u.z1
  }
  if (slab >= cells.z) {
    const across = hallGrid.x + (slab - cells.z) * pitch, along = hallGrid.z + (k % cells.x) * hallGrid.pitch
    return across > hall.x0 && across < hall.x1 && y > 0 && y < hall.h && along > hall.z0 && along < hall.z1
  }
  return x > room.x0 && y > 0 && y < room.h && z > room.z0 && z < room.z1
}

// 部屋どうしの格子は隣り合っていても混ぜない
const zone = (slab: number) => slab < cells.z ? 0 : owner(slab) ?? 1

function integrate(batch: Float32Array, first: number, dir: Float32Array, dst: Float32Array, valid: Uint8Array) {
  const sum = new Float64Array(24)
  for (let r = 0; r < rows && first + r < total; r++) {
    sum.fill(0)
    let dead = 0
    for (let s = 0; s < rays; s++) {
      const i = (r * rays + s) * 4
      if (batch[i] < 0) {
        dead++
        continue
      }
      for (let axis = 0; axis < 3; axis++) {
        const d = dir[s * 4 + axis], w = Math.abs(d)
        const k = (axis * 2 + (d < 0 ? 1 : 0)) * 4
        for (let j = 0; j < 3; j++) sum[k + j] += w * batch[i + j]
        sum[k + 3] += w
      }
    }
    valid[first + r] = dead < rays * .25 && indoors(first + r) ? 1 : 0
    for (let lobe = 0; lobe < 6; lobe++) {
      for (let j = 0; j < 3; j++) dst[((first + r) * 6 + lobe) * 3 + j] = sum[lobe * 4 + 3] > 1 ? sum[lobe * 4 + j] / sum[lobe * 4 + 3] : 0
    }
  }
}

// 壁や家具に埋まった点は、隣の有効な点から補う
function dilate(data: Float32Array, valid: Uint8Array) {
  const state = valid.slice()
  for (let pass = 0; pass < 6; pass++) {
    const next = state.slice()
    for (let k = 0; k < total; k++) {
      if (state[k]) continue
      const x = k % cells.x, y = Math.floor(k / cells.x) % cells.y, z = Math.floor(k / (cells.x * cells.y))
      const sum = new Float64Array(18)
      let n = 0
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const a = x + dx, b = y + dy, c = z + dz
        if (a < 0 || b < 0 || c < 0 || a >= cells.x || b >= cells.y || c >= slabs || zone(c) !== zone(z)) continue
        const q = a + cells.x * (b + cells.y * c)
        if (!state[q]) continue
        for (let i = 0; i < 18; i++) sum[i] += data[q * 18 + i]
        n++
      }
      if (!n) continue
      for (let i = 0; i < 18; i++) data[k * 18 + i] = sum[i] / n
      next[k] = 1
    }
    state.set(next)
  }
}

// 有効な隣どうしだけで平均し、壁の向こうとは混ぜない
function smooth(data: Float32Array, valid: Uint8Array) {
  const step = [1, cells.x, cells.x * cells.y], size = [cells.x, cells.y, slabs]
  for (let axis = 0; axis < 3; axis++) {
    const src = data.slice()
    for (let k = 0; k < total; k++) {
      if (!valid[k]) continue
      const c = Math.floor(k / step[axis]) % size[axis]
      const split = (d: number) => axis === 2 && zone(c) !== zone(c + d)
      const a = c > 0 && valid[k - step[axis]] && !split(-1) ? k - step[axis] : k
      const b = c < size[axis] - 1 && valid[k + step[axis]] && !split(1) ? k + step[axis] : k
      for (let i = 0; i < 18; i++) data[k * 18 + i] = src[k * 18 + i] * .5 + (src[a * 18 + i] + src[b * 18 + i]) * .25
    }
  }
}

async function bake() {
  const renderer = new T.WebGLRenderer()
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    throw new Error([gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].join(' '))
  }
  const sky = await new HDRLoader().loadAsync('/texture-sources/qwantani_sunrise_puresky.hdr')
  sky.wrapS = T.RepeatWrapping
  const blank = document.createElement('canvas')
  blank.width = blank.height = 8
  const c = blank.getContext('2d')!
  c.fillStyle = '#b98f78'
  c.fillRect(0, 0, 8, 8)
  const display = new T.CanvasTexture(blank)
  await loadCloth('/cloth.bin')
  const { group, hall: corridor, bath: washroom, units: flats } = buildModel(display)
  flats.atelier.art.forEach((g, i) => g.visible = !i)
  group.add(corridor.group, washroom.group, ...Object.values(flats).map(f => f.group))
  // 灯串は細かすぎて光線が当たらないので、同じ光量の帯で代用する
  const strip = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffa64d, emissiveIntensity: 2.6 })
  strip.userData.soft = 1
  const band = new T.Mesh(new T.PlaneGeometry(2.25, .05), strip)
  band.position.set(-.22, 2.04, -2.22)
  group.add(band)
  const { bvh, paint, glow } = geometryOf(group)
  const dir = new Float32Array(rays * 4)
  for (let i = 0; i < rays; i++) {
    const az = i * 2.39996323, y = 1 - (i + .5) * 2 / rays, r = Math.sqrt(1 - y * y)
    dir.set([Math.cos(az) * r, y, Math.sin(az) * r, 0], i * 4)
  }
  const directions = new T.DataTexture(dir, rays, 1, T.RGBAFormat, T.FloatType)
  directions.needsUpdate = true
  const uniforms = {
    sceneBVH: { value: bvh }, swatches: { value: paint }, emission: { value: glow }, sunDir: { value: sunDir },
    solar: { value: new T.Vector3(...solar) }, panorama: { value: sky }, origin: { value: origin }, cells: { value: cells },
    pitch: { value: pitch }, directions: { value: directions }, firstRow: { value: 0 }, mode: { value: 0 },
    lightPos: { value: new T.Vector3() }, lightColor: { value: new T.Color() },
    lightAim: { value: deskLampAim.clone().sub(deskLamp).normalize() },
    hallPos: { value: hallLamps }, hallColor: { value: new T.Color(hallColor).multiplyScalar(hallPower) },
    bulbPos: { value: bulbs.map(b => b.at) }, bulbColor: { value: bulbs.map(b => new T.Color(b.color).multiplyScalar(b.power)) },
    bulbCone: { value: bulbs.map(b => b.cone ? new T.Vector2(Math.cos(b.cone), Math.cos(b.cone * (1 - b.edge!))) : new T.Vector2(-3, -2)) },
    hallCone: { value: new T.Vector2(Math.cos(hallCone), Math.cos(hallCone * (1 - hallEdge))) }, hallGrid: { value: new T.Vector2(hallGrid.x, hallGrid.z) },
  }
  const quad = new FullScreenQuad(new T.ShaderMaterial({
    uniforms, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: shader,
  }))
  const rt = new T.WebGLRenderTarget(rays, rows, { type: T.FloatType, depthBuffer: false })
  const buf = new Float32Array(rows * rays * 4)
  const out = new Uint16Array(total * 18 * layers.length)
  renderer.setRenderTarget(rt)
  for (let mode = 0; mode < layers.length; mode++) {
    uniforms.mode.value = mode
    uniforms.lightPos.value.copy(mode === 2 ? ceilingLamp : deskLamp)
    uniforms.lightColor.value.set(mode === 2 ? ceilingColor : lampColor).multiplyScalar(mode === 2 ? ceilingPower : lampPower)
    const data = new Float32Array(total * 18), valid = new Uint8Array(total)
    // 戸を閉めた部屋に届くのは、窓の光と自分の灯りだけ
    const shared = cells.x * cells.y * (cells.z + hallGrid.slabs)
    for (let i = mode === 6 ? shared : 0; i < (mode > 1 && mode < 6 ? shared : total); i += rows) {
      uniforms.firstRow.value = i
      quad.render(renderer)
      await renderer.readRenderTargetPixelsAsync(rt, 0, 0, rays, rows, buf)
      integrate(buf, i, dir, data, valid)
    }
    smooth(data, valid)
    dilate(data, valid)
    // 実行時のテクスチャは X 方向に 6 面を並べる
    let sum = 0
    for (let k = 0; k < total; k++) {
      const x = k % cells.x, row = (k - x) * 6
      for (let lobe = 0; lobe < 6; lobe++) for (let j = 0; j < 3; j++) {
        const v = data[(k * 6 + lobe) * 3 + j]
        if (!Number.isFinite(v)) throw Error('无效光照值')
        sum += v
        out[(mode * total * 6 + row + lobe * cells.x + x) * 3 + j] = T.DataUtils.toHalfFloat(v)
      }
    }
    console.log(layers[mode], '平均', (sum / total / 18).toFixed(4), '有效探针', valid.reduce((a, b) => a + b, 0), '/', total)
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([out.buffer]))
  a.download = 'light.bin'
  a.click()
}
bake().catch(e => { throw e })

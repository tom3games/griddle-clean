// 破片と食材（DebrisSystem）。InstancedMesh＋簡易物理。刃に押されて前に集まり、排出口から落ちて回収される。
import * as THREE from 'three'
import { iceBlock } from './forms.js?v=4'
import { PW, PD } from './dirt.js?v=4'

export const SLOT = 0.46   // 排出口の半幅（m）。+Z 縁の中央と +X 縁の中央に開いている
const SLOTS = ['chipA', 'chipB', 'noodle', 'cabbage', 'meat', 'ice', 'noodleB', 'noodleC', 'leafB']

function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

// 破断面を共有する二重の輪郭。反った上面と飴色の縁、炭化した裏面
function chipGeo(seed, sides) {
  const pos=[], colors=[], indices=[], uv=[]
  for (let ring=0; ring<4; ring++) for (let i=0; i<sides; i++) {
    const t=i*6.283185/sides, edge=ring===1 || ring===2
    const radius=(edge ? 1 : .44)*(.57+.56*hash(seed+i*3))
    const x=radius*Math.cos(t), z=radius*Math.sin(t)
    const curl=(seed===1 ? 1.15 : .68)*x*x + .21*Math.sin(z*5+seed)
    const y=curl+(ring<2 ? .23+.35*hash(seed+i*9) : -.45)
    pos.push(x,y,z)
    uv.push(.47+.084*x,.34+.084*z)
    const k=.34+hash(seed+i*5+ring)*.75
    if (ring===1) colors.push(k*2.5,k*1.29,k*.67)
    else colors.push(k,k*.87,k*.77)
    const a=ring*sides+i,b=ring*sides+(i+1)%sides
    if (ring<3) indices.push(a,b,a+sides,b,b+sides,a+sides)
    if(i>0 && i<sides-1 && (ring===0 || ring===3)) {
      if (ring===0) indices.push(0,b,a)
      else indices.push(3*sides,a,b)
    }
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  const flat=g.toNonIndexed()
  flat.computeVertexNormals()
  return flat
}

function noodleGeo(seed) {
  // 波打つだけでなく途中で折り返し、重なる所を持ち上げる
  const shapes=[
    [[-.96,-.3],[-.63,-.48],[-.28,.03],[-.5,.38],[-.72,.1],[-.3,-.12],[.04,.26],[.38,.2],[.52,-.26],[.94,-.08]],
    [[-.84,.42],[-.7,-.14],[-.4,-.26],[-.15,.24],[.19,.36],[.31,-.15],[.72,-.42],[.89,-.13],[.61,.1]],
    [[-.86,-.21],[-.69,.17],[-.49,.07],[-.28,-.32],[.24,-.19],[.49,.31],[.12,.42],[.04,.04],[.42,-.12],[.9,.18]]
  ]
  const path = new THREE.CatmullRomCurve3(shapes[seed].map(([x,z],i)=>new THREE.Vector3(x,.08*hash(i+seed)+(i===5 || i===7 ? .27 : 0),z)))
  const rings=36, sides=7, g=new THREE.TubeGeometry(path,rings,1,sides,false)
  const p=g.attributes.position, color=new THREE.BufferAttribute(new Float32Array(p.count*3),3)
  for (let i=0;i<=rings;i++) {
    const center=path.getPointAt(i/rings)
    const rad=(.117+.037*hash(i+seed))*(i===0 || i===rings ? .55 : 1)
    for (let j=0;j<=sides;j++) {
      const k=i*(sides+1)+j, ny=p.getY(k)-center.y
      p.setXYZ(k,center.x+(p.getX(k)-center.x)*rad,center.y+ny*rad*.89,center.z+(p.getZ(k)-center.z)*rad)
      const char=THREE.MathUtils.smoothstep(Math.sin(i*.59+seed*9)+.9*hash(i+seed)+.26*ny,.77,1.65)
      const k0=(.74+.28*ny+.21*hash(i*9+j%sides))*(1-.92*char)
      color.setXYZ(k,k0,k0*(.93-.35*char),k0*.65)
    }
  }
  g.setAttribute('color',color)
  return g
}

function cabbageGeo(seed) {
  const g = new THREE.BoxGeometry(2,.075,2,12,1,10), p=g.attributes.position
  const color = new THREE.BufferAttribute(new Float32Array(p.count*3),3)
  for (let i=0;i<p.count;i++) {
    const u=p.getX(i), v=p.getZ(i), edge=Math.max(Math.abs(u),Math.abs(v))
    const jitter=hash(Math.round(u*6)+Math.round(v*5)*13+seed)
    const rib=Math.exp(-v*v*64)
    const fold=.15*Math.sin(7*u+v*3+seed)+.13*Math.sin(v*7-u*4)
    const z=v*(.76-.26*u*u+.22*jitter)+.14*Math.cos(4*u+seed)
    p.setXYZ(i,u*(1.04-.16*v*v)+.13*jitter,.12+fold+.39*v*v+.13*rib+p.getY(i)+.15*edge*jitter,z)
    const burnt=THREE.MathUtils.smoothstep(edge+.36*jitter,.89,1.37)
    const vein=.17*Math.max(0,Math.cos(16*u+Math.abs(v)*6))+rib*.69
    const c=(1-.91*burnt)*(.69+.37*jitter)
    color.setXYZ(i,c*(.94+vein+.42*burnt),c*(.94+.37*vein-.61*burnt),c*(.46+vein))
  }
  g.setAttribute('color',color)
  g.computeVertexNormals()
  return g
}
function blobGeo(seed, detail, jit) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const k = 1 + (hash(seed + Math.round(p.getX(i) * 7) * 3 + Math.round(p.getY(i) * 7) * 5 + Math.round(p.getZ(i) * 7) * 11) - 0.5) * jit; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k) }
  g.computeVertexNormals(); return g
}

export class Debris {
  constructor(scene, cap = 900, crust = null, surface = null) {
    this.surface = surface
    this.uid = 0; this.cap = cap; this.items = []; this.pool = []; this.onCollect = null
    this.collected = [0, 0, 0, 0, 0]; this.spawned = [0, 0, 0, 0, 0]
    const ice=iceBlock()
    const chip=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.37,flatShading:true,bumpMap:crust,bumpScale:.83})
    const noodle=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.29})
    const leaf=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.41,side:THREE.DoubleSide})
    const meat=new THREE.MeshStandardMaterial({roughness:.43})
    const geos=[chipGeo(1,11),chipGeo(9,9),noodleGeo(0),cabbageGeo(3),blobGeo(5,1,.35),ice.g,noodleGeo(1),noodleGeo(2),cabbageGeo(7)]
    const mm=[chip,chip,noodle,leaf,meat,ice.mat,noodle,noodle,leaf]
    this.counts = new Uint16Array(geos.length)
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2),new THREE.ShaderMaterial({
      transparent:true, depthWrite:false,
      vertexShader:`varying vec2 st; void main(){st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 st; void main(){gl_FragColor=vec4(.024,.009,.004,.65*pow(max(0.,1.-dot(st,st)),2.));}`
    }), cap)
    this.shade.frustumCulled=false
    this.shade.count=0
    this.shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.shade.renderOrder=-1
    scene.add(this.shade)
    this.meshes = SLOTS.map((n, i) => { const m = new THREE.InstancedMesh(geos[i], mm[i], i === 5 ? 40 : i < 2 ? cap : 80); m.count = 0; m.frustumCulled = false; m.castShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m })
    this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._m = new THREE.Matrix4(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Color()
    this.grid = new Map()
    // 盤上のセルの入れ物は再利用。配列の順序は従来の衝突処理と同じ
    for(let x=-15;x<=15;x++) for(let z=-12;z<=12;z++) this.grid.set(x*4099+z,[])
    this.usedCells = new Array(cap)
    this.usedCount = 0
    for (let i=0; i<cap; i++) this.pool.push({})
  }
  get alive() { let n = 0; for (const it of this.items) if (it.fall <= 0) n++; return n }
  clear() { for (const it of this.items) this.pool.push(it); this.items.length = 0; this.collected.fill(0); this.spawned.fill(0) }

  // kind: 0 焦げの破片 1 麺 2 キャベツ 3 肉 4 氷
  spawn(kind, x, z, size, o = {}) {
    if (this.items.length >= this.cap) return null
    const it = this.pool.pop() || {}
    const v = o.variant ?? (Math.random() < 0.5 ? 0 : 1)
    it.kind = kind; it.slot = kind === 0 ? v : kind + 1; it.x = x; it.z = z; it.vx = o.vx || 0; it.vz = o.vz || 0; it.rot = o.rot ?? Math.random() * 6.283; it.vr = o.vr || 0
    it.r = size; it.fall = 0; it.y = 0; it.melt = 0; it.falling = false; it.dead = false; it.id = ++this.uid; it.wetness = 0
    it.tx = (Math.random() - 0.5) * 0.12; it.tz = (Math.random() - 0.5) * 0.12
    it.asp = 0.62 + Math.random() * 0.38
    const th = kind === 0 ? 0.004 + 0.009 * (o.thick ?? 0.6) : kind === 1 ? size * 0.75 : kind === 2 ? size * 0.2 : kind === 3 ? size * 0.55 : size * 1.0
    it.th = th
    if (kind===1) it.slot = it.id%3===0 ? 2 : 5+it.id%3
    if (kind===2 && v) it.slot = 8
    it.roll = 0
    it.peel = kind===0 ? 1 : 0
    const c = this._c
    if (kind === 0) { const g = 0.013 + Math.random() * 0.045; c.setRGB(g * 1.34, g * .87, g * .66) }
    else if (kind === 1) { const t = Math.random(); c.setRGB(0.76 - t * 0.38, 0.39 - t * 0.24, 0.13 - t * 0.09) }
    else if (kind === 2) { const t = Math.random(); c.setRGB(0.42 + t * 0.23, 0.56 + t * 0.11, 0.17 + t * 0.09) }
    else if (kind === 3) { const t = Math.random(); c.setRGB(0.3 - t * 0.1, 0.1, 0.05) }
    else c.setRGB(1, 1, 1)
    it.cr = c.r; it.cg = c.g; it.cb = c.b
    it.damp = kind === 0 ? 6.5 : kind === 1 ? 11 : kind === 2 ? 10 : kind === 3 ? 9 : 1.1
    it.stick = kind >= 1 && kind <= 3 ? (o.stuck ? 1 : 0) : 0
    this.items.push(it); this.spawned[kind]++
    return it
  }

  step(dt, blades, onPush) {
    dt = Math.min(dt, 1 / 30)
    const items = this.items, n = items.length
    let pushed = 0
    // 刃に押される
    for (const b of blades) {
      if (!b.active) continue
      const nx = -b.hz, nz = b.hx
      const D = Math.max(0, (b.x - b.px) * b.hx + (b.z - b.pz) * b.hz)
      for (let i = 0; i < n; i++) {
        const it = items[i]; if (it.fall > 0 || (b.skip && b.skip[it.kind])) continue
        const rx = it.x - b.x, rz = it.z - b.z, a = rx * b.hx + rz * b.hz, u = rx * nx + rz * nz, r = it.r * (it.kind === 1 ? 0.55 : 0.9)
        if (Math.abs(u) > b.hw + r * 0.5) continue
        if (a < -D - r * 0.6 - 0.004 || a > r + 0.008) continue
        if (it.stick > 0) { it.stick -= dt * 3 * (0.4 + b.speed); if (it.stick > 0) continue }
        // 刃の前へ出す
        const tgt = r + 0.004, dA = tgt - a
        if (dA > 0 || a > -D) { it.x += b.hx * Math.max(0, dA); it.z += b.hz * Math.max(0, dA) }
        const sp = Math.max(b.speed, 0.01), pv = Math.max(0, it.vx * b.hx + it.vz * b.hz)
        const want = sp * 1.0
        if (want > pv) { it.vx += b.hx * (want - pv); it.vz += b.hz * (want - pv) }
        // 刃の端では横へ逃げる
        const edge = Math.abs(u) / (b.hw + r * 0.5); if (edge > 0.82) { const s = Math.sign(u) * (edge - 0.82) * 2.2 * sp; it.vx += nx * s * dt * 30; it.vz += nz * s * dt * 30 }
        it.vr += (u / Math.max(0.03, b.hw)) * sp * 1.6 * (Math.random() - 0.3)
        if (it.kind===0) it.roll = Math.min(1,it.roll + dt * sp * 13)
        pushed++
      }
    }
    // 動かす
    for (let i = 0; i < n; i++) {
      const it = items[i]
      if (it.fall > 0) { it.fall -= dt; it.x += it.vx * dt; it.z += it.vz * dt; it.y -= 1.8 * dt; it.vx *= 0.97; it.vz *= 0.97; continue }
      it.peel=Math.max(0,it.peel-dt*4.7)
      it.roll*=Math.exp(-dt*7)
      const k = Math.exp(-it.damp * dt); it.vx *= k; it.vz *= k
      it.x += it.vx * dt; it.z += it.vz * dt; it.rot += it.vr * dt; it.vr *= Math.exp(-5 * dt)
    }
    // 破片どうしの衝突（空間ハッシュ）
    const cell = 0.09, grid = this.grid
    for (let i=0; i<this.usedCount; i++) this.usedCells[i].length=0
    this.usedCount=0
    for (let i=0; i<n; i++) {
      const it=items[i]
      if (it.fall>0) continue
      const key=((it.x/cell)|0)*4099+((it.z/cell)|0)
      let a=grid.get(key)
      if (!a) { a=[]; grid.set(key,a) }
      if (!a.length) this.usedCells[this.usedCount++]=a
      a.push(it)
    }
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
      const it = items[i]; if (it.fall > 0) continue
      const cx = (it.x / cell) | 0, cz = (it.z / cell) | 0
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const a = grid.get((cx + ox) * 4099 + (cz + oz)); if (!a || !a.length) continue
        for (const jt of a) {
          if (jt.id <= it.id || jt.fall > 0) continue
          const dx = jt.x - it.x, dz = jt.z - it.z, rr = (it.r * (it.kind === 1 ? 0.5 : 0.8) + jt.r * (jt.kind === 1 ? 0.5 : 0.8)), d2 = dx * dx + dz * dz
          if (d2 >= rr * rr || d2 < 1e-9) continue
          const d = Math.sqrt(d2), pen = (rr - d), nx = dx / d, nz = dz / d
          const mi = it.r * it.r + 1e-5, mj = jt.r * jt.r + 1e-5, wi = mj / (mi + mj), wj = mi / (mi + mj)
          it.x -= nx * pen * wi; it.z -= nz * pen * wi; jt.x += nx * pen * wj; jt.z += nz * pen * wj
          const rv = (jt.vx - it.vx) * nx + (jt.vz - it.vz) * nz
          if (rv < 0) { const j = -rv * 0.55; it.vx -= nx * j * wi; it.vz -= nz * j * wi; jt.vx += nx * j * wj; jt.vz += nz * j * wj }
        }
      }
    }
    // 縁と排出口
    for (let i = 0; i < n; i++) {
      const it = items[i]; if (it.fall > 0) continue
      const r = it.r * 0.5, hx = PW / 2 - r, hz = PD / 2 - r
      const inSlotZ = Math.abs(it.x) < SLOT - r * 0.2, inSlotX = Math.abs(it.z) < SLOT - r * 0.2
      if (it.z > PD / 2 - 0.004 && inSlotZ) this._drop(it, 0, 1)
      else if (it.x > PW / 2 - 0.004 && inSlotX) this._drop(it, 1, 0)
      else {
        if (it.x > hx) { it.x = hx; if (it.vx > 0) it.vx *= -0.25 } else if (it.x < -hx) { it.x = -hx; if (it.vx < 0) it.vx *= -0.25 }
        if (it.z > hz) { it.z = hz; if (it.vz > 0) it.vz *= -0.25 } else if (it.z < -hz) { it.z = -hz; if (it.vz < 0) it.vz *= -0.25 }
      }
    }
    for (let i = n - 1; i >= 0; i--) { const it = items[i]; if (it.dead || (it.falling && it.fall <= 0)) { items[i] = items[items.length - 1]; items.pop(); this.pool.push(it) } }
    return pushed
  }
  _drop(it, dx, dz) {
    if (it.falling) return
    it.falling = true; it.fall = 0.42; it.vx = dx * 0.5 + it.vx * 0.3; it.vz = dz * 0.5 + it.vz * 0.3
    this.collected[it.kind]++
    if (this.onCollect) this.onCollect(it)
  }
  remove(it) { it.dead = true }

  sync() {
    let shadows=0
    const counts = this.counts.fill(0), q = this._q, e = this._e, m = this._m, p = this._p, s = this._s, col = this._c
    for (const it of this.items) {
      if (it.dead) continue
      const mi = it.slot, mesh = this.meshes[mi], idx = counts[mi]; if (idx >= mesh.instanceMatrix.count) continue
      counts[mi]++
      const k = it.falling ? Math.max(0.01, it.fall / 0.42) : 1
      const surface=this.surface, at=surface ? surface.at(it.x,it.z) : -1
      const base=at<0 ? 0 : surface.thick[at]*.004+surface.sauce[at]*.0008
      let y = it.y+base, sx, sy, sz
      const lift=Math.sin(it.peel*Math.PI)
      const roll=lift*.96+it.roll*(.38+.4*it.asp)
      if (it.kind === 0) { sx = it.r * k; sz = it.r * it.asp * k; sy = it.th*1.24; y += sy*.52 + it.r*(lift*.62+roll*.54) }
      else if (it.kind === 1) { sx = it.r * k; sy = it.r * .88 * k; sz = it.r * k * it.asp; y += it.r * .105 }
      else if (it.kind === 2) { sx = it.r * 1.34 * k; sy = it.r * .91 * k; sz = it.r * 1.16 * k * it.asp; y += it.r * .13 }
      else if (it.kind === 3) { sx = it.r * k; sy = it.r * 0.55 * k; sz = it.r * 0.9 * k; y += it.r * 0.5 }
      else { sx = it.r * k * 1.1; sy = it.r * k * 0.95; sz = it.r * k; y += sy * 0.5 }
      e.set(it.tx+roll*.24, it.rot, it.tz+roll, 'YXZ'); q.setFromEuler(e); p.set(it.x, y, it.z); s.set(sx, sy, sz)
      m.compose(p, q, s); mesh.setMatrixAt(idx, m)
      if (it.kind === 0 && it.wetness) col.setRGB(it.cr * 0.7, it.cg * 0.7, it.cb * 0.7); else col.setRGB(it.cr, it.cg, it.cb)
      mesh.setColorAt(idx, col)
      if (!it.falling) {
        e.set(0,it.rot,0); q.setFromEuler(e)
        s.set(sx*1.55,1,sz*(it.kind===1 ? .83 : 1.55))
        p.set(it.x+.005,surface ? .005 : .001,it.z+.006)
        this.shade.setMatrixAt(shadows++,m.compose(p,q,s))
      }
    }
    this.shade.count=shadows
    this.shade.instanceMatrix.needsUpdate=true
    for (let i = 0; i < this.meshes.length; i++) { const mesh = this.meshes[i]; mesh.count = counts[i]; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true }
  }
  // 回収されていない（盤上の）数と重み
  remaining() { let n = 0, w = 0; for (const it of this.items) { if (it.falling || it.kind === 4) continue; n++; w += it.kind === 0 ? 5 + it.r * 220 : it.kind === 1 ? 5 : 3 } return { n, w } }
}

// 破片と食材（DebrisSystem）。InstancedMesh＋簡易物理。刃に押されて前に集まり、排出口から落ちて回収される。
import * as THREE from 'three'
import { PW, PD } from './dirt.js'

export const SLOT = 0.46   // 排出口の半幅（m）。+Z 縁の中央と +X 縁の中央に開いている
const SLOTS = ['chipA', 'chipB', 'noodle', 'cabbage', 'meat', 'ice']

function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

function chipGeo(seed, sides) {
  const g = new THREE.CylinderGeometry(1, 1, 1, sides, 1), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), key = Math.round(((a + Math.PI) / (Math.PI * 2)) * sides) % sides
    const k = 0.62 + 0.55 * hash(seed + key * 3.1), r = Math.hypot(x, z)
    const edgeNoise = 1 + (hash(seed + i * 0.37) - 0.5) * 0.18
    p.setXYZ(i, x * k * edgeNoise, p.getY(i) + (p.getY(i) > 0 ? (hash(seed + i) - 0.5) * 0.35 : 0), z * k * edgeNoise)
    void r
  }
  g.computeVertexNormals(); return g
}
function noodleGeo() {
  const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * 2 - 1; pts.push(new THREE.Vector3(t, Math.sin(i * 1.3) * 0.12 + 0.0, Math.sin(i * 0.9 + 1) * 0.3 * (0.5 + t * t * 0.5))) }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.1, 7, false)
}
function blobGeo(seed, detail, jit) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const k = 1 + (hash(seed + Math.round(p.getX(i) * 7) * 3 + Math.round(p.getY(i) * 7) * 5 + Math.round(p.getZ(i) * 7) * 11) - 0.5) * jit; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k) }
  g.computeVertexNormals(); return g
}

export class Debris {
  constructor(scene, cap = 900) {
    this.uid = 0; this.cap = cap; this.items = []; this.pool = []; this.onCollect = null
    this.collected = [0, 0, 0, 0, 0]; this.spawned = [0, 0, 0, 0, 0]
    const mats = {
      chip: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.15, flatShading: true }),
      noodle: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 }),
      cabbage: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0 }),
      meat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0 }),
      ice: new THREE.MeshPhysicalMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.62, roughness: 0.06, metalness: 0, envMapIntensity: 2.2, clearcoat: 1, flatShading: true }),
    }
    const geos = [chipGeo(1, 7), chipGeo(9, 5), noodleGeo(), blobGeo(3, 1, 0.3), blobGeo(5, 1, 0.35), new THREE.BoxGeometry(1, 1, 1)]
    const mm = [mats.chip, mats.chip, mats.noodle, mats.cabbage, mats.meat, mats.ice]
    this.meshes = SLOTS.map((n, i) => { const m = new THREE.InstancedMesh(geos[i], mm[i], i === 5 ? 40 : i < 2 ? Math.ceil(cap * 0.5) : cap); m.count = 0; m.frustumCulled = false; m.castShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m })
    this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._m = new THREE.Matrix4(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Color()
    this.grid = new Map()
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
    const c = this._c
    if (kind === 0) { const g = 0.012 + Math.random() * 0.045; c.setRGB(g * 1.1, g * 0.95, g * 0.85) }
    else if (kind === 1) { const t = Math.random(); c.setRGB(0.62 - t * 0.25, 0.42 - t * 0.2, 0.2 - t * 0.1) }
    else if (kind === 2) { const t = Math.random(); c.setRGB(0.28 + t * 0.14, 0.42 + t * 0.1, 0.12 + t * 0.05) }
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
        pushed++
      }
    }
    // 動かす
    for (let i = 0; i < n; i++) {
      const it = items[i]
      if (it.fall > 0) { it.fall -= dt; it.x += it.vx * dt; it.z += it.vz * dt; it.y -= 1.8 * dt; it.vx *= 0.97; it.vz *= 0.97; continue }
      const k = Math.exp(-it.damp * dt); it.vx *= k; it.vz *= k
      it.x += it.vx * dt; it.z += it.vz * dt; it.rot += it.vr * dt; it.vr *= Math.exp(-5 * dt)
    }
    // 破片どうしの衝突（空間ハッシュ）
    const cell = 0.09, grid = this.grid; grid.clear()
    for (let i = 0; i < n; i++) { const it = items[i]; if (it.fall > 0) continue; const key = ((it.x / cell) | 0) * 4099 + ((it.z / cell) | 0); let a = grid.get(key); if (!a) { a = []; grid.set(key, a) } a.push(it) }
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
      const it = items[i]; if (it.fall > 0) continue
      const cx = (it.x / cell) | 0, cz = (it.z / cell) | 0
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const a = grid.get((cx + ox) * 4099 + (cz + oz)); if (!a) continue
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
    const counts = [0, 0, 0, 0, 0, 0], q = this._q, e = this._e, m = this._m, p = this._p, s = this._s, col = this._c
    for (const it of this.items) {
      if (it.dead) continue
      const mi = it.slot, mesh = this.meshes[mi], idx = counts[mi]; if (idx >= mesh.instanceMatrix.count) continue
      counts[mi]++
      const k = it.falling ? Math.max(0.01, it.fall / 0.42) : 1
      let y = it.y, sx, sy, sz
      if (it.kind === 0) { sx = it.r * k; sz = it.r * it.asp * k; sy = it.th; y += it.th * 0.5 }
      else if (it.kind === 1) { sx = it.r * k; sy = it.r * 0.55 * k; sz = it.r * k; y += it.r * 0.06 }
      else if (it.kind === 2) { sx = it.r * k; sy = it.r * 0.2 * k; sz = it.r * 0.8 * k; y += it.r * 0.2 }
      else if (it.kind === 3) { sx = it.r * k; sy = it.r * 0.55 * k; sz = it.r * 0.9 * k; y += it.r * 0.5 }
      else { sx = it.r * k * 1.1; sy = it.r * k * 0.95; sz = it.r * k; y += sy * 0.5 }
      e.set(it.tx, it.rot, it.tz, 'YXZ'); q.setFromEuler(e); p.set(it.x, y, it.z); s.set(sx, sy, sz)
      m.compose(p, q, s); mesh.setMatrixAt(idx, m)
      if (it.kind === 0 && it.wetness) col.setRGB(it.cr * 0.7, it.cg * 0.7, it.cb * 0.7); else col.setRGB(it.cr, it.cg, it.cb)
      mesh.setColorAt(idx, col)
    }
    for (let i = 0; i < this.meshes.length; i++) { const mesh = this.meshes[i]; mesh.count = counts[i]; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true }
  }
  // 回収されていない（盤上の）数と重み
  remaining() { let n = 0, w = 0; for (const it of this.items) { if (it.falling || it.kind === 4) continue; n++; w += it.kind === 0 ? 5 + it.r * 220 : it.kind === 1 ? 5 : 3 } return { n, w } }
}

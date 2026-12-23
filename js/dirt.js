// 汚れのデータ（DirtSystem）。鉄板表面を 2D のセルで持ち、道具ごとに別の規則で更新する。
// 焦げは「板（Voronoi の割れ目）」に分かれていて、擦るとひびが広がり、ある所で剥がれて破片になる。
export const PW = 2.4, PD = 1.8   // 鉄板の大きさ（m）。x が長辺、z が短辺

export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

class Noise {
  constructor(R) { this.g = new Float32Array(256 * 256); for (let i = 0; i < this.g.length; i++) this.g[i] = R() }
  s(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
    const g = this.g, a = xi & 255, b = (xi + 1) & 255, c = (yi & 255) << 8, d = ((yi + 1) & 255) << 8
    return (g[c | a] * (1 - u) + g[c | b] * u) * (1 - v) + (g[d | a] * (1 - u) + g[d | b] * u) * v
  }
  fbm(x, y, o = 4) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * this.s(x * f, y * f); n += a; a *= 0.5; f *= 2.03 } return s / n }
}

// 表示用のひび。剥離判定の区画とは独立に走らせ、リセット時にだけ溝の深さと傾きを焼く。
// b3 の R は深さ、GB は左右・前後の高低差、A は焦げの膨らみと油のむら。
function bakeCracks(S, W, H, seed) {
  const R = rng(seed ^ 0x72b510ef)
  const trace = (x,y,angle,length,width,depth,level) => {
    const heading=angle
    for (let i=0; i<length; i++) {
      // 既に深い割れに達した枝はそこで止める
      if (i>4 && S[(Math.floor(y)*W+Math.floor(x))*4]>210) break
      const t=i/length, taper=1-t*t
      const radius=.67+width*taper*(.65+.55*R())
      const h=depth*taper*(.73+.27*R())
      const x0=Math.max(0,Math.ceil(x-radius)), x1=Math.min(W-1,x+radius)
      const y0=Math.max(0,Math.ceil(y-radius)), y1=Math.min(H-1,y+radius)
      for (let b=y0; b<=y1; b++) for (let a=x0; a<=x1; a++) {
        const f=Math.max(0,1-((x-a)*(x-a)+(y-b)*(y-b))/(radius*radius))
        const k=(b*W+a)*4
        S[k]=Math.max(S[k],255*h*f*f)
      }
      if (level && t<.8 && R()<.075) {
        const side=(R()<.5 ? -1 : 1)*(.57+R())
        trace(x,y,angle+side,length*(.16+.38*R()),width*.48,depth*.72,level-1)
      }
      if (i%5===0) angle=.62*angle+.38*heading+(R()-.5)*1.24
      const step=angle+(R()-.5)*.84
      x+=.81*Math.cos(step)
      y+=.81*Math.sin(step)
      if (x<0 || y<0 || x>=W || y>=H) break
    }
  }
  const scale=W/480
  for (let i=0; i<305; i++) {
    const x=R()*W,y=R()*H, angle=R()*6.283, size=R()**2
    const len=(8+size*65)*scale, width=(.36+size*1.15)*scale
    const depth=.47+.51*R()
    trace(x,y,angle,len,width,depth,2)
    trace(x,y,angle+2.45+R(),len*.54,width,depth,1)
  }
  for (let y=0; y<H; y++) for (let x=0; x<W; x++) {
    const k=(y*W+x)*4
    S[k+1]=128+((S[x<W-1 ? k+4 : k]-S[x ? k-4 : k])>>1)
    S[k+2]=128+((S[y<H-1 ? k+4*W : k]-S[y ? k-4*W : k])>>1)
  }
}

// 刃の端ほど薄い膜が残り、刃の欠け（細い筋）でも少し残る。削り跡の縁をまっすぐにしないため
const _bn = new Float32Array(512); { const R = rng(99); for (let i = 0; i < 512; i++) _bn[i] = R() }
// なめらかな値ノイズ（セルごとの乱数だと寄った時に四角い点が見えるため）。周期 64
function bladeHash(i,j) { return _bn[((i & 63) * 7 + (j & 63) * 64 + (j & 63)) & 511] }
function vn(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const h = bladeHash
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v
}
function bladeEdge(u, hw, ix, iy) {
  const t = Math.abs(u) / hw, n1 = vn(ix * 0.35, iy * 0.35), n2 = vn(ix * 0.9 + 17, iy * 0.9 + 5)
  const edge = t < 0.62 ? 1 : Math.max(0.08, 1 - (t - 0.62) / 0.38 * (0.4 + 1.1 * n1))
  const nick = _bn[((u * 160 + 256) | 0) & 511] < 0.08 ? 0.35 : 1
  return edge * nick * (0.85 + 0.7 * n2)   // 平均で前と同じ量が落ちるように中は少し強め
}

export class Dirt {
  constructor(quality = 'hi') {
    this.W = quality === 'lo' ? 384 : 480
    this.H = Math.round(this.W * PD / PW); this.N = this.W * this.H; this.cs = PW / this.W
    const N = this.N
    for (const k of ['thick', 'thin', 'grease', 'sauce', 'water', 'dw', 'foam', 'soft', 'shine', 'dmgc']) this[k] = new Float32Array(N)
    this.plateId = new Int16Array(N)
    this.b0 = new Uint8Array(N * 4); this.b1 = new Uint8Array(N * 4); this.b2 = new Uint8Array(N * 4); this.b3 = new Uint8Array(N * 4)
    this.dY0 = this.H; this.dY1 = -1
    this.stamp = 0
    // 1フレームに描画する粉は5粒。結果の置き場は次の走査で再利用
    this.scrapeOut = { pops: [], crumbs: [], rub: 0, onCarbon: 0, removed: 0, crack: 0 }
    this.dustSlots = Array.from({length:5},()=>[0,0,0])
    this.touched = []
    this.removedStat = 0
  }

  mark(y0, y1) { if (y0 < this.dY0) this.dY0 = Math.max(0, y0); if (y1 > this.dY1) this.dY1 = Math.min(this.H - 1, y1) }
  markAll() { this.dY0 = 0; this.dY1 = this.H - 1 }
  cx(x) { return (x + PW / 2) / this.cs }
  cy(z) { return (z + PD / 2) / this.cs }
  at(x, z) { const ix = Math.floor(this.cx(x)), iy = Math.floor(this.cy(z)); return ix < 0 || iy < 0 || ix >= this.W || iy >= this.H ? -1 : iy * this.W + ix }

  // ---------------------------------------------------------------- 生成
  reset(seed = 1, diff = 1) {
    const R = rng(seed), noise = new Noise(R), { W, H, N, cs } = this
    this.seed = seed
    for (const k of ['thick', 'thin', 'grease', 'sauce', 'water', 'dw', 'foam', 'soft', 'shine', 'dmgc']) this[k].fill(0)
    this.removedStat = 0
    this.b2.fill(128)
    // --- 焦げの板（ひび割れの区画）
    const CX = Math.round(W / 17), CY = Math.round(H / 17), cw = W / CX, ch = H / CY
    const P = CX * CY, px = new Float32Array(P), py = new Float32Array(P)
    for (let j = 0; j < CY; j++) for (let i = 0; i < CX; i++) { const p = j * CX + i; px[p] = (i + 0.5 + (R() - 0.5) * 0.85) * cw; py[p] = (j + 0.5 + (R() - 0.5) * 0.85) * ch }
    const S = this.b3, plateId = this.plateId, cnt = new Int32Array(P + 1)
    const prand = new Float32Array(P); for (let p = 0; p < P; p++) prand[p] = R()
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i0 = Math.floor(x / cw), j0 = Math.floor(y / ch); let f1 = 1e9, id = 0
      for (let j = Math.max(0, j0 - 1); j <= Math.min(CY - 1, j0 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(CX - 1, i0 + 1); i++) {
        const p = j * CX + i, dx = x + 0.5 - px[p], dy = y + 0.5 - py[p], d = Math.sqrt(dx * dx + dy * dy)
        if (d < f1) { f1 = d; id = p }
      }
      const o = (y * W + x) * 4, k = y * W + x
      plateId[k] = id; cnt[id]++
      S[o] = 0
      S[o+3] = noise.fbm(x*.059+40,y*.059+9,4)*255
    }
    bakeCracks(S,W,H,seed)
    this.P = P; this.plateCount = cnt
    if (!this.popSlots) this.popSlots = Array.from({length:P},()=>({x:0,z:0,area:0,thick:0}))
    // CSR（板ごとのセル一覧）
    const off = new Int32Array(P + 1); for (let p = 0; p < P; p++) off[p + 1] = off[p] + cnt[p]
    const fill = new Int32Array(P), cells = new Int32Array(N)
    for (let k = 0; k < N; k++) { const p = plateId[k]; cells[off[p] + fill[p]++] = k }
    this.plateOff = off; this.plateCells = cells
    this.pdmg = new Float32Array(P); this.pdead = new Uint8Array(P); this.phard = new Float32Array(P); this.pth = new Float32Array(P)
    this.pcx = new Float32Array(P); this.pcy = new Float32Array(P)
    this.pHit = new Int16Array(P); this.pStamp = new Int32Array(P)
    // --- 汚れの配置
    const { thick, thin, grease, sauce } = this
    let thickCells = 0
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x, nx = x / W, ny = y / H
      const edge = Math.min(x, W - 1 - x, y, H - 1 - y)
      const f = noise.fbm(x * 0.017 + seed, y * 0.017, 4), f2 = noise.fbm(x * 0.05 + 7, y * 0.05 + seed, 3)
      const hot = Math.exp(-((nx - 0.56) ** 2 / 0.1 + (ny - 0.48) ** 2 / 0.13))
      const rimFade = sstep(4, 12, edge)
      const c = sstep(0.5, 0.64, f * 0.62 + hot * 0.5 * diff + 0.05) * rimFade
      const pid = plateId[k]
      if (c > 0.15) { thick[k] = clamp(c * (0.55 + 0.45 * ((pid * 2654435761 >>> 0) / 4294967296)) * (0.9 + 0.2 * f2) * (0.8 + 0.4 * hot), 0, 1); if (thick[k] > 0.12) thickCells++ }
      thin[k] = clamp((0.5 + 0.55 * sstep(0.3, 0.7, f2) + 0.5 * hot) * (0.6 + 0.4 * sstep(0, 8, edge)), 0, 1)
      grease[k] = clamp(0.28 + 0.4 * noise.fbm(x * 0.03 + 3, y * 0.03, 3) + 0.55 * sstep(16, 1, edge), 0, 1)
      this.shine[k] = 0
    }
    // 厚い焦げの下は薄い焦げが必ずある。板の厚さ・硬さ
    for (let k = 0; k < N; k++) if (thick[k] > 0.12) thin[k] = Math.max(thin[k], 0.6)
    for (let p = 0; p < P; p++) {
      this.phard[p] = 0.8 + 0.9 * prand[p]; let sx = 0, sy = 0, st = 0, sn = 0
      for (let q = off[p]; q < off[p + 1]; q++) { const k = cells[q]; sx += k % W; sy += (k / W) | 0; if (thick[k] > 0.12) { st += thick[k]; sn++ } }
      const n = Math.max(1, off[p + 1] - off[p]); this.pcx[p] = sx / n; this.pcy[p] = sy / n; this.pth[p] = sn ? st / sn : 0
      if (sn < 30) { this.pdead[p] = 1 }   // 焦げが少ない板は剥がれる対象にしない（細かい焦げは研磨で落とす）
    }
    for (let p = 0; p < P; p++) if (this.pdead[p]) { for (let q = off[p]; q < off[p + 1]; q++) { const k = cells[q]; if (thick[k] > 0) { thin[k] = Math.max(thin[k], Math.min(1, thick[k] * 1.2)); thick[k] = 0 } } }
    this.thickCoverage = thickCells / N
    // ソースの飛び散り
    const nsp = Math.round(11 * diff)
    for (let s = 0; s < nsp; s++) {
      const cx0 = (0.08 + R() * 0.84) * W, cy0 = (0.1 + R() * 0.8) * H, r = (0.04 + R() * 0.1) / cs, amt = 0.5 + R() * 0.45
      const x0 = Math.max(0, Math.floor(cx0 - r * 1.4)), x1 = Math.min(W - 1, Math.ceil(cx0 + r * 1.4)), y0 = Math.max(0, Math.floor(cy0 - r * 1.4)), y1 = Math.min(H - 1, Math.ceil(cy0 + r * 1.4))
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - cx0, y - cy0) / r + (noise.fbm(x * 0.09, y * 0.09 + s * 13, 3) - 0.5) * 0.9
        const v = sstep(1, 0.45, d) * amt; if (v > this.sauce[y * W + x]) this.sauce[y * W + x] = v
      }
    }
    // 食材の置き場所（Debris が受け取る）
    this.foodSpec = []
    const add = (kind, n, r0, r1) => { for (let i = 0; i < n; i++) this.foodSpec.push({ kind, x: (R() * 0.84 - 0.42) * PW * 0.95 - 0.05, z: (R() * 0.76 - 0.38) * PD, size: r0 + R() * (r1 - r0), rot: R() * 6.283 }) }
    add(1, 40, 0.05, 0.085); add(2, 22, 0.022, 0.04); add(3, 16, 0.02, 0.03)
    this.markAll(); this.computeBaseline()
  }

  // ---------------------------------------------------------------- 清掃率
  cellDirt(k) {
    const d = this.thick[k] * 1.4 + this.thin[k] * 0.9 + this.grease[k] * 0.5 + this.sauce[k] * 0.8 +
      0.3 * Math.min(this.water[k], 1) + 0.5 * Math.min(this.foam[k], 1) + 0.4 * Math.min(this.dw[k], 1)
    return Math.min(d, 1.6) + 0.12 * (1 - this.shine[k])
  }
  computeBaseline() { this.S0 = this.sumDirt(2).sum }
  sumDirt(step = 2) {
    const { W, H } = this; let sum = 0; const bw = 24, bx = Math.ceil(W / bw), by = Math.ceil(H / bw)
    if (!this.blk || this.blk.length !== bx * by) { this.blk = new Float32Array(bx * by); this.blkN = new Float32Array(bx * by); this.bx = bx; this.by = by }
    this.blk.fill(0); this.blkN.fill(0)
    let thickSum = 0, wet = 0, foam = 0
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
      const k = y * W + x, d = this.cellDirt(k); sum += d
      const b = ((y / bw) | 0) * bx + ((x / bw) | 0); this.blk[b] += d; this.blkN[b]++
      thickSum += this.thick[k]; wet += Math.min(this.water[k], 1); foam += Math.min(this.foam[k], 1)
    }
    return { sum, thickSum, wet, foam }
  }
  // 戻り値: progress 0..1、目立つ汚れの区画数
  progress(debrisWeight = 0) {
    const s = this.sumDirt(2); const pr = clamp(1 - (s.sum + debrisWeight) / this.S0, 0, 1)
    let dirty = 0; this.dirtyBlocks = []
    for (let b = 0; b < this.blk.length; b++) { const m = this.blk[b] / Math.max(1, this.blkN[b]); if (m > 0.2) { dirty++; this.dirtyBlocks.push(b) } }
    return { pr, dirty, wet: s.wet, foam: s.foam }
  }

  // ---------------------------------------------------------------- 道具の刃を動かす走査
  // (x0,z0)→(x1,z1) へ刃が進む。刃は進行方向(hx,hz)に垂直で、半幅 hw。cb(k, u, w, ix, iy)
  sweep(x0, z0, x1, z1, hx, hz, hw, cb, thick = 1) {
    const cs = this.cs, dist = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(dist / (cs * 0.6))), step = dist / n
    const nxv = -hz, nzv = hx, ns = Math.max(2, Math.ceil(4 * hw / cs)), W = this.W, H = this.H, w = step / (cs * 1.5 * thick) * 0.5
    let ymin = 1e9, ymax = -1e9
    for (let s = 1; s <= n; s++) {
      const t = s / n, cx = x0 + (x1 - x0) * t, cz = z0 + (z1 - z0) * t
      for (let k = 0; k < ns; k++) {
        const u = -hw + (k + 0.5) * 2 * hw / ns, px = cx + nxv * u, pz = cz + nzv * u
        const ix = Math.floor((px + PW / 2) / cs), iy = Math.floor((pz + PD / 2) / cs)
        if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue
        if (iy < ymin) ymin = iy; if (iy > ymax) ymax = iy
        cb(iy * W + ix, u, w, ix, iy)
      }
    }
    if (ymax >= ymin) this.mark(ymin, ymax)
    return step * n
  }

  // スクレーパー／ヘラ。o: 道具ごとの強さ。戻り値 {pops:[], crumbs:[], rub, onCarbon, removed}
  scrape(x0, z0, x1, z1, hx, hz, hw, o) {
    const out = this.scrapeOut
    out.pops.length = out.crumbs.length = out.crack = this.touched.length = 0
    const { thick, thin, grease, sauce, soft, plateId, pdmg, pdead, phard, pth, pHit, pStamp, W } = this
    const stampId = ++this.stamp, touched = this.touched
    let nCarbon = 0, nCells = 0, removed = 0
    const dist = this.sweep(x0, z0, x1, z1, hx, hz, hw, (k, u, w, ix, iy) => {
      // 描画専用。刃の欠けが残す筋を横方向のベクトルとして空き2成分へ保存
      const groove = (_bn[Math.floor(u * 260) & 511] - .5) * 250
      this.b2[k*4+2] = 128 - hz * groove
      this.b2[k*4+3] = 128 + hx * groove
      nCells++
      const p = plateId[k]
      if (thick[k] > 0.12 && !pdead[p]) {
        nCarbon++
        if (pStamp[p] !== stampId) { pStamp[p] = stampId; pHit[p] = 0; touched.push(p) }
        pHit[p]++
        if (o.direct) { const dec = Math.min(thick[k], o.direct * w); thick[k] -= dec; removed += dec; if (dec > 0.004 && Math.random() < 0.03 * o.dust) this.addDust(ix,iy,0.5) }
        if (pdmg[p] > 0.3 && o.erode) {
          const dec = Math.min(thick[k], 0.5 * (pdmg[p] - 0.3) * w * o.erode); thick[k] -= dec; removed += dec
          if (dec > 0.002 && Math.random() < 0.02 * o.dust) this.addDust(ix,iy,0.5 + Math.random())
        }
      }
      if (thin[k] > 0) { const dec = Math.min(thin[k], o.thin * w * (1 - 0.35 * soft[k]) * bladeEdge(u, hw, ix, iy)); thin[k] -= dec; removed += dec * 0.4; if (dec > 0.01 && Math.random() < 0.01 * o.dust) this.addDust(ix,iy,0.3) }
      if (grease[k] > 0) grease[k] = Math.max(0, grease[k] - o.grease * w)
      if (sauce[k] > 0) sauce[k] = Math.max(0, sauce[k] - o.sauce * w)
    }, o.thickness || 1)
    // 板ごとのダメージ（ひび→剥離）
    const eff = o.speed < 0.12 ? 0.25 : o.speed < 0.4 ? 0.25 + (o.speed - 0.12) * 2.7 : o.speed > 2.4 ? Math.max(0.55, 1 - (o.speed - 2.4) * 0.2) : 1
    for (const p of touched) {
      const share = Math.min(1, pHit[p] / 8)
      const cxk = Math.round(this.pcy[p]) * W + Math.round(this.pcx[p])
      const hard = phard[p] * (0.55 + 0.45 * pth[p]) * (1 - 0.5 * Math.min(1, soft[cxk]))
      const before = pdmg[p]
      pdmg[p] += dist * o.K * eff * share * o.power / hard
      if (Math.floor(pdmg[p] * 6) !== Math.floor(before * 6)) { this.paintDmg(p); out.crack = (out.crack || 0) + 1 }
      if (pdmg[p] >= 1) out.pops.push(this.pop(p))
    }
    out.rub = nCells ? Math.min(1, dist * 40) : 0; out.onCarbon = nCells ? nCarbon / nCells : 0; out.removed = removed
    this.removedStat += removed
    return out
  }
  addDust(ix,iy,strength) {
    const cr=this.scrapeOut.crumbs, slot=this.dustSlots[cr.length]
    if (!slot) return
    slot[0]=(ix+.5)*this.cs-PW/2
    slot[1]=(iy+.5)*this.cs-PD/2
    slot[2]=strength
    cr.push(slot)
  }
  paintDmg(p) { const d = Math.min(1, this.pdmg[p]), { plateCells, plateOff, dmgc } = this; for (let q = plateOff[p]; q < plateOff[p + 1]; q++) dmgc[plateCells[q]] = d; const y = Math.round(this.pcy[p]); this.mark(y - 20, y + 20) }
  pop(p) {
    const { plateCells, plateOff, thick, thin, grease, dmgc } = this; let st = 0, n = 0
    for (let q = plateOff[p]; q < plateOff[p + 1]; q++) {
      const k = plateCells[q]; if (thick[k] > 0.04) { st += thick[k]; n++; thick[k] = 0; thin[k] = Math.max(thin[k], 0.55); grease[k] = Math.max(grease[k], 0.35) }
      dmgc[k] = 0
    }
    this.pdead[p] = 1; this.pdmg[p] = 1
    const y = Math.round(this.pcy[p]); this.mark(y - 20, y + 20)
    const slot=this.popSlots[p]
    slot.x=this.pcx[p]*this.cs-PW/2
    slot.z=this.pcy[p]*this.cs-PD/2
    slot.area=n*this.cs*this.cs
    slot.thick=n ? st/n : .5
    return slot
  }

  // ---------------------------------------------------------------- テクスチャへ詰める
  pack() {
    const y0 = this.dY0, y1 = this.dY1; if (y1 < y0) return false
    const { W, thick, thin, grease, sauce, water, dw, foam, soft, shine, dmgc, b0, b1, b2 } = this
    for (let k = y0 * W, e = (y1 + 1) * W; k < e; k++) {
      const o = k << 2
      b0[o] = clamp(thick[k] * 255, 0, 255); b0[o + 1] = clamp(thin[k] * 255, 0, 255); b0[o + 2] = clamp(grease[k] * 255, 0, 255); b0[o + 3] = clamp(sauce[k] * 255, 0, 255)
      b1[o] = clamp(water[k] * 80, 0, 255); b1[o + 1] = clamp(foam[k] * 255, 0, 255); b1[o + 2] = clamp(soft[k] * 255, 0, 255); b1[o + 3] = clamp(dw[k] * 80, 0, 255)
      b2[o] = clamp(dmgc[k] * 255, 0, 255); b2[o + 1] = clamp(shine[k] * 255, 0, 255)
    }
    this.dY0 = this.H; this.dY1 = -1
    return true
  }
}

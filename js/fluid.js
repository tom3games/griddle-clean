// 水・汚水・泡・温度（LiquidSystem / TemperatureSystem）。2Dグリッドの水分マップを、使う所だけ（区画ごと）進める。
import { PW, PD } from './dirt.js?v=4'
import { SLOT } from './debris.js?v=4'
const clamp = (v, a, b) => v < a ? a : v > b ? b : v
const BS = 16

export class Fluid {
  constructor(dirt) {
    this.d = dirt; const { W, H } = dirt
    this.bx = Math.ceil(W / BS); this.by = Math.ceil(H / BS); this.act = new Int16Array(this.bx * this.by)
    this.TW = 48; this.TH = 36; this.temp = new Float32Array(this.TW * this.TH)
    this.drained = 0; this.flip = 0; this.steamAcc = 0
    this.reset()
  }
  reset() { this.temp.fill(0.62); this.act.fill(0); this.drained = 0 }
  wake(ix, iy, r = 0) { const x0 = Math.max(0, ((ix - r) / BS) | 0), x1 = Math.min(this.bx - 1, ((ix + r) / BS) | 0), y0 = Math.max(0, ((iy - r) / BS) | 0), y1 = Math.min(this.by - 1, ((iy + r) / BS) | 0); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.act[y * this.bx + x] = 60 }

  // ---- 温度
  tIdx(x, z) { const tx = clamp(((x + PW / 2) / PW * this.TW) | 0, 0, this.TW - 1), tz = clamp(((z + PD / 2) / PD * this.TH) | 0, 0, this.TH - 1); return tz * this.TW + tx }
  getTemp(x, z) { return this.temp[this.tIdx(x, z)] }
  cool(x, z, a) { const i = this.tIdx(x, z); this.temp[i] = Math.max(0.12, this.temp[i] - a) }

  // ---- 注ぐ（水・洗剤）。amt は 1 秒あたりの量ではなく、この呼び出し1回の量
  pour(x, z, amt, rad, kind = 'water') {
    const d = this.d, cs = d.cs, cx = d.cx(x), cy = d.cy(z), r = rad / cs, W = d.W, H = d.H
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r))
    for (let y = y0; y <= y1; y++) for (let xx = x0; xx <= x1; xx++) {
      const q = Math.hypot(xx - cx, y - cy) / r; if (q >= 1) continue
      const f = (1 - q * q) * amt, k = y * W + xx
      if (kind === 'water') d.water[k] += f
      else { d.foam[k] = Math.min(1.3, d.foam[k] + f * 0.9); d.water[k] += f * 0.25 }
    }
    d.mark(y0, y1); this.wake(cx, cy, r + 6)
  }

  // ---- 毎フレーム
  step(dt) {
    const d = this.d, { W, H, water, dw, foam, soft, grease, sauce, thick, thin, cs } = d
    this.flip ^= 1
    const bx = this.bx, act = this.act
    let wetMax = 0
    for (let by = 0; by < this.by; by++) for (let bxi = 0; bxi < bx; bxi++) {
      const bi = by * bx + bxi; if (act[bi] <= 0) continue
      act[bi]--
      const x0 = bxi * BS, x1 = Math.min(W, x0 + BS), y0 = by * BS, y1 = Math.min(H, y0 + BS)
      let any = false
      for (let y = y0; y < y1; y++) {
        const xs = this.flip ? x0 : x1 - 1, xe = this.flip ? x1 : x0 - 1, xd = this.flip ? 1 : -1
        for (let x = xs; x !== xe; x += xd) {
          const k = y * W + x; let w = water[k], f = foam[k]
          if (w < 0.0005 && f < 0.002) continue
          any = true
          // 流れる（薄い膜より多い分だけ）。手前（+z）へ少し寄る
          const ex = w - 0.14
          if (ex > 0) {
            if (x > 0) this._flow(k, k - 1, ex, 0, dt, bi); if (x < W - 1) this._flow(k, k + 1, ex, 0, dt, bi)
            if (y > 0) this._flow(k, k - W, ex, -0.05, dt, bi); if (y < H - 1) this._flow(k, k + W, ex, 0.12, dt, bi)
          }
          w = water[k]
          // 蒸発（温度が高いほど）
          const tp = this.temp[(((y / H) * this.TH) | 0) * this.TW + (((x / W) * this.TW) | 0)]
          if (w > 0) { const lose = Math.min(w, dt * (0.012 + 0.07 * tp) * (w > 0.5 ? 0.5 : 1)); if (w > 0.002) { const r = (w - lose) / w; water[k] = w - lose; dw[k] *= (1 - (1 - r) * 0.6); if (dw[k] > 0.001) sauce[k] = Math.min(1, sauce[k] + dw[k] * (1 - r) * 0.02) } else { water[k] = 0 } w = water[k] }
          if (w > 0.06) {
            const ww = Math.min(1, w)
            soft[k] = Math.min(1, soft[k] + dt * 0.1 * ww * (0.5 + tp))
            if (sauce[k] > 0) { const s = Math.min(sauce[k], dt * 0.22 * ww); sauce[k] -= s; dw[k] += s * 0.9 }
            if (grease[k] > 0) { const g = Math.min(grease[k], dt * 0.02 * ww); grease[k] -= g; dw[k] += g * 0.5 }
            if (f > 0.01) { const r = Math.min(f, dt * 0.35 * ww); foam[k] -= r; dw[k] += r * 0.2; f = foam[k] }
          }
          if (f > 0.01) {
            // 洗剤は油とソースを浮かせるが、完全には消さない（残りは擦る・拭く）
            if (grease[k] > 0.35) grease[k] = Math.max(0.35, grease[k] - dt * 0.3 * Math.min(1, f))
            if (sauce[k] > 0.25) sauce[k] = Math.max(0.25, sauce[k] - dt * 0.2 * Math.min(1, f))
            if (thick[k] > 0 || thin[k] > 0) soft[k] = Math.min(0.7, soft[k] + dt * 0.12 * Math.min(1, f))
            foam[k] = Math.max(0, foam[k] - dt * 0.004)
          }
          if (w > wetMax) wetMax = w
        }
      }
      if (any) { act[bi] = Math.max(act[bi], 2); d.mark(y0, y1 - 1) }
    }
    // 乾いたところはふやけが戻る
    // 排出口（手前の縁と右の縁の中央）
    const sw = Math.ceil(SLOT / cs), cxm = W / 2 | 0, cym = H / 2 | 0
    for (let i = 0; i < 4; i++) {
      for (let x = cxm - sw; x < cxm + sw; x++) { const k = (H - 1 - i) * W + x; this._drain(k, dt) }
      for (let y = cym - sw; y < cym + sw; y++) { const k = y * W + (W - 1 - i); this._drain(k, dt) }
    }
    // 温度は少しずつ戻る
    for (let i = 0; i < this.temp.length; i++) this.temp[i] += (0.58 - this.temp[i]) * dt * 0.012
    return wetMax
  }
  _drain(k, dt) {
    const d = this.d, w = d.water[k]; if (w <= 0) return
    const t = Math.min(w, dt * 20 * (0.3 + w)); d.water[k] -= t; this.drained += t * (1 - 0.0); d.dw[k] = Math.max(0, d.dw[k] - d.dw[k] * (t / w)); d.foam[k] = Math.max(0, d.foam[k] - dt * 3)
    this.wake(k % d.W, (k / d.W) | 0, 1)
  }
  _flow(k, n, ex, bias, dt, bi) {
    const d = this.d, w = d.water[k], diff = w - d.water[n] + bias; if (diff <= 0.04) return
    const f = Math.min(ex * 0.22, diff * 0.22); if (f <= 0) return
    const ratio = f / Math.max(w, 1e-4), dm = d.dw[k] * ratio, fm = d.foam[k] * ratio * 0.5
    d.water[k] -= f; d.water[n] += f; d.dw[k] -= dm; d.dw[n] += dm; d.foam[k] -= fm; d.foam[n] += fm
    const nb = ((((n / d.W) | 0) / BS) | 0) * this.bx + (((n % d.W) / BS) | 0); if (this.act[nb] < 20) this.act[nb] = 20
    d.mark(((n / d.W) | 0) - 1, ((n / d.W) | 0) + 1)
  }

  // ---- 水切りヘラ。液体を刃の前へ集めて運ぶ。戻り値は前にたまっている量
  squeegee(x0, z0, x1, z1, hx, hz, hw) {
    const d = this.d, { W, water, dw, foam } = d; let moved = 0, wetCells = 0
    const ax = hx, az = hz
    d.sweep(x0, z0, x1, z1, hx, hz, hw, (k, u, w, ix, iy) => {
      const wt = water[k], f0 = foam[k]
      if (wt < 0.01 && f0 < 0.02) return
      wetCells++
      const take = wt * 0.78, dtk = dw[k] * 0.78, ftk = f0 * 0.5
      water[k] -= take; dw[k] -= dtk; foam[k] -= ftk
      moved += take
      // 前の3マスにためる
      for (let j = 1; j <= 3; j++) {
        const px = ix + Math.round(ax * (1 + j * 1.0)), py = iy + Math.round(az * (1 + j * 1.0)); if (px < 0 || py < 0 || px >= W || py >= d.H) continue
        const kk = py * W + px, fr = j === 1 ? 0.4 : j === 2 ? 0.35 : 0.25
        water[kk] += take * fr; dw[kk] += dtk * fr; foam[kk] += ftk * fr
      }
    }, 1)
    const cx = d.cx(x1), cy = d.cy(z1); this.wake(cx, cy, hw / d.cs + 8)
    return { moved, wetCells }
  }

  // ---- 布。水・汚水・泡を吸い、油を拭き、乾いた所に光沢を戻す。cloth.load で吸える量が減る
  wipe(x0, z0, x1, z1, hx, hz, hw, cloth) {
    const d = this.d, { water, dw, foam, grease, sauce, thick, thin, shine, soft } = d
    let absorbed = 0, polished = 0, dirtTaken = 0
    const cap = Math.max(0.12, 1 - cloth.load)
    d.sweep(x0, z0, x1, z1, hx, hz, hw, (k, u, w) => {
      const wt = water[k]
      if (wt > 0.004 || foam[k] > 0.01) {
        const f = Math.min(1, 0.55 * cap + 0.12), a = wt * f; absorbed += a + foam[k] * f * 0.3
        const dd = dw[k] * f; dirtTaken += dd + a * 0.05
        water[k] -= a; dw[k] -= dd; foam[k] = Math.max(0, foam[k] - foam[k] * f * 0.8 * w * 3)
      }
      if (grease[k] > 0) { const g = Math.min(grease[k], 0.16 * w * cap * (1 + (wt > 0.03 ? 0.5 : 0))); grease[k] -= g; dirtTaken += g * 0.05 }
      if (sauce[k] > 0) { const s = Math.min(sauce[k], 0.1 * w * cap); sauce[k] -= s; dirtTaken += s * 0.05 }
      // 乾いてきれいな所はピカッと光る
      if (water[k] < 0.05 && foam[k] < 0.06 && thick[k] < 0.05 && thin[k] < 0.12 && grease[k] < 0.22 && sauce[k] < 0.12 && shine[k] < 1) { const s = Math.min(1 - shine[k], 0.9 * w * (0.5 + 0.5 * cap) * 1.6); shine[k] += s; polished += s }
    }, 1)
    cloth.load = Math.min(1, cloth.load + absorbed * 0.00004 + dirtTaken * 0.0006)
    return { absorbed, polished, dirtTaken }
  }

  // ---- パッド：泡をつくりながら油とソースと薄い焦げを落とす
  scrub(x0, z0, x1, z1, hx, hz, hw) {
    const d = this.d, { water, dw, foam, grease, sauce, thin, soft } = d; let got = 0, foamed = 0
    d.sweep(x0, z0, x1, z1, hx, hz, hw, (k, u, w) => {
      const wet = water[k] > 0.05 || foam[k] > 0.05, boost = 1 + 2.4 * Math.min(1, foam[k] + water[k] * 0.4)
      if (grease[k] > 0) { const g = Math.min(grease[k], 0.5 * w * boost); grease[k] -= g; got += g; if (wet) dw[k] += g * 0.7 }
      if (sauce[k] > 0) { const s = Math.min(sauce[k], 0.55 * w * boost); sauce[k] -= s; got += s; if (wet) dw[k] += s * 0.8 }
      if (thin[k] > 0) { const t = Math.min(thin[k], 0.5 * w * (0.7 + 0.5 * soft[k] + 0.5 * Math.min(1, foam[k]))); thin[k] -= t; got += t }
      if (foam[k] > 0.04) { foam[k] = Math.min(1.3, foam[k] + 0.14 * w * 3); foamed += 0.14 * w }
    }, 1)
    return { got, foamed }
  }
}

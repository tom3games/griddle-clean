import '../mute-auto.mjs'   // ブラウザでは音を出さない。音は OfflineAudioContext に溜めて後から書き出す
// X 用の縦動画（1080x1920・30fps）。node promo/film.mjs   （環境変数 SEED=7 TAG=v1 DRY=1 MAXF=300 など）
// 真っ黒な鉄板を削る（等速）→ 見える早送りで道具を替える → 氷のジュッ → 布で磨く（等速）→ 鏡のような鉄板 → 完了 → 結果（前後スライダー）→ 題名
// 字幕は結果の予告1つ。ゲーム本体のファイルは変えない（撮影用の差し込みはこの台本の中だけ）
// 音: ゲームの Aud が使う AudioContext を OfflineAudioContext に差し替え、仮想時間で鳴らして書き出す（録音素材＋粒の合成音そのまま）
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve, open, Recorder, inspect, stills, FPS } from '../../_shared/promo-film.mjs'
import { TAP_HAND_INIT } from '../../_shared/tap-hand.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const ROOT = new URL('..', import.meta.url).pathname
const SEED = +(process.env.SEED || 7)
const TAG = process.env.TAG || 'v1'
const CAPTION = process.env.CAPTION || '真っ黒に焦げた鉄板を<br>ピカピカにした結果'
const MAXF = +(process.env.MAXF || 30 * 80)
const DUR_A = 80
const TMP = process.env.FRAMES || join(tmpdir(), 'gc-frames-' + TAG); mkdirSync(TMP, { recursive: true })
const OUT_DIR = join(ROOT, 'promo/out'); mkdirSync(OUT_DIR, { recursive: true })
const OUT = join(OUT_DIR, `griddle-clean-x-${TAG}.mp4`)

// ---- 道筋（ゲームの座標。x が画面の縦（+が手前）、z が画面の横（+が左））
const Z = (a, b, s) => { const r = []; for (let z = a; z <= b + 1e-6; z += s) r.push(+z.toFixed(3)); return r }
const steps = []
const tap = tool => steps.push({ k: 'tap', tool })
const lanes = (tool, zs, spd, mult, xa = -1.17, xb = 1.17) => zs.forEach((z, i) => steps.push({ k: 'lane', tool, pts: i % 2 ? [[xb, z], [xa, z]] : [[xa, z], [xb, z]], spd, mult }))
const funnel = (tool, zs, spd, mult, end = 0.1) => zs.forEach(z => steps.push({ k: 'lane', tool, pts: [[-1.1, z], [0.6, z * 0.35], [1.3, z * end]], spd, mult }))
steps.push({ k: 'wait', n: 4 })
lanes('scraper', [0.05, -0.15, 0.25], 1.7, 1)            // 等速: 削る手触り
lanes('scraper', Z(-0.84, 0.84, 0.2), 1.7, 10); lanes('scraper', Z(-0.74, 0.74, 0.2), 1.7, 10)
tap('spatula'); funnel('spatula', Z(-0.85, 0.85, 0.28), 1.4, 10)
tap('squeegee'); funnel('squeegee', Z(-0.8, 0.8, 0.3), 1.4, 10)
for (const z of [-0.85, 0.85]) for (const x0 of [-0.3, 0.1, 0.5]) steps.push({ k: 'lane', tool: 'squeegee', pts: [[x0, z], [1.3, z * 0.2]], spd: 1.4, mult: 10 })
for (const z of [-0.8, 0.8]) steps.push({ k: 'lane', tool: 'squeegee', pts: [[1.1, z], [1.1, z * 0.3], [1.3, 0]], spd: 1.4, mult: 10 })
funnel('squeegee', Z(-0.8, 0.8, 0.3), 1.4, 10, 0)
tap('water'); lanes('water', Z(-0.84, 0.84, 0.2), 1.8, 10)
tap('ice'); lanes('ice', [-0.05, 0.2], 0.9, 1, -0.7, 0.7); lanes('ice', Z(-0.84, 0.84, 0.2), 0.9, 10)
tap('cleaner'); lanes('cleaner', Z(-0.84, 0.84, 0.16), 1.8, 10)
tap('scraper'); lanes('scraper', Z(-0.84, 0.84, 0.2), 1.7, 10); lanes('scraper', Z(-0.74, 0.74, 0.2), 1.7, 10)
tap('pad'); lanes('pad', Z(-0.84, 0.84, 0.12), 1.8, 12); lanes('pad', Z(-0.78, 0.78, 0.12), 1.8, 12)
tap('squeegee'); lanes('squeegee', Z(-0.8, 0.8, 0.4), 1.6, 5)
tap('cloth'); lanes('cloth', [0.1, -0.12, 0.34], 1.7, 1); lanes('cloth', Z(-0.84, 0.84, 0.16), 1.8, 10)

const srv = await serve(ROOT, {})
const { b, p, errs } = await open({ chromium, port: srv.port, path: `/?lang=ja&seed=${SEED}`, ready: '__gcReady' })
await p.context().addInitScript(TAP_HAND_INIT)
await p.context().addInitScript(DUR => {
  try { localStorage.setItem('gc_tutdone', 'true') } catch (e) {}
  const OAC = window.OfflineAudioContext
  const M = function () {
    const c = new OAC(2, 48000 * DUR, 48000)
    c.__silent = c.destination   // mute.mjs の無音箱を通さない
    Object.defineProperty(c, 'currentTime', { get: () => (window.__film ? window.__film.t() : 0) })
    c.resume = () => Promise.resolve(); c.suspend = () => Promise.resolve()
    window.__off = c; return c
  }
  M.prototype = OAC.prototype; M.__muted = true
  window.AudioContext = M; window.webkitAudioContext = M
}, DUR_A)
await p.reload(); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 }); await p.waitForTimeout(1500)
await p.evaluate(([cap, steps]) => {
  const F = window.__film
  const st = document.createElement('style')
  st.textContent = `#hint{display:none!important}
  #__cap{position:fixed;left:0;right:0;top:352px;z-index:60;text-align:center;font:900 27px/1.35 var(--min);color:#f4e9d6;letter-spacing:.06em;-webkit-text-stroke:6px #0b0c10;paint-order:stroke fill;pointer-events:none;white-space:nowrap;transition:opacity .3s}
  #__end{position:fixed;inset:0;z-index:70;background:radial-gradient(120% 70% at 50% 40%,#2a170d 0%,#0a0b10 70%);display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;pointer-events:none;text-align:center}
  #__end .eye{display:inline-block;font:900 12px var(--got);letter-spacing:.34em;color:#2a1608;background:linear-gradient(#ffc56a,#ff9a3c);padding:5px 12px 5px 16px;border-radius:3px;margin-bottom:14px;box-shadow:0 2px 0 rgba(0,0,0,.4)}
  #__end h1{font:800 46px/1.12 var(--min);letter-spacing:.02em;color:#fbf1dd;text-shadow:0 2px 0 #7a2c10,0 0 26px rgba(0,0,0,.65)}
  #__end h1 b{display:block;color:#ff9a3c}
  #__end p{margin-top:26px;font:700 16px var(--got);letter-spacing:.14em;color:#f4e9d6}
  #__end p i{display:block;font-style:normal;margin-top:8px;font-size:12px;opacity:.7;letter-spacing:.08em}`
  document.head.appendChild(st)
  F.on()
  const capEl = document.createElement('div'); capEl.id = '__cap'; capEl.innerHTML = cap; document.body.appendChild(capEl)
  const end = document.createElement('div'); end.id = '__end'; end.innerHTML = '<div class="eye">焼きそば屋台</div><h1>鉄板掃除<b>シミュレーター</b></h1><p>tom3games.com<i>ブラウザで無料</i></p>'; document.body.appendChild(end)
  const $ = id => document.getElementById(id), G = gc.G, A = gc.Aud
  const center = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }
  const tapEl = el => { if (!el) return; const c = center(el); __hand.tap(c.x, c.y); el.click() }
  const S = { ph: 'title', k: 0, si: 0, d: 0, mult: 1, log: [], marks: [], pressed: false, ff: [] }
  F.S = S
  const note = s => { S.log.push([+F.t().toFixed(2), s]) }
  const cur = () => steps[S.si]
  const setLane = () => { const s = cur(); S.pts = s.pts; S.d = 0; S.seg = 0; S.segd = 0; const [x, z] = s.pts[0]; G.hover = true; G.tgt.x = G.pos.x = G.last.x = x; G.tgt.z = G.pos.z = G.last.z = z; gc.select(s.tool); G.pressed = true; gc.press() }
  // 1コマの間に mult 回ぶん進める。最後の1回だけは rAF の update に任せる
  const advance = dt => {
    const s = cur(); let rem = s.spd * dt
    while (rem > 0 && S.seg < S.pts.length - 1) {
      const a = S.pts[S.seg], bb = S.pts[S.seg + 1], L = Math.hypot(bb[0] - a[0], bb[1] - a[1]), left = L - S.segd
      const m = Math.min(rem, left); S.segd += m; rem -= m
      const u = S.segd / L; G.tgt.x = a[0] + (bb[0] - a[0]) * u; G.tgt.z = a[1] + (bb[1] - a[1]) * u
      if (S.segd >= L - 1e-9) { S.seg++; S.segd = 0 }
    }
    return S.seg >= S.pts.length - 1 && rem > 0 || (S.seg >= S.pts.length - 1)
  }
  let phase = 'lane'
  F.tick = () => {
    const f = F.f; A.grainLive = 0
    const cap = $('__cap')
    if (S.ph === 'title') {
      if (f === 40) tapEl($('bStart'))
      if (f === 41) { S.ph = 'play'; note('start'); cap.style.top = '56px'; cap.style.opacity = '1' }
      return false
    }
    if (S.ph === 'play') {
      S.k++
      if (S.capOff == null && F.t() - (S.t0 ?? (S.t0 = F.t())) > 6.5) { S.capOff = 1; cap.style.opacity = '0' }
      const s = cur()
      if (!s) { S.ph = 'hold'; S.k = 0; G.pressed = false; G.hover = false; __hand.hide(); note('hold'); return false }
      if (s.k === 'wait') { if (--s.n <= 0) S.si++; return false }
      if (s.k === 'tap') {
        if (!s.t) { s.t = 1; G.pressed = false; G.hover = false; __hand.hide(); tapEl(document.querySelector(`#tools button[data-t="${s.tool}"]`)); note('tool ' + s.tool) }
        else if (++s.t > 9) S.si++
        return false
      }
      if (!S.laneOn) { setLane(); S.laneOn = 1; S.rel = 0 }
      const n = s.mult, ffm = n > 1
      let done = false
      for (let i = 0; i < n; i++) {
        const last = i === n - 1
        if (!last) A.paused = true
        done = advance(1 / 30)
        if (!last) gc.update(1 / 30)
        if (done && !last) break
      }
      A.paused = false
      if (ffm) S.ff.push(f)
      const sc = gc.screen(G.tgt.x, G.tgt.z); __hand.move(sc.x, sc.y + 52)
      if (done) { S.laneOn = 0; G.pressed = false; S.si++; if (steps[S.si] && steps[S.si].k === 'lane' && steps[S.si].tool === s.tool) { /* 次の筋へすぐ */ } }
      return false
    }
    if (S.ph === 'hold') {
      S.k++
      if (S.k === 30) { tapEl($('bDone')); note('done') }
      if (S.k > 41 && !$('result').hidden && !S.rs) { S.rs = S.k; note('result'); __hand.hide(); $('baR').value = 0; $('baR').oninput({ target: $('baR') }) }
      if (S.rs) {
        const e = S.k - S.rs
        if (e > 14 && e <= 14 + 48) { const v = Math.round((e - 14) / 48 * 100); $('baR').value = v; $('baR').oninput({ target: $('baR') }) }
        if (e === 80) { S.endAt = f; const el = $('__end'); el.style.opacity = '1'; note('end') }
        if (S.endAt != null && f - S.endAt > 58) return true
      }
      return false
    }
    return false
  }
}, [CAPTION, steps])
const rec = new Recorder(p, TMP)
const t0 = Date.now()
await rec.run(F => F.tick(), { max: MAXF })
const info = await p.evaluate(() => ({ lay: (() => { const d = gc.dirt, a = { thick: 0, thin: 0, grease: 0, sauce: 0, water: 0, foam: 0, dw: 0, shine: 0 }, n = d.N; for (let k = 0; k < n; k += 3) for (const q in a) a[q] += Math.min(1, d[q][k]); for (const q in a) a[q] = +(a[q] / (n / 3)).toFixed(3); return a })(), S: window.__film.S, prog: gc.G.prog, mode: gc.G.mode, pops: gc.G.popCount, rem: gc.debris.remaining().n, fps: gc.G.fps, played: gc.Aud.played }))
console.log(JSON.stringify({ sec: rec.sec, errs: errs.slice(0, 5), prog: info.prog, lay: info.lay, mode: info.mode, pops: info.pops, rem: info.rem, played: info.played, log: info.S.log, took: ((Date.now() - t0) / 1000) | 0 }))
if (process.env.DRY) { await b.close(); srv.close(); process.exit(0) }
// 音を書き出す（OfflineAudioContext を最後に走らせる）
const b64 = await p.evaluate(async () => {
  const buf = await window.__off.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length
  const i16 = new Int16Array(n * 2); for (let i = 0; i < n; i++) { i16[i * 2] = Math.max(-32768, Math.min(32767, L[i] * 16000)); i16[i * 2 + 1] = Math.max(-32768, Math.min(32767, R[i] * 16000)) }
  const u8 = new Uint8Array(i16.buffer); let s = ''; const CH = 0x8000
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH))
  return btoa(s)
})
await b.close(); srv.close()
const pcm = Buffer.from(b64, 'base64'), hdr = Buffer.alloc(44)
hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcm.length, 4); hdr.write('WAVE', 8); hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22)
hdr.writeUInt32LE(48000, 24); hdr.writeUInt32LE(48000 * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(pcm.length, 40)
const wavRaw = join(TMP, 'raw.wav'); writeFileSync(wavRaw, Buffer.concat([hdr, pcm]))
writeFileSync(join(TMP, 'info.json'), JSON.stringify({ log: info.S.log, ff: info.S.ff.length, sec: rec.sec }))
console.log('wav', wavRaw)

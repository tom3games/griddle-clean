// 見た目の前後比較。同じ seed・同じ操作で撮る。 TAG=before node cmp.mjs → shots/cmp/<TAG>-*.png
// GPU=1 で実GPU（Metal）、無ければ SwiftShader
import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const ROOT = import.meta.dirname; mkdirSync(ROOT + '/shots/cmp', { recursive: true })
const PORT = +(process.env.VPORT || 8855), TAG = process.env.TAG || 'x'
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const gl = process.env.GPU ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, ...gl] })
const sizes = (process.env.SIZES || 'pc,sp').split(',')
const out = {}
for (const sz of sizes) {
  const [W, H, touch] = sz === 'pc' ? [1470, 695, false] : [390, 844, true]
  const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: touch }); await muteContext(ctx)
  const p = await ctx.newPage(); const errs = []
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)) })
  await p.goto(`http://localhost:${PORT}/?seed=7&lang=ja`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
  await p.waitForTimeout(600)
  await p.screenshot({ path: `shots/cmp/${TAG}-${sz}-title.png` })
  await p.click('#bStart'); await p.waitForTimeout(700)
  await p.evaluate(() => { const h = document.querySelector('#hint'); if (h) h.hidden = true; gc.G.tut = false })
  await p.screenshot({ path: `shots/cmp/${TAG}-${sz}-0start.png` })
  // 最初の3秒: 真ん中の厚い焦げを手前へ3往復（実マウス）
  const drag = async (x0, z0, x1, z1, n = 12) => { const a = await p.evaluate(([x, z]) => gc.screen(x, z), [x0, z0]), b = await p.evaluate(([x, z]) => gc.screen(x, z), [x1, z1]); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= n; i++) await p.mouse.move(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n); await p.mouse.up() }
  const t0 = Date.now(); let k = 0
  for (const x of [0.05, 0.2, 0.35, 0.12, 0.27]) { await drag(x, -0.35, x, 0.35); await drag(x + 0.05, 0.35, x + 0.05, -0.35); if (k++ % 2 === 1) await p.screenshot({ path: `shots/cmp/${TAG}-${sz}-1scrape${k}.png` }) }
  await p.waitForTimeout(250)
  await p.screenshot({ path: `shots/cmp/${TAG}-${sz}-2scraped.png` })
  // 半分きれい: 左半分を汚れゼロ（削っただけ）、その中の左端の帯を布で磨いた状態に
  await p.evaluate(() => { const d = gc.dirt; for (let y = 0; y < d.H; y++) for (let x = 0; x < d.W * 0.5; x++) { const k = y * d.W + x; d.thick[k] = d.thin[k] = d.grease[k] = d.sauce[k] = d.water[k] = d.dw[k] = d.foam[k] = 0; d.dmgc[k] = 0; d.shine[k] = x < d.W * 0.22 ? 1 : 0 } d.markAll(); gc.debris.clear && gc.debris.clear() })
  await p.waitForTimeout(400)
  await p.screenshot({ path: `shots/cmp/${TAG}-${sz}-3half.png` })
  await p.waitForTimeout(1500)
  out[sz] = await p.evaluate(() => ({ fps: +gc.G.fps.toFixed(1), pops: gc.G.popCount, prog: +gc.G.prog.toFixed(3), dpr: gc.renderer.getPixelRatio(), gl: (() => { const g = gc.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?' })() }))
  out[sz].ms = Date.now() - t0; out[sz].errs = errs.slice(0, 5)
  await ctx.close()
}
console.log(JSON.stringify(out, null, 1))
await browser.close(); server.kill()

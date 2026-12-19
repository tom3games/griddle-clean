// 光の切り分け: 半分きれいの状態で、環境だけ／直接光だけを撮る
import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8856, ROOT = import.meta.dirname
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const W = +(process.env.W || 1470), H = +(process.env.H || 695)
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: W < 700 }); await muteContext(ctx)
const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message))
await p.goto(`http://localhost:${PORT}/?seed=7&lang=ja`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
await p.click('#bStart'); await p.waitForTimeout(600)
if (process.env.STATE === 'scrape') {
  await p.evaluate(() => { const h = document.querySelector('#hint'); if (h) h.hidden = true; gc.G.tut = false })
  const drag = async (x0, z0, x1, z1, n = 12) => { const a = await p.evaluate(([x, z]) => gc.screen(x, z), [x0, z0]), b = await p.evaluate(([x, z]) => gc.screen(x, z), [x1, z1]); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= n; i++) await p.mouse.move(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n); await p.mouse.up() }
  for (const x of [0.05, 0.2, 0.35, 0.12, 0.27]) { await drag(x, -0.35, x, 0.35); await drag(x + 0.05, 0.35, x + 0.05, -0.35) }
} else await p.evaluate(() => { const h = document.querySelector('#hint'); if (h) h.hidden = true; gc.G.tut = false; const d = gc.dirt; for (let y = 0; y < d.H; y++) for (let x = 0; x < d.W * 0.5; x++) { const k = y * d.W + x; d.thick[k] = d.thin[k] = d.grease[k] = d.sauce[k] = 0; d.shine[k] = x < d.W * 0.22 ? 1 : 0 } d.markAll() })
await p.waitForTimeout(300)
const v = (process.env.V || 'all').split(',')
for (const name of v) {
  await p.evaluate(n => { const s = gc.scene; s.traverse(o => { if (o.isLight) o.visible = n === 'all' || n === 'direct' || (n === o.type) }); s.environmentIntensity = n === 'all' || n === 'env' ? 1 : 0 }, name)
  await p.waitForTimeout(300); await p.screenshot({ path: `shots/cmp/dbg-${name}.png`, clip: { x: 300, y: 60, width: 900, height: 520 } })
}
await browser.close(); server.kill()

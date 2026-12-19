// 寄りの画面（ヘアライン・縁）と、水と氷の蒸気を撮る
import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8859, ROOT = import.meta.dirname, TAG = process.env.TAG || 'z'
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1470, height: 695 } }); await muteContext(ctx)
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message))
await p.goto(`http://localhost:${PORT}/?seed=7&lang=ja`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
await p.click('#bStart'); await p.waitForTimeout(600)
await p.evaluate(() => { const h = document.querySelector('#hint'); if (h) h.hidden = true; gc.G.tut = false })
const drag = async (x0, z0, x1, z1, n = 12) => { const a = await p.evaluate(([x, z]) => gc.screen(x, z), [x0, z0]), b = await p.evaluate(([x, z]) => gc.screen(x, z), [x1, z1]); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= n; i++) await p.mouse.move(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n); await p.mouse.up() }
for (const x of [0.05, 0.2, 0.35, 0.12, 0.27]) { await drag(x, -0.35, x, 0.35); await drag(x + 0.05, 0.35, x + 0.05, -0.35) }
await p.evaluate(() => { gc.G.zoom = 0.4; gc.G.panX = 0.2; gc.G.panZ = 0 }); await p.waitForTimeout(500)
await p.screenshot({ path: `shots/cmp/${TAG}-zoom.png` })
await p.evaluate(() => { gc.G.zoom = 1; gc.G.panX = 0; gc.G.panZ = 0; gc.select('water') }); await p.waitForTimeout(300)
await drag(-0.6, -0.3, -0.6, 0.3, 30); await p.waitForTimeout(200)
await p.evaluate(() => gc.select('ice')); await p.waitForTimeout(200)
const a = await p.evaluate(() => gc.screen(-0.5, -0.2)); await p.mouse.move(a.x, a.y); await p.mouse.down()
for (let i = 0; i < 40; i++) { const b = await p.evaluate(([i]) => gc.screen(-0.5 + Math.sin(i * 0.3) * 0.25, -0.2 + i * 0.01), [i]); await p.mouse.move(b.x, b.y); await p.waitForTimeout(25) }
await p.screenshot({ path: `shots/cmp/${TAG}-steam.png` }); await p.mouse.up()
console.log('errs', errs); await browser.close(); server.kill()

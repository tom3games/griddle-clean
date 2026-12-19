import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8853
const server = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } }); await muteContext(ctx)
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message))
await p.goto(`http://localhost:${PORT}/?seed=7&lang=ja`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
await p.click('#bStart'); await p.waitForTimeout(600)
await p.evaluate(() => { document.querySelector('#hint').hidden = true; gc.G.tut = false; gc.G.zoom = 0.55; gc.G.panX = 0.1; gc.G.panZ = 0 })
const drag = async (x0, z0, x1, z1, n = 14) => { const a = await p.evaluate(([x, z]) => gc.screen(x, z), [x0, z0]), b = await p.evaluate(([x, z]) => gc.screen(x, z), [x1, z1]); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= n; i++) await p.mouse.move(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n); await p.mouse.up() }
await p.screenshot({ path: 'shots/p0.png' })
for (let pass = 1; pass <= 3; pass++) { for (let x = -0.15; x <= 0.3; x += 0.22) { await drag(x, -0.3, x, 0.3); await drag(x + 0.06, 0.3, x + 0.06, -0.3) } await p.waitForTimeout(150); await p.screenshot({ path: `shots/p${pass}.png` }); console.log(pass, JSON.stringify(await p.evaluate(() => ({ pops: gc.G.popCount, prog: gc.G.prog, fps: gc.G.fps })))) }
console.log('errs', errs)
await browser.close(); server.kill()

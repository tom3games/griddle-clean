import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const ROOT = import.meta.dirname; mkdirSync(ROOT + '/shots', { recursive: true })
const PORT = +(process.env.VPORT || 8851)
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const W = +(process.env.W || 390), H = +(process.env.H || 844), name = process.env.N || 'a'
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...(MUTE_LAUNCH.args || []), '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: W < 700 }); await muteContext(ctx)
const p = await ctx.newPage(); const errs = []
p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text().slice(0, 300)) })
await p.goto(`http://localhost:${PORT}/?seed=7&lang=ja`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
await p.waitForTimeout(800)
await p.screenshot({ path: `shots/${name}-title.png` })
await p.click('#bStart'); await p.waitForTimeout(800)
await p.evaluate(() => gc.manual(true))
await p.screenshot({ path: `shots/${name}-play0.png` })
// 剥がす
await p.evaluate(() => { window.drive = (pts, o = {}) => { const g = gc.G, sub = o.sub || 5, dt = o.dt || 1 / 60; for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < sub; s++) { const t = s / sub; g.hover = true; g.tgt.x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t; g.tgt.z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; if (!g.pressed) { g.pos.x = g.last.x = g.tgt.x; g.pos.z = g.last.z = g.tgt.z; g.pressed = true } gc.update(dt) } }; window.up = () => { gc.G.pressed = false; gc.update(1 / 60) } })
const script = process.env.SCRIPT
if (script) await p.evaluate(script)
await p.waitForTimeout(300); await p.screenshot({ path: `shots/${name}-play1.png` })
console.log(JSON.stringify(await p.evaluate(() => ({ fps: gc.G.fps, prog: gc.G.prog, chips: gc.debris.items.length, pops: gc.G.popCount, thickCov: gc.dirt.thickCoverage, S0: gc.dirt.S0 }))))
console.log('errs', errs.slice(0, 8))
await browser.close(); server.kill()

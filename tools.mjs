import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8854
const server = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } }); await muteContext(ctx)
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)) })
await p.goto(`http://localhost:${PORT}/?seed=7&lang=ja`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
await p.click('#bStart'); await p.waitForTimeout(600)
await p.evaluate(() => {
  gc.manual(true); document.querySelector('#hint').hidden = true; gc.G.tut = false; gc.G.zoom = 0.55; gc.G.panX = 0.1; gc.G.panZ = 0
  window.drive = (pts, o = {}) => { const g = gc.G, sub = o.sub || 5, dt = o.dt || 1 / 60; for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < sub; s++) { const t = s / sub; g.hover = true; g.tgt.x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t; g.tgt.z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; if (!g.pressed) { g.pos.x = g.last.x = g.tgt.x; g.pos.z = g.last.z = g.tgt.z; g.pressed = true; gc.G._wasP = true } gc.update(dt) } }
  window.up = () => { gc.G.pressed = false; gc.update(1 / 60) }
  window.still = n => { for (let i = 0; i < n; i++) gc.update(1 / 60) }
})
const shot = async n => { await p.evaluate(() => gc.feed(gc.G.pos.x, gc.G.pos.z, false)); await p.waitForTimeout(80); await p.screenshot({ path: `shots/t-${n}.png` }); console.log(n, JSON.stringify(await p.evaluate(() => ({ prog: +gc.G.prog.toFixed(3), pops: gc.G.popCount, fps: +gc.G.fps.toFixed(1), items: gc.debris.items.length, steam: gc.steam.liveCount, drained: +gc.fluid.drained.toFixed(1) })))) }
const run = async s => p.evaluate(s)
// 1. ひびの途中
await run(`gc.select('scraper'); drive([[0.05,-0.3],[0.05,0.0]],{sub:8}); up()`); await shot('1crack')
await run(`drive([[0.05,0.0],[0.05,0.3]],{sub:8}); up()`)
// 2. 水
await run(`gc.select('water'); drive([[0.0,-0.3],[0.0,0.3]],{sub:20}); still(40); up()`); await shot('2water')
// 3. 氷
await run(`gc.select('ice'); drive([[0.2,-0.3],[0.2,0.3]],{sub:30}); up(); still(30)`); await shot('3ice')
// 4. 洗剤
await run(`gc.select('cleaner'); drive([[-0.1,-0.3],[-0.1,0.3]],{sub:20}); still(30); up()`); await shot('4cleaner')
// 5. パッド
await run(`gc.select('pad'); for (let i=0;i<4;i++) drive([[-0.2,-0.3],[-0.2,0.3],[-0.12,-0.3],[-0.12,0.3]],{sub:10}); up()`); await shot('5pad')
// 6. 水切り
await run(`gc.select('squeegee'); drive([[0.35,-0.5],[0.35,0.9]],{sub:30}); up()`); await shot('6squeegee')
// 7. 布
await run(`gc.select('cloth'); for (let i=0;i<3;i++) drive([[-0.3,-0.4],[-0.3,0.5],[-0.15,-0.4],[-0.15,0.5]],{sub:10}); up()`); await shot('7cloth')
console.log('cloth', await p.evaluate(() => gc.G.cloth.load)); console.log('errs', errs)
await browser.close(); server.kill()

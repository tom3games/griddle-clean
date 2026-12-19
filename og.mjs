import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8866
const server = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext({ viewport: { width: 1200, height: 630 } }); await muteContext(ctx)
const p = await ctx.newPage()
await p.goto(`http://localhost:${PORT}/?seed=7&lang=ja`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
await p.click('#bStart'); await p.waitForTimeout(500)
await p.evaluate(() => {
  gc.manual(true); gc.G.tut = false; document.querySelector('#hud').hidden = true; document.querySelector('#hint').hidden = true
  const g = gc.G; g.zoom = 0.62; g.panX = 0.15
  window.drive = (pts, sub) => { for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < sub; s++) { const t = s / sub; g.hover = true; g.tgt.x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t; g.tgt.z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; if (!g.pressed) { g.pos.x = g.last.x = g.tgt.x; g.pos.z = g.last.z = g.tgt.z; g.pressed = true } gc.update(1 / 60) } }
  gc.select('scraper'); for (let x = -0.55; x <= 0.5; x += 0.13) { drive([[x, -0.6], [x, 0.5]], 8); drive([[x, 0.5], [x + 0.065, -0.6]], 8) }
  g.pressed = false; gc.update(1 / 60); gc.feed(0.45, -0.2, false)
  const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;padding:60px 56px 34px;background:linear-gradient(transparent,rgba(8,6,5,.92));color:#fff;font:900 76px/1.1 "Noto Sans JP",sans-serif;letter-spacing:.02em;text-shadow:0 3px 12px #000;z-index:99'
  d.innerHTML = '鉄板掃除シミュレーター<div style="font:700 28px sans-serif;color:#ffb066;margin-top:8px">こびりついた焦げを、ガリガリ剥がせ。</div>'; document.body.appendChild(d)
})
await p.waitForTimeout(200)
await p.screenshot({ path: 'og.png' })
await b.close(); server.kill()

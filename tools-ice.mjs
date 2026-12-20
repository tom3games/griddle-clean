// 完了ボタンと大きくした氷を撮る（2026-12-20）
import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8873, ROOT = import.meta.dirname
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 600))
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...(MUTE_LAUNCH.args || []), '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
for (const [w, h] of [[390, 844], [1280, 800]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } }); await muteContext(ctx); const p = await ctx.newPage()
  await p.goto(`http://localhost:${PORT}/?seed=7&lang=ja`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
  await p.evaluate(() => { gc.start(7); gc.manual(true); gc.select('ice'); const g = gc.G; for (let i = 0; i < 20; i++) { g.hover = true; g.tgt.x = -0.1 + i * 0.01; g.tgt.z = 0.1; if (!g.pressed) { g.pos.x = g.last.x = g.tgt.x; g.pos.z = g.last.z = g.tgt.z; g.pressed = true; gc.press() } gc.update(1 / 60) } })
  await p.waitForTimeout(600); await p.screenshot({ path: `shots/ice-${w}x${h}.png` }); await ctx.close()
}
await browser.close(); server.kill()

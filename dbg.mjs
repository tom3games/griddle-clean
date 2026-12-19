import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8852
const server = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); await muteContext(ctx)
const p = await ctx.newPage(); const logs = []; p.on('console', m => logs.push(m.text().slice(0, 400))); p.on('pageerror', e => logs.push('ERR ' + e.message))
await p.goto(`http://localhost:${PORT}/?seed=7`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
console.log(JSON.stringify(await p.evaluate(() => {
  const d = gc.dirt, m = a => { let s = 0; for (let i = 0; i < a.length; i += 37) s += a[i]; return +(s / (a.length / 37)).toFixed(3) }
  const k = (d.H / 2 | 0) * d.W + 100
  return { thin: m(d.thin), grease: m(d.grease), sauce: m(d.sauce), thick: m(d.thick), shine: m(d.shine), b0: [...d.b0.slice(k * 4, k * 4 + 4)], b3: [...d.b3.slice(k * 4, k * 4 + 4)] }
})))
console.log(logs.filter(l => !/GPU stall/.test(l)).slice(0, 5))
await browser.close(); server.kill()

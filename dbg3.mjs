import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8855
const server = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } }); await muteContext(ctx)
const p = await ctx.newPage()
await p.goto(`http://localhost:${PORT}/?seed=7&lang=ja`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
await p.click('#bStart'); await p.waitForTimeout(600)
await p.evaluate(() => { gc.manual(true); document.querySelector('#hud').hidden = true; gc.G.zoom = 0.55; gc.G.panX = 0.1
  const d = gc.dirt; for (let y = 0; y < d.H; y++) for (let x = 200; x < 300; x++) { const k = y * d.W + x; d.thin[k] = 0; d.thick[k] = 0; d.sauce[k] = 0; d.shine[k] = x < 250 ? 1 : 0; d.grease[k] = 0; if (x >= 250 && x < 275) d.water[k] = 0.8 } d.markAll() })
const read = async (tag) => { await p.evaluate(() => gc.feed(5, 5, false)); const s = await p.evaluate(() => gc.screen(0.1, 0)); const buf = await p.screenshot({ clip: { x: s.x - 10, y: s.y - 10, width: 20, height: 20 } }); const c = await p.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = 20; c.height = 20; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, 20, 20).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2] } return [r, g, b].map(v => Math.round(v / 400)) }, buf.toString('base64')); console.log(tag, c, JSON.stringify(s)) }
await read('base'); await p.screenshot({ path: 'shots/d3.png' }); await p.evaluate(() => { document.querySelector('#hud').hidden = true }); process.exit(0)
await p.evaluate(() => { gc.scene.environmentIntensity = 0 }); await read('noenv')
await p.evaluate(() => { gc.scene.traverse(o => { if (o.isPointLight) o.visible = false }) }); await read('nopoint')
await p.evaluate(() => { gc.scene.traverse(o => { if (o.isDirectionalLight || o.isHemisphereLight) o.visible = false }) }); await read('nolights')
await browser.close(); server.kill()

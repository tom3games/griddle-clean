import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8852
const server = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); await muteContext(ctx)
const p = await ctx.newPage()
await p.goto(`http://localhost:${PORT}/?seed=7`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
await p.click('#bStart'); await p.waitForTimeout(500); await p.evaluate(() => { gc.manual(true); document.querySelector('#hud').hidden = true })
const px = async (tag) => { await p.evaluate(() => gc.feed(0, 0, false)); const buf = await p.screenshot({ clip: { x: 100, y: 520, width: 20, height: 20 } }); const c = await p.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = 20; c.height = 20; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, 20, 20).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2] } return [r, g, b].map(v => Math.round(v / 400)) }, buf.toString('base64')); console.log(tag, c) }
await px('base')
await p.evaluate(() => { gc.scene.environmentIntensity = 0 }); await px('noenv')
await p.evaluate(() => { gc.scene.traverse(o => { if (o.isPointLight) o.visible = false }) }); await px('nopoint')
await p.evaluate(() => { gc.scene.traverse(o => { if (o.isDirectionalLight || o.isHemisphereLight) o.visible = false }) }); await px('nolights')
await browser.close(); server.kill()

// 描画1回の重さ（ms）を同期して測る。60fps 張り付きでは差が見えないため。 GPU=1 で実GPU
import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8858, ROOT = import.meta.dirname
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const gl = process.env.GPU ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, ...gl] })
const res = {}
for (const [name, W, H, dsf, touch] of [['pc-dpr2', 1470, 695, 2, false], ['sp-dpr3', 390, 844, 3, true]]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dsf, hasTouch: touch, isMobile: touch }); await muteContext(ctx)
  const p = await ctx.newPage()
  await p.goto(`http://localhost:${PORT}/?seed=7&lang=ja`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
  await p.click('#bStart'); await p.waitForTimeout(800)
  res[name] = await p.evaluate(() => { const r = gc.renderer, g = r.getContext(), px = new Uint8Array(4), N = 120
    for (let i = 0; i < 10; i++) r.render(gc.scene, gc.camera); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px)
    const t0 = performance.now(); for (let i = 0; i < N; i++) { r.render(gc.scene, gc.camera); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px) } const ms = (performance.now() - t0) / N
    return { msPerFrame: +ms.toFixed(2), dpr: r.getPixelRatio(), px: r.domElement.width + 'x' + r.domElement.height, calls: r.info.render.calls } })
  await ctx.close()
}
console.log(JSON.stringify(res)); await browser.close(); server.kill()

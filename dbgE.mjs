// 映り込み用の環境を、鉄板から見上げた向きで直接見る
import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8857, ROOT = import.meta.dirname
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 900, height: 500 } }); await muteContext(ctx)
const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message))
await p.goto(`http://localhost:${PORT}/?seed=7&lang=ja`); await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 })
for (const [i, blur] of [[0, 0], [1, 0.25]]) {
  await p.evaluate(b => { const s = gc.scene, c = gc.camera; s.background = s.environment; s.backgroundBlurriness = b; s.traverse(o => { if (o.isMesh || o.isPoints || o.isSprite) o.visible = false }); c.clearViewOffset(); c.fov = 90; c.aspect = 900 / 500; c.position.set(0, 0.01, 0); c.lookAt(0, 0.83, -0.56); c.updateProjectionMatrix(); gc.renderer.render(s, c); return gc.renderer.domElement.toDataURL('image/png') }, blur).then(u => import('node:fs').then(fs => fs.writeFileSync(`shots/cmp/dbg-envview${i}.png`, Buffer.from(u.split(',')[1], 'base64'))))
}
await browser.close(); server.kill()

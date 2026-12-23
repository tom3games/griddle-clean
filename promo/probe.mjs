import '../mute-auto.mjs'
import { createRequire } from 'node:module'
import { serve, open } from '../../_shared/promo-film.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const ROOT = new URL('..', import.meta.url).pathname
const srv = await serve(ROOT, {})
const { b, p, errs } = await open({ chromium, port: srv.port, path: `/?lang=ja&seed=7`, ready: '__gcReady' })
await p.waitForTimeout(800)
await p.screenshot({ path: '/private/tmp/claude-501/s/368809680261/scratchpad/p-title.png' })
await p.click('#bStart'); await p.waitForTimeout(1200)
const r = await p.evaluate(() => { const s = (x,z)=>{const q=gc.screen(x,z);return [Math.round(q.x),Math.round(q.y)]}; return {c:s(0,0), px:s(1,0), mx:s(-1,0), pz:s(0,0.9), nz:s(0,-0.9), ex:[s(1.2,0.9), s(-1.2,-0.9)], tools:[...document.querySelectorAll('#tools button')].map(b=>{const r=b.getBoundingClientRect();return [b.dataset.t,Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]}), done:(()=>{const r=document.querySelector('#bDone').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})(), tut:gc.G.tut}})
console.log(JSON.stringify(r), errs)
await p.screenshot({ path: '/private/tmp/claude-501/s/368809680261/scratchpad/p-play.png' })
await b.close(); srv.close()

import '../mute-auto.mjs'
import { createRequire } from 'node:module'
import { serve, open } from '../../_shared/promo-film.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const ROOT = new URL('..', import.meta.url).pathname
const srv = await serve(ROOT, {})
const { b, p, errs } = await open({ chromium, port: srv.port, path: `/?lang=ja&seed=7`, ready: '__gcReady' })
await p.click('#bStart'); await p.waitForTimeout(500)
const out = await p.evaluate(() => {
  gc.manual(true); const g = gc.G, log = []
  const rep = s => { const d = gc.dirt, rm = gc.debris.remaining(); log.push(s + ' t=' + g.time.toFixed(1) + ' prog=' + gc.G.prog.toFixed(3) + ' rem=' + rm.n + ' pops=' + g.popCount + ' ice=' + gc.debris.items.filter(i=>i.kind===4).length) }
  const walk = (pts, speed, dt = 1/30) => {   // 折れ線を speed m/s で歩く
    let [x, z] = pts[0]; g.hover = true; g.tgt.x = g.pos.x = g.last.x = x; g.tgt.z = g.pos.z = g.last.z = z; g.pressed = true; gc.press(); gc.update(dt)
    for (let i = 1; i < pts.length; i++) { const [x1, z1] = pts[i]; const L = Math.hypot(x1 - x, z1 - z), n = Math.max(1, Math.ceil(L / (speed * dt))); for (let s = 1; s <= n; s++) { g.tgt.x = x + (x1 - x) * s / n; g.tgt.z = z + (z1 - z) * s / n; gc.update(dt) } x = x1; z = z1 }
    g.pressed = false; gc.update(dt)
  }
  const lanes = (z0, z1, n, xa, xb) => { const a = []; for (let i = 0; i < n; i++) { const z = z0 + (z1 - z0) * i / (n - 1); a.push(i % 2 ? [xb, z] : [xa, z], i % 2 ? [xa, z] : [xb, z]) } return a }
  const layers = () => { const d = gc.dirt; let a = {thick:0,thin:0,grease:0,sauce:0,water:0,foam:0,dw:0,shine:0}; const n=d.N; for (let k=0;k<n;k+=3){for(const q in a)a[q]+=Math.min(1,d[q][k])} for(const q in a)a[q]=+(a[q]/(n/3)).toFixed(3); return JSON.stringify(a) }
  const lane = (tool, zs, spd, xa = -1.17, xb = 1.17, gap = 0) => { gc.select(tool); zs.forEach((z, i) => walk(i % 2 ? [[xb, z], [xa, z]] : [[xa, z], [xb, z]], spd)) }
  const Z = (a, b, s) => { const r = []; for (let z = a; z <= b + 1e-6; z += s) r.push(+z.toFixed(3)); return r }
  const base = () => { gc.start(7); gc.manual(true); lane('scraper', Z(-0.84, 0.84, 0.2), 1.6); lane('scraper', Z(-0.74, 0.74, 0.2), 1.6); lane('water', Z(-0.84, 0.84, 0.2), 1.8); lane('ice', Z(-0.84, 0.84, 0.2), 0.9) }
  const C = {
    P1: () => { lane('scraper', Z(-0.84, 0.84, 0.2), 1.6); lane('scraper', Z(-0.74, 0.74, 0.2), 1.6); lane('cleaner', Z(-0.84, 0.84, 0.16), 1.8); lane('pad', Z(-0.84, 0.84, 0.12), 1.8) },
    P2: () => { lane('stone', Z(-0.84, 0.84, 0.12), 1.6); lane('stone', Z(-0.74, 0.74, 0.12), 1.6); lane('cleaner', Z(-0.84, 0.84, 0.16), 1.8); lane('pad', Z(-0.84, 0.84, 0.12), 1.8) },
    P3: () => { lane('cleaner', Z(-0.84, 0.84, 0.16), 1.8); lane('water', Z(-0.84, 0.84, 0.2), 1.8); lane('scraper', Z(-0.84, 0.84, 0.2), 1.6); lane('scraper', Z(-0.74, 0.74, 0.2), 1.6); lane('pad', Z(-0.84, 0.84, 0.12), 1.8); lane('pad', Z(-0.74, 0.74, 0.12), 1.8) },
  }
  for (const k in C) { base(); rep('base ' + k + layers()); C[k](); lane('squeegee', Z(-0.84, 0.84, 0.4), 1.6); lane('cloth', Z(-0.84, 0.84, 0.16), 1.8); rep(k + ' ' + layers()) }
  const h={}; for(const it of gc.debris.items){ if(it.falling||it.kind===4)continue; const k=(Math.round(it.x/0.4)*0.4).toFixed(1)+','+(Math.round(it.z/0.4)*0.4).toFixed(1); h[k]=(h[k]||0)+1 } log.push(JSON.stringify(h)); return log
})
console.log(out.join('\n')); console.log(errs)
await b.close(); srv.close()

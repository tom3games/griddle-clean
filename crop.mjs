// 画像の一部を等倍で切り出す。node crop.mjs in.png out.png x y w h
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const [inp, out, x, y, w, h] = process.argv.slice(2)
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 2000, height: 1400 } })
await p.setContent(`<body style="margin:0"><img src="data:image/png;base64,${readFileSync(inp).toString('base64')}"></body>`); await p.waitForTimeout(150)
await p.screenshot({ path: out, clip: { x: +x, y: +y, width: +w, height: +h } }); await b.close()

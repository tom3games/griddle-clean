// 画像を並べて1枚に（幅 800px 以下）。node sheet.mjs out.png cols a.png b.png ...
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const [out, cols, ...imgs] = process.argv.slice(2)
const W = 800, c = +cols
const html = `<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${c},1fr);gap:2px;width:${W}px">` + imgs.map(f => `<div style="position:relative"><img style="width:100%;display:block" src="data:image/png;base64,${readFileSync(f).toString('base64')}"><span style="position:absolute;left:2px;top:2px;color:#ff0;font:11px sans-serif;background:#000a">${f.split('/').pop()}</span></div>`).join('') + '</body>'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: W, height: 100 } })
await p.setContent(html); await p.waitForTimeout(200)
await p.screenshot({ path: out, fullPage: true }); await b.close()

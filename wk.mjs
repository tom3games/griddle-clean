import './mute-auto.mjs'
import { muteContext } from './mute.mjs'
import { webkit } from 'playwright'
import { spawn } from 'node:child_process'
const server = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT: '8867' } })
await new Promise(r => setTimeout(r, 500))
const b = await webkit.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await muteContext(ctx)
const p = await ctx.newPage(); const e = []; p.on('pageerror', x => e.push(x.message))
await p.goto('http://localhost:8867/?seed=7'); 
try { await p.waitForFunction(() => window.__gcReady, null, { timeout: 60000 }); await p.click('#bStart'); await p.waitForTimeout(800); console.log('webkit ok', await p.evaluate(() => gc.G.mode)) } catch (x) { console.log('webkit fail', x.message.slice(0, 100)) }
console.log(e); await b.close(); server.kill()

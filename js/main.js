// 鉄板掃除シミュレーター（Scrape It Clean）。GameController / InputManager / CameraController / ToolController / UI をここにまとめる。
window.__jsUp = true
import * as THREE from 'three'
import { Dirt, PW, PD } from './dirt.js?v=5'
import { Debris, SLOT } from './debris.js?v=5'
import { Particles } from './particles.js?v=5'
import { Fluid } from './fluid.js?v=5'
import { Aud } from './audio.js?v=5'
import * as S from './scene.js?v=5'

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const clamp = (v, a, b) => v < a ? a : v > b ? b : v
const LS = { get(k, d) { try { const v = localStorage.getItem('gc_' + k); return v == null ? d : JSON.parse(v) } catch (e) { return d } }, set(k, v) { try { localStorage.setItem('gc_' + k, JSON.stringify(v)) } catch (e) {} } }
const qs = new URLSearchParams(location.search)
let lang = qs.get('lang') || LS.get('lang', null) || (/^ja/.test(navigator.language) ? 'ja' : /^ko/.test(navigator.language) ? 'ko' : 'en')
if (!window.GC_L[lang]) lang = 'en'
const T = () => window.GC_L[lang]
const coarse = matchMedia('(pointer:coarse)').matches
const quality = qs.get('q') || LS.get('q', null) || ((coarse || (navigator.deviceMemory || 8) <= 4) ? 'lo' : 'hi')
const TOOLS = ['spatula', 'scraper', 'water', 'ice', 'cleaner', 'stone', 'pad', 'squeegee', 'cloth']
const TD = {
  spatula: { hw: 0.15, push: true }, scraper: { hw: 0.12, push: true }, water: { hw: 0.07, pour: true }, ice: { hw: 0.11 }, cleaner: { hw: 0.06, pour: true },
  stone: { hw: 0.07 }, pad: { hw: 0.09 }, squeegee: { hw: 0.25, push: true }, cloth: { hw: 0.13 },
}
const ICONS = {
  spatula: '<path d="M4 20l1.5-6.5L13 6l5 5-7.5 7.5z" fill="currentColor" stroke="none" opacity=".92"/><path d="M13 6l3.5-3.5 5 5L18 11"/>',
  scraper: '<path d="M3 19l3.5-8h11l3.5 8z" fill="currentColor" stroke="none"/><path d="M9 11V6h6v5"/>',
  water: '<path d="M12 3c3.6 4.4 6 7.4 6 10.5a6 6 0 01-12 0C6 10.4 8.4 7.4 12 3z" fill="currentColor" fill-opacity=".25"/><path d="M9.2 14.2a3 3 0 002.4 2.6"/>',
  ice: '<path d="M12 3l7.5 4.3v9.4L12 21l-7.5-4.3V7.3z" fill="currentColor" fill-opacity=".2"/><path d="M12 12l7.5-4.7M12 12L4.5 7.3M12 12v9"/>',
  cleaner: '<path d="M9 9h6l1.2 3.5V20a1 1 0 01-1 1H8.8a1 1 0 01-1-1v-7.5z" fill="currentColor" fill-opacity=".25"/><path d="M10.5 9V5.5h3V9M12 5.5V3.5h3"/><circle cx="19" cy="6" r="1.7"/><circle cx="17" cy="10.5" r="1.1"/>',
  stone: '<rect x="4" y="9" width="16" height="10" rx="2.5" fill="currentColor" fill-opacity=".25"/><path d="M9 6h6M8 13.5h.01M12 15h.01M15.5 13h.01M11 12.2h.01"/>',
  pad: '<rect x="3.5" y="9" width="17" height="9" rx="2.5" fill="currentColor" fill-opacity=".25"/><path d="M7 12.5l2 2 2-2 2 2 2-2 2 2M8 6h8"/>',
  squeegee: '<rect x="2.5" y="14.5" width="19" height="4.5" rx="1.2" fill="currentColor"/><path d="M12 14.5V4.5M9.5 4.5h5"/>',
  cloth: '<path d="M4 8c3-2 5 2 8 0s5 2 8 0v10c-3 2-5-2-8 0s-5-2-8 0z" fill="currentColor" fill-opacity=".25"/><path d="M8 11.5c1 .8 2 .8 3 0"/>',
}
for (const k in ICONS) ICONS[k] = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>`

// ================================================================ 描画の土台
const canvas = $('#c')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'hi', powerPreference: 'high-performance' })
renderer.setClearColor(0x0a0b10)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .91
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x0a0b10, 7, 15)
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40)
const { maps, ready: texturesReady } = S.loadSurfaces()
const high = quality !== 'lo'
const glowTex = S.glowTexture()
const stall = S.buildStall(scene, glowTex, maps, high)
// 夜の屋台の明かり: 鉄板を斜めに照らす暖色の作業灯と裸電球
scene.add(new THREE.HemisphereLight(0xb6cae8, 0x422517, 0.59))
const key = new THREE.SpotLight(0xffdfb5, 1.38, 9, 0.8, 0.85, 1.6); key.position.set(0.15, 1.75, -1.25); key.target.position.set(0, 0, 0.25); scene.add(key, key.target)
const lamps = [[-0.9, 1.45, 0.15, 0.9], [0.95, 1.5, -0.35, 0.9], [0.1, 1.6, 0.9, 0.5]].map(([x, y, z, i]) => { const l = new THREE.PointLight(0xffd6a6, i, 7, 2); l.position.set(x, y, z); scene.add(l); return l })
const rim = new THREE.DirectionalLight(0xb8d1ff, 0.46); rim.position.set(-2, 2.5, 3); scene.add(rim)
const warm = new THREE.DirectionalLight(0xffd1a6, 0.56); warm.position.set(2.2, 2.4, 1.5); scene.add(warm)

let dirt = new Dirt(quality), plate = S.makePlateMaterial(dirt, maps, high)
const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(PW, PD, high ? 144 : 1, high ? 108 : 1).rotateX(-Math.PI / 2), plate.material); scene.add(plateMesh)
const fluid = new Fluid(dirt)
const debris = new Debris(scene, high ? 900 : 520, maps.crust, high ? dirt : null)
const crumbs = new Particles(scene, quality === 'lo' ? 260 : 520, false)
const steam = new Particles(scene, quality === 'lo' ? 120 : 240, true, quality === 'lo' ? null : maps.patina)
const dust = new Particles(scene, quality === 'lo' ? 90 : 160, true)
const TM = S.buildTools(maps)
for (const k in TM.T) scene.add(TM.T[k].root)
scene.add(TM.shadow); scene.add(TM.stream)

// ================================================================ ゲームの状態
const G = {
  mode: 'boot', tool: 'scraper', hover: null, pressed: false, pos: { x: 0.2, z: 0.2 }, last: { x: 0.2, z: 0.2 }, tgt: { x: 0.2, z: 0.2 }, heading: Math.atan2(-1, 0), speed: 0, h: 0.1,
  zoom: 1, panX: 0, panZ: 0, yaw: 0, time: 0, prog: 0, progAcc: 0, dirtyBlocks: 0, doneT: 0, hintT: 0, hintShown: {}, tut: !LS.get('tutdone', false),
  cloth: { load: 0 }, ice: null, fps: 0, frames: 0, shake: 0, hintGlow: 0, stats: {}, manual: false, seed: 0, uiTop: 58, uiBot: 120, check: 0, popCount: 0,
  audio: { tool: 'scraper', speed: 0, contact: false, dirt: 0, carbon: 0, pour: 0, heat: 0, steam: 0, melt: 0, wet: 0, pile: 0, pushing: 0 },
}
const ptrs = new Map()
const ray = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v3 = new THREE.Vector3(), v2 = new THREE.Vector2()
function ground(cx, cy) {
  const r = canvas.getBoundingClientRect(); v2.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1)
  ray.setFromCamera(v2, camera); return ray.ray.intersectPlane(pl, v3) ? { x: v3.x, z: v3.z } : null
}
function screenOf(x, z) { const v = new THREE.Vector3(x, 0, z).project(camera), r = canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height } }

// ================================================================ カメラ
let baseDist = 4, portrait = false, camElev = 1.0
function fitCamera() {
  const w = innerWidth, h = innerHeight, asp = w / h; portrait = asp < 1.05
  const dpr = Math.min(devicePixelRatio || 1, quality === 'lo' ? 1.5 : 2)
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false)
  camera.aspect = asp; camera.fov = portrait ? 38 : 32; camElev = portrait ? 1.1 : 0.98
  G.yaw = portrait ? Math.PI / 2 : 0
  if (portrait) { key.position.set(-1.25, 1.75, 0.1); key.target.position.set(0.25, 0, 0) } else { key.position.set(0.15, 1.75, -1.25); key.target.position.set(0, 0, 0.25) }
  if (plate) plate.u.uGlint.value.set(portrait ? -.46 : 0, portrait ? .89 : .83, portrait ? 0 : -.56)
  const th = Math.tan(camera.fov * Math.PI / 360), Wd = portrait ? PD : PW, Dp = portrait ? PW : PD
  const dW = (Wd * 1.04 / 2) / (th * asp), dH = (Dp * Math.sin(camElev) * 1.04 / 2 + 0.2) / th * (h / (h - G.uiTop - G.uiBot))
  baseDist = Math.max(dW, dH)
  const off = (G.uiBot - G.uiTop) / 2
  camera.setViewOffset(w, h, 0, off, w, h)
  const pr = renderer.getPixelRatio(); const t = 2 * Math.tan(camera.fov * Math.PI / 360)
  for (const p of [crumbs, steam, dust]) p.mat.uniforms.uScale.value = h * pr / t
  camera.updateProjectionMatrix()
}
function placeCamera(sway = 0) {
  const d = baseDist * G.zoom, yaw = G.yaw + sway, c = Math.cos(camElev), s = Math.sin(camElev)
  const lim = Math.max(0, 1 - G.zoom)
  camera.position.set(G.panX + Math.sin(yaw) * c * d, s * d, G.panZ + Math.cos(yaw) * c * d)
  camera.lookAt(G.panX, 0, G.panZ)
}
function clampPan() { const m = (portrait ? 0.9 : 1.1) * (1 - G.zoom) + 0.05, n = (portrait ? 1.1 : 0.8) * (1 - G.zoom) + 0.05; G.panX = clamp(G.panX, -(portrait ? n : m), portrait ? n : m); G.panZ = clamp(G.panZ, -(portrait ? m : n), portrait ? m : n) }

// ================================================================ 入力
canvas.addEventListener('contextmenu', e => e.preventDefault())
canvas.addEventListener('pointerdown', e => {
  if (G.mode !== 'play') return
  try { canvas.setPointerCapture(e.pointerId) } catch (_) {} Aud.init()
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType, btn: e.button, px: e.clientX, py: e.clientY })
  if (ptrs.size >= 2) { G.pressed = false; releaseIce(); G.gest = { d: pdist(), mx: pmid().x, my: pmid().y } }
  else if (e.button === 0 || e.pointerType === 'touch' || e.pointerType === 'pen') {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    updTarget(e, true); G.pos.x = G.last.x = G.tgt.x; G.pos.z = G.last.z = G.tgt.z; G.pressed = true; onPress()
  } else { G.pan = true }
})
canvas.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId)
  if (G.mode !== 'play') return
  if (!p) { if (e.pointerType === 'mouse') updTarget(e, false); return }
  p.x = e.clientX; p.y = e.clientY
  if (ptrs.size >= 2 && G.gest) {
    const d = pdist(), m = pmid(); G.zoom = clamp(G.zoom * G.gest.d / Math.max(20, d), 0.5, 1.15)
    const k = baseDist * G.zoom * 2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight
    panBy(-(m.x - G.gest.mx) * k, -(m.y - G.gest.my) * k); G.gest.d = d; G.gest.mx = m.x; G.gest.my = m.y
  } else if (G.pan) {
    const k = baseDist * G.zoom * 2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight
    panBy(-(e.clientX - p.px) * k, -(e.clientY - p.py) * k); p.px = e.clientX; p.py = e.clientY
  } else updTarget(e, G.pressed)
})
function panBy(dx, dy) { const c = Math.cos(G.yaw), n = Math.sin(G.yaw); G.panX += c * dx + n * dy; G.panZ += -n * dx + c * dy; clampPan() }
function pdist() { const a = [...ptrs.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) }
function pmid() { const a = [...ptrs.values()]; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 } }
function endPtr(e) { ptrs.delete(e.pointerId); if (ptrs.size < 2) G.gest = null; if (ptrs.size === 0) { if (G.pressed) onRelease(); G.pressed = false; G.pan = false } }
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr)
canvas.addEventListener('wheel', e => { if (G.mode !== 'play') return; e.preventDefault(); G.zoom = clamp(G.zoom * Math.exp(e.deltaY * 0.001), 0.5, 1.15); clampPan() }, { passive: false })
function updTarget(e, down) {
  const off = e.pointerType === 'touch' ? 52 : 0, g = ground(e.clientX, e.clientY - off)
  if (g) { G.tgt.x = clamp(g.x, -PW / 2 - 0.1, PW / 2 + 0.1); G.tgt.z = clamp(g.z, -PD / 2 - 0.1, PD / 2 + 0.1); G.hover = true }
}
addEventListener('keydown', e => {
  if (G.mode === 'play' && /^[1-9]$/.test(e.key)) selectTool(TOOLS[+e.key - 1])
  if (e.key === 'Escape') { if (G.mode === 'play') pause(true); else if (G.mode === 'pause') pause(false) }
})

// ================================================================ 道具
function selectTool(t) {
  if (!TD[t] || G.tool === t && G.toolBuilt) return
  releaseIce(); G.tool = t; G.toolBuilt = true; G.audio.tool = t
  $$('#tools button').forEach(b => b.classList.toggle('on', b.dataset.t === t))
  $('#tdesc').innerHTML = `<b>${T()['t_' + t]}</b>${T()['d_' + t]}`
  for (const k in TM.T) TM.T[k].root.visible = k === t && G.mode !== 'title'
  $('#swap').hidden = t !== 'cloth' || G.cloth.load < 0.55
  Aud.play('clang', { vol: 0.12, rate: 1.5, lp: 3000 })
}
function onPress() {
  if (G.tool === 'ice') { grabIce() }
  if (G.tool === 'cleaner') Aud.grain(2600, 1, 0.16, 0.12, { type: 'bandpass', att: 0.01 })
  if (G.tutStep === 0) G.tutStep = 1
}
function onRelease() { releaseIce() }
// 2026-12-20 本人「氷はもっと大きく」: 一辺を約2.4倍に（ICE0）。見た目の基準は前の大きさ 0.036
const ICE0 = 0.085
function grabIce() { if (G.ice) return; G.ice = { x: G.pos.x, z: G.pos.z, size: ICE0 }; Aud.play('clang', { vol: 0.2, rate: 2.2, lp: 4000 }) }
function releaseIce() {
  if (!G.ice) return
  if (G.ice.size > 0.012) debris.spawn(4, G.ice.x, G.ice.z, G.ice.size, { vx: Math.cos(G.heading) * G.speed * 0.5, vz: -Math.sin(G.heading) * G.speed * 0.5 })
  G.ice = null
}

// ================================================================ 粒子の出し方
const rnd = (a, b) => a + Math.random() * (b - a)
function emitCrumbs(x, z, n, vx, vz, spread = 0.5, size = 0.006) {
  for (let i = 0; i < n; i++) { const g = rnd(0.015, 0.09); crumbs.emit(x + rnd(-0.01, 0.01), 0.006, z + rnd(-0.01, 0.01), vx * 0.4 + rnd(-spread, spread), rnd(0.35, 1.5), vz * 0.4 + rnd(-spread, spread), size * rnd(0.6, 1.5), g * 1.1, g * 0.95, g * 0.85, rnd(0.6, 1.3), 1) }
}
function emitSteam(x, z, n, strength = 1) {
  for (let i = 0; i < n; i++) steam.emit(x + rnd(-0.04, 0.04), 0.02, z + rnd(-0.04, 0.04), rnd(-0.05, 0.05), rnd(0.18, 0.4) * strength, rnd(-0.05, 0.05), rnd(0.1, 0.2), 1, .965, .91, rnd(.82, 1.56), rnd(.12, .215), 2.45)
}
function emitPuff(x, z, n, r, g, b) { for (let i = 0; i < n; i++) dust.emit(x + rnd(-0.02, 0.02), 0.015, z + rnd(-0.02, 0.02), rnd(-0.12, 0.12), rnd(0.05, 0.22), rnd(-0.12, 0.12), rnd(0.03, 0.06), r, g, b, rnd(0.5, 1.0), 0.35, 1.6) }
function emitDrops(x,z,n,heat) {
  for(let i=0;i<n;i++) {
    const a=rnd(0,Math.PI*2), speed=rnd(.12,.33)+heat*.32
    crumbs.emit(x,.013,z,Math.cos(a)*speed,rnd(.23,.68)+.6*heat,Math.sin(a)*speed,
      rnd(.011,.024),.86,.91,.94,rnd(.38,.77),.94,heat)
  }
}

// ================================================================ 道具を使う（毎フレーム）
const SCR = { K: 8, power: 1, erode: 1, dust: 1, thin: 0.5, grease: 0.1, sauce: 0.18 }
const SPA = { K: 8, power: 0.38, erode: 0.6, dust: 0.5, thin: 0.12, grease: 0.05, sauce: 0.1 }
const STN = { K: 6, power: 0.8, erode: 0, direct: 0.55, dust: 1.7, thin: 0.9, grease: 0.06, sauce: 0.12 }
let dirtUnderTool = 0
function useTool(dt, p0x, p0z, x, z) {
  const hx = Math.cos(G.heading), hz = -Math.sin(G.heading), sp = G.speed, a = G.audio, tool = G.tool, hw = TD[tool].hw
  a.carbon = 0; a.pushing = 0; a.pour = 0; a.melt = 0; a.pile = 0
  const moved = Math.hypot(x - p0x, z - p0z)
  if (tool === 'scraper' || tool === 'spatula' || tool === 'stone') {
    if (moved < 1e-5) return
    const o = tool === 'scraper' ? SCR : tool === 'spatula' ? SPA : STN
    o.speed = sp
    const out = dirt.scrape(p0x, p0z, x, z, hx, hz, hw, o)
    a.carbon = out.onCarbon
    for (const c of out.crumbs) { const g = 0.03 + Math.random() * 0.05; crumbs.emit(c[0], 0.006, c[1], hx * sp * 0.25 + rnd(-0.3, 0.3), rnd(0.3, 1.1) * c[2], hz * sp * 0.25 + rnd(-0.3, 0.3), 0.005 * rnd(0.7, 1.4), g * 1.1, g * 0.95, g * 0.85, rnd(0.5, 1.1), 1) }
    if (tool === 'stone' && out.removed > 0.01 && Math.random() < 0.8) emitPuff(x, z, 1, 0.35, 0.34, 0.32)
    if (out.crack) { Aud.grain(3200 + Math.random() * 1500, 7, 0.1, 0.02, { att: 0.001 }); G.shake = Math.max(G.shake, 0.3) }
    for (const p of out.pops) onPop(p, hx, hz, sp)
    if (out.pops.length === 0 && out.onCarbon > 0.3 && tool === 'scraper') G.shake = Math.max(G.shake, 0.18 * Math.min(1, sp / 0.8))
  } else if (tool === 'pad') {
    if (moved < 1e-5) return
    const r = fluid.scrub(p0x, p0z, x, z, hx, hz, hw)
    if (r.got > 0.5 && Math.random() < 0.3) emitPuff(x, z, 1, 0.9, 0.92, 0.95)
  } else if (tool === 'squeegee') {
    if (moved < 1e-5) return
    const r = fluid.squeegee(p0x, p0z, x, z, hx, hz, hw); a.pile = Math.min(2, r.moved * 0.4)
  } else if (tool === 'cloth') {
    if (moved < 1e-5) return
    const r = fluid.wipe(p0x, p0z, x, z, hx, hz, hw, G.cloth)
    if (r.polished > 6 && Math.random() < 0.25) Aud.grain(5200, 8, 0.08, 0.05)
    updateCloth()
  } else if (tool === 'water') {
    const amt = 5.5 * dt; fluid.pour(x, z, amt, 0.07, 'water'); a.pour = 1
    fluid.cool(x, z, 0.0025 * dt * 60)
    a.heat=clamp((fluid.getTemp(x,z)-.32)*3.4,0,1)
    emitDrops(x,z,quality==='lo' ? 1 : 2,a.heat)
    if (Math.random()<.84*a.heat) emitSteam(x,z,1,.74+.51*a.heat)
  } else if (tool === 'cleaner') {
    fluid.pour(x, z, 1.7 * dt, 0.055, 'cleaner'); a.pour = 0.8
  } else if (tool === 'ice') {
    if (G.ice) iceStep(dt, x, z, moved)
  }
}
function iceStep(dt, x, z, moved) {
  const ic = G.ice, tp = fluid.getTemp(x, z), m = (0.006 + 0.016 * tp) * dt * (0.5 + Math.min(1.5, G.speed))
  ic.x = x; ic.z = z
  const melt = (0.005 + 0.012 * tp) * dt * 1.0 + m * 0.4
  ic.size = Math.max(0, ic.size - melt * 0.5)
  fluid.pour(x, z, (0.09 + 0.12 * tp) * dt * 60 * 0.3, 0.05 * Math.max(1, ic.size / 0.036), 'water'); fluid.cool(x, z, 0.004 * dt * 60)
  G.audio.melt = 0.5 + tp
  if (Math.random() < (0.4 + tp) * 0.7) emitSteam(x, z, 1 + (tp > 0.5 ? 1 : 0), 1.1)
  if (ic.size < 0.008) { G.ice = null; Aud.play('splash', { vol: 0.12, rate: 1.8, dur: 0.2 }); if (G.pressed) { G.ice = { x, z, size: ICE0 } } }
}
const chipMotion = {thick:0,vx:0,vz:0,vr:0}
function onPop(p, hx, hz, sp) {
  G.popCount++
  const n = clamp(Math.round(p.area / 0.0032), 1, 3), r = Math.sqrt(p.area / n / Math.PI) * 1.3
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, off = n > 1 ? 0.02 : 0, s = (0.25 + Math.random() * 0.5) + Math.min(1, sp) * 0.45
    const size=r*(.8+Math.random()*.4)
    chipMotion.thick=p.thick
    chipMotion.vx=hx*s*.8+Math.cos(a)*.35
    chipMotion.vz=hz*s*.8+Math.sin(a)*.35
    chipMotion.vr=(Math.random()-.5)*9
    debris.spawn(0,p.x+Math.cos(a)*off,p.z+Math.sin(a)*off,size,chipMotion)
  }
  emitCrumbs(p.x, p.z, 10 + (Math.random() * 6 | 0), hx * sp, hz * sp, 0.7, 0.007); emitPuff(p.x, p.z, 3, 0.12, 0.1, 0.09)
  Aud.play('crack', { vol: 0.5 + 0.4 * Math.min(1, p.area / 0.007), rate: 0.9 + Math.random() * 0.4 })
  for (let i = 0; i < 4; i++) Aud.grain(2500 + Math.random() * 3000, 3, 0.12, 0.012 + Math.random() * 0.02, { att: 0.001 })
  G.shake = 1
}
debris.onCollect = it => {
  const v = it.kind === 0 ? 0.25 : 0.12
  Aud.play(it.kind === 0 ? 'bin' : 'splash', { vol: v, delay: 0.12, rate: 0.9 + Math.random() * 0.4, jitter: 0.2, lp: it.kind === 0 ? 6000 : 2200, dur: 0.5 })
  if (it.kind === 0) for (let i = 0; i < 2; i++) Aud.grain(1800 + Math.random() * 2000, 2, 0.06, 0.03, { att: 0.001 })
}
Aud.arr.bin = ['bin1']

// ================================================================ 毎フレームの更新
function updateCloth() {
  const l = G.cloth.load, m = TM.T.cloth.mat; m.color.setRGB(0.95 - l * 0.5, 0.92 - l * 0.58, 0.86 - l * 0.7)
  $('#swap').hidden = !(G.tool === 'cloth' && l > 0.55)
}
const _blade = { active: false, x: 0, z: 0, px: 0, pz: 0, hx: 0, hz: 1, hw: 0.1, speed: 0, skip: null }
const blades = [_blade], jitter = new THREE.Vector3()
let probeAcc = 0
function update(dt) {
  G.time += dt
  const k = 1 - Math.exp(-dt * 34), px = G.pos.x, pz = G.pos.z
  if (G.hover || G.pressed) { G.pos.x += (G.tgt.x - px) * k; G.pos.z += (G.tgt.z - pz) * k }
  const dx = G.pos.x - px, dz = G.pos.z - pz, disp = Math.hypot(dx, dz)
  G.speed += (disp / Math.max(dt, 1e-3) - G.speed) * Math.min(1, dt * 14)
  if (disp > 0.0012) { const ta = Math.atan2(-dz, dx); let da = ta - G.heading; da = Math.atan2(Math.sin(da), Math.cos(da)); G.heading += da * Math.min(1, dt * (G.pressed ? 22 : 12)) }
  const hx = Math.cos(G.heading), hz = -Math.sin(G.heading)
  // 道具を使う
  const a = G.audio; a.speed = G.speed; a.contact = G.pressed && !(ptrs.size > 1)
  a.wet = Math.min(1, dirt.water[Math.max(0, dirt.at(G.pos.x, G.pos.z))] + dirt.foam[Math.max(0, dirt.at(G.pos.x, G.pos.z))])
  if (G.pressed && ptrs.size <= 1) useTool(dt, G.last.x, G.last.z, G.pos.x, G.pos.z); else { a.carbon = 0; a.pour = 0; a.melt = 0; a.pile = 0 }
  G.last.x = G.pos.x; G.last.z = G.pos.z
  const kk = dirt.at(G.pos.x, G.pos.z); dirtUnderTool = kk < 0 ? 0 : clamp(dirt.thick[kk] * 1.2 + dirt.thin[kk] * 0.8 + dirt.sauce[kk] * 0.6 + dirt.grease[kk] * 0.2, 0, 1); a.dirt = dirtUnderTool
  // 破片・食材
  const td = TD[G.tool]; _blade.active = !!(G.pressed && td.push && ptrs.size <= 1); _blade.x = G.pos.x; _blade.z = G.pos.z; _blade.px = G.last.x - dx; _blade.pz = G.last.z - dz
  _blade.hx = hx; _blade.hz = hz; _blade.hw = td.hw; _blade.speed = G.speed; _blade.px = px; _blade.pz = pz
  const pushed = debris.step(dt, blades); a.pushing = pushed
  // 氷のかけらの融解（盤の上に置かれた物）
  for (const it of debris.items) if (it.kind === 4 && !it.falling) {
    const tp = fluid.getTemp(it.x, it.z); it.r -= (0.002 + 0.006 * tp) * dt; fluid.pour(it.x, it.z, (0.06 + 0.1 * tp) * dt * 8, 0.045, 'water'); fluid.cool(it.x, it.z, 0.002 * dt * 60)
    if (Math.random() < 0.25 + tp * 0.4) emitSteam(it.x, it.z, 1, 0.9); a.melt = Math.max(a.melt, 0.4)
    if (it.r < 0.008) debris.remove(it)
  }
  // 液体・温度
  fluid.step(dt)
  // 水たまりからの蒸気（ときどき）
  probeAcc += dt; if (probeAcc > 0.12) { probeAcc = 0; for (let i = 0; i < 3; i++) { const bi = (Math.random() * fluid.act.length) | 0; if (fluid.act[bi] > 0) { const bx0 = (bi % fluid.bx) * 16 + (Math.random() * 16 | 0), by0 = ((bi / fluid.bx) | 0) * 16 + (Math.random() * 16 | 0), kq = by0 * dirt.W + bx0; if (kq < dirt.N && dirt.water[kq] > 0.4) { const x = (bx0 + 0.5) * dirt.cs - PW / 2, z = (by0 + 0.5) * dirt.cs - PD / 2; if (fluid.getTemp(x, z) > 0.42 && Math.random() < 0.6) emitSteam(x, z, 1, 0.6) } } } }
  crumbs.update(dt, 9.8); steam.update(dt, 0); dust.update(dt, 0)
  a.steam = clamp(steam.liveCount / 50, 0, 1)
  // 進み具合
  G.progAcc += dt
  if (G.progAcc > 0.33) { G.progAcc = 0; calcProgress() }
  // 時間（遊んでいる間だけ）
  if (G.pressed) G.activeTime = (G.activeTime || 0) + dt
  G.shake *= Math.exp(-dt * 9)
}
function calcProgress() {
  const rm = debris.remaining(), r = dirt.progress(rm.w)
  G.prog = r.pr; G.dirtyBlocks = r.dirty; G.rem = rm.n; G.wetSum = r.wet; G.foamSum = r.foam
  const shown = Math.min(99, Math.floor(r.pr * 100)), full = r.pr >= 0.965 && r.dirty === 0 && rm.n <= 1 && r.wet < 120 && r.foam < 60
  $('#pct').textContent = (full ? 100 : shown) + '%'; $('#barI').style.width = (full ? 100 : r.pr * 100) + '%'
  $('#bCheck').hidden = !(r.pr > 0.8 && !full)
  tutorialTick()
  // 自動では終えない。終わりは本人が「完了」を押した時（2026-12-20）
}
function finish() {
  G.mode = 'done'; G.pressed = false; releaseIce()
  setTimeout(() => { G.mode = 'result'; showResult() }, 600)
  Aud.play('clang', { vol: 0.25, rate: 2.4, lp: 5000 }); setTimeout(() => Aud.play('clang', { vol: 0.2, rate: 3.0, lp: 5000 }), 140)
}

// ================================================================ チュートリアル
function showHint(key, ms = 6500) {
  const h = $('#hint'); if (!h) return; G.hintShown[key] = 1
  h.innerHTML = T()[key] + `<button type="button" id="hSkip">${T().skip}</button>`; h.hidden = false; h.style.opacity = 1; G.hintT = ms / 1000; G.hintKey = key
  $('#hSkip').onclick = () => { LS.set('tutdone', true); G.tut = false; h.hidden = true }
}
function tutorialTick() {
  if (!G.tut || G.mode !== 'play') return
  const S0 = G.hintShown
  if (!S0.h2 && G.time > 0.5 && G.tool === 'scraper') showHint('h2', 8000)
  else if (S0.h2 && !S0.h6 && G.popCount >= 1) showHint('h6', 8000)
  else if (S0.h6 && !S0.h1 && debris.collected[0] >= 3 && G.time > 20) showHint('h1')
  else if (S0.h1 && !S0.h3 && (debris.collected[0] >= 10 || G.prog > 0.25)) showHint('h3')
  else if (S0.h3 && !S0.h4 && G.prog > 0.45) showHint('h4')
  else if (S0.h4 && !S0.h5 && G.prog > 0.7) { showHint('h5'); LS.set('tutdone', true) }
}

// ================================================================ 画面（UI）
function applyLang() {
  document.documentElement.lang = lang; const L = T()
  $$('[data-i]').forEach(e => { const v = L[e.dataset.i]; if (typeof v === 'string') e.textContent = v })
  document.title = lang === 'ja' ? '鉄板掃除シミュレーター｜真っ黒に焦げた鉄板を剥がして洗うブラウザゲーム' : lang === 'ko' ? '철판 청소 시뮬레이터 | 새까맣게 탄 철판을 긁어내는 브라우저 게임' : 'Scrape It Clean | A satisfying griddle cleaning game'
  $('#ttl').innerHTML = lang === 'ja' ? '鉄板掃除<b>シミュレーター</b>' : lang === 'ko' ? '철판 청소<b>시뮬레이터</b>' : 'Scrape It<b>Clean</b>'
  const tag = { ja: 'JA', en: 'EN', ko: '한국' }[lang]; $('#langNow').textContent = tag; $('#langNow2').textContent = tag
  $$('#langMenu button').forEach(b => b.classList.toggle('on', b.dataset.l === lang))
  $('#bMute').textContent = Aud.muted ? 'ON' : 'OFF'; $('#bMute').classList.toggle('on', Aud.muted)
  $('#qLo').classList.toggle('on', quality === 'lo'); $('#qHi').classList.toggle('on', quality !== 'lo')
  $('#tdesc').innerHTML = `<b>${L['t_' + G.tool]}</b>${L['d_' + G.tool]}`
  $$('#tools button').forEach(b => b.setAttribute('aria-label', L['t_' + b.dataset.t]))
  if ($('#bAgain')) $('#bAgain').textContent = L.again
  LS.set('lang', lang)
}
function setLang(l) { lang = l; applyLang(); $('#langMenu').classList.remove('open') }
$('#bLang').onclick = e => { e.stopPropagation(); $('#langMenu').classList.toggle('open') }
$$('#langMenu button').forEach(b => b.onclick = e => { e.stopPropagation(); setLang(b.dataset.l) })
$('#bLang2').onclick = () => { const o = ['ja', 'en', 'ko']; setLang(o[(o.indexOf(lang) + 1) % 3]) }
document.addEventListener('click', e => { if (!e.target.closest('.lw')) $('#langMenu').classList.remove('open') })
$('#bSnd').onclick = () => { Aud.init(); Aud.setMute(!Aud.muted); LS.set('mute', Aud.muted); $('#bSnd').classList.toggle('on', !Aud.muted); $('#sndW').style.display = Aud.muted ? 'none' : ''; applyLang() }
$('#bMute').onclick = () => { Aud.setMute(!Aud.muted); LS.set('mute', Aud.muted); applyLang(); $('#sndW').style.display = Aud.muted ? 'none' : '' }
$('#vol').oninput = e => { Aud.setVol(e.target.value / 100); LS.set('vol', e.target.value / 100) }
$('#qLo').onclick = () => { LS.set('q', 'lo'); location.reload() }
$('#qHi').onclick = () => { LS.set('q', 'hi'); location.reload() }
$('#bHelp').onclick = () => { $('#help').hidden = false }
$('#bHelpClose').onclick = () => { $('#help').hidden = true }
$('#bStart').onclick = () => { Aud.init(); startGame() }
$('#bPause').onclick = () => pause(true)
$('#bResume').onclick = () => pause(false)
$('#bRestart').onclick = () => { $('#pause').hidden = true; startGame() }
$('#bAgain').onclick = () => { $('#result').hidden = true; startGame() }
$('#bDone').onclick = () => { if (G.mode === 'play') finish() }
$('#bCheck').onclick = () => { G.check = 4; showHint('checkOn', 3000) }
$('#swap').onclick = () => { G.cloth.load = 0; updateCloth(); Aud.play('clang', { vol: 0.1, rate: 2.5, lp: 2500 }) }
$('#bShare').onclick = () => {
  const L = T(), txt = L.shareText(Math.round(G.prog * 100)) + '\n' + L.by + '\n' + L.tag, url = 'https://tom3games.com/play/griddle-clean/'
  window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(txt) + '&url=' + encodeURIComponent(url), '_blank', 'noopener')
}
$('#baR').oninput = e => { const v = e.target.value; $('#baB').style.clipPath = `inset(0 ${100 - v}% 0 0)`; $('#baL').style.left = v + '%' }
function pause(on) {
  if (on && G.mode === 'play') { G.mode = 'pause'; G.pressed = false; releaseIce(); ptrs.clear(); Aud.setPaused(true); $('#pause').hidden = false; $('#vol').value = Aud.vol * 100 }
  else if (!on && G.mode === 'pause') { G.mode = 'play'; Aud.setPaused(false); $('#pause').hidden = true }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play') pause(true) })
// 道具バー
const tb = $('#tools'); TOOLS.forEach((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.t = t; b.innerHTML = ICONS[t] + `<i>${i + 1}</i>`; b.onclick = () => selectTool(t); tb.appendChild(b) })

// ================================================================ 開始・結果
function snap(w = 720) {
  const sv = { z: G.zoom, px: G.panX, pz: G.panZ }, vis = {}
  G.zoom = 1; G.panX = G.panZ = 0; placeCamera(0)
  for (const k in TM.T) { vis[k] = TM.T[k].root.visible; TM.T[k].root.visible = false }
  TM.shadow.visible = false; TM.stream.visible = false
  dirt.pack() && (plate.tex.dirt.needsUpdate = plate.tex.fluid.needsUpdate = plate.tex.extra.needsUpdate = true)
  debris.sync()
  renderer.render(scene, camera)
  const c = document.createElement('canvas'), r = canvas.height / canvas.width; c.width = w; c.height = Math.round(w * r)
  c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); const url = c.toDataURL('image/jpeg', 0.84)
  G.zoom = sv.z; G.panX = sv.px; G.panZ = sv.pz; for (const k in vis) TM.T[k].root.visible = vis[k]; TM.shadow.visible = true
  return url
}
function startGame(seed) {
  G.seed = seed ?? (qs.get('seed') ? +qs.get('seed') : (Math.random() * 1e9) | 0)
  releaseIce(); debris.clear(); crumbs.clear(); steam.clear(); dust.clear(); ptrs.clear()
  dirt.reset(G.seed); fluid.reset()
  for (const f of dirt.foodSpec) debris.spawn(f.kind, f.x, f.z, f.size, { rot: f.rot, stuck: true })
  G.cloth.load = 0; updateCloth(); G.time = 0; G.activeTime = 0; G.prog = 0; G.doneT = 0; G.popCount = 0; G.hintShown = {}; G.pressed = false; G.hover = false; G.zoom = 1; G.panX = G.panZ = 0; G.check = 0
  G.tut = !LS.get('tutdone', false); G.toolBuilt = false
  dirt.markAll(); packTextures(true)
  $('#start').hidden = true; $('#result').hidden = true; $('#hud').hidden = false; $('#hint').hidden = true; $('#pause').hidden = true
  G.uiTop = 58; G.uiBot = 128; fitCamera()
  G.mode = 'play'; selectTool('scraper'); calcProgress(); G.before = snap(); $('#baA').src = G.before
  Aud.setPaused(false)
}
function showResult() {
  const L = T(); G.after = snap(); $('#baB').src = G.after; $('#baA').src = G.before
  $('#hud').hidden = true; $('#result').hidden = false; $('#baR').value = 50; $('#baR').oninput({ target: $('#baR') })
  const s = Math.round(G.activeTime || G.time); $('#rate').innerHTML = `${Math.min(100, Math.round(G.prog * 100))}<small>%</small>`
  $('#rTime').textContent = (s >= 60 ? Math.floor(s / 60) + L.min + ' ' : '') + (s % 60) + L.sec
  $('#rChips').textContent = debris.collected[0]; $('#rFood').textContent = debris.collected[1] + debris.collected[2] + debris.collected[3]
  $('#rWater').textContent = (fluid.drained * dirt.cs * dirt.cs * 3).toFixed(1) + ' L'
  Aud.play('clang', { vol: 0.3, rate: 3.2, lp: 6000 }); applyLang()
  const best = LS.get('best', 0); if (G.prog > best) LS.set('best', G.prog)
}

// ================================================================ メインループ
function packTextures(force) {
  if (force) plate.tex.stat.needsUpdate = true
  if (dirt.pack() || force) { plate.tex.dirt.needsUpdate = plate.tex.fluid.needsUpdate = plate.tex.extra.needsUpdate = true }
}
let lastT = performance.now(), fAcc = 0, fN = 0, packTick = 0
const nozzle = new THREE.Vector3(), streamAxis = new THREE.Vector3(), up = new THREE.Vector3(0,1,0)
function toolPose(dt) {
  const t = G.tool, M = TM.T[t]; if (!M) return
  const hover = !(G.pressed && ptrs.size <= 1), targetH = hover ? 0.07 : 0.0045
  G.h += (targetH - G.h) * Math.min(1, dt * 22)
  const shake = G.shake * (G.pressed ? 1 : 0)
  M.root.position.set(G.pos.x, G.h + (Math.random() - 0.5) * 0.0025 * shake, G.pos.z); M.root.rotation.y = Math.atan2(Math.sin(G.heading), Math.cos(G.heading))
  M.rig.rotation.z = (hover ? -.09 : 0) + (Math.random() - 0.5) * 0.05 * shake
  M.root.visible = (G.mode === 'play' || G.mode === 'pause' || G.mode === 'done') && (G.hover || G.pressed)
  if (t === 'ice') { const ic = G.ice; M.ice.visible = !!ic || hover; const s = ic ? ic.size / 0.036 : ICE0 / 0.036; M.ice.scale.setScalar(Math.max(0.05, s)); M.ice.position.y = 0.035 * s }
  // 水・洗剤の流れ
  const pouring = G.pressed && (t === 'water' || t === 'cleaner') && ptrs.size <= 1
  TM.stream.visible = pouring
  if (pouring) {
    M.tip.getWorldPosition(nozzle)
    streamAxis.set(G.pos.x,0,G.pos.z)
    TM.stream.position.lerpVectors(streamAxis,nozzle,.5)
    streamAxis.subVectors(nozzle,streamAxis)
    const radius=t==='water' ? 1+.08*Math.sin(G.time*37) : .68
    TM.stream.scale.set(radius,streamAxis.length(),radius)
    TM.stream.quaternion.setFromUnitVectors(up,streamAxis.normalize())
    TM.stream.material.color.set(t==='water' ? 0xbfe0ff : 0xf3f0c8)
    TM.stream.material.opacity=t==='water' ? .55 : .8
  }
  TM.shadow.visible = M.root.visible; const ss = TD[t].hw * 2.6; TM.shadow.scale.set(ss, ss * 0.7, 1); TM.shadow.position.set(G.pos.x - 0.03, high ? .005 : .0015, G.pos.z + 0.02); TM.shadow.material.opacity = hover ? 0.22 : 0.5
}
function frame(now) {
  requestAnimationFrame(frame)
  let dt = Math.min(0.05, (now - lastT) / 1000); lastT = now
  fAcc += dt; fN++; if (fAcc > 1) { G.fps = fN / fAcc; fAcc = 0; fN = 0 }
  if (G.manual) { render(0); return }
  if (G.mode === 'play' || G.mode === 'done') update(dt)
  else if (G.mode === 'pause') { /* 止める */ }
  else if (G.mode === 'title' || G.mode === 'result') { crumbs.update(dt, 9.8); steam.update(dt, 0); dust.update(dt, 0) }
  render(dt)
}
function render(dt) {
  const sway = G.mode === 'title' ? Math.sin(performance.now() * 0.00025) * 0.12 : 0
  if (G.mode === 'title') G.zoom = 0.86
  const sh = G.shake * 0.004; placeCamera(sway); if (sh > 0.0002) camera.position.add(jitter.set((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh))
  plate.u.uTime.value = performance.now() / 1000
  G.check = Math.max(0, G.check - dt); plate.u.uHint.value = G.check > 0 ? Math.min(1, G.check) : 0
  if (G.hintT > 0) { G.hintT -= dt; if (G.hintT <= 0) $('#hint').hidden = true; else if (G.hintT < 0.5) $('#hint').style.opacity = G.hintT * 2 }
  toolPose(dt)
  if (G.mode === 'play' || G.mode === 'done') { packTick++; if (quality !== 'lo' || packTick % 2 === 0) packTextures() }
  for (const b of stall.bulbs) b.scale.setScalar(1 + Math.sin(performance.now() * 0.003 + b.position.x * 9) * 0.04)
  debris.sync()
  Aud.update(dt, G.audio)
  renderer.render(scene, camera)
}

// ================================================================ 起動
async function boot() {
  const lf = $('#lfill'), msg = $('#lmsg'), step = n => { lf.style.width = n + '%' }, tick = () => new Promise(r => setTimeout(r, 16))
  Aud.vol = LS.get('vol', 0.8); Aud.muted = LS.get('mute', false); $('#sndW').style.display = Aud.muted ? 'none' : ''
  step(30); await tick()
  dirt.reset(qs.get('seed') ? +qs.get('seed') : 7); fluid.reset(); for (const f of dirt.foodSpec) debris.spawn(f.kind, f.x, f.z, f.size, { rot: f.rot, stuck: true })
  step(70); await texturesReady
  scene.environment = S.buildEnv(renderer, maps.night)
  // 鉄板だけに envMapIntensity を効かせるため同じ PMREM を明示指定
  plate.material.envMap = scene.environment
  requestAnimationFrame(frame)
  await tick()
  G.uiTop = 0; G.uiBot = 150; fitCamera(); packTextures(true)
  G.mode = 'title'; selectTool('scraper'); for (const k in TM.T) TM.T[k].root.visible = false
  applyLang(); step(100)
  $('#start').hidden = false
  requestAnimationFrame(() => { renderer.render(scene, camera) })
  setTimeout(() => { $('#loading').style.opacity = 0; setTimeout(() => $('#loading').remove(), 450) }, 150)
  window.__gcReady = true
  void msg
}
addEventListener('resize', () => { if (G.mode === 'title') { G.uiTop = 0; G.uiBot = 150 } else { G.uiTop = 58; G.uiBot = 128 } fitCamera() })
boot()

// 検査用の窓口（テストで道具を決まった道筋で動かす）
window.gc = {
  press: onPress,
  G, dirt, debris, fluid, camera, scene, renderer, crumbs, steam, plate, Aud, TD, screen: screenOf, snap, start: startGame, select: selectTool, update, calcProgress, finish,
  manual(on) { G.manual = on }, quality,
  feed(x, z, pressed, dt = 1 / 60) { G.hover = true; G.tgt.x = x; G.tgt.z = z; G.pressed = pressed; if (pressed && !G._wasP) { G.pos.x = G.last.x = x; G.pos.z = G.last.z = z; onPress() } G._wasP = pressed; update(dt); render(dt) },
  stroke(pts, o = {}) { const sub = o.sub || 4; for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < sub; s++) { const t = s / sub; this.feed(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, true, o.dt || 1 / 60) } this.feed(pts[pts.length - 1][0], pts[pts.length - 1][1], true, o.dt || 1 / 60) },
  lift() { this.feed(G.pos.x, G.pos.z, false); G._wasP = false },
}

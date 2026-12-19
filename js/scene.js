// 鉄板と屋台の絵（GriddleSurface）。汚れのデータを材質（色・粗さ・金属感・凹凸）へ変換するシェーダーが中心。
import * as THREE from 'three'
import { PW, PD } from './dirt.js'
import { SLOT } from './debris.js'

const FRAG_HEAD = `
uniform sampler2D tDirt, tFluid, tExtra, tStat;
uniform vec2 uGrid, uTexel; uniform float uTime, uHint, uBump; uniform vec3 uGlint;
varying vec2 vGUv;
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
float hgt(vec2 uv){
  vec4 a = texture2D(tDirt, uv); vec4 s = texture2D(tStat, uv); vec2 p = uv*uGrid;
  float m = smoothstep(0.06, 0.28, a.r);
  float crack = 1.0 - smoothstep(0.3, 1.2, s.r*21.25);
  return a.r + a.g*0.07 + a.a*0.08 + a.r*(vnoise(p*1.7)-0.5)*0.9 - crack*m*0.45;
}
// 使い込んだ鉄板のヘアライン傷。前後（ヘラを手前へ引く向き）が主、斜めが少し。h=溝の深さ、返り値の yz=傾き
vec3 hair(vec2 uv){
  vec2 a = vec2(uv.x*2600., uv.y*34.);
  vec2 r = mat2(0.866,-0.5,0.5,0.866)*vec2(uv.x*1.333, uv.y)*vec2(1900., 22.);
  float h1 = vnoise(a), h1b = vnoise(a+vec2(0.45,0.));
  float h2 = vnoise(r+17.), h2b = vnoise(r+vec2(17.45,17.));
  float h3 = vnoise(vec2(uv.x*700., uv.y*9.)+5.);
  float h = h1*0.55 + h2*0.25 + h3*0.2;
  return vec3(h, (h1b-h1)*0.55 + (h2b-h2)*0.25*0.866, (h2b-h2)*0.25*0.5);
}
// 目に見える太さの擦り筋（ヘラで何万回も擦った跡）。0..1
float streak(vec2 uv){
  float a = vnoise(vec2(uv.x*240., uv.y*2.6)), b = vnoise(mat2(0.94,-0.34,0.34,0.94)*vec2(uv.x*1.333, uv.y)*vec2(170., 3.5)+9.);
  float c = vnoise(vec2(uv.x*60., uv.y*1.2)+3.);
  return clamp(a*0.45 + b*0.3 + c*0.25, 0., 1.);
}
`
const FRAG_LAYERS = `
vec2 gUv = vGUv;
vec4 dA = texture2D(tDirt, gUv); vec4 dF = texture2D(tFluid, gUv); vec4 dX = texture2D(tExtra, gUv); vec4 dS = texture2D(tStat, gUv);
float thick = dA.r, thin = dA.g, grease = dA.b, sauce = dA.a;
float water = dF.r*3.1875, foam = dF.g, softv = dF.b;
float dwr = clamp(dF.a/max(dF.r, 0.04), 0.0, 1.0);
float dmg = dX.r, shine = dX.g;
vec2 cp = gUv*uGrid;
float nA = vnoise(cp*0.9), nB = vnoise(cp*2.7+11.0), nC = vnoise(cp*0.22+3.0);
// 縁のぎざぎざ用の細かいノイズ（セルより細かい）
float eN = vnoise(cp*3.1+7.0)*0.6 + vnoise(cp*7.3+1.0)*0.4;
// --- 鉄の地。削っただけ＝焼き色の残る使い込んだ鉄、布で磨く＝明るく光る
float hAA = clamp(1.6 - fwidth(gUv.x*2600.)*0.9, 0.0, 1.0);
vec3 hr = vec3(0.5, 0.0, 0.0);
if (hAA > 0.0) hr = hair(gUv);   // 寄った時だけ細い傷を計算（引きの画面では見えないので省く）
float heat = smoothstep(0.25, 0.75, nC);
float sk = streak(gUv);
vec3 steel = vec3(0.34,0.35,0.37);
steel = mix(steel, vec3(0.42,0.33,0.24), heat*0.55*(1.0-shine*0.6));        // 焼けたブロンズ色
steel = mix(steel, vec3(0.27,0.29,0.34), smoothstep(0.55,0.9,dS.a)*0.45*(1.0-shine*0.6)); // 青っぽい焼け
steel = mix(steel, vec3(0.22,0.2,0.18), smoothstep(0.35,0.75,nA)*0.3*(1.0-shine));   // 油の染み（シーズニング）
steel *= 0.72 + 0.5*sk*sk + 0.12*dS.b + (hr.x-0.5)*0.18*hAA;
steel = mix(steel, vec3(0.6,0.6,0.61)*(0.85+0.3*sk), shine*0.7);
vec3 col = steel;
col = mix(col, col*vec3(0.78,0.66,0.48), grease*0.6);
// 薄い焦げ: しきい値をノイズでずらして縁を欠けさせ、薄く残る膜を茶色に
float thinE = thin + (eN-0.5)*0.32*smoothstep(0.0,0.08,thin)*(1.0-smoothstep(0.5,0.9,thin));
float thinM = smoothstep(0.08, 0.55, thinE);
float film = smoothstep(0.0, 0.12, thin)*(1.0-thinM);
vec3 thinC = vec3(0.03,0.02,0.014)*(0.55+0.9*nB) + vec3(0.01,0.007,0.004)*nA;
col = mix(col, col*vec3(0.55,0.42,0.3), film*0.75);
col = mix(col, thinC, thinM*0.96);
vec3 sauceC = mix(vec3(0.19,0.075,0.035), vec3(0.06,0.028,0.018), nB);
col = mix(col, sauceC, smoothstep(0.05,0.5,sauce + (eN-0.5)*0.2)*0.8);
float thickM = smoothstep(0.06, 0.28, thick + (eN-0.5)*0.12*smoothstep(0.0,0.06,thick));
float dC = dS.r*21.25;
float cw = 1.25 + dmg*3.8;
float crackM = 1.0 - smoothstep(cw*0.35, cw, dC);
vec3 crustC = vec3(0.016,0.014,0.013) + vec3(0.06,0.042,0.028)*pow(nB, 3.0) + vec3(0.018)*nA*nA;
crustC *= 1.0 + dmg*0.55 + (nC-0.5)*0.4*dmg;
vec3 crackC = mix(vec3(0.004), vec3(0.2,0.15,0.11), dmg);
vec3 carbonC = mix(crustC, crackC, crackM*(0.5+0.5*dmg));
col = mix(col, carbonC, thickM);
float wetM = smoothstep(0.01, 0.22, water);
float wEdge = length(vec2(dFdx(water), dFdy(water)))*18.0;
col *= 1.0 - 0.3*wetM;
col = mix(col, col*vec3(0.78,0.58,0.38), dwr*wetM*0.8);
col = mix(col, vec3(0.26,0.16,0.07), wetM*dwr*smoothstep(0.3,1.5,water)*0.55);
col += vec3(0.55,0.6,0.65)*clamp(wEdge,0.,1.)*0.22*wetM;
float fo = smoothstep(0.04, 0.35, foam);
float bub = smoothstep(0.3, 0.8, vnoise(cp*0.7)) * 0.5 + smoothstep(0.55, 0.85, vnoise(cp*1.9))*0.5;
col = mix(col, vec3(0.9,0.93,0.97)*(0.78+0.22*bub), fo*0.9);
float dirtM = max(max(thickM, thinM*0.9), smoothstep(0.05,0.5,sauce)*0.9);
float cleanR = 0.1 + 0.26*(1.0-sk)*(1.0-sk) + 0.08*dS.b + (hr.x-0.5)*0.12*hAA + (1.0-hAA)*0.03 + film*0.25;
cleanR = mix(cleanR, 0.11 + 0.1*(1.0-sk)*(1.0-sk) + 0.03*dS.b, shine);
float dirtR = mix(0.9, 0.3 + 0.3*nB, thickM*(1.0-crackM));   // 炭は少しだけ艶がある
float gRough = mix(cleanR, mix(0.62, dirtR, thickM), dirtM);
gRough = mix(gRough, 0.22, grease*0.55*(1.0-dirtM));
gRough = mix(gRough, 0.035, wetM);
gRough = mix(gRough, 0.5, fo);
float gMetal = mix(1.0, 0.0, clamp(dirtM + grease*0.3 + film*0.35, 0.0, 1.0));
gMetal = mix(gMetal, 0.0, wetM*0.45); gMetal = mix(gMetal, 0.0, fo);
float hR = hgt(gUv+vec2(uTexel.x,0.)), hL = hgt(gUv-vec2(uTexel.x,0.)), hD = hgt(gUv+vec2(0.,uTexel.y)), hU = hgt(gUv-vec2(0.,uTexel.y));
float hx = hR - hL, hz = hD - hU;
float hC = hgt(gUv);
float ao = clamp(1.0 + (hC - 0.25*(hR+hL+hD+hU))*4.0, 0.55, 1.15);
col *= mix(1.0, ao, thickM);
float hk = 0.9*hAA*(1.0-dirtM)*(1.0-shine*0.5);
vec3 nW = normalize(vec3(-hx*uBump - hr.y*hk, 1.0, -hz*uBump - hr.z*hk));
nW = normalize(mix(nW, vec3(0.,1.,0.), wetM*0.85));
float dsc = clamp(thick*1.4 + thin*0.9 + grease*0.5 + sauce*0.8, 0., 1.5);
vec3 gEmis = vec3(0.1,0.9,1.0) * uHint * smoothstep(0.4, 0.8, dsc) * (0.35 + 0.35*sin(uTime*6.0));
diffuseColor.rgb = col;
`

// 炭の塊の艶。奥の蛍光灯がこぶの斜面に点々と映る（誘電体の弱い反射だけでは真っ黒の板に見えるため）
const GLINT = `
{ vec3 Vv = normalize(vViewPosition); vec3 Lv = normalize((viewMatrix*vec4(uGlint,0.0)).xyz);
  float rl = max(dot(reflect(-Vv, normal), Lv), 0.0);
  float gl = pow(rl, 70.0), wetG = pow(rl, 160.0);
  totalEmissiveRadiance += vec3(1.0,0.78,0.52) * (gl*0.4*thickM*(1.0-crackM) + wetG*0.45*wetM);
}`
export function makePlateMaterial(dirt, envTex) {
  const mk = (buf, fmt = THREE.RGBAFormat) => { const t = new THREE.DataTexture(buf, dirt.W, dirt.H, fmt, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t }
  const tex = { dirt: mk(dirt.b0), fluid: mk(dirt.b1), extra: mk(dirt.b2), stat: mk(dirt.b3) }
  const u = { tDirt: { value: tex.dirt }, tFluid: { value: tex.fluid }, tExtra: { value: tex.extra }, tStat: { value: tex.stat }, uGrid: { value: new THREE.Vector2(dirt.W, dirt.H) }, uTexel: { value: new THREE.Vector2(1 / dirt.W, 1 / dirt.H) }, uTime: { value: 0 }, uHint: { value: 0 }, uBump: { value: 1.7 }, uGlint: { value: new THREE.Vector3(0, 0.8, -0.6) } }
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.9, envMapIntensity: 0.62 })
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGUv = vec2(uv.x, 1.0 - uv.y);')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + FRAG_LAYERS)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix*vec4(nW,0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmis;\n' + GLINT)
  }
  m.customProgramCacheKey = () => 'griddle3'
  return { material: m, tex, u }
}

// ---------------------------------------------------------------- 夜の屋台
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }

export function buildEnv(renderer) {
  // 鉄板に映り込む「夜の屋台」。磨いた金属は映る物で金属に見えるので、暗い所と明るい所の差をはっきり作る
  const sc = new THREE.Scene()
  const sg = new THREE.SphereGeometry(8, 32, 16), cA = sg.attributes.position, cols = new Float32Array(cA.count * 3)
  for (let i = 0; i < cA.count; i++) { const y = cA.getY(i) / 8, c = y > 0 ? new THREE.Color(0x0d0806).lerp(new THREE.Color(0x060812), y) : new THREE.Color(0x0b0705).lerp(new THREE.Color(0x020202), -y); cols.set([c.r, c.g, c.b], i * 3) }
  sg.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  sc.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true })))
  const glow = (x, y, z, w, h, c, k, map) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), map: map || null, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); return m }
  // 天幕の赤白の縞（裏から電球に照らされている）
  const st = canvasTex(256, 32, (c, w, h) => { for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#e8dccb' : '#b8281f'; c.fillRect(i * (w / 12), 0, w / 12, h) } })
  glow(0, 4.6, -3.2, 9, 1.6, 0xffffff, 0.14, st); glow(-3.4, 4.6, 0, 1.6, 7, 0xffffff, 0.06, st); glow(0, 5.6, 1.5, 9, 3, 0x5a1612, 0.2)
  // 屋台の蛍光灯（暖色）。鉄板の真ん中に細長い光の筋として映る位置
  glow(0, 3.1, -2.3, 4.4, 0.1, 0xffe2b8, 3.2); glow(-2.3, 3.2, 0.1, 3.6, 0.1, 0xffe2b8, 3)
  // 吊るした裸電球の列
  for (let i = -5; i <= 5; i++) glow(i * 0.75, 3.7 - Math.cos(i / 5 * 1.4) * 0.4, -2.6, 0.18, 0.18, 0xffb35a, 7)
  for (let i = -3; i <= 3; i++) glow(i * 1.1, 4.2, 2.8, 0.16, 0.16, 0xffa850, 8)
  for (let i = -3; i <= 3; i++) glow(-2.9, 3.8 - Math.cos(i / 3 * 1.2) * 0.3, i * 0.8, 0.17, 0.17, 0xffb35a, 6)
  // 遠くの祭りの明かり（地平の近く）と、紺の夜空
  const fc = [0xff8a3a, 0xffd28a, 0xff5030, 0x7aa0ff, 0xffb060]
  for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, r = 7.2; glow(Math.cos(a) * r, 0.4 + (i * 37 % 7) * 0.18, Math.sin(a) * r, 0.25, 0.25, fc[i % 5], 3 + (i % 3) * 2) }
  glow(0, 7.5, 0, 6, 6, 0x1a2440, 0.5)
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromScene(sc, 0.01); pm.dispose()
  sc.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose() }); st.dispose()
  return rt.texture
}

export function buildStall(scene, glowTex) {
  const g = new THREE.Group(); scene.add(g)
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x6a6f77, roughness: 0.5, metalness: 0.85, envMapIntensity: 0.7 })
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.55, metalness: 0.85, envMapIntensity: 0.9 })
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m }
  // 鉄板の本体（縁・排出口・回収容器）
  const rimH = 0.075, rt = 0.06
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.45, metalness: 0.9, envMapIntensity: 1.2 })
  box(PW + rt * 2, rimH, rt, rimMat, 0, rimH / 2, -PD / 2 - rt / 2)   // 奥
  box(rt, rimH, PD + rt * 2, rimMat, -PW / 2 - rt / 2, rimH / 2, 0)    // 左
  // 手前（+Z）は排出口の幅だけあく
  const sw = (PW + rt * 2) / 2 - SLOT
  box(sw, rimH, rt, rimMat, -(SLOT + sw / 2), rimH / 2, PD / 2 + rt / 2); box(sw, rimH, rt, rimMat, SLOT + sw / 2, rimH / 2, PD / 2 + rt / 2)
  // 右（+X）も同じ
  const sd = (PD + rt * 2) / 2 - SLOT
  box(rt, rimH, sd, rimMat, PW / 2 + rt / 2, rimH / 2, -(SLOT + sd / 2)); box(rt, rimH, sd, rimMat, PW / 2 + rt / 2, rimH / 2, SLOT + sd / 2)
  // 本体の胴
  box(PW + 0.02, 0.2, PD + 0.02, darkSteel, 0, -0.1 - 0.002, 0)
  // 回収容器（排出口の下）
  const bin = (x, z, w, d, rotY) => {
    const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = rotY; g.add(b)
    const inner = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.8, metalness: 0.4 })
    const add = (bw, bh, bd, mat, bx, by, bz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat); m.position.set(bx, by, bz); b.add(m) }
    add(w, 0.02, d, steelMat, 0, -0.34, d / 2); add(w, 0.28, 0.02, steelMat, 0, -0.2, d); add(0.02, 0.28, d, steelMat, -w / 2, -0.2, d / 2); add(0.02, 0.28, d, steelMat, w / 2, -0.2, d / 2)
    add(w - 0.02, 0.005, d - 0.02, inner, 0, -0.325, d / 2)
  }
  bin(0, PD / 2 + rt - 0.02, SLOT * 2 + 0.1, 0.3, 0); bin(PW / 2 + rt - 0.02, 0, SLOT * 2 + 0.1, 0.3, -Math.PI / 2)
  // ステンレスの調理台（鉄板の下とまわり）
  box(3.4, 0.06, 2.9, steelMat, 0, -0.23, -0.05)
  box(3.4, 0.7, 0.05, steelMat, 0, -0.62, -1.5)
  // 奥の棚と調味料
  const shelf = box(3.2, 0.05, 0.5, steelMat, 0, 0.0, -1.35); shelf.position.y = 0.02
  const bottle = (x, c, cap, h, r) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, h, 14), new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.05 })); b.position.set(x, 0.045 + h / 2, -1.33); g.add(b)
    const t = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.3, 12), new THREE.MeshStandardMaterial({ color: cap, roughness: 0.4 })); t.position.set(x, 0.045 + h + h * 0.13, -1.33); g.add(t)
  }
  const cols = [[0x7a1b10, 0xf0e8d8], [0xf0d890, 0xd23a2a], [0x2a4a22, 0x111111], [0xb0782a, 0x222222], [0xcc2a20, 0xf5f0e0], [0x3a2a1a, 0xaaaaaa], [0xe6e0cc, 0xd02e24]]
  for (let i = 0; i < 12; i++) { const c = cols[i % cols.length]; bottle(-1.3 + i * 0.22 + Math.sin(i * 7) * 0.04, c[0], c[1], 0.17 + (i % 3) * 0.045, 0.036 + (i % 2) * 0.01) }
  // 看板「焼きそば」
  const sign = canvasTex(1024, 360, (c, w, h) => {
    c.fillStyle = '#e9dcc0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#a3241c'; c.lineWidth = 22; c.strokeRect(16, 16, w - 32, h - 32)
    c.fillStyle = '#a3241c'; c.font = '900 210px "Shippori Mincho B1","Hiragino Mincho ProN","Yu Mincho",serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('焼きそば', w / 2, h / 2 + 10)
    for (let i = 0; i < 1200; i++) { c.fillStyle = `rgba(80,50,20,${Math.random() * 0.06})`; c.fillRect(Math.random() * w, Math.random() * h, 3, 3) }
  })
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.53), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.8, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.35 })); sg.position.set(0, 1.25, -1.78); g.add(sg)
  // 天幕（赤白の縞）と奥の幕
  const stripe = canvasTex(512, 64, (c, w, h) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#d9d2c4' : '#b3261e'; c.fillRect(i * (w / 16), 0, w / 16, h) } })
  stripe.wrapS = THREE.RepeatWrapping; stripe.repeat.set(1.6, 1)
  const tentM = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.9, side: THREE.DoubleSide, color: 0xa09890 })
  const back = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), tentM); back.position.set(0, 1.1, -1.95); g.add(back)
  const val = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.28), new THREE.MeshStandardMaterial({ color: 0x8c1e18, roughness: 0.9 })); val.position.set(0, 2.32, -1.93); g.add(val)
  // 横の天幕（赤い布。上の電球に照らされて上ほど明るい、縦のひだ）
  const wallTex = canvasTex(512, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e0553a'); gr.addColorStop(0.35, '#a8261c'); gr.addColorStop(1, '#2a0806'); c.fillStyle = gr; c.fillRect(0, 0, w, h)
    for (let i = 0; i < 22; i++) { const x = i * w / 22, g2 = c.createLinearGradient(x, 0, x + w / 22, 0); g2.addColorStop(0, 'rgba(0,0,0,.28)'); g2.addColorStop(0.5, 'rgba(255,190,140,.10)'); g2.addColorStop(1, 'rgba(0,0,0,.28)'); c.fillStyle = g2; c.fillRect(x, 0, w / 22, h) }
  })
  const wallM = new THREE.MeshStandardMaterial({ map: wallTex, emissive: 0xffffff, emissiveMap: wallTex, emissiveIntensity: 0.38, roughness: 0.95, side: THREE.DoubleSide })
  for (const sx of [-1, 1]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), wallM); side.position.set(sx * 2.25, 0.85, -0.3); side.rotation.y = Math.PI / 2; g.add(side) }
  // 地面
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.95; g.add(ground)
  // 電球の列（吊るして並ぶ）。色つきの光の玉
  const bulbs = []
  const bg = new THREE.SphereGeometry(0.035, 10, 8), bm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc878).multiplyScalar(2) })
  for (let i = 0; i < 9; i++) { const x = -1.9 + i * 0.475, y = 1.78 - Math.sin((i / 8) * Math.PI) * 0.18, m = new THREE.Mesh(bg, bm); m.position.set(x, y, -1.5); g.add(m); bulbs.push(m) }
  // 横の天幕に沿って垂れる電球の列（画面の左右の端に暖かい光の粒）
  // 描画の回数を増やさないよう、玉は1つの InstancedMesh、光のにじみは1つの Points にまとめる
  const sideB = new THREE.InstancedMesh(bg, bm, 16), hp = new Float32Array(16 * 3), mt = new THREE.Matrix4()
  for (const sx of [-1, 1]) for (let i = 0; i < 8; i++) {
    const t = i / 7, z = -1.6 + t * 3.0, y = 1.15 - Math.sin(t * Math.PI) * 0.32, x = sx * 2.05, j = (sx > 0 ? 8 : 0) + i
    sideB.setMatrixAt(j, mt.makeTranslation(x, y, z)); hp.set([x, y, z], j * 3)
  }
  g.add(sideB)
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3))
  g.add(new THREE.Points(hg, new THREE.PointsMaterial({ map: glowTex, color: 0xffa040, size: 0.42, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: 0.55, blending: THREE.AdditiveBlending })))
  // 遠くの祭りの明かり（ぼけた光の玉）
  const spr = new THREE.Group(); g.add(spr)
  const sm = (c, s) => new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, depthWrite: false, opacity: 0.8, blending: THREE.AdditiveBlending })
  for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(sm([0xffa050, 0xffe0a0, 0xff6040, 0x80b0ff][i % 4])); const a = i / 26 * 6.283, rr = 5 + (i % 5); s.position.set(Math.cos(a) * rr * 0.9, 0.2 + (i % 7) * 0.35, -4 - Math.abs(Math.sin(a)) * 3); s.scale.setScalar(0.5 + (i % 4) * 0.35); spr.add(s) }
  return { group: g, bulbs }
}

export function glowTexture() { return canvasTex(64, 64, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h) }) }

// ---------------------------------------------------------------- 道具のモデル
// 局所座標: 前（進行方向）が +X、幅が Z、上が Y。原点が鉄板に触れる点。
export function buildTools(envTex) {
  const M = (c, r, m, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, envMapIntensity: 1.1, ...o })
  const steel = M(0xe4e7ec, 0.3, 0.55, { envMapIntensity: 1.6 }), darkSteel = M(0x8d929a, 0.4, 0.7), wood = M(0x7a4a22, 0.7, 0), rubber = M(0x1a1a1c, 0.8, 0), orange = M(0xd9561e, 0.55, 0), plastic = (c) => M(c, 0.35, 0)
  const T = {}
  const mesh = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m }
  const cyl = (r0, r1, h, seg = 14) => new THREE.CylinderGeometry(r0, r1, h, seg)
  const mk = () => { const root = new THREE.Group(), rig = new THREE.Group(); root.add(rig); return { root, rig } }

  { // 金属ヘラ
    const { root, rig } = mk(), tilt = 0.34
    const blade = new THREE.Group(); blade.rotation.z = tilt; rig.add(blade)
    blade.add(mesh(new THREE.BoxGeometry(0.16, 0.003, 0.3), steel, -0.08, 0.0015, 0))
    blade.add(mesh(new THREE.BoxGeometry(0.05, 0.012, 0.2), darkSteel, -0.19, 0.012, 0))
    const h = mesh(cyl(0.014, 0.018, 0.26), wood, -0.3, 0.1, 0, 0, 0, 1.0); blade.add(h)
    T.spatula = { root, rig, hw: 0.15 }
  }
  { // スクレーパー
    const { root, rig } = mk(), tilt = 0.6
    const blade = new THREE.Group(); blade.rotation.z = tilt; rig.add(blade)
    blade.add(mesh(new THREE.BoxGeometry(0.1, 0.0026, 0.24), steel, -0.05, 0.0013, 0))
    blade.add(mesh(new THREE.BoxGeometry(0.03, 0.012, 0.24), darkSteel, -0.115, 0.007, 0))
    blade.add(mesh(cyl(0.017, 0.02, 0.24), orange, -0.2, 0.09, 0, 0, 0, 1.25))
    blade.add(mesh(cyl(0.021, 0.021, 0.07), rubber, -0.27, 0.115, 0, 0, 0, 1.25))
    T.scraper = { root, rig, hw: 0.12 }
  }
  { // 水（やかん）
    const { root, rig } = mk(); const b = new THREE.Group(); b.position.set(-0.04, 0.2, 0); b.rotation.z = -0.9; rig.add(b)
    b.add(mesh(cyl(0.055, 0.06, 0.16), M(0x7aa4c8, 0.12, 0, { transparent: true, opacity: 0.75 }), 0, 0, 0))
    b.add(mesh(cyl(0.02, 0.055, 0.04), M(0x7aa4c8, 0.12, 0, { transparent: true, opacity: 0.75 }), 0, 0.1, 0))
    b.add(mesh(cyl(0.022, 0.022, 0.03), plastic(0x2c6fb3), 0, 0.13, 0))
    T.water = { root, rig, hw: 0.08, bottle: b }
  }
  { // 氷
    const { root, rig } = mk()
    const ice = mesh(new THREE.BoxGeometry(0.075, 0.07, 0.07), new THREE.MeshPhysicalMaterial({ color: 0xd6ecff, transparent: true, opacity: 0.62, roughness: 0.05, metalness: 0, envMapIntensity: 2.2, clearcoat: 1 }), 0, 0.035, 0); rig.add(ice)
    T.ice = { root, rig, hw: 0.05, ice }
  }
  { // 洗剤
    const { root, rig } = mk(); const b = new THREE.Group(); b.position.set(-0.03, 0.2, 0); b.rotation.z = -1.0; rig.add(b)
    b.add(mesh(cyl(0.04, 0.045, 0.2), plastic(0xe6e23a), 0, 0, 0)); b.add(mesh(cyl(0.012, 0.04, 0.05), plastic(0xe6e23a), 0, 0.12, 0)); b.add(mesh(cyl(0.012, 0.012, 0.045), plastic(0x2fa05a), 0, 0.17, 0))
    const lab = mesh(new THREE.BoxGeometry(0.083, 0.08, 0.083), plastic(0xf2f2ea), 0, -0.01, 0); b.add(lab)
    T.cleaner = { root, rig, hw: 0.08, bottle: b }
  }
  { // グリルストーン
    const { root, rig } = mk()
    rig.add(mesh(new THREE.BoxGeometry(0.15, 0.055, 0.09), M(0x8d9096, 0.98, 0), 0, 0.0275, 0))
    rig.add(mesh(new THREE.BoxGeometry(0.1, 0.02, 0.03), rubber, 0, 0.065, 0)); rig.add(mesh(new THREE.BoxGeometry(0.02, 0.05, 0.03), rubber, 0, 0.07, 0))
    T.stone = { root, rig, hw: 0.07 }
  }
  { // 研磨パッド
    const { root, rig } = mk()
    rig.add(mesh(new THREE.BoxGeometry(0.17, 0.022, 0.12), M(0x3d6b3a, 0.95, 0), 0, 0.011, 0)); rig.add(mesh(new THREE.BoxGeometry(0.15, 0.03, 0.1), M(0xd9d2a0, 0.9, 0), 0, 0.037, 0))
    rig.add(mesh(new THREE.BoxGeometry(0.13, 0.014, 0.085), rubber, 0, 0.059, 0))
    T.pad = { root, rig, hw: 0.09 }
  }
  { // 水切りヘラ
    const { root, rig } = mk(), tilt = 0.5
    const blade = new THREE.Group(); blade.rotation.z = tilt; rig.add(blade)
    blade.add(mesh(new THREE.BoxGeometry(0.05, 0.012, 0.5), rubber, -0.02, 0.006, 0)); blade.add(mesh(new THREE.BoxGeometry(0.04, 0.03, 0.5), M(0x2d6fb0, 0.4, 0.2), -0.065, 0.02, 0))
    blade.add(mesh(cyl(0.015, 0.015, 0.34), darkSteel, -0.16, 0.14, 0, 0, 0, 1.0))
    T.squeegee = { root, rig, hw: 0.25 }
  }
  { // 布
    const { root, rig } = mk(); const clothMat = M(0xffffff, 0.98, 0)
    const c = mesh(new THREE.BoxGeometry(0.2, 0.03, 0.26, 8, 1, 8), clothMat, 0, 0.018, 0); const p = c.geometry.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(p.getX(i) * 40 + p.getZ(i) * 30) * 0.003)
    c.geometry.computeVertexNormals(); rig.add(c)
    rig.add(mesh(new THREE.BoxGeometry(0.2, 0.012, 0.26), clothMat, 0, 0.042, 0))
    T.cloth = { root, rig, hw: 0.13, mat: clothMat }
  }
  // 流れ（水・洗剤の線）。毎フレーム長さを変える
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 1, 8), new THREE.MeshStandardMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.6, roughness: 0.05 })); stream.visible = false
  for (const k in T) { T[k].root.visible = false }
  // 接地の影（ぼんやり）
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.55 })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.0015; shadow.renderOrder = 3
  return { T, stream, shadow }
}
function shadowTex() { return canvasTex(64, 64, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.8)'); gr.addColorStop(0.6, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h) }) }

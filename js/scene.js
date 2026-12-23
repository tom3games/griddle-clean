// 鉄板と屋台の絵（GriddleSurface）。汚れのデータを材質（色・粗さ・金属感・凹凸）へ変換するシェーダーが中心。
import * as THREE from 'three'
import { rounded, iceBlock } from './forms.js?v=4'
import { PW, PD } from './dirt.js?v=4'
import { SLOT } from './debris.js?v=4'

// JPEGに焼いた法線のRGは鉄板の+X,+Z、Bは高さ。色の変換は木目だけ。
export function loadSurfaces() {
  const maps = {}, loader = new THREE.TextureLoader()
  const ready = Promise.all(['steel', 'crust', 'patina', 'night', 'wood', 'weave'].map(name =>
    new Promise(resolve => {
      const t = loader.load('tex/' + name + '.jpg?v=4', resolve, undefined, () => {
        // 画像が読めない場合にも他の素材で起動を続ける
        const fallback = document.createElement('canvas')
        fallback.width = fallback.height = 1
        const c = fallback.getContext('2d')
        c.fillStyle = name === 'night' ? '#191b21' : '#808080'
        c.fillRect(0,0,1,1)
        t.image = fallback
        t.needsUpdate = true
        resolve(t)
      })
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      if (name === 'wood') t.colorSpace = THREE.SRGBColorSpace
      if (name === 'steel' || name === 'crust') t.flipY = false
      maps[name] = t
    })
  ))
  return {maps, ready}
}

const FRAG_HEAD = `
uniform sampler2D tDirt, tFluid, tExtra, tStat, tSteel, tCrust, tPatina;
uniform vec2 uTexel;
uniform float uTime, uHint;
uniform vec3 uGlint;
varying vec2 vGUv;
// 1セル離れた面の高さ。水の縁は表面張力で持ち上がる
vec2 relief(vec2 uv){
  vec4 a = texture2D(tDirt, uv);
  return vec2(a.r + .085*a.g + .14*a.a, smoothstep(.0,.085,texture2D(tFluid, uv).r));
}
`
const FRAG_LAYERS = `
vec2 gUv = vGUv;
vec2 metres = gUv * vec2(2.4,1.8);
#ifdef DETAIL
  // 視線と盛り上がりの交点を2回近似。剥がれた場所の地金は動かさない
  vec3 eyeW = (vec4(vViewPosition,0.) * viewMatrix).xyz;
  vec2 shift = eyeW.xz / max(eyeW.y,.2) * vec2(.0025,.00333);
  float layerH = texture2D(tDirt,gUv).r;
  gUv += shift * mix(layerH,texture2D(tDirt,gUv+shift*layerH).r,.65);
#endif
vec4 dA = texture2D(tDirt,gUv), dF = texture2D(tFluid,gUv), dX = texture2D(tExtra,gUv);
vec3 iron = texture2D(tSteel,metres*.43).rgb;
vec3 charTex = texture2D(tCrust,gUv*vec2(1.35,1.0125),-.45).rgb;
vec3 stain = texture2D(tPatina,metres*.47).rgb;
vec4 dS = texture2D(tStat,gUv + (charTex.rg-.5)*uTexel*1.65);
float thick=dA.r, thin=dA.g, grease=dA.b, sauce=dA.a, shine=dX.g, dmg=dX.r;
float water=dF.r*3.1875, foam=dF.g;
float wetM=smoothstep(.012,.18,water);
float fo=smoothstep(.025,.42,foam);
float grain=charTex.b-.5;
#ifdef DETAIL
  vec3 pits = texture2D(tCrust, metres*1.83).rgb;
  grain += .42*(pits.b-.5);
  charTex.rg += .33*(pits.rg-.5);
#endif
float blotch=clamp((stain.r-.22)*3.0+.24*(dS.a-.5),0.,1.);
float cuts = iron.b-.5;
vec2 stroke = (dX.ba*255.-128.)/127.;
float scrape = length(stroke)*(1.-shine*.85);
float heat = smoothstep(.18,.82,dS.a+.22*grain)*(1.-shine);
vec3 steel = mix(vec3(.43,.46,.51),vec3(.46,.34,.22),heat*.65);
steel = mix(steel, vec3(.64,.67,.7),shine*.8);
steel *= clamp(.88+.52*cuts+.19*blotch+.22*scrape,.42,1.32);
vec3 col = steel * mix(vec3(1.),vec3(.76,.55,.33),grease);
// 薄い焼き付きには地金が透ける。縁に煮詰まった褐色の膜を残す
float thinM = smoothstep(.04,.87,thin*(.88+.45*blotch+.72*grain));
float film = smoothstep(.0,.24,thin)*(1.-thinM);
float sauceM = smoothstep(.012,.58,sauce*(1.+grain));
float thickM = smoothstep(.04,.36,thick*(1.+grain));
float dirtM=max(thickM,max(thinM,sauceM));
col *= mix(vec3(1.),vec3(.48,.26,.11),film);
vec3 burnt = mix(vec3(.027,.013,.007),vec3(.145,.059,.018),blotch*blotch);
col = mix(col,burnt*clamp(1.+1.4*grain,.28,1.8),thinM*.96);
col = mix(col,mix(vec3(.096,.021,.005),vec3(.32,.088,.015),blotch),sauceM);
float crackW=.94+1.85*dmg;
float crackM=(1.-smoothstep(.18*crackW,crackW,dS.r*21.25+grain*.9)) * thickM;
float toast = clamp(.22+grain*1.65+.42*blotch-.31*thick+.12*dmg,0.,1.);
vec3 carbon = mix(vec3(.009,.006,.004),vec3(.099,.042,.014),toast*toast);
carbon += vec3(.085,.024,.004)*(1.-smoothstep(.15,.62,thick));
col=mix(col,carbon,thickM);
col=mix(col,vec3(.002,.001,.0008)+vec3(.097,.032,.008)*dmg*dmg,crackM);
vec2 dx=vec2(uTexel.x,0.), dz=vec2(0.,uTexel.y);
vec2 leftH=relief(gUv-dx), rightH=relief(gUv+dx), backH=relief(gUv-dz), frontH=relief(gUv+dz);
vec2 slope=vec2(leftH.x-rightH.x,backH.x-frontH.x);
float occlusion=clamp(1.+(4.*(thick+.085*thin+.14*sauce)-leftH.x-rightH.x-backH.x-frontH.x)*.48,.42,1.08);
vec2 rimDist=min(vGUv,1.-vGUv)*vec2(2.4,1.8);
if(abs(metres.y-.9)<.46 && gUv.x>.5) rimDist.x=1.;
if(abs(metres.x-1.2)<.46 && gUv.y>.5) rimDist.y=1.;
col*=occlusion*mix(.53,1.,smoothstep(0.,.042,min(rimDist.x,rimDist.y)));
// 炭の気泡、ソースと油膜の細かい照り、刃が走った方向の研ぎ目
vec2 metalN=(iron.rg-.5)*mix(.32,.105,shine)+stroke*.047*(1.-shine);
vec2 crustN=(charTex.rg-.5)*(.24+.85*thickM+.13*sauceM);
vec2 slopeW = mix(metalN,crustN,dirtM)+slope*.79;
float oil=clamp(grease*(.8+grain)+sauceM*.6,0.,1.);
float cleanR=mix(.30-.115*scrape-.14*cuts+.14*film,.105-.06*cuts,shine);
float dirtR=mix(.54,.245,oil)+grain*.21;
dirtR=mix(dirtR,.39-.14*blotch+.22*grain+.23*crackM,thickM);
float gRough=mix(cleanR,dirtR,dirtM);
float gMetal=(.91-.26*grease-.29*film)*(1.-dirtM);
// 表面のうねりと水際のレンズ。濁りは溶けたソースと油の濃度から取る
vec2 lip=vec2(leftH.y-rightH.y,backH.y-frontH.y);
vec2 ripples=vec2(sin(metres.x*92.+uTime*7.+grain),cos(metres.y*81.-uTime*6.+grain));
slopeW=mix(slopeW,.013*ripples+.035*crustN,wetM)+lip*.39;
float sediment=clamp(dF.a/max(dF.r,.022)*2.8,0.,1.);
col*=1.-.28*wetM;
col=mix(col,vec3(.19,.074,.019)*(.85+grain*.42),sediment*wetM*.88);
col=mix(col,vec3(.85,.87,.87)*(.82+.3*grain),fo*.93);
slopeW=mix(slopeW,(charTex.rg-.5)*.65,fo);
gRough=clamp(mix(mix(gRough,.065+.045*sediment,wetM),.41,fo),.065,.84);
gMetal*= (1.-wetM*.63)*(1.-fo);
vec3 nW=normalize(vec3(slopeW.x,1.,slopeW.y));
float dsc=clamp(thick*1.4+thin*.9+grease*.5+sauce*.8,0.,1.5);
vec3 gEmis=vec3(.1,.9,1.)*uHint*smoothstep(.4,.8,dsc)*(.35+.35*sin(uTime*6.));
diffuseColor.rgb=col;
`

// 屋台の長い作業灯。反射の幅は表面の粗さと連動する
const GLINT = `
{
  vec3 R=reflect(-normalize(vViewPosition),normal);
  vec3 L=normalize(mat3(viewMatrix)*uGlint);
  vec3 along=normalize(mat3(viewMatrix)*vec3(-uGlint.z,0.,uGlint.x));
  float offAxis=dot(R,cross(L,along));
  float strip=exp2(-offAxis*offAxis/(.0009+.15*gRough*gRough)-dot(R,along)*dot(R,along)*8.);
  float coat=mix(.034*oil+.075*thickM,.47,wetM)*(1.-crackM)*(1.-fo);
  totalEmissiveRadiance+=vec3(1.,.82,.61)*strip*coat*max(dot(L,R),0.);
}
`
export function makePlateMaterial(dirt, maps, high) {
  const mk = (buf, fmt = THREE.RGBAFormat) => { const t = new THREE.DataTexture(buf, dirt.W, dirt.H, fmt, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t }
  const tex = { dirt: mk(dirt.b0), fluid: mk(dirt.b1), extra: mk(dirt.b2), stat: mk(dirt.b3) }
  const u = { tDirt: { value: tex.dirt }, tFluid: { value: tex.fluid }, tExtra: { value: tex.extra }, tStat: { value: tex.stat }, tSteel: { value: maps.steel }, tCrust: { value: maps.crust }, tPatina: { value: maps.patina }, uTexel: { value: new THREE.Vector2(1 / dirt.W, 1 / dirt.H) }, uTime: { value: 0 }, uHint: { value: 0 }, uGlint: { value: new THREE.Vector3(0, 0.8, -0.6) } }
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.9, envMapIntensity: 1.05, defines: high ? { DETAIL: 1 } : {} })
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGUv; uniform sampler2D tDirt;')
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vGUv = vec2(uv.x, 1.0 - uv.y);
        #ifdef DETAIL
          vec4 layer = texture2D(tDirt,vGUv);
          transformed.y += .004*layer.r+.0008*layer.a;
        #endif
      `)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + FRAG_LAYERS)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix*vec4(nW,0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmis;\n' + GLINT)
  }
  m.customProgramCacheKey = () => 'griddle4'
  return { material: m, tex, u }
}

// ---------------------------------------------------------------- 夜の屋台
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }

export function buildEnv(renderer, night) {
  // 鉄板に映り込む「夜の屋台」。磨いた金属は映る物で金属に見えるので、暗い所と明るい所の差をはっきり作る
  const sc = new THREE.Scene()
  // 夜景を対数圧縮から戻す。PMREMを焼く一度だけ使う
  const street = new THREE.Mesh(new THREE.SphereGeometry(9, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { panorama: { value: night } },
    vertexShader: `varying vec2 panoUv;
      void main(){panoUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 panoUv; uniform sampler2D panorama;
      void main(){
        vec3 hdr=(exp2(texture2D(panorama,panoUv).rgb*10.)-1.)/16.;
        gl_FragColor=vec4(min(hdr,vec3(16.))*.67+vec3(.045,.061,.093),1.);
      }`
  }))
  street.rotation.set(-.42, .6, .38)
  sc.add(street)
  const glow = (x, y, z, w, h, c, k, map) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), map: map || null, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); return m }
  // 天幕の赤白の縞（裏から電球に照らされている）
  const st = canvasTex(256, 32, (c, w, h) => { for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#e8dccb' : '#b8281f'; c.fillRect(i * (w / 12), 0, w / 12, h) } })
  glow(0, 4.6, -3.2, 9, 1.6, 0xffffff, 0.29, st); glow(-3.4, 4.6, 0, 1.6, 7, 0xffffff, 0.23, st); glow(0, 5.6, 1.5, 9, 3, 0x5a1612, 0.2)
  // 屋台の蛍光灯（暖色）。鉄板の真ん中に細長い光の筋として映る位置
  glow(0, 3.1, -2.3, 4.4, 0.1, 0xffe2b8, 3.2); glow(-2.3, 3.2, 0.1, 3.6, 0.1, 0xffe2b8, 3)
  // 吊るした裸電球の列
  for (let i = -5; i <= 5; i++) glow(i * 0.75, 3.7 - Math.cos(i / 5 * 1.4) * 0.4, -2.6, 0.18, 0.18, 0xffb35a, 7)
  for (let i = -3; i <= 3; i++) glow(i * 1.1, 4.2, 2.8, 0.16, 0.16, 0xffa850, 8)
  for (let i = -3; i <= 3; i++) glow(-2.9, 3.8 - Math.cos(i / 3 * 1.2) * 0.3, i * 0.8, 0.17, 0.17, 0xffb35a, 6)
  // 遠くの祭りの明かり（地平の近く）と、紺の夜空
  const fc = [0xff8a3a, 0xffd28a, 0xff5030, 0x7aa0ff, 0xffb060]
  for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, r = 7.2; glow(Math.cos(a) * r, 0.4 + (i * 37 % 7) * 0.18, Math.sin(a) * r, 0.25, 0.25, fc[i % 5], 3 + (i % 3) * 2) }
  glow(1, 6.2, 1, 3.8, 2.1, 0xa0bbdb, 0.52)
  glow(-2.0, 4.0, -.18, 3.4, .095, 0xffedcf, 2.7)
  glow(2.7, 2.8, -2.3, 1.1, 3.2, 0xb0d9ff, .86)
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromScene(sc, 0.01); pm.dispose()
  sc.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose() }); st.dispose(); night.dispose()
  return rt.texture
}

export function buildStall(scene, glowTex, maps, high) {
  const g = new THREE.Group(); scene.add(g)
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc0c5cb, roughness: 1.32, metalness: .76, bumpMap:maps.steel, bumpScale:.36, roughnessMap:maps.patina })
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.55, metalness: 0.85, envMapIntensity: 0.9 })
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(rounded(w,h,d,.009), mat); m.position.set(x, y, z); g.add(m); return m }
  // 鉄板の本体（縁・排出口・回収容器）
  const rimH = 0.075, rt = 0.06
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xa89e8d, roughness: .39, metalness: .7, bumpMap: maps.steel, bumpScale:.46 })
  box(PW + rt * 2, rimH, rt, rimMat, 0, rimH / 2, -PD / 2 - rt / 2)   // 奥
  box(rt, rimH, PD, rimMat, -PW / 2 - rt / 2, rimH / 2, 0)    // 左
  // 手前（+Z）は排出口の幅だけあく
  const sw = (PW + rt * 2) / 2 - SLOT
  box(sw, rimH, rt, rimMat, -(SLOT + sw / 2), rimH / 2, PD / 2 + rt / 2); box(sw, rimH, rt, rimMat, SLOT + sw / 2, rimH / 2, PD / 2 + rt / 2)
  // 右（+X）も同じ
  const sd = PD / 2 - SLOT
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
  bin(0, PD / 2 + rt - 0.02, SLOT * 2 + 0.1, 0.3, 0); bin(PW / 2 + rt - 0.02, 0, SLOT * 2 + 0.1, 0.3, Math.PI / 2)
  // ステンレスの調理台（鉄板の下とまわり）
  box(3.4, 0.06, 2.9, steelMat, 0, -0.39, -0.05)
  box(2.54,.022,.33,steelMat,0,-.19,-1.14)
  for(const side of [-1,1]){
    if(side<0) box(.4,.036,2.52,steelMat,-1.47,-.196,-.09)
    else for(const end of [-1,1]) box(.4,.036,.71,steelMat,1.47,-.196,end*.86)
    box(.75,.036,.46,steelMat,side*.895,-.196,1.18)
  }
  box(3.4, 0.7, 0.05, steelMat, 0, -0.62, -1.5)
  // 排出口を避けた縁金と六角ボルト。座金・頭・溝ごとにまとめて描く
  const bolts = []
  for (const s of [-1,1]) {
    for (const x of [-1.12,-.56,0,.56,1.12]) if (s<0 || x) bolts.push([x,s*.93])
    for (const z of [-.77,-.52,0,.52,.77]) if (s<0 || z) bolts.push([s*1.23,z])
  }
  const boltLayer = (geo,mat,y) => {
    const m = new THREE.InstancedMesh(geo,mat,bolts.length), matrix = new THREE.Matrix4()
    bolts.forEach(([x,z],i)=>m.setMatrixAt(i,matrix.makeRotationY(i*4.78).setPosition(x,y,z)))
    g.add(m)
  }
  boltLayer(new THREE.CylinderGeometry(.022,.024,.004,14),darkSteel,.077)
  boltLayer(new THREE.CylinderGeometry(.014,.017,.012,6),steelMat,.084)
  boltLayer(new THREE.BoxGeometry(.021,.001,.003),darkSteel,.09)
  // 左奥の作業台は縦持ちでも画面に入る。木の棚板に調味料
  const timber = new THREE.MeshStandardMaterial({map:maps.wood,color:0xffd9af,roughness:.51})
  box(3.3,.06,.43,timber,0,-.008,-1.32)
  box(.32,.07,1.9,timber,-1.49,-.06,0)
  box(.033,.16,2,steelMat,-1.665,-.045,0)
  const jars = [[-1.24,-1.34,1],[-1.07,-1.33,.84],[-.87,-1.38,1.1],[.73,-1.33,.9],[.92,-1.36,1.2],[1.13,-1.34,.8],[-1.48,.54,.93],[-1.51,.36,1.13],[-1.46,.18,.84],[-1.48,-.66,1]]
  const layer = (geo,mat,colors,dy) => {
    const inst=new THREE.InstancedMesh(geo,mat,jars.length), matrix=new THREE.Matrix4(), col=new THREE.Color()
    jars.forEach(([x,z,h],i)=>{
      matrix.makeScale(1,h,1).setPosition(x,(x< -1.4 ? -.025 : .022)+dy*h,z)
      inst.setMatrixAt(i,matrix)
      if(colors) inst.setColorAt(i,col.setHex(colors[i%colors.length]))
    })
    g.add(inst)
  }
  const latex = new THREE.MeshStandardMaterial({roughness:.32})
  const profile = [[0,0],[.051,0],[.058,.008],[.058,.023],[.056,.03],[.056,.165],[.058,.172],[.054,.184],[.029,.204],[.027,.219],[0,.219]]
  layer(new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),20),latex,[0x471e11,0xcfac67,0x391c12,0x993d21,0xe4cf97],0)
  layer(new THREE.CylinderGeometry(.035,.036,.024,20),latex,[0xae321c,0xdacfab,0x312825],.217)
  layer(new THREE.CylinderGeometry(.006,.017,.053,12),latex,[0xaf3018,0xcfbfa1,0x282222],.254)
  layer(new THREE.CylinderGeometry(.057,.057,.056,20),latex,[0xc5ae85,0x923920,0x967d50],.092)
  layer(new THREE.PlaneGeometry(.28,.24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:shadowTex(),transparent:true,depthWrite:false}),null,.002)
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
  const val = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.28), new THREE.MeshStandardMaterial({ color: 0x66231b, roughness: 0.9 })); val.position.set(0, 2.32, -1.93); g.add(val)
  // 横の天幕（赤い布。上の電球に照らされて上ほど明るい、縦のひだ）
  const wallTex = canvasTex(512, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ad5732'); gr.addColorStop(0.35, '#72221a'); gr.addColorStop(1, '#2a0806'); c.fillStyle = gr; c.fillRect(0, 0, w, h)
    for (let i = 0; i < 22; i++) { const x = i * w / 22, g2 = c.createLinearGradient(x, 0, x + w / 22, 0); g2.addColorStop(0, 'rgba(0,0,0,.28)'); g2.addColorStop(0.5, 'rgba(255,190,140,.10)'); g2.addColorStop(1, 'rgba(0,0,0,.28)'); c.fillStyle = g2; c.fillRect(x, 0, w / 22, h) }
  })
  const wallM = new THREE.MeshStandardMaterial({ map: wallTex, emissive: 0xffffff, emissiveMap: wallTex, emissiveIntensity: 0.24, normalMap:maps.weave,normalScale:new THREE.Vector2(.35,.35), roughness: 0.95, side: THREE.DoubleSide })
  for (const sx of [-1, 1]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), wallM); side.position.set(sx * 2.25, 0.85, -0.3); side.rotation.y = Math.PI / 2; g.add(side) }
  // 地面
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.95; g.add(ground)
  // 電球の列（吊るして並ぶ）。色つきの光の玉
  const bulbs = []
  const bg = new THREE.SphereGeometry(.038,16,12).scale(1,1.18,1), bm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffca83).multiplyScalar(3.6) })
  for (let i = 0; i < 9; i++) { const x = -1.9 + i * 0.475, y = 1.78 - Math.sin((i / 8) * Math.PI) * 0.18, m = new THREE.Mesh(bg, bm); m.position.set(x, y, -1.5); g.add(m); bulbs.push(m) }
  // 横の天幕に沿って垂れる電球の列（画面の左右の端に暖かい光の粒）
  // 描画の回数を増やさないよう、玉は1つの InstancedMesh、光のにじみは1つの Points にまとめる
  const sideB = new THREE.InstancedMesh(bg, bm, 16), hp = new Float32Array(25 * 3), mt = new THREE.Matrix4()
  for (const sx of [-1, 1]) for (let i = 0; i < 8; i++) {
    const t = i / 7, z = -1.6 + t * 3.0, y = 1.15 - Math.sin(t * Math.PI) * 0.32, x = sx * 2.05, j = (sx > 0 ? 8 : 0) + i
    sideB.setMatrixAt(j, mt.makeTranslation(x, y, z)); hp.set([x, y, z], j * 3)
  }
  g.add(sideB)
  bulbs.forEach((b,i)=>b.position.toArray(hp,(16+i)*3))
  const sockets=new THREE.InstancedMesh(new THREE.CylinderGeometry(.017,.022,.052,12),darkSteel,25)
  const cord=new THREE.InstancedMesh(new THREE.CylinderGeometry(.003,.003,1.6,6),darkSteel,25)
  for(let i=0;i<25;i++){
    const x=hp[i*3],y=hp[i*3+1],z=hp[i*3+2]
    sockets.setMatrixAt(i,mt.makeTranslation(x,y+.058,z))
    cord.setMatrixAt(i,mt.makeTranslation(x,y+.88,z))
  }
  g.add(sockets,cord)
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3))
  g.add(new THREE.Points(hg, new THREE.PointsMaterial({ map: glowTex, color: 0xffa040, size: high ? .74 : .49, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: .43, blending: THREE.AdditiveBlending })))
  if(high) g.add(new THREE.Points(hg,new THREE.PointsMaterial({map:glowTex,color:0xffcb85,size:1.52,transparent:true,depthWrite:false,opacity:.14,blending:THREE.AdditiveBlending})))
  // 遠くの祭りの明かり（ぼけた光の玉）
  const spr = new THREE.Group(); g.add(spr)
  const sm = (c, s) => new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, depthWrite: false, opacity: 0.8, blending: THREE.AdditiveBlending })
  for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(sm([0xffa050, 0xffe0a0, 0xff6040, 0x80b0ff][i % 4])); const a = i / 26 * 6.283, rr = 5 + (i % 5); s.position.set(Math.cos(a) * rr * 0.9, 0.2 + (i % 7) * 0.35, -4 - Math.abs(Math.sin(a)) * 3); s.scale.setScalar(0.5 + (i % 4) * 0.35); spr.add(s) }
  return { group: g, bulbs }
}

export function glowTexture() { return canvasTex(64, 64, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h) }) }

// ---------------------------------------------------------------- 道具のモデル
// 局所座標: 前（進行方向）が +X、幅が Z、上が Y。原点が鉄板に触れる点。
export function buildTools(maps) {
  const M = (color, roughness, metalness=0, extra={}) => new THREE.MeshStandardMaterial({color,roughness,metalness,...extra})
  const steel=M(0xd1d7de,.26,.8,{bumpMap:maps.steel,bumpScale:.35})
  const edge=M(0xedf0f3,.16,.74), brass=M(0xc09253,.32,.68), dark=M(0x626465,.39,.69)
  const wood=M(0xffcf84,.42,0,{map:maps.wood,bumpMap:maps.wood,bumpScale:.033})
  const rubber=M(0x252a2a,.64), teal=M(0x33605e,.39)
  const T = {}
  const part = (parent,geo,mat,x,y,z=0,angle=0) => {
    const m=new THREE.Mesh(geo,mat)
    m.position.set(x,y,z); m.rotation.z=angle; parent.add(m)
    return m
  }
  const cyl=(r0,r1,h,seg=18)=>new THREE.CylinderGeometry(r0,r1,h,seg)
  function tool(name,hw){
    const root=new THREE.Group(), rig=new THREE.Group()
    root.add(rig); root.visible=false
    T[name]={root,rig,hw}
    return rig
  }
  // 刃先が原点。柄の軸は後ろへ上がり、先金を通して刃につながる
  function grip(blade,x,len,mat) {
    const shaft=new THREE.Group()
    shaft.position.set(x,.012,0); shaft.rotation.z=1.38; blade.add(shaft)
    const profile=[[.009,0],[.012,.055],[.021,.068],[.024,.084],[.02,len*.67],[.025,len-.027],[.023,len-.01],[.015,len],[0,len+.003]]
    part(shaft,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),18),mat,0,0)
    part(shaft,cyl(.016,.014,.063),dark,0,.03)
    part(shaft,cyl(.023,.021,.022),brass,0,.071)
    for(const y of [.09,len-.03]) part(shaft,cyl(.025,.025,.004),dark,0,y)
  }
  for(const small of [true,false]){
    const w=small ? .24 : .3, length=small ? .116 : .175
    const rig=tool(small ? 'scraper':'spatula',w/2)
    const blade=new THREE.Group()
    blade.rotation.z=small ? -.48 : -.25
    rig.add(blade)
    const face=rounded(length,.005,w,.002)
    const p=face.attributes.position
    const colors=new THREE.BufferAttribute(new Float32Array(p.count*3),3)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), z=p.getZ(i), f=.5-x/length
      p.setZ(i,z*(1-f*(small ? .13 : .47)))
      const grime=f*(.25+.23*Math.cos(z*131))
      colors.setXYZ(i,1-grime*.49,1-grime*.82,1-grime)
    }
    face.computeVertexNormals(); face.setAttribute('color',colors)
    const worn=steel.clone(); worn.vertexColors=true
    part(blade,face,worn,-length/2,.0026)
    part(blade,rounded(.009,.003,w,.001),edge,-.004,.004)
    part(blade,rounded(.038,.017,w*(small ? .84 : .52),.005),small ? dark : steel,-length+.015,.011)
    for(const z of [-1,1]) part(blade,cyl(.007,.008,.004,10),edge,-length+.016,.021,z*w*(small ? .32 : .19))
    grip(blade,-length+.02,small ? .22 : .27,wood)
  }
  for(const water of [true,false]){
    const name=water ? 'water':'cleaner', rig=tool(name,water ? .08 : .06)
    const b=new THREE.Group()
    b.rotation.z=-2.29; b.position.set(-.14,.32,0); rig.add(b)
    const body=water ? M(0xb8d0cd,.22,0,{transparent:true,opacity:.57,depthWrite:false}) : M(0xcfcda6,.35)
    const profile=[[0,-.112],[.045,-.112],[.054,-.099],[.055,-.073],[.051,-.06],[.051,.052],[.054,.065],[.052,.084],[.025,.125],[.022,.136],[0,.136]]
    part(b,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),22),body,0,0)
    for(const y of [-.074,.061]) part(b,cyl(.055,.055,.006),water ? steel : teal,0,y)
    part(b,cyl(.026,.027,.028),teal,0,.141)
    part(b,cyl(.009,.018,.035),water ? edge : rubber,0,.172)
    if(water) part(b,cyl(.048,.047,.087),M(0x89b1b0,.13,.24),0,.03)
    else part(b,cyl(.052,.052,.063),M(0xe8e2cd,.49),0,-.009)
    const tip=new THREE.Object3D()
    tip.position.set(0,.19,0); b.add(tip); T[name].tip=tip; T[name].bottle=b
  }
  {
    const rig=tool('ice',.11), block=iceBlock()
    T.ice.ice=part(rig,block.g.scale(.075,.07,.07),block.mat,0,.035)
  }
  for(const pad of [true,false]){
    const rig=tool(pad ? 'pad' : 'stone',pad ? .09 : .07)
    const scrub=M(pad ? 0x294b3b : 0x90877b,.93,0,{bumpMap:maps.crust,bumpScale:.23})
    part(rig,rounded(.15,pad ? .023 : .055,pad ? .18 : .14,.009),scrub,0,pad ? .012 : .028)
    if(pad) part(rig,rounded(.143,.032,.166,.009),M(0xc9ae73,.84,0,{bumpMap:maps.crust,bumpScale:.089}),0,.039)
    part(rig,rounded(.137,.012,.116,.006),dark,0,.061)
    for(const x of [-.05,.05]) part(rig,rounded(.022,.045,.038,.006),teal,x,.08)
    part(rig,rounded(.131,.032,.044,.015,2),rubber,0,.107)
    for(const x of [-.024,-.012,0,.012,.024]) part(rig,rounded(.005,.035,.046,.002),teal,x,.107)
  }
  {
    const rig=tool('squeegee',.25)
    const blade=new THREE.Group(); blade.rotation.z=-.45; rig.add(blade)
    part(blade,rounded(.046,.009,.5,.004),rubber,-.023,.005)
    part(blade,rounded(.039,.027,.493,.007),steel,-.06,.015)
    part(blade,rounded(.05,.034,.09,.008),teal,-.07,.02)
    grip(blade,-.074,.265,rubber)
  }
  {
    const rig=tool('cloth',.13)
    const cloth=M(0xfff5da,.94,0,{normalMap:maps.weave,normalScale:new THREE.Vector2(1.65,1.65)})
    T.cloth.mat=cloth
    for(let layer=0;layer<3;layer++){
      const g=new THREE.BoxGeometry(.199,.017,.255,16,2,20), p=g.attributes.position
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        const fold=.004*Math.sin(x*51+z*31)+.003*Math.sin(z*88-x*27)
        p.setXYZ(i,x+.004*Math.sin(z*55)+.005*layer,y+fold-.002*(z/.13)**6,z+.003*Math.cos(65*x+layer))
      }
      g.computeVertexNormals()
      part(rig,g,cloth,-.005,.012+.017*layer).rotation.y=.043*layer
    }
  }
  const stream = new THREE.Mesh(cyl(.008,.012,1,10),M(0xc8ddde,.055,.21,{transparent:true,opacity:.59,depthWrite:false}))
  stream.visible=false
  // 接地の影（ぼんやり）
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.55 })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.0015; shadow.renderOrder = 3
  return { T, stream, shadow }
}
function shadowTex() { return canvasTex(64, 64, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.8)'); gr.addColorStop(0.6, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h) }) }

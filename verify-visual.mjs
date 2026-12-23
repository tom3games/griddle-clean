// ブラウザなしで、描画データと物理の分離・バッファの再利用を検査する。
// 実際のWebGLのメモリと画面遷移は verify.mjs、描画時間は fps.mjs で測る。
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import * as THREE from 'three'
import { Dirt } from './js/dirt.js?v=4'
import { Fluid } from './js/fluid.js?v=4'
import { Debris } from './js/debris.js?v=4'
import { Particles } from './js/particles.js?v=4'
import { makePlateMaterial } from './js/scene.js?v=4'

const html=readFileSync('index.html','utf8')
for (const id of ['start','bStart','result','rbtns','bAgain','bShare','bDone','hud','qLo','qHi']) {
  assert.equal(html.split('id="'+id+'"').length,2,id)
}
for (const file of ['index.html',...readdirSync('js').map(name=>'js/'+name)]) {
  const code=readFileSync(file,'utf8')
  for (const match of code.matchAll(/\?v=(\d+)/g)) assert.equal(match[1],'4',file)
  for (const match of code.matchAll(/from '(\.\/[^']+)'/g)) assert(match[1].endsWith('?v=4'),file)
}

const files=readdirSync('tex').filter(s=>!s.startsWith('.'))
const bytes=files.reduce((n,f)=>n+statSync('tex/'+f).size,0)
assert(bytes<=6000000)
console.log(files.length,'textures,',bytes,'bytes')
for (const q of ['lo','hi']) {
  const d=new Dirt(q), fluid=new Fluid(d), scene=new THREE.Scene()
  const high=q==='hi', cap=high ? 900 : 520
  const crust=new THREE.Texture()
  const plate=makePlateMaterial(d,{crust},high)
  assert.equal(!!plate.material.defines.DETAIL,high)
  const debris=new Debris(scene,cap,crust,high ? d : null)
  const drops=new Particles(scene,high ? 520 : 260,false)
  const resources=()=>scene.children.flatMap(o=>[o,o.geometry,o.material,o.material.bumpMap,o.instanceMatrix])
  const initial=resources()
  const blade={active:true,x:0,z:0,px:-.035,pz:0,hx:1,hz:0,hw:.12,speed:1}
  for(let round=0;round<10;round++) {
    d.reset(7+round)
    fluid.reset()
    debris.clear()
    drops.clear()
    for(const f of d.foodSpec) debris.spawn(f.kind,f.x,f.z,f.size,{rot:f.rot,stuck:true})
    assert.equal(debris.alive,78)
    d.pack()
    assert(d.b2.every((v,k)=>k%4<2 || v===128))
    const s=d.scrape(-.4,0,.4,0,1,0,.12,{speed:1,K:8,power:1,erode:1,dust:1,thin:.5,grease:.1,sauce:.18})
    assert(s.crumbs.length<=5)
    d.pack()
    assert(d.b2.some((v,k)=>k%4===3 && v!==128))
    const before=d.sumDirt().sum
    d.b2.fill(128)
    assert.equal(d.sumDirt().sum,before)
    const chip=debris.spawn(0,0,0,.04,{variant:0})
    debris.step(1/60,[blade])
    assert(chip.roll>0 && chip.peel>0)
    const state=[chip.x,chip.y,chip.z,chip.vx,chip.vz]
    debris.sync()
    assert.deepEqual([chip.x,chip.y,chip.z,chip.vx,chip.vz],state)
    assert.equal(debris.shade.count,79)
    for(const m of debris.meshes) {
      assert(m.instanceMatrix.array.every(Number.isFinite))
      for(const a of Object.values(m.geometry.attributes)) assert(a.array.every(Number.isFinite))
    }
    assert(debris.meshes[0].instanceMatrix.array[13]>chip.th)
    for(let i=0;i<drops.cap*2;i++) drops.emit(0,.01,0,.1,-.5,0,.02,.9,.9,1,.45,1,1)
    drops.update(1/60,9.8)
    drops.update(1/60,9.8)
    assert(drops.vel[1]>0)
    assert.equal(drops.liveCount,drops.cap)
    for(let i=0;i<35;i++) drops.update(1/60,9.8)
    assert.equal(drops.liveCount,0)
    assert.equal(debris.pool.length+debris.items.length,cap)
    const after=resources()
    assert.equal(after.length,initial.length)
    after.forEach((r,i)=>assert.equal(r,initial[i]))
  }
  console.log(q,'10 resets OK')
}

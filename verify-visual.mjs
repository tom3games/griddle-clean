// ブラウザなしで、描画データと物理の分離・バッファの再利用を検査する。
// 実際のWebGLのメモリと画面遷移は verify.mjs、描画時間は fps.mjs で測る。
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import * as THREE from 'three'
import { Dirt } from './js/dirt.js?v=5'
import { Fluid } from './js/fluid.js?v=5'
import { Debris } from './js/debris.js?v=5'
import { Particles } from './js/particles.js?v=5'
import { makePlateMaterial } from './js/scene.js?v=5'

const html=readFileSync('index.html','utf8')
for (const id of ['start','bStart','result','rbtns','bAgain','bShare','bDone','hud','qLo','qHi']) {
  assert.equal(html.split('id="'+id+'"').length,2,id)
}
for (const file of ['index.html',...readdirSync('js').map(name=>'js/'+name)]) {
  const code=readFileSync(file,'utf8')
  for (const match of code.matchAll(/\?v=(\d+)/g)) assert.equal(match[1],'5',file)
  for (const match of code.matchAll(/from '(\.\/[^']+)'/g)) assert(match[1].endsWith('?v=5'),file)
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
  // 剥離判定と無関係な溝が区画の中にも通り、両側の傾きが深さに対応している
  d.reset(7)
  const relief=d.b3.slice()
  let inside=0
  for (let i=d.W+1;i<d.N-d.W-1;i++) {
    if (i%d.W===0 || i%d.W===d.W-1) continue
    const k=i*4
    assert.equal(relief[k+1],128+((relief[k+4]-relief[k-4])>>1))
    assert.equal(relief[k+2],128+((relief[k+4*d.W]-relief[k-4*d.W])>>1))
    if (relief[k]>80 && d.thick[i]>.4 &&
        [-1,1,-d.W,d.W].every(j=>d.plateId[i+j]===d.plateId[i])) inside++
  }
  assert(inside>100)
  const blade={active:true,x:0,z:0,px:-.035,pz:0,hx:1,hz:0,hw:.12,speed:1}
  for(let round=0;round<10;round++) {
    d.reset(7+round)
    if (!round) assert.deepEqual(d.b3,relief)
    else assert.notDeepEqual(d.b3,relief)
    fluid.reset()
    debris.clear()
    drops.clear()
    for(const f of d.foodSpec) debris.spawn(f.kind,f.x,f.z,f.size,{rot:f.rot,stuck:true})
    assert.equal(debris.alive,78)
    assert.deepEqual(debris.spawned,[0,40,22,16,0])
    assert.equal(debris.remaining().w,314)
    debris.sync()
    const leaves=debris.meshes.filter(m=>m.material.transparent && m.geometry.type==='PlaneGeometry')
    assert.equal(leaves.reduce((sum,m)=>sum+m.count,0),10)
    for (const m of leaves) {
      const colors=m.geometry.attributes.color
      assert.equal(colors.itemSize,4)
      assert(colors.array.some((v,i)=>i%4===3 && v<.6))
    }
    let flat=0
    const scale=new THREE.Vector3(), matrix=new THREE.Matrix4()
    for (const m of debris.meshes.filter(m=>m.geometry.type==='TubeGeometry')) {
      for (let i=0;i<m.count;i++) {
        m.getMatrixAt(i,matrix)
        scale.setFromMatrixScale(matrix)
        if (scale.y<.4*scale.x) flat++
      }
    }
    assert.equal(flat,20)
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

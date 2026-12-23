// 粒子。crumbs=焦げの粉・水しぶき（硬い粒・重力あり）、soft=蒸気・粉煙（柔らかい丸・上へ広がる）。上限つきのリング。
import * as THREE from 'three'

export class Particles {
  constructor(scene, cap, soft, plumeMap=null) {
    this.cap = cap; this.soft = soft; this.liveCount = 0; this.head = 0
    this.pos = new Float32Array(cap * 3); this.size = new Float32Array(cap); this.alpha = new Float32Array(cap); this.col = new Float32Array(cap * 3)
    this.vel = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.max = new Float32Array(cap); this.grow = new Float32Array(cap); this.s0 = new Float32Array(cap); this.a0 = new Float32Array(cap)
    const g = this.geo = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage))
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 800 }, plume: { value: plumeMap } }, transparent: true, depthWrite: false,
      defines: plumeMap ? { TURBULENCE: 1 } : {},
      vertexShader: 'attribute float aSize;attribute float aAlpha;attribute vec3 aColor;varying float vA;varying vec3 vC;varying vec2 scroll;uniform float uScale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=max(1.,aSize*uScale/(-mv.z));vA=aAlpha;vC=aColor;scroll=position.xz+vec2(position.y*.3,-position.y*.6);}',
      fragmentShader: soft
        ? `varying float vA; varying vec3 vC; varying vec2 scroll;
           uniform sampler2D plume;
           void main(){
             vec2 p=gl_PointCoord-.5;
             float d=length(p)*2.;
             float a=vA*(1.-smoothstep(.08,1.,d));
             #ifdef TURBULENCE
               float n=texture2D(plume,p*.66+scroll).r;
               a*=smoothstep(.22,.52,n)*1.48;
             #else
               a*=.78+.22*sin(p.x*13.+p.y*8.+scroll.x*9.);
             #endif
             if(a<.003) discard;
             gl_FragColor=vec4(vC,a);
           }`
        : `varying float vA; varying vec3 vC;
           void main(){
             vec2 p=gl_PointCoord*2.-1.;
             float r=dot(p,p);
             if(r>1. || vA<.001) discard;
             if(vC.b>.5){
               vec2 h=p+vec2(.29,.38);
               float gloss=1.-smoothstep(.02,.24,dot(h,h));
               float rim=smoothstep(.43,.94,r);
               gl_FragColor=vec4(vC*(.38+.59*rim)+vec3(.88,.81,.69)*gloss,vA*(.38+.45*rim+.58*gloss));
             } else gl_FragColor=vec4(vC*(1.3-p.y*.6),vA);
           }`,
    })
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = soft ? 5 : 4; scene.add(this.pts)
    this.alive = new Uint8Array(cap)
  }
  emit(x, y, z, vx, vy, vz, size, r, g, b, life, alpha = 1, grow = 0) {
    const i = this.head; this.head = (this.head + 1) % this.cap
    const p = i * 3
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z; this.vel[p] = vx; this.vel[p + 1] = vy; this.vel[p + 2] = vz
    this.col[p] = r; this.col[p + 1] = g; this.col[p + 2] = b
    this.s0[i] = size; this.size[i] = size; this.a0[i] = alpha; this.alpha[i] = alpha; this.life[i] = life; this.max[i] = life; this.grow[i] = grow; this.alive[i] = 1
  }
  update(dt, gravity) {
    let live = 0
    for (let i = 0; i < this.cap; i++) {
      if (!this.alive[i]) continue
      const p = i * 3; this.life[i] -= dt
      if (this.life[i] <= 0) { this.alive[i] = 0; this.alpha[i] = 0; this.size[i] = 0; continue }
      live++
      const t = this.life[i] / this.max[i]
      if (this.soft) {
        this.vel[p] += .36*dt*Math.sin(i*3.4+this.pos[p+1]*22); this.vel[p] *= 0.985; this.vel[p + 2] *= 0.985; this.vel[p + 1] += 0.25 * dt
        this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - t)); this.alpha[i] = this.a0[i] * Math.min(1, (1 - t) * 6) * t
      } else {
        this.vel[p + 1] -= gravity * dt
        const bead=this.col[p+2]>.5
        const floor=bead ? this.s0[i]*.46 : .003
        if (this.pos[p+1]<floor && this.vel[p+1]<0 && Math.abs(this.pos[p])<1.2 && Math.abs(this.pos[p+2])<.9) {
          const heat=bead ? this.grow[i] : 0
          this.vel[p+1]=Math.max(-this.vel[p+1]*(.35+.34*heat),.28*heat*t)
          this.vel[p]*=.6+.37*heat
          this.vel[p+2]*=.6+.37*heat
          this.pos[p+1]=floor
        }
        if(bead) this.size[i]=this.s0[i]*(.42+.58*t)
        this.alpha[i] = this.a0[i] * Math.min(1, t * 4)
      }
      if (this.pos[p + 1] < -0.6) { this.alive[i] = 0; this.alpha[i] = 0; this.size[i] = 0; continue }
      this.pos[p] += this.vel[p] * dt; this.pos[p + 1] += this.vel[p + 1] * dt; this.pos[p + 2] += this.vel[p + 2] * dt
    }
    this.pts.visible = live>0
    this.liveCount = live
    const a = this.geo.attributes; a.position.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = a.aColor.needsUpdate = true
  }
  clear() { this.liveCount=0; this.pts.visible=false; this.alive.fill(0); this.alpha.fill(0); this.size.fill(0); this.geo.attributes.aAlpha.needsUpdate = true; this.geo.attributes.aSize.needsUpdate = true }
}

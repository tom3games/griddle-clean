// 粒子。crumbs=焦げの粉・水しぶき（硬い粒・重力あり）、soft=蒸気・粉煙（柔らかい丸・上へ広がる）。上限つきのリング。
import * as THREE from 'three'

export class Particles {
  constructor(scene, cap, soft) {
    this.cap = cap; this.soft = soft; this.n = 0; this.head = 0
    this.pos = new Float32Array(cap * 3); this.size = new Float32Array(cap); this.alpha = new Float32Array(cap); this.col = new Float32Array(cap * 3)
    this.vel = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.max = new Float32Array(cap); this.grow = new Float32Array(cap); this.s0 = new Float32Array(cap); this.a0 = new Float32Array(cap)
    const g = this.geo = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage))
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 800 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute float aSize;attribute float aAlpha;attribute vec3 aColor;varying float vA;varying vec3 vC;uniform float uScale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=max(1.,aSize*uScale/(-mv.z));vA=aAlpha;vC=aColor;}',
      fragmentShader: soft
        ? 'varying float vA;varying vec3 vC;void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.;float a=vA*smoothstep(1.,.1,d);a*=.75+.25*sin(p.x*9.+p.y*7.);if(a<.003)discard;gl_FragColor=vec4(vC,a);}'
        : 'varying float vA;varying vec3 vC;void main(){vec2 p=abs(gl_PointCoord-.5);if(max(p.x,p.y)>.46)discard;gl_FragColor=vec4(vC,vA);}',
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
        this.vel[p] *= 0.985; this.vel[p + 2] *= 0.985; this.vel[p + 1] += 0.25 * dt
        this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - t)); this.alpha[i] = this.a0[i] * Math.min(1, (1 - t) * 6) * t
      } else {
        this.vel[p + 1] -= gravity * dt
        if (this.pos[p + 1] < 0.003 && this.vel[p + 1] < 0 && Math.abs(this.pos[p]) < 1.2 && Math.abs(this.pos[p + 2]) < 0.9) { this.vel[p + 1] *= -0.35; this.vel[p] *= 0.6; this.vel[p + 2] *= 0.6; this.pos[p + 1] = 0.003 }
        this.alpha[i] = this.a0[i] * Math.min(1, t * 4)
      }
      if (this.pos[p + 1] < -0.6) { this.alive[i] = 0; this.alpha[i] = 0; this.size[i] = 0; continue }
      this.pos[p] += this.vel[p] * dt; this.pos[p + 1] += this.vel[p + 1] * dt; this.pos[p + 2] += this.vel[p + 2] * dt
    }
    this.liveCount = live
    const a = this.geo.attributes; a.position.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = a.aColor.needsUpdate = true
  }
  clear() { this.alive.fill(0); this.alpha.fill(0); this.size.fill(0); this.geo.attributes.aAlpha.needsUpdate = true; this.geo.attributes.aSize.needsUpdate = true }
}

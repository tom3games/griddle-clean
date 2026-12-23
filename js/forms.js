import * as THREE from 'three'

// 直方体の各面に短い面取りを設け、角に細い反射を出す
export function rounded(w, h, d, radius, segments = 1) {
  const n = 2 * segments + 1, g = new THREE.BoxGeometry(2, 2, 2, n, n, n)
  const p = g.attributes.position, normal = g.attributes.normal
  const v = new THREE.Vector3(), core = new THREE.Vector3()
  const r = Math.min(w/2, h/2, d/2, radius)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p,i)
    core.set(Math.sign(v.x),Math.sign(v.y),Math.sign(v.z))
    v.addScaledVector(core,-1/n).normalize()
    normal.setXYZ(i,v.x,v.y,v.z)
    p.setXYZ(i,core.x*(w/2-r)+r*v.x,core.y*(h/2-r)+r*v.y,core.z*(d/2-r)+r*v.z)
  }
  return g
}

// 透明な芯、白濁した角。背面を再描画せず反射を残す
export function iceBlock() {
  const g = rounded(1,1,1,.16,3), p = g.attributes.position
  const tint = new THREE.BufferAttribute(new Float32Array(p.count*4),4)
  for (let i = 0; i < p.count; i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    const frost = THREE.MathUtils.clamp((Math.hypot(x,y,z)-.64)*5+.09*Math.sin(x*24+z*21),0,1)
    tint.setXYZW(i,.53+.39*frost,.8+.17*frost,1,.23+.55*frost)
    p.setXYZ(i,x+.018*Math.cos(y*8+z*4),y+.015*Math.sin(z*7+x*5),z+.012*Math.sin(x*9+y))
  }
  g.setAttribute('color',tint)
  const mat = new THREE.MeshStandardMaterial({ vertexColors:true, transparent:true, depthWrite:false, roughness:.095 })
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      diffuseColor.a = min(.94,diffuseColor.a + .65*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.) + .55*length(totalSpecular));
      #include <opaque_fragment>`)
  }
  return {g,mat}
}

import * as THREE from 'three';
import { GLSL_NOISE } from './noise.js';

const WAVES = /* glsl */ `
uniform float uT; uniform float uAmp; uniform float uFade; uniform float uFoam;
// four directional swells: returns height, xz slope
vec3 swell(vec2 p){ vec3 r=vec3(0.); vec4 W[5];
 W[0]=vec4(.31,.95,.115,.42);W[1]=vec4(-.62,.78,.19,.25);W[2]=vec4(.83,.55,.33,.13);W[3]=vec4(-.12,.99,.57,.075);W[4]=vec4(.6,-.8,.83,.045);
 for(int i=0;i<5;i++){float k=W[i].z,a=W[i].w*uAmp,f=k*dot(W[i].xy,p)+uT*sqrt(9.8*k)*.8;r.x+=a*sin(f);r.yz+=a*k*cos(f)*W[i].xy;}
 return r;}`;
/** Ocean: displaced swell + procedural ripples, depth-based colour, shoreline and hull foam. shoreZ: land is z<shoreZ. */
export function makeWater({ rect, size = 1600, seg = 260, amp = 1, shoreZ = 0, shallow = '#3fb3a6', deep = '#0e4a5c', hulls = [], center = [0, 500], fade = 1e9, foam = 1 } = {}) {
  const U = { uT: { value: 0 }, uAmp: { value: amp }, uFade: { value: fade }, uFoam: { value: foam }, shoreZ: { value: shoreZ }, cS: { value: new THREE.Color(shallow) }, cD: { value: new THREE.Color(deep) }, hulls: { value: Array.from({ length: 6 }, (_, i) => new THREE.Vector4(...(hulls[i] ?? [0, 9999, 1, 1]))) }, hrot: { value: Array.from({ length: 6 }, (_, i) => hulls[i]?.[4] ?? 0) } };
  const g = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2); const a = g.attributes.position;
  if (rect) for (let i = 0; i < a.count; i++) { a.setX(i, (a.getX(i) * rect[0]) / 2 + center[0]); a.setZ(i, (a.getZ(i) * rect[1]) / 2 + center[1]); }
  else for (let i = 0; i < a.count; i++) { const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2.4); a.setX(i, (f(a.getX(i)) * size) / 2 + center[0]); a.setZ(i, (f(a.getZ(i)) * size) / 2 + center[1]); }
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.1, metalness: 0, envMapIntensity: 1.25 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + WAVES)
      .replace('#include <begin_vertex>', 'vec3 transformed=position; vW=(modelMatrix*vec4(position,1.)).xyz; float wf=exp(-pow(distance(vW.xz,cameraPosition.xz)/uFade,2.));transformed.y+=swell(vW.xz).x*wf; vW.y+=transformed.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform float shoreZ;uniform vec3 cS,cD;uniform vec4 hulls[6];uniform float hrot[6];float foam_;\n${GLSL_NOISE}${WAVES}
      float rip(vec2 p){return vn2(p*.9+uT*vec2(.5,.7))*.5+vn2(p*2.3-uT*vec2(.9,.4))*.28+vn2(p*5.1+uT*vec2(.4,-1.3))*.14+vn2(p*11.+uT*1.6)*.07;}`)
      .replace('#include <color_fragment>', `
      float d=vW.z-shoreZ+fbm2(vW.xz*.03)*26.-13.; vec3 sw=swell(vW.xz);
      float dep=1.-exp(-max(d,0.)*.0125); float patch_=fbm2(vW.xz*.022);
      vec3 col=mix(cS,cD,clamp(dep*1.15-.05+(patch_-.5)*.35,0.,1.)); col=mix(col,vec3(.72,.66,.47),smoothstep(9.,-3.,d)*.6);
      col+=cS*.35*min(1.,uFoam*.8)*smoothstep(.1,.75,sw.x)*(.4+.6*dep);
      float n=fbm2(vW.xz*.55+uT*.12), n2=fbm2(vW.xz*1.9-uT*.2);
      float band=.5+.5*sin(d*.75+uT*1.1+n*5.); foam_=smoothstep(11.,0.,d)*smoothstep(.55,.95,band*.5+n2*.75);
      foam_+=smoothstep(.62,.8,n*.6+sw.x*.55)*smoothstep(.45,.7,n2)*.6;
      for(int i=0;i<6;i++){vec2 q=vW.xz-hulls[i].xy;float cr=cos(hrot[i]),sr=sin(hrot[i]);q=vec2(cr*q.x-sr*q.y,sr*q.x+cr*q.y)/hulls[i].zw;float e=length(q);
        foam_+=smoothstep(1.32,1.,e)*smoothstep(.36,.62,n2*.75+.25*n)*.9; col*=1.-.45*smoothstep(1.5,.95,e);}
      foam_=clamp(foam_*uFoam,0.,1.); diffuseColor.rgb=mix(col*.62,vec3(.92,.93,.9),foam_*.85);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.09,.8,foam_);')
      .replace('#include <normal_fragment_maps>', `
      { float dist=length(vViewPosition); float fall=1./(1.+dist*.012); vec2 e=vec2(.06+dist*.0012,0.);float c0=rip(vW.xz);
        vec2 gr=vec2(rip(vW.xz+e.xy)-c0,rip(vW.xz+e.yx)-c0)/e.x*.34*fall; vec3 sw2=swell(vW.xz);
        vec3 wn=normalize(vec3(-sw2.y*1.3-gr.x,1.,-sw2.z*1.3-gr.y)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`);
  };
  const w = new THREE.Mesh(g, m); w.receiveShadow = true; w.frustumCulled = false;
  w.userData.tick = (t) => (U.uT.value = t); w.userData.U = U; return w;
}
/** Matching CPU swell height so hulls ride the same water. */
export function swellAt(x, z, t, amp = 1) {
  const W = [[0.31, 0.95, 0.115, 0.42], [-0.62, 0.78, 0.19, 0.25], [0.83, 0.55, 0.33, 0.13]];
  return W.reduce((s, [a, b, k, A]) => s + A * amp * Math.sin(k * (a * x + b * z) + t * Math.sqrt(9.8 * k) * 0.8), 0);
}

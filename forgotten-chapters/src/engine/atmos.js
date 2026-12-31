import * as THREE from 'three';
import { SKIES, outdoor } from './sky.js';
import { makeWater } from './water.js';
import { V } from './kit.js';
import { rng, lerp } from './noise.js';

Object.assign(SKIES, {
  moonlit: { zenith: '#050b1c', mid: '#0e2140', horizon: '#2a4a6b', sun: '#a9c6ea', cloud: '#5d7797', shade: '#0d1a30', cover: 0.54, sunI: 1.7, ambI: 0.95, fog: 0.00075, stars: 1, moon: 0.052 },
  tropic: { zenith: '#2f79b0', mid: '#8fc3d2', horizon: '#ecdcb8', sun: '#ffe4b4', cloud: '#fff6e6', shade: '#a7b4ba', cover: 0.55, sunI: 3.5, ambI: 0.8, fog: 0.00032 },
  vintage: { zenith: '#5c8aa0', mid: '#b5c4b4', horizon: '#f6d29a', sun: '#ffd596', cloud: '#fff0d4', shade: '#b39f8c', cover: 0.52, sunI: 3.9, ambI: 0.72, fog: 0.0011 },
  brooding: { zenith: '#2a3b4b', mid: '#5b7280', horizon: '#c3a988', sun: '#ffd2a0', cloud: '#a7a9a8', shade: '#36414c', cover: 0.42, sunI: 2.2, ambI: 0.7, fog: 0.0007 },
  evening: { zenith: '#16233f', mid: '#4a5273', horizon: '#f0995c', sun: '#ff9d58', cloud: '#e79a78', shade: '#3c3c58', cover: 0.5, sunI: 2.6, ambI: 0.62, fog: 0.0005 },
  tempest: { zenith: '#141e2a', mid: '#2f3f4b', horizon: '#6a7d83', sun: '#bfd0d6', cloud: '#5d6b74', shade: '#1a242e', cover: 0.3, sunI: 1.1, ambI: 0.8, fog: 0.0065 },
  firstlight: { zenith: '#3f6d95', mid: '#c9b8b0', horizon: '#ffc583', sun: '#ffc27a', cloud: '#ffd9b6', shade: '#9d7f86', cover: 0.55, sunI: 3.2, ambI: 0.72, fog: 0.00034 },
});
const SEA = { moonlit: ['#123a55', '#04101f'], tropic: ['#2fb6b4', '#0a5a78'], vintage: ['#3fb0a8', '#125a6a'], brooding: ['#2b7280', '#0b3344'], evening: ['#2d5a74', '#0c2238'], tempest: ['#2f5a62', '#0e2229'], firstlight: ['#3f9aa2', '#0f4560'] };

let noiseT;
/** tileable fbm in RG, billow in B */
function noiseTex() {
  if (noiseT) return noiseT; const N = 256, d = new Uint8Array(N * N * 4), R = rng(11), oct = (P) => { const L = Array.from({ length: P * P }, () => R()); return (x, y) => { const fx = (x / N) * P, fy = (y / N) * P, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), q = (a, b) => L[((b + P) % P) * P + ((a + P) % P)]; return lerp(lerp(q(i, j), q(i + 1, j), s), lerp(q(i, j + 1), q(i + 1, j + 1), s), t); }; };
  const mk = () => [4, 8, 16, 32, 64, 128].map(oct), A = mk(), B = mk(), C = mk(), f = (O, x, y, b) => O.reduce((s, o, i) => s + (b ? 1 - Math.abs(o(x, y) * 2 - 1) : o(x, y)) * 0.5 ** (i + 1), 0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = (y * N + x) * 4; d[k] = 255 * Math.min(1, Math.max(0, (f(A, x, y) - 0.5) * 1.9 + 0.5)); d[k + 1] = 255 * Math.min(1, Math.max(0, (f(B, x, y) - 0.5) * 1.9 + 0.5)); d[k + 2] = 255 * Math.min(1, f(C, x, y, 1) * 1.05); d[k + 3] = 255; }
  noiseT = new THREE.DataTexture(d, N, N); noiseT.wrapS = noiseT.wrapT = THREE.RepeatWrapping; noiseT.minFilter = THREE.LinearMipmapLinearFilter; noiseT.magFilter = THREE.LinearFilter; noiseT.generateMipmaps = true; noiseT.needsUpdate = true; return noiseT;
}
/** Permanent cloud volumes made from lit, soft-edged billows. Add banks, sheets of mist or towers, then update(t, cam) every frame. */
export class Clouds {
  constructor({ light = '#ffffff', shade = '#7f8c9a', max = 900, fog, fogD = 0.0004 } = {}) {
    this.q = []; this.max = max; const g = (this.g = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.a = [A('iP'), A('iM')];
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { tDepth: { value: null }, res: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 1000 }, sunV: { value: V(0, 1, 0) }, N: { value: noiseTex() }, L: { value: new THREE.Color(light) }, D: { value: new THREE.Color(shade) }, F: { value: new THREE.Color(fog ?? '#ffffff') }, fd: { value: fogD }, t: { value: 0 }, gain: { value: 1 }, glowP: { value: new THREE.Vector4(0, 0, 0, 0) }, glowC: { value: new THREE.Color('#8fe8ff') } },
      vertexShader: 'attribute vec4 iP,iM;varying vec2 u;varying vec4 vM;varying float vZ,vR,vG;varying vec2 up;uniform vec4 glowP;void main(){u=position.xy;vM=iM;vR=iP.w;vec4 mv=modelViewMatrix*vec4(iP.xyz,1.);mv.xy+=position.xy*vec2(iP.w*iM.z,iP.w);vZ=mv.z;vec3 g=(viewMatrix*vec4(glowP.xyz,1.)).xyz;vG=glowP.w/(1.+dot(mv.xyz-g,mv.xyz-g)*.0006);up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xy+1e-4);gl_Position=projectionMatrix*mv;}',
      fragmentShader: `uniform sampler2D tDepth,N;uniform vec2 res;uniform float near,far,fd,t,gain;uniform vec3 sunV,L,D,F,glowC;varying vec2 u,up;varying vec4 vM;varying float vZ,vR,vG;
      void main(){float r=dot(u,u);if(r>1.)discard;float z=texture2D(tDepth,gl_FragCoord.xy/res).x;float sz=(near*far)/((far-near)*z-far);float soft=clamp((vZ-sz)/(vR*.5),0.,1.)*smoothstep(near*2.,vR*.7+near*2.,-vZ);if(soft<=.003)discard;
        vec2 q=u*.21*vec2(vM.z,1.)/max(1.,vM.z*.6)+vec2(vM.x*7.3,vM.x*3.1);vec3 a=texture2D(N,q+vec2(t*.0011,0.)).rgb,b=texture2D(N,q*2.7-vec2(t*.002,t*.0007)).rgb;
        float n=a.r*.62+b.b*.38,body=1.-r;float d=smoothstep(.36,.95,body*.62+n*.8-.12);if(d<.004)discard;
        vec3 nn=normalize(vec3(u+(vec2(a.g,b.r)-.5)*1.5,sqrt(max(body,0.))*.9+.15));float l=clamp(dot(nn,sunV)*.5+.5,0.,1.);float lit=l*l*.85+.15*dot(u,up)+.12;float thin=pow(1.-d,2.)*pow(clamp(-sunV.z,0.,1.),2.);
        vec3 c=mix(D,L,clamp(lit*mix(.75,1.25,b.b)+thin*.5+vM.w,0.,1.35));c+=glowC*vG*(.35+.65*n);float al=d*vM.y*soft*gain;float fo=1.-exp(vZ*fd);c=mix(c,F,fo);gl_FragColor=vec4(c*al,al);}` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.layers.set(1);
  }
  /** x,y,z,size, {a alpha, wide aspect, tint brighten} */
  add(x, y, z, s, { a = 0.9, wide = 1.25, tint = 0 } = {}) { this.q.push([x, y, z, s, (x * 0.137 + z * 0.071 + y * 0.31 + this.q.length * 0.618) % 1, a, wide, tint]); return this; }
  /** heaped cumulus: flat base, billowing crown */
  heap(x, y, z, s, seed = 1, o = {}) { const R = rng(seed * 7919 + 3), n = o.n ?? 16; for (let i = 0; i < n; i++) { const k = i / n, a = R() * 6.283, r = Math.sqrt(R()) * s * (1.25 - 0.55 * k), sz = s * R.range(0.42, 0.8) * (1 - 0.25 * k); this.add(x + Math.cos(a) * r * 1.3, y + sz * 0.45 + k * s * (o.tall ?? 0.85) * R.range(0.5, 1.1), z + Math.sin(a) * r, sz, { a: R.range(0.75, 1), tint: (k - 0.5) * 0.35, ...o }); } return this; }
  update(t, cam) {
    const m = cam.matrixWorld.elements, cx = m[12], cy = m[13], cz = m[14], fx = -m[8], fy = -m[9], fz = -m[10], L = []; for (const c of this.q) { const d = (c[0] - cx) * fx + (c[1] - cy) * fy + (c[2] - cz) * fz; if (d > -c[3]) L.push([d, c]); } L.sort((a, b) => b[0] - a[0]); const n = Math.min(this.max, L.length), o = L.length - n; for (let i = 0; i < n; i++) { const c = L[i + o][1]; this.a[0].setXYZW(i, c[0], c[1], c[2], c[3]); this.a[1].setXYZW(i, c[4], c[5], c[6], c[7]); } this.a.forEach((a) => (a.needsUpdate = true)); this.g.instanceCount = n; this.mat.uniforms.t.value = t;
  }
}
/** open ocean + sky + sun + clouds; tick(t, cam) keeps the sea centred under the camera while its waves stay fixed in the world */
export function openSea(renderer, { sky = 'tropic', sun = [-60, 40, 80], amp = 1, size = 9000, area = 40, center = [0, 60, 0], foam = 0.7, fogD, seg = 240, fade = 700, colors, map = 2048, rough } = {}) {
  const scene = new THREE.Scene(), env = outdoor(scene, renderer, { sky, sun, area, center, map, ground: (colors ?? SEA[sky])[1] }), p = env.preset, [sh, de] = colors ?? SEA[sky]; const sea = makeWater({ size, seg, amp, shoreZ: -1e6, shallow: sh, deep: de, center: [0, 0], fade, foam }); scene.add(sea);
  const clouds = new Clouds({ light: p.cloud, shade: p.shade, fog: new THREE.Color(p.horizon).lerp(new THREE.Color(p.mid), 0.4), fogD: fogD ?? p.fog }); scene.add(clouds.mesh);
  return { scene, env, sea, clouds, sunDir: env.dir, tick: (t, cam) => { env.tick(t); sea.userData.tick(t); sea.position.set(cam.position.x, 0, cam.position.z); clouds.update(t, cam); }, follow: (x, y, z) => { env.sun.target.position.set(x, y, z); env.sun.position.set(x, y, z).addScaledVector(env.dir, area * 3); env.sun.target.updateMatrixWorld(); } };
}

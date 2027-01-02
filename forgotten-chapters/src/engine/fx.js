import * as THREE from 'three';
import { GLSL_NOISE, rng } from './noise.js';

/** Soft, lit, noise-eroded particle volume. All motion is a pure function of time, so any frame can be rendered alone. */
export class Puffs {
  constructor(max = 700) {
    this.p = []; this.max = max;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.a = { pos: A('iPos', 4), col: A('iCol', 4), misc: A('iMisc', 4) };
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { tDepth: { value: null }, res: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 1000 }, sunV: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: new THREE.Color('#ffd9a8') }, amb: { value: new THREE.Color('#8d98a3') } },
      vertexShader: `attribute vec4 iPos,iCol,iMisc;varying vec2 u;varying vec4 vC,vM;varying float vZ,vR;
      void main(){u=position.xy;vC=iCol;vM=iMisc;vR=iPos.w;float a=iMisc.x*6.28;mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));vec4 mv=modelViewMatrix*vec4(iPos.xyz,1.);mv.xy+=position.xy*iPos.w;vZ=mv.z;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: GLSL_NOISE + `uniform sampler2D tDepth;uniform vec2 res;uniform float near,far;uniform vec3 sunV,sunC,amb;varying vec2 u;varying vec4 vC,vM;varying float vZ,vR;
      void main(){float r=length(u);if(r>1.)discard;
        float z=texture2D(tDepth,gl_FragCoord.xy/res).x;float sz=(near*far)/((far-near)*z-far);
        float soft=clamp((vZ-sz)/(vR*.6+.02),0.,1.);if(soft<=0.)discard;
        float age=vM.y;
        if(vM.w>.5){ // spark / glow
          float g=pow(1.-r,2.2);gl_FragColor=vec4(vC.rgb*g*vC.a*soft,0.);return;}
        vec3 q=vec3(u*1.35,vM.x*41.+age*.9);float n=fbm3(q*1.7),n1=fbm3(q*4.1+n);
        float body=1.-r*r;float dens=smoothstep(.12,.62,body*.95+(n-.5)*1.25+(n1-.5)*.5-age*.18);
        vec3 N=normalize(vec3(u*1.1+(vec2(n1,fbm3(q*4.1+9.+n))-.5)*1.7,sqrt(max(body,0.))+.25));
        float l=clamp(dot(N,sunV)*.55+.45,0.,1.);float rim=pow(clamp(1.-body,0.,1.),2.)*clamp(-sunV.z,0.,1.);
        vec3 c=vC.rgb*(amb*.75+sunC*(l*l*1.25+rim*.7))*mix(.72,1.1,n);
        float heat=vM.z*smoothstep(.25,.85,body*.7+n*.55);
        c=mix(c,mix(vec3(1.6,.28,.04),vec3(7.,3.6,1.2),heat),clamp(heat*1.6,0.,1.));
        float a=dens*vC.a*soft;gl_FragColor=vec4(c*a,a);}`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.g = g;
  }
  /** one puff: o origin, v velocity, t birth, life, s0->s1 size, col, a alpha, heat, drag, rise, wind */
  puff(q) { this.p.push({ drag: 1.4, rise: 0.4, wind: [0, 0, 0], heat: 0, a: 0.8, col: '#d8d2c6', glow: 0, g: 0, ...q, c: new THREE.Color(q.col ?? '#d8d2c6') }); return this; }
  /** steady column, e.g. funnel or fire smoke */
  column({ o, rate = 6, from = -14, to = 60, seed = 1, spread = 0.5, up = 3, life = 9, s0 = 1, s1 = 7, wind = [1.2, 0, 0.4], ...r }) {
    const R = rng(seed);
    for (let t = from; t < to; t += 1 / rate) this.puff({ o: [o[0] + R.range(-spread, spread), o[1], o[2] + R.range(-spread, spread)], v: [R.range(-0.4, 0.4), up * R.range(0.8, 1.2), R.range(-0.4, 0.4)], t, life: life * R.range(0.8, 1.2), s0, s1: s1 * R.range(0.75, 1.25), drag: 0.35, wind, ...r });
    return this;
  }
  /** muzzle blast along dir */
  muzzle(t, o, d, k = 1, seed = 1, { n = 26, col = '#e6ded0' } = {}) {
    const R = rng(seed);
    this.puff({ o: [o[0] + d[0] * 1.2 * k, o[1] + d[1] * k, o[2] + d[2] * 1.2 * k], v: [0, 0, 0], t, life: 0.16, s0: 4.5 * k, s1: 6 * k, glow: 1, col: '#ffb45c', a: 2.6 });
    for (let i = 0; i < n; i++) {
      const u = i / n, sp = (2 + 26 * (1 - u)) * k * R.range(0.7, 1.1), j = 0.17 + 0.3 * u;
      this.puff({ o, v: [d[0] * sp + R.range(-j, j) * sp, d[1] * sp + R.range(-j, j) * sp, d[2] * sp + R.range(-j, j) * sp], t: t + R() * 0.05, life: R.range(1.6, 4.2), s0: 0.5 * k, s1: R.range(2.2, 4.6) * k, heat: u < 0.55 ? 1 : 0, heatT: 0.2, col, a: 0.75, drag: 4.2, rise: 0.5, wind: [0.9, 0.1, 0.3] });
    }
    return this;
  }
  /** shell burst on masonry: flash, fireball, dust skirt, sparks */
  burst(t, o, k = 1, seed = 1, { col = '#b7a283' } = {}) {
    const R = rng(seed);
    this.puff({ o, v: [0, 0, 0], t, life: 0.2, s0: 7 * k, s1: 11 * k, glow: 1, col: '#ffa24a', a: 3 });
    for (let i = 0; i < 34; i++) { const a = R() * 6.28, e = R.range(-0.1, 1.25), sp = R.range(3, 17) * k; this.puff({ o, v: [Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp, Math.abs(Math.sin(a)) * Math.cos(e) * sp * 0.8], t: t + R() * 0.05, life: R.range(2.4, 6), s0: 0.9 * k, s1: R.range(3.6, 7.6) * k, heat: i < 13 ? 1 : 0, heatT: 0.38, col: i % 3 ? col : '#5d554c', a: 0.85, drag: 2.3, rise: 0.75, wind: [1.1, 0.2, 0.5] }); }
    for (let i = 0; i < 26; i++) { const a = R() * 6.28, sp = R.range(8, 26) * k; this.puff({ o, v: [Math.cos(a) * sp, R.range(4, 22) * k, Math.sin(a) * sp * 0.7 + 4], t, life: R.range(0.5, 1.4), s0: 0.34 * k, s1: 0.08 * k, glow: 1, col: '#ff9a3d', a: 5, drag: 0.6, g: 14 }); }
    return this;
  }
  /** water plume */
  splash(t, o, k = 1, seed = 1) {
    const R = rng(seed);
    for (let i = 0; i < 26; i++) { const j = R.range(-1, 1), l = R.range(-1, 1); this.puff({ o, v: [j * 2.4 * k, R.range(5, 17) * k, l * 2.4 * k], t: t + R() * 0.07, life: R.range(1, 1.9), s0: 0.5 * k, s1: R.range(1.4, 2.7) * k, col: '#eef6f4', a: 0.8, drag: 0.7, g: 10, rise: 0 }); }
    return this;
  }
  /** floating dust / embers in a volume */
  motes({ n = 60, box = [[-4, 0, -4], [4, 5, 4]], col = '#ffd9a0', size = 0.018, a = 1.2, seed = 4, up = 0.05 }) { this.m = [...(this.m ?? []), { n, box, c: new THREE.Color(col), size, a, up, R: rng(seed), list: null }]; return this; }
  update(t, cam) {
    const out = [], v = new THREE.Vector3();
    for (const q of this.p) {
      const tau = t - q.t; if (tau < 0 || tau > q.life) continue;
      const age = tau / q.life, f = (1 - Math.exp(-q.drag * tau)) / q.drag;
      const x = q.o[0] + q.v[0] * f + q.wind[0] * tau, y = q.o[1] + q.v[1] * f + q.rise * tau + q.wind[1] * tau - 0.5 * q.g * tau * tau, z = q.o[2] + q.v[2] * f + q.wind[2] * tau;
      const s = q.s0 + (q.s1 - q.s0) * (1 - Math.pow(1 - age, 2.2));
      const al = q.glow ? q.a * (1 - age) ** 1.5 : q.a * Math.min(1, tau / 0.05) * (1 - age) ** 1.25;
      out.push([x, y, z, s, q.c, al, (q.o[0] * 7.3 + q.t * 13.7 + q.v[1]) % 1, age * 3, q.heat ? q.heat * Math.exp(-tau / (q.heatT ?? 0.3) * 1.6) * (tau < (q.heatT ?? 0.3) * 3 ? 1 : 0) : 0, q.glow]);
    }
    for (const m of this.m ?? []) {
      m.list ??= Array.from({ length: m.n }, () => [m.R(), m.R(), m.R(), m.R()]);
      const [lo, hi] = m.box;
      for (const [a, b, c, d] of m.list) { const w = (x) => x - Math.floor(x); const y = w(b + t * m.up * (0.5 + d)); out.push([lo[0] + (hi[0] - lo[0]) * w(a + Math.sin(t * 0.4 + d * 9) * 0.03), lo[1] + (hi[1] - lo[1]) * y, lo[2] + (hi[2] - lo[2]) * w(c + Math.cos(t * 0.3 + a * 9) * 0.03), m.size * (0.5 + d), m.c, m.a * (0.4 + 0.6 * Math.sin(t * 1.3 + d * 40) ** 2) * Math.sin(Math.PI * y), d, 0, 0, 1]); }
    }
    cam.updateMatrixWorld();
    for (const o of out) o.d = v.set(o[0], o[1], o[2]).applyMatrix4(cam.matrixWorldInverse).z;
    out.sort((a, b) => a.d - b.d); const n = Math.min(out.length, this.max), st = out.length - n;
    for (let i = 0; i < n; i++) { const o = out[st + i]; this.a.pos.setXYZW(i, o[0], o[1], o[2], o[3]); this.a.col.setXYZW(i, o[4].r, o[4].g, o[4].b, o[5]); this.a.misc.setXYZW(i, o[6], o[7], o[8], o[9]); }
    this.g.instanceCount = n; for (const k in this.a) this.a[k].needsUpdate = true;
  }
}
/** soft light shaft (additive prism) from a window; lives on the fx layer */
export function shaft(w, h, len, { col = '#ffd6a0', a = 0.16 } = {}) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(col) }, a: { value: a }, t: { value: 0 }, tDepth: { value: null }, res: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 100 } },
    vertexShader: 'varying vec2 u;varying vec3 w;varying float z;void main(){u=uv;w=(modelMatrix*vec4(position,1.)).xyz;vec4 v=viewMatrix*vec4(w,1.);z=v.z;gl_Position=projectionMatrix*v;}',
    fragmentShader: GLSL_NOISE + 'uniform sampler2D tDepth;uniform vec2 res;uniform float near,far,a,t;uniform vec3 c;varying vec2 u;varying vec3 w;varying float z;void main(){float d=texture2D(tDepth,gl_FragCoord.xy/res).x;float sz=(near*far)/((far-near)*d-far);float s=clamp((z-sz)/.8,0.,1.);float e=smoothstep(0.,.22,u.x)*smoothstep(1.,.78,u.x)*smoothstep(0.,.55,u.y)*smoothstep(1.,.93,u.y);gl_FragColor=vec4(c*a*e*s*(.55+.9*fbm3(w*1.1+vec3(t*.12,-t*.07,0.))),1.);}' });
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, len), m); p.position.z = (i / 4 - 0.5) * h; p.layers.set(1); g.add(p); }
  g.userData.tick = (t) => (m.uniforms.t.value = t); g.userData.mat = m; return g;
}

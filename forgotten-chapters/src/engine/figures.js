import * as THREE from 'three';
import { mat, M } from './materials.js';
import { mesh, lathe, rbox, tube, V } from './kit.js';

const SKIN = { a: '#8a5a3c', b: '#5f3a26', c: '#6f4630', p: '#c99374' };
/** pleated robe: lathe whose hem is modulated into folds */
function robe(r0, r1, h, folds, seed = 0, y0 = 0.05) {
  const N = 72, R = 16, g = new THREE.BufferGeometry(), P = [], I = [];
  for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) {
    const v = j / R, a = (i / N) * Math.PI * 2, hem = Math.pow(1 - v, 1.4);
    const r = (r1 + (r0 - r1) * Math.pow(1 - v, 1.25)) * (1 + hem * 0.11 * Math.sin(a * folds + seed + Math.sin(a * 3 + seed) * 1.3));
    P.push(Math.sin(a) * r, y0 + v * h, Math.cos(a) * r * 0.8);
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 16);

/** Stylised human. Returns a Group with .rig {torso, head, armL, armR, foreL, foreR, legL, legR}; faces +Z. */
export function figure({ kind = 'guard', skin = 'a', robeCol = '#e8ddc6', coat = '#3a2a22', trim = true, turbanCol = '#e9dfc9', turbanBand = '#8f2f26', beard = '#1d1512', seed = 1, dagger = true, sash = '#7e2a24' } = {}) {
  const g = new THREE.Group(), rig = {}; const sk = mat(SKIN[skin] ?? skin, { kind: 'leather', rough: 0.58, bump: 0.0015, scale: 0.5, local: true });
  const cl = (c) => M.cloth(c), gold = M.gold(true), sailor = kind === 'sailor', officer = kind === 'officer', trousers = sailor || officer;
  const torso = (rig.torso = new THREE.Group()); torso.position.y = 0.92; g.add(torso);
  const main = cl(sailor ? '#e9e4d8' : officer ? '#1d2636' : robeCol);
  // legs
  for (const s of [-1, 1]) {
    const L = (rig[s < 0 ? 'legL' : 'legR'] = new THREE.Group()); L.position.set(s * 0.1, 0.92, 0); g.add(L);
    if (trousers) { const m = mesh(new THREE.CylinderGeometry(0.1, sailor ? 0.125 : 0.085, 0.84, 18), cl(officer ? '#e6e0d2' : '#ece7da'), L, 0, -0.42, 0); m.scale.z = 0.95; }
    const f = mesh(rbox(0.1, 0.07, 0.26, 0.035), trousers ? mat('#17110d', { rough: 0.35, local: true }) : mat('#5a3820', { kind: 'leather', rough: 0.6, local: true }), L, 0, -0.885, 0.05);
    f.castShadow = true;
  }
  if (!trousers) { rig.robe = mesh(robe(0.31, 0.2, 0.98, 9, seed), main, g); }
  // torso
  const t = mesh(lathe([[0.17, -0.06], [0.185, 0.05], [0.2, 0.2], [0.215, 0.36], [0.19, 0.47], [0.09, 0.545], [0.06, 0.57]], 36), main, torso); t.scale.z = 0.7;
  if (officer) { for (let i = 0; i < 5; i++) for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.012, 10, 8), gold, torso, s * 0.055, 0.08 + i * 0.085, 0.142 - Math.abs(i - 3.4) * 0.004); const sk2 = mesh(lathe([[0.25, -0.24], [0.2, 0.0], [0.19, 0.06]], 32), main, torso); sk2.scale.z = 0.75; mesh(new THREE.TorusGeometry(0.178, 0.018, 8, 30).rotateX(Math.PI / 2), gold, torso, 0, 0.03, 0).scale.z = 0.72; for (const s of [-1, 1]) { const e = mesh(rbox(0.13, 0.025, 0.09, 0.012), gold, torso, s * 0.17, 0.485, 0); e.rotation.z = -s * 0.3; } }
  if (sailor) { const c = mesh(rbox(0.3, 0.02, 0.2, 0.01), cl('#23406a'), torso, 0, 0.5, -0.07); c.rotation.x = -0.45; mesh(new THREE.ConeGeometry(0.03, 0.18, 10), cl('#14161c'), torso, 0, 0.35, 0.145).rotation.x = Math.PI - 0.1; }
  if (!trousers) {
    if (coat) { // open outer cloak (bisht) with gilt edge
      const c = mesh(lathe([[0.36, -0.82], [0.3, -0.45], [0.245, 0.0], [0.24, 0.3], [0.235, 0.44], [0.13, 0.54]], 44, 0.42, Math.PI * 2 - 0.84), cl(coat), torso); c.scale.z = 0.82;
      if (trim) for (const s of [-1, 1]) { const pts = [[0.36, -0.82], [0.3, -0.45], [0.245, 0], [0.24, 0.3], [0.235, 0.44], [0.13, 0.54]].map(([r, y]) => V(s * Math.sin(0.42) * r, y, Math.cos(0.42) * r * 0.82)); mesh(tube(pts, 0.011, 30, 6), gold, torso); }
    }
    const b = mesh(new THREE.TorusGeometry(0.19, 0.032, 10, 36).rotateX(Math.PI / 2), cl(sash), torso, 0, 0.06, 0); b.scale.set(1, 1.5, 0.74);
    if (dagger) { mesh(tube([V(0.0, 0.17, 0.165), V(0, 0.08, 0.175), V(0.015, 0.0, 0.18), V(0.075, -0.06, 0.17)], 0.024, 16, 10), mat('#c9b79a', { kind: 'metal', metal: 0.9, rough: 0.35, local: true }), torso); mesh(new THREE.SphereGeometry(0.034, 12, 10), gold, torso, 0, 0.18, 0.165); }
  }
  // head
  const head = (rig.head = new THREE.Group()); head.position.y = 0.6; torso.add(head);
  mesh(cap(0.052, 0.07), sk, head, 0, -0.01, 0);
  const sk1 = mesh(new THREE.SphereGeometry(0.115, 28, 22), sk, head, 0, 0.145, 0); sk1.scale.set(0.9, 1.12, 1);
  const jaw = mesh(new THREE.SphereGeometry(0.08, 22, 16), sk, head, 0, 0.082, 0.026); jaw.scale.set(0.95, 0.9, 1);
  const nose = mesh(new THREE.ConeGeometry(0.02, 0.062, 10), sk, head, 0, 0.14, 0.118); nose.rotation.x = -0.32; mesh(new THREE.SphereGeometry(0.0185, 12, 10), sk, head, 0, 0.117, 0.125);
  const hair = mat(beard, { kind: 'fabric', rough: 0.9, local: true });
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.021, 12, 10), sk, head, s * 0.104, 0.14, 0).scale.set(0.5, 1.2, 0.9);
    mesh(new THREE.SphereGeometry(0.0165, 14, 12), mat('#e9e2d6', { rough: 0.25, local: true }), head, s * 0.04, 0.158, 0.0935);
    mesh(new THREE.SphereGeometry(0.0095, 12, 10), mat('#120c09', { rough: 0.12, local: true }), head, s * 0.0395, 0.157, 0.1035);
    const lid = mesh(new THREE.SphereGeometry(0.0185, 14, 8, 0, 6.3, 0, 1.25), sk, head, s * 0.04, 0.1595, 0.0935); lid.rotation.x = 0.25;
    const br = mesh(cap(0.0065, 0.03), hair, head, s * 0.041, 0.184, 0.104); br.rotation.set(0, 0, Math.PI / 2 + s * 0.1);
  }
  if (beard !== 'none') {
    const bd = mesh(new THREE.SphereGeometry(0.088, 24, 16, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), hair, head, 0, 0.1, 0.028); bd.scale.set(1.04, 1.18, 1.02);
    const mu = mesh(tube([V(-0.045, 0.092, 0.09), V(-0.02, 0.104, 0.112), V(0, 0.101, 0.117), V(0.02, 0.104, 0.112), V(0.045, 0.092, 0.09)], 0.009, 16, 8), hair, head); mu.scale.y = 1;
    mesh(cap(0.006, 0.03), mat('#7a3f32', { rough: 0.5, local: true }), head, 0, 0.0875, 0.1125).rotation.z = Math.PI / 2;
  } else mesh(cap(0.006, 0.034), mat('#7a3f32', { rough: 0.5, local: true }), head, 0, 0.082, 0.105).rotation.z = Math.PI / 2;
  // headgear
  if (sailor) { const st = mat('#d5b981', { kind: 'fabric', rough: 0.85, local: true }); const h = new THREE.Group(); h.position.set(0, 0.235, -0.01); h.rotation.x = -0.14; head.add(h); mesh(lathe([[0.112, -0.01], [0.112, 0.06], [0.1, 0.075], [0, 0.077]], 32), st, h); mesh(lathe([[0.108, -0.012], [0.195, -0.005], [0.197, 0.005], [0.108, 0.002]], 36), st, h); mesh(new THREE.CylinderGeometry(0.1145, 0.1145, 0.026, 32, 1, true), mat('#15151a', { rough: 0.5, side: 2, local: true }), h, 0, 0.012, 0); mesh(rbox(0.03, 0.12, 0.005, 0.002), cl('#15151a'), h, 0.07, -0.05, -0.1); }
  else if (officer) { const w = cl('#e9e3d3'); const h = new THREE.Group(); h.position.set(0, 0.215, 0); head.add(h); mesh(lathe([[0.118, 0], [0.12, 0.05], [0.09, 0.11], [0.03, 0.14], [0, 0.142]], 32), w, h); const br = mesh(lathe([[0.112, 0.01], [0.17, -0.012], [0.172, -0.006], [0.112, 0.022]], 36), w, h); br.scale.z = 1.12; mesh(new THREE.CylinderGeometry(0.1205, 0.1205, 0.022, 32, 1, true), gold, h, 0, 0.022, 0); mesh(new THREE.ConeGeometry(0.014, 0.05, 10), gold, h, 0, 0.16, 0); }
  else {
    const h = new THREE.Group(); h.position.set(0, 0.215, -0.005); h.rotation.x = -0.1; head.add(h); const tc = cl(turbanCol), bc = cl(turbanBand);
    for (let i = 0; i < 6; i++) { const T = mesh(new THREE.TorusGeometry(0.108 - Math.abs(i - 2) * 0.008, 0.026, 10, 36).rotateX(Math.PI / 2), i % 3 === 1 ? bc : tc, h, 0, 0.0 + i * 0.019, 0); T.rotation.set(0.16 * Math.sin(i * 2.1), 0, 0.2 * Math.cos(i * 2.1 + seed)); }
    mesh(new THREE.SphereGeometry(0.1, 24, 14, 0, 6.3, 0, 1.6), tc, h, 0, 0.055, 0).scale.y = 0.95;
    const tl = mesh(rbox(0.06, 0.24, 0.012, 0.005), tc, h, 0.05, -0.1, -0.12); tl.rotation.x = 0.12;
    if (kind === 'royal') { mesh(new THREE.OctahedronGeometry(0.026), mat('#1c8a63', { rough: 0.08, metal: 0.1, local: true, emissive: '#0c4a34', ei: 0.4 }), h, 0, 0.06, 0.13); mesh(new THREE.TorusGeometry(0.029, 0.006, 8, 20), gold, h, 0, 0.06, 0.128); const pl = mesh(new THREE.ConeGeometry(0.02, 0.15, 10), cl('#efe6d2'), h, 0, 0.15, 0.115); pl.rotation.x = 0.12; }
  }
  // arms
  for (const s of [-1, 1]) {
    const A = new THREE.Group(); A.position.set(s * 0.215, 0.43, 0); torso.add(A); const sleeve = cl(sailor ? '#e9e4d8' : officer ? '#1d2636' : coat || robeCol);
    mesh(cap(0.062, 0.2), sleeve, A, 0, -0.13, 0); const F = new THREE.Group(); F.position.y = -0.28; A.add(F);
    mesh(new THREE.CylinderGeometry(0.056, trousers ? 0.05 : 0.088, 0.2, 16), sleeve, F, 0, -0.09, 0); if (officer) mesh(new THREE.TorusGeometry(0.052, 0.007, 6, 20).rotateX(Math.PI / 2), gold, F, 0, -0.16, 0);
    mesh(cap(0.033, 0.07), sk, F, 0, -0.21, 0); const hd = mesh(new THREE.SphereGeometry(0.043, 16, 12), sk, F, 0, -0.275, 0.004); hd.scale.set(0.8, 1.15, 0.65);
    for (let i = 0; i < 4; i++) { const f = mesh(cap(0.0095, 0.045), sk, F, (i - 1.5) * 0.017, -0.325, 0.008); f.rotation.x = -0.35; } const th = mesh(cap(0.011, 0.035), sk, F, -s * 0.038, -0.285, 0.018); th.rotation.z = -s * 0.5;
    A.rotation.z = s * 0.1; F.rotation.x = -0.18; rig[s < 0 ? 'armL' : 'armR'] = A; rig[s < 0 ? 'foreL' : 'foreR'] = F;
  }
  g.rig = rig; return g;
}
/** idle breathing and weight shift */
export function idle(f, t, s = 0) { const r = f.rig; r.torso.scale.y = 1 + 0.006 * Math.sin(t * 2.1 + s); r.head.rotation.y = 0.12 * Math.sin(t * 0.5 + s * 3) + (f.look ?? 0); r.torso.rotation.z = 0.012 * Math.sin(t * 0.8 + s); }
export function run(f, t, k = 1) {
  const w = t * 9.5 * k, r = f.rig, s = Math.sin(w); r.legL.rotation.x = s * 0.75; r.legR.rotation.x = -s * 0.75; r.armL.rotation.x = -s * 0.8; r.armR.rotation.x = s * 0.8; r.foreL.rotation.x = r.foreR.rotation.x = -1.25; r.torso.rotation.x = 0.2; f.position.y = Math.abs(Math.cos(w)) * 0.06;
  if (r.robe) { r.robe.rotation.x = 0.1 + 0.05 * s; r.robe.scale.z = 1.15 + 0.12 * Math.abs(s); }
}
export function rifle() {
  const g = new THREE.Group(), w = M.teakV(true), s = M.steel(true);
  mesh(rbox(0.04, 0.42, 0.055, 0.018), w, g, 0, 0.21, 0); mesh(rbox(0.034, 0.62, 0.04, 0.014), w, g, 0, 0.66, 0.006); mesh(new THREE.CylinderGeometry(0.0105, 0.013, 0.78, 12), s, g, 0, 0.92, 0.024); mesh(rbox(0.036, 0.13, 0.06, 0.01), s, g, 0, 0.42, 0.004); for (const y of [0.66, 0.88]) mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 12), M.brass(true), g, 0, y, 0.012); mesh(rbox(0.006, 0.3, 0.022, 0.002), s, g, 0, 1.44, 0.03); return g;
}
/** guard standing at attention with a grounded rifle in the right hand */
export function sentry(o = {}) { const f = figure({ kind: 'guard', coat: null, robeCol: '#e4d8bf', turbanCol: '#a63a2c', turbanBand: '#d8b25a', sash: '#8c2d25', ...o }); const r = rifle(); r.position.set(0.36, 0, 0.12); f.add(r); f.rig.armR.rotation.set(-0.3, 0, 0.28); f.rig.foreR.rotation.x = -0.45; f.rifle = r; const b = mesh(tube([V(-0.16, 0.47, 0.06), V(0, 0.3, 0.165), V(0.15, 0.1, 0.12)], 0.02, 16, 8), mat('#4a2c18', { kind: 'leather', rough: 0.5, local: true }), f.rig.torso); b.scale.z = 1; return f; }

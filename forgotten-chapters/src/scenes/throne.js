import * as THREE from 'three';
import { mat, M } from '../engine/materials.js';
import { Batch, mesh, rbox, lathe, cloth, V, tube } from '../engine/kit.js';
import { indoor } from '../engine/sky.js';
import { Puffs, shaft } from '../engine/fx.js';
import { figure, sentry, idle } from '../engine/figures.js';
import { keyLight, glow, archWall, checker, carpetTex, carve, lantern } from '../engine/room.js';
import { rng, lerp, easeInOut, easeOut, smooth, wob } from '../engine/noise.js';

function throneChair() {
  const g = new THREE.Group(), b = new Batch(), T = M.teakV(true), G = M.gold(true), R = mat('#8c2a24', { kind: 'fabric', rough: 0.8, local: true });
  b.put('rbox', T, 1.06, 0.12, 0.86, 0, 0.44, 0); b.put('rbox', R, 0.9, 0.13, 0.74, 0, 0.54, 0.04); b.put('rbox', T, 0.98, 1.5, 0.09, 0, 1.24, -0.4); b.put('rbox', R, 0.62, 0.92, 0.07, 0, 1.12, -0.34); b.put('rbox', G, 0.7, 0.03, 0.05, 0, 1.6, -0.34); b.put('rbox', G, 0.7, 0.03, 0.05, 0, 0.65, -0.34); for (const s of [-1, 1]) b.put('rbox', G, 0.03, 0.96, 0.05, s * 0.34, 1.12, -0.34);
  for (const s of [-1, 1]) { for (const z of [-0.36, 0.34]) { b.put('cyl', T, 0.055, 0.44, 0.055, s * 0.46, 0.22, z); b.put('sph', G, 0.07, 0.06, 0.07, s * 0.46, 0.06, z); } b.put('rbox', T, 0.1, 0.07, 0.8, s * 0.49, 0.86, 0); b.put('cyl', T, 0.04, 0.38, 0.04, s * 0.49, 0.66, 0.32); b.put('sph', G, 0.075, 0.07, 0.09, s * 0.49, 0.89, 0.39); b.put('cyl', T, 0.05, 1.75, 0.05, s * 0.49, 1.3, -0.4); b.put('sph', G, 0.07, 0.1, 0.07, s * 0.49, 2.24, -0.4); carve(b, G, 0.1, 1.3, s * 0.42, 1.25, -0.35, { step: 0.11 }); }
  carve(b, G, 0.72, 0.14, 0, 1.76, -0.35, { step: 0.12 }); for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; b.put('sph', G, 0.042, 0.05, 0.035, Math.cos(a) * 0.4, 1.98 + Math.sin(a) * 0.3, -0.4); } b.put('sph', T, 0.4, 0.29, 0.05, 0, 1.98, -0.4); b.put('sph', mat('#1c8a63', { rough: 0.08, local: true, emissive: '#0c4a34', ei: 0.5 }), 0.06, 0.075, 0.04, 0, 2.08, -0.34); b.put('sph', G, 0.085, 0.1, 0.035, 0, 2.08, -0.35); b.build(g); return g;
}
/** Blend a standing robe into a seated one: rings run waist, lap, knees, shins instead of straight down. */
const SEAT = [[0, 0.71, 0, 0, 0.2, 0.145], [0.14, 0.62, 0.03, 0.7, 0.245, 0.15], [0.34, 0.575, 0.2, 1.4, 0.262, 0.1], [0.48, 0.545, 0.35, 0.85, 0.262, 0.115], [0.6, 0.45, 0.4, 0.15, 0.262, 0.115], [1, 0.05, 0.41, 0, 0.3, 0.14]];
function sitRobe(m, k) {
  const p = m.geometry.attributes.position, N = 72, R = 16; m.userData.stand ??= p.array.slice(); const A = m.userData.stand;
  for (let j = 0; j <= R; j++) {
    const s = 1 - j / R; let q = 0; while (q < SEAT.length - 2 && s > SEAT[q + 1][0]) q++; const a = SEAT[q], b = SEAT[q + 1], f = smooth(0, 1, (s - a[0]) / (b[0] - a[0])), [, y, z, tilt, rx, rw] = a.map((v, i) => lerp(v, b[i], f));
    for (let i = 0; i <= N; i++) {
      const o = (j * (N + 1) + i) * 3, th = (i / N) * Math.PI * 2, fold = 1 + 0.1 * Math.pow(s, 1.6) * Math.sin(th * 9 + Math.sin(th * 3 + 1) * 1.3), front = Math.max(0, Math.cos(th));
      const dip = -0.035 * front * Math.exp(-Math.pow(Math.sin(th) / 0.35, 2)) * smooth(0.1, 0.35, s) * (1 - smooth(0.62, 1, s)), w = Math.cos(th) * rw * fold + dip;
      p.array[o] = lerp(A[o], Math.sin(th) * rx * fold, k); p.array[o + 1] = lerp(A[o + 1], y + Math.sin(tilt) * w, k); p.array[o + 2] = lerp(A[o + 2], z + Math.cos(tilt) * w, k);
    }
  }
  p.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingSphere();
}
function turbanProp() { const g = new THREE.Group(), f = figure({ kind: 'royal' }); const h = f.rig.head.children[f.rig.head.children.length - 1]; h.position.set(0, 0.06, 0); h.rotation.set(0, 0, 0); g.add(h); h.children.filter((c) => c.geometry.type !== 'TorusGeometry').forEach(() => {}); const cu = mesh(new THREE.SphereGeometry(0.23, 28, 16), mat('#7a211d', { kind: 'fabric', rough: 0.7, local: true }), g, 0, -0.03, 0); cu.scale.set(1, 0.32, 1); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; mesh(new THREE.ConeGeometry(0.02, 0.09, 8), M.gold(true), g, Math.cos(a) * 0.23, -0.07, Math.sin(a) * 0.23); } mesh(lathe([[0.2, 0], [0.2, 0.03], [0.05, 0.08], [0.035, 0.5], [0.07, 0.62], [0.19, 0.68], [0.19, 0.72]], 30), M.teakV(true), g, 0, -0.82, 0); return g; }
/** Audience hall. view: empty | claim | ruin */
export function build(renderer, { view = 'empty' } = {}) {
  const ruin = view === 'ruin', scene = new THREE.Scene(); scene.background = new THREE.Color(ruin ? '#1b1510' : '#0b0806'); const cam = new THREE.PerspectiveCamera(50, 0.5625, 0.05, 80), S = { scene, camera: cam, look: { ao: 0.5 }, sunDir: V(-6, 6, 3) };
  indoor(scene, renderer, { ambient: ruin ? 0.7 : 0.42, warm: '#ffb066', cool: '#7899ad' }); keyLight(scene, { from: ruin ? [-4.5, 8.5, 1.2] : [-7, 6.5, 4.6], to: [0, 0.8, -1.6], i: ruin ? 6.5 : 5.6, half: 5.6, map: 3072, color: ruin ? '#ffe0b6' : '#ffcf95' });
  if (!ruin) { glow(scene, 1.9, 2.7, -0.6, '#ff9440', 9, 6); glow(scene, -1.9, 2.7, -0.6, '#ff9440', 7, 6); glow(scene, 0, 3.2, -3.6, '#5f8fb0', 6, 6); }
  const b = new Batch(), pl = mat('#d9c5a0', { kind: 'plaster', rough: 0.9, bump: 0.02, scale: 1.1 }), Z = -3.2, r = rng(6);
  mesh(new THREE.PlaneGeometry(12, 14).rotateX(-Math.PI / 2), mat('#ffffff', { cacheKey: 'chk', map: (() => { const t = checker('#d8cbb0', '#4b4a48'); t.wrapS = t.wrapT = 1000; t.repeat.set(3, 3.5); return t; })(), rough: ruin ? 0.8 : 0.22, bump: 0.002 }), scene, 0, 0, 1);
  if (!ruin) mesh(new THREE.PlaneGeometry(1.7, 5.4, 4, 4).rotateX(-Math.PI / 2), mat('#ffffff', { cacheKey: 'cpt', map: carpetTex(), kind: 'fabric', rough: 0.95, bump: 0.004 }), scene, 0, 0.012, 1.7);
  const back = mesh(archWall(4.2, 5.4, 2.7, 2.35, { depth: 0.35, cusps: 7 }), pl, scene, 0, 0, Z); const arch2 = mat('#b98a3e', { kind: 'metal', metal: 0.8, rough: 0.4 }); for (const s of [-1, 1]) mesh(archWall(3.2, 5.4, 1.7, 2.2, { depth: 0.35, cusps: 5 }), pl, scene, s * 3.7, 0, Z);
  b.box(mat(ruin ? '#8d7a5e' : '#5d4632', { kind: 'plaster', scale: 1.1 }), 12, 6, 0.1, 0, 3, Z - 1.3); if (!ruin) carve(b, mat('#8a6a3c', { kind: 'wood', local: true }), 2.6, 3.6, 0, 2, Z - 1.2, { step: 0.26 });
  for (const s of [-1, 1]) for (const [x, z] of [[2.1, Z + 0.4], [2.35, 0.7]]) { b.put('cyl', pl, 0.19, 3, 0.19, s * x, 1.75, z); b.put('rbox', pl, 0.6, 0.26, 0.6, s * x, 0.13, z); b.put('rbox', pl, 0.56, 0.2, 0.56, s * x, 3.32, z); b.put('cone', M.gold(), 0.27, 0.24, 0.27, s * x, 3.12, z, 0, undefined, undefined, Math.PI); b.put('cyl', M.gold(), 0.215, 0.07, 0.215, s * x, 0.33, z); }
  b.put('rbox', mat('#7a3a2a', { kind: 'stone', rough: 0.5, scale: 1.4 }), 3.1, 0.2, 2.1, 0, 0.1, Z + 1.15); b.put('rbox', mat('#8d4632', { kind: 'stone', rough: 0.5, scale: 1.4 }), 2.3, 0.2, 1.55, 0, 0.3, Z + 1.0); b.put('rbox', M.gold(), 3.12, 0.03, 0.03, 0, 0.19, Z + 2.2); b.put('rbox', M.gold(), 2.32, 0.03, 0.03, 0, 0.39, Z + 1.78);
  const th = throneChair(); th.position.set(0, 0.4, Z + 0.85); scene.add(th);
  const cur = []; const C = (x, z, w, h, c, y = 3.95, tear) => { const m = cloth(w, h, M.cloth(c), { nx: 40, ny: 30, amp: 0.42, folds: 6 }); m.position.set(x, y - h / 2, z); scene.add(m); cur.push([m, x]); return m; };
  if (ruin) { C(-1.55, Z + 0.55, 0.9, 2.4, '#6d2a22').rotation.z = 0.12; C(1.75, Z + 0.55, 0.8, 1.5, '#6d2a22'); } else { C(-1.5, Z + 0.62, 1.25, 3.75, '#7e2a22'); C(1.5, Z + 0.62, 1.25, 3.75, '#7e2a22'); b.put('cyl', M.gold(), 0.03, 5, 0.03, 0, 3.97, Z + 0.62, 0, undefined, undefined, 0, Math.PI / 2); C(-2.55, 1.0, 1.0, 3.7, '#d8c6a0'); C(2.6, 1.0, 1.0, 3.7, '#d8c6a0'); lantern(scene, -1.15, 2.95, 0.1, 1.1); lantern(scene, 1.15, 2.95, 0.1, 1.1); }
  const guards = []; if (!ruin) for (const [x, z, ry] of [[-1.12, Z + 1.75, 0.18], [1.12, Z + 1.75, -0.18]]) { const f = sentry({ seed: x, skin: x < 0 ? 'b' : 'c', beard: x < 0 ? '#120d0a' : '#1c1310' }); f.position.set(x, 0.2 * (Math.abs(x) < 1.5 ? 1 : 0), z); f.rotation.y = ry; scene.add(f); guards.push(f); }
  let tur, kh; if (view === 'empty') { tur = turbanProp(); tur.position.set(0.8, 1.23, Z + 1.35); tur.scale.setScalar(1); scene.add(tur); }
  if (view === 'claim') { kh = figure({ kind: 'royal', skin: 'a', coat: '#1f1a1c', robeCol: '#ece1c9', turbanCol: '#efe6d2', turbanBand: '#b8862f' }); scene.add(kh); }
  if (ruin) { th.rotation.set(0.06, 0.35, -0.42); th.position.set(-0.25, 0.42, Z + 1.15); for (let i = 0; i < 230; i++) { const a = r() * 6.28, d = Math.pow(r(), 0.6) * 3.6, x = Math.cos(a) * d * 0.95 + 0.4, z = Z + 1.6 + Math.sin(a) * d * 0.9, s = r.range(0.05, 0.42) * (1.1 - d / 5); if (Math.hypot(x, z - Z - 1.2) < 0.75) continue; b.put('rbox', pl, s * r.range(0.8, 1.9), s, s * r.range(0.7, 1.4), x, s * 0.4 + Math.max(0, 0.5 - d * 0.2) * r(), z, r() * 6, r.pick(['#fff', '#e6d5b8', '#bba584']), undefined, r.range(-0.6, 0.6), r.range(-0.6, 0.6)); } for (let i = 0; i < 9; i++) b.put('rbox', M.dark(), 0.13, 0.13, r.range(1.4, 3), r.range(-2.2, 2.3), r.range(0.15, 0.8), Z + r.range(0.8, 3.6), r() * 6, undefined, undefined, r.range(-0.5, 0.5), 0); const lt = lantern(scene, 1.0, 0.24, 0.4, 1.1); lt.rotation.z = 1.4; lt.children[0].visible = false; lt.children[lt.children.length - 1].visible = false; }
  const sh = shaft(ruin ? 2 : 1.5, 1.5, 8, { a: ruin ? 0.17 : 0.12, col: ruin ? '#ffe2ba' : '#ffcb90' }); sh.position.set(ruin ? -1.4 : -1.9, ruin ? 3.6 : 3.1, ruin ? -1 : -0.6); sh.rotation.set(0.1, 0.25, ruin ? -0.45 : -0.9); scene.add(sh);
  const fx = new Puffs(420); scene.add(fx.mesh); fx.motes({ n: ruin ? 170 : 100, box: [[-2.4, 0.1, -3], [2.4, 4, 2.6]], size: ruin ? 0.013 : 0.01, a: 1.5, up: ruin ? -0.06 : 0.04, col: '#ffdcae' }); fx.mat.uniforms.sunC.value.set('#ffd6a4').multiplyScalar(1.4); fx.mat.uniforms.amb.value.set('#6f6a66');
  if (ruin) { for (const [x, z] of [[1.5, Z + 0.6], [-1.9, Z + 0.4], [0.3, Z - 0.3]]) fx.column({ o: [x, 0.3, z], rate: 5, seed: x, up: 0.55, life: 6, s0: 0.3, s1: 1.7, col: '#7d7063', a: 0.36, wind: [0.1, 0, 0.06], spread: 0.3 }); glow(scene, 1.6, 0.6, Z + 0.7, '#ff7a30', 5, 3); fx.motes({ n: 40, box: [[-2, 0.2, -3], [2.2, 3.4, 1]], size: 0.014, a: 7, up: 0.2, col: '#ff8a34', seed: 8 }); }
  b.build(scene);
  S.update = (t, dur) => { const u = t / dur, e = easeInOut(u); cur.forEach(([m, x], i) => m.userData.wind(t * (ruin ? 0.8 : 1) + i * 1.3, view === 'claim' ? 1.3 : 1)); sh.userData.tick(t); guards.forEach((f, i) => { idle(f, t, i * 2); if (kh) f.rig.head.rotation.y = (i ? 1 : -1) * -0.7 * smooth(0.1, 0.6, u); }); fx.update(t, cam);
    if (view === 'empty') { cam.position.set(lerp(-0.5, 0.18, e), lerp(1.15, 1.5, e), lerp(4.1, 2.85, 0.3 * u + 0.7 * e)); cam.lookAt(0, lerp(1.75, 1.5, e), Z + 0.8); S.look.focus = cam.position.distanceTo(V(0, 1.4, Z + 1)); S.look.aperture = 0.28; S.look.exposure = 1.12; }
    if (view === 'claim') { const w = smooth(0, 0.42, u), s = easeInOut((u - 0.42) / 0.36), k = kh.rig; kh.position.set(lerp(1.15, 0, w), 0.4, lerp(Z + 2.35, Z + 1.28, w) - 0.24 * s); kh.rotation.y = lerp(-2.3, 0, smooth(0.24, 0.5, u)); const st = Math.sin(t * 9) * 0.35 * (1 - smooth(0.36, 0.46, u)); k.legL.rotation.x = st; k.legR.rotation.x = -st; k.torso.position.y = 0.92 - 0.3 * s; k.torso.rotation.x = 0.16 * Math.sin(s * Math.PI); sitRobe(k.robe, s); for (const l of [k.legL, k.legR]) l.position.z = 0.44 * s;  k.armL.rotation.set(-0.55 * s + st * 0.7, 0, -0.1 - 0.2 * s); k.armR.rotation.set(-0.55 * s - st * 0.7, 0, 0.1 + 0.2 * s); k.foreL.rotation.x = k.foreR.rotation.x = -0.2 - 0.75 * s; k.head.rotation.x = 0.1 - 0.16 * s;
      cam.fov = 46; cam.position.set(lerp(-1.0, -0.12, e), lerp(1.2, 1.32, e), lerp(1.7, 0.75, e)); cam.lookAt(0, lerp(1.6, 1.52, e), Z + 1); S.look.focus = cam.position.distanceTo(V(0, 1.4, Z + 1.2)); S.look.aperture = 0.3; S.look.exposure = 1.2; }
    if (ruin) { cam.position.set(lerp(0.75, -0.1, e), lerp(0.75, 1.5, e), lerp(1.9, 3.0, e)); cam.lookAt(-0.05, lerp(1.25, 1.4, e), Z + 1); S.look.focus = cam.position.distanceTo(V(0, 1, Z + 1.2)); S.look.aperture = 0.3; S.look.sat = 0.78; S.look.exposure = 1.05; }
    cam.position.x += wob(t, 2) * 0.012; };
  return S;
}

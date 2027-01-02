import * as THREE from 'three';
import { mat, M } from '../engine/materials.js';
import { Batch, mesh, rbox, lathe, tube, V } from '../engine/kit.js';
import { indoor, outdoor } from '../engine/sky.js';
import { Puffs, shaft } from '../engine/fx.js';
import { sentry, figure, idle } from '../engine/figures.js';
import { keyLight, glow, archWall, carve, lantern } from '../engine/room.js';
import { lerp, easeInOut, easeOut, smooth, wob } from '../engine/noise.js';

/** one carved Swahili-Arab door leaf with brass spikes, hinged on its outer edge */
function leaf(side) {
  const g = new THREE.Group(), b = new Batch(), T = M.teakV(true), D = M.dark(true), B = M.brass(true), W = 1.12, H = 3.1; const x = -side * (W / 2);
  for (let i = 0; i < 6; i++) b.put('rbox', T, W / 6 - 0.006, H, 0.09, x + (i - 2.5) * (W / 6), H / 2, 0, 0, i % 2 ? '#fff' : '#ecd9c6'); for (const y of [0.18, 0.95, 1.72, 2.5]) { b.put('rbox', D, W, 0.17, 0.05, x, y, 0.06); b.put('rbox', D, W, 0.17, 0.05, x, y, -0.06); }
  for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) for (const s of [1, -1]) { const px = x + ((i + 0.5) / 4 - 0.5) * W * 0.92, py = 0.18 + j * 0.387; b.put('cyl', B, 0.052, 0.018, 0.052, px, py, s * 0.088, 0, undefined, undefined, Math.PI / 2); b.put('cone', B, 0.034, 0.085, 0.034, px, py, s * 0.13, 0, undefined, undefined, (s * Math.PI) / 2); }
  b.put('rbox', D, 0.1, H, 0.07, -side * (W - 0.02), H / 2, 0.06); b.build(g); const ring = mesh(new THREE.TorusGeometry(0.09, 0.014, 10, 30), B, g, -side * (W - 0.2), 1.35, 0.12); g.ring = ring; return g;
}
/** Palace gates. view: closing (from inside, light narrowing) | shut (outside, sentries stand firm) */
export function build(renderer, { view = 'closing' } = {}) {
  const inside = view === 'closing', scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 0.5625, 0.05, 900), S = { scene, camera: cam, look: { ao: 0.5 } }; let env;
  if (inside) { indoor(scene, renderer, { ambient: 0.45, cool: '#86a5b5' }); scene.background = new THREE.Color('#f4d6a6'); keyLight(scene, { from: [1.6, 5.2, -8], to: [0, 0.6, 1.4], i: 9, half: 5, color: '#ffd59a' }); glow(scene, 1.6, 2.9, 2.2, '#ff9440', 6, 6); glow(scene, -1.6, 2.4, 3.2, '#6f9fbd', 4, 6); S.sunDir = V(1.6, 5, -8); }
  else { env = outdoor(scene, renderer, { sky: 'gold', sun: [-5, 7, 7], area: 7, center: [0, 1.5, 0], map: 3072 }); S.sunDir = env.dir; }
  const b = new Batch(), wl = mat('#e6d6b6', { kind: 'plaster', rough: 0.92, bump: 0.03, scale: 1 }), T = M.teakV(), D = M.dark(), Br = M.brass(); const s = inside ? -1 : 1;
  mesh(archWall(9, 7, 2.75, 3.02, { depth: 0.7 }), wl, scene, 0, 0, -0.35 - 0.1 * s);
  for (const k of [-1, 1]) { b.put('rbox', D, 0.34, 3.25, 0.3, k * 1.3, 1.62, 0.3 * s); carve(b, T, 0.24, 3.0, k * 1.3, 1.6, 0.46 * s, { step: 0.17 }); b.put('rbox', D, 0.4, 0.4, 0.4, k * 1.3, 0.2, 0.32 * s); }
  b.put('rbox', D, 3.0, 0.42, 0.36, 0, 3.32, 0.3 * s); carve(b, Br, 2.6, 0.26, 0, 3.32, 0.49 * s, { step: 0.19 }); b.put('rbox', T, 3.3, 0.1, 0.46, 0, 3.58, 0.32 * s);
  const fan = mesh(new THREE.CircleGeometry(1.36, 40, 0, Math.PI), mat('#4a2b17', { kind: 'wood', side: 2, scale: 0.7 }), scene, 0, 3.6, 0.05 * s); fan.scale.y = 0.95; for (let i = 1; i < 12; i++) { const a = (i / 12) * Math.PI; b.rod(Br, V(0, 3.62, 0.1 * s), V(Math.cos(a) * 1.3, 3.62 + Math.sin(a) * 1.22, 0.1 * s), 0.018); }
  const floor = mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), mat(inside ? '#8b7a63' : '#c9b48c', { kind: 'stone', rough: inside ? 0.45 : 0.95, scale: 0.9, bump: 0.03 }), scene); for (let i = -8; i <= 8; i++) for (let j = -5; j < 9; j++) b.put('rbox', mat('#b5a180', { kind: 'stone', rough: inside ? 0.4 : 0.9, scale: 1.2 }), 0.68, 0.06, 0.68, i * 0.7 + (j % 2) * 0.35, 0.0, j * 0.7, 0, ['#fff', '#eadfca', '#d9c9ad'][(i * 3 + j + 60) % 3]);
  const L = leaf(-1), R = leaf(1); L.position.set(-1.14, 0.05, 0.05 * s); R.position.set(1.14, 0.05, 0.05 * s); scene.add(L, R);
  const fx = new Puffs(400); scene.add(fx.mesh); fx.mat.uniforms.sunC.value.set('#ffd6a0').multiplyScalar(1.6); fx.mat.uniforms.amb.value.set('#8b7e70'); const g = []; let bar, sh = [];
  if (inside) {
    b.box(wl, 0.4, 7, 9, -3, 3.5, 4); b.box(wl, 0.4, 7, 9, 3, 3.5, 4); for (const [x, sk, sd] of [[-0.9, 'b', 1], [0.9, 'c', 5]]) { const f = figure({ kind: 'guard', coat: null, robeCol: '#e4d8bf', turbanCol: '#a63a2c', turbanBand: '#d8b25a', sash: '#8c2d25', skin: sk, seed: sd }); scene.add(f); g.push(f); }
    bar = mesh(rbox(2.7, 0.16, 0.13, 0.03), D, scene, 0, 1.4, 0.36 * -s); for (const k of [-1, 1]) b.put('rbox', M.iron(), 0.1, 0.26, 0.24, k * 0.7, 1.36, 0.22); lantern(scene, 0, 4.2, 1.4, 1.2);
    for (let i = 0; i < 2; i++) { const q = shaft(1.2, 1.6, 7, { a: 0.3 }); q.position.set(0, 1.5, 2.2); q.rotation.set(-1.12, 0, 0, 'YXZ'); scene.add(q); sh.push(q); break; }
    // hazy harbour beyond the threshold
    mesh(new THREE.PlaneGeometry(300, 60), mat('#5f9a94', { rough: 0.3 }), scene, 0, -28, -90); fx.motes({ n: 120, box: [[-1.6, 0.1, 0.2], [1.6, 3.2, 4]], size: 0.011, a: 2.2, col: '#ffe0ac' });
  } else {
    b.box(mat('#120c08', { rough: 1 }), 3.4, 6, 0.1, 0, 3, -0.5); scene.children.forEach((c) => { if (c === L || c === R) return; });
    for (const [x, sk, sd] of [[-1.5, 'b', 1], [1.5, 'c', 5], [-0.62, 'c', 9], [0.62, 'b', 3]]) { const f = sentry({ skin: sk, seed: sd, beard: sd % 2 ? '#120d0a' : '#2a1d16' }); f.position.set(x, 0, Math.abs(x) > 1 ? 1.35 : 0.85); f.rotation.y = -x * 0.07; scene.add(f); g.push(f); } for (const k of [-1, 1]) lantern(scene, k * 2.05, 3.4, 0.75, 1);
    fx.motes({ n: 90, box: [[-2.5, 0.1, -0.3], [2.5, 4.5, 4]], size: 0.012, a: 1.4 }); for (let i = 0; i < 46; i++) fx.puff({ o: [(i / 45 - 0.5) * 4.4, 3.5 + ((i * 7) % 5) * 0.12, 0.45], v: [0, -0.3, 0.5], t: 0.1, life: 1.2 + (i % 4) * 0.3, s0: 0.08, s1: 0.55, col: '#cdb991', a: 0.16, rise: -0.5, drag: 1 });
  }
  b.build(scene);
  S.update = (t, dur, P) => { const u = t / dur, e = easeInOut(u); env?.tick(t); fx.update(t, cam);
    if (inside) { const shutAt = P.shutAt ?? dur * 0.72, k = Math.pow(Math.min(1, t / shutAt), 1.5), a = lerp(1.28, 0, k), hit = Math.max(0, t - shutAt), q = hit > 0 ? Math.exp(-hit * 9) : 0; L.rotation.y = -a; R.rotation.y = a; sh.forEach((x) => { x.userData.tick(t); x.scale.set(Math.max(0.02, Math.sin(a) * 1.0), 1, 1); x.userData.mat.uniforms.a.value = 0.13 * Math.min(1, a * 1.6); });
      const drop = easeOut((t - shutAt - 0.06) / 0.22, 2); bar.position.y = lerp(2.1, 1.42, drop); bar.visible = t > shutAt - 0.25; bar.rotation.z = 0.1 * (1 - drop);
      g.forEach((f, i) => { const m = i ? 1 : -1, r = f.rig, px = 1.14 - Math.cos(a) * 0.72 + Math.sin(a) * 0.6, pz = Math.sin(a) * 0.72 + Math.cos(a) * 0.6; f.position.set(m * px, 0, pz + 0.05); f.rotation.y = Math.PI + m * a; const w = Math.sin(t * 7 + i) * (hit > 0 ? 0 : 0.45); r.legL.rotation.x = w; r.legR.rotation.x = -w; r.torso.rotation.x = hit > 0 ? 0.12 : 0.34; r.armL.rotation.set(-1.5, 0, 0.1); r.armR.rotation.set(-1.5, 0, -0.1); r.foreL.rotation.x = r.foreR.rotation.x = -0.25; if (r.robe) r.robe.scale.z = 1.12 + 0.1 * Math.abs(w); });
      cam.position.set(lerp(0.3, 0, e), lerp(1.45, 1.6, e) + wob(t * 17) * q * 0.03, lerp(5.6, 4.7, e)); cam.lookAt(0, 1.75 + wob(t * 15, 2) * q * 0.03, 0); S.look.focus = 4.8; S.look.aperture = 0.18; S.look.exposure = 1.15; S.look.bloom = 0.75; }
    else { const q = Math.exp(-Math.max(0, t - (P.slamAt ?? 0.15)) * 5) * (t > (P.slamAt ?? 0.15) ? 1 : 0); g.forEach((f, i) => { idle(f, t * 0.6, i * 2); }); cam.fov = 54; cam.position.set(wob(t * 16, 1) * q * 0.05, lerp(1.0, 1.12, u) + wob(t * 18, 2) * q * 0.05, lerp(6.5, 5.7, easeOut(u))); cam.lookAt(0, 1.95, 0); S.look.focus = 4.5; S.look.aperture = 0.12; S.look.sat = 0.72; S.look.contrast = 0.6; S.look.vignette = 0.9; S.look.exposure = 0.98; } };
  return S;
}

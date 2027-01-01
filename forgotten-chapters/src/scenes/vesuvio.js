import * as THREE from 'three';
import { mat } from '../engine/materials.js';
import { Batch, mesh, V } from '../engine/kit.js';
import { outdoor } from '../engine/sky.js';
import { weather, backdrop, Ash } from '../engine/roman.js';
import { clamp, lerp, smooth, easeInOut } from '../engine/noise.js';

/* Vesuvius over the rooftops. views: night (hours race by, then the column falls at `fall`) | flow (the ground-hugging current heads for the walls) */
export function build(renderer) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 0.5625, 0.5, 1200), S = { scene, camera: cam, look: {}, sunDir: V(0.6, 0.3, 0.3) }, env = outdoor(scene, renderer, { sky: 'pompeii', sun: [70, 36, 20], area: 80, center: [0, 0, -50], map: 4096 }); S.sunDir = env.dir; const W = weather(scene, env);
  const BD = backdrop(scene, { from: -10, far: -262, H: 120, R: 100, n: 620, seed: 3 }), b = new Batch(), st = mat('#ffffff', { kind: 'stone', rough: 0.95, bump: 0.05 }); for (let i = 0; i < 26; i++) { const x = -65 + i * 5; b.put('box', st, 5.02, 5.2, 1.6, x, 2.6, -101 - 0.006 * x * x * -1, 0, '#cbb692'); for (let j = 0; j < 3; j++) b.put('box', st, 0.9, 0.8, 0.5, x - 1.6 + j * 1.6, 5.6, -100.4 + 0.006 * x * x, 0, '#c0aa84'); if (i % 5 === 2) b.put('box', st, 5, 8.5, 4.5, x, 4.25, -101 + 0.006 * x * x, 0, '#d2bf9c'); } b.build(scene);
  const fl = new Ash(scene, 760, { seed: 51, scale: 0.16, det: 7 }), gr = (x, z) => Math.max(0, BD.v.userData.h(x, z + 262)); const lamps = Array.from({ length: 10 }, (_, i) => { const q = mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffa850').multiplyScalar(4) }), scene, -14 + ((i * 7.3) % 28), 2.2, -12 - i * 5.1); q.castShadow = false; return q; });
  S.update = (t, dur, p) => {
    if (p.rev !== undefined) t = p.rev - t * (p.rate ?? 4); const nt = p.view === 'night', F = p.fall ?? 1.3;
    if (nt) { const k = clamp(t / F), dn = smooth(F * 0.62, F * 1.15, t); W(dn, { from: 'ash', to: 'dawn', fog: 0.55 }); env.tick(t * 9); BD.tick(40 + t * 5, { rate: 0.05, lo: dn > 0.5 ? '#2c2624' : '#1d1918', hi: lerpHex('#4d423b', '#a39284', dn), fire: lerp(1.1, 0.06, dn), fall: clamp((t - F) / 1.1), fat: 1.1 }); lamps.forEach((l, i) => (l.visible = dn < 0.3 + i * 0.05)); fl.flow(t, { a: [0, -225], b: [0, -90], F: lerp(-20, 46, clamp((t - F - 0.35) / 1.0)), L: 70, W: 34, h: 15, rate: 0.5, ground: gr }); cam.position.set(lerp(-9, -5, t / dur), lerp(15, 19, t / dur), lerp(17, 12, t / dur)); cam.lookAt(0, 52, -200); cam.fov = 52; S.look.exposure = lerp(1.9, 1.3, dn); void k; }
    else { const k = clamp(t / (p.len ?? dur)); W(1, { from: 'ash', to: 'dawn', fog: 0.55 }); env.tick(t); BD.tick(60 + t * 2, { rate: 0.03, fall: 1, spr: 0.12, lo: '#5c5049', hi: '#ab9a8b', fire: 0.2 }); lamps.forEach((l) => (l.visible = false)); fl.flow(t, { a: [0, -225], b: [0, -60], F: lerp(44, 142, Math.pow(k, 1.1)), L: 120, W: 44, h: 19, rate: 0.6, ground: gr, spread: 0.3 }); cam.position.set(lerp(7, 3, k), lerp(17, 14, k), lerp(10, 14, k)); cam.lookAt(0, lerp(19, 22, k), -110); cam.fov = 50; S.look.exposure = 1.28; }
    cam.updateMatrixWorld(); Object.assign(S.look, { ao: 0.8, bloom: 0.35, vignette: 0.4, sat: 1.06, warm: 0.92, aperture: 0 });
  }; return S;
}
const lerpHex = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

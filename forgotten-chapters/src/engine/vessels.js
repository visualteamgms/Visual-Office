import * as THREE from 'three';
import { mat, M } from './materials.js';
import { Batch, mesh, rbox, V } from './kit.js';
import { surf } from './aircraft.js';
import { lerp, clamp, smooth, rng } from './noise.js';

/** steel hull along Z (bow +Z). u: port keel -> deck, v: stern -> bow */
export function hullGeo(L, B, D, { sheer = 0.12, flare = 0.25, bow = 0.24, stern = 0.12, seg = [10, 50] } = {}) {
  const f = (s) => (u, v) => { const z = (v - 0.5) * L, fb = smooth(0, bow, 1 - v), fs = lerp(0.62, 1, smooth(0, stern, v)), w = B / 2 * Math.sqrt(fb) * fs, y = lerp(-D * 0.45, D * 0.55 * (1 + sheer * (2 * v - 1) ** 2 * (v > 0.5 ? 2.2 : 0.8)), u), wl = Math.min(1, (u * 1.9) ** 0.55) * (1 + flare * (1 - fb) * u); return [s * w * wl, y, z + (1 - fb) * u * L * 0.035]; };
  return [surf(f(1), ...seg), surf(f(-1), ...seg)];
}
function hull(g, L, B, D, col, boot, o) { const P = mat(col, { kind: 'metal', rough: 0.55, metal: 0.15, bump: 0.01, local: true, side: THREE.DoubleSide }); hullGeo(L, B, D, o).forEach((h) => mesh(h, P, g)); const dk = surf((u, v) => { const fb = smooth(0, o?.bow ?? 0.24, 1 - v), fs = lerp(0.62, 1, smooth(0, 0.12, v)); return [(u * 2 - 1) * (B / 2) * Math.sqrt(fb) * fs * 0.985, D * 0.5 * (1 + (o?.sheer ?? 0.12) * (2 * v - 1) ** 2 * (v > 0.5 ? 2.2 : 0.8)), (v - 0.5) * L]; }, 6, 40); mesh(dk, mat(boot, { kind: 'wood', rough: 0.8, local: true, side: THREE.DoubleSide }), g); return P; }
/** little 1940s-style coaster, 34 m */
export function coaster() {
  const g = new THREE.Group(); hull(g, 34, 7.4, 5.2, '#7a2f26', '#6d5a42'); const b = new Batch(), W = mat('#e3dcc9', { kind: 'metal', rough: 0.6, local: true }), K = mat('#23211f', { kind: 'metal', rough: 0.6, metal: 0.3, local: true }), Y = mat('#c69a4c', { kind: 'metal', rough: 0.6, local: true }), T = M.teak(true), GL = mat('#ffdf9a', { emissive: '#ffbf62', ei: 5, local: true });
  b.put('rbox', W, 5.6, 2.4, 8, 0, 3.9, -9.5); b.put('rbox', W, 4.6, 2.2, 4.4, 0, 6.1, -8.2); b.put('rbox', T, 5.0, 0.18, 5, 0, 7.25, -8.2); for (let i = 0; i < 5; i++) b.put('box', GL, 0.55, 0.6, 0.05, -1.7 + i * 0.85, 6.5, -5.98); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { b.put('box', GL, 0.05, 0.5, 0.5, s * 2.81, 4.2, -12 + i * 2.2); b.put('box', GL, 0.05, 0.55, 0.6, s * 2.31, 6.5, -9.6 + i * 1.2); }
  b.put('cyl', Y, 0.75, 3.4, 0.75, 0, 8.2, -10.8); b.put('cyl', K, 0.78, 0.7, 0.78, 0, 9.8, -10.8); for (const z of [-1.8, 4.6]) { b.put('rbox', T, 4.0, 0.9, 5.0, 0, 3.2, z); b.put('rbox', mat('#4b5a4a', { kind: 'fabric', rough: 0.9, local: true }), 3.9, 0.12, 4.9, 0, 3.7, z); } for (const z of [1.4, 13]) { b.rod(Y, V(0, 2.6, z), V(0, 12.5, z), 0.17); b.rod(Y, V(0, 4.2, z), V(0, 9.4, z - (z > 5 ? 6 : 5)), 0.1); b.rod(K, V(0, 12, z), V(0, 9.4, z - (z > 5 ? 6 : 5)), 0.025); } b.rod(K, V(0, 12.4, 13), V(0, 4.6, 17), 0.03); b.rod(K, V(0, 12.4, 1.4), V(0, 12.4, 13), 0.03); for (const s of [-1, 1]) { b.put('rbox', W, 1.2, 0.9, 3.6, s * 2.9, 6.0, -12.2); for (let i = 0; i < 14; i++) b.rod(W, V(s * 3.3, 2.8, -4 + i * 1.1), V(s * 3.3, 3.75, -4 + i * 1.1), 0.03); b.rod(W, V(s * 3.3, 3.75, -4), V(s * 3.3, 3.75, 10.3), 0.03); } b.build(g); return g;
}
/** container ship, 170 m, generic boxes with no company marks */
export function container() {
  const g = new THREE.Group(); hull(g, 170, 26, 17, '#25405a', '#7c4433', { bow: 0.16, sheer: 0.06 }); const b = new Batch(), W = mat('#eef0ec', { kind: 'metal', rough: 0.5, local: true }), GL = mat('#22323d', { rough: 0.1, metal: 0.4, local: true }), R = rng(5), C = mat('#ffffff', { kind: 'metal', rough: 0.6, local: true }), cols = ['#a2432f', '#2f6a78', '#c7a24a', '#5c6f77', '#8a5a3a', '#d7d2c4', '#3f7050', '#31507d'];
  for (let z = 0; z < 9; z++) for (let x = 0; x < 9; x++) { const n = Math.floor(R.range(2, 5.6)); for (let y = 0; y < n; y++) b.put('box', C, 2.4, 2.55, 12.1, -10.4 + x * 2.6, 10 + y * 2.62, -36 + z * 12.9, 0, R.pick(cols)); } b.put('rbox', W, 22, 22, 9, 0, 19, -56); b.put('rbox', W, 28, 3, 7, 0, 29.5, -55.5); b.put('box', GL, 27, 1.5, 0.3, 0, 30, -51.9); for (let j = 0; j < 5; j++) b.put('box', GL, 18, 1, 0.3, 0, 12.5 + j * 3, -51.4); b.put('rbox', mat('#c8963c', { rough: 0.5, local: true }), 6, 12, 7, 0, 24, -66); b.rod(W, V(0, 30, -56), V(0, 41, -56), 0.4); b.rod(W, V(0, 9, 76), V(0, 21, 76), 0.4); b.build(g); return g;
}

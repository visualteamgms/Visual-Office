import * as THREE from 'three';
import { mat, M } from './materials.js';
import { Batch, mesh, lathe, rbox, tube, V, cloth } from './kit.js';
import { rng } from './noise.js';

const W = () => mat('#efe4cd', { kind: 'plaster', rough: 0.92, bump: 0.06, scale: 0.35 }), DW = () => mat('#ffffff', { kind: 'plaster', rough: 0.93, bump: 0.06, scale: 0.3 });
const SH = () => mat('#3d2a1c', { kind: 'woodv', rough: 0.75, scale: 0.12, bump: 0.02 }), VOID = () => mat('#15100d', { rough: 1 }), ROOF = () => mat('#9a5b40', { kind: 'metal', rough: 0.8, metal: 0.1, scale: 0.2, bump: 0.03 }), COL = () => mat('#f2ead8', { kind: 'plaster', rough: 0.75, scale: 0.6 });

/** Whitewashed seafront block built from separate masonry courses, so it can be shelled apart. Front faces +Z. */
export function masonryBlock(b, { x, z, w, d, storeys, sh = 5, bay = 4, seed = 1, merlons = true, verandah = false }) {
  const r = rng(seed), n = Math.max(2, Math.round(w / bay)), bw = w / n, f = {}, tone = () => { const v = r.range(0.93, 1.04); return new THREE.Color(v, v * r.range(0.975, 1), v * r.range(0.93, 0.98)); };
  for (let s = 0; s < storeys; s++) for (let i = 0; i < n; i++) {
    const cx = x - w / 2 + (i + 0.5) * bw, y = s * sh, zf = z + d / 2; // window bay: jambs, sill, lintel
    const ow = bw * 0.4, oh = sh * 0.56, sill = sh * 0.2, jw = (bw - ow) / 2;
    for (const k of [-1, 1]) for (let c = 0; c < 2; c++) b.box(W(), jw, sh / 2, 1.1, cx + k * (ow / 2 + jw / 2), y + (c + 0.5) * (sh / 2), zf, 0, tone(), f);
    b.box(W(), ow, sill, 1.1, cx, y + sill / 2, zf, 0, tone(), f); b.box(W(), ow, sh - sill - oh, 1.1, cx, y + sill + oh + (sh - sill - oh) / 2, zf, 0, tone(), f);
    b.box(VOID(), ow, oh, 0.2, cx, y + sill + oh / 2, zf - 0.35, 0, undefined, f);
    for (const k of [-1, 1]) { const open = r() < 0.45; if (open) b.put('box', SH(), ow * 0.48, oh, 0.12, cx + k * ow * 0.74, y + sill + oh / 2, zf + 0.62, 0, undefined, f); else b.put('box', SH(), ow * 0.46, oh * 0.96, 0.12, cx + k * ow * 0.25, y + sill + oh / 2, zf + 0.1, 0, undefined, f); }
    b.box(COL(), ow + 0.7, 0.28, 0.5, cx, y + sill + oh + 0.25, zf + 0.6, 0, undefined, f); b.box(COL(), ow + 0.6, 0.2, 0.6, cx, y + sill - 0.05, zf + 0.62, 0, undefined, f);
  }
  for (let s = 1; s <= storeys; s++) for (let i = 0; i < n; i++) b.box(COL(), bw, 0.42, 1.5, x - w / 2 + (i + 0.5) * bw, s * sh - 0.1, z + d / 2 + 0.1, 0, undefined, f);
  // side/back walls and floors: chunky blocks
  const nd = Math.max(2, Math.round(d / 4)); for (let s = 0; s < storeys; s++) { for (let j = 0; j < nd; j++) for (const k of [-1, 1]) { b.box(W(), 1, sh, d / nd, x + k * (w / 2 - 0.5), (s + 0.5) * sh, z - d / 2 + (j + 0.5) * (d / nd), 0, tone(), f); b.box(SH(), 0.2, sh * 0.5, d / nd * 0.36, x + k * (w / 2 + 0.02), (s + 0.52) * sh, z - d / 2 + (j + 0.5) * (d / nd), 0, undefined, f); } for (let i = 0; i < n; i++) { b.box(W(), bw, sh, 1, x - w / 2 + (i + 0.5) * bw, (s + 0.5) * sh, z - d / 2, 0, tone(), f); b.box(M.plasterDim(), bw, 0.4, d - 1, x - w / 2 + (i + 0.5) * bw, (s + 1) * sh - 0.35, z, 0, undefined, f); } }
  const top = storeys * sh; b; // parapet
  for (let i = 0; i < n; i++) for (const k of [-1, 1]) b.box(W(), bw, 0.8, 0.6, x - w / 2 + (i + 0.5) * bw, top + 0.4, z + (k * d) / 2, 0, tone(), f);
  if (merlons) { const m = Math.round(w / 1.5); for (let i = 0; i < m; i++) { const mx = x - w / 2 + (i + 0.5) * (w / m); b.box(W(), 0.8, 0.9, 0.5, mx, top + 1.2, z + d / 2, 0, tone(), f); b.put('sph', W(), 0.4, 0.5, 0.25, mx, top + 1.65, z + d / 2, 0, tone(), f); } }
  if (verandah) verandahs(b, { x, z: z + d / 2 + 0.5, w, storeys, sh, depth: 3.4, f });
}
export function verandahs(b, { x, z, w, storeys, sh, depth, f = {}, bay = 3.1, roof = true }) {
  const n = Math.round(w / bay), bw = w / n;
  for (let s = 0; s < storeys; s++) { for (let i = 0; i <= n; i++) { const cx = x - w / 2 + i * bw; b.cyl(COL(), 0.2, sh - 0.4, cx, (s + 0.5) * sh, z + depth, undefined, f); b.box(COL(), 0.62, 0.24, 0.62, cx, s * sh + 0.2, z + depth, 0, undefined, f); b.box(COL(), 0.7, 0.3, 0.7, cx, (s + 1) * sh - 0.6, z + depth, 0, undefined, f); }
    for (let i = 0; i < n; i++) { const cx = x - w / 2 + (i + 0.5) * bw; b.box(M.teak(), bw, 0.25, depth, cx, (s + 1) * sh - 0.3, z + depth / 2, 0, undefined, f); b.box(COL(), bw, 0.4, 0.3, cx, (s + 1) * sh - 0.35, z + depth + 0.1, 0, undefined, f); if (s) { b.box(COL(), bw, 0.1, 0.12, cx, s * sh + 1.05, z + depth, 0, undefined, f); for (let j = 0; j < 5; j++) b.box(COL(), 0.09, 0.95, 0.07, cx + (j / 5 - 0.4) * bw, s * sh + 0.55, z + depth, 0, undefined, f); } } }
  if (roof) for (let i = 0; i < n; i++) b.put('box', ROOF(), bw + 0.02, 0.16, depth + 1.2, x - w / 2 + (i + 0.5) * bw, storeys * sh + 0.35, z + depth / 2 + 0.2, 0, undefined, f, 0.2);
}
export function palm(b, x, z, h, seed, y0 = 0) {
  const r = rng(seed), lean = r.range(-0.12, 0.12), T = mat('#7a6248', { kind: 'stone', rough: 0.95, scale: 0.8 }), Lf = mat('#ffffff', { kind: 'fabric', rough: 0.7, scale: 0.4 }); let p = V(x, y0, z);
  for (let i = 0; i < 6; i++) { const q = V(x + lean * h * ((i + 1) / 6) ** 2, y0 + (h * (i + 1)) / 6, z); b.rod(T, p, q, 0.28 - i * 0.025); p = q; }
  for (let i = 0; i < 15; i++) { const a = (i / 15) * 6.283 + r(), dr = r.range(0.1, 0.9); let c = p.clone(); const col = r.pick(['#55702f', '#6b8238', '#465f2b', '#7d8a45']); for (let j = 0; j < 4; j++) { const e = c.clone().add(V(Math.cos(a) * 1.25, 0.75 - dr * 0.4 - j * 0.5, Math.sin(a) * 1.25)); const d = e.clone().sub(c), L = d.length(); const m = new THREE.Matrix4().compose(c.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), d.normalize()), V(L * 1.1, 0.05, 0.95 - j * 0.2)); b.add('box', Lf, m, col); c = e; } }
}
/** Dense coral-stone town: narrow lanes, flat roofs, parapets, shutters, washing and awnings. */
export function town(b, { x0 = -260, x1 = 260, z0 = -30, depth = 230, seed = 5, skip = () => false } = {}) {
  const r = rng(seed), tones = ['#f0e4cc', '#e5d3b2', '#d9c4a0', '#efe6d4', '#dcc3a4', '#e8d9bd', '#cdb692', '#e6cdb0'];
  for (let z = z0; z > z0 - depth; z -= 15.5) for (let x = x0 + r() * 6; x < x1; ) {
    const w = r.range(8, 16), d = r.range(9, 13), s = r.pick([2, 2, 3, 3, 3, 4]), sh = r.range(3.6, 4.3), h = s * sh, cx = x + w / 2, cz = z - r() * 3, c = r.pick(tones); x += w + r.range(0.5, 3.2);
    if (skip(cx, cz)) continue; const ry = r.range(-0.05, 0.05);
    b.box(DW(), w, h, d, cx, h / 2, cz, ry, c); b.box(DW(), w + 0.3, 0.3, d + 0.3, cx, h + 0.1, cz, ry, c); for (const k of [-1, 1]) { b.box(DW(), w, 1, 0.35, cx, h + 0.6, cz + k * (d / 2 - 0.17), ry, c); b.box(DW(), 0.35, 1, d, cx + k * (w / 2 - 0.17), h + 0.6, cz, ry, c); }
    if (r() < 0.45) b.box(DW(), w * 0.35, 2.6, d * 0.4, cx + r.range(-2, 2), h + 1.4, cz - 1, ry, r.pick(tones)); if (r() < 0.2) b.put('box', ROOF(), w * 0.7, 0.18, d * 0.7, cx, h + 2.4, cz, ry, undefined, undefined, 0.16);
    const n = Math.max(2, Math.floor(w / 2.9)); for (let i = 0; i < n; i++) for (let q = 0; q < s; q++) { if (r() < 0.12) continue; const wx = cx - w / 2 + (i + 0.5) * (w / n); b.box(r() < 0.55 ? SH() : VOID(), 1.05, q ? 1.9 : 2.5, 0.16, wx, q * sh + (q ? 2.1 : 1.3), cz + d / 2 + 0.04, ry); if (q && r() < 0.5) b.box(COL(), 1.4, 0.16, 0.35, wx, q * sh + 3.2, cz + d / 2 + 0.1, ry); }
    for (let i = 0; i < 3; i++) for (let q = 1; q < s; q++) for (const k of [-1, 1]) b.box(SH(), 0.14, 1.8, 1, cx + k * (w / 2 + 0.03), q * sh + 2.1, cz + (i - 1) * 3, ry);
    if (r() < 0.3) b.put('box', M.cloth(r.pick(['#a34a34', '#c9a45c', '#5d7f7a', '#d9ccb0']), false), w * 0.6, 0.08, 2.4, cx, 3.1, cz + d / 2 + 1.2, ry, undefined, undefined, 0.28); if (r() < 0.12) palm(b, x, z + 6, r.range(9, 15), (seed + x * 7) | 0);
  }
}
/** Palace seafront c.1896: Beit al-Sahel, Beit al-Hukm, verandahed Beit al-Ajaib, harbour lighthouse, red flag. */
export function palace(parent, { fragile = true, flag = '#a3271f' } = {}) {
  const fb = new Batch(), sb = new Batch(); const z = -22;
  masonryBlock(fb, { x: -46, z, w: 40, d: 17, storeys: 3, sh: 5.2, bay: 4, seed: 3, verandah: false }); // Beit al-Sahel
  masonryBlock(fb, { x: -5, z: z + 1, w: 36, d: 16, storeys: 4, sh: 4.9, bay: 3.6, seed: 8, verandah: true }); // Beit al-Hukm
  // Beit al-Ajaib
  const X = 46, w = 40, d = 34, s = 3, sh = 7.6, zz = z - 8; sb.box(W(), w - 8, s * sh + 1.5, d - 8, X, (s * sh + 1.5) / 2, zz, 0); for (let q = 0; q < s; q++) for (let i = 0; i < 8; i++) { sb.box(SH(), 1.7, 4.6, 0.2, X - 14 + i * 4, q * sh + 3, zz + d / 2 - 3.9, 0); for (const k of [-1, 1]) sb.box(SH(), 0.2, 4.4, 1.7, X + k * 16.1, q * sh + 3, zz - 11 + i * 3.1, 0); }
  verandahs(sb, { x: X, z: zz + d / 2 - 4, w, storeys: s, sh, depth: 4, bay: 3.3, roof: false }); for (const k of [-1, 1]) for (let q = 0; q < s; q++) { for (let i = 0; i <= 9; i++) sb.cyl(COL(), 0.22, sh - 0.4, X + k * (w / 2), (q + 0.5) * sh, zz - d / 2 + 4 + i * 3.35); sb.box(M.teak(), 4, 0.25, d - 4, X + k * 18, (q + 1) * sh - 0.3, zz + 2); sb.box(COL(), 0.3, 0.45, d - 4, X + k * 20, (q + 1) * sh - 0.35, zz + 2); }
  sb.box(COL(), w + 2, 0.6, d + 1, X, s * sh + 0.2, zz + 1); const roof = mesh(new THREE.CylinderGeometry(0.42, 0.75, 5, 4, 1).rotateY(Math.PI / 4), ROOF(), parent, X, s * sh + 3, zz); roof.scale.set(38, 1, 34);
  // lighthouse / clock tower on the front
  const L = V(24, 0, 6); for (let i = 0; i < 9; i++) { const q = 5.6 - i * 0.24; for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) fb.box(W(), q / 2, 3.2, q / 2, L.x + (a * q) / 4, i * 3.2 + 1.6, L.z + (c * q) / 4, 0, undefined, {}); if (i % 2) fb.box(VOID(), 0.9, 1.7, 0.1, L.x, i * 3.2 + 1.6, L.z + q / 2 + 0.03, 0, undefined, {}); if (i % 3 === 2) fb.box(COL(), q + 1.2, 0.35, q + 1.2, L.x, i * 3.2 + 3.2, L.z, 0, undefined, {}); }
  fb.box(COL(), 4.8, 0.3, 4.8, L.x, 29, L.z, 0, undefined, {}); fb.put('cyl', mat('#9fb4b0', { rough: 0.12, metal: 0.2 }), 1.1, 2.4, 1.1, L.x, 30.3, L.z, 0, undefined, {}); fb.put('cone', ROOF(), 1.5, 1.4, 1.5, L.x, 32.2, L.z, 0, undefined, {});
  // sea wall, quay, steps, crates
  const Q = M.stone(); for (let i = 0; i < 60; i++) sb.box(Q, 9.1, 3.4, 3, -270 + i * 9.1, 0.4, 11 + Math.sin(i * 0.6) * 0.4, 0, i % 2 ? '#d8cdb8' : '#c8bba2'); const r = rng(9); for (let i = 0; i < 60; i++) sb.put('box', i % 3 ? M.teak() : mat('#a58a5c', { kind: 'fabric' }), 1.2, r.range(0.8, 1.6), 1.1, r.range(-120, 130), 2.5, r.range(4, 9), r() * 3);
  for (let i = 0; i < 9; i++) palm(sb, -110 + i * 9 + (i > 3 ? 90 : 0) + r() * 4, r.range(-6, 0), r.range(10, 15), i + 20, 1.6);
  fb.build(parent); sb.build(parent);
  mesh(new THREE.BoxGeometry(640, 2, 330), mat('#b9a47e', { kind: 'stone', rough: 0.98, scale: 0.12, bump: 0.05 }), parent, 0, 0.6, -153);
  const pole = new THREE.Group(); pole.position.set(-5, 20, z + 6); parent.add(pole); mesh(new THREE.CylinderGeometry(0.13, 0.22, 17, 12), COL(), pole, 0, 8.5, 0); const fl = cloth(9, 5.4, M.cloth(flag), { flag: true, amp: 0.8, nx: 28, ny: 10 }); fl.position.set(4.6, 13.6, 0); pole.add(fl);
  return { batch: fb, flag: fl, pole };
}

import * as THREE from 'three';
import { mat, M } from './materials.js';
import { Batch, mesh, lathe, rbox, tube, V, canvasTex, cloth } from './kit.js';
import { rng } from './noise.js';

/** Loft a hull from stations. half(x), deck(x), keel; returns geometry with a vertex-colour livery. */
function hullGeo(L, B, H, D, { ram = true, livery }) {
  const S = 90, P = 22, pos = [], col = [], idx = [], c = new THREE.Color();
  for (let i = 0; i <= S; i++) {
    const u = i / S, x = (u - 0.5) * L, bow = Math.pow(Math.max(0, (u - 0.62) / 0.38), 2.1), st = Math.pow(Math.max(0, (0.2 - u) / 0.2), 2.4);
    const half = (B / 2) * (1 - bow * 0.985) * (1 - st * 0.72), sheer = H + 0.05 * H * Math.pow((u - 0.45) * 2, 2) * 2.4;
    for (let j = 0; j <= P; j++) {
      const v = j / P, y = -D + (sheer + D) * v; const uw = y < 0 ? Math.pow(Math.max(0, 1 + y / D), 0.42) : 1, tum = y > 0 ? 1 - 0.13 * Math.pow(y / sheer, 1.6) + bow * 0.5 * Math.pow(y / sheer, 2) : 1;
      let xx = x; if (u > 0.9) xx += (ram ? (y < 0 ? 1 - Math.abs(y + D * 0.45) / D : -0.35 * (y / sheer)) : y / sheer) * ((u - 0.9) / 0.1) * L * 0.032; if (u < 0.08) xx -= Math.max(0, y / sheer) * ((0.08 - u) / 0.08) * L * 0.025;
      pos.push(xx, y, half * uw * tum); c.set(livery(y, sheer)); col.push(c.r, c.g, c.b);
    }
  }
  const n = (S + 1) * (P + 1); for (let i = 0; i < n; i++) { pos.push(pos[i * 3], pos[i * 3 + 1], -pos[i * 3 + 2]); col.push(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]); }
  for (let i = 0; i < S; i++) for (let j = 0; j < P; j++) { const a = i * (P + 1) + j, b = a + P + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); const A = a + n, Bb = b + n; idx.push(A, A + 1, Bb, Bb, A + 1, Bb + 1); }
  for (let i = 0; i < S; i++) { const a = i * (P + 1) + P, b = a + P + 1; idx.push(a, b, a + n, b, b + n, a + n); } // deck
  for (let j = 0; j < P; j++) idx.push(j, j + 1, j + n, j + 1, j + 1 + n, j + n);
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return { g, half: (u) => { const bow = Math.pow(Math.max(0, (u - 0.62) / 0.38), 2.1), st = Math.pow(Math.max(0, (0.2 - u) / 0.2), 2.4); return (B / 2) * (1 - bow * 0.985) * (1 - st * 0.72) * 0.87; }, deck: (u) => H + 0.05 * H * Math.pow((u - 0.45) * 2, 2) * 2.4 };
}
export const whiteEnsign = () => canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#ece6d8'; g.fillRect(0, 0, w, h); g.fillStyle = '#a82a2a'; g.fillRect(0, h * 0.42, w, h * 0.16); g.fillRect(w * 0.45, 0, w * 0.1, h);
  const W = w * 0.45, H = h * 0.42; g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.fillStyle = '#22315e'; g.fillRect(0, 0, W, H);
  const X = (c, l) => { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, H); g.moveTo(W, 0); g.lineTo(0, H); g.stroke(); }; X('#ece6d8', H * 0.2); X('#a82a2a', H * 0.07);
  g.fillStyle = '#ece6d8'; g.fillRect(0, H * 0.33, W, H * 0.34); g.fillRect(W * 0.41, 0, W * 0.18, H); g.fillStyle = '#a82a2a'; g.fillRect(0, H * 0.4, W, H * 0.2); g.fillRect(W * 0.445, 0, W * 0.11, H); g.restore();
});
let ensignMat;
export const flagMat = (kind) => kind === 'ensign' ? (ensignMat ??= mat('#ffffff', { map: whiteEnsign(), kind: 'fabric', rough: 0.85, bump: 0.002, side: 2, local: true, cacheKey: 'ensign' })) : M.cloth(kind);

/** Victorian-livery protected cruiser (black hull, white upperworks, buff funnels). Bow points +X; scale = length/112. */
export function warship({ length = 112, funnels = 2, seed = 1, guns = 5 } = {}) {
  const L = 112, k = length / L, root = new THREE.Group(), g = new THREE.Group(); g.scale.setScalar(k); root.add(g);
  const black = '#1b1d21', white = '#e6decb', buff = '#d6a457', H = 6.6, B = 18.4;
  const h = hullGeo(L, B, H, 5, { livery: (y, s) => (y < 0.25 ? '#6b241c' : y < 0.62 ? '#e6decb' : y > s - 0.55 ? '#c9a35a' : black) });
  mesh(h.g, mat('#ffffff', { vertexColors: true, kind: 'metal', rough: 0.5, metal: 0.15, bump: 0.01, scale: 0.5, local: true, side: 2 }), g);
  const b = new Batch(), W = mat(white, { kind: 'metal', rough: 0.6, metal: 0.05, bump: 0.008, scale: 0.6, local: true }), BF = mat(buff, { kind: 'metal', rough: 0.55, metal: 0.05, bump: 0.008, scale: 0.6, local: true }), IR = M.iron(true), DK = mat('#a98b62', { kind: 'wood', rough: 0.8, local: true, scale: 0.4 }), BR = M.brass(true), GL = mat('#101820', { rough: 0.15, local: true });
  const X = (u) => (u - 0.5) * L;
  // planked deck laid just above the steel deck
  for (let i = 3; i < 88; i++) { const u = i / 90; b.box(DK, L / 90 + 0.02, 0.12, h.half(u) * 1.93, X(u), h.deck(u) + 0.02, 0, 0, i % 2 ? '#fff' : '#efe6d6'); }
  // rails and portholes
  for (let i = 4; i < 87; i += 1) { const u = i / 90, z = h.half(u) * 0.97, y = h.deck(u); for (const s of [-1, 1]) { b.cyl(W, 0.045, 1.1, X(u), y + 0.55, s * z); const u2 = (i + 1) / 90, z2 = h.half(u2) * 0.97, y2 = h.deck(u2); for (const r of [0.55, 1.1]) b.rod(W, V(X(u), y + r, s * z), V(X(u2), y2 + r, s * z2), 0.03); } }
  for (let i = 8; i < 78; i += 1.5) for (const s of [-1, 1]) { const u = i / 90, y = 4.3; const z = (h.half(u) / 0.87) * (1 - 0.13 * Math.pow(y / H, 1.6)); b.put('cyl8', BR, 0.3, 0.1, 0.3, X(u), y, s * (z + 0.02), 0, undefined, undefined, Math.PI / 2); b.put('cyl8', GL, 0.21, 0.14, 0.21, X(u), y, s * (z + 0.02), 0, undefined, undefined, Math.PI / 2); }
  // superstructure
  const dk = H, R = (w, hh, d, x, y, z = 0, m = W) => b.put('rbox', m, w, hh, d, x, y + hh / 2, z);
  R(48, 2.5, 11, -1, dk); R(50, 0.22, 13.4, -1, dk + 2.5, 0, DK); R(9, 2.6, 8, 21, dk + 2.6); R(10, 0.2, 14.5, 21, dk + 5.2, 0, DK); R(4.6, 2.3, 4.4, 22, dk + 5.4); R(5, 0.2, 5, 22, dk + 7.7, 0, BF); R(7, 2.5, 7.5, -23, dk + 2.6); R(8, 0.2, 9.5, -23, dk + 5.1, 0, DK);
  for (const [x, w] of [[21, 9.4], [-23, 7.4]]) for (let i = 0; i < 7; i++) for (const s of [-1, 1]) b.box(GL, w / 12, 0.8, 0.1, x + (i / 6 - 0.5) * w * 0.82, dk + 4.2, s * (x > 0 ? 4.0 : 3.76));
  for (let i = -21; i <= 19; i += 3.4) for (const s of [-1, 1]) b.box(GL, 1.1, 1.0, 0.1, i, dk + 1.4, s * 5.5);
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { b.cyl(W, 0.04, 1, 16.4 + i * 0.85, dk + 5.8, s * 7.1); }
  for (const s of [-1, 1]) b.rod(W, V(16.4, dk + 6.3, s * 7.1), V(25.8, dk + 6.3, s * 7.1), 0.035);
  // funnels
  const fx = funnels === 2 ? [7.5, -7] : [0]; const F = lathe([[2.15, 0], [2.15, 12.2], [2.42, 12.3], [2.42, 12.9], [2.15, 13], [2.0, 13], [1.95, 9]], 36);
  for (const x of fx) { const f = mesh(F, BF, g, x, dk + 2.5, 0); f.scale.x = 1.15; f.rotation.z = 0.035; const c = mesh(new THREE.CylinderGeometry(2.2, 2.2, 1.5, 36, 1, true), mat('#17171a', { kind: 'metal', rough: 0.7, local: true, side: 2 }), g, x - 0.43, dk + 14.75, 0); c.scale.set(1.19, 1, 1.05); b.cyl(BF, 0.22, 12.5, x + 2.9, dk + 8.6, 0); for (const [a, d] of [[6, 6], [-6, 6], [5, -6], [-5, -6]]) b.rod(IR, V(x, dk + 13, 0), V(x + a, dk + 2.6, d), 0.035); }
  // masts, tops, yards, rigging
  for (const [x, hh] of [[14.5, 31], [-16, 28]]) {
    mesh(new THREE.CylinderGeometry(0.28, 0.62, hh, 16), BF, g, x, dk + 2.5 + hh / 2, 0); mesh(lathe([[1.1, 0], [1.9, 0.6], [1.9, 1.9], [1.7, 1.9], [1.7, 0.8], [0, 0.8]], 24), BF, g, x, dk + 14, 0); b.put('cyl8', BF, 0.16, 15, 0.16, x, dk + 23, 0, 0, undefined, undefined, Math.PI / 2); b.put('cyl8', BF, 0.13, 10, 0.13, x, dk + 27, 0, 0, undefined, undefined, Math.PI / 2);
    for (const s of [-1, 1]) { for (let j = 0; j < 4; j++) b.rod(IR, V(x, dk + 14 + 0.5, s * 0.9), V(x - 2.4 + j * 1.5, dk, s * 8.3), 0.035); b.rod(IR, V(x, dk + 27, s * 5), V(x, dk + 31, 0), 0.03); b.rod(IR, V(x, dk + 23, s * 7.4), V(x, dk + 30, 0), 0.03); }
  }
  b.rod(IR, V(14.5, dk + 32, 0), V(X(0.985), H + 1, 0), 0.04); b.rod(IR, V(-16, dk + 29, 0), V(X(0.03), H + 1, 0), 0.04); b.rod(IR, V(14.5, dk + 32, 0), V(-16, dk + 29, 0), 0.035);
  // boats on davits, ventilator cowls
  for (const s of [-1, 1]) for (const x of [3, -5.5, -13]) { const bt = mesh(new THREE.SphereGeometry(1, 20, 12, 0, 6.3, Math.PI / 2, Math.PI / 2), W, g, x, dk + 5.2, s * 7.6); bt.scale.set(3.4, 1.35, 1.0); b.put('rbox', DK, 6.2, 0.12, 1.5, x, dk + 5.18, s * 7.6); for (const d of [-2.6, 2.6]) { b.rod(IR, V(x + d, dk + 2.6, s * 6.4), V(x + d, dk + 6.3, s * 6.9), 0.09); b.rod(IR, V(x + d, dk + 6.3, s * 6.9), V(x + d, dk + 6.5, s * 7.7), 0.08); } }
  const cowl = tube([V(0, 0, 0), V(0, 2.4, 0), V(0.35, 3, 0), V(1, 3.15, 0)], 0.42, 14, 14); for (const [x, z] of [[2, 3], [2, -3], [-1, 3], [-1, -3], [12, 3], [12, -3], [-12, 3], [-12, -3]]) { mesh(cowl, W, g, x, dk + 2.6, z); const m = mesh(lathe([[0.42, 0], [0.8, 0.3], [0.72, 0.3], [0.35, 0]], 18).rotateZ(-Math.PI / 2), W, g, x + 0.9, dk + 5.73, z); m.material = W; }
  // guns: fore/aft shields, broadside battery
  const gunList = []; const gun = (x, y, z, ry, s) => { const q = new THREE.Group(); q.position.set(x, y, z); q.rotation.y = ry; q.scale.setScalar(s); g.add(q); mesh(lathe([[2.1, 0], [2.1, 0.5], [1.6, 0.6], [0, 0.6]], 24), IR, q); const sh = mesh(lathe([[1.7, 0], [1.75, 1.5], [1.3, 2.1], [0, 2.15]], 28, Math.PI * 0.0, Math.PI), W, q, 0, 0.6, 0); sh.rotation.y = 0; mesh(rbox(0.3, 2.1, 3.2, 0.1), W, q, 0.6, 1.6, 0); const brl = new THREE.Group(); brl.position.set(0.4, 1.75, 0); q.add(brl); mesh(lathe([[0, -1.6], [0.42, -1.5], [0.42, 1.4], [0.3, 1.6], [0.24, 5.4], [0.29, 5.6], [0.29, 5.9], [0.12, 5.9]], 20).rotateZ(-Math.PI / 2), mat('#3a3d41', { kind: 'metal', rough: 0.45, metal: 0.6, local: true }), brl); gunList.push({ q, brl, s }); };
  gun(X(0.86), H + 0.5, 0, 0, 1.25); gun(X(0.13), H + 0.6, 0, Math.PI, 1.25);
  for (const s of [-1, 1]) for (let i = 0; i < guns; i++) { const x = -19 + (i * 38) / (guns - 1); gun(x, dk + 0.1, s * 7.1, -s * Math.PI / 2, 0.72); }
  // crew
  const r = rng(seed); for (let i = 0; i < 34; i++) { const u = r.range(0.1, 0.9), z = r.range(-0.75, 0.75) * h.half(u); if (Math.abs(z) < 5.6 && u > 0.3 && u < 0.72) continue; const y = h.deck(u); b.put('rbox', W, 0.42, 1.25, 0.34, X(u), y + 0.75, z); b.put('sph', mat('#a8714f', { local: true }), 0.17, 0.2, 0.17, X(u), y + 1.55, z); b.put('cyl8', DK, 0.27, 0.12, 0.27, X(u), y + 1.72, z); }
  b.build(g);
  const fl = cloth(8, 4.4, flagMat('ensign'), { flag: true, amp: 0.75, nx: 30, ny: 10 }); fl.position.set(X(0.0) - 4.4, H + 9.2, 0); fl.rotation.y = Math.PI; g.add(fl); b.rod; const fs = mesh(new THREE.CylinderGeometry(0.1, 0.14, 11.5, 10), BF, g, X(0) - 0.35, H + 5.6, 0);
  root.guns = gunList; root.k = k; root.funnelTops = fx.map((x) => V(x * k - 0.4, (dk + 15.6) * k, 0));
  root.tick = (t) => { fl.userData.wind(t + seed); };
  /** muzzle world position of gun i */
  root.muzzle = (i) => { root.updateMatrixWorld(true); return gunList[i].brl.localToWorld(V(6.2, 0, 0)); };
  root.recoil = (i, dt) => { gunList[i].brl.position.x = 0.4 - (dt > 0 ? 1.1 * Math.exp(-dt * 3.2) * Math.min(1, dt / 0.03) : 0); };
  return root;
}
/** lateen-rigged dhow, about 16 m */
export function dhow({ sail = true, seed = 1, sailCol = '#e3d3b0' } = {}) {
  const root = new THREE.Group(), L = 16;
  const h = hullGeo(L, 4.6, 1.7, 1.2, { ram: false, livery: (y, s) => (y < 0.12 ? '#d9cfb6' : y > s - 0.22 ? '#b98a4c' : '#70452a') });
  mesh(h.g, mat('#fff', { vertexColors: true, kind: 'wood', rough: 0.75, bump: 0.02, scale: 0.5, local: true, side: 2 }), root);
  const w = M.teak(true), b = new Batch(); b.put('rbox', w, 11, 0.12, 3.2, -0.4, 1.5, 0); b.put('rbox', w, 2.6, 1.1, 2.6, -6, 2.3, 0); for (let i = 0; i < 6; i++) b.put('rbox', mat('#a58a5c', { kind: 'fabric', local: true }), 0.9, 0.7, 0.9, -3 + i * 1.1, 1.9, i % 2 ? 0.6 : -0.6, i);
  b.rod(w, V(0.6, 1, 0), V(1.7, 11, 0), 0.15); b.rod(w, V(6.6, 2.6, 0.2), V(-5.6, 13.6, 0.2), 0.12); b.rod(M.dark(true), V(1.7, 11, 0), V(-7, 2.4, 1), 0.03); b.rod(M.dark(true), V(1.7, 11, 0), V(7.6, 2.4, 0), 0.03);
  for (const x of [-6.1, -2.4]) { b.put('rbox', M.cloth('#d8ccb2'), 0.4, 0.9, 0.4, x, 2.7, 0.5); b.put('sph', mat('#5f3a26', { local: true }), 0.17, 0.2, 0.17, x, 3.35, 0.5); } b.build(root);
  if (sail) { const N = 14, g = new THREE.BufferGeometry(), P = [], I = [], a = V(6.4, 2.8, 0.2), c = V(-5.4, 13.4, 0.2), e = V(-5.2, 2.6, 0.2); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N, v = j / N, p = a.clone().lerp(c, u).lerp(e, v * u); P.push(p.x, p.y, p.z + Math.sin(Math.PI * u * (1 - u * 0.2)) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.05)) * 1.7); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i; I.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); mesh(g, M.cloth(sailCol), root); }
  return root;
}
/** deck gun on pedestal, barrel along -Z. recoil(dt) drives the slide. */
export function navalGun() {
  const g = new THREE.Group(), st = mat('#4a4f55', { kind: 'metal', rough: 0.36, metal: 0.85, bump: 0.003, local: true }), W = mat('#ddd4bf', { kind: 'metal', rough: 0.5, metal: 0.1, bump: 0.004, local: true }), br = M.brass(true), ir = M.iron(true);
  mesh(lathe([[0.95, 0], [0.95, 0.09], [0.82, 0.14], [0.5, 0.22], [0.42, 0.75], [0.52, 0.9], [0, 0.92]], 40), W, g); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 6), ir, g, Math.cos(a) * 0.88, 0.12, Math.sin(a) * 0.88); }
  const top = new THREE.Group(); top.position.y = 0.9; g.add(top); for (const s of [-1, 1]) { mesh(rbox(0.1, 0.75, 0.62, 0.05), W, top, s * 0.4, 0.3, 0); mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 24).rotateZ(Math.PI / 2), br, top, s * 0.44, 0.48, 0); }
  const slide = new THREE.Group(); slide.position.set(0, 0.48, 0); slide.rotation.x = 0.07; top.add(slide); mesh(new THREE.CylinderGeometry(0.27, 0.27, 1.0, 32).rotateX(Math.PI / 2), W, slide, 0, 0, -0.25);
  const brl = new THREE.Group(); slide.add(brl); mesh(lathe([[0, -0.9], [0.2, -0.88], [0.225, -0.8], [0.225, 0.5], [0.19, 0.55], [0.185, 1.4], [0.15, 1.45], [0.125, 3.55], [0.15, 3.65], [0.15, 3.82], [0.13, 3.84], [0.08, 3.84], [0.075, 3.0]], 40).rotateX(-Math.PI / 2), st, brl); for (const z of [-0.5, -1.42]) mesh(new THREE.TorusGeometry(z > -1 ? 0.226 : 0.188, 0.016, 10, 36), br, brl, 0, 0, z);
  mesh(rbox(0.3, 0.34, 0.24, 0.05), st, brl, 0, 0, 0.9); mesh(tube([V(0.15, 0, 0.95), V(0.3, 0.02, 1.0), V(0.34, -0.12, 1.0)], 0.022, 12, 8), br, brl); mesh(new THREE.SphereGeometry(0.045, 14, 10), br, brl, 0.34, -0.14, 1.0);
  for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.95, 16).rotateX(Math.PI / 2), br, slide, s * 0.17, -0.27, -0.2);
  const wh = mesh(new THREE.TorusGeometry(0.19, 0.018, 8, 30).rotateY(Math.PI / 2), br, top, -0.62, 0.1, 0.25); for (let i = 0; i < 3; i++) { const q = mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.38, 8), br, top, -0.62, 0.1, 0.25); q.rotation.x = (i * Math.PI) / 3; } g.wheel = wh;
  mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.5, 14).rotateX(Math.PI / 2), br, slide, -0.33, 0.28, 0.15);
  g.recoil = (dt) => (brl.position.z = dt > 0 ? 0.55 * Math.min(1, dt / 0.04) * Math.exp(-Math.max(0, dt - 0.04) * 3.4) : 0); g.muzzleP = () => { g.updateMatrixWorld(true); return brl.localToWorld(V(0, 0, -3.95)); }; return g;
}

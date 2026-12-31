import * as THREE from 'three';
import { SKIES, outdoor } from './sky.js';
import { mat, M } from './materials.js';
import { Batch, mesh, V } from './kit.js';
import { Geo } from './geo.js';
import { rng, lerp, clamp, smooth, wob } from './noise.js';

/* Western Australian wheatbelt kit: skies, red soil, wind-blown wheat, gums, fences, windmill, homestead. */
Object.assign(SKIES, {
  sunrise: { zenith: '#5d7fa3', mid: '#dcb79c', horizon: '#ffcf8a', sun: '#ffc484', cloud: '#ffe2c4', shade: '#a98a98', cover: 0.54, sunI: 3.7, ambI: 0.8, fog: 0.006 },
  outback: { zenith: '#4a86b6', mid: '#a9cbd2', horizon: '#f3dcb0', sun: '#ffdfae', cloud: '#fff4e2', shade: '#b8aca8', cover: 0.57, sunI: 3.9, ambI: 0.85, fog: 0.004 },
  sunset: { zenith: '#434f7c', mid: '#cd866c', horizon: '#ffb25e', sun: '#ffa25a', cloud: '#ffc094', shade: '#7f5872', cover: 0.5, sunI: 3.7, ambI: 0.72, fog: 0.005 },
});
export const SOIL = '#a95a34', STUBBLE = '#c99f56';

/** scene + sky + ground in one call. h(x,z) height, field(x,z) 0..1 wheat cover */
export function land(renderer, { sky = 'outback', sun = [-50, 42, 40], area = 14, center = [0, 0, 0], fog, h = () => 0, field = () => 0, size = 240, seg = 180, focus = [0, 0], map = 3072, tracks } = {}) {
  const scene = new THREE.Scene(), env = outdoor(scene, renderer, { sky, sun, area, center, map, fog }); env.sun.shadow.normalBias = area / 110; env.sun.shadow.bias = -0.0016;
  // finer cells near the focus so close ground has relief
  const g = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(SOIL), b = new THREE.Color(STUBBLE), d = new THREE.Color('#7d3f26'), q = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2.2) * size; const x = f(p.getX(i)) + focus[0], z = f(p.getZ(i)) + focus[1]; p.setXYZ(i, x, h(x, z), z); const n = 0.5 + 0.5 * wob(x * 0.35 + z * 0.21, 3) * wob(z * 0.4 - x * 0.13, 8); q.copy(a).lerp(d, 0.45 * n).lerp(b, clamp(field(x, z)) * 0.8); if (tracks) q.lerp(d, 0.5 * tracks(x, z)); c.set([q.r, q.g, q.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); const G = mesh(g, mat('#ffffff', { kind: 'stone', rough: 0.96, bump: 0.05, vertexColors: true, env: 0.6 }), scene); G.castShadow = false;
  return { scene, env, h, field, sunDir: env.dir };
}

/** wheat: clumps of stalks with ears, bent by travelling gusts and pushed aside by up to 8 bodies */
export class Wheat {
  constructor(parent, { n = 14000, h = () => 0, mask = () => 1, center = [0, 0], radius = 60, near = 1, height = 0.95, seed = 5, colA = '#8f6a2c', colB = '#e3b454', sector, wind = 1, cast = true } = {}) {
    const r = rng(seed), g = new Geo(), A = new THREE.Color(colA), B = new THREE.Color(colB), E2 = new THREE.Color('#f2cf7c'), q = new THREE.Color();
    for (let k = 0; k < 7; k++) {
      const a = r() * 6.28, R = 0.13 * Math.sqrt(r()), x = Math.cos(a) * R, z = Math.sin(a) * R, H = r.range(0.78, 1.05), lx = r.range(-0.12, 0.12), lz = r.range(-0.12, 0.12), yaw = r() * 3.14, w = 0.0055;
      const b0 = g.count; for (let i = 0; i <= 3; i++) { const s = i / 3; q.copy(A).lerp(B, s * s); for (const sg of [-1, 1]) g.v(x + lx * s * s + Math.cos(yaw) * w * sg, H * s, z + lz * s * s + Math.sin(yaw) * w * sg, Math.cos(a) * 0.35, 0.9, Math.sin(a) * 0.35, q); if (i) { const m = b0 + i * 2; g.i.push(m - 2, m - 1, m, m, m - 1, m + 1); } }
      const dx = lx * 1.6 + r.range(-0.05, 0.05), dz = lz * 1.6 + r.range(-0.05, 0.05), T = 0.13 * r.range(0.8, 1.15); for (const o of [0, 1.57]) { const cx = Math.cos(yaw + o) * 0.0165, cz = Math.sin(yaw + o) * 0.0165, X = x + lx, Z = z + lz, m = g.count; q.copy(B); g.v(X, H - 0.02, Z, 0, 1, 0, q); g.v(X + cx + dx * 0.35, H + T * 0.4, Z + cz + dz * 0.35, cx * 20, 0.8, cz * 20, E2); g.v(X - cx + dx * 0.35, H + T * 0.4, Z - cz + dz * 0.35, -cx * 20, 0.8, -cz * 20, E2); g.v(X + dx, H + T, Z + dz, 0, 1, 0, E2); g.i.push(m, m + 1, m + 2, m + 1, m + 3, m + 2); }
      if (k % 2) { const yy = H * r.range(0.3, 0.55), la = r() * 6.28, m = g.count, L = 0.2; q.copy(A).lerp(B, 0.5); g.v(x, yy, z, 0, 1, 0, q); g.v(x + Math.cos(la) * L * 0.5 + 0.007, yy + 0.09, z + Math.sin(la) * L * 0.5, 0, 1, 0, q); g.v(x + Math.cos(la) * L * 0.5 - 0.007, yy + 0.09, z + Math.sin(la) * L * 0.5, 0, 1, 0, q); g.v(x + Math.cos(la) * L, yy + 0.02, z + Math.sin(la) * L, 0, 1, 0, q); g.i.push(m, m + 1, m + 2, m + 1, m + 3, m + 2); }
    }
    this.u = { wt: { value: 0 }, wk: { value: wind }, push: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0)) } };
    const inject = (s) => { Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wt,wk;uniform vec4 push[8];').replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 o=vec3(instanceMatrix[3]); float H=transformed.y; float k=H*H; float g1=sin(o.x*.32+o.z*.21-wt*1.5)*.5+.5; float g2=sin(o.x*.9-o.z*.5-wt*2.6+sin(o.z*.4)*2.); float am=wk*(.05+.13*g1+.035*g2+.012*sin(wt*7.+o.x*9.+o.z*7.));
        float sc=length(vec3(instanceMatrix[1])); vec2 off=vec2(1.,.35)*am*k;
        for(int i=0;i<8;i++){vec2 d=o.xz-push[i].xy;float L=length(d);float f=smoothstep(push[i].z,push[i].z*.35,L)*push[i].w;off+=d/(L+.05)*f*k*.55;transformed.y-=f*k*.42;}
        mat3 im=mat3(instanceMatrix); vec3 lo=transpose(im)*vec3(off.x,0.,off.y)/(sc*sc)*sc; transformed+=lo; transformed.y-=dot(off,off)*.4; }`); };
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide, envMapIntensity: 0.9 }); m.onBeforeCompile = inject; m.customProgramCacheKey = () => 'wheat';
    const spots = []; let guard = 0; while (spots.length < n && guard++ < n * 12) { const R = radius * Math.pow(r(), near), a = sector ? r.range(sector[0], sector[1]) : r() * 6.2832, x = center[0] + Math.sin(a) * R, z = center[1] + Math.cos(a) * R; if (r() > mask(x, z)) continue; spots.push([x, z, R]); }
    const im = (this.mesh = new THREE.InstancedMesh(g.build(), m, spots.length)), o = new THREE.Object3D(), col = new THREE.Color();
    spots.forEach(([x, z, R], i) => { const far = 1 + (R / radius) * 1.5; o.position.set(x, h(x, z) - 0.03, z); o.rotation.set(r.range(-0.06, 0.06), r() * 6.28, r.range(-0.06, 0.06)); const s = height * r.range(0.86, 1.12); o.scale.set(s * far, s, s * far); o.updateMatrix(); im.setMatrixAt(i, o.matrix); const k = r.range(0.8, 1.12); im.setColorAt(i, col.setRGB(k * r.range(0.97, 1.04), k * r.range(0.95, 1.02), k * r.range(0.85, 1.05))); });
    im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false; parent.add(im);
    const dm = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); dm.onBeforeCompile = inject; dm.customProgramCacheKey = () => 'wheatD'; im.customDepthMaterial = dm;
  }
  tick(t) { this.u.wt.value = t; }
  /** bodies: [[x, z, radius, strength], ...] */
  part(list) { for (let i = 0; i < 8; i++) { const b = list[i]; b ? this.u.push.value[i].set(...b) : this.u.push.value[i].set(0, -999, 0.01, 0); } }
}

/** eucalypt: pale leaning trunk, forked limbs, drooping leaf clouds */
export function gumGeo(seed = 1) {
  const r = rng(seed * 31 + 7), g = new Geo(), bark = new THREE.Color('#d6c6ae'), bark2 = new THREE.Color('#8d6f58'), q = new THREE.Color(), leafA = new THREE.Color('#4d5f38'), leafB = new THREE.Color('#93a065'), tips = [];
  const limb = (p, d, L, R, lvl) => { const pts = [p.clone()], v = d.clone(); for (let i = 0; i < 6; i++) { v.add(V(r.range(-0.16, 0.16), 0.05, r.range(-0.16, 0.16))).normalize(); pts.push(pts.at(-1).clone().addScaledVector(v, L / 6)); } g.tube(pts, (i, u) => { const x = R * lerp(1, 0.6, u) * (lvl === 0 ? 1 + 0.5 * Math.pow(1 - u, 6) : 1); return [x, x]; }, (u, a) => q.copy(bark).lerp(bark2, clamp(0.35 + 0.5 * Math.sin(a * 2 + u * 9) + (lvl === 0 ? 0.4 * (1 - u) : 0))), lvl ? 6 : 9);
    const n = lvl === 0 ? 4 : 3; if (lvl < 2) for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + r(), nd = v.clone().multiplyScalar(0.55).add(V(Math.cos(a) * 0.75, r.range(0.2, 0.55), Math.sin(a) * 0.75)).normalize(); limb(pts[lvl === 0 ? 4 + (i % 3) : 4 + (i % 3)] ?? pts[6], nd, L * r.range(0.5, 0.72), R * 0.52, lvl + 1); } else tips.push(pts[6], pts[4]); };
  limb(V(0, -0.1, 0), V(r.range(-0.18, 0.18), 1, r.range(-0.12, 0.12)), 2.7, 0.17, 0);
  for (const T of tips) for (let i = 0; i < 74; i++) { const n = V(r.range(-1, 1), r.range(-0.5, 0.9), r.range(-1, 1)).normalize(), R = 0.62 * Math.cbrt(r()), p = T.clone().add(V(n.x * R * 1.15, n.y * R * 0.62, n.z * R * 1.15)), d = V(n.x * 0.5, -1, n.z * 0.5).normalize(), nn = V(n.x, 0.8 + n.y, n.z).normalize(), sh = 0.55 + 0.45 * smooth(-0.6, 0.8, n.y) + r.range(-0.1, 0.1); g.strand(p, d, r.range(0.13, 0.24), 0.028, nn, leafA.clone().multiplyScalar(sh), leafB.clone().multiplyScalar(sh), { segs: 1, droop: 0.02, lift: 0, blunt: 0.3 }); }
  return g.build();
}
let leafMat; export function gums(parent, list, seed = 1) {
  leafMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  for (let v = 0; v < 3; v++) { const L = list.filter((_, i) => i % 3 === v); if (!L.length) continue; const im = new THREE.InstancedMesh(gumGeo(seed + v), leafMat, L.length), o = new THREE.Object3D(); L.forEach(([x, y, z, s = 1, ry = 0], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; parent.add(im); }
}
/** hazy band of distant bush */
export function treeline(parent, { h = () => 0, dist = 95, n = 130, seed = 3, center = [0, 0], arc = [0, 6.28] } = {}) { const r = rng(seed); gums(parent, Array.from({ length: n }, () => { const a = r.range(...arc), R = dist * r.range(0.85, 1.5), x = center[0] + Math.sin(a) * R, z = center[1] + Math.cos(a) * R; return [x, h(x, z), z, r.range(0.9, 1.9), r() * 6]; }), seed + 10); }
/** grey-green saltbush, dry tussocks and stones scattered on bare soil */
export function scrub(parent, { n = 260, h = () => 0, mask = () => 1, center = [0, 0], radius = 30, seed = 8 } = {}) {
  const r = rng(seed), g = new Geo(), a = new THREE.Color('#7c6a38'), b = new THREE.Color('#cdb176'); for (let i = 0; i < 46; i++) { const t = r() * 6.28, d = V(Math.cos(t) * r.range(0.2, 0.9), 1, Math.sin(t) * r.range(0.2, 0.9)).normalize(); g.strand(V(Math.cos(t) * 0.04, 0, Math.sin(t) * 0.04), d, r.range(0.18, 0.36), 0.006, V(d.x, 0.6, d.z).normalize(), a, b, { segs: 2, droop: 0.07, lift: 0 }); }
  const im = new THREE.InstancedMesh(g.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), n), st = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.07, 1), mat('#a8694a', { kind: 'stone', rough: 0.95 }), n), o = new THREE.Object3D(); let k = 0, j = 0;
  for (let i = 0; i < n * 2; i++) { const R = radius * Math.sqrt(r()), t = r() * 6.28, x = center[0] + Math.cos(t) * R, z = center[1] + Math.sin(t) * R; if (r() > mask(x, z)) continue; o.position.set(x, h(x, z), z); o.rotation.set(0, r() * 6, 0); if (i % 2) { o.scale.setScalar(r.range(0.6, 1.5)); o.updateMatrix(); if (k < n) im.setMatrixAt(k++, o.matrix); } else { o.scale.set(r.range(0.3, 1.5), r.range(0.2, 0.8), r.range(0.3, 1.3)); o.updateMatrix(); if (j < n) st.setMatrixAt(j++, o.matrix); } }
  im.count = k; st.count = j; for (const m of [im, st]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m); }
}
/** split-post and wire fence along points; `gap(i)` marks posts that lean or lie broken. rails: timber rails instead of wire */
export function fence(parent, pts, { h = () => 0, step = 2.4, broken = () => 0, rails = false, seed = 2 } = {}) {
  const r = rng(seed), b = new Batch(), W = mat('#8f7a62', { kind: 'woodv', rough: 0.92, bump: 0.02 }), Wh = mat('#97816a', { kind: 'wood', rough: 0.92, bump: 0.02 }), wire = mat('#6d655c', { metal: 0.7, rough: 0.55 }), tops = []; let n = 0;
  for (let s = 0; s + 1 < pts.length; s++) { const A = V(pts[s][0], 0, pts[s][1]), B = V(pts[s + 1][0], 0, pts[s + 1][1]), L = A.distanceTo(B), k = Math.max(1, Math.round(L / step)); for (let i = s ? 1 : 0; i <= k; i++) { const p = A.clone().lerp(B, i / k), br = broken(n), y = h(p.x, p.z), lean = br ? r.range(0.75, 1.35) * (r() < 0.5 ? -1 : 1) : r.range(-0.06, 0.06), up = V(Math.sin(lean) * 0.6, Math.cos(lean), Math.sin(lean) * 0.8).normalize(), base = V(p.x, y - 0.1, p.z), top = base.clone().addScaledVector(up, 1.3 + r.range(-0.08, 0.08)); b.rod(W, base, top, 0.062 + r() * 0.015, 'cyl8', ['#fff', '#e4d8c8', '#cfc0ae'][n % 3]); tops.push({ base, top, br }); n++; } }
  for (let i = 0; i + 1 < tops.length; i++) { const P = tops[i], Q = tops[i + 1]; if (rails) { for (const f of [0.42, 0.82]) { if (P.br && f > 0.5) continue; const a = P.base.clone().lerp(P.top, f), c = Q.base.clone().lerp(Q.top, Q.br ? 0.05 : f); b.rod(Wh, a, c, 0.042, 'cyl8', i % 2 ? '#eadfce' : '#fff'); } } else for (const f of [0.35, 0.58, 0.8, 0.95]) { if ((P.br || Q.br) && f > 0.6) continue; const a = P.base.clone().lerp(P.top, f), c = Q.base.clone().lerp(Q.top, f), m = a.clone().lerp(c, 0.5); m.y -= P.br || Q.br ? 0.28 : 0.03; b.rod(wire, a, m, 0.006); b.rod(wire, m, c, 0.006); } }
  b.build(parent); return tops;
}
/** steel-lattice wind pump; .tick(t) turns the wheel */
export function windpump(parent, x, y, z, s = 1, ry = 0.5) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = ry; parent.add(g); const b = new Batch(), st = mat('#8c877e', { kind: 'metal', metal: 0.6, rough: 0.6 }), H = 7;
  for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.rod(st, V(a * 0.95, 0, c * 0.95), V(a * 0.12, H, c * 0.12), 0.035); for (let i = 0; i < 6; i++) { const y0 = (i / 6) * H, y1 = ((i + 1) / 6) * H, w0 = lerp(0.95, 0.12, i / 6), w1 = lerp(0.95, 0.12, (i + 1) / 6), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let k = 0; k < 4; k++) { const [a, c] = C[k], [d, e] = C[(k + 1) % 4]; b.rod(st, V(a * w0, y0, c * w0), V(d * w1, y1, e * w1), 0.014); b.rod(st, V(a * w1, y1, c * w1), V(d * w1, y1, e * w1), 0.016); } } b.build(g);
  const hd = new THREE.Group(); hd.position.y = H + 0.1; g.add(hd); const wh = new THREE.Group(); wh.position.z = 0.45; hd.add(wh); const bl = new Batch(), tin = mat('#b8b2a4', { kind: 'metal', metal: 0.55, rough: 0.5, side: THREE.DoubleSide, local: true }); for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; bl.put('box', tin, 0.24, 0.82, 0.012, Math.sin(a) * 0.86, Math.cos(a) * 0.86, 0, 0.5, undefined, undefined, 0, -a); } bl.build(wh); for (const R of [0.5, 1.18]) mesh(new THREE.TorusGeometry(R, 0.016, 6, 48), st, wh); mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 12).rotateX(Math.PI / 2), st, hd, 0, 0, 0.2); const tl = mesh(new THREE.BoxGeometry(0.02, 0.75, 1.2), mat('#8f1f2b', { kind: 'metal', rough: 0.6, local: true }), hd, 0, 0, -1.5); mesh(new THREE.BoxGeometry(0.04, 0.05, 1.2), st, hd, 0, 0, -0.6); tl.castShadow = true;
  g.tick = (t) => { wh.rotation.z = -t * 1.5; hd.rotation.y = 0.15 * Math.sin(t * 0.3); }; return g;
}
/** weatherboard homestead with verandah, iron roof, brick chimney and rainwater tank */
export function homestead(parent, x, y, z, s = 1, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = ry; parent.add(g); const b = new Batch(), wd = mat('#e8dcc2', { kind: 'wood', rough: 0.85, bump: 0.02 }), iron = mat('#a34d38', { kind: 'metal', rough: 0.75, metal: 0.2 }), dk = mat('#4a3a2c', { kind: 'wood', rough: 0.8 }), post = mat('#cbb994', { kind: 'woodv', rough: 0.8 });
  for (let i = 0; i < 13; i++) b.box(wd, 7, 0.215, 4.4, 0, 0.45 + i * 0.21, 0, 0, i % 2 ? '#f6ecd6' : '#fff', undefined, 0, 0); b.box(dk, 9, 0.25, 7.2, 0, 0.2, 0.4);
  for (const sd of [-1, 1]) for (let i = 0; i < 30; i++) b.put('cyl8', iron, 0.055, 3.15, 0.055, -3.95 + i * 0.272, 4.05, sd * 1.32, 0, i % 2 ? '#fff' : '#d8c2b8', undefined, sd * -1.05 + Math.PI * 0, 0); for (const sd of [-1, 1]) b.put('box', iron, 8, 3.1, 0.04, 0, 4.03, sd * 1.32, 0, '#d9c4ba', undefined, sd * -1.05); for (const sd of [-1, 1]) b.put('box', wd, 0.1, 1.5, 3.0, sd * 3.48, 3.6, 0);
  for (let i = 0; i < 30; i++) b.put('cyl8', iron, 0.05, 1.9, 0.05, -4.2 + i * 0.29, 2.88, 3.0, 0, i % 2 ? '#fff' : '#d8c2b8', undefined, 1.32); b.put('box', iron, 8.6, 1.9, 0.03, 0, 2.86, 3.0, 0, '#d9c4ba', undefined, 1.32); for (let i = 0; i < 6; i++) b.cyl(post, 0.055, 2.4, -4.1 + i * 1.64, 1.5, 3.8); b.box(post, 8.4, 0.08, 0.08, 0, 1.15, 3.8);
  b.box(dk, 0.95, 2.05, 0.08, 0, 1.4, 2.22); for (const X of [-2.2, 2.2]) { b.box(mat('#2e3b42', { rough: 0.2, metal: 0.2 }), 1.0, 1.15, 0.06, X, 1.75, 2.22); b.box(wd, 1.15, 0.08, 0.1, X, 2.36, 2.24); b.box(wd, 1.15, 0.08, 0.1, X, 1.15, 2.24); b.box(wd, 0.05, 1.15, 0.1, X, 1.75, 2.24); } b.box(mat('#9c5a42', { kind: 'stone', rough: 0.95 }), 0.75, 2.6, 0.75, 2.4, 4.6, -0.7);
  b.put('cyl', mat('#a9a498', { kind: 'metal', metal: 0.5, rough: 0.55 }), 0.95, 2.1, 0.95, -5.0, 1.3, 1.0); for (let i = 0; i < 6; i++) b.put('cyl', mat('#98938a', { kind: 'metal', metal: 0.5, rough: 0.6 }), 0.975, 0.05, 0.975, -5.0, 0.45 + i * 0.35, 1.0); b.build(g); return g;
}
/** ground haze and trailing dust colours that suit red soil */
export const DUST = ['#d9a47c', '#c98d64', '#e2b48e'];
export const warmFx = (fx, k = 1) => { fx.mat.uniforms.sunC.value.set('#ffd0a0').multiplyScalar(1.25 * k); fx.mat.uniforms.amb.value.set('#b89c88'); return fx; };

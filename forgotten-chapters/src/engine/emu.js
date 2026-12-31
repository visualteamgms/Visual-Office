import * as THREE from 'three';
import { Geo } from './geo.js';
import { rng, lerp, clamp, smooth } from './noise.js';

/* One builder makes every emu in the film: the close-up star re-posed each frame, and the flock baked into gait frames.
 * Metres, facing +Z, feet on y = 0. */
const C = (h) => new THREE.Color(h), V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const COL = { root: C('#33261c'), mid: C('#80684f'), tip: C('#b89a74'), tipD: C('#5c4735'), under: C('#c9b08c'), black: C('#17130f'), black2: C('#3b332b'), skin: C('#6d93a8'), skinD: C('#33444e'), leg: C('#6f5f4e'), legD: C('#3f352b'), beak: C('#38312b'), beak2: C('#75695b'), claw: C('#1b1613') };
export const LOD = {
  hero: { body: [26, 30], strands: 4600, neck: [22, 16], neckS: 1500, head: 20, crown: 190, sides: 12, thighS: 260, segs: 3, fw: 1, eye: true },
  mid: { body: [13, 14], strands: 420, neck: [9, 8], neckS: 60, head: 10, crown: 18, sides: 6, thighS: 28, segs: 2, fw: 2.5, eye: false },
  low: { body: [7, 7], strands: 26, neck: [5, 5], neckS: 0, head: 5, crown: 0, sides: 3, thighS: 0, segs: 1, fw: 5, eye: false },
};
const bodyC = (u) => { const z = lerp(-0.6, 0.44, u); return [0, 1.02 + 0.11 * Math.sin(Math.min(1, u * 1.12) * Math.PI * 0.72) + 0.05 * smooth(0.6, 1, u), z]; };
const bodyR = (u) => { const k = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.86))), 0.62); return [0.275 * k, 0.3 * k]; };

/** Foot path for one leg. ph in [0,1): stance first, then swing. Returns z offset, height and toe pitch. */
function foot(ph, stride, duty, lift) {
  ph = ph - Math.floor(ph); if (ph < duty) { const s = ph / duty; return { z: lerp(stride / 2, -stride / 2, s), y: 0.06 * smooth(0.72, 1, s) * lift * 2, pitch: 0.75 * smooth(0.7, 1, s) * Math.min(1, lift * 3) }; }
  const s = (ph - duty) / (1 - duty), e = s * s * (3 - 2 * s); return { z: lerp(-stride / 2, stride / 2, e), y: lift * Math.sin(Math.PI * Math.pow(s, 0.8)) + 0.12 * lift * (1 - s), pitch: lerp(0.95, -0.15, smooth(0.1, 0.85, s)) * Math.min(1, lift * 3.4) };
}
export const GAIT = { walk: { stride: 0.56, duty: 0.62, lift: 0.16, T: 1.05 }, run: { stride: 0.95, duty: 0.34, lift: 0.4, T: 0.46 } };
/** ground speed that keeps stance feet planted */
export const speedOf = (g) => GAIT[g].stride / (GAIT[g].duty * GAIT[g].T);

/** Pose from a gait phase. Every field can be overridden. */
export function pose(kind = 'stand', ph = 0, o = {}) {
  const P = { dy: 0, lean: 0, feet: [{ z: 0.03, y: 0, pitch: 0 }, { z: -0.03, y: 0, pitch: 0 }], H: [0, 1.8, 0.5], nk: 0, yaw: 0, pitch: 0, roll: 0, blink: 0, beak: 0, puff: 0, sway: 0, bounce: 0, turn: 0 };
  if (kind === 'walk' || kind === 'run') {
    const G = GAIT[kind], run = kind === 'run'; P.feet = [foot(ph, G.stride, G.duty, G.lift), foot(ph + 0.5, G.stride, G.duty, G.lift)]; const b = Math.sin(ph * 2 * TAU + (run ? 1.2 : 0.4));
    P.dy = (run ? -0.05 : -0.02) + (run ? 0.055 : 0.014) * b; P.bounce = (run ? 0.05 : 0.01) * Math.cos(ph * 2 * TAU + 1.2); P.sway = (run ? 0.03 : 0.02) * Math.sin(ph * TAU); P.lean = run ? 0.13 : 0.03;
    if (run) { P.H = [0.02 * Math.sin(ph * TAU), 1.6 + 0.02 * b, 0.86]; P.nk = 0.28; P.pitch = 0.02; } else { const w = (ph * 2) % 1; P.H = [0, 1.76 + 0.012 * b, 0.5 + 0.075 * (w < 0.35 ? smooth(0, 0.35, w) : 1 - (w - 0.35) / 0.65)]; }
  }
  if (kind === 'graze') { const k = ph - Math.floor(ph), d = smooth(0, 0.16, k) * (1 - smooth(0.8, 1, k)), n = Math.max(0, Math.sin(clamp((k - 0.2) / 0.55) * Math.PI * 3)); P.nk = d; P.H = [0, lerp(1.76, 0.5 - 0.09 * n, d), lerp(0.5, 0.95, d)]; P.pitch = lerp(0, 1.15, d); P.beak = 0.5 * Math.max(0, Math.sin(k * 40)) * d; P.lean = 0.2 * d; P.feet[1].z = -0.16; P.feet[0].z = 0.1; }
  return Object.assign(P, o);
}

/** Writes an emu into Geo buffers. Returns {coat, gloss}: rough feathers/skin, and the glossy eyes and beak. */
export function emuGeo(P, lod = 'hero', seed = 1, out = {}) {
  const L = LOD[lod], g = new Geo(), e = new Geo(), r = rng(seed * 97 + 5), hero = lod === 'hero';
  const cl = Math.cos(P.lean), sl = Math.sin(P.lean), T = (x, y, z) => { const dy = y - 1.0, dz = z + 0.02; return V(x + P.sway * 0.5, 1.0 + dy * cl - dz * sl + P.dy, -0.02 + dy * sl + dz * cl); }, D = (v) => V(v.x, v.y * cl - v.z * sl, v.y * sl + v.z * cl);
  // --- body
  const [nu, na] = L.body, pts = Array.from({ length: nu + 1 }, (_, i) => { const c = bodyC(i / nu); return T(...c); }), base = COL.root.clone().lerp(COL.mid, hero ? 0.32 : 0.62), low = COL.mid.clone().lerp(COL.under, 0.35);
  g.tube(pts, (i, u) => bodyR(u).map((x) => Math.max(0.001, x * (hero ? 0.96 : lod === 'mid' ? 1 : 1.1))), (u, a) => (Math.cos(a) * 1 > -0.2 ? base : low), na);
  // tube(): angle 0 points along up = t x side; with t=+Z and side=+X that is +Y
  const c0 = C(), c1 = C(), n = V(0, 0, 0), d = V(0, 0, 0), S = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < L.strands; i++) {
    const u = 0.02 + 0.94 * Math.pow(r(), 0.92), a = (r() - 0.5) * 2 * (0.35 + r() * 2.5), [, cy, cz] = bodyC(u), [rx, ry] = bodyR(u), R0 = r(), R1 = r(), R2 = r(), R3 = r(), s = Math.sin(a), k = Math.cos(a); if (Math.abs(a) > 2.75) continue;
    n.set(s * ry, k * rx, -0.55 * (0.45 - u)).normalize(); const side = Math.min(1, Math.abs(s) * 1.25), rump = 1 - smooth(0.05, 0.4, u);
    d.set(s * 0.28 + (R0 - 0.5) * 0.4, -0.22 - side * 0.95 - rump * 0.55, -0.72 + side * 0.25 + (R1 - 0.5) * 0.3); d.addScaledVector(n, -d.dot(n) * 0.92).normalize();
    const shade = 0.72 + 0.5 * R2, streak = R3 < 0.22; c0.copy(COL.root).multiplyScalar(shade); c1.copy(streak ? COL.tipD : COL.tip).lerp(COL.under, 0.25 * side * (k < 0 ? 1 : 0.2)).multiplyScalar(shade);
    const q = T(s * rx * 0.95, cy + k * ry * 0.95, cz), nn = D(n), dd = D(d), len = (0.13 + 0.12 * R0 + 0.09 * rump + 0.05 * side) * (1 + 0.35 * P.puff);
    g.strand(q, dd, len, (0.0085 + 0.005 * R1) * L.fw, nn, c0, c1, { segs: L.segs, droop: 0.035 + 0.05 * side, lift: (0.02 + 0.03 * R2) * (1 + P.puff), sy: -P.bounce * (0.6 + R0), sx: -P.sway * (0.5 + R1), sz: 0 });
  }
  // --- neck: cubic from chest to head
  const B = T(0, 1.2, 0.3), H = V(P.H[0] + P.sway * 0.4, P.H[1] + P.dy * 0.7, P.H[2]), k = P.nk, P1 = B.clone().add(V(0, lerp(0.2, 0.16, k), lerp(0.17, 0.34, k))), P2 = H.clone().add(V(-0.03 * P.roll, lerp(-0.26, 0.3, smooth(0.35, 1, k)), lerp(-0.045, -0.12, k)));
  const curve = new THREE.CubicBezierCurve3(B, P1, P2, H), [nn2, ns] = L.neck, NP = curve.getPoints(nn2), nr = (u) => lerp(0.125, 0.041, Math.pow(clamp(u * 1.35), 0.6)) + 0.006 * smooth(0.85, 1, u);
  const nc = C(); g.tube(NP, (i, u) => [nr(u) * (hero ? 0.94 : 1.05), nr(u) * (hero ? 0.94 : 1.05)], (u, a) => { const sk = smooth(0.42, 0.62, u) * (1 - 0.55 * smooth(0.9, 1, u)); return nc.copy(base).lerp(COL.skin, sk * (0.62 + 0.3 * Math.abs(Math.sin(a)))).lerp(COL.black2, (Math.cos(a) < -0.45 ? 0.75 : 0) * sk); }, ns);
  for (let i = 0; i < L.neckS; i++) {
    const u = Math.pow(r(), 1.25) * 0.99, a = r() * TAU, R0 = r(), R1 = r(), R2 = r(), back = Math.cos(a) < -0.1; if (u > 0.5 && !back && R0 > 0.2) continue; if (u > 0.42 && u <= 0.5 && R0 > 0.6) continue; // bare blue skin on the throat and sides
    const p = curve.getPoint(u), t = curve.getTangent(u); const sd = V(1, 0, 0).addScaledVector(t, -t.x).normalize(), up = V().crossVectors(t, sd); n.copy(sd).multiplyScalar(Math.sin(a)).addScaledVector(up, Math.cos(a)); d.copy(t).multiplyScalar(-1).add(V((R0 - 0.5) * 0.5, -0.35, -0.1)); d.addScaledVector(n, -d.dot(n) * 0.85).normalize();
    const dk = smooth(0.25, 0.7, u); c0.copy(COL.root).lerp(COL.black, dk); c1.copy(COL.tip).lerp(COL.black2, dk).multiplyScalar(0.75 + 0.5 * R1); const R = nr(u) * 0.93;
    g.strand(V(p.x + n.x * R, p.y + n.y * R, p.z + n.z * R), d, lerp(0.17, 0.05, smooth(0, 0.6, u)) * (0.7 + 0.6 * R2), 0.0048 * L.fw * lerp(1.2, 0.7, u), n, c0, c1, { segs: L.segs, droop: 0.02, lift: 0.014 * (1 + P.puff) });
  }
  // --- head frame
  const E = new THREE.Euler(P.pitch, P.yaw, P.roll, 'YXZ'), Q = new THREE.Quaternion().setFromEuler(E), at = (x, y, z) => V(x, y, z).applyQuaternion(Q).add(H), dir = (x, y, z) => V(x, y, z).applyQuaternion(Q), HX = dir(1, 0, 0), hs = L.head, hn = hero ? 14 : lod === 'mid' ? 7 : 4;
  const sk = (z) => { const u = clamp((z + 0.078) / 0.155), q = Math.pow(Math.sin(Math.PI * clamp(u * 0.9 + 0.03)), 0.55); return [0.0535 * q, 0.056 * q]; };
  g.tube(Array.from({ length: hn + 1 }, (_, i) => { const z = lerp(-0.078, 0.077, i / hn); return at(0, 0.034 - 0.012 * smooth(0, 0.077, z), z); }), (i, u) => sk(lerp(-0.078, 0.077, u)), (u, a) => nc.copy(COL.skinD).lerp(COL.skin, 0.55 * smooth(-0.1, -0.75, Math.cos(a))).lerp(COL.black, 0.8 * smooth(0.35, 0.75, Math.cos(a))), hs, HX);
  // beak: broad, flat, gently decurved; the lower half drops when open
  const bk = (sgn, open) => { const N = hero ? 12 : 3, W = (u) => 0.036 * Math.pow(1 - u, 0.62) + 0.0035, cs = Math.cos(open), sn = Math.sin(open);
    e.tube(Array.from({ length: N + 1 }, (_, i) => { const u = i / N, z = 0.052 + 0.128 * u * (sgn > 0 ? 1 : 0.95), y = 0.016 + sgn * 0.0065 * (1 - u * 0.6) - 0.016 * u * u * (sgn > 0 ? 1 : 0.75), zz = z - 0.05, yy = y; return sgn > 0 ? at(0, y, z) : at(0, yy * cs - zz * sn + 0.0, 0.05 + zz * cs + yy * sn); }), (i, u) => [W(u) * (sgn > 0 ? 1 : 0.9), (sgn > 0 ? 0.0165 : 0.0105) * Math.pow(1 - u * 0.86, 0.55)], (u, a) => nc.copy(COL.beak).lerp(COL.beak2, sgn > 0 ? 0.35 * smooth(0.2, 1, Math.cos(a)) + 0.15 * u : 0.7), hero ? 14 : 5, HX); };
  bk(1, 0); if (lod !== 'low') bk(-1, 0.05 + 0.42 * P.beak);
  if (hero) for (const s of [-1, 1]) { e.tube([at(s * 0.0145, 0.0305, 0.098), at(s * 0.0125, 0.0285, 0.112), at(s * 0.0105, 0.0255, 0.124)], (i) => [i === 1 ? 0.0042 : 0.001, i === 1 ? 0.003 : 0.001], () => COL.claw, 6, HX); }
  // crown: short black bristles that never lie flat
  for (let i = 0; i < L.crown; i++) { const u = r(), a = (r() - 0.5) * 2.5, z = lerp(0.052, -0.07, u), [rx, ry] = sk(z), R0 = r(), R1 = r(); n.copy(dir(Math.sin(a), Math.cos(a), -0.1)).normalize(); d.copy(dir(Math.sin(a) * 0.5 + (R0 - 0.5) * 0.7, 0.42 + 0.35 * R1, -0.8)).normalize(); c0.copy(COL.black); c1.copy(COL.black2).multiplyScalar(0.8 + 0.7 * R1); g.strand(at(Math.sin(a) * rx * 0.96, 0.034 + Math.cos(a) * ry * 0.96, z), d, 0.028 + 0.045 * R0 * (0.5 + u), 0.0023 * L.fw, n, c0, c1, { segs: L.segs, droop: 0.012, lift: 0.006 }); }
  // eyes
  if (L.eye) for (const s of [-1, 1]) {
    const o = V(s * 0.8, 0.1, 0.62).normalize(), u0 = V(0, 1, 0).addScaledVector(o, -o.y).normalize(), f = V().crossVectors(u0, o), c = V(s * 0.0355, 0.041, 0.036), Re = 0.0235, N = 16, Mm = 20, b = e.count; const am = C('#cf8a22'), am2 = C('#6d2f0c'), pu = C('#050403');
    for (let i = 0; i <= N; i++) for (let j = 0; j <= Mm; j++) { const th = (i / N) * 1.9, a = (j / Mm) * TAU, w = V().addScaledVector(o, Math.cos(th)).addScaledVector(u0, Math.sin(th) * Math.cos(a)).addScaledVector(f, Math.sin(th) * Math.sin(a)), p = at(c.x + w.x * Re, c.y + w.y * Re, c.z + w.z * Re), nn = dir(w.x, w.y, w.z); nc.copy(th < 0.48 ? pu : th < 1.0 ? am : pu); if (th >= 0.48 && th < 1.0) nc.lerp(am2, 0.75 * Math.abs((th - 0.74) / 0.26) ** 2 + 0.2 * (j % 2)); e.v(p.x, p.y, p.z, nn.x, nn.y, nn.z, nc); }
    for (let i = 0; i < N; i++) for (let j = 0; j < Mm; j++) { const A = b + i * (Mm + 1) + j, D2 = A + Mm + 1; e.i.push(A, A + 1, D2, D2, A + 1, D2 + 1); }
    // lids: a cap that swings down over the eye, a fixed lower lid, both slightly proud of the eyeball
    const lid = (t0, t1, col) => g.sheet((a, b2) => { const al = (0.5 - a) * Math.PI * 0.98, th = lerp(t0, t1, b2), R = Re * 1.09, x = V().addScaledVector(f, Math.sin(al)).addScaledVector(u0, Math.cos(al) * Math.cos(th)).addScaledVector(o, Math.cos(al) * Math.sin(th)); const p = at(c.x + x.x * R, c.y + x.y * R, c.z + x.z * R); return [p.x, p.y, p.z]; }, 12, 7, col);
    const lc = COL.skinD.clone().multiplyScalar(0.85), lc2 = COL.skin.clone().lerp(COL.skinD, 0.35); lid(-0.5, lerp(0.78, 2.5, P.blink), (u, v) => nc.copy(lc).lerp(lc2, 0.5 * v)); lid(2.45, 3.5, () => lc2);
  }
  // --- legs: feathered thigh, backward-bending ankle, long scaled shank, three toes
  P.feet.forEach((F, i) => {
    const s = i ? 1 : -1, K = T(s * 0.105, 0.82, 0.09), ft = V(s * 0.095, 0.035 + F.y, F.z - 0.02 + 0.02), l1 = 0.41, l2 = 0.435; let dx = ft.clone().sub(K); let dist = dx.length(); const mx = (l1 + l2) * 0.997; if (dist > mx) { ft.copy(K).addScaledVector(dx, mx / dist); dx = ft.clone().sub(K); dist = mx; }
    const ax = dx.clone().normalize(), m = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - m * m)), bend = V(0, -ax.z, ax.y); if (bend.z > 0) bend.multiplyScalar(-1); const A = K.clone().addScaledVector(ax, m).addScaledVector(bend, h);
    const hip = T(s * 0.13, 1.02, -0.06), th = [hip, hip.clone().lerp(K, 0.6), K.clone().lerp(A, 0.12), K.clone().lerp(A, 0.4), K.clone().lerp(A, 0.62)], tr = [[0.13, 0.15], [0.115, 0.15], [0.09, 0.115], [0.055, 0.066], [0.03, 0.034]]; g.tube(th, (q) => tr[q], (u) => nc.copy(base).lerp(low, u * 0.5), Math.max(5, L.sides));
    for (let q = 0; q < L.thighS; q++) { const u = r() * 0.95, a = r() * TAU, w = u * (th.length - 1), i0 = Math.min(th.length - 2, Math.floor(w)), p = th[i0].clone().lerp(th[i0 + 1], w - i0), R = lerp(tr[i0][0], tr[i0 + 1][0], w - i0), R0 = r(), R1 = r(); n.set(Math.sin(a), 0.1, Math.cos(a)).normalize(); d.set(n.x * 0.2 + (R0 - 0.5) * 0.4, -1, -0.25).normalize(); c0.copy(COL.root).multiplyScalar(0.8 + 0.4 * R1); c1.copy(COL.tip).multiplyScalar(0.7 + 0.5 * R1); g.strand(p.addScaledVector(n, R * 0.95), d, 0.09 + 0.09 * R0 * (1 - u * 0.6), 0.009 * L.fw, n, c0, c1, { segs: L.segs, droop: 0.01, lift: 0.012 }); }
    const nl = hero ? 16 : 2, shank = Array.from({ length: nl + 1 }, (_, q) => K.clone().lerp(A, lerp(0.5, 1, q / nl))), tars = Array.from({ length: nl + 1 }, (_, q) => A.clone().lerp(ft, q / nl)), sc = (u, a) => nc.copy(COL.leg).lerp(COL.legD, (hero ? 0.35 * (Math.round(u * nl) % 2) : 0) + 0.3 * smooth(0.2, -0.8, Math.cos(a)));
    g.tube(shank, (q, u) => { const x = lerp(0.027, 0.0195, smooth(0, 0.6, u)) + 0.009 * smooth(0.75, 1, u); return [x, x * 1.1]; }, sc, L.sides); g.tube(tars, (q, u) => { const x = 0.0175 + 0.0105 * (1 - smooth(0, 0.16, u)) + 0.006 * smooth(0.86, 1, u); return [x, x * 1.12]; }, sc, L.sides);
    const cp = Math.cos(F.pitch), sp = Math.sin(F.pitch), nt = hero ? 8 : 2; for (const [yw, len, w] of lod === 'low' ? [[0, 0.17, 0.034]] : [[-0.5, 0.125, 0.0155], [0, 0.18, 0.019], [0.5, 0.125, 0.0155]]) g.tube(Array.from({ length: nt + 1 }, (_, q) => { const u = q / nt, f = len * u, y = 0.02 * Math.sin(Math.min(1, u * 1.3) * Math.PI) * (hero ? 1 : 0.6) - 0.014 * u - 0.05 * u * u * sp * sp; return V(ft.x + Math.sin(yw + s * 0.06) * f, ft.y - 0.004 + y * cp - Math.cos(yw) * f * sp, ft.z + Math.cos(yw) * f * cp + y * sp); }), (q, u) => { const x = w * (u > 0.86 ? 0.42 : 1 - 0.32 * u) * (u === 1 ? 0.15 : 1); return [x, x * 0.8]; }, (u) => nc.copy(u > 0.84 ? COL.claw : COL.leg).lerp(COL.legD, 0.25), L.sides);
  });
  out.coat = g; out.gloss = e; out.head = H; return out;
}
let mats; export const emuMats = () => (mats ??= { coat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 1 }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, envMapIntensity: 1.6 }) });

/** The close-up star. call .set(pose) each frame. */
export class HeroEmu {
  constructor(parent, { seed = 1, scale = 1, lod = 'hero' } = {}) { this.seed = seed; this.lod = lod; const m = emuMats(); this.g = new THREE.Group(); this.g.scale.setScalar(scale); this.a = new THREE.Mesh(new THREE.BufferGeometry(), m.coat); this.b = new THREE.Mesh(new THREE.BufferGeometry(), m.gloss); for (const x of [this.a, this.b]) { x.castShadow = x.receiveShadow = true; x.frustumCulled = false; this.g.add(x); } parent?.add(this.g); this.set(pose()); }
  set(P) { const o = emuGeo(P, this.lod, this.seed); o.coat.build(this.a.geometry); o.gloss.build(this.b.geometry); this.head = o.head; return this; }
}

/** Thousands of birds: each frame, birds are sorted into baked gait frames and drawn as instances.
 * bird(i, t) -> {x, y, z, ry, kind, ph, s, lod} or null */
export class Flock {
  constructor(parent, n, bird, { kinds = ['walk', 'run', 'graze', 'stand'], lods = ['mid', 'low'], frames = 14, cast = true, maxMid = 260 } = {}) {
    this.n = n; this.bird = bird; this.sets = {}; const m = emuMats(), r = rng(77); this.tint = Array.from({ length: n }, () => { const k = r.range(0.72, 1.16); return new THREE.Color(k * r.range(0.96, 1.05), k, k * r.range(0.9, 1.02)); });
    for (const l of lods) for (const k of kinds) { const F = k === 'stand' ? 3 : k === 'graze' ? 16 : frames; this.sets[l + k] = Array.from({ length: F }, (_, i) => { const P = k === 'stand' ? pose('stand', 0, { yaw: (i - 1) * 0.9, H: [0, 1.8 - 0.03 * i, 0.48] }) : pose(k, i / F), o = emuGeo(P, l, 3 + (i % 1)), g = o.coat, off = g.count; g.p.push(...o.gloss.p); g.n.push(...o.gloss.n); g.c.push(...o.gloss.c); g.i.push(...o.gloss.i.map((x) => x + off)); const cap = l === 'mid' ? Math.min(n, maxMid) : n, im = new THREE.InstancedMesh(g.build(), m.coat, Math.min(cap, Math.ceil(cap / F) * 5 + 24)); im.setColorAt(0, this.tint[0]); im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; parent.add(im); return im; }); }
    this.o = new THREE.Object3D();
  }
  update(t) {
    const all = Object.values(this.sets).flat(); all.forEach((m) => (m.count = 0)); const o = this.o;
    for (let i = 0; i < this.n; i++) { const b = this.bird(i, t); if (!b) continue; const S = this.sets[b.lod + b.kind], ph = b.ph - Math.floor(b.ph), m = S[Math.min(S.length - 1, Math.floor(ph * S.length))]; if (m.count >= m.instanceMatrix.count) continue; o.position.set(b.x, b.y ?? 0, b.z); o.rotation.set(0, b.ry, 0); o.scale.setScalar(b.s ?? 1); o.updateMatrix(); m.setMatrixAt(m.count, o.matrix); m.setColorAt(m.count, this.tint[i]); m.count++; }
    all.forEach((m) => { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }
}

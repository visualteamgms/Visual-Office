import * as THREE from 'three';

/** Small growable mesh writer with vertex colours. Used for models that are re-posed every frame or baked into many poses. */
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), a = new THREE.Vector3(), t = new THREE.Vector3(), sd = new THREE.Vector3(), up = new THREE.Vector3(), q = new THREE.Vector3();
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(c.r, c.g, c.b); return this.p.length / 3 - 1; }
  /** elliptical tube through pts (Vector3[]). rad(i,u) -> [side, up] radii; col(u, angle) -> Color; ref fixes the cross-section's sideways axis */
  tube(pts, rad, col, sides = 10, ref = X) {
    const N = pts.length, base = this.count, R = pts.map((_, i) => rad(i, i / (N - 1)));
    for (let i = 0; i < N; i++) {
      t.subVectors(pts[Math.min(N - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); sd.copy(ref).addScaledVector(t, -ref.dot(t)); if (sd.lengthSq() < 1e-6) sd.copy(Z).addScaledVector(t, -t.z); sd.normalize(); up.crossVectors(t, sd);
      const i0 = Math.max(0, i - 1), i1 = Math.min(N - 1, i + 1), L = pts[i0].distanceTo(pts[i1]) || 1, slope = (R[i1][0] + R[i1][1] - R[i0][0] - R[i0][1]) / 2 / L;
      for (let j = 0; j <= sides; j++) {
        const an = (j / sides) * Math.PI * 2, s = Math.sin(an), k = Math.cos(an), [rx, ry] = R[i]; q.copy(pts[i]).addScaledVector(sd, s * rx).addScaledVector(up, k * ry);
        a.set(0, 0, 0).addScaledVector(sd, s * ry).addScaledVector(up, k * rx); if (a.lengthSq() < 1e-12) a.addScaledVector(sd, s).addScaledVector(up, k); a.normalize().addScaledVector(t, -slope).normalize(); this.v(q.x, q.y, q.z, a.x, a.y, a.z, col(i / (N - 1), an));
      }
    }
    const w = sides + 1; for (let i = 0; i < N - 1; i++) for (let j = 0; j < sides; j++) { const A = base + i * w + j, B = A + w; this.i.push(A, B, A + 1, B, B + 1, A + 1); }
    for (const [k, d] of [[0, -1], [N - 1, 1]]) if (Math.max(...R[k]) > 0.002) { t.subVectors(pts[Math.min(N - 1, k + 1)], pts[Math.max(0, k - 1)]).normalize().multiplyScalar(d); const c = this.v(pts[k].x, pts[k].y, pts[k].z, t.x, t.y, t.z, col(k ? 1 : 0, 0)); for (let j = 0; j < sides; j++) { const A = base + k * w + j; d > 0 ? this.i.push(c, A + 1, A) : this.i.push(c, A, A + 1); } }
    return this;
  }
  /** tapered strand: root r, direction d, length L, width w, surface normal n, droop, lift, colours root->tip */
  strand(r, d, L, w, n, c0, c1, { segs = 3, droop = 0.05, lift = 0.03, sx = 0, sy = 0, sz = 0, blunt = 0.12 } = {}) {
    let wx = n.y * d.z - n.z * d.y, wy = n.z * d.x - n.x * d.z, wz = n.x * d.y - n.y * d.x; const l = Math.hypot(wx, wy, wz) || 1; wx /= l; wy /= l; wz /= l; const b = this.count;
    for (let i = 0; i <= segs; i++) {
      const s = i / segs, h = lift * Math.sin(Math.min(1, s * 1.15) * 2.6), s2 = s * s, W = w * (i === segs ? blunt : 1 - 0.45 * s2), x = r.x + d.x * L * s + n.x * h + sx * s2, y = r.y + d.y * L * s + n.y * h - droop * s2 + sy * s2, z = r.z + d.z * L * s + n.z * h + sz * s2, m = 0.35 + 0.65 * s;
      const cr = c0.r + (c1.r - c0.r) * m * s, cg = c0.g + (c1.g - c0.g) * m * s, cb = c0.b + (c1.b - c0.b) * m * s, C = { r: cr, g: cg, b: cb };
      this.v(x - wx * W, y - wy * W, z - wz * W, n.x - wx * 0.35, n.y - wy * 0.35, n.z - wz * 0.35, C); this.v(x + wx * W, y + wy * W, z + wz * W, n.x + wx * 0.35, n.y + wy * 0.35, n.z + wz * 0.35, C);
      if (i) { const k = b + i * 2; this.i.push(k - 2, k, k - 1, k, k + 1, k - 1); }
    }
    return this;
  }
  /** parametric surface f(u,v) -> [x,y,z]; normals by differences */
  sheet(f, nu, nv, col) {
    const b = this.count, e = 1e-3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, P = f(u, v), U1 = f(Math.min(1, u + e), v), U0 = f(Math.max(0, u - e), v), V1 = f(u, Math.min(1, v + e)), V0 = f(u, Math.max(0, v - e)); a.set(U1[0] - U0[0], U1[1] - U0[1], U1[2] - U0[2]).cross(t.set(V1[0] - V0[0], V1[1] - V0[1], V1[2] - V0[2])).normalize(); this.v(P[0], P[1], P[2], a.x || 0, a.y || 0, a.z || 0, col(u, v)); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const A = b + i * (nv + 1) + j, B = A + nv + 1; this.i.push(A, B, A + 1, B, B + 1, A + 1); } return this;
  }
  build(g = new THREE.BufferGeometry()) {
    const set = (k, arr, s) => { const o = g.attributes[k]; if (o && o.array.length === arr.length) { o.array.set(arr); o.needsUpdate = true; } else g.setAttribute(k, new THREE.Float32BufferAttribute(arr, s)); };
    set('position', this.p, 3); set('normal', this.n, 3); set('color', this.c, 3); if (!g.index || g.index.count !== this.i.length) g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

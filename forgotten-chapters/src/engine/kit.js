import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rng, clamp } from './noise.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const geoCache = {};
const G = {
  box: () => (geoCache.box ??= new THREE.BoxGeometry(1, 1, 1)),
  rbox: () => (geoCache.rbox ??= new RoundedBoxGeometry(1, 1, 1, 2, 0.06)),
  cyl: () => (geoCache.cyl ??= new THREE.CylinderGeometry(1, 1, 1, 20)),
  cyl8: () => (geoCache.cyl8 ??= new THREE.CylinderGeometry(1, 1, 1, 8)),
  cone: () => (geoCache.cone ??= new THREE.CylinderGeometry(0.62, 1, 1, 20)),
  sph: () => (geoCache.sph ??= new THREE.SphereGeometry(1, 20, 14)),
  cone4: () => (geoCache.cone4 ??= new THREE.ConeGeometry(0.7072, 1, 4).rotateY(Math.PI / 4)),
  prism: () => (geoCache.prism ??= (() => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5); })()),
  ico: () => (geoCache.ico ??= new THREE.IcosahedronGeometry(0.5, 2)),
};

/** Collects thousands of primitives and emits a few InstancedMeshes. Entries may carry `frag` data (see debris). */
export class Batch {
  constructor() { this.sets = new Map(); this.frags = []; }
  add(shape, material, m4, color, frag) {
    const k = shape + '|' + material.uuid;
    if (!this.sets.has(k)) this.sets.set(k, { shape, material, items: [] });
    const set = this.sets.get(k);
    set.items.push({ m4, color });
    if (frag) this.frags.push({ set, i: set.items.length - 1, m4: m4.clone(), ...frag });
    return this;
  }
  put(shape, material, w, h, d, x, y, z, ry = 0, color, frag, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(w, h, d));
    return this.add(shape, material, m, color, frag);
  }
  box(material, w, h, d, x, y, z, ry, color, frag) { return this.put('box', material, w, h, d, x, y, z, ry, color, frag); }
  cyl(material, r, h, x, y, z, color, frag) { return this.put('cyl8', material, r, h, r, x, y, z, 0, color, frag); }
  /** thin rod between two points */
  rod(material, a, b, r, shape = 'cyl8', color) {
    const d = b.clone().sub(a), L = d.length();
    const m = new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(r, L, r));
    return this.add(shape, material, m, color);
  }
  build(parent, { cast = true, receive = true } = {}) {
    const g = new THREE.Group();
    for (const s of this.sets.values()) {
      const im = new THREE.InstancedMesh(G[s.shape](), s.material, s.items.length);
      s.items.forEach((it, i) => { im.setMatrixAt(i, it.m4); im.setColorAt(i, new THREE.Color(it.color ?? '#ffffff')); });
      im.castShadow = cast; im.receiveShadow = receive; im.frustumCulled = false;
      s.mesh = im; g.add(im);
    }
    parent?.add(g); this.group = g; return g;
  }
}

/** Analytic rigid debris: every fragment follows a ballistic arc, tumbles, then rests where it lands. */
export function animateDebris(batch, t) {
  const p = V(), q = new THREE.Quaternion(), s = V(), e = new THREE.Euler(), m = new THREE.Matrix4();
  const touched = new Set();
  for (const f of batch.frags) {
    if (f.t0 === undefined) continue;
    f.m4.decompose(p, q, s);
    const tau = t - f.t0;
    if (tau > 0) {
      const y0 = p.y, g = 9.8, fl = f.floor;
      const disc = f.v.y * f.v.y + 2 * g * Math.max(0, y0 - fl);
      const tl = (f.v.y + Math.sqrt(disc)) / g; // landing time
      const a = Math.min(tau, tl);
      p.x += f.v.x * a; p.z += f.v.z * a; p.y = tau >= tl ? fl : y0 + f.v.y * a - 0.5 * g * a * a;
      if (tau > tl) { const b = tau - tl, bt = 0.35; if (b < bt) p.y += 0.5 * s.y * Math.sin((b / bt) * Math.PI) * 0.4; }
      e.set(f.w.x * a, f.w.y * a, f.w.z * a); q.premultiply(new THREE.Quaternion().setFromEuler(e));
    }
    m.compose(p, q, s); f.set.mesh.setMatrixAt(f.i, m); touched.add(f.set.mesh);
  }
  touched.forEach((x) => (x.instanceMatrix.needsUpdate = true));
}

/** Hit a batch: fragments inside the blast fly out; anything above them loses support and drops slightly later. */
export function blast(batch, hits, { floor = 0.4, seed = 7 } = {}) {
  const r = rng(seed), p = V();
  for (const f of batch.frags) {
    p.setFromMatrixPosition(f.m4);
    for (const h of hits) {
      const d = p.distanceTo(h.p), above = Math.hypot(p.x - h.p.x, (p.z - h.p.z) * 0.5) < h.r * 0.85 && p.y > h.p.y;
      if (d < h.r || above) {
        const t0 = h.t + (d < h.r ? (d / h.r) * 0.07 : 0.22 + (p.y - h.p.y) * 0.028 + r() * 0.12);
        if (f.t0 !== undefined && f.t0 < t0) continue;
        const k = d < h.r ? (1 - d / h.r) * h.power + 1.5 : 0.8;
        const dir = p.clone().sub(h.p).add(V(r.range(-1, 1), r.range(0, 1.4), r.range(-0.2, 1.6)));
        dir.normalize();
        f.t0 = t0; f.v = dir.multiplyScalar(k * r.range(0.5, 1.1)); f.w = V(r.range(-3, 3), r.range(-2, 2), r.range(-3, 3)).multiplyScalar(d < h.r ? 1 : 0.35);
        f.floor = floor + r() * 2.2 * Math.max(0, 1 - Math.abs(p.x - h.p.x) / (h.r * 1.4));
      }
    }
  }
}

export function mesh(geo, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent?.add(m); return m;
}
export const rbox = (w, h, d, r = 0.03, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const lathe = (pts, seg = 40, a0 = 0, a1 = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), seg, a0, a1);
export const tube = (pts, r, seg = 32, rs = 8, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, rs, closed);

export function canvasTex(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
/** paper / parchment base with fibres and foxing */
export function paper(g, w, h, base = '#e9d9b4', seed = 3) {
  const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, R = r.range(10, w / 5); const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, `rgba(${r() < 0.5 ? '120,80,30' : '255,245,215'},.055)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(90,60,25,${r() * 0.11})`; g.fillRect(r() * w, r() * h, r.range(1, 9), 1); }
  const e = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72); e.addColorStop(0, 'rgba(70,35,8,0)'); e.addColorStop(1, 'rgba(70,35,8,.42)'); g.fillStyle = e; g.fillRect(0, 0, w, h);
}

const ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
export function dialTex({ size = 1024, face = '#f3ead2', ink = '#1c140d', name = 'FORGOTTEN CHAPTERS', sector } = {}) {
  return canvasTex(size, size, (g, w) => {
    const c = w / 2; paper(g, w, w, face, 9);
    if (sector) { g.fillStyle = sector.color; g.beginPath(); g.moveTo(c, c); g.arc(c, c, w * 0.31, sector.a0 - Math.PI / 2, sector.a1 - Math.PI / 2); g.fill(); }
    g.strokeStyle = ink; g.lineWidth = w * 0.006; for (const r of [0.47, 0.43]) { g.beginPath(); g.arc(c, c, w * r, 0, 7); g.stroke(); }
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, L = i % 5 ? 0.43 : 0.415; g.lineWidth = i % 5 ? w * 0.004 : w * 0.013; g.beginPath(); g.moveTo(c + Math.sin(a) * w * 0.47, c - Math.cos(a) * w * 0.47); g.lineTo(c + Math.sin(a) * w * L, c - Math.cos(a) * w * L); g.stroke(); }
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${w * 0.092}px "Old Standard TT"`;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.save(); g.translate(c + Math.sin(a) * w * 0.35, c - Math.cos(a) * w * 0.35); g.rotate(i > 3 && i < 9 ? a + Math.PI : a); g.fillText(i === 4 ? 'IIII' : ROMAN[i], 0, 0); g.restore(); }
    g.font = `400 ${w * 0.024}px "Old Standard TT"`; if (name) g.fillText(name.split('').join('\u200a'), c, c - w * 0.15);
  });
}
/** hour/minute hands as shaped, bevelled metal; set with setClock(h) */
export function clockHands(material, R) {
  const mk = (L, w) => {
    const s = new THREE.Shape(); s.moveTo(-w, -L * 0.16); s.lineTo(w, -L * 0.16); s.lineTo(w * 0.7, L * 0.5); s.quadraticCurveTo(w * 2.6, L * 0.62, w * 0.5, L * 0.78); s.lineTo(0, L); s.lineTo(-w * 0.5, L * 0.78); s.quadraticCurveTo(-w * 2.6, L * 0.62, -w * 0.7, L * 0.5);
    return new THREE.ExtrudeGeometry(s, { depth: R * 0.012, bevelEnabled: true, bevelSize: R * 0.004, bevelThickness: R * 0.004, bevelSegments: 2 });
  };
  const g = new THREE.Group();
  const h = mesh(mk(R * 0.56, R * 0.032), material, g, 0, 0, R * 0.03), m = mesh(mk(R * 0.84, R * 0.022), material, g, 0, 0, R * 0.055);
  mesh(new THREE.CylinderGeometry(R * 0.05, R * 0.06, R * 0.05, 24).rotateX(Math.PI / 2), material, g, 0, 0, R * 0.07);
  g.setClock = (hours) => { h.rotation.z = (-hours / 12) * Math.PI * 2; m.rotation.z = -(hours % 1) * Math.PI * 2; };
  return g;
}

/** Wind-driven cloth panel hanging from its top edge (or from a pole when `flag`). */
export function cloth(w, h, material, { nx = 26, ny = 26, amp = 0.2, folds = 5, flag = false, pin = 1 } = {}) {
  const geo = new THREE.PlaneGeometry(w, h, nx, ny); const base = geo.attributes.position.array.slice();
  const m = mesh(geo, material);
  m.userData.wind = (t, gust = 1) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      if (flag) {
        const u = (x + w / 2) / w, a = amp * u;
        p.setXYZ(i, x - w * 0.06 * u * u, y - 0.16 * h * u * u + Math.sin(t * 5 - u * 6) * 0.05 * h * u, Math.sin(t * 7.2 - u * 7.5 + y * 0.8) * a + Math.sin(t * 4.1 - u * 3 + y) * a * 0.6);
      } else {
        const v = clamp((h / 2 - y) / h), u = (x / w + 0.5) * Math.PI * 2;
        const f = Math.cos(u * folds) * w * 0.035 * (0.5 + 0.5 * v);
        const g2 = gust * amp * Math.pow(v, 1.6) * (0.75 + 0.55 * Math.sin(t * 1.7 - v * 2.4 + u * 0.35) + 0.3 * Math.sin(t * 3.4 - v * 4 + u));
        p.setXYZ(i, x + g2 * 0.25 * pin, y + g2 * g2 * 0.08, f + g2);
      }
    }
    p.needsUpdate = true; geo.computeVertexNormals();
  };
  m.userData.wind(0); return m;
}

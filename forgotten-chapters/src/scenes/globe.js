import * as THREE from 'three';
import { feature, mesh as tmesh } from 'topojson-client';
import land from 'world-atlas/land-50m.json';
import { mat, M } from '../engine/materials.js';
import { Batch, mesh, rbox, lathe, tube, canvasTex, paper, V } from '../engine/kit.js';
import { indoor } from '../engine/sky.js';
import { Puffs, shaft } from '../engine/fx.js';
import { keyLight, glow, bookshelf } from '../engine/room.js';
import { lerp, easeInOut, easeOut, smooth, clamp } from '../engine/noise.js';

const mapTex = (labels) => canvasTex(6144, 3072, (g, w, h) => {
  paper(g, w, h, '#8fae9f', 5); const X = (l) => ((l + 180) / 360) * w, Y = (l) => ((90 - l) / 180) * h;
  g.strokeStyle = 'rgba(40,50,45,.28)'; g.lineWidth = 2; for (let l = -180; l <= 180; l += 15) { g.beginPath(); g.moveTo(X(l), 0); g.lineTo(X(l), h); g.stroke(); } for (let l = -75; l <= 75; l += 15) { g.beginPath(); g.moveTo(0, Y(l)); g.lineTo(w, Y(l)); g.stroke(); } g.strokeStyle = 'rgba(140,50,30,.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke();
  const path = new Path2D(); const f = feature(land, land.objects.land); const polys = (f.features ?? [f]).flatMap((x) => (x.geometry.type === 'Polygon' ? [x.geometry.coordinates] : x.geometry.coordinates));
  for (const p of polys) for (const r of p) { r.forEach(([a, b], i) => (i ? path.lineTo(X(a), Y(b)) : path.moveTo(X(a), Y(b)))); path.closePath(); }
  g.lineJoin = 'round'; for (const [l, c] of [[34, 'rgba(45,75,75,.16)'], [22, 'rgba(45,75,75,.2)'], [11, 'rgba(45,70,70,.32)']]) { g.strokeStyle = c; g.lineWidth = l; g.stroke(path); }
  g.save(); g.clip(path, 'evenodd'); g.drawImage((() => { const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; paper(c.getContext('2d'), 2048, 1024, '#dcbf85', 8); return c; })(), 0, 0, w, h); g.restore(); g.strokeStyle = '#4b3018'; g.lineWidth = 4.5; g.stroke(path);
  g.textAlign = 'center'; for (const [t, la, lo, s, r, c] of labels) { g.save(); g.translate(X(lo), Y(la)); g.rotate(r); g.fillStyle = c; g.font = `italic ${s}px "IM Fell English"`; g.fillText(t, 0, 0); g.restore(); }
});
/** Antique terrestrial globe that spins to a place and dives toward it. */
export function build(renderer, { lat = -6.16, lon = 39.2, label = 'Zanzibar', labels = [['A F R I C A', 8, 20, 118, 0, '#5a3517'], ['Indian Ocean', -16, 70, 92, -0.1, '#234444'], ['Arabia', 23, 45, 62, 0.2, '#5a3517'], ['Madagascar', -20, 47, 34, -1.2, '#5a3517'], ['Atlantic Ocean', 6, -30, 88, 0.1, '#234444'], ['India', 21, 78, 60, 0, '#5a3517'], ['Europe', 50, 18, 66, 0, '#5a3517']] } = {}) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0c0907'); const cam = new THREE.PerspectiveCamera(36, 0.5625, 0.02, 60), S = { scene, camera: cam, look: { ao: 0.3 }, sunDir: V(-5, 5, 4) };
  indoor(scene, renderer, { ambient: 0.65 }); keyLight(scene, { from: [-4.5, 5, 5], to: [0, 1.2, 0], i: 4.6, half: 2.6 }); glow(scene, 1.6, 1.3, 0.9, '#ff9a48', 5, 5); glow(scene, -1.7, 2.4, -1.4, '#7fb0c8', 5, 6);
  const b = new Batch(); b.put('rbox', M.teak(), 3.4, 0.09, 1.7, 0, 0.7, 0.1); b.box(mat('#3b2a20', { kind: 'plaster', scale: 1.2 }), 9, 6, 0.1, 0, 2, -1.9); bookshelf(b, -1.2, 0.1, -1.6, 2.2, 3.8, 0, 3); bookshelf(b, 1.15, 0.1, -1.6, 2.2, 3.8, 0, 11);
  for (const [x, z, n, r] of [[-0.95, 0.15, 3, 0.3], [1.02, -0.15, 4, -0.2]]) for (let i = 0; i < n; i++) b.put('rbox', mat('#ffffff', { kind: 'leather', rough: 0.55, local: true }), 0.42 - i * 0.03, 0.07, 0.3, x, 0.785 + i * 0.072, z, r + i * 0.18, ['#5b2a20', '#2f3f3a', '#7a5a2a', '#30283a'][i]); b.put('cyl', M.brass(), 0.1, 0.02, 0.1, 0.82, 0.76, 0.52); b.put('cyl', mat('#efe3c4', { rough: 0.6 }), 0.035, 0.22, 0.035, 0.82, 0.87, 0.52); b.build(scene);
  const fl = mesh(new THREE.SphereGeometry(0.018, 12, 10), mat('#ffd28a', { emissive: '#ffa23c', ei: 14, local: true }), scene, 0.82, 1.015, 0.52); fl.scale.y = 2.1; fl.castShadow = false;
  const R = 0.52, G = new THREE.Group(); G.position.set(0, 1.45, 0); scene.add(G); const sph = mesh(new THREE.SphereGeometry(R, 128, 96), mat('#ffffff', { cacheKey: 'globe', map: mapTex(labels), rough: 0.42, bump: 0.002 }), G); sph.receiveShadow = false;
  const rad = Math.PI / 180, P = (la, lo, r = R) => V(r * Math.cos(la * rad) * Math.cos(lo * rad), r * Math.sin(la * rad), -r * Math.cos(la * rad) * Math.sin(lo * rad));
  const pin = new THREE.Group(); pin.position.copy(P(lat, lon)); pin.quaternion.setFromUnitVectors(V(0, 0, 1), P(lat, lon, 1)); sph.add(pin); const red = mat('#c0301f', { rough: 0.35, emissive: '#7a1408', ei: 0.7, local: true }); mesh(new THREE.SphereGeometry(0.011, 18, 14), red, pin, 0, 0, 0.012); const rings = [0, 1].map(() => { const r = mesh(new THREE.TorusGeometry(0.03, 0.0022, 8, 48), mat('#ffcf4a', { emissive: '#ffb21f', ei: 2.4, local: true }), pin, 0, 0, 0.004); r.castShadow = false; return r; });
  const tag = mesh(new THREE.PlaneGeometry(0.15, 0.038), new THREE.MeshStandardMaterial({ map: canvasTex(600, 152, (g, w, h) => { paper(g, w, h, '#f0e2bd', 2); g.strokeStyle = '#6b1d14'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#6b1d14'; g.textAlign = 'center'; g.font = '700 92px "Old Standard TT"'; g.fillText(label.toUpperCase(), w / 2, 108); }), roughness: 0.8 }), pin, 0.105, 0.0, 0.03);
  mesh(new THREE.TorusGeometry(R + 0.045, 0.014, 12, 128), M.brass(true), G); const hz = mesh(new THREE.TorusGeometry(R + 0.075, 0.03, 10, 96).rotateX(Math.PI / 2), M.teak(true), G); hz.scale.y = 0.5; hz.position.y = -0.18; for (const s of [-1, 1]) mesh(lathe([[0.03, 0], [0.045, 0.04], [0.022, 0.1], [0.036, 0.2], [0.022, 0.32], [0.035, 0.44]], 20), M.teakV(true), scene, s * (R + 0.075), 0.76, 0); mesh(lathe([[0.2, 0], [0.2, 0.03], [0.05, 0.07], [0.03, 0.14]], 32), M.brass(true), scene, 0, 0.75, 0);
  const sh = shaft(0.9, 1, 5, { a: 0.09 }); sh.position.set(-0.9, 2.3, -0.4); sh.rotation.set(0, 0.2, -0.8); scene.add(sh); const fx = new Puffs(150); fx.motes({ n: 80, box: [[-1.2, 0.7, -1], [1.2, 2.6, 1.3]], size: 0.006, a: 1.2 }); scene.add(fx.mesh);
  const qEnd = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -(lon + 90) * rad), tiltQ = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), (lat + 4) * rad);
  S.update = (t, dur) => { const u = clamp(t / dur), sp = easeOut(u * 1.35, 3); sph.quaternion.copy(tiltQ).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -(lon + 90) * rad - 3.9 * (1 - sp))); const z = Math.pow(smooth(0.3, 1, u), 1.6); G.updateMatrixWorld(true); const p = pin.getWorldPosition(V());
    rings.forEach((r, i) => { const k = (t * 1.3 + i * 0.5) % 1; r.scale.setScalar(0.4 + k * 1.2); }); tag.scale.setScalar(Math.max(0.001, easeOut((u - 0.42) * 5))); sh.userData.tick(t); fx.update(t, cam); fl.scale.set(1, 2.1 + 0.25 * Math.sin(t * 21), 1);
    cam.fov = 44; const end = p.clone().add(V(0.02, 0.01, 0.3)); cam.position.set(0.32 * (1 - u), 1.62, 2.75).lerp(end, z); cam.lookAt(V(0, 1.36, 0).lerp(p.clone().add(V(0.03, 0, 0)), Math.min(1, z * 1.8))); S.look.focus = cam.position.distanceTo(p); S.look.aperture = 0.35; S.look.exposure = 1.1; };
  return S;
}

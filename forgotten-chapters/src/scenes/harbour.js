import * as THREE from 'three';
import { Batch, V, blast, animateDebris } from '../engine/kit.js';
import { outdoor } from '../engine/sky.js';
import { makeWater, swellAt } from '../engine/water.js';
import { Puffs } from '../engine/fx.js';
import { warship, dhow } from '../engine/ships.js';
import { town, palace } from '../engine/town.js';
import { rng, lerp, easeInOut, easeOut, smooth, wob } from '../engine/noise.js';

export const FLEET = [
  { x: 6, z: 205, length: 112, funnels: 2, dir: 1 }, { x: -118, z: 180, length: 84, funnels: 2, dir: 1 }, { x: 112, z: 168, length: 66, funnels: 1, dir: 1 }, { x: 205, z: 215, length: 66, funnels: 1, dir: 1 }, { x: -215, z: 230, length: 62, funnels: 1, dir: 1 },
];
/** Zanzibar seafront: town, palace, anchored squadron. view: aerial | fleet | broadside | strike | after */
export function build(renderer, o = {}) {
  const { view = 'aerial', sky = 'morning', damaged = false, hits = [], volleys = [], detail = 1 } = o;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36, 0.5625, 0.5, 2600), S = { scene, camera: cam, look: { ao: 3.5 } };
  const areas = { aerial: [150, [0, 0, 10]], fleet: [105, [-20, 0, 190]], broadside: [80, [10, 0, 190]], strike: [70, [0, 0, 0]], after: [170, [0, 0, 60]] };
  const env = outdoor(scene, renderer, { sky, sun: view === 'after' ? [-80, 26, 6] : [-80, 44, 34], area: areas[view][0], center: areas[view][1] }); S.sunDir = env.dir;
  const near = view !== 'broadside';
  const hulls = FLEET.map((f) => [f.x, f.z, f.length * 0.5, f.length * 0.085, 0]);
  const water = makeWater({ shoreZ: 14, hulls, amp: 1, center: view === 'fleet' || view === 'broadside' ? [0, 190] : [0, 60], size: 3000, seg: 300 }); scene.add(water);
  const tb = new Batch(); town(tb, { x0: -270, x1: 270, z0: -44, depth: near ? 215 : 120, skip: (x, z) => x > -72 && x < 72 && z > -58 }); town(tb, { x0: -270, x1: -72, z0: -16, depth: 20, seed: 12 }); town(tb, { x0: 74, x1: 270, z0: -16, depth: 20, seed: 15 }); tb.build(scene);
  const pal = palace(scene);
  const boats = []; const r = rng(4);
  const nD = view === 'strike' || view === 'after' ? 5 : 13;
  for (let i = 0; i < nD; i++) { const d = dhow({ sail: i % 3 !== 2, seed: i, sailCol: r.pick(['#e6d8b8', '#d9c39a', '#e9e0cc', '#c98f63']) }); d.position.set(r.range(-120, 130), 0, i < 9 ? r.range(28, 96) : r.range(110, 150)); d.rotation.y = r.range(-0.6, 0.6) + (r() < 0.5 ? Math.PI : 0); d.userData.v = r.range(0.6, 1.8); d.userData.p = d.position.clone(); scene.add(d); boats.push(d); }
  const ships = FLEET.slice(0, view === 'aerial' ? 3 : 5).map((f, i) => { const s = warship({ length: f.length, funnels: f.funnels, seed: i + 1 }); s.position.set(f.x, 0, f.z); scene.add(s); return s; });
  const fx = new Puffs(900); scene.add(fx.mesh); fx.mat.uniforms.sunC.value.set(env.preset.sun).multiplyScalar(1.5); fx.mat.uniforms.amb.value.set(env.preset.mid).multiplyScalar(0.8);
  ships.forEach((s, i) => { if (view === 'aerial' && i > 1) return; s.funnelTops.forEach((p, j) => fx.column({ o: [s.position.x + p.x, p.y, s.position.z], rate: view === 'fleet' || view === 'broadside' ? 3.2 : 1.1, seed: i * 7 + j, up: 5, life: 13, s0: 1.7, s1: 11, col: '#5b5650', a: 0.5, wind: [3.4, 0.4, -0.8], to: 12 })); });
  if (hits.length) {
    blast(pal.batch, hits.map((h) => ({ ...h, p: V(...h.p) })), { floor: 1.8 });
    if (!damaged) hits.forEach((h, i) => fx.burst(h.t, [h.p[0], h.p[1], h.p[2] + 1], (h.r / 9) * 1.15, i + 3));
    if (!damaged) hits.forEach((h, i) => fx.column({ o: [h.p[0], 3, h.p[2] + 4], rate: 26, from: h.t + 0.15, to: h.t + 1.6, seed: i + 40, up: 5.5, life: 3.4, s0: 1.8, s1: 8.5, col: i % 2 ? '#a8957a' : '#8f8069', a: 0.62, spread: h.r * 0.8, wind: [1.5, 0.3, 1.6] }));
  }
  if (damaged) { for (const [x, y, z, k] of [[-10, 6, -18, 1.25], [6, 8, -20, 1], [-42, 9, -20, 0.8], [24, 4, 6, 0.55]]) { fx.column({ o: [x, y, z], rate: 5 * k, seed: x, up: 6.5, life: 17, s0: 3 * k, s1: 17 * k, col: '#4b4540', a: 0.75, wind: [2.6, 0.5, 0.6], spread: 3, to: 14 }); fx.column({ o: [x, y - 2, z + 2], rate: 7, seed: x + 3, up: 3, life: 1.5, s0: 1.8 * k, s1: 0.6, col: '#2a1a10', a: 0.9, heat: 1.2, heatT: 1.1, wind: [0.6, 0, 0], spread: 2.4, from: -2, to: 14 }); } fx.motes({ n: 70, box: [[-60, 0, -30], [60, 45, 30]], col: '#ff9540', size: 0.22, a: 4, up: 0.12 }); }
  const shells = []; const tracer = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), new THREE.MeshStandardMaterial({ color: '#111', emissive: '#ff8a3a', emissiveIntensity: 3 }));
  for (const v of volleys) { const s = ships[v.ship ?? 0], m = s.muzzle(v.gun), to = v.to ? V(...v.to) : V(0, 12, -14), d = to.clone().sub(m).normalize(); fx.muzzle(v.t, m.toArray(), [d.x, d.y + 0.06, d.z], v.k ?? 1.25, v.gun * 5 + 1); if (v.to) { const q = tracer.clone(); scene.add(q); shells.push({ q, m, to, t0: v.t, dt: v.fly ?? 0.7 }); for (let i = 0; i < 12; i++) { const u = i / 12; const p = m.clone().lerp(to, u); fx.puff({ o: [p.x, p.y + Math.sin(Math.PI * u) * 9, p.z], v: [0, 0, 0], t: v.t + u * (v.fly ?? 0.7), life: 0.7, s0: 0.5, s1: 1.5, col: '#e8e0d0', a: 0.35 }); } } }
  for (const w of o.splashes ?? []) fx.splash(w.t, w.p, w.k ?? 2, w.p[0]);
  const flashes = [...volleys.map((v) => v.t), ...hits.map((h) => h.t)];
  S.update = (t, dur, P = {}) => {
    env.tick(t); water.userData.tick(t + 20);
    ships.forEach((s, i) => { s.position.y = swellAt(s.position.x, s.position.z, t + 20) * 0.22; s.rotation.x = 0.014 * Math.sin(t * 0.7 + i); s.rotation.z = 0.005 * Math.sin(t * 0.55 + i * 2); s.tick(t); });
    volleys.forEach((v) => ships[v.ship ?? 0].recoil(v.gun, t - v.t));
    boats.forEach((d, i) => { const q = d.userData.p, dir = Math.cos(d.rotation.y); d.position.set(q.x + dir * d.userData.v * t, swellAt(q.x, q.z, t + 20) * 0.9 - 0.1, q.z); d.rotation.x = 0.05 * Math.sin(t * 1.2 + i); d.rotation.z = 0.035 * Math.sin(t * 1.5 + i * 2); });
    pal.flag.userData.wind(t); if (damaged) { pal.pole.rotation.set(0.35, 0, 1.02); pal.pole.position.set(3, 4.2, -7); } else if (P.flagFall) { const u = easeOut((t - P.flagFall) / 1.3, 2); pal.pole.rotation.set(0.3 * u, 0, 1.25 * u * u); pal.pole.position.y = 20 - 7 * u * u; }
    if (hits.length) animateDebris(pal.batch, damaged ? 99 : t);
    shells.forEach((s) => { const u = (t - s.t0) / s.dt; s.q.visible = u > 0 && u < 1; s.q.position.lerpVectors(s.m, s.to, u); s.q.position.y += Math.sin(Math.PI * u) * 9; });
    fx.update(t, cam);
    const u = Math.min(1, t / dur), e = easeInOut(u); let sh = 0; for (const f of flashes) if (t >= f) sh += Math.exp(-(t - f) * 4.5);
    sh = Math.min(sh, 1.6) * (P.shake ?? 1); let tgt;
    if (view === 'aerial') { cam.fov = 46; const a = lerp(-0.62, 0.3, u * 0.55 + e * 0.45); cam.position.set(Math.sin(a) * 175, lerp(98, 60, e), 40 + Math.cos(a) * 118); tgt = V(2, 8, -12); S.look.focus = cam.position.distanceTo(tgt); S.look.aperture = 1.1; }
    if (view === 'fleet') { cam.fov = 50; cam.position.set(lerp(-92, -4, u), lerp(10, 17, e), lerp(306, 318, e)); tgt = V(lerp(-22, 30, u), 17, 185); S.look.focus = 100; S.look.aperture = 0.3; }
    if (view === 'broadside') { cam.fov = 40; cam.position.set(lerp(66, 55, u), lerp(11.5, 13, u), lerp(172, 168, u)); tgt = V(lerp(2, 0, u), 13, 192); S.look.focus = 60; S.look.aperture = 0.3; }
    if (view === 'strike') { cam.fov = 38; cam.position.set(lerp(34, 22, e), lerp(9, 12, e), lerp(76, 66, e)); tgt = V(-6, 14, -16); S.look.focus = 82; S.look.aperture = 0.3; }
    if (view === 'after') { cam.fov = 38; const k = P.k0 ?? 0, q = k + u * (1 - k); cam.position.set(lerp(20, 78, q), lerp(20, 66, q), lerp(74, 262, q)); tgt = V(lerp(-6, 0, q), lerp(12, 18, q), lerp(-16, 20, q)); S.look.focus = cam.position.distanceTo(tgt); S.look.aperture = 0.5; }
    cam.position.x += wob(t, 1) * 0.25 + wob(t * 17, 2) * sh * 0.55; cam.position.y += wob(t, 2) * 0.18 + wob(t * 19, 3) * sh * 0.5; cam.lookAt(tgt); cam.rotation.z += wob(t * 15, 4) * sh * 0.012; S.look.exposure = (o.exposure ?? 1) * (1 + sh * 0.12);
  };
  return S;
}

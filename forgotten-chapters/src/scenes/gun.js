import * as THREE from 'three';
import { mat, M } from '../engine/materials.js';
import { Batch, mesh, rbox, lathe, V } from '../engine/kit.js';
import { outdoor } from '../engine/sky.js';
import { makeWater, swellAt } from '../engine/water.js';
import { Puffs } from '../engine/fx.js';
import { navalGun, dhow } from '../engine/ships.js';
import { figure, idle } from '../engine/figures.js';
import { town, palace } from '../engine/town.js';
import { lerp, easeOut, smooth, wob } from '../engine/noise.js';

/** On deck: a naval gun trained on the distant palace fires at params.fireAt */
export function build(renderer, { sky = 'gold', fireAt = 0.5, impact = 0.7 } = {}) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(56, 0.5625, 0.1, 2600), S = { scene, camera: cam, look: { ao: 0.6 } };
  const D = 118, env = outdoor(scene, renderer, { sky, sun: [-70, 40, 30], area: 9, center: [0, 7, D], map: 2048 }); S.sunDir = env.dir;
  const water = makeWater({ shoreZ: 14, center: [0, 90], size: 2600, seg: 260 }); scene.add(water);
  const tb = new Batch(); town(tb, { x0: -200, x1: 200, z0: -44, depth: 70, skip: (x, z) => x > -72 && x < 72 && z > -58 }); town(tb, { x0: -200, x1: -72, z0: -16, depth: 20, seed: 12 }); town(tb, { x0: 74, x1: 200, z0: -16, depth: 20, seed: 15 }); tb.build(scene, { cast: false }); const pal = palace(scene);
  const dh = [[-38, 62, 0.3], [30, 52, 3.4], [62, 74, 0.1]].map(([x, z, r], i) => { const d = dhow({ seed: i }); d.position.set(x, 0, z); d.rotation.y = r; scene.add(d); return d; });
  const ship = new THREE.Group(); ship.position.set(0, 6.6, D); scene.add(ship);
  const b = new Batch(), dk = mat('#c2a57b', { kind: 'woodv', rough: 0.72, bump: 0.01, scale: 0.35, local: true }), W = mat('#e4dcc9', { kind: 'metal', rough: 0.55, bump: 0.006, local: true }), tone = ['#fff', '#f0e6d4', '#e8d9c0', '#fbf3e4'];
  for (let i = -26; i <= 26; i++) for (let j = 0; j < 4; j++) b.put('rbox', dk, 0.172, 0.1, 3.95, i * 0.178, -0.05, -3.2 + j * 4 + (i % 3) * 0.9, 0, tone[(i * 7 + j * 3 + 400) % 4]);
  b.put('rbox', dk, 9.7, 0.06, 1.5, 0, 0.0, -4.65, 0, '#e8d9c0');
  b.put('box', M.iron(true), 11, 0.1, 18, 0, -0.14, 3); b.put('rbox', W, 10, 0.28, 0.3, 0, 0.1, -5.4);
  for (let i = -6; i <= 6; i++) { b.cyl(W, 0.026, 1.1, i * 0.78, 0.62, -5.4); b.put('sph', M.brass(true), 0.045, 0.045, 0.045, i * 0.78, 1.18, -5.4); } for (const y of [0.45, 0.8, 1.13]) b.rod(W, V(-4.8, y, -5.4), V(4.8, y, -5.4), 0.017);
  for (let i = 0; i < 7; i++) { b.put('cyl', M.brass(true), 0.075, 0.5, 0.075, 2.05 + (i % 4) * 0.19, 0.25, 0.4 + Math.floor(i / 4) * 0.22); b.put('cone', M.iron(true), 0.075, 0.2, 0.075, 2.05 + (i % 4) * 0.19, 0.6, 0.4 + Math.floor(i / 4) * 0.22); }
  for (let i = 0; i < 6; i++) b.put('cyl', mat('#a58a5c', { kind: 'fabric', local: true }), 0.36 - i * 0.012, 0.055, 0.36 - i * 0.012, -2.7, 0.03 + i * 0.05, -2.4);
  b.build(ship);
  const gun = navalGun(); ship.add(gun);
  const crew = [[1.0, 0.95, -2.7, 'a', '#5b3a22'], [-1.05, 0.75, 2.7, 'p', '#8a5a2e'], [1.55, -1.7, -2.9, 'p', '#2a1a10']].map(([x, z, ry, s, bd], i) => { const f = figure({ kind: 'sailor', skin: 'p', beard: i === 1 ? 'none' : bd, seed: i }); f.position.set(x, 0, z); f.rotation.y = ry; ship.add(f); return f; });
  crew.forEach((f, i) => { const h = mesh(new THREE.SphereGeometry(0.112, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.72), mat(['#5b3a22', '#7a4d28', '#24160e'][i], { kind: 'fabric', rough: 0.9, local: true }), f.rig.head, 0, 0.158, -0.02); h.scale.set(0.98, 1.02, 0.96); h.rotation.x = -0.35; });
  const off = figure({ kind: 'officer', skin: 'p', beard: '#6b4a2c' }); off.position.set(-1.9, 0, -0.9); off.rotation.y = 3.0; ship.add(off); off.rig.armR.rotation.set(-1.75, 0, 0.1); off.rig.foreR.rotation.x = -0.1;
  const fx = new Puffs(400); scene.add(fx.mesh); fx.mat.uniforms.sunC.value.set(env.preset.sun).multiplyScalar(1.7); fx.mat.uniforms.amb.value.set(env.preset.mid).multiplyScalar(0.9);
  const m = gun.muzzleP(); fx.muzzle(fireAt, m.toArray(), [0, 0.05, -1], 0.62, 3, { n: 40 }); fx.burst(fireAt + impact, [-8, 13, -10], 1.5, 5);
  fx.column({ o: [-8, 13, -12], rate: 5, from: fireAt + impact, to: 6, up: 6, life: 6, s0: 2.5, s1: 12, col: '#6d6257', a: 0.7, seed: 3 });
  const fl = new THREE.PointLight('#ffa450', 0, 16, 1.6); fl.position.copy(m); scene.add(fl);
  S.update = (t, dur) => {
    env.tick(t); water.userData.tick(t + 9); pal.flag.userData.wind(t); const dt = t - fireAt; gun.recoil(dt); fl.intensity = dt > 0 ? 160 * Math.exp(-dt * 16) : 0;
    const roll = Math.sin(t * 0.9) * 0.012; ship.rotation.z = roll; ship.position.y = 6.6 + Math.sin(t * 0.8) * 0.06;
    dh.forEach((d, i) => { d.position.y = swellAt(d.position.x, d.position.z, t + 9) * 0.8; d.rotation.z = 0.04 * Math.sin(t * 1.4 + i); });
    crew.forEach((f, i) => { idle(f, t, i * 2); const br = smooth(-0.35, 0, dt) * (1 - smooth(0.5, 1.2, dt)), r = f.rig; r.torso.rotation.x = 0.12 + br * 0.22; r.head.rotation.x = br * 0.3; r.armL.rotation.set(-0.7 - br * 1.5, 0, 0.15 - br * 0.25); r.armR.rotation.set(-0.7 - br * 1.5, 0, -0.15 + br * 0.25); r.foreL.rotation.x = r.foreR.rotation.x = -0.7 - br * 1.3; });
    crew[0].rig.armR.rotation.x = -1.2 - Math.max(0, 0.6 * smooth(-0.12, 0, dt)); idle(off, t, 4); off.rig.armR.rotation.x = lerp(-2.7, -1.35, smooth(-0.3, -0.02, dt));
    fx.update(t, cam); const sh = dt > 0 ? Math.exp(-dt * 4.2) : 0, u = t / Math.max(dur, 0.01);
    cam.position.set(1.75 - 0.4 * t + wob(t * 18, 1) * sh * 0.09, 9.35 - 0.06 * t + wob(t * 21, 2) * sh * 0.09, D + 4.4 - 0.5 * t + sh * 0.25); cam.lookAt(-1.1 + wob(t * 16, 3) * sh * 0.12, 7.75 + wob(t * 19, 5) * sh * 0.1, D - 8); cam.rotation.z += wob(t * 17, 5) * sh * 0.02 + 0.01;
    S.look.focus = 6; S.look.aperture = 0.22; S.look.exposure = 1 + sh * 0.35;
  };
  return S;
}

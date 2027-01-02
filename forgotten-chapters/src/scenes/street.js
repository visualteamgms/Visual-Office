import * as THREE from 'three';
import { mat, M } from '../engine/materials.js';
import { Batch, mesh, V } from '../engine/kit.js';
import { outdoor } from '../engine/sky.js';
import { Puffs, shaft } from '../engine/fx.js';
import { figure, run, sentry, rifle } from '../engine/figures.js';
import { lantern, carve } from '../engine/room.js';
import { rng, lerp, smooth, wob } from '../engine/noise.js';

/** Shorten the running stride of a robed figure and let each leg push the cloth, so feet stay under the hem. */
function stride(f) {
  const r = f.rig; if (!r.robe) return; r.legL.rotation.x *= 0.56; r.legR.rotation.x *= 0.56; r.robe.scale.z = 1; r.robe.rotation.x = 0;
  const p = r.robe.geometry.attributes.position; r.robe.userData.rest ??= p.array.slice(); const A = r.robe.userData.rest;
  for (let o = 0; o < A.length; o += 3) { const k = smooth(-0.12, 0.12, A[o]), rot = r.legL.rotation.x * (1 - k) + r.legR.rotation.x * k, d = -(0.95 - A[o + 1]) * Math.sin(rot), front = smooth(-0.08, 0.08, A[o + 2]); p.array[o + 2] = A[o + 2] + Math.max(0, d) * 1.4 * front + Math.min(0, d) * (1 - front); }
  p.needsUpdate = true; r.robe.geometry.computeVertexNormals();
}
/** A narrow coral-stone lane: figures flee toward camera as smoke rolls in behind them. */
export function build(renderer, { speed = 3.4 } = {}) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 0.5625, 0.05, 400), S = { scene, camera: cam, look: { ao: 0.6 } }; const env = outdoor(scene, renderer, { sky: 'gold', sun: [-2.2, 9, 4.5], area: 11, center: [0, 1, 1], map: 3072, fog: 0.012 }); S.sunDir = env.dir;
  const b = new Batch(), r = rng(12), cols = ['#e9d8b6', '#d8bf96', '#e2cfae', '#cfae86'], P = mat('#ffffff', { kind: 'plaster', rough: 0.93, bump: 0.05, scale: 0.8 }), T = M.teakV(), D = M.dark();
  for (const s of [-1, 1]) for (let z = -26; z < 14; ) { const w = r.range(3.6, 6), h = r.range(6.5, 10.5), x = s * (1.75 + r.range(0, 0.35)), zc = z + w / 2; b.box(P, 3, h, w - 0.04, x + s * 1.5, h / 2, zc, 0, r.pick(cols)); b.box(P, 3.2, 0.25, w, x + s * 1.5, h, zc, 0, '#e8dcc2');
    b.put('rbox', D, 0.16, 2.6, 1.6, x, 1.3, zc); b.put('rbox', T, 0.2, 2.3, 0.62, x, 1.15, zc - 0.33); b.put('rbox', T, 0.2, 2.3, 0.62, x, 1.15, zc + 0.33); for (let j = 0; j < 5; j++) for (const q of [-0.45, -0.2, 0.2, 0.45]) b.put('sph', M.brass(), 0.05, 0.035, 0.035, x - s * 0.11, 0.35 + j * 0.44, zc + q); b.put('rbox', D, 0.3, 0.26, 1.95, x, 2.72, zc);
    b.put('rbox', D, 0.9, 0.12, 2.3, x - s * 0.35, 3.75, zc); for (let i = 0; i < 9; i++) b.put('rbox', T, 0.05, 1.5, 0.05, x - s * 0.76, 4.5, zc - 1.05 + i * 0.262); b.put('rbox', D, 0.95, 0.1, 2.4, x - s * 0.35, 5.3, zc); b.put('rbox', T, 0.06, 0.7, 2.2, x - s * 0.78, 4.15, zc); b.put('box', mat('#8f4a34', { kind: 'metal', rough: 0.8, scale: 0.5 }), 1.25, 0.06, 2.7, x - s * 0.4, 5.5, zc, 0, undefined, undefined, 0, s * 0.25); z += w; }
  for (let i = -5; i <= 5; i++) for (let j = -38; j < 20; j++) b.put('rbox', mat('#b7a27d', { kind: 'stone', rough: 0.85, scale: 1.2 }), 0.42, 0.07, 0.68, i * 0.43 + (j % 2) * 0.2, 0, j * 0.7, r.range(-0.05, 0.05), r.pick(['#fff', '#e3d5bb', '#cfbe9f'])); mesh(new THREE.PlaneGeometry(12, 60).rotateX(-Math.PI / 2), mat('#8a7858', { kind: 'stone' }), scene, 0, -0.01, -8);
  for (let i = 0; i < 14; i++) b.put('rbox', P, r.range(0.12, 0.4), r.range(0.1, 0.28), r.range(0.12, 0.4), r.range(-1.6, 1.6), 0.1, r.range(-12, 6), r() * 6, r.pick(cols)); for (const [x, z, c] of [[0, -9, '#a34a34'], [0, 0.5, '#cbb27c']]) b.put('box', M.cloth(c, false), 3.6, 0.04, 1.7, x, 6.2, z, 0, undefined, undefined, 0.1, 0.05); b.build(scene); lantern(scene, -1.2, 3.1, -1.5, 1); lantern(scene, 1.15, 3.2, -7, 1);
  const kh = figure({ kind: 'royal', skin: 'a', coat: '#1f1a1c', robeCol: '#ece1c9', turbanCol: '#efe6d2', turbanBand: '#b8862f' }); const men = [kh, ...[1, 2, 3].map((i) => figure({ kind: 'guard', coat: i === 2 ? '#4a3a2c' : null, skin: 'abc'[i - 1], seed: i, robeCol: '#ded0b3', turbanCol: i === 2 ? '#e0d3b8' : '#a63a2c' }))]; men.forEach((m) => scene.add(m)); const off = [[0.05, 0], [-0.72, -0.9], [0.75, -1.25], [-0.15, -2.4]]; men.slice(1).forEach((m) => { const q = rifle(); q.scale.setScalar(0.9); q.rotation.set(0.9, 0, -0.9); q.position.set(-0.45, 0.62, 0.2); m.rig.torso.add(q); q.position.y = -0.1; });
  const fx = new Puffs(600); scene.add(fx.mesh); fx.mat.uniforms.sunC.value.set('#ffc890').multiplyScalar(1.5); fx.mat.uniforms.amb.value.set('#b9aa98'); const R = rng(3);
  for (let i = 0; i < 90; i++) fx.puff({ o: [R.range(-1.6, 1.6), R.range(0.2, 4), -17 + R.range(-3, 3)], v: [R.range(-0.5, 0.5), R.range(0, 1.2), R.range(3, 9)], t: -1.6 + i * 0.05, life: 3.6, s0: 1.2, s1: 3.4, col: i % 3 ? '#a8957a' : '#6b6055', a: 0.62, drag: 0.9, rise: 0.2 }); fx.burst(0.35, [1, 7, -15], 0.9, 4); fx.motes({ n: 60, box: [[-2, 0, -6], [2, 5, 5]], size: 0.03, a: 3, up: 0.1, col: '#ff9440' });
  for (let i = 0; i < 40; i++) fx.puff({ o: [R.range(-1.7, 1.7), 6 + R() * 2, R.range(-6, 3)], v: [0, -1, 0], t: R.range(0.3, 1), life: 1.4, s0: 0.05, s1: 0.4, col: '#cdb991', a: 0.35, g: 4, rise: 0, drag: 0.6 });
  S.update = (t, dur) => { env.tick(t); const z = -4.6 + speed * t; men.forEach((m, i) => { run(m, t + i * 0.23, 1 + i * 0.03); stride(m); m.position.x = off[i][0] + 0.06 * Math.sin(t * 3 + i); m.position.z = z + off[i][1]; }); kh.rig.head.rotation.y = 0.75 * Math.sin(Math.min(1, Math.max(0, (t - 0.45) / 0.8)) * Math.PI); fx.update(t, cam); const sh = 1 + 2.5 * (t > 0.35 ? Math.exp(-(t - 0.35) * 4) : 0);
    cam.position.set(0.45 + wob(t * 5) * 0.035 * sh, 1.15 + wob(t * 6, 3) * 0.035 * sh, z + 3.5 - 0.22 * t); cam.lookAt(0, 1.45 + wob(t * 7, 5) * 0.025 * sh, z - 0.5); S.look.focus = 3.4; S.look.aperture = 0.3; S.look.exposure = 1.45; }; return S;
}

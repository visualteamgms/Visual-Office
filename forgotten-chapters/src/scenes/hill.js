import * as THREE from 'three';
import { land, Wheat, gums, treeline, scrub, warmFx } from '../engine/outback.js';
import { Puffs } from '../engine/fx.js';
import { HeroEmu, Flock, pose, speedOf } from '../engine/emu.js';
import { V } from '../engine/kit.js';
import { lerp, smooth, rng, clamp, easeInOut } from '../engine/noise.js';

/** Victory, of a sort: the bird on its hill at sunset, the camera circling. */
export function build(renderer) {
  const h = (x, z) => 1.9 * Math.exp(-((x * x + z * z) / 13)) + 0.25 * Math.sin(x * 0.12) * Math.cos(z * 0.1) * smooth(3, 12, Math.hypot(x, z)), field = (x, z) => smooth(5.5, 8, Math.hypot(x, z)), L = land(renderer, { sky: 'sunset', sun: [-52, 17, -30], area: 12, h, field, fog: 0.009 }), scene = L.scene, cam = new THREE.PerspectiveCamera(33, 0.5625, 0.05, 600), S = { scene, camera: cam, look: { ao: 0.35, exposure: 1.4, bloom: 0.7, vignette: 0.5, sat: 0.8, contrast: 0.3 }, sunDir: L.sunDir };
  const wheat = new Wheat(scene, { n: 15000, h, mask: field, radius: 55, near: 0.62, colB: '#f2b850' }); treeline(scene, { dist: 85, n: 110 }); gums(scene, [[4, h(4, -21), -21, 1.9, 1], [13, h(13, -13), -13, 2, 3], [-17, h(-17, -4), -4, 2.1, 2]], 3); scrub(scene, { h, mask: (x, z) => 1 - field(x, z), radius: 7, n: 150 });
  const E = new HeroEmu(scene, {}), r = rng(6), N = 90, B = Array.from({ length: N }, () => { const a = r() * 6.283, R = r.range(6.5, 36); return { a, R, k: r() < 0.5 ? 'graze' : r() < 0.6 ? 'walk' : 'stand', ph: r(), ry: r() * 6.28, s: r.range(0.9, 1.05) }; }), flock = new Flock(scene, N, (i, t) => { const b = B[i], d = b.k === 'walk' ? speedOf('walk') * t : 0, x = Math.cos(b.a) * b.R + Math.sin(b.ry) * d, z = Math.sin(b.a) * b.R + Math.cos(b.ry) * d; if (Math.hypot(x - cam.position.x, z - cam.position.z) < 4.5) return null; return { x, z, y: h(x, z), ry: b.ry, s: b.s, kind: b.k, ph: b.k === 'walk' ? t / 1.05 + b.ph : t * 0.25 + b.ph, lod: 'mid' }; }, { maxMid: 90, kinds: ['walk', 'graze', 'stand'] });
  const fx = warmFx(new Puffs(200)); scene.add(fx.mesh); fx.motes({ n: 90, box: [[-5, 1, -5], [5, 5, 5]], size: 0.025, a: 1.5, up: 0.04, col: '#ffc67a' });
  S.update = (t, dur) => { L.env.tick(t); wheat.tick(t); const u = clamp(t / dur), a = lerp(1.18, 0.42, easeInOut(u) * 0.7 + u * 0.3), R = lerp(8.6, 7.8, u); cam.position.set(Math.sin(a) * R, lerp(2.15, 2.0, u), Math.cos(a) * R); flock.update(t); fx.update(t, cam); const pr = smooth(0.2, 1.6, t); E.set(pose('stand', 0, { H: [0, lerp(1.76, 1.84, pr) + 0.006 * Math.sin(t * 2), lerp(0.5, 0.42, pr)], yaw: lerp(-0.3, 0.35, smooth(1.2, 3.4, t)), pitch: -0.12 * pr, puff: 0.6 * pr, bounce: 0.03 * Math.sin(t * 1.7), sway: 0.006 * Math.sin(t * 0.9) })); E.g.position.set(0, h(0, 0) - 0.02, 0); E.g.rotation.y = 0.95; cam.lookAt(0, 3.55, 0); S.look.focus = R; S.look.aperture = 0.2; };
  return S;
}

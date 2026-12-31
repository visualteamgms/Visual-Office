import * as THREE from 'three';
import { land, Wheat, gums, treeline, scrub, warmFx } from '../engine/outback.js';
import { Puffs } from '../engine/fx.js';
import { HeroEmu, pose, speedOf } from '../engine/emu.js';
import { V } from '../engine/kit.js';
import { lerp, smooth, wob, clamp } from '../engine/noise.js';

/** Sunrise over wheat. view 'far': drift through the ears towards a silhouette. view 'near': feet, then body, but not yet the face. */
export function build(renderer) {
  const h = (x, z) => 0.75 * Math.exp(-(((x - 0.3) / 7) ** 2 + ((z + 13) / 5) ** 2)) + 0.12 * Math.sin(x * 0.2) * Math.cos(z * 0.17), track = (x, z) => Math.exp(-(((x - 0.15 * Math.sin(z * 0.4)) / 0.75) ** 4)), field = (x, z) => 1 - track(x, z);
  const L = land(renderer, { sky: 'sunrise', sun: [7, 11.5, -60], area: 13, center: [0, 0, -7], h, field, focus: [0, -6], fog: 0.012 }), scene = L.scene, cam = new THREE.PerspectiveCamera(34, 0.5625, 0.05, 600), S = { scene, camera: cam, look: { ao: 0.25, bloom: 0.75, threshold: 0.9, exposure: 1.25, vignette: 0.5, contrast: 0.3 }, sunDir: L.sunDir };
  const wheat = new Wheat(scene, { n: 21000, h, mask: (x, z) => (track(x, z) > 0.3 ? 0.03 : 1) * (Math.hypot(x, z - 3) < 0.35 ? 0 : 1), center: [0, 5], radius: 62, near: 0.95, sector: [2.35, 3.93], height: 0.92, colB: '#f0bd58' });
  gums(scene, [[-6.4, h(-6.4, -24), -24, 1.75, 1], [8.8, 0, -33, 2.1, 3], [-15, 0, -44, 2.2, 5]], 4); treeline(scene, { dist: 80, n: 60, arc: [2.2, 4.1] }); scrub(scene, { h, mask: track, radius: 14, center: [0, -5], n: 60 });
  const E = new HeroEmu(scene, {}), fx = warmFx(new Puffs(260)); scene.add(fx.mesh); fx.motes({ n: 110, box: [[-3, 0.3, -12], [3, 3.2, 3]], size: 0.022, a: 1.6, up: 0.05, col: '#ffd694' }); for (let i = 0; i < 26; i++) fx.puff({ o: [-16 + (i * 37 % 32), 0.6 + (i % 3) * 0.4, -20 - (i * 13 % 22)], v: [0, 0, 0], t: -9 + i * 0.02, life: 30, s0: 5, s1: 7, a: 0.17, col: '#ffd9a8', wind: [0.25, 0, 0], rise: 0.01 });
  S.update = (t, dur, p) => {
    L.env.tick(t); wheat.tick(t + 8); const u = clamp(t / dur, -0.3, 1.1);
    if (p.view === 'near') {
      const v = speedOf('walk') * 0.8, z = -5.4 + 0, x = -1.25 + v * t * 0.72, k = smooth(0.12, 0.95, t / dur); E.set(pose('walk', t / 1.05 / 1.0 * 0.8 + 0.3)); E.g.position.set(x, h(x, z), z); E.g.rotation.y = Math.PI / 2 - 0.12; wheat.part([[x, z, 0.75, 0.95], [x + 0.5, z, 0.6, 0.9], [x, z + 0.8, 0.8, 0.85], [x + 0.6, z + 1.2, 0.8, 0.8]]); fx.update(t, cam);
      cam.fov = 27; const cy = lerp(0.42, 1.34, k), cx = x + lerp(0.1, 0.16, k); cam.position.set(cx - 0.35, h(x, z) + cy + 0.12, z + lerp(3.0, 3.5, k)); cam.lookAt(cx, h(x, z) + cy, z); S.look.focus = cam.position.distanceTo(V(x, h(x, z) + cy, z)); S.look.aperture = 0.34; S.look.exposure = 1.4; return;
    }
    const look = smooth(3.4, 5.0, t), P = pose('stand', 0, { H: [0, 1.8 + 0.008 * Math.sin(t * 1.8), 0.47], yaw: -0.25 + 0.9 * look, bounce: 0.02 * Math.sin(t * 2) }); E.set(P); E.g.position.set(0.3, h(0.3, -13), -13); E.g.rotation.y = 1.25; wheat.part([[0.3, -13, 1.0, 0.8], [0.1, 2.0 - t * 0.55, 0.5, 0.8]]); fx.update(t + 2, cam);
    cam.fov = 34; const e = u; cam.position.set(0.1 + 0.18 * Math.sin(t * 0.35), 1.08 + 0.1 * e + 0.012 * wob(t * 0.8), 2.3 - 6.6 * e); cam.lookAt(0.18, 1.72 + 0.2 * e, -13); S.look.focus = lerp(2.6, Math.abs(cam.position.z + 13), smooth(-0.05, 0.3, u)); S.look.aperture = 0.5; S.look.exposure = 1.25;
  }; return S;
}

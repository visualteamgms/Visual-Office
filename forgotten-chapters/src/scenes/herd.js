import * as THREE from 'three';
import { land, Wheat, gums, treeline, scrub, fence, windpump, homestead, warmFx, DUST } from '../engine/outback.js';
import { Puffs } from '../engine/fx.js';
import { HeroEmu, Flock, pose, speedOf } from '../engine/emu.js';
import { person, pose as stance, blinks } from '../engine/people.js';
import { V } from '../engine/kit.js';
import { lerp, smooth, rng, clamp, wob, easeInOut } from '../engine/noise.js';

/** The invasion. view 'wide': crane over a sea of birds. view 'crops': birds feeding and stepping through a broken fence. view 'farmer': he takes his hat off. */
export function build(renderer, { view = 'wide' } = {}) {
  const wide = view === 'wide', farm = view === 'farmer', h = (x, z) => 0.55 * Math.sin(x * 0.055 + 1) * Math.cos(z * 0.05) * smooth(4, 26, Math.hypot(x, z)), bare = (x, z) => (farm ? (z > -5.2 ? 1 : 0) : wide ? smooth(4.2, 3.4, Math.abs(x + 0.16 * z + 1.5)) : z > 0.4 ? 1 : 0), field = (x, z) => 1 - bare(x, z);
  const L = land(renderer, { sky: 'outback', sun: wide ? [-46, 34, -18] : farm ? [-40, 34, 36] : [-44, 30, 14], area: wide ? 26 : 9, center: wide ? [0, 0, -14] : [0, 0, -1.5], h, field, focus: wide ? [0, -10] : [0, 0], fog: wide ? 0.0075 : 0.009 }), scene = L.scene, cam = new THREE.PerspectiveCamera(34, 0.5625, 0.05, 600), S = { scene, camera: cam, look: { ao: 0.35, exposure: 1.18, vignette: 0.5 }, sunDir: L.sunDir };
  const wheat = new Wheat(scene, wide ? { n: 20000, h, mask: (x, z) => 1 - bare(x, z), center: [0, 14], radius: 85, near: 0.9, sector: [2.6, 3.68], cast: false } : farm ? { n: 9500, h, mask: (x, z) => 1 - bare(x, z), center: [0, 4], radius: 60, near: 0.9, sector: [2.55, 3.73] } : { n: 12000, h, mask: (x, z) => (1 - bare(x, z)) * (0.35 + 0.65 * (wob(x * 1.3 + z, 2) > -0.25 ? 1 : 0)), center: [0, 5], radius: 58, near: 0.95, sector: [2.5, 3.78] });
  treeline(scene, { h, dist: 105, n: 70, arc: [2.4, 3.9] }); const wp = windpump(scene, wide ? 13 : 7.5, 0, wide ? -58 : -38, 1.5, 0.3); homestead(scene, wide ? -13 : farm ? 7 : -9, h(-13, -62), wide ? -64 : -44, wide ? 1.35 : 1.1, 0.3); gums(scene, wide ? [[-19, 0, -48, 2.2, 1], [21, 0, -44, 2.4, 4], [10, 0, -66, 2.2, 2]] : [[-8, 0, -26, 1.9, 1], [9, 0, -31, 2.1, 3], [-14, 0, -40, 2.2, 2]], 5); scrub(scene, { h, mask: bare, radius: 12, center: [0, 2], n: 120 });
  if (wide) fence(scene, [[-9, 4.2], [9, -1.2]], { h, broken: (i) => i === 3 || i === 4 }); else fence(scene, farm ? [[-14, -5], [14, -5]] : [[-10, 0.35], [10, 0.35]], { h, broken: (i) => (farm ? i % 7 === 3 : i === 4 || i === 5), rails: !farm, step: 2.2 });
  const r = rng(31), N = wide ? 1500 : farm ? 230 : 170, B = Array.from({ length: N }, () => { const q = r(), run = farm ? q < 0.7 : q < 0.24, gz = !run && q > (farm ? 0.9 : 0.62); return { x: r.range(-1, 1), z: r(), k: run ? 'run' : gz ? 'graze' : 'walk', ph: r(), s: r.range(0.88, 1.08), d: r.range(-0.35, 0.35), v: r.range(0.92, 1.08) }; });
  const flock = new Flock(scene, N, (i, t) => {
    const b = B[i], sp = b.k === 'graze' ? 0 : speedOf(b.k) * b.v, T = t + 40; let x, z, ry;
    if (wide) { const depth = 6 + 78 * Math.pow(b.z, 0.72), hw = 5 + depth * 0.5; z = 8 - depth; ry = 1.25 + b.d; const W = hw * 2 + 8; x = -W / 2 + ((((b.x * W) / 2 + W / 2 + sp * T * Math.sin(ry)) % W) + W) % W; z += b.k === 'graze' ? 0 : 0.7 * Math.sin(T * 0.3 + b.ph * 9); if (z > 3.3 - 0.3 * x) return null; }
    else if (farm) { z = -6.2 - 34 * Math.pow(b.z, 0.8); ry = -1.45 + b.d * 0.4; const W = 14 + -z * 1.3; x = -W / 2 + ((((b.x * W) / 2 + W / 2 + sp * T * Math.sin(ry)) % W) + W) % W; }
    else { z = -4.2 - 38 * Math.pow(b.z, 0.8); ry = 1.4 + b.d; const W = 12 + -z * 1.2; x = -W / 2 + ((((b.x * W) / 2 + W / 2 + sp * T * Math.sin(ry)) % W) + W) % W; }
    const dc = Math.hypot(x - cam.position.x, z - cam.position.z); return { x, z, y: h(x, z), ry, kind: b.k, ph: b.k === 'graze' ? t * 0.28 + b.ph : (t * b.v) / (b.k === 'run' ? 0.46 : 1.05) + b.ph, s: b.s, lod: dc < (wide ? 21 : 26) ? 'mid' : 'low' };
  }, { cast: true, maxMid: 700 });
  const heroes = wide ? [] : farm ? [new HeroEmu(scene, { seed: 4 })] : [new HeroEmu(scene, {}), new HeroEmu(scene, { seed: 2, scale: 0.95 }), new HeroEmu(scene, { seed: 3, scale: 1.03 })];
  const F = farm ? person('farmer') : null; if (F) { F.position.set(0.05, 0, 0); scene.add(F); F.rig.hips.children[1].scale.set(1.035, 0.8, 0.75); }
  const fx = warmFx(new Puffs(520)); scene.add(fx.mesh); const R = rng(9); for (let i = 0; i < (wide ? 210 : 120); i++) fx.puff({ o: [R.range(wide ? -24 : -9, wide ? 24 : 9), 0.3, wide ? R.range(-60, -6) : R.range(-26, -7)], v: [R.range(-0.4, 0.4), 0.3, 0], t: R.range(-5, 6), life: R.range(3, 6), s0: 0.7, s1: wide ? 4.2 : 2.6, a: 0.2, col: R.pick(DUST), wind: [farm ? -1 : 1, 0.05, 0.1], rise: 0.12 });
  S.update = (t, dur, p) => {
    L.env.tick(t); wheat.tick(t + 5); wp.tick(t); flock.update(t); fx.update(t, cam); const u = clamp(t / dur), e = easeInOut(u);
    if (wide) { cam.fov = 38; cam.position.set(lerp(-2.4, 1.6, e), lerp(2.3, 7.2, e), lerp(11, 9.4, e)); cam.lookAt(lerp(-0.5, 0.4, e), lerp(1.6, 0.6, e), -14); S.look.focus = lerp(13, 22, e); S.look.aperture = 0.3; return; }
    if (farm) {
      const a = p.hat ?? 0.9, k0 = smooth(a - 0.75, a, t), k1 = smooth(a, a + 1.15, t), shake = smooth(a + 1.0, a + 1.4, t) * Math.sin((t - a) * 3.4) * 0.16, hx = lerp(lerp(-0.25, -0.16, k0), -0.12, k1), hy = lerp(lerp(-0.08, 0.72, k0), 0.2, k1), hz = lerp(lerp(0.06, 0.18, k0), 0.33, k1);
      stance(F, { hands: [[hx, hy, hz], [0.225, -0.09, 0.06 + 0.02 * Math.sin(t)]], poles: [[-1, -0.25, -0.1]], head: [0.03 - 0.06 * k1, 0.1 * (1 - k1) + shake + 0.35 * (1 - smooth(0.0, 0.7, t)), 0.02 * Math.sin(t)], look: [0.25 * Math.sin(t * 1.7) * k1, 0.05], blink: Math.max(blinks(t, 0.2), t > a + 1.55 && t < a + 1.8 ? 1 : 0), brow: 0.25 + 0.75 * k1, breathe: Math.sin(t * 2) + k1, hat: k1 > 0 ? [hx + 0.03, hy + 0.05, hz + 0.1, 1.05, 0, 0.12, k1] : null, wrist: [-0.4 * k1, 0], roll: 0.015 * Math.sin(t * 0.8) });
      const v = speedOf('run') * 0.72, X = 3.6 - v * (t - 0.75); heroes[0].set(pose('run', (t / 0.46) * 0.72)); heroes[0].g.position.set(X, 0, -1.7); heroes[0].g.rotation.y = -Math.PI / 2; heroes[0].g.visible = Math.abs(X) < 4.4;
      cam.fov = 25; cam.position.set(lerp(0.75, 0.45, e), lerp(1.55, 1.6, e), lerp(4.5, 3.35, e)); cam.lookAt(lerp(0.1, 0.05, e), lerp(1.24, 1.38, e), 0); S.look.focus = cam.position.distanceTo(V(0, 1.55, 0.1)); S.look.aperture = 0.22; return;
    }
    // crops: one feeding by the gap, one stepping over the fallen rail, one trotting behind
    const g0 = heroes[0], g1 = heroes[1], g2 = heroes[2], v = speedOf('walk'); g0.set(pose('graze', 0.1 + t * 0.3)); g0.g.position.set(-0.55, 0, -0.55); g0.g.rotation.y = 0.55; const z1 = -2.7 + v * t * 0.8; g1.set(pose('walk', t / 1.05)); g1.g.position.set(0.5, 0, z1); g1.g.rotation.y = -0.12; const x2 = -3.6 + speedOf('run') * 0.6 * t; g2.set(pose('run', (t / 0.46) * 0.6)); g2.g.position.set(x2, 0, -2.9); g2.g.rotation.y = Math.PI / 2;
    wheat.part([[-0.5, -0.2, 0.7, 0.6], [0.5, z1, 0.7, 0.9], [0.5, z1 - 0.8, 0.7, 0.8], [x2, -2.9, 0.8, 0.8], [-0.62, -0.9, 0.6, 0.8]]); cam.fov = 33; cam.position.set(lerp(-0.5, 0.25, e), lerp(1.2, 1.4, e), lerp(5.9, 5.4, e)); cam.lookAt(0.05, 1.05, -0.8); S.look.focus = cam.position.distanceTo(V(0, 1, -0.6)); S.look.aperture = 0.25;
  }; return S;
}

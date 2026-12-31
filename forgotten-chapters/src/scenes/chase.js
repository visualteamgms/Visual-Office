import * as THREE from 'three';
import { land, Wheat, gums, treeline, scrub, warmFx, DUST } from '../engine/outback.js';
import { Puffs } from '../engine/fx.js';
import { Flock, HeroEmu, pose as epose, speedOf } from '../engine/emu.js';
import { person, pose, blinks } from '../engine/people.js';
import { lorry, drive, lewis } from '../engine/kit1932.js';
import { seat, takeSeat } from './arrive.js';
import { V } from '../engine/kit.js';
import { mesh, tube } from '../engine/kit.js';
import { M } from '../engine/materials.js';
import { lerp, smooth, rng, clamp, easeInOut } from '../engine/noise.js';

/** The lorry gives chase over rough paddock (+Z is forward). view 'pursuit': birds ahead, gunner clinging on. view 'race': one bird draws level, glances across, leaves. */
export function build(renderer) {
  const len = 130, bump = (x, z) => 0.075 * Math.sin(z * 1.9 + x) + 0.05 * Math.sin(z * 3.3 + 1 - x * 0.6) + 0.12 * Math.sin(z * 0.45), h = (x, z) => bump(x, z) * smooth(9, 5, Math.abs(x)), field = (x) => smooth(6.5, 7.5, Math.abs(x)), L = land(renderer, { sky: 'outback', sun: [-46, 32, 6], area: 12, h, field, focus: [0, 22], seg: 240, fog: 0.008 }), scene = L.scene, cam = new THREE.PerspectiveCamera(32, 0.5625, 0.05, 600), S = { scene, camera: cam, look: { ao: 0.35, exposure: 1.18, vignette: 0.5 }, sunDir: L.sunDir }, sun = L.env.sun, sp0 = sun.position.clone();
  const wheat = new Wheat(scene, { n: 15000, h, mask: (x) => (Math.abs(x) > 7 ? 1 : 0), center: [0, 26], radius: 62, near: 0.7, cast: false }); treeline(scene, { dist: 100, n: 110, center: [0, 25] }); gums(scene, [[-12, 0, 12, 1.9, 1], [13, 0, 26, 2.1, 3], [-14, 0, 38, 2.0, 2], [12, 0, 52, 2.1, 5], [-11, 0, 62, 1.8, 4]], 9); scrub(scene, { h, mask: (x) => (Math.abs(x) < 6.5 ? 1 : 0), radius: 34, center: [0, 24], n: 700 });
  const T = lorry(); scene.add(T); const drv = person('soldier', { hair: '#2f2019', skin: '#d8a27c' }), maj = person('major'), gnr = person('soldier', { hair: '#8a5a34', skin: '#c98f6b' }), gun = lewis(); takeSeat(drv, T, -1); takeSeat(maj, T, 1); T.rig.body.add(gnr); gnr.position.set(0, 0.815, -0.82); T.rig.body.add(gun); gun.position.set(0, 2.2, -0.42); mesh(tube([V(0, 0.8, -0.12), V(0, 2.12, -0.12)], 0.026, 3, 10), M.iron(true), T.rig.body);
  const v = 5.4, r = rng(4), N = 46, B = Array.from({ length: N }, (_, i) => ({ x: r.range(-4.4, 4.4), z: r.range(8, 26), ph: r(), s: r.range(0.92, 1.06), k: r.range(0.0, 0.9), w: r() * 6 })); let base = 0; const flock = new Flock(scene, N, (i, t) => { const b = B[i], x = b.x + 0.5 * Math.sin(t * 0.8 + b.w), z = base + b.z + b.k * t; return { x, z, y: h(x, z), ry: 0.12 * Math.cos(t * 0.8 + b.w), s: b.s, kind: 'run', ph: t / 0.46 + b.ph, lod: 'mid' }; }, { maxMid: 60, kinds: ['run'] }), E = new HeroEmu(scene, {});
  const fx = warmFx(new Puffs(700)); scene.add(fx.mesh); const R = rng(2); for (let i = 0; i < 420; i++) { const t = -2.4 + i * 0.026, z = v * t - 1.4; fx.puff({ o: [R.pick([-0.75, 0.75]) + R.range(-0.25, 0.25), 0.2, z], v: [R.range(-0.9, 0.9), R.range(0.3, 1.1), R.range(-0.4, 0.8)], t, life: R.range(1.4, 3), s0: 0.3, s1: R.range(1.4, 2.8), a: 0.42, col: R.pick(DUST), wind: [0.5, 0, 0], rise: 0.15 }); } for (let i = 0; i < 260; i++) { const t = -1.6 + i * 0.035; fx.puff({ o: [R.range(-4, 4), 0.15, v * t + R.range(8, 24)], v: [0, 0.5, 0], t, life: R.range(1, 2), s0: 0.2, s1: 1.4, a: 0.26, col: R.pick(DUST), rise: 0.12 }); }
  S.update = (t, dur, p) => {
    const T0 = p.from ?? 0, tt = t + T0, z = v * tt, k = 1.15; base = v * tt; L.env.tick(tt); wheat.tick(tt); flock.update(tt); fx.update(tt, cam); sun.position.copy(sp0).add(V(0, 0, z + 2)); sun.target.position.set(0, 0, z + 2);
    const hz = (dz) => (h(-0.72, z + dz) + h(0.72, z + dz)) / 2, y0 = hz(1.42), y1 = hz(-1.25); T.position.set(0.12 * Math.sin(tt * 1.4), (y0 + y1) / 2 + 0.02, z); T.rotation.set(-Math.atan2(y0 - y1, 2.67) * 0.9, 0.05 * Math.cos(tt * 1.4), Math.atan2(h(0.72, z) - h(-0.72, z), 1.44)); drive(tt, T, z, { bounce: k, steer: 0.1 * Math.cos(tt * 1.4) }); const j = Math.sin(z * 1.9), j2 = Math.sin(z * 1.27 + 1), hop = 0.06 * Math.max(0, j2);
    gun.rotation.set(0.16 * j, 0.3 * j2, 0.05 * j); gun.position.y = 2.2 + 0.02 * j; gun.updateMatrix(); const bobG = -0.06 + hop, grip = (x, y, z) => { const q = V(x, y, z).applyMatrix4(gun.matrix).sub(gnr.position); q.y -= 0.93 + bobG; q.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12 + 0.1 * j, 0.08 * j, 0.13 * j2)).invert()); return q.toArray(); }; // hands stay on the gun while it jolts
    pose(gnr, { feet: [[-0.24, 0, 0.12, 0], [0.24, 0, -0.18, 0]], bob: bobG, lean: 0.12 + 0.1 * j, roll: 0.13 * j2, twist: 0.08 * j, hands: [grip(-0.03, -0.12, -0.05), grip(0.03, -0.09, -0.2)], head: [0.06 * j, 0.14 * j2, -0.1 * j2], blink: blinks(tt, 3), brow: 0.8 });
    const race = p.view === 'race', ez = race ? z + lerp(-3.4, 5.4, Math.pow(clamp(t / dur), 1.15)) : z - 9, gl = race ? smooth(0.28, 0.42, t / dur) * (1 - smooth(0.6, 0.74, t / dur)) : 0; E.g.visible = race; const ex = 2.05; if (race) { E.set(epose('run', tt / 0.46, { yaw: -1.0 * gl, H: [0, 1.66, 0.8], roll: 0.1 * gl })); E.g.position.set(ex, h(ex, ez) , ez); }
    seat(drv, -1, tt, { roll: 0.05 * j2, bob: 0.02 * j, head: [0, race ? 0.95 * smooth(0.3, 0.5, t / dur) * (1 - 0.6 * smooth(0.85, 1, t / dur)) : 0.05 * j, 0], brow: race ? smooth(0.35, 0.5, t / dur) : 0.2 }); seat(maj, 1, tt, { roll: 0.06 * j2, bob: 0.025 * j, hands: [[-0.1, 0.25, 0.44], [0.3, 0.32, 0.3]], head: [0.04, race ? 1.05 * smooth(0.22, 0.4, t / dur) * (1 - 0.75 * smooth(0.72, 0.95, t / dur)) : 0.1 * j2, 0], look: [race ? 0.5 : 0, 0], brow: race ? smooth(0.25, 0.45, t / dur) : 0.3 });
    const u = clamp(t / dur), e = easeInOut(u), q = 0.012 * Math.sin(tt * 7); cam.up.set(0, 1, 0);
    if (race) { cam.fov = 31; cam.position.set(10.2, 1.7 + q, z + lerp(3.4, 4.6, e)); cam.lookAt(0.8, 1.3, z + lerp(-0.5, 1.6, e)); S.look.focus = 8.3; S.look.aperture = 0.16; }
    else if (p.view === 'gunner') { cam.fov = 27; cam.position.set(lerp(-2.7, -2.2, e), 2.6 + q, z + lerp(4.6, 4.1, e)); cam.lookAt(-0.05, 1.95, z - 0.3); S.look.focus = cam.position.distanceTo(V(0, 2, z - 0.4)); S.look.aperture = 0.25; }
    else { cam.fov = 38; cam.position.set(lerp(3.2, 2.2, e), lerp(3.5, 3.1, e) + q, z - lerp(9.6, 8.8, e)); cam.lookAt(-0.05, 1.5, z + 1.2); S.look.focus = 8.6; S.look.aperture = 0.14; }
  }; return S;
}

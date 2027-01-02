import * as THREE from 'three';
import { land, Wheat, gums, treeline, warmFx } from '../engine/outback.js';
import { Puffs } from '../engine/fx.js';
import { HeroEmu, pose } from '../engine/emu.js';
import { V } from '../engine/kit.js';
import { lerp, smooth, clamp } from '../engine/noise.js';
const pulse = (t, a, d) => (t > a && t < a + d ? Math.sin(((t - a) / d) * Math.PI) ** 0.7 : 0);

/** The star. act 'reveal': lifts its head into frame, stares, blinks slowly, tilts. act 'eat': pulls at wheat, then notices us. act 'final': one last look. */
export function build(renderer, { sky = 'outback', sun = [-34, 30, 44] } = {}) {
  const L = land(renderer, { sky, sun, area: 4, center: [0, 0.8, 0], field: () => 1, fog: sky === 'sunset' ? 0.01 : 0.007 }), scene = L.scene, cam = new THREE.PerspectiveCamera(24, 0.5625, 0.05, 500), S = { scene, camera: cam, look: { ao: 0.12, exposure: 1.2, vignette: 0.5 }, sunDir: L.sunDir };
  const wheat = new Wheat(scene, { n: 9000, mask: (x, z) => (z > 0.55 && Math.abs(x) < 0.55 + (z - 0.5) * 0.35 ? 0 : Math.hypot(x, z) < 0.42 ? 0 : 1), center: [0, 4.2], radius: 40, near: 1.0, sector: [2.5, 3.78] }); gums(scene, [[-4.5, 0, -17, 1.5, 1], [5.4, 0, -24, 1.8, 2]], 2); treeline(scene, { dist: 70, n: 46, arc: [2.5, 3.8] });
  const E = new HeroEmu(scene, {}), fx = warmFx(new Puffs(120)); scene.add(fx.mesh); fx.motes({ n: 46, box: [[-1.2, 0.8, -1], [1.2, 2.6, 1.6]], size: 0.008, a: 0.9, up: 0.03 });
  const stalk = new THREE.Group(); { const m = new THREE.MeshStandardMaterial({ color: '#e0b255', roughness: 0.7 }); for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.17, 6), m); s.position.set(0, -0.01 * i, 0); s.rotation.z = Math.PI / 2 + (i - 1) * 0.22; const q = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), m); q.scale.set(0.028, 0.008, 0.008); q.position.set(0.095, (i - 1) * 0.02, 0); q.rotation.z = (i - 1) * 0.22; stalk.add(s, q); } } scene.add(stalk);
  S.update = (t, dur, p) => {
    L.env.tick(t); wheat.tick(t + 3); fx.update(t + 4, cam); const br = 0.006 * Math.sin(t * 2.2); let P; stalk.visible = false;
    if (p.act === 'eat') {
      const up = smooth(p.up ?? 1.2, (p.up ?? 1.2) + 1.0, t), trn = smooth((p.up ?? 1.2) + 0.75, (p.up ?? 1.2) + 1.75, t), pk = Math.max(0, Math.sin(t * 5.2)) * (1 - up), ch = Math.abs(Math.sin(t * 8.5)) * 0.32 * (0.35 + 0.65 * up) * (1 - smooth(dur - 0.9, dur - 0.6, t));
      P = pose('stand', 0, { nk: 1 - up, H: [lerp(0.12, 0.0, up), lerp(0.98 - 0.08 * pk, 1.72 + br, up), lerp(0.86, 0.58, up)], pitch: lerp(0.95, 0.03, up), yaw: lerp(0.15, -1.02, trn), roll: 0.1 * trn, beak: lerp(0.5 * pk + 0.15, ch, up), blink: pulse(t, dur - 0.62, 0.42), lean: 0.12 * (1 - up) }); E.g.rotation.y = 1.05; E.set(P);
      stalk.visible = up > 0.03; E.g.updateMatrixWorld(true); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(P.pitch, P.yaw, P.roll, 'YXZ')); stalk.position.copy(V(0, 0.004, 0.155).applyQuaternion(q).add(E.head)).applyMatrix4(E.g.matrixWorld); stalk.quaternion.copy(E.g.quaternion).multiply(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.1 * Math.sin(t * 9)))); wheat.part([[0.75, 0.42, 0.5, 0.35 * (1 - up)]]);
      const k = smooth(0.2, 2.6, t); cam.fov = 25; const fc = V(lerp(0.62, 0.52, k), lerp(1.18, 1.6, k), 0.3); cam.position.set(lerp(0.5, 0.6, k), lerp(1.3, 1.68, k), lerp(3.6, 2.75, k)); cam.lookAt(lerp(0.4, 0.45, k), lerp(1.12, 1.55, k), 0.2); S.look.focus = cam.position.distanceTo(fc); S.look.aperture = 0.32; return;
    }
    const fin = p.act === 'final', bl = p.blink ?? 1.2, ti = p.tilt ?? 2.0, rise = fin ? 1 : smooth(-0.1, 0.62, t), til = smooth(ti, ti + 0.7, t), til2 = smooth(ti + 1.2, ti + 1.8, t) * (p.back ?? 0);
    P = pose('stand', 0, { H: [0.012 * Math.sin(t * 0.9), lerp(1.34, 1.79, rise) + br, 0.5], nk: 0.25 * (1 - rise), pitch: lerp(0.45, 0.04, rise), roll: (fin ? -0.36 : 0.42) * til * (1 - til2), yaw: 0.05 * Math.sin(t * 0.7) * (1 - til), blink: Math.max(pulse(t, bl, fin ? 0.34 : 0.62), p.blink2 ? pulse(t, p.blink2, 0.3) : 0), puff: 0.15 }); E.set(P); E.g.rotation.y = 0.02; const k = t / dur;
    cam.fov = 24; cam.position.set(0.06, 1.79, lerp(2.15, 1.88, k)); cam.lookAt(0, lerp(1.7, 1.71, k), 0.5); S.look.focus = cam.position.distanceTo(V(0, 1.8, 0.6)); S.look.aperture = 0.3; S.look.exposure = fin ? 1.35 : 1.2; S.look.sat = fin ? 0.78 : 0.92;
  }; return S;
}

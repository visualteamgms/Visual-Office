import * as THREE from 'three';
import { openSea } from '../engine/atmos.js';
import { avenger, mariner, airliner } from '../engine/aircraft.js';
import { coaster, container } from '../engine/vessels.js';
import { swellAt } from '../engine/water.js';
import { Puffs } from '../engine/fx.js';
import { mesh, V } from '../engine/kit.js';
import { lerp, smooth, clamp, easeInOut, easeOut, wob, rng } from '../engine/noise.js';

const CODES = ['FT-28', 'FT-36', 'FT-3', 'FT-81', 'FT-117'], SLOT = [[0, 0, 0], [12, 3.2, -14], [-12, -2.4, -15], [-24, -5, -31], [24, 6.4, -29]];
const squadron = (scene) => CODES.map((c, i) => { const p = avenger({ code: c }); p.userData.slot = SLOT[i]; scene.add(p); return p; });
/** relaxed formation keeping: small, slow, individual drift */
const keep = (ps, t, base, bank = 0, yaw = 0, k = 1, spread = 1) => ps.forEach((p, i) => { const s = p.userData.slot, c = Math.cos(yaw), q = Math.sin(yaw), x = s[0] * spread + 0.7 * wob(t * 0.32, i) * (i ? 1 : 0.4), y = s[1] + 0.55 * wob(t * 0.27, i + 4) - Math.sin(bank) * s[0] * 0.35, z = s[2] * spread + 0.8 * wob(t * 0.22, i + 8); p.position.set(base[0] + x * c + z * q, base[1] + y, base[2] - x * q + z * c); p.rotation.set(0.014 * wob(t * 0.3, i + 2), yaw, bank + 0.035 * wob(t * 0.35, i + 1), 'YXZ'); p.userData.fly(t + i, k); });
const glare = (c, s) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c) }, k: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;uniform vec3 c;uniform float k;void main(){float r=length(u);if(r>1.)discard;gl_FragColor=vec4(c*k*(pow(1.-r,3.)*.9+smoothstep(.16,.05,r)*2.6),1.);}' }); const q = new THREE.Mesh(new THREE.PlaneGeometry(s, s), m); q.frustumCulled = false; return q; };

const ACTS = {
  /** moonlit descent; a lone aircraft crosses the clouds and slips into mist */
  descend(W, S, cam) {
    const p = avenger({ code: '' }); W.scene.add(p); const R = rng(4); for (let i = 0; i < 9; i++) W.clouds.heap(-420 + i * 105 + R.range(-20, 20), 118 + R.range(-14, 26), -620 - R.range(0, 160), R.range(30, 52), i, { tall: 0.5 }); for (let i = 0; i < 26; i++) W.clouds.add(R.range(-260, 260), R.range(8, 30), R.range(-520, -140), R.range(40, 80), { a: 0.12, wide: 2.4 }); for (let i = 0; i < 12; i++) W.clouds.add(-70 - i * 12, 72 + R.range(-9, 9), -196 + R.range(-10, 18), R.range(16, 30), { a: 0.5, wide: 1.6 }); for (let i = 0; i < 5; i++) W.clouds.add(R.range(-60, 60), 128 + i * 9, 40 - i * 34, R.range(26, 40), { a: 0.34, wide: 1.9 });
    return (t) => { const u = t / 8.6, y = lerp(168, 24, smooth(-0.35, 1.12, u)); cam.fov = 46; cam.position.set(8 - 7 * u, y, 90 - 70 * u); cam.lookAt(-22 + 10 * u, lerp(84, 34, smooth(-0.3, 1.1, u)), -230); const a = t - 4.4; p.position.set(-8 - a * 23, 74 + a * 0.8, -165 - a * 4); p.rotation.set(0.03, -Math.PI / 2 + 0.17, 0.07 + 0.03 * Math.sin(t), 'YXZ'); p.userData.fly(t, 1); W.follow(0, 60, -60); S.look.exposure = 1.18; S.look.bloom = 0.7; };
  },
  /** five Avengers alongside */
  formation(W, S, cam) {
    const ps = squadron(W.scene), R = rng(9); ps.forEach((p, i) => (p.userData.slot = [-i * 12.5, i * 2.5, -i * 9])); for (let i = 0; i < 26; i++) { const a = R.range(0, 6.28), r = R.range(320, 1100); W.clouds.heap(Math.sin(a) * r, 95 + R.range(-30, 60), 200 + Math.cos(a) * r, R.range(34, 78), i, { n: 12 }); }
    return (t, d) => { const u = t / d, z = t * 34, y = 130; keep(ps, t, [0, y, z], 0.02 * Math.sin(t * 0.5), 0, 1, 1); const e = easeInOut(clamp(u)); cam.fov = 48; cam.position.set(lerp(20, 26, e), y + lerp(5.5, 8.5, e), z + lerp(33, 25, e)); cam.lookAt(lerp(-7, -10, e), y + 1.3, z - 11); W.follow(0, y, z - 10); S.look.exposure = 1.3; };
  },
  /** the formation changes heading under building cloud */
  turn(W, S, cam) {
    const ps = squadron(W.scene), R = rng(3); ps.forEach((p, i) => (p.userData.slot = [20 - i * 10, i * 2.8, -i * 6])); for (let i = 0; i < 16; i++) W.clouds.heap(R.range(-520, 520), R.range(120, 250), R.range(380, 900), R.range(60, 120), i, { tall: 1.1, tint: -0.25 }); for (let i = 0; i < 18; i++) W.clouds.add(R.range(-130, 130), R.range(105, 165), R.range(60, 330), R.range(18, 36), { a: 0.35, wide: 1.8 });
    return (t, d) => { const u = t / d, k = smooth(0.05, 0.95, u), yaw = -0.5 * k, z = t * 24, y = 128; keep(ps, t, [-15 * k * k, y, z], 0.5 * Math.sin(Math.PI * clamp(k * 0.9 + 0.05)), yaw, 1, 1); const m = V(); ps.forEach((p) => m.addScaledVector(p.position, 0.2)); cam.fov = 50; cam.position.set(m.x + 14 - 10 * u, m.y + 21 - 3 * u, m.z - 98 + 6 * u); cam.lookAt(m.x, m.y + 5, m.z); W.follow(0, y, z); S.look.exposure = 1.75 - 0.3 * u; S.look.sat = 0.86; };
  },
  /** they dwindle into distant cloud; afterwards only the sea is left */
  vanish(W, S, cam) {
    const ps = squadron(W.scene), R = rng(21); for (let i = 0; i < 20; i++) W.clouds.heap(-520 + i * 55, R.range(66, 104), 640 + R.range(-50, 140), R.range(54, 100), i, { tall: 1.0 }); for (let i = 0; i < 26; i++) W.clouds.add(R.range(-90, 90), R.range(78, 128), R.range(330, 560), R.range(24, 46), { a: 0.42, wide: 1.7 });
    return (t, d, p) => { const L = p.gone ?? 4.6, a = t + (p.lead ?? 0), z = 118 + a * 74 + a * a * 6, y = 82 + a * 3.2; keep(ps, a, [0, y, z], 0.02, 0.0, 1, 0.92); ps.forEach((q) => (q.visible = a < L)); cam.fov = 42; const u = t / d; cam.position.set(6 - 5 * u, 74 - 6 * u + (p.sink ?? 0) * -smooth(0, 1, u), t * 5); cam.lookAt(0, lerp(88, 78, u), 400 + t * 5); W.follow(0, y, z); S.look.exposure = lerp(1.0, 0.72, smooth(0.2, 1, u)) * (p.exposure ?? 1); S.look.sat = 0.8; };
  },
  /** nothing but water, light going */
  empty(W, S, cam) { const R = rng(5); for (let i = 0; i < 14; i++) W.clouds.heap(-700 + i * 110, R.range(70, 120), 900 + R.range(0, 200), R.range(60, 110), i, { tall: 0.8 }); for (let i = 0; i < 22; i++) W.clouds.add(R.range(-300, 300), R.range(6, 20), R.range(240, 700), R.range(40, 80), { a: 0.16, wide: 2.6 }); return (t, d) => { const u = t / d; cam.fov = 42; cam.position.set(2 * u, 11 + 5 * u, -6 + t * 2.4); cam.lookAt(0, 15 + 2 * u, 120); S.look.exposure = 0.92 - 0.1 * u; S.look.sat = 0.82; }; },
  /** PBM Mariner heads out into the last light */
  mariner(W, S, cam) {
    const m = mariner(); W.scene.add(m); const R = rng(8); for (let i = 0; i < 15; i++) W.clouds.heap(-640 + i * 95, R.range(95, 170), 760 + R.range(0, 260), R.range(50, 105), i, { tall: 0.6 }); for (let i = 0; i < 8; i++) W.clouds.heap(R.range(-260, 260), R.range(150, 190), R.range(150, 520), R.range(22, 38), i + 40, { tall: 0.4 });
    return (t, d, p) => { const u = t / d, z = t * 30 + 6 * t * t * 0.5, y = 60 + t * 2.4; m.position.set(wob(t * 0.2, 1) * 1.2, y, z); m.rotation.set(-0.06, 0.05, 0.045 * Math.sin(t * 0.7), 'YXZ'); m.userData.fly(t, 1); cam.fov = 44; cam.position.set(lerp(25, 9, easeInOut(u)), y + lerp(5, 6, u) - t * 1.1, t * 24 - 60 + 6 * u); cam.lookAt(lerp(1.5, 0.5, u), y + lerp(0, 3, u), z + 8); W.follow(0, y, z); S.look.exposure = 1.25 * (1 - 0.86 * smooth(p.dark ?? d - 1.4, d, t)); };
  },
  /** legend: something glows inside the clouds */
  cloudglow(W, S, cam) {
    const R = rng(15); for (let i = 0; i < 18; i++) W.clouds.heap(R.range(-300, 300), R.range(105, 235), R.range(260, 560), R.range(46, 84), i, { tall: 1 }); const g = W.clouds.mat.uniforms.glowP.value; W.clouds.mat.uniforms.glowC.value.set('#7fd0f0'); W.clouds.mat.uniforms.L.value.set('#46587c'); W.clouds.mat.uniforms.D.value.set('#1b2742'); const h = glare('#a8ecff', 130); h.renderOrder = -1; W.scene.add(h); const orb = mesh(new THREE.SphereGeometry(5.5, 40, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color('#d6f8ff').multiplyScalar(4) }), W.scene); orb.castShadow = false;
    return (t, d) => { const u = t / d; g.set(lerp(-26, 24, u), 172 + 5 * Math.sin(t * 1.4), 250, 1.5 + 0.2 * Math.sin(t * 2.6)); h.position.set(g.x, g.y, 251); orb.position.set(g.x, g.y, 250); orb.scale.set(1.5, 0.75, 1); cam.fov = 48; cam.position.set(-4 + 8 * u, 96 + 6 * u, t * 7); cam.lookAt(6 * u, 134, 300); S.look.exposure = 1.0; S.look.bloom = 0.8; };
  },
  /** legend: a light above the sea */
  light(W, S, cam) {
    const G = new THREE.Group(); W.scene.add(G); const core = mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color('#bff4ff').multiplyScalar(5) }), G); core.scale.set(5.6, 1.5, 5.6); core.castShadow = false; for (let i = 0; i < 2; i++) { const r = mesh(new THREE.TorusGeometry(8 + i * 3.2, 0.1 - i * 0.03, 8, 90).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#8fe6ff').multiplyScalar(2.6 - i) }), G); r.castShadow = false; } const h = glare('#5fc6e8', 64); G.add(h); const P = new THREE.PointLight('#9feaff', 9000, 240, 1.7); P.position.y = -4; G.add(P);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 15, 1, 40, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u;varying vec3 n,e;void main(){u=uv;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;varying vec3 n,e;uniform float t;void main(){float f=pow(abs(dot(n,e)),1.6);gl_FragColor=vec4(vec3(.32,.75,.95)*f*u.y*u.y*(.34+.05*sin(u.y*40.-t*3.)),1.);}' })); G.add(beam); beam.scale.y = 40; beam.position.y = -21; const R = rng(2); for (let i = 0; i < 8; i++) W.clouds.heap(-380 + i * 110, R.range(90, 140), 540, R.range(40, 70), i, { tall: 0.6 }); for (let i = 0; i < 12; i++) W.clouds.add(R.range(-120, 120), R.range(4, 14), R.range(90, 260), R.range(22, 40), { a: 0.2, wide: 2.2 }); W.clouds.mat.uniforms.glowC.value.set('#5fc8ee');
    return (t, d) => { const u = t / d; G.position.set(Math.sin(t * 0.7) * 3, 41 + Math.sin(t * 1.3) * 1.2, 150); G.rotation.y = t * 0.5; beam.material.uniforms.t.value = t; W.clouds.mat.uniforms.glowP.value.set(G.position.x, 41, 150, 0.9); cam.fov = 40; cam.position.set(-7 + 9 * u, 15 + 2 * u, 8 + t * 6); cam.lookAt(0, 28, 150); S.look.exposure = 1.05; };
  },
  /** small coaster labouring through a tropical storm */
  storm(W, S, cam) {
    const s = coaster(); W.scene.add(s); const R = rng(6); for (let i = 0; i < 30; i++) W.clouds.add(R.range(-240, 240), R.range(52, 96), R.range(60, 330), R.range(36, 70), { a: 0.75, wide: 1.7 }); const N = 1500, rain = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 1.5, 0.012), new THREE.MeshBasicMaterial({ color: '#b9ccd6', transparent: true, opacity: 0.26, depthWrite: false, fog: false }), N), d0 = Array.from({ length: N }, () => [R.range(-16, 16), R(), R.range(4, 44), R.range(0.85, 1.2)]), m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.22)), one = V(1, 1, 1); rain.frustumCulled = false; rain.castShadow = false; W.scene.add(rain); const fx = new Puffs(260); W.scene.add(fx.mesh); fx.mat.uniforms.sunC.value.set('#aebfc6'); fx.mat.uniforms.amb.value.set('#8d9ea6'); for (let k = 0; k < 8; k++) for (let i = 0; i < 14; i++) fx.puff({ o: [R.range(-4.5, 4.5), 2.6, 61 - 17 + 0], v: [R.range(-6, 6), R.range(4, 10), R.range(-5, 1)], t: k * 1.55 + 0.35 + R() * 0.3, life: R.range(0.8, 1.6), s0: 0.6, s1: R.range(1.6, 3), col: '#e9f2f4', a: 0.55, drag: 0.8, g: 9, rise: 0 }); const A = 3.4;
    return (t, d) => { const u = t / d, z = 62, h = (a, b) => swellAt(a, b, t, A); const hf = h(0, z - 14), hb = h(0, z + 14); s.position.set(0, (hf + hb) / 2 + 0.4, z); s.rotation.set(clamp((hf - hb) / -28, -0.3, 0.3) , Math.PI + 0.42, clamp((h(-4, z) - h(4, z)) / 9, -0.24, 0.24) + 0.07 * Math.sin(t * 1.1), 'YXZ'); for (let i = 0; i < N; i++) { const r = d0[i], y = 30 - ((r[1] * 34 + t * 27 * r[3]) % 34); m.compose(V(cam.position.x + r[0] - y * 0.22, y - 1, cam.position.z + r[2]), q, one); rain.setMatrixAt(i, m); } rain.instanceMatrix.needsUpdate = true; fx.update(t, cam); cam.fov = 40; cam.position.set(-15 + 5 * u, 8.5 + 0.55 * h(-10, 6) * 0.6, 4 + 5 * u); cam.lookAt(0, 6.5, z); const f = Math.max(0, 1 - Math.abs(t - 1.25) * 3.2) * (0.6 + 0.4 * Math.sin(t * 50)); S.look.exposure = 1.45 + f * 0.7; S.look.sat = 0.75; };
  },
  /** modern traffic passing safely */
  modern(W, S, cam) {
    const a = airliner(), c = container(); W.scene.add(a, c); const R = rng(14); for (let i = 0; i < 22; i++) { const q = R.range(-1.2, 1.2), r = R.range(700, 1700); W.clouds.heap(Math.sin(q) * r, R.range(150, 260), Math.cos(q) * r, R.range(50, 100), i, { n: 11, tall: 0.6 }); } const fx = new Puffs(300); W.scene.add(fx.mesh);
    return (t, d) => { const u = t / d; c.position.set(-34 + t * 1.2, 1.2, 330 - t * 7); c.rotation.set(0, 2.72, 0.006 * Math.sin(t)); a.position.set(26 - t * 13, 116 + t * 1.6, 118 + t * 22); a.rotation.set(-0.07, -0.54, 0.09, 'YXZ'); cam.fov = 47; cam.position.set(2 + 4 * u, 66 - 5 * u, 0); cam.lookAt(-2, 84, 180); W.follow(0, 90, 170); S.look.exposure = 1.02; };
  },
  /** remembrance: five distant silhouettes dissolving into light */
  memory(W, S, cam) {
    const ps = squadron(W.scene), R = rng(31); for (let i = 0; i < 16; i++) W.clouds.heap(R.range(-420, 420), R.range(90, 190), R.range(420, 760), R.range(50, 95), i, { tall: 0.7 }); for (let i = 0; i < 30; i++) W.clouds.add(R.range(-80, 80), R.range(110, 160), 135 + i * 7, R.range(14, 30), { a: 0.05 + i * 0.014, wide: 1.8, tint: 0.3 });
    return (t, d) => { const u = t / d, z = 136 + t * 17; keep(ps, t, [0, 128, z], 0.015, 0, 1, 0.86); cam.fov = 40; cam.position.set(-3 + 3 * u, 119 + u, t * 5); cam.lookAt(0, 129, 200); W.follow(0, 128, z); S.look.exposure = 1.06; S.look.sat = 0.84; };
  },
  /** sunrise over the endless Atlantic; the camera lifts away */
  sunrise(W, S, cam) { const R = rng(12); for (let i = 0; i < 24; i++) { const q = R.range(-1.1, 1.1), r = R.range(420, 1500); W.clouds.heap(Math.sin(q) * r, 128 + r * 0.05 + R.range(-20, 50), Math.cos(q) * r, R.range(30, 80), i, { n: 12, tall: 0.55 }); } for (let i = 0; i < 16; i++) W.clouds.add(R.range(-260, 260), R.range(6, 26), R.range(160, 620), R.range(40, 80), { a: 0.12, wide: 2.6, tint: 0.2 }); return (t, d) => { const u = clamp(t / d), e = smooth(-0.1, 1.05, u); cam.fov = 48; cam.position.set(-6 + 10 * u, lerp(17, 92, e * e), lerp(60, -70, e)); cam.lookAt(0, lerp(38, 84, e), 300); S.look.exposure = 1.02; }; },
};
const WORLD = {
  descend: { sky: 'moonlit', sun: [-26, 27, -200], amp: 1.5, foam: 0.35, fade: 900 }, formation: { sky: 'tropic', sun: [80, 42, 90], amp: 1.3, foam: 0.3, area: 46 }, turn: { sky: 'brooding', sun: [-120, 30, 90], amp: 1.8, area: 46 }, vanish: { sky: 'brooding', sun: [18, 26, 200], amp: 1.6, area: 46 }, empty: { sky: 'brooding', sun: [40, 18, 220], amp: 1.5 }, mariner: { sky: 'evening', sun: [-44, 17, 200], amp: 1.3, area: 44 }, cloudglow: { sky: 'moonlit', sun: [140, 120, -60], amp: 1.3 }, light: { sky: 'moonlit', sun: [140, 90, -120], amp: 1.1, foam: 0.3 }, storm: { sky: 'tempest', sun: [50, 60, 40], amp: 3.4, foam: 1.5, fade: 420, area: 34 }, modern: { sky: 'tropic', sun: [-90, 60, -30], amp: 1.1, area: 120, map: 2048 }, memory: { sky: 'firstlight', sun: [6, 24, 200], amp: 1.2, area: 44 }, sunrise: { sky: 'firstlight', sun: [22, 17, 200], amp: 1.3 },
};
/** Everything that happens above the open ocean. build: {act} */
export function build(renderer, { act = 'formation' } = {}) {
  const W = openSea(renderer, WORLD[act]), cam = new THREE.PerspectiveCamera(45, 0.5625, 0.5, 9000), S = { scene: W.scene, camera: cam, look: { ao: 0.7, vignette: 0.55 }, sunDir: W.sunDir }, f = ACTS[act](W, S, cam);
  S.update = (t, dur, p) => { const T = p.loop ? t - dur : t; f(T, dur, p); cam.updateMatrixWorld(); W.tick(T + 20, cam); }; return S;
}

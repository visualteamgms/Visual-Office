import * as THREE from 'three';
import { mat, M } from '../engine/materials.js';
import { Batch, mesh, rbox, lathe, V, canvasTex, dialTex, clockHands, blast, animateDebris } from '../engine/kit.js';
import { indoor } from '../engine/sky.js';
import { Puffs, shaft } from '../engine/fx.js';
import { warship } from '../engine/ships.js';
import { keyLight, glow, bookshelf } from '../engine/room.js';
import { lerp, easeInOut, smooth, wob } from '../engine/noise.js';

const board = (lines) => mat('#ffffff', { cacheKey: 'board', kind: 'plain', rough: 0.9, map: canvasTex(1400, 800, (g, w, h) => {
  g.fillStyle = '#23302a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(225,232,220,${0.015 + (i % 5) * 0.006})`; g.lineWidth = 30 + (i % 7) * 12; g.beginPath(); const y = (i * 97) % h; g.moveTo((i * 211) % w, y); g.quadraticCurveTo(w / 2, y + 60, (i * 131) % w, y + 30); g.stroke(); }
  g.fillStyle = g.strokeStyle = 'rgba(238,236,222,.88)'; g.textAlign = 'center'; g.font = 'italic 118px "IM Fell English"'; g.fillText(lines[0] ?? '', w / 2, 270); g.lineWidth = 5; g.beginPath(); g.moveTo(w * 0.24, 300); g.lineTo(w * 0.76, 296); g.stroke(); g.font = 'italic 82px "IM Fell English"'; lines.slice(1).forEach((l, i) => g.fillText(l, w / 2, 410 + i * 112));
  g.lineWidth = 6; g.beginPath(); g.moveTo(230, 660); g.lineTo(520, 660); g.lineTo(560, 610); g.lineTo(200, 610); g.closePath(); g.moveTo(330, 610); g.lineTo(330, 540); g.lineTo(365, 540); g.lineTo(365, 610); g.moveTo(430, 610); g.lineTo(430, 520); g.moveTo(870, 660); g.lineTo(870, 560); for (let i = 0; i < 6; i++) { g.lineTo(890 + i * 50, 560); g.lineTo(890 + i * 50, 540); g.lineTo(915 + i * 50, 540); g.lineTo(915 + i * 50, 560); } g.lineTo(1170, 660); g.stroke(); g.setLineDash([12, 16]); g.beginPath(); g.moveTo(570, 600); g.quadraticCurveTo(720, 470, 865, 590); g.stroke();
}) });
const tins = new Map(); /** procedural micro-detail is metre-scaled, so tin toys get plain painted metal instead */
const tin = (m) => { if (!tins.has(m)) tins.set(m, new THREE.MeshStandardMaterial({ color: m.color, map: m.map, vertexColors: m.vertexColors, side: m.side, roughness: 0.38, metalness: 0.25 })); return tins.get(m); };
/** Victorian schoolroom. view: clock (hands racing) | desk (tin fleet shells a block palace) */
export function build(renderer, { view = 'clock', from = 9, hours = 1, lines = ['History', 'Lesson One'], hitAt = [0.9, 1.7] } = {}) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0d0a08'); const cam = new THREE.PerspectiveCamera(40, 0.5625, 0.03, 60), S = { scene, camera: cam, look: { ao: 0.35 }, sunDir: V(-6, 5, 2.5) };
  indoor(scene, renderer, { ambient: 0.75, cool: '#a9c4d4' }); keyLight(scene, { from: [-7, 6.2, 2.8], to: [0.2, 1.4, -1.2], i: 5.5, half: 4.6, map: 3072 }); glow(scene, 2.4, 2.6, 0.8, '#ffb070', 5, 8);
  const b = new Batch(), wall = mat('#8d9a86', { kind: 'plaster', rough: 0.92, bump: 0.02, scale: 1.2 }), T = M.teakV(), Th = M.teak(), Z = -3;
  b.box(wall, 9, 5, 0.2, 0, 2.5, Z - 0.1); b.put('rbox', T, 9, 1.15, 0.06, 0, 0.58, Z + 0.03); for (let i = -14; i <= 14; i++) b.put('rbox', T, 0.27, 1.05, 0.05, i * 0.3, 0.58, Z + 0.06); b.put('rbox', Th, 9, 0.09, 0.12, 0, 1.19, Z + 0.07);
  for (let i = -16; i < 16; i++) b.put('rbox', M.teakV(), 0.24, 0.05, 10, i * 0.25, -0.025, 1, 0, i % 3 ? '#fff' : '#e6d6c4'); b.box(wall, 0.2, 5, 1.2, 3.6, 2.5, -2.5); b.box(wall, 0.2, 5, 8, 3.6, 2.5, 2);
  b.put('rbox', T, 2.5, 0.09, 0.09, 0, 2.62, Z + 0.06); b.put('rbox', T, 2.5, 0.09, 0.2, 0, 1.28, Z + 0.1); for (const s of [-1, 1]) b.put('rbox', T, 0.09, 1.4, 0.09, s * 1.22, 1.95, Z + 0.06); for (let i = 0; i < 3; i++) b.put('rbox', mat('#efeadb', { rough: 0.95 }), 0.08, 0.016, 0.016, -0.5 + i * 0.3, 1.335, Z + 0.14, i);
  mesh(new THREE.PlaneGeometry(2.38, 1.28), board(lines), scene, 0, 1.95, Z + 0.04); bookshelf(b, 2.6, 0, Z + 0.25, 1.4, 2.5, 0, 4); bookshelf(b, -2.7, 0, Z + 0.25, 1.4, 2.5, 0, 7);
  // regulator clock
  const C = new THREE.Group(); C.position.set(0, 3.42, Z + 0.1); scene.add(C); mesh(new THREE.TorusGeometry(0.47, 0.065, 18, 72), M.teak(true), C, 0, 0, 0.05); mesh(new THREE.TorusGeometry(0.41, 0.016, 12, 72), M.brass(true), C, 0, 0, 0.09); mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.1, 64).rotateX(Math.PI / 2), M.teak(true), C); mesh(new THREE.CircleGeometry(0.41, 64), mat('#fff', { cacheKey: 'dial', map: dialTex({ name: '' }), rough: 0.6 }), C, 0, 0, 0.056); const H = clockHands(mat('#17120e', { rough: 0.35, metal: 0.5, local: true }), 0.41); H.position.z = 0.055; C.add(H);
  mesh(rbox(0.34, 0.62, 0.1, 0.02), M.teakV(true), C, 0, -0.72, 0); mesh(rbox(0.2, 0.46, 0.02, 0.01), mat('#1a100a', { rough: 0.3, local: true }), C, 0, -0.7, 0.05); const pend = new THREE.Group(); pend.position.set(0, -0.42, 0.075); C.add(pend); mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.4, 8), M.brass(true), pend, 0, -0.2, 0); mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.014, 30).rotateX(Math.PI / 2), M.brass(true), pend, 0, -0.42, 0);
  for (const [x, z] of [[-1.15, 0.2], [1.15, 0.2], [0, 1.7], [-1.15, 1.9], [1.3, 1.9]]) { if (view === 'desk' && x === 0) continue; b.put('rbox', Th, 1, 0.045, 0.56, x, 0.78, z, 0, undefined, undefined, 0.1); for (const s of [-1, 1]) b.put('rbox', M.iron(), 0.04, 0.76, 0.4, x + s * 0.44, 0.38, z); b.put('rbox', Th, 0.9, 0.035, 0.26, x, 0.46, z + 0.55); b.put('cyl', M.dark(), 0.03, 0.05, 0.03, x + 0.35, 0.84, z - 0.18); b.put('rbox', mat('#d9cba6', { rough: 0.9 }), 0.24, 0.02, 0.32, x - 0.12, 0.812, z, 0.2, undefined, undefined, 0.1); }
  const sh = shaft(1.3, 1.6, 6.4, { a: 0.085 }); sh.position.set(-1.5, 2.8, -0.9); sh.rotation.set(0.1, 0.2, -0.98); scene.add(sh);
  const fx = new Puffs(500); scene.add(fx.mesh); fx.motes({ n: 90, box: [[-2, 0.4, -2.8], [2, 3.8, 2]], size: 0.009, a: 1.3 }); fx.mat.uniforms.sunC.value.set('#ffdcae').multiplyScalar(1.6); fx.mat.uniforms.amb.value.set('#8fa0a6');
  let ships = [], toy;
  if (view === 'desk') {
    const y = 1.0, d = new THREE.Group(); d.position.set(0, y, 0.5); scene.add(d); b.put('rbox', Th, 2.3, 0.07, 1.25, 0, y - 0.035, 0.5); for (const s of [-1, 1]) b.put('rbox', T, 0.09, y, 0.9, s * 1.05, y / 2, 0.5);
    mesh(new THREE.PlaneGeometry(1.35, 0.95).rotateX(-Math.PI / 2), mat('#fff', { cacheKey: 'toymap', rough: 0.95, map: canvasTex(900, 640, (g, w, h) => { g.fillStyle = '#dcc99c'; g.fillRect(0, 0, w, h); g.fillStyle = '#86aaa3'; g.beginPath(); g.moveTo(0, h * 0.36); g.bezierCurveTo(w * 0.3, h * 0.3, w * 0.6, h * 0.44, w, h * 0.34); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.strokeStyle = '#5a4022'; g.lineWidth = 3; g.stroke(); g.strokeStyle = 'rgba(60,80,80,.4)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(0, h * 0.5 + i * 38); g.lineTo(w, h * 0.48 + i * 38); g.stroke(); } }) }), d, 0, 0.003, 0).rotation.y = -0.08;
    ships = [[-0.12, 0.26, 0.5], [0.34, 0.16, 0.36], [-0.44, 0.14, 0.32]].map(([x, z, L], i) => { const s = warship({ length: L, seed: i }); s.position.set(x, 0.005, z); s.rotation.y = -0.12 + i * 0.14; d.add(s); s.traverse((q) => { if (q.isMesh) q.material = tin(q.material); }); return s; });
    toy = new Batch(); const cols = ['#e9dcc0', '#d9c39a', '#b8574a', '#8fa79a']; const bx = 0.052; for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) if (j < 3 || i < 2 || i > 6 || (j === 3 && i % 2)) toy.put('rbox', mat('#ffffff', { kind: 'wood', rough: 0.6, local: true }), bx * 0.97, bx * 0.95, bx, (i - 4) * bx, bx * (j + 0.5), -0.27, 0, cols[(i * 5 + j * 3) % 4], {}); for (const i of [-4, 4]) toy.put('cone', mat('#a5402f', { kind: 'wood', local: true }), 0.034, 0.06, 0.034, i * bx, bx * 5.55, -0.27, 0, undefined, {});
    blast(toy, hitAt.map((t, i) => ({ t, p: V(i ? 0.09 : -0.08, 0.08, -0.25), r: 0.13, power: 1.5 })), { floor: 0.026, seed: 5 }); toy.frags.forEach((f) => { if (f.v) { f.floor = 0.026; f.v.multiplyScalar(0.55).clampLength(0, 0.9); f.w.multiplyScalar(2.2); } }); toy.build(d);
    hitAt.forEach((t, i) => { const m = ships[0].muzzle([5, 3][i] ?? 4); for (let k = 0; k < 14; k++) fx.puff({ o: m.toArray(), v: [0, 0.05, -1.3 * (1 - k / 16)], t: t - 0.16, life: 1.4, s0: 0.012, s1: 0.075, col: '#ece5d6', a: 0.7, drag: 5, rise: 0.03, heat: k < 7 ? 1 : 0, heatT: 0.12 }); for (let k = 0; k < 22; k++) { const a = k * 2.4; fx.puff({ o: [i ? 0.09 : -0.08, y + 0.08, 0.26], v: [Math.cos(a) * 0.5, 0.35 + 0.35 * Math.sin(k), Math.sin(a) * 0.45], t, life: 1.5, s0: 0.02, s1: 0.1, col: '#d3c4a4', a: 0.6, drag: 3.6, rise: 0.05, heat: k < 8 ? 0.9 : 0, heatT: 0.16 }); } });
  }
  b.build(scene);
  S.update = (t, dur, P) => {
    const u = t / dur, e = easeInOut(u); sh.userData.tick(t); pend.rotation.z = 0.2 * Math.sin(t * 9); H.setClock(from + hours * (view === 'desk' ? u : Math.pow(u, 1.25)) ); if (toy) animateDebris(toy, t); fx.update(t, cam);
    if (view === 'clock') { cam.fov = 46; cam.position.set(lerp(0.75, 0.12, e), lerp(2.75, 3.22, e), lerp(0.2, -1.05, e)); cam.lookAt(0, lerp(3.2, 3.33, e), Z); cam.rotation.z = lerp(0.07, -0.02, e); S.look.focus = cam.position.distanceTo(C.position); S.look.aperture = 0.5; }
    else { const q = hitAt.reduce((a, h) => a + (t > h ? Math.exp(-(t - h) * 7) : 0), 0); cam.fov = 46; cam.position.set(lerp(0.5, -0.32, e), lerp(1.62, 1.5, e) + wob(t * 15) * q * 0.006, lerp(1.95, 1.75, e)); cam.lookAt(0, lerp(1.22, 1.32, e), 0); S.look.focus = lerp(1.6, 1.5, e); S.look.aperture = 0.55; }
    S.look.exposure = 1.05;
  };
  return S;
}

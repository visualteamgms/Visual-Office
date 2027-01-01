import * as THREE from 'three';
import { GLSL_NOISE } from './noise.js';

export const SKIES = {
  morning: { zenith: '#4f86a6', mid: '#a9c4c4', horizon: '#f3d3a2', sun: '#ffdca8', cloud: '#fff3e0', shade: '#a9a4a6', cover: 0.46, sunI: 3.6, ambI: 0.75, fog: 0.0011 },
  gold: { zenith: '#51697f', mid: '#c79f7b', horizon: '#f8bd76', sun: '#ffbf78', cloud: '#ffdcae', shade: '#8a6d6b', cover: 0.5, sunI: 3.9, ambI: 0.62, fog: 0.0016 },
  storm: { zenith: '#3b4a55', mid: '#7f8785', horizon: '#d3a578', sun: '#ffc48a', cloud: '#c9b9a5', shade: '#4d5054', cover: 0.68, sunI: 3.1, ambI: 0.6, fog: 0.0021 },
};
SKIES.matchday = { zenith: '#3f93cf', mid: '#8cc6e6', horizon: '#e6f0e4', sun: '#fff0cf', cloud: '#ffffff', shade: '#b9c8d6', cover: 0.5, sunI: 3.7, ambI: 0.95, fog: 0.0012 };
export function makeSky(preset, sunDir) {
  const p = SKIES[preset]; const C = (c) => ({ value: new THREE.Color(c) });
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { zenith: C(p.zenith), mid: C(p.mid), horizon: C(p.horizon), sunC: C(p.sun), cloud: C(p.cloud), shade: C(p.shade), cover: { value: p.cover }, stars: { value: p.stars ?? 0 }, moon: { value: p.moon ?? 0 }, streak: { value: p.streak ?? 1 }, sun: { value: sunDir.clone().normalize() }, t: { value: 0 } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 q=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=q.xyww;}',
    fragmentShader: GLSL_NOISE + `varying vec3 d;uniform vec3 zenith,mid,horizon,sunC,cloud,shade,sun;uniform float cover,t,stars,moon,streak;
    void main(){vec3 r=normalize(d);float h=max(r.y,0.);
      vec3 c=mix(horizon,mid,smoothstep(0.,.2,h));c=mix(c,zenith,smoothstep(.12,.75,h));
      float s=max(dot(r,sun),0.);
      if(stars>0.){vec3 g=r*150.,i=floor(g),f=fract(g)-.5;float q=h31(i);vec3 o=vec3(h31(i+7.3),h31(i+3.1),h31(i+9.7))-.5;float tw=.75+.25*sin(t*(1.+q*2.)+q*90.);c+=vec3(.8,.9,1.)*stars*smoothstep(.17,.0,length(f-o*.6))*step(.955,q)*tw*smoothstep(.02,.25,h)*(.3+3.*fract(q*517.));}
      vec3 disc=vec3(0.);if(moon>0.){vec3 a=normalize(cross(vec3(0.,1.,0.),sun)),b=cross(sun,a);vec2 m=vec2(dot(r,a),dot(r,b))/moon;float l=length(m);float k=smoothstep(1.,.93,l)*step(0.,dot(r,sun));disc=k*vec3(1.,.97,.9)*3.2*(.62+.5*smoothstep(.3,.62,fbm2(m*1.7+4.))) ;c=mix(c,vec3(0.),k);}
      vec2 uv=r.xz*vec2(1.,streak)/(h+.13)*.85+vec2(t*.012,t*.004);
      float n=fbm2(uv*1.4+fbm2(uv*2.6)*.7),n2=fbm2(uv*1.4+sun.xz*.16+fbm2(uv*2.6+sun.xz*.16)*.7);
      float a=smoothstep(cover,cover+.24,n)*smoothstep(.0,.13,h);
      vec3 cc=mix(cloud,shade,clamp(.35+(n2-n)*5.+(n-cover)*1.6,0.,1.));cc+=sunC*pow(s,6.)*.35;
      c=mix(c,cc,a*.88);
      c+=disc*(1.-a*.85)+sunC*((moon>0.?0.:pow(s,900.)*14.*(1.-a))+pow(s,40.)*.45+pow(s,7.)*.22);
      gl_FragColor=vec4(c,1.);}`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); dome.frustumCulled = false; dome.renderOrder = -10; dome.userData.sky = true;
  return { dome, preset: p, tick: (t) => (m.uniforms.t.value = t) };
}
/** Adds sky, sun, ambient, fog and image-based light to a scene. `area` = shadow half-extent. */
export function outdoor(scene, renderer, { sky = 'morning', sun = [-60, 38, -80], area = 90, center = [0, 0, 0], map = 4096, fog, ground: gc = '#6f6a58' } = {}) {
  const dir = new THREE.Vector3(...sun), s = makeSky(sky, dir), p = s.preset;
  scene.add(s.dome);
  const L = new THREE.DirectionalLight(p.sun, p.sunI); const c = new THREE.Vector3(...center);
  L.position.copy(c).addScaledVector(dir.normalize(), area * 3); L.target.position.copy(c); scene.add(L, L.target);
  L.castShadow = true; L.shadow.mapSize.set(map, map); Object.assign(L.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 1, far: area * 7 });
  L.shadow.bias = -0.0012; L.shadow.normalBias = area / 260; L.shadow.radius = 2.5;
  scene.fog = new THREE.FogExp2(new THREE.Color(p.horizon).lerp(new THREE.Color(p.mid), 0.45), fog ?? p.fog);
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(makeSky(sky, dir).dome);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: gc })); ground.position.y = -2; es.add(ground);
  scene.environment = pm.fromScene(es, 0.02).texture; scene.environmentIntensity = p.ambI;
  scene.add(new THREE.HemisphereLight(p.mid, '#8a7a62', 0.45));
  return { sun: L, tick: s.tick, preset: p, dir };
}
/** Interior image-based light: a dark room with a few warm/cool windows. */
export function indoor(scene, renderer, { warm = '#ffb66b', cool = '#7fa3bd', level = 1, ambient = 0.35 } = {}) {
  const es = new THREE.Scene(); const add = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: '#2a1f18', side: THREE.BackSide })); es.add(room);
  add(cool, 5 * level, 3, 6, -9, 1, -3); add(cool, 3 * level, 3, 5, 9, 2, 4); add(warm, 7 * level, 2, 2, 5, 4, 8); add(warm, 3 * level, 6, 2, -3, 5.5, 5);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(es, 0.03).texture; scene.environmentIntensity = ambient;
}

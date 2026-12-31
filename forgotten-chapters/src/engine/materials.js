import * as THREE from 'three';
import { GLSL_NOISE } from './noise.js';

/** PBR material with procedural surface detail (grain, stains, bump), so nothing reads as flat CG plastic.
 * kind: plain | plaster | wood | stone | fabric | metal | leather. `local` keeps detail attached to moving objects. */
const KINDS = {
  plain: 'h=fbm3(p*6.); a=mix(.94,1.05,h);',
  plaster: 'float st=fbm3(p*vec3(.55,.16,.55)); float g=fbm3(p*3.2); h=g*.7+fbm3(p*17.)*.3; a=mix(.74,1.08,smoothstep(.22,.72,st))*mix(.92,1.05,g); tint=mix(vec3(.86,.78,.66),vec3(1.),smoothstep(.2,.55,st));',
  wood: 'vec3 q=p*vec3(3.,38.,38.); float g=vn3(q+vn3(p*3.)*4.)*.6+vn3(q*vec3(2.,3.,3.))*.4; h=g; a=mix(.62,1.18,g)*mix(.85,1.1,vn3(p*2.));',
  woodv: 'vec3 q=p*vec3(38.,3.,38.); float g=vn3(q+vn3(p*3.)*4.)*.6+vn3(q*vec3(3.,2.,3.))*.4; h=g; a=mix(.62,1.18,g)*mix(.85,1.1,vn3(p*2.));',
  stone: 'float g=fbm3(p*2.4); h=g*.6+fbm3(p*13.)*.4; a=mix(.68,1.15,g);',
  fabric: 'h=fbm3(p*9.)*.75+vn3(p*60.)*.25; a=mix(.86,1.08,fbm3(p*7.));',
  metal: 'float g=fbm3(p*5.); h=fbm3(p*26.)*.5+g*.5; a=mix(.78,1.1,g); rr=mix(.75,1.35,vn3(p*11.));',
  leather: 'h=vn3(p*70.)*.6+fbm3(p*8.)*.4; a=mix(.7,1.12,fbm3(p*6.));',
};
const cache = new Map();
export function mat(color, o = {}) {
  const { kind = 'plain', rough = 0.7, metal = 0, bump = 0.012, scale = 1, local = false, emissive, ei = 1, side, map, opacity, vertexColors, flat, env = 1, cacheKey } = o;
  const key = cacheKey ?? (map ? null : JSON.stringify([color, kind, rough, metal, bump, scale, local, emissive, ei, side, opacity, vertexColors, flat, env]));
  if (key && cache.has(key)) return cache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map: map ?? null, side: side ?? THREE.FrontSide, vertexColors: !!vertexColors, flatShading: !!flat, envMapIntensity: env });
  if (emissive !== undefined) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = ei; }
  if (opacity !== undefined) { m.transparent = true; m.opacity = opacity; }
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 dp_=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      ${local ? 'vec3 sc_=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); dp_=vec4(transformed*sc_+float(gl_InstanceID)*3.7,1.);' : 'dp_=instanceMatrix*dp_;'}
      #endif
      vDP=${local ? 'dp_.xyz' : '(modelMatrix*dp_).xyz'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vDP;\nfloat dH_; float dR_;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 p=vDP*${scale.toFixed(3)}; float h=.5,a=1.,rr=1.; vec3 tint=vec3(1.); ${KINDS[kind]} dH_=h; dR_=rr; diffuseColor.rgb*=a*tint; }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*dR_*mix(.9,1.12,dH_),.04,1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1)*faceDirection;
        float B=${bump.toFixed(4)}; vec3 g=sign(det)*(dFdx(dH_)*B*r1+dFdy(dH_)*B*r2); normal=normalize(abs(det)*normal-g); }`);
  };
  m.customProgramCacheKey = () => `d:${kind}:${bump}:${scale}:${local}`;
  if (key) cache.set(key, m);
  return m;
}

/** Shared palette: slightly desaturated, warm coral-stone against teal sea. */
export const M = {
  plaster: () => mat('#e9dcc3', { kind: 'plaster', rough: 0.92, bump: 0.05 }),
  plasterDim: () => mat('#cbb594', { kind: 'plaster', rough: 0.95, bump: 0.05 }),
  teak: (l) => mat('#5b351d', { kind: 'wood', rough: 0.62, bump: 0.006, local: l }),
  teakV: (l) => mat('#6a3d20', { kind: 'woodv', rough: 0.55, bump: 0.006, local: l }),
  dark: (l) => mat('#2c1a10', { kind: 'wood', rough: 0.6, bump: 0.006, local: l }),
  gold: (l) => mat('#d79a34', { kind: 'metal', rough: 0.3, metal: 1, bump: 0.002, local: l }),
  brass: (l) => mat('#b98a3e', { kind: 'metal', rough: 0.34, metal: 1, bump: 0.002, local: l }),
  steel: (l) => mat('#5e656b', { kind: 'metal', rough: 0.38, metal: 0.9, bump: 0.002, local: l }),
  iron: (l) => mat('#23262a', { kind: 'metal', rough: 0.5, metal: 0.75, bump: 0.003, local: l }),
  stone: () => mat('#a8987e', { kind: 'stone', rough: 0.9, bump: 0.03 }),
  cloth: (c, l = true) => mat(c, { kind: 'fabric', rough: 0.88, bump: 0.004, local: l, side: THREE.DoubleSide }),
};

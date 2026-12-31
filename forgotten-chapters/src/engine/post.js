import * as THREE from 'three';
import { GLSL_NOISE } from './noise.js';

const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const sm = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
const T = (v = null) => ({ value: v });

/** opaque (MSAA) -> AO -> soft-particle layer -> bloom -> DOF + film grade -> scene transition */
export class Post {
  constructor(canvas, w, h) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(1); r.setSize(w, h, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = false;
    this.w = w; this.h = h; const HF = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const rt = (a, b, o = {}) => new THREE.WebGLRenderTarget(a, b, { depthBuffer: false, ...HF, ...o });
    this.main = rt(w, h, { depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) });
    this.ao = rt(w / 2, h / 2); this.comp = rt(w, h); this.b = [4, 8, 16, 32].map((d) => [rt(w / d, h / d), rt(w / d, h / d)]);
    this.out = [rt(w, h, { type: THREE.UnsignedByteType }), rt(w, h, { type: THREE.UnsignedByteType })];
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.q);
    const res = T(new THREE.Vector2(w, h));
    const DEPTH = 'uniform sampler2D tD;uniform float near,far;uniform vec2 res;float lz(vec2 u){float z=texture2D(tD,u).x;return (near*far)/(far-(far-near)*z);}';
    this.mAO = sm(DEPTH + `uniform vec2 tanF;uniform float rad;varying vec2 v;
      vec3 P(vec2 u){u=(floor(u*res)+.5)/res;float z=lz(u);return vec3((u*2.-1.)*tanF*z,-z);}
      void main(){vec2 v=(floor(v*res)+.25)/res;vec3 p=P(v);if(-p.z>far*.6){gl_FragColor=vec4(1.);return;}vec2 e=1./res;
        vec3 a=P(v+vec2(e.x,0.))-p,b=p-P(v-vec2(e.x,0.)),c=P(v+vec2(0.,e.y))-p,d=p-P(v-vec2(0.,e.y));
        vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
        float an=fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.283;
        float o=0.;float sr=rad/(-p.z)/tanF.y*.5;sr=min(sr,.16);
        for(int i=0;i<14;i++){float f=(float(i)+.5)/14.;float t=an+float(i)*2.39996;vec2 u=v+vec2(cos(t)*tanF.y/tanF.x,sin(t))*sr*sqrt(f)*f;
          vec3 q=P(u)-p;float L=length(q);o+=max(dot(n,q)/(L+1e-4)-.12,0.)*smoothstep(rad*1.6,rad*.2,L);}
        gl_FragColor=vec4(vec3(clamp(1.-o/14.*2.7,0.,1.)),1.);}`, { tD: T(this.main.depthTexture), near: T(0.1), far: T(100), res, tanF: T(new THREE.Vector2()), rad: T(1) });
    this.mComp = sm(DEPTH + `uniform sampler2D tC,tA;varying vec2 v;void main(){vec4 c=texture2D(tC,v);float z=lz(v),s=0.,w=0.;
      for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++){vec2 u=v+(vec2(x,y)-.5)*2./res;float k=1./(.02+abs(lz(u)-z)/z*30.);s+=texture2D(tA,u).x*k;w+=k;}
      float a=s/w;float lum=dot(c.rgb,vec3(.3,.6,.1));vec3 ao=mix(vec3(a),vec3(1.),clamp(lum*.35,0.,.6));ao=mix(ao*vec3(1.,.93,.88)+ao*ao*0.,ao,a);gl_FragColor=vec4(min(c.rgb*ao,vec3(60.)),1.);}`, { tD: T(this.main.depthTexture), near: T(0.1), far: T(100), res, tC: T(this.main.texture), tA: T(this.ao.texture) });
    this.mDown = sm('uniform sampler2D t;uniform vec2 px;uniform float th;varying vec2 v;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=min(texture2D(t,v+vec2(x,y)*px).rgb,vec3(12.));c/=9.;float l=max(c.r,max(c.g,c.b));c*=max(l-th,0.)/max(l,1e-4);gl_FragColor=vec4(c,1.);}', { t: T(), px: T(new THREE.Vector2()), th: T(0) });
    this.mBlur = sm('uniform sampler2D t;uniform vec2 px;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+px*1.385).rgb+texture2D(t,v-px*1.385).rgb)*.316;c+=(texture2D(t,v+px*3.23).rgb+texture2D(t,v-px*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: T(), px: T(new THREE.Vector2()) });
    this.mGrade = sm(DEPTH + GLSL_NOISE + `uniform sampler2D tC,b0,b1,b2,b3;uniform float focus,ap,expo,bloom,sat,vig,time,warm,cont;uniform vec2 radial;varying vec2 v;
      float coc(float z){return clamp(ap*abs(z-focus)/z,0.,1.);}
      vec3 aces(vec3 x){x*=.72;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec3 c;float z=lz(v),k=coc(z);vec2 px=1./res;
        c=texture2D(tC,v).rgb;
        if(ap>0.){vec3 s=c;float w=1.;float R=20.*res.y/1920.;float an=h21(gl_FragCoord.xy)*6.28;
          for(int i=0;i<28;i++){float f=sqrt((float(i)+.5)/28.);float t=an+float(i)*2.39996;vec2 u=v+vec2(cos(t),sin(t))*f*R*px;float zs=lz(u),ks=coc(zs);
            float use=zs<z-.02*z?ks:min(ks,k);float g=smoothstep(f-.08,f+.08,max(use,zs>z?k*step(f,k):0.)*1.02);vec3 q=min(texture2D(tC,u).rgb,vec3(9.));s+=q*g;w+=g;}c=s/w;}
        vec3 b=texture2D(b0,v).rgb*.35+texture2D(b1,v).rgb*.3+texture2D(b2,v).rgb*.25+texture2D(b3,v).rgb*.25;c+=b*bloom;
        c*=expo;vec2 q=v-.5;c*=mix(1.,smoothstep(.95,.22,length(q*vec2(.92,.8))),vig);
        c=aces(c);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);
        c=mix(c,c*c*(3.-2.*c),cont);c*=mix(vec3(1.),mix(vec3(.90,.99,1.09),vec3(1.05,1.,.92),smoothstep(.05,.75,l)),warm);
        c=pow(max(c,0.),vec3(1./2.2));c=mix(vec3(.028,.026,.032),vec3(1.),c);
        c+=(h21(gl_FragCoord.xy+fract(time*7.13)*517.)-.5)*.032*(1.-l*.6);gl_FragColor=vec4(c,1.);}`,
      { tD: T(this.main.depthTexture), near: T(0.1), far: T(100), res, tC: T(this.comp.texture), b0: T(), b1: T(), b2: T(), b3: T(), focus: T(10), ap: T(0), expo: T(1), bloom: T(0.5), sat: T(0.9), vig: T(0.6), time: T(0), warm: T(1), cont: T(0.35), radial: T(new THREE.Vector2()) });
    this.mMix = sm(GLSL_NOISE + `uniform sampler2D A,B;uniform float k,asp;uniform int ty;uniform float fl;uniform vec3 flC;varying vec2 v;
      vec3 bl(sampler2D t,vec2 d){vec3 c=vec3(0.);for(int i=0;i<14;i++)c+=texture2D(t,clamp(v+d*(float(i)/13.-.5),0.001,.999)).rgb;return c/14.;}
      vec3 zo(sampler2D t,float s,float e){vec3 c=vec3(0.);for(int i=0;i<14;i++){float f=s+(e-s)*float(i)/13.;c+=texture2D(t,clamp((v-.5)/f+.5,.001,.999)).rgb;}return c/14.;}
      void main(){vec3 c;float e=k*k*(3.-2.*k);
        if(ty==0)c=texture2D(A,v).rgb;
        else if(ty==1)c=mix(texture2D(A,v).rgb,texture2D(B,v).rgb,e);
        else if(ty==2){float n=fbm2(v*vec2(3.,3./asp))*.62+(1.-v.y)*.38;float m=smoothstep(n-.09,n+.09,e*1.3-.15);vec3 a=texture2D(A,v).rgb,b=texture2D(B,v).rgb;float ed=smoothstep(0.,.5,m)*smoothstep(1.,.5,m);c=mix(a,b,m)*(1.-.35*ed)+vec3(.55,.42,.28)*ed*.35;}
        else if(ty==3){float w=sin(k*3.1416);c=k<.5?bl(A,vec2(.55*w,0.)):bl(B,vec2(.55*w,0.));}
        else if(ty==4){c=k<.5?zo(A,1.+k*1.6,1.+k*2.4):zo(B,1.-(1.-k)*.28,1.+(1.-k)*.34);if(k>=.5)c=mix(c,zo(A,1.8,2.2),0.);}
        else {float w=sin(k*3.1416);c=k<.5?texture2D(A,v).rgb:texture2D(B,v).rgb;c=mix(c,vec3(1.,.93,.8),pow(w,1.6)*.95);}
        c=mix(c,flC,fl);gl_FragColor=vec4(c,1.);}`, { A: T(this.out[0].texture), B: T(this.out[1].texture), k: T(0), asp: T(w / h), ty: { value: 0 }, fl: T(0), flC: T(new THREE.Color('#fff')) });
  }
  pass(m, target) { this.q.material = m; this.r.setRenderTarget(target); this.r.render(this.qs, this.cam); }
  scene(S, t, idx) {
    const { r } = this, c = S.camera, L = S.look ?? {}; c.aspect = this.w / this.h; c.updateProjectionMatrix(); c.updateMatrixWorld();
    c.layers.set(0); r.setRenderTarget(this.main); r.setClearColor(S.scene.fog?.color ?? '#0b0908', 1); r.clear(); r.render(S.scene, c);
    const tf = Math.tan((c.fov * Math.PI) / 360);
    for (const m of [this.mAO, this.mComp, this.mGrade]) { m.uniforms.near.value = c.near; m.uniforms.far.value = c.far; }
    this.mAO.uniforms.tanF.value.set(tf * c.aspect, tf); this.mAO.uniforms.rad.value = L.ao ?? 1; this.pass(this.mAO, this.ao); this.pass(this.mComp, this.comp);
    const sunV = this._s ??= new THREE.Vector3(); 
    S.scene.traverse((o) => { const u = o.layers.mask === 2 && o.material?.uniforms; if (u?.tDepth) { u.tDepth.value = this.main.depthTexture; u.res.value.set(this.w, this.h); u.near.value = c.near; u.far.value = c.far; if (u.sunV && S.sunDir) u.sunV.value.copy(sunV.copy(S.sunDir).normalize().transformDirection(c.matrixWorldInverse)); } });
    c.layers.set(1); r.setRenderTarget(this.comp); const bg = S.scene.background, au = r.shadowMap.autoUpdate; S.scene.background = null; r.shadowMap.autoUpdate = false; r.render(S.scene, c); S.scene.background = bg; r.shadowMap.autoUpdate = au; c.layers.set(0);
    let src = this.comp; this.b.forEach(([a, b], i) => { this.mDown.uniforms.t.value = src.texture; this.mDown.uniforms.px.value.set(1 / src.width, 1 / src.height); this.mDown.uniforms.th.value = i ? 0 : L.threshold ?? 1.0; this.pass(this.mDown, a);
      const u = this.mBlur.uniforms; u.t.value = a.texture; u.px.value.set(1 / a.width, 0); this.pass(this.mBlur, b); u.t.value = b.texture; u.px.value.set(0, 1 / a.height); this.pass(this.mBlur, a); src = a; });
    const g = this.mGrade.uniforms; this.b.forEach((b, i) => (g['b' + i].value = b[0].texture));
    g.focus.value = L.focus ?? 10; g.ap.value = L.aperture ?? 0; g.expo.value = L.exposure ?? 1; g.bloom.value = L.bloom ?? 0.5; g.sat.value = L.sat ?? 0.92; g.vig.value = L.vignette ?? 0.6; g.warm.value = L.warm ?? 1; g.cont.value = L.contrast ?? 0.35; g.time.value = t;
    this.pass(this.mGrade, this.out[idx]);
  }
  present(type = 0, k = 0, flash = 0, flashColor = '#fff') { const u = this.mMix.uniforms; u.ty.value = type; u.k.value = k; u.fl.value = flash; u.flC.value.set(flashColor); this.pass(this.mMix, null); }
}
export const TRANSITIONS = { cut: 0, fade: 1, smoke: 2, whip: 3, zoom: 4, flash: 5 };

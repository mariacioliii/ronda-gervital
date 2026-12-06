// Resonancias · prueba de dirección de arte 1. Etapa aparte del prototipo de mecanismos.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { edgeTable, triTable } from 'three/addons/objects/MarchingCubes.js';

const Q = new URLSearchParams(location.search);
const W = +Q.get('w') || innerWidth, H = +Q.get('h') || innerHeight, CAL = Q.get('cal') || (!Q.has('fija') && sessionStorage.getItem('resonancias.cal')) || (/Quest|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'baja' : 'alta'), KQ = { alta: 1, media: .6, baja: .38 }[CAL] || .6, SS = +Q.get('ss') || (CAL == 'alta' ? Math.min(devicePixelRatio, 1.5) : 1), USECOMP = CAL != 'baja';
const VISTA = Q.get('vista') || 'escena';
let TT = +(Q.get('t') || 0);
const renderer = new THREE.WebGLRenderer({ antialias: CAL == 'baja', preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(SS); renderer.setSize(W, H); document.body.appendChild(renderer.domElement);
renderer.toneMapping = Q.get('tm')=='agx' ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = CAL == 'alta'; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false; const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(36, W / H, 0.1, 3000);

// ---------------- cielo atmosférico (procedural, HDR) ----------------
const SKY = /* glsl */`
uniform float uT; uniform float uNub; uniform vec3 uSun; uniform vec3 uMoon;
float h31(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }
vec3 ramp(vec3 a, vec3 b, vec3 c, vec3 d, float g){ return mix(mix(mix(a,b,smoothstep(0.,.10,g)),c,smoothstep(.06,.38,g)),d,smoothstep(.3,1.,g)); }
vec3 skyCol(vec3 dir, float stars){
 vec3 d=normalize(dir); float below=step(d.y,0.); d.y=abs(d.y); float g=d.y;
 vec3 a=ramp(vec3(2.1,.82,.20),vec3(1.0,.48,.24),vec3(.24,.30,.50),vec3(.04,.10,.27),g);
 vec3 b=ramp(vec3(1.05,.44,.18),vec3(.50,.25,.30),vec3(.09,.13,.36),vec3(.012,.03,.13),g);
 vec3 c=ramp(vec3(.11,.17,.40),vec3(.04,.075,.25),vec3(.011,.022,.11),vec3(.004,.008,.05),g);
 vec3 col = uT<.5 ? mix(a,b,uT*2.) : mix(b,c,(uT-.5)*2.);
 float day=1.-smoothstep(.1,.8,uT);
 vec3 sd=normalize(uSun); float s=max(dot(d,vec3(sd.x,abs(sd.y),sd.z)),0.); float az=max(dot(normalize(d.xz+1e-5),normalize(sd.xz)),0.);
 col += vec3(1.,.42,.14)*pow(az,5.)*exp(-g*9.)*(.8*day+.45*(1.-abs(uT-.5)*2.));   // resplandor del horizonte hacia el sol
 col += vec3(1.,.55,.22)*(smoothstep(.99988,.99996,s)*30.+pow(s,900.)*.9+pow(s,60.)*.12+pow(s,8.)*.03)*day*smoothstep(-.03,.02,sd.y+.02);
 // nubes altas y finas, iluminadas desde abajo
 vec2 q=d.xz/(g+.12); float cl=fbm(vec3(q.x*.32+3.+uNub,q.y*2.6,2.+uT*.3)); float cl2=fbm(vec3(q.x*.9,q.y*7.,9.));
 float m=smoothstep(.015,.10,g)*(1.-smoothstep(.16,.62,g)); float cloud=smoothstep(.46,.78,cl+.18*cl2)*m*(1.-.8*smoothstep(.5,1.,uT));
 vec3 lit=mix(vec3(.20,.17,.30),vec3(1.7,.66,.30),pow(az,2.)*exp(-g*3.)); lit=mix(lit,vec3(.90,.42,.22),smoothstep(0.,.5,uT)*pow(az,2.)*.8);
 lit=mix(lit,vec3(.10,.13,.30),smoothstep(.5,1.,uT));
 col=mix(col,lit,cloud*.78);
 // noche: estrellas, banda lechosa y luna difusa
 float n=smoothstep(.5,1.,uT);
 float bandv=d.x*.5+d.z*.3-d.y*.75+.15, band=exp(-pow(bandv*2.6,2.));
 if(stars>0.){ float dust=fbm(d*7.+3.); float lane=smoothstep(.38,.70,fbm(d*11.+vec3(5.,1.,2.)))*exp(-pow(bandv*6.,2.));
  float dens=.22+1.7*band*(.5+dust)+.6*smoothstep(.52,.8,fbm(d*3.+9.)); vec3 acc=vec3(0.);
  for(int L=0;L<3;L++){ float sc=L==0?90.:(L==1?190.:360.); vec3 p=d*sc; vec3 ce=floor(p); float r=h31(ce+float(L)*17.); vec3 o=vec3(h31(ce+3.),h31(ce+5.),h31(ce+9.))-.5;
   float th=1.-(L==0?.016:(L==1?.05:.13))*dens; float rad=L==0?.20:(L==1?.26:.36);
   float st=step(th,r)*(1.-smoothstep(0.,rad,length(fract(p)-.5-.5*o))); float mag=pow(h31(ce+11.),L==0?2.:4.);
   vec3 tint=mix(vec3(.70,.82,1.),vec3(1.,.80,.58),pow(h31(ce+13.),2.));
   acc+=tint*st*(L==0?(3.+16.*mag):(L==1?(.8+4.*mag):(.22+1.3*mag))); }
  col+=acc*n*smoothstep(0.,.14,g)*(1.-cloud)*(1.-.65*lane);
  col+=(vec3(.22,.27,.50)*band*(.3+1.3*dust)+vec3(.42,.30,.24)*pow(band,3.)*dust)*(1.-.8*lane)*n; }
 float mo=max(dot(d,normalize(uMoon)),0.); col+=vec3(.55,.66,1.)*(pow(mo,3000.)*30.+pow(mo,40.)*.25+pow(mo,6.)*.10)*n;
 col=mix(col,(uT<.5?mix(vec3(1.9,.82,.36),vec3(1.0,.42,.36),uT*2.):mix(vec3(1.0,.42,.36),vec3(.22,.27,.56),(uT-.5)*2.)),exp(-g*60.)*.6);
 return col*mix(1.,.55,below); }
`;
const SU = { uNub: { value: 0 }, uT: { value: 0 }, uSun: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3(.45, .55, -.7).normalize() } };
const skyMat = s => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: SU,
  vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: SKY + `varying vec3 vD; void main(){ vec3 c=skyCol(vD,${s}); float mx=max(c.r,max(c.g,c.b)); c*=min(1.,${s=='1.'?'2.6':'40.'}/mx); gl_FragColor=vec4(c,1.); }` });
const dome = new THREE.Mesh(new THREE.SphereGeometry(2000, 64, 32), skyMat('1.')); dome.renderOrder = -10; scene.add(dome);
const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), skyMat('0.')));
const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;

// ---------------- luces ----------------
const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 6;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 5, bottom: -1, near: 1, far: 40 }); scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xffffff, 0); scene.add(fill, fill.target);
scene.fog = new THREE.FogExp2(0xffffff, 0.004);

// ---------------- agua: reflexión plana real + Fresnel + ondas ----------------
const waterShader = { name: 'Agua', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    uTime: { value: 0 }, uDeep: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uBase: { value: new THREE.Vector3(0, 0, -6.5) }, uLp: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, 0)) }, uLc: { value: [0, 1, 2, 3].map(() => new THREE.Color(0)) }, uPo: { value: [0, 1, 2].map(() => new THREE.Vector3(0, 0, -999)) }, uPa: { value: [0, 0, 0] }, uTo: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector4(0, 0, -999, 0)) }, uDedo: { value: new THREE.Vector4(0, 0, 0, 0) }, uTinte: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv=textureMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
  fragmentShader: /* glsl */`
uniform sampler2D tDiffuse; uniform float uTime; uniform vec3 uDeep,uHaze,uSunDir,uSunCol,uBase; uniform vec3 uLp[4]; uniform vec3 uLc[4]; uniform vec3 uPo[3]; uniform float uPa[3]; uniform vec4 uTo[8]; uniform vec4 uDedo; uniform vec3 uTinte; varying vec4 vUv; varying vec3 vW;
float toque(vec2 p){ float s=0.; for(int i=0;i<8;i++){ float age=uTime-uTo[i].z; if(age>0.&&age<8.){ float rr=length(p-uTo[i].xy), f=rr-.55*age; s+=uTo[i].w*sin(f*15.)*exp(-f*f*7.)*exp(-age*.5)/(1.+rr*.9); } } float d=length(p-uDedo.xy); s-=uDedo.z*exp(-d*d*22.)*.5; return s; }
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float hgt(vec2 p){ float t=uTime;
 float s=.55*sin(p.x*.35+p.y*.22+t*.5)+.35*sin(p.x*.9-p.y*.6+t*.7)+.22*sin(p.y*1.7+p.x*.3-t*.6);
 vec2 q=p+.6*vec2(n2(p*.35+t*.05),n2(p*.35+7.-t*.04));
 s+=.5*(n2(q*1.3+t*.15)-.5)+.30*(n2(q*3.1-t*.2)-.5)+.17*(n2(q*7.3+t*.3)-.5)+.09*(n2(q*17.+t*.4)-.5)+.05*(n2(q*41.-t*.6)-.5);
 s+=.22*(n2(vec2(q.x*.7+t*.10,q.y*2.6))-.5)+.12*(n2(vec2(q.x*1.9-t*.14,q.y*6.5))-.5);
 float r=length(p-uBase.xz); s+=.35*sin(r*9.-t*1.6)*exp(-r*.9);
 for(int i=0;i<3;i++){ float age=t-uPo[i].z; if(age>0.&&age<16.){ float rr=length(p-uPo[i].xy), f=rr-1.6*age; s+=uPa[i]*1.3*sin(f*4.5)*exp(-f*f*.8)*exp(-age*.13)/(1.+rr*.06); } }
 return s; }
void main(){
 vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
 float e=.02+dist*.004; vec2 p=vW.xz; float amp=.040/(1.+dist*.030)*smoothstep(.3,3.5,dist);
 vec3 N=normalize(vec3((hgt(p-vec2(e,0.))-hgt(p+vec2(e,0.)))*amp/(2.*e),1.,(hgt(p-vec2(0.,e))-hgt(p+vec2(0.,e)))*amp/(2.*e)));
 float tq=0.; if(uDedo.w>0.){ float et=.015; vec2 gt=vec2(toque(p-vec2(et,0.))-toque(p+vec2(et,0.)),toque(p-vec2(0.,et))-toque(p+vec2(0.,et)))/(2.*et); N=normalize(N+vec3(gt.x,0.,gt.y)*.035); tq=length(gt)*.02; }
 vec2 uv=vUv.xy/vUv.w+N.xz*vec2(.03,.11)*(1./(1.+dist*.02));
 vec3 refl=texture2D(tDiffuse,uv).rgb;
 float F=.03+.97*pow(1.-max(dot(N,V),0.),4.);
 refl*=uTinte; float rug=clamp(length(N.xz)*9.,0.,1.);
 vec3 col=mix(uDeep,refl,clamp(F*.94+.05,0.,1.)); col+=uHaze*.035*rug*(1.-F);
 vec3 R=reflect(-V,N); col+=uSunCol*pow(max(dot(R,normalize(uSunDir)),0.),1800.)*.9;
 for(int i=0;i<4;i++){ vec2 dl=p-uLp[i].xy; float d2=dot(dl,dl); float sc=uLp[i].z*uLp[i].z; float pool=sc/(sc+d2*1.6); vec2 toL=normalize(-dl+1e-4); float gl=pow(max(dot(normalize(N.xz+toL*.02),toL),0.),2.);
  col+=uLc[i]*(pool*pool*.55+pool*.25*(.5+.5*N.x*30.)*step(0.,gl)); }
 col+=uHaze*tq*.22;
 col=mix(col,uHaze,smoothstep(25.,700.,dist));
 gl_FragColor=vec4(col,1.); }` };
const water = new Reflector(new THREE.CircleGeometry(1900, 96), { textureWidth: Math.round(W * SS * (CAL == 'alta' ? 1 : CAL == 'media' ? .6 : .4)), textureHeight: Math.round(H * SS * (CAL == 'alta' ? 1 : CAL == 'media' ? .6 : .4)), shader: waterShader, clipBias: 0.003, multisample: 4 });
water.rotation.x = -Math.PI / 2; scene.add(water);
const WU = water.material.uniforms;

// ---------------- utilidades de geometría ----------------
const rng = seed => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hash3 = (x, y, z, k = 0) => { let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 19.19) * 43758.5453; return n - Math.floor(n); };
function vnoise(x, y, z) { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let fx = x - xi, fy = y - yi, fz = z - zi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t, H3 = (a, b, c) => hash3(xi + a, yi + b, zi + c);
  return L(L(L(H3(0, 0, 0), H3(1, 0, 0), fx), L(H3(0, 1, 0), H3(1, 1, 0), fx), fy), L(L(H3(0, 0, 1), H3(1, 0, 1), fx), L(H3(0, 1, 1), H3(1, 1, 1), fx), fy), fz); }

// cinta orgánica: sección elíptica que gira, radio que respira, punta cerrada. Devuelve geometría + muestreador de superficie
function cinta(ptsArr, { seg = 520, rad = 72, radio, achat = u => .6, giro = 1.2, closed = false, slab = 1, fold = 0 }) {
  const curve = new THREE.CatmullRomCurve3(ptsArr.map(p => new THREE.Vector3(...p)), closed, 'centripetal', .5);
  const F = curve.computeFrenetFrames(seg, closed), P = curve.getSpacedPoints(seg);
  const pos = [], uv = [], idx = [], v = new THREE.Vector3();
  const punto = (i, a) => { const u = i / seg, r = radio(u), fl = achat(u), tw = u * giro * Math.PI, c0 = Math.cos(a), s0 = Math.sin(a), c = Math.sign(c0) * Math.pow(Math.abs(c0), slab), s = Math.sign(s0) * Math.pow(Math.abs(s0), slab);
    const ex = c * r, ey = s * r * fl + (fold ? r * fold * Math.sin(c * 2.4 + u * 9) : 0), x = ex * Math.cos(tw) - ey * Math.sin(tw), y = ex * Math.sin(tw) + ey * Math.cos(tw);
    return v.copy(P[i]).addScaledVector(F.normals[i], x).addScaledVector(F.binormals[i], y).clone(); };
  for (let i = 0; i <= seg; i++) for (let j = 0; j <= rad; j++) { const p = punto(i, j / rad * Math.PI * 2); pos.push(p.x, p.y, p.z); uv.push(i / seg, j / rad); }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + 1, c = a + rad + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // unir normales en la costura
  const n = g.attributes.normal; for (let i = 0; i <= seg; i++) { const a = i * (rad + 1), b = a + rad; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  const muestra = (u, a) => { const i = Math.min(seg - 1, Math.max(1, Math.round(u * seg))); const p = punto(i, a), e = 1e-3, pa = punto(i, a + .05), pu = punto(i + 1, a);
    const nn = new THREE.Vector3().subVectors(pa, p).cross(new THREE.Vector3().subVectors(pu, p)).normalize(); const cen = P[i]; if (nn.dot(new THREE.Vector3().subVectors(p, cen)) < 0) nn.negate(); return { p, n: nn, t: F.tangents[i].clone() }; };
  return { g, muestra, curve, P, F, radio, seg, cols: rad + 1, T: F.tangents, closed };
}

// FIBROSO: hebras reales con mechones, color de raíz a punta (la raíz oscura da profundidad sin sombras caras)
function pelo(raices, { largo = .2, grosor = .005, caida = .5, rizo = .5, mech = 14, colRaiz, colMedio, colPunta, seed = 1, segs = 9, lados = 5 }) {
  const R = rng(seed), pos = [], nor = [], col = [], idx = [], tip = []; const cR = new THREE.Color(colRaiz), cM = new THREE.Color(colMedio), cP = new THREE.Color(colPunta), c = new THREE.Color();
  const guias = []; const nG = Math.max(1, Math.floor(raices.length / mech));
  for (let k = 0; k < nG; k++) { const r = raices[Math.floor(R() * raices.length)]; guias.push({ p: r.p, d: new THREE.Vector3(R() - .5, R() - .5, R() - .5).multiplyScalar(.9) }); }
  const d = new THREE.Vector3(), up = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3();
  for (const r of raices) { let best = guias[0], bd = 1e9; for (let k = 0; k < 6; k++) { const gq = guias[Math.floor(R() * nG)]; const dd = gq.p.distanceToSquared(r.p); if (dd < bd) { bd = dd; best = gq; } }
    const L = largo * (r.l ?? 1) * (.55 + .7 * R()), w = grosor * (.7 + .6 * R()), ph = R() * 6.28, cz = rizo * (.4 + R());
    d.copy(r.n).addScaledVector(best.d, .35).addScaledVector(r.t, (R() - .5) * .5).normalize(); const pts = [r.p.clone()], step = L / segs; const shade = .78 + .3 * R();
    for (let s = 1; s <= segs; s++) { const u = s / segs; d.y -= caida * step * 6 * u; d.x += Math.sin(ph + u * 5 * cz) * cz * .12; d.z += Math.cos(ph * 1.3 + u * 4 * cz) * cz * .12; d.addScaledVector(best.d, .05 * u); d.normalize(); pts.push(pts[s - 1].clone().addScaledVector(d, step)); }
    up.set(.31, .9, .27);
    for (let s = 0; s <= segs; s++) { const u = s / segs; d.subVectors(pts[Math.min(s + 1, segs)], pts[Math.max(s - 1, 0)]).normalize(); a.crossVectors(d, up).normalize(); b.crossVectors(d, a);
      const rad = w * (1 - .82 * u * u) * (s == segs ? .25 : 1); if (u < .5) c.lerpColors(cR, cM, u * 2); else c.lerpColors(cM, cP, (u - .5) * 2); c.multiplyScalar(shade * (.42 + .58 * Math.min(1, u * 2.2)));
      for (let j = 0; j < lados; j++) { const an = j / lados * 6.283; q.copy(a).multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an)); pos.push(pts[s].x + q.x * rad, pts[s].y + q.y * rad, pts[s].z + q.z * rad);
        // normal mezclada con la de la superficie: el conjunto se lee como volumen suave y no como alambres
        const nx = q.x * .55 + r.n.x * .45 + d.x * .25, ny = q.y * .55 + r.n.y * .45 + d.y * .25, nz = q.z * .55 + r.n.z * .45 + d.z * .25, l = Math.hypot(nx, ny, nz); nor.push(nx / l, ny / l, nz / l); col.push(c.r, c.g, c.b); tip.push(u); } }
    const base = pos.length / 3 - (segs + 1) * lados; for (let s = 0; s < segs; s++) for (let j = 0; j < lados; j++) { const A = base + s * lados + j, B = base + s * lados + (j + 1) % lados, C = A + lados, D = B + lados; idx.push(A, C, B, B, C, D); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1)); g.setIndex(idx); return g;
}
const NIGHT = { value: 0 };
function matPelo() { const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .78, sheen: 1, sheenRoughness: .45, sheenColor: new THREE.Color(1, .82, .74), envMapIntensity: 1.1 });
  m.onBeforeCompile = s => { s.uniforms.uNight = NIGHT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTip; varying float vTip;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTip=aTip;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying float vTip;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb*pow(vTip,2.2)*uNight*2.2;'); }; return m; }

// POROSO: superficie implícita con huecos reales (marching cubes), normales del campo y oclusión horneada por vértice
function poroso({ campo, min, max, res = 96, colA, colB, seed = 3 }) {
  const nx = res, sx = (max[0] - min[0]) / nx, ny = Math.ceil((max[1] - min[1]) / sx), nz = Math.ceil((max[2] - min[2]) / sx);
  const V = new Float32Array((nx + 1) * (ny + 1) * (nz + 1)), I = (x, y, z) => x + (nx + 1) * (y + (ny + 1) * z);
  for (let z = 0; z <= nz; z++) for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) V[I(x, y, z)] = campo(min[0] + x * sx, min[1] + y * sx, min[2] + z * sx);
  const pos = [], idx = [], cache = new Map(); const co = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], ed = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  const vert = (x, y, z, e) => { const a = co[ed[e][0]], b = co[ed[e][1]], ia = I(x + a[0], y + a[1], z + a[2]), ib = I(x + b[0], y + b[1], z + b[2]), key = ia < ib ? ia * 4294967 + ib : ib * 4294967 + ia; let id = cache.get(key); if (id !== undefined) return id;
    const va = V[ia], vb = V[ib], t = va / (va - vb); id = pos.length / 3; pos.push(min[0] + (x + a[0] + (b[0] - a[0]) * t) * sx, min[1] + (y + a[1] + (b[1] - a[1]) * t) * sx, min[2] + (z + a[2] + (b[2] - a[2]) * t) * sx); cache.set(key, id); return id; };
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let ci = 0; for (let k = 0; k < 8; k++) if (V[I(x + co[k][0], y + co[k][1], z + co[k][2])] < 0) ci |= 1 << k; if (!edgeTable[ci]) continue;
    for (let t = ci * 16; triTable[t] != -1; t += 3) idx.push(vert(x, y, z, triTable[t]), vert(x, y, z, triTable[t + 2]), vert(x, y, z, triTable[t + 1])); }
  const n = pos.length / 3, nor = new Float32Array(n * 3), col = new Float32Array(n * 3), e = sx * .6, cA = new THREE.Color(colA), cB = new THREE.Color(colB), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let gx = campo(x + e, y, z) - campo(x - e, y, z), gy = campo(x, y + e, z) - campo(x, y - e, z), gz = campo(x, y, z + e) - campo(x, y, z - e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; nor.set([gx, gy, gz], i * 3);
    let ao = 0; for (const d of [.012, .03, .06]) ao += Math.min(1, Math.max(0, campo(x + gx * d, y + gy * d, z + gz * d) / d)); ao = Math.pow(ao / 3, 1.3);
    const sp = vnoise(x * 60, y * 60, z * 60) > .72 ? .78 : 1, v = vnoise(x * 4, y * 4, z * 4); c.lerpColors(cA, cB, v * .5 + (1 - ao) * .35).multiplyScalar(.64 + .36 * ao); col.set([c.r, c.g, c.b], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k);
function campoCoral(esc = 1, seed = 5) { // cuerpo blando hecho de bolas fundidas, ahuecado, con poros de dos tamaños
  const B = [[0, .05, 0, .34], [.26, .22, .05, .27], [-.24, .2, -.04, .25], [.08, .46, .02, .25], [-.1, .66, .06, .19], [.3, .5, -.08, .17], [-.3, -.08, .1, .2]];
  const cell = (x, y, z, g, rmin, rmax, k) => { let d = 1e9; const xi = Math.floor(x / g), yi = Math.floor(y / g), zi = Math.floor(z / g);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const X = xi + a, Y = yi + b, Z = zi + c; if (hash3(X, Y, Z, k + 3) < .22) continue; const cx = (X + .2 + .6 * hash3(X, Y, Z, k)) * g, cy = (Y + .2 + .6 * hash3(Y, Z, X, k + 1)) * g, cz = (Z + .2 + .6 * hash3(Z, X, Y, k + 2)) * g, r = rmin + (rmax - rmin) * hash3(X, Z, Y, k + 5);
      d = Math.min(d, Math.hypot(x - cx, y - cy, z - cz) - r); } return d; };
  return (x, y, z) => { x /= esc; y /= esc; z /= esc; let d = 1e9; for (const b of B) d = smin(d, Math.hypot(x - b[0], y - b[1], z - b[2]) - b[3], .16);
    d += (vnoise(x * 5 + seed, y * 5, z * 5) - .5) * .05; const shell = smax(d, -(d + .075), .03);
    let f = smax(shell, -cell(x, y, z, .21, .055, .10, seed), .035); f = smax(f, -cell(x, y, z, .085, .016, .034, seed + 9), .014); return f * esc; };
}


// FIBROSO (versión 2, según la referencia): velo de hebras finas y translúcidas que corren a lo largo de la forma
const FU = { uAmb: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSunD: { value: new THREE.Vector3() }, uGlow: { value: 0 }, uOp: { value: .6 }, uAdd: { value: .3 }, uTime: { value: 0 } };
function hebras(ptsArr, { n = 2400, seg = 90, lados = 3, ancho = u => .4, grosor = .0022, onda = .12, k = 2.2, giro = 1.2, closed = false, seed = 1, colores = ['#eef0ff', '#b9ccff', '#ffd6c4', '#dcbcff', '#a9e4ee'], espesor = .06 }) {
  const curve = new THREE.CatmullRomCurve3(ptsArr.map(p => new THREE.Vector3(...p)), closed, 'centripetal', .5), F = curve.computeFrenetFrames(seg, closed), P = curve.getSpacedPoints(seg), R = rng(seed);
  const pos = [], tan = [], col = [], tip = [], rnd = [], side = [], idx = []; const c = new THREE.Color(), p = new THREE.Vector3(), pr = [], a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), up = new THREE.Vector3(.2, .9, .3);
  for (let h = 0; h < n; h++) { const sl = ((h + .5) / n * 2 - 1) + (R() - .5) * 3.4 / n, hh = (R() - .5) * 2, u0 = closed ? 0 : R() * R() * .25, u1 = closed ? 1 : 1 - R() * R() * .45, ph = R() * 6.283, fr = .6 + R() * .9, rr = R(); c.set(colores[Math.floor(R() * colores.length)]).multiplyScalar(.75 + .35 * R());
    const i0 = Math.round(u0 * seg), i1 = Math.round(u1 * seg), m = i1 - i0; if (m < 6) continue; pr.length = 0;
    for (let i = i0; i <= i1; i++) { const u = i / seg, w = ancho(u), tw = u * giro * Math.PI * 2, cs = Math.cos(tw), sn = Math.sin(tw), free = closed ? 1 : .35 + u * 1.1;
      const pl = Math.sin(sl * 7.5 + u * 5.2 + seed) * .55 + Math.sin(sl * 15.3 - u * 8.1) * .28 + Math.sin(sl * 3.1 + u * 2.3) * .5;
      const lat = sl * w * (1 - .12 * Math.cos(sl * 7.5 + u * 5.2 + seed)) + Math.sin(u * 7 * fr + ph) * .022 * free + Math.sin(u * 23 * fr + ph * 3) * .006, nor = hh * espesor * .12 + pl * onda * free + Math.sin(u * k * 6.283 + sl * 1.2) * onda * .6 * free;
      const x = lat * cs - nor * sn, y = lat * sn + nor * cs; pr.push(P[i].clone().addScaledVector(F.normals[i], x).addScaledVector(F.binormals[i], y)); }
    const base = pos.length / 3;
    for (let i = 0; i <= m; i++) { t.subVectors(pr[Math.min(i + 1, m)], pr[Math.max(i - 1, 0)]).normalize(); a.crossVectors(t, up).normalize(); b.crossVectors(t, a); const uu = i / m, r = grosor * (.5 + .5 * Math.sin(Math.PI * Math.min(1, uu * 6, (1 - uu) * 3 + .1)));
      for (let j = 0; j < lados; j++) { const an = j / lados * 6.283; p.copy(pr[i]).addScaledVector(a, Math.cos(an) * r).addScaledVector(b, Math.sin(an) * r); pos.push(p.x, p.y, p.z); tan.push(t.x, t.y, t.z); col.push(c.r, c.g, c.b); tip.push(uu); rnd.push(rr); } }
    for (let i = 0; i < m; i++) for (let j = 0; j < lados; j++) { const A = base + i * lados + j, B = base + i * lados + (j + 1) % lados, C = A + lados, D = B + lados; idx.push(A, C, B, B, C, D); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTan', new THREE.Float32BufferAttribute(tan, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1)); g.setAttribute('aRnd', new THREE.Float32BufferAttribute(rnd, 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, matHebras); m.frustumCulled = false; m.renderOrder = 3; return m;
}
const matHebras = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, uniforms: FU, vertexColors: true,
  vertexShader: `attribute vec3 aTan; attribute float aTip,aRnd; varying vec3 vT,vW,vC; varying float vU,vR; void main(){ vC=color; vU=aTip; vR=aRnd; vT=normalize(mat3(modelMatrix)*aTan); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 uAmb,uSunC,uSunD; uniform float uGlow,uOp,uTime,uAdd; varying vec3 vT,vW,vC; varying float vU,vR;
void main(){ vec3 V=normalize(cameraPosition-vW), L=normalize(uSunD), T=normalize(vT), Hh=normalize(L+V);
 float dT=dot(T,L), dif=sqrt(max(1.-dT*dT,0.)); float tH=dot(T,Hh), sp=pow(sqrt(max(1.-tH*tH,0.)),90.); float tV=dot(T,V), rim=pow(sqrt(max(1.-tV*tV,0.)),6.);
 float back=pow(max(dot(-V,L),0.),3.);
 float run0=.5+.5*sin(vU*9.+vR*30.); vec3 col=vC*(uAmb*(.30+.55*rim)+uSunC*dif*.10)+uSunC*(sp*1.4*run0+back*.25*vC)+uAmb*sp*.8;
 float run=.5+.5*sin(vU*14.-uTime*1.2+vR*40.); float spark=step(.988,fract(sin(floor(vU*60.)*12.9898+vR*78.233)*43758.5453));
 col+=vC*uGlow*(.35+.9*run*run)+vec3(1.,.95,.9)*spark*(1.5+4.*uGlow);
 float a=uOp*smoothstep(0.,.10,vU)*(1.-smoothstep(.86,1.,vU))*(.55+.45*rim)*(.45+.55*fract(vR*7.31));
 gl_FragColor=vec4(col*a,a*uAdd); }` });


// FIBROSO (versión 4): membrana textil translúcida. Tela fina tendida entre nudos de tensión, con panza, pliegues que nacen de los nudos
// y tres familias de fibras que no corren paralelas: trama fina que se abre y se junta, fibras cruzadas por zonas y filamentos gruesos y ondulados.
const MU = { uAmb: FU.uAmb, uSunC: FU.uSunC, uSunD: FU.uSunD, uGlow: FU.uGlow, uTime: FU.uTime, uVib: { value: 0 } };
const matMembrana = (c1, c2, c3, nf = 150) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: Object.assign({ uC1: { value: new THREE.Color(c1) }, uC2: { value: new THREE.Color(c2) }, uC3: { value: new THREE.Color(c3) }, uNF: { value: nf }, uTin: { value: new THREE.Color(1, 1, 1) }, uTk: { value: 0 } }, MU),
  vertexShader: `attribute vec3 aTan; attribute float aPl; varying vec3 vT,vW,vN; varying vec2 vUv; varying float vPl; void main(){ vUv=uv; vPl=aPl; vT=normalize(mat3(modelMatrix)*aTan); vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 uAmb,uSunC,uSunD,uC1,uC2,uC3,uTin; uniform float uGlow,uTime,uNF,uVib,uTk; varying vec3 vT,vW,vN; varying vec2 vUv; varying float vPl;
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float hilo(float x, float w, out float id){ id=floor(x); float l=abs(fract(x)-.5); float fw=fwidth(x); return mix(2.*w,1.-smoothstep(w,w+max(fw,.03),l),clamp(1.-fw*1.4,0.,1.)); }
void main(){ vec3 V=normalize(cameraPosition-vW), N=normalize(vN), L=normalize(uSunD), T=normalize(vT); float nv=abs(dot(N,V));
 float s=vUv.y, u=vUv.x;
 float wa=n2(vec2(u*3.1,s*2.6))*2.-1., wb=n2(vec2(u*8.+4.,s*6.+2.))*2.-1.;
 float zona=smoothstep(.22,.78,n2(vec2(u*2.3+7.,s*1.7+3.)));          // zonas ralas y zonas densas
 float zona2=smoothstep(.45,.80,n2(vec2(u*3.4+1.,s*2.9+8.)));         // donde aparecen fibras cruzadas
 float id,id2,id3;
 float fino=hilo((s+.050*wa+.012*wb)*uNF,.17,id)*(.25+.75*h1(id+7.))*mix(.30,1.,zona);
 float cruz=hilo((s*.55+u*1.9+.06*wb+.03*wa)*uNF*.42,.14,id2)*(.3+.7*h1(id2+3.))*zona2*.7;
 float gx=(s+.060*sin(u*9.+s*5.+wa*3.)+.085*wa+.02*wb)*uNF*.16; float grueso=hilo(gx,.03,id3)*step(.42,h1(id3+11.))*(.35+.65*n2(vec2(u*5.+id3,id3)));
 float dens=clamp(.16/(nv+.13),0.,1.);                                 // tela fina: casi invisible de frente, densa de canto y en los pliegues
 float edge=smoothstep(0.,.03,s)*(1.-smoothstep(.97,1.,s))*smoothstep(0.,.04,u)*(1.-smoothstep(.96,1.,u));
 float plg=smoothstep(-1.,1.,vPl); float a=clamp(.16+.10*(1.-plg)+dens*(.50+.25*zona)+.06+fino*(.36+.25*dens)+cruz*.28+grueso*.10,0.,1.)*edge;
 vec3 base=mix(mix(uC1,uC2,smoothstep(0.,.55,s+.2*wa)),uC3,smoothstep(.45,1.,s+.2*wb));
 base=mix(base,uTin*(.7+.5*base),uTk*.45);
 float nl=dot(N,L)*sign(dot(N,V)); float luz=mix(.30,1.45,smoothstep(-1.,1.,nl))*mix(.40,1.15,smoothstep(-1.,1.,vPl));   // el pliegue se modela con luz: valle en sombra, lomo claro
 float tH=dot(T,normalize(L+V)), sp=pow(sqrt(max(1.-tH*tH,0.)),50.);
 float back=pow(max(dot(-V,L),0.),2.)*(1.-nv*.4);
 vec3 hue=.5+.5*cos(6.2831*((1.-nv)*.9+s*.6+u*.4+vec3(0.,.33,.67)));
 vec3 col=base*luz*(uAmb*(1.5+.6*(1.-nv))+uSunC*(.22+back*.75))+uSunC*sp*(.12+.35*fino)+hue*(.10+.30*(1.-nv))*(uAmb+.15)+uSunC*pow(smoothstep(.2,1.,vPl),3.)*sp*.6+(uAmb+.2)*pow(1.-nv,3.)*.5;
 col*=1.+.3*grueso;
 float run=.5+.5*sin(u*22.-uTime*.9+h1(id3)*30.); float vib=.5+.5*sin(u*70.-uTime*13.+h1(id3+2.)*40.);
 col+=base*luz*uGlow*(1.0+.7*fino)+base*(fino+grueso)*(uGlow*.5*run*run+uVib*(.35+.8*vib));
 gl_FragColor=vec4(col*a,a*.86); }` });
function membrana(ptsArr, o_) { return membrana_(ptsArr, Object.assign({}, o_, { nc: Math.max(26, Math.round((o_.nc || 110) * KQ)), seg: Math.max(70, Math.round((o_.seg || 240) * KQ)) })); }
function membrana_(ptsArr, { nc = 110, seg = 240, ancho = u => .4, onda = .12, giro = .3, seed = 1, plieg = 9, nudos = [0, .34, .68, 1], bolsa = .3, closed = false, colores = ['#f3ecff', '#c9d6ff', '#ffd8c8'], nf = 150 }) {
  const curve = new THREE.CatmullRomCurve3(ptsArr.map(p => new THREE.Vector3(...p)), closed, 'centripetal', .5), F = curve.computeFrenetFrames(seg, closed), P = curve.getSpacedPoints(seg);
  const uv = [], idx = [], apl = [], v = new THREE.Vector3();
  const arma = (kOnda, kW) => { const pos = [];
    for (let i = 0; i <= seg; i++) { const u = i / seg, tw = u * giro * Math.PI * 2, cs = Math.cos(tw), sn = Math.sin(tw); let f = .5; for (let k = 0; k < nudos.length - 1; k++) if (u >= nudos[k] && u <= nudos[k + 1]) f = (u - nudos[k]) / (nudos[k + 1] - nudos[k]);
      const open = closed ? .6 + .4 * Math.sin(u * Math.PI * 4 + seed) : Math.pow(Math.sin(Math.PI * f), .7), w = ancho(u) * (.09 + .91 * open) * kW, pa = onda * kOnda * (.40 + .60 * open);
      for (let j = 0; j <= nc; j++) { const sl = j / nc * 2 - 1;
        const pl = Math.sin(sl * plieg + seed + 1.3 * Math.sin(u * 4 + seed)) * .6 + Math.sin(sl * plieg * 2.3 - u * 5 + seed * 2) * .25 + Math.sin(sl * plieg * .45 + u * 2) * .35;
        const lat = sl * w * (1 - .08 * Math.cos(sl * plieg + seed)), nor = pl * pa + bolsa * open * (1 - sl * sl * .6) * ancho(u) / kOnda + .05 * Math.sin(u * 14 + sl * 3 + seed) * open * Math.abs(sl);
        const x = lat * cs - nor * sn, y = lat * sn + nor * cs; v.copy(P[i]).addScaledVector(F.normals[i], x).addScaledVector(F.binormals[i], y); pos.push(v.x, v.y, v.z); if (kOnda == 1) { uv.push(u, j / nc); apl.push(pl / 1.2); } } } return new Float32Array(pos); };
  const pos = arma(1, 1), posB = arma(.45, 1.10);   // posB = la misma tela más tensa: menos pliegue, algo más abierta
  for (let i = 0; i < seg; i++) for (let j = 0; j < nc; j++) { const a = i * (nc + 1) + j, b = a + 1, c = a + nc + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const tan = new Float32Array(pos.length); for (let i = 0; i <= seg; i++) for (let j = 0; j <= nc; j++) { const a = (Math.min(i + 1, seg) * (nc + 1) + j) * 3, b = (Math.max(i - 1, 0) * (nc + 1) + j) * 3, o = (i * (nc + 1) + j) * 3; const x = pos[a] - pos[b], y = pos[a + 1] - pos[b + 1], z = pos[a + 2] - pos[b + 2], l = Math.hypot(x, y, z) || 1; tan[o] = x / l; tan[o + 1] = y / l; tan[o + 2] = z / l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aTan', new THREE.BufferAttribute(tan, 3)); g.setAttribute('aPl', new THREE.Float32BufferAttribute(apl, 1)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, matMembrana(colores[0], colores[1], colores[2], nf)); m.frustumCulled = false; m.renderOrder = 2; m.userData.C = { P, T: F.tangents, seg, cols: nc + 1, closed, posB, nudos }; return m;
}

// ---------------- MOVIMIENTO VIVO ----------------
// Cada obra tiene una columna (el trazo). La columna es una cadena de nodos con masa: resorte hacia su forma, acople con los vecinos
// (las deformaciones viajan), amortiguación, y una corriente de aire suave que nunca se repite. Cada material usa otras constantes.
const VOZ = { meta: 0, v: 0 }; const vivos = [];
const racha = t => .30 + 1.5 * Math.pow(vnoise(t * .19, 1.7, 4.2), 2);
function viento(x, y, z, t, o) { const f = .33; o.set(vnoise(x * f + t * .11, y * f, z * f + 3) - .5, (vnoise(x * f, y * f - t * .15, z * f + 9) - .5) * .6 + .05, vnoise(x * f + 5, y * f + t * .09, z * f) - .5).multiplyScalar(2 * racha(t + x * .2)); }
const cr = (a, b, c, d, t) => .5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
function vivo(mesh, C, { n = 14, k = 5, kc = 30, amort = 1.3, aire = 1, tors = .6, kt = 3, estira = .05, ancla = true, libre = u => u, seed = 1, extra = null, voz = 1, abre = 0, ritmo = 1, k2 = 8, c2 = 1, sec = 1 }) {
  const g = mesh.geometry, at = g.attributes.position, p0 = at.array.slice(), n0 = g.attributes.normal.array.slice(), cols = C.cols, seg = C.seg;
  const d2 = new Float32Array(n * 3), v2 = new Float32Array(n * 3), d = new Float32Array(n * 3), v = new Float32Array(n * 3), th = new Float32Array(n), thv = new Float32Array(n), sc = new Float32Array(n), scv = new Float32Array(n), w = new THREE.Vector3(), wp = new THREE.Vector3(), rel = new THREE.Vector3(), ax = new THREE.Vector3();
  const o = { mesh, t: seed * 13.7, bump: 0,
    golpe(dx, dz, f) { o.bump = Math.max(o.bump, f); for (let j = ancla ? 1 : 0; j < n; j++) { const lb = libre(j / (n - 1)); v[j * 3] += dx * f * lb; v[j * 3 + 1] += .3 * f * lb; v[j * 3 + 2] += dz * f * lb; thv[j] += f * .8 * lb * Math.sin(j * 1.3 + seed); scv[j] += f * .5; } },
    paso(dt) { o.t += dt * ritmo; o.bump *= Math.exp(-dt * .5); const t = o.t, vz = Math.max(o.voz0 ? 0 : VOZ.v * voz, o.bump * .6); o.vz = vz; mesh.updateWorldMatrix(true, false);
      for (let j = ancla ? 1 : 0; j < n; j++) { const u = j / (n - 1), i = Math.round(u * seg), rig = k * (1 - .78 * u), lb = libre(u); wp.copy(C.P[i]).applyMatrix4(mesh.matrixWorld); viento(wp.x, wp.y, wp.z, t, w);
        for (let c = 0; c < 3; c++) { const a = j * 3 + c, lap = (j > 0 ? d[a - 3] : 0) + (j < n - 1 ? d[a + 3] : d[a]) - 2 * d[a]; const fz = -rig * d[a] + kc * lap + w.getComponent(c) * aire * lb * (1 + 1.2 * vz) + (c == 1 ? vz * .5 * lb : 0) - amort * v[a]; v[a] += fz * dt; }
        const lapT = (j > 0 ? th[j - 1] : 0) + (j < n - 1 ? th[j + 1] : th[j]) - 2 * th[j]; thv[j] += (-kt * th[j] + 12 * lapT + (vnoise(t * .27 + j * .31, seed, 2.2) - .5) * 2 * tors * lb * racha(t * .7 + 3) - amort * thv[j]) * dt;
        const meta = estira * (Math.sin(u * 7 - t * .9 + seed) * racha(t * .5 + 9) * .6 + vz * 2.2 * Math.exp(-Math.pow((u - ((t * .28) % 1.4)) * 4, 2)) + vz * .5); scv[j] += ((meta - sc[j]) * 22 - 5 * scv[j]) * dt; sc[j] += scv[j] * dt; }
      for (let a = ancla ? 3 : 0; a < n * 3; a++) { d[a] += v[a] * dt; if (d[a] > 1.6) { d[a] = 1.6; v[a] *= .5; } else if (d[a] < -1.6) { d[a] = -1.6; v[a] *= .5; } } for (let j = ancla ? 1 : 0; j < n; j++) th[j] += thv[j] * dt;
      for (let a = 0; a < n * 3; a++) { v2[a] += ((d[a] - d2[a]) * k2 - c2 * v2[a]) * dt; d2[a] += v2[a] * dt; } },
    deforma() { const t = o.t, A = at.array, pb = C.posB; const S = (arr, f, st = 1, off = 0) => { const j = Math.min(n - 2, Math.floor(f)), q = f - j, a = Math.max(j - 1, 0), b2 = Math.min(j + 2, n - 1); return cr(arr[a * st + off], arr[j * st + off], arr[(j + 1) * st + off], arr[b2 * st + off], q); };
      for (let i = 0; i <= seg; i++) { const u = i / seg, f = u * (n - 1), dx = S(d, f, 3, 0), dy = S(d, f, 3, 1), dz = S(d, f, 3, 2), ex = (S(d2, f, 3, 0) - dx) * sec, ey = (S(d2, f, 3, 1) - dy) * sec, ez = (S(d2, f, 3, 2) - dz) * sec, a = S(th, f), s = 1 + S(sc, f), cs = Math.cos(a), sn = Math.sin(a), P = C.P[i]; ax.copy(C.T[i]);
        const ten = pb ? Math.min(1.25, .35 + .35 * Math.sin(u * 5 - t * .33 + seed) * Math.min(1, racha(t * .4 + u * 2)) + abre * (o.vz || 0) * (.6 + .4 * Math.sin(Math.PI * u))) : 0;
        for (let j = 0; j < cols; j++) { const q = (i * cols + j) * 3; let x = p0[q], y = p0[q + 1], z = p0[q + 2]; if (pb) { x += (pb[q] - x) * ten; y += (pb[q + 1] - y) * ten; z += (pb[q + 2] - z) * ten; }
          rel.set(x - P.x, y - P.y, z - P.z); const dt2 = rel.dot(ax) * (1 - cs), cx = ax.y * rel.z - ax.z * rel.y, cy = ax.z * rel.x - ax.x * rel.z, cz = ax.x * rel.y - ax.y * rel.x;
          let X = P.x + dx + (rel.x * cs + cx * sn + ax.x * dt2) * s, Y = P.y + dy + (rel.y * cs + cy * sn + ax.y * dt2) * s, Z = P.z + dz + (rel.z * cs + cz * sn + ax.z * dt2) * s;
          { const q2 = j / (cols - 1), w = pb ? (q2 * 2 - 1) * (q2 * 2 - 1) : Math.pow(Math.cos(q2 * 6.2832), 2); X += ex * w; Y += ey * w; Z += ez * w; }
          if (extra) { const e = extra(u, j / (cols - 1) * 2 - 1, t); X += n0[q] * e; Y += n0[q + 1] * e; Z += n0[q + 2] * e; } A[q] = X; A[q + 1] = Y; A[q + 2] = Z; } }
      at.needsUpdate = true; g.computeVertexNormals();
      if (!pb && !o.sinNormales) { const nn = g.attributes.normal; for (let i = 0; i <= seg; i++) { const a = i * cols, b = a + cols - 1; const x = nn.getX(a) + nn.getX(b), y = nn.getY(a) + nn.getY(b), z = nn.getZ(a) + nn.getZ(b), l = Math.hypot(x, y, z) || 1; nn.setXYZ(a, x / l, y / l, z / l); nn.setXYZ(b, x / l, y / l, z / l); } } } };
  vivos.push(o); return o; }
// conducta de cada material (mismas ecuaciones, otras constantes): es la ficha que después se suma por material nuevo
const CONDUCTA = {
  fluido: { k2: 6, c2: .7, sec: 1.1, ritmo: .62, n: 14, k: 4.0, kc: 40, amort: .55, aire: .6, tors: 1.3, kt: 2.0, estira: .12, libre: u => .15 + u * u },          // lámina líquida: pesada, elástica, con inercia, se retuerce y se estira
  fibroso: { k2: 15, c2: 1.2, sec: 1.5, ritmo: 1.45, n: 12, k: 2.0, kc: 12, amort: 1.7, aire: 1.35, tors: .35, kt: 4, estira: .05, abre: .85, libre: u => .35 + .65 * Math.sin(Math.PI * u),   // tela liviana: sigue al aire, se frena enseguida
    extra: (u, sl, t) => { const r = racha(t * .6 + u * 3), b = Math.abs(sl); return (.035 * Math.sin(u * 9 - t * 1.7 + sl * 3.1) + .018 * Math.sin(u * 17 + sl * 7 - t * 2.9)) * r * (.25 + .75 * b * b) + .006 * VOZ.v * Math.sin(u * 46 - t * 12 + sl * 11); } },
};

// POROSO (versión 2, según la referencia): membrana fina doblada, calada como panal, con resina ámbar que deja pasar luz
function campoPanal(esc = 1, seed = 5, cuerpo = null, gros = 1, gcel = .105) {
  const B = [[0, .05, 0, .36], [.28, .25, .05, .27], [-.26, .2, -.06, .26], [.06, .5, .02, .26], [-.14, .70, .08, .18], [.34, .52, -.1, .16], [-.32, -.1, .1, .2]];
  const cell = (x, y, z, g, rr, k) => { let d = 1e9; const xi = Math.floor(x / g), yi = Math.floor(y / g), zi = Math.floor(z / g);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const X = xi + a, Y = yi + b, Z = zi + c; const cx = (X + .33 + .34 * hash3(X, Y, Z, k)) * g, cy = (Y + .33 + .34 * hash3(Y, Z, X, k + 1)) * g, cz = (Z + .33 + .34 * hash3(Z, X, Y, k + 2)) * g, r = g * rr * (.88 + .22 * hash3(X, Z, Y, k + 5)) * (.90 + .22 * vnoise(cx * 2.6 + k, cy * 2.6, cz * 2.6));
      d = Math.min(d, Math.hypot(x - cx, y - cy, z - cz) - r); } return d; };
  return (x, y, z) => { x /= esc; y /= esc; z /= esc; let d = 1e9; if (cuerpo) d = cuerpo(x, y, z); else for (const b of B) d = smin(d, Math.hypot(x - b[0], y - b[1], z - b[2]) - b[3], .18);
    d += (vnoise(x * 4 + seed, y * 4, z * 4) - .5) * .09; let sh = Math.abs(d + .028) - gros * (.0115 + .004 * vnoise(x * 6, y * 6 + 3, z * 6)); const d2 = Math.abs(d + .19 + .05 * Math.sin(x * 9 + y * 7)) - .013 * gros; sh = Math.min(sh, d2);
    if (sh > .06) return sh * esc; const g1 = cell(x, y, z, gcel, .56, seed); let f = smax(sh, -g1, .008); if (vnoise(x * 3.2 + seed, y * 3.2, z * 3.2) > .52) f = smax(f, -cell(x, y, z, .058, .50, seed + 9), .005); f += (vnoise(x * 55, y * 55, z * 55) - .5) * .006 + (vnoise(x * 120, y * 120, z * 120) - .5) * .003; return f * esc; };
}
// ---------------- materiales ----------------
const IR = { value: .5 };
const matFluido = (tinte, o = {}) => { const ir = o.ir ?? 1; o = Object.assign({}, o); delete o.ir; if (CAL == 'baja') Object.assign(o, { transmission: 0, transparent: true, opacity: .6, dispersion: 0, color: new THREE.Color(tinte) }); const mm_ = (m => (m.userData.fluido = true, m)); return mm_(peli(new THREE.MeshPhysicalMaterial(Object.assign({ color: 0xffffff, roughness: .035, metalness: 0, transmission: 1, thickness: .32, ior: 1.42, attenuationColor: new THREE.Color(tinte), attenuationDistance: .42,
  iridescence: 1, iridescenceIOR: 1.32, iridescenceThicknessRange: [140, 620], clearcoat: 1, clearcoatRoughness: .03, specularIntensity: 1, envMapIntensity: 1.6, dispersion: .35, side: THREE.DoubleSide }, o)), ir)); };
function peli(m, k) { delete m.ir; m.onBeforeCompile = s => { s.uniforms.uIr = IR; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uIr; varying vec3 vObjP;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ float nv=saturate(dot(normal,normalize(vViewPosition))); float ph=(1.-nv)*2.1+dot(normal,vec3(.42,.66,.21))*1.5+sin(vObjP.y*3.1+vObjP.x*2.3)*.22+sin(vObjP.z*4.+vObjP.y*1.7)*.15; vec3 film=.5+.5*cos(6.2831*(ph+vec3(0.,.33,.67))); film=mix(vec3(dot(film,vec3(.33))),film,1.25); totalEmissiveRadiance+=max(film,0.)*uIr*float(${k.toFixed(2)})*(.18+.82*pow(1.-nv,1.3)); }`); }; return m; }
const SSS = { value: .2 };
const PU = { uTime: FU.uTime, uVoz: { value: 0 } };
const nucleo = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .6, .3), fog: false, toneMapped: false });
const matPoroso = (UV = PU.uVoz) => { const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .24, clearcoat: .9, clearcoatRoughness: .15, envMapIntensity: 1.2, side: THREE.DoubleSide, transmission: .72, thickness: .09, ior: 1.5, attenuationColor: new THREE.Color('#ffcf88'), attenuationDistance: .38 });
  m.onBeforeCompile = s => { s.uniforms.uSSS = SSS; s.uniforms.uTime = PU.uTime; s.uniforms.uVoz = UV;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uVoz; varying float vResp;').replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec3 p=position; float el=.35+.65*(.5+.5*sin(p.x*5.1+1.3)*sin(p.y*4.3+.7)*sin(p.z*4.7+2.1));      // zonas más y menos elásticas
  float ola=sin(uTime*.82-length(p-vec3(0.,.15,0.))*3.4+.6*sin(uTime*.23));                           // la respiración sale del centro y viaja
  float resp=ola*.5+.5; resp=resp*resp*(3.-2.*resp); vResp=resp;
  transformed+=(p-vec3(0.,.15,0.))*((.050+.04*uVoz)*(resp-.4)*el+.13*uVoz*(.6+.4*el));
  transformed+=objectNormal*(.007*sin(dot(p,vec3(9.1,7.3,8.7))-uTime*1.3)*el+.010*uVoz*sin(p.y*14.-uTime*5.));
  transformed.x+=.018*sin(p.y*2.6+uTime*.41)*el; transformed.z+=.014*sin(p.y*3.1-uTime*.33+1.)*el; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSSS,uVoz; varying float vResp;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float nv=saturate(dot(normal,normalize(vViewPosition))); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.82,.52)*uSSS*(.30+1.5*pow(1.-nv,2.))*(.75+.5*vResp+.6*uVoz); }'); }; return m; };
const brasa = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .6, .3), fog: false, toneMapped: false });
const luzInterior = [], lejanas = [], EM = { v: 1 }, LI = { v: 1 }, POOL = { v: 0 }, POOLC = [];

// ---------------- escultura protagonista: una sola obra de tres materiales que conviven ----------------
// lámina holográfica (fluido) que sube como una llama lenta, corola calada de resina (poroso) de la que nace, y un velo (fibroso) tendido por detrás.
const prota = new THREE.Group(); prota.position.set(0, 0, -6.5); scene.add(prota);
function lamina(PTS, W, giro, tinte, o = {}) { const fase = o.fase || 0, radio = u => W * (.30 + .70 * Math.pow(Math.sin(Math.min(1, u * 1.25) * Math.PI * .86), .8)) * Math.pow(Math.max(0, Math.min(1, (1 - u) / .5)), .9) * (1 + .10 * Math.sin(u * 9 + fase)) + .001;
  const C = cinta(PTS, { seg: Math.round((o.seg || 560) * KQ), rad: Math.max(22, Math.round(96 * KQ)), radio, achat: u => (o.gr || .085) * (1 + .25 * Math.sin(u * 6 + fase)), giro, slab: .5, fold: .2 });
  const g = new THREE.Group(); const m = new THREE.Mesh(C.g, matFluido(tinte, { thickness: .30, attenuationDistance: 1.8, ir: .5, transmission: 1, dispersion: .9, roughness: .015 })); m.receiveShadow = true; g.add(m); vivo(m, C, Object.assign({ seed: 1 + fase }, CONDUCTA.fluido));
  const fil = cinta(PTS, { radio: u => (.007 + .004 * Math.sin(u * 40)) * Math.min(1, (1 - u) / .3) * Math.min(1, u / .12) + .0004, achat: () => 1, giro: 0, seg: 260, rad: 8 }); const fm = new THREE.Mesh(fil.g, brasa); g.add(fm); const vf = vivo(fm, fil, Object.assign({ seed: 1 + fase }, CONDUCTA.fluido)); vf.sinNormales = true;
  for (const u of (CAL == 'alta' ? [.25, .55, .8] : [])) { const L = new THREE.PointLight(0xffa878, 0, 5, 2); L.position.copy(C.curve.getPointAt(u)); g.add(L); luzInterior.push(L); } return g; }
let corola = null, tintesDe = null;
if (!Q.has('demo')) { } else if (Q.has('trazos')) { const R = rng(+Q.get('trazos') || 1);
  const trazo = (x0, z0, alto, n = 8) => { const P = []; let x = x0, z = z0, ax = (R() - .5) * 2, az = (R() - .5) * 2; for (let i = 0; i < n; i++) { P.push([x, .15 + alto * i / (n - 1) * (.8 + .4 * R()), z]); ax += (R() - .5) * 2.2; az += (R() - .5) * 2.2; x += ax * .32; z += az * .22; } return P; };
  prota.add(lamina(trazo(.4, 0, 3.2), .42, 1.2, '#d9e8ff'));
  const vt = membrana(trazo(1.6, -.5, 2.6, 7), { ancho: u => .7, onda: .08, giro: .15, seed: 3, plieg: 10, nudos: [0, .5, 1], bolsa: .25, nf: 180, colores: ['#ffd08a', '#7fd6c8', '#6a78ee'] }); prota.add(vt); vivo(vt, vt.userData.C, Object.assign({ seed: 4 }, CONDUCTA.fibroso));
  const t0 = performance.now(), tp = trazo(0, 0, 2.2, 6), cx = tp.reduce((a, p) => a + p[0], 0) / 6, cy = tp.reduce((a, p) => a + p[1], 0) / 6, cz = tp.reduce((a, p) => a + p[2], 0) / 6, A = tp.map(p => new THREE.Vector3(p[0] - cx, p[1] - cy, p[2] - cz)), ab = new THREE.Vector3(), ap = new THREE.Vector3();
  const cuerpo = (x, y, z) => { let d = 1e9; for (let i = 0; i < A.length - 1; i++) { ab.subVectors(A[i + 1], A[i]); ap.set(x - A[i].x, y - A[i].y, z - A[i].z); const t = Math.max(0, Math.min(1, ap.dot(ab) / ab.lengthSq())); d = smin(d, Math.hypot(ap.x - ab.x * t, ap.y - ab.y * t, ap.z - ab.z * t) - .30, .1); } return d; };
  const bb = new THREE.Box3().setFromPoints(A).expandByScalar(.42), ancho = bb.max.x - bb.min.x; const pm = new THREE.Mesh(poroso({ campo: campoPanal(1, 7, cuerpo, 1.25, .12), min: bb.min.toArray(), max: bb.max.toArray(), res: Math.min(240, Math.round(ancho / .0085)), colA: '#ffe6b4', colB: '#f7bd6c' }), matPoroso()); pm.position.set(cx - 1.7, cy, cz + .3); prota.add(pm);
  console.log('INFO poroso_desde_trazo_ms=' + (performance.now() - t0).toFixed(0) + ' vertices=' + pm.geometry.attributes.position.count);
} else {
  prota.add(lamina([[-.50, .05, -.05], [-.15, .85, .30], [.70, 1.45, .15], [.92, 2.25, -.30], [.25, 2.90, -.38], [-.40, 2.55, .02], [.00, 1.92, .36], [.72, 2.18, .30], [1.12, 2.95, .02], [.95, 3.75, -.15]], .50, 1.25, '#d9e8ff'));
  prota.add(lamina([[1.05, -.3, .55], [1.45, .45, .62], [1.28, 1.15, .32], [1.62, 1.75, .18]], .24, -1.1, '#ffe2c8', { fase: 2.4, seg: 300, gr: .13 }));
  const VP = [[-2.25, .55, .45], [-1.95, 1.45, -.55], [-.85, 2.45, -1.25], [.55, 2.95, -1.25], [1.75, 2.55, -.65], [2.35, 1.65, .10], [2.05, .75, .65]];
  const velo = membrana(VP, { ancho: u => .78 + .30 * Math.sin(u * Math.PI), onda: .085, giro: .12, seed: 3, plieg: 10, nudos: [0, .30, .64, 1], bolsa: .26, nf: 190, colores: ['#ffd08a', '#7fd6c8', '#6a78ee'] }); prota.add(velo); vivo(velo, velo.userData.C, Object.assign({ seed: 4 }, CONDUCTA.fibroso));
  const velo2 = membrana(VP.map(p => [p[0] * .9, p[1] * .93 + .05, p[2] * .86 + .12]), { ancho: u => .60 + .26 * Math.sin(u * Math.PI), onda: .07, giro: .12, seed: 6, plieg: 13, nudos: [0, .30, .64, 1], bolsa: .2, nf: 150, colores: ['#5fb8d8', '#8a8af2', '#ffd0a0'] }); prota.add(velo2); vivo(velo2, velo2.userData.C, Object.assign({ seed: 4.6 }, CONDUCTA.fibroso));
  corola = new THREE.Group(); const cm = new THREE.Mesh(poroso({ campo: campoPanal(.8, 5), min: [-.56, -.4, -.46], max: [.56, .78, .46], res: +Q.get('mc') || 180, colA: '#ffe6b4', colB: '#f7bd6c' }), matPoroso()); cm.castShadow = true; cm.receiveShadow = true; corola.add(cm);
  const L = new THREE.PointLight(0xffb070, 0, 5, 2); L.position.set(0, .15, 0); corola.add(L); luzInterior.push(L); const nuc = new THREE.Mesh(new THREE.SphereGeometry(.055, 24, 16), nucleo); nuc.position.copy(L.position); corola.add(nuc);
  corola.scale.setScalar(1.7); corola.position.set(-.85, .66, .25); corola.rotation.set(.2, .7, -.15); prota.add(corola);
}
// compañeras: otras obras a distintas distancias y escalas, con formas distintas entre sí
const PALC = { ambar: '#ffb060', coral: '#ff8a7a', agua: '#59d6c8', indigo: '#7a86f2', perla: '#f2ecff' };
const lejos = new THREE.Group(); scene.add(lejos); const faros = [], giran = [], vecina = new THREE.Group(), OBRAS = [], pulsos = []; let nPulso = 0;
function emiteEn(x, z, f) { const i = nPulso++ % 3; WU.uPo.value[i].set(x, z, T); WU.uPa.value[i] = f; pulsos.push({ de: -1, x, z, f, orden: 1, t0: T, dados: new Set() }); }
function emite(de, f, orden = 0) { const o = OBRAS[de]; if (!o) return; const i = nPulso++ % 3; WU.uPo.value[i].set(o.pos.x, o.pos.z, T); WU.uPa.value[i] = f; pulsos.push({ de, f, orden, t0: T, dados: new Set([de]) }); }
function arcoPoroso(res) { const A = [[-.42, -.12, 0], [-.40, .46, .03], [-.16, .88, 0], [.21, .91, -.03], [.44, .52, 0], [.50, -.12, .03]].map(p => new THREE.Vector3(...p)), ab = new THREE.Vector3(), ap = new THREE.Vector3();
  const cuerpo = (x, y, z) => { let d = 1e9; for (let i = 0; i < A.length - 1; i++) { ab.subVectors(A[i + 1], A[i]); ap.set(x - A[i].x, y - A[i].y, z - A[i].z); const t = Math.max(0, Math.min(1, ap.dot(ab) / ab.lengthSq())); d = smin(d, Math.hypot(ap.x - ab.x * t, ap.y - ab.y * t, ap.z - ab.z * t) - (.21 - .04 * Math.sin((i + t) * 1.3)), .08); } return d; };
  const g = new THREE.Group(); const m = new THREE.Mesh(poroso({ campo: campoPanal(1, 11, cuerpo, 1.5, .13), min: [-.74, -.2, -.36], max: [.82, 1.24, .36], res, colA: '#ffe6b4', colB: '#f7bd6c' }), matPoroso({ value: 0 })); m.castShadow = true; g.add(m);
  for (const p of [[-.4, .3, 0], [0, .86, 0], [.46, .3, 0]]) { const L = new THREE.PointLight(0xffb070, 0, 5, 2); L.position.set(...p); g.add(L); luzInterior.push(L); const br = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 12), nucleo); br.position.copy(L.position); g.add(br); } return g; }
if (VISTA == 'escena') {
  if (CAL == 'alta') { const arco = arcoPoroso(+Q.get('mc2') || 150); arco.scale.setScalar(3.8); arco.position.set(-95, 0, -120); arco.rotation.y = .75; lejos.add(arco); faros.push([arco.position, [1, .55, .22], 2.6]); }
  // obra vecina (otra persona): espiral de velo con una cinta de vidrio adentro. Es la que resuena con la protagonista.
  const v0 = vivos.length; const K = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI * 3.0, r = 1.25 * (1 - i / 17); K.push([Math.cos(a) * r, .45 + i * .30, Math.sin(a) * r]); }
  const cmb = membrana(K, { ancho: u => .72 * (1 - u * .45), onda: .08, giro: .2, seed: 8, plieg: 8, nudos: [0, .5, 1], bolsa: .22, colores: ['#8fe0d8', '#6a9af0', '#b78af0'], nf: 150, seg: 220, nc: 90 }); vecina.add(cmb); vivo(cmb, cmb.userData.C, Object.assign({ seed: 9, voz: 0 }, CONDUCTA.fibroso));
  const lv = lamina([[0, -.2, 0], [.35, .7, .25], [-.25, 1.5, .2], [.2, 2.3, -.2], [-.05, 3.2, 0]], .26, 1.6, '#e6fff4', { fase: 5, seg: 320, gr: .11 }); vecina.add(lv);
  for (let i = v0; i < vivos.length; i++) { vivos[i].voz0 = true; vivos[i].ob = 1; } vecina.position.set(-16, 0, -78); lejos.add(vecina); faros.push([vecina.position, [.45, .7, 1], 2.0]);
  tintesDe = (grp) => { const ms = []; grp.traverse(o => { const m = o.material; if (!m || ms.find(e => e.m == m)) return; if (m.uniforms && m.uniforms.uTk) ms.push({ m, t: 0 }); else if (m.userData.fluido) ms.push({ m, t: 1, c0: m.attenuationColor.clone(), d0: m.attenuationDistance }); else if (m.isMeshPhysicalMaterial && m.vertexColors) ms.push({ m, t: 2 }); });
    return (col, k) => { for (const e of ms) { if (e.t == 0) { e.m.uniforms.uTin.value.copy(col); e.m.uniforms.uTk.value = k; } else if (e.t == 1) { e.m.attenuationColor.lerpColors(e.c0, col, k * .55); e.m.attenuationDistance = e.d0 + (1.0 - e.d0) * k; e.m.emissive.copy(col).multiplyScalar(k * (CAL == 'baja' ? .22 : .04)); } else e.m.emissive.copy(col).multiplyScalar(k * .18); } }; };
  OBRAS.push({ pos: prota.position, col: new THREE.Color('#ffa550'), k: 0, tinte: tintesDe(prota) }, { pos: vecina.position, col: new THREE.Color('#3fd8c4'), k: 0, tinte: tintesDe(vecina) });
  // lazos de vidrio
  const lz = new THREE.Group(); for (let n = 0; n < 3; n++) { const K2 = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; K2.push([Math.cos(a) * (3.2 - n * .7), 3.4 + Math.sin(a) * (3.0 - n * .6) + .4 * Math.sin(a * 2 + n), Math.sin(a * 2 + n * 1.3) * 1.2]); }
    const C = cinta(K2, { closed: true, seg: 260, rad: 32, radio: u => .40 + .10 * Math.sin(u * 12.56 + n), achat: () => .3, giro: 2, slab: .6 }); const m = new THREE.Mesh(C.g, matFluido(['#bcd3ff', '#ffd9b0', '#c8b8ff'][n], { thickness: .3, attenuationDistance: .9, ir: .7 })); m.rotation.y = n * 1.1; lz.add(m); giran.push([m, .021 + n * .013, n * 2.1]); }
  lz.scale.setScalar(2); lz.position.set(74, 0, -150); lejos.add(lz); faros.push([lz.position, [1, .7, .4], 3.5]);
  // lejos: pocas obras grandes, cada una con su forma y su volumen (torre en espiral, portal, nudo, hojas gemelas, anillo, ola)
  const FORMAS = [
    (u, h) => [Math.cos(u * 9) * h * .22 * (1 - u * .6), u * h, Math.sin(u * 9) * h * .22 * (1 - u * .6)],
    (u, h) => [(u - .5) * h * .9, Math.sin(u * Math.PI) * h * .8, Math.sin(u * 6.283) * h * .08],
    (u, h) => { const a = u * 6.283; return [(Math.sin(a) + 2 * Math.sin(2 * a)) * h * .13, h * .5 + (Math.cos(a) - 2 * Math.cos(2 * a)) * h * .13, -Math.sin(3 * a) * h * .13]; },
    (u, h) => [Math.sin(u * 2.2) * h * .28, u * h, Math.cos(u * 1.6) * h * .1],
    (u, h) => { const a = u * 6.283; return [Math.cos(a) * h * .42, h * .48 + Math.sin(a) * h * .42, Math.sin(a * 2) * h * .06]; },
    (u, h) => [(u - .5) * h * 1.5, h * .28 + Math.sin(u * 9) * h * .16 * (1 - u * .4), Math.cos(u * 5) * h * .12] ];
  const PL = [[-150, -190, 20, 0], [-70, -310, 26, 4], [58, -230, 18, 1], [150, -340, 28, 2], [-300, -310, 30, 5]], TON = ['#e8c9a8', '#a9b8e8', '#e8b8a8', '#b8ded6', '#cdbce8', '#ead8b0'];
  PL.forEach(([x, z, h, tipo], i) => { const K3 = []; const cerr = tipo == 2 || tipo == 4; const nK = cerr ? 14 : 9; for (let j = 0; j < nK; j++) K3.push(FORMAS[tipo](cerr ? j / nK : j / (nK - 1), h));
    const C = cinta(K3, { closed: cerr, seg: 160, rad: 20, radio: u => h * (cerr ? .075 : .11 * Math.sin(Math.min(1, u * 1.05 + .1) * Math.PI) + .01), achat: u => .32 + .12 * Math.sin(u * 9 + i), giro: 1.6 + i * .3, slab: .6, fold: .15 }); const col = new THREE.Color(Object.values(PALC)[i % 5]).lerp(new THREE.Color(TON[i % TON.length]), .35);
    const m = new THREE.Mesh(C.g, new THREE.MeshPhysicalMaterial({ color: col, roughness: .22, metalness: .1, iridescence: 1, iridescenceIOR: 1.4, clearcoat: 1, envMapIntensity: 1.4, emissive: col.clone(), emissiveIntensity: 0, side: THREE.DoubleSide })); m.position.set(x, 0, z); m.rotation.y = i * 1.3; lejos.add(m); lejanas.push(m.material); giran.push([m, .01 + (i % 3) * .006, i * 1.3]);
 });
}

// ---------------- piezas de estudio (un material por vez) y compañeras lejanas ----------------
const estudio = new THREE.Group(); scene.add(estudio);
const piezas = {};
{ // fluido: lámina iridiscente plegada sobre sí misma + un aro de vidrio claro
  const K = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; K.push([Math.cos(a) * .30 * (1 + .3 * Math.sin(a * 2)), Math.sin(a) * .34 + .08 * Math.sin(a * 3), .18 * Math.sin(a * 2 + .6)]); }
  const C = cinta(K, { closed: true, seg: 520, rad: 96, radio: u => .21 + .05 * Math.sin(u * Math.PI * 4 + 1), achat: u => .14 + .05 * Math.sin(u * Math.PI * 6), giro: 3 });
  const g = new THREE.Group(); g.add(new THREE.Mesh(C.g, matFluido('#ffb7a6', { thickness: .10, attenuationDistance: .36, ir: 1.7, transmission: .86 })));
  const T2 = cinta(K.map(p => [p[0] * 1.25, p[1] * 1.2 - .02, -p[2] * 1.3]), { closed: true, seg: 400, rad: 48, radio: () => .035, achat: () => 1, giro: 0 }); g.add(new THREE.Mesh(T2.g, matFluido('#ffffff', { thickness: .07, attenuationDistance: 2, ir: .5 })));
  piezas.fluido = g; }
{ // fibroso: membrana que gira sobre sí misma
  const K = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; K.push([Math.cos(a) * .36, Math.sin(a) * .30 + .1 * Math.sin(a * 2), .2 * Math.cos(a * 2)]); }
  const g = new THREE.Group(); g.add(membrana(K, { closed: true, nc: 80, seg: 240, ancho: u => .22 + .06 * Math.sin(u * Math.PI * 4), onda: .05, k: 2, giro: 1, seed: 9, plieg: 9, nf: 110 })); piezas.fibroso = g; }
{ // poroso: panal ámbar
  const g = new THREE.Group(); const m = new THREE.Mesh(poroso({ campo: campoPanal(.8), min: [-.56, -.4, -.46], max: [.56, .78, .46], res: +Q.get('mc') || 170, colA: '#f6c06a', colB: '#e08a3c' }), matPoroso()); m.castShadow = true; m.receiveShadow = true; g.add(m);
  const L = new THREE.PointLight(0xffb070, 0, 4, 2); L.position.set(0, .15, 0); g.add(L); luzInterior.push(L); const br = new THREE.Mesh(new THREE.SphereGeometry(.06, 24, 16), nucleo); br.position.copy(L.position); g.add(br); piezas.poroso = g; }
if (VISTA == 'escena') { estudio.visible = false; prota.visible = true; }
else { prota.visible = false; const sel = Q.get('cam'); if (piezas[sel]) Object.keys(piezas).forEach(k => piezas[k].visible = k == sel); WU.uBase.value.set(0, 0, 999); piezas.fluido.position.set(-1.25, .95, -4.2); piezas.fibroso.position.set(0, .95, -4.2); piezas.poroso.position.set(1.3, .78, -4.2); }
Object.values(piezas).forEach(p => estudio.add(p));

// ---------------- hora del día ----------------
const L3 = (a, b, c, t) => t < .5 ? a + (b - a) * t * 2 : b + (c - b) * (t - .5) * 2, C3 = (a, b, c, t) => new THREE.Color().setRGB(L3(a[0], b[0], c[0], t), L3(a[1], b[1], c[1], t), L3(a[2], b[2], c[2], t));
function hora(t) { TT = t; SU.uT.value = t; const el = L3(2.4, -4.5, -14, t) * Math.PI / 180, az = -.60; SU.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  if (envRT) envRT.dispose(); { const xe = renderer.xr.enabled; renderer.xr.enabled = false; envRT = pmrem.fromScene(envScene, 0, .1, 100); renderer.xr.enabled = xe; } scene.environment = envRT.texture; scene.environmentIntensity = L3(1.0, 1.15, 2.2, t);
  const n = Math.max(0, (t - .5) * 2), tw = 1 - Math.abs(t - .5) * 2;
  if (t < .75) { sun.position.copy(SU.uSun.value).setY(Math.max(SU.uSun.value.y, .06)).multiplyScalar(20).add(prota.position); sun.color.copy(C3([1, .62, .36], [1, .42, .36], [1, .4, .4], t)); sun.intensity = L3(5.5, 1.3, 0, Math.min(t / .75 * .5, .5) * 2 > 1 ? 1 : t / .75); }
  else { sun.position.copy(SU.uMoon.value).multiplyScalar(20).add(prota.position); sun.color.setRGB(.62, .72, 1); sun.intensity = 1.1 * n; }
  sun.target.position.copy(prota.position).setY(1.2); sun.target.updateMatrixWorld();
  fill.position.set(6, 5, 4).add(prota.position); fill.target.position.copy(prota.position); fill.color.copy(C3([.6, .62, .95], [.45, .45, .9], [.5, .6, 1], t)); fill.intensity = L3(.5, .45, .5, t);
  scene.fog.color.copy(C3([.95, .58, .34], [.46, .28, .28], [.06, .10, .26], t)); scene.fog.density = L3(.0048, .0052, .0046, t);
  WU.uDeep.value.copy(C3([.10, .08, .16], [.035, .03, .10], [.008, .012, .05], t)); WU.uHaze.value.copy(C3([1.95, .85, .30], [1.0, .44, .20], [.11, .17, .40], t)); WU.uTinte.value.copy(C3([.80, .76, .84], [.72, .74, .90], [.70, .80, .98], t)); WU.uSunDir.value.copy(SU.uSun.value); WU.uSunCol.value.copy(C3([4, 2.2, 1.1], [.6, .2, .15], [0, 0, 0], t));
  const gl = 1; const LS = [[prota.position, [1, .62, .34], 2.2], ...faros]; for (let i = 0; i < 4; i++) { const f = LS[i]; if (f) { WU.uLp.value[i].set(f[0].x, f[0].z, f[2]); POOLC[i] = f[1]; } else WU.uLp.value[i].set(0, 9999, 1); }
  lejanas.forEach(m => m.emissiveIntensity = L3(.10, .38, 1.0, t));
  NIGHT.value = L3(.0, .10, .55, t); EM.v = L3(1.0, 1.7, 2.3, t); LI.v = L3(.12, .6, 1.25, t); POOL.v = L3(.02, .22, .6, t);
  renderer.toneMappingExposure = L3(.56, .80, 1.25, t); bloom.strength = L3(.05, .08, .13, t); IR.value = L3(.42, .30, .20, t); SSS.value = L3(.50, .55, .7, t);
  FU.uAmb.value.copy(C3([.62, .50, .44], [.40, .36, .50], [.14, .19, .40], t)); FU.uSunC.value.copy(sun.color).multiplyScalar(L3(1.6, .7, .5, t)); FU.uSunD.value.copy(sun.position).sub(prota.position).normalize(); FU.uGlow.value = L3(.03, .22, .55, t); FU.uOp.value = L3(.80, .80, .85, t); FU.uAdd.value = L3(.75, .6, .35, t); }

// ---------------- posproceso ----------------
const rt = new THREE.WebGLRenderTarget(W * SS, H * SS, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt); composer.setPixelRatio(SS); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, cam));
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; if(!(c.r==c.r)||!(c.g==c.g)||!(c.b==c.b)) c=vec3(0.); gl_FragColor=vec4(clamp(c,0.,9.),1.); }` }));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), .25, .45, 1.6); composer.addPass(bloom);
composer.addPass(new OutputPass());
const final = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uSeed: { value: 0 }, uAsp: { value: W / H } }, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSeed,uAsp; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uSeed)*43758.5453); }
void main(){ vec2 c=vUv-.5; float r2=dot(c*vec2(1.,1./uAsp)*1.15,c*vec2(1.,1./uAsp)*1.15);
 vec3 col; col.r=texture2D(tDiffuse,vUv+c*r2*.006).r; col.g=texture2D(tDiffuse,vUv).g; col.b=texture2D(tDiffuse,vUv-c*r2*.006).b;
 col=mix(col,col*col*(3.-2.*col),.5); float lum=dot(col,vec3(.3,.59,.11)); col=mix(vec3(lum),col,1.04); col*=1.-smoothstep(.10,.62,r2)*.5; float g=(h(gl_FragCoord.xy)+h(gl_FragCoord.xy*1.7+3.)-1.)*.022; col+=g; gl_FragColor=vec4(col,1.); }` });
composer.addPass(final);

// ---------------- cámara ----------------
function vista(v) { if (v == 'escena') { cam.fov = 46; cam.position.set(.7, 1.3, -1.0); cam.lookAt(-.9, 2.35, -6.5); }
  else if (v == 'media') { cam.fov = 36; cam.position.set(.5, 1.35, .6); cam.lookAt(-.75, 2.0, -6.5); }
  else if (v == 'cerca') { cam.fov = 30; cam.position.set(-1.9, 1.25, -2.2); cam.lookAt(.2, 1.75, -6.5); }
  else if (v == 'estudio') { cam.fov = 34; cam.position.set(2.6, 1.05, -.2); cam.lookAt(0, .92, -4.2); }
  else { const p = piezas[v].position; cam.fov = 24; cam.position.set(p.x - 1.3, p.y + .2, p.z + 2.4); cam.lookAt(p.x + .02, p.y + .04, p.z); }
  cam.updateProjectionMatrix(); }
vista(Q.get('cam') || VISTA); hora(TT);
let T = 0, cuadro = 0;
function frame(dt) { T += dt; cuadro++; WU.uTime.value = T; FU.uTime.value = T; final.uniforms.uSeed.value = T;
  VOZ.v += (VOZ.meta - VOZ.v) * (1 - Math.exp(-dt * (VOZ.meta > VOZ.v ? 2.2 : .9))); const vz = VOZ.v; MU.uVib.value = vz; PU.uVoz.value = vz;
  const tf0 = performance.now();
  if (dt > 0 && VISTA == 'escena') { const sub = (window.fisMs || 0) > 9 ? 1 : Math.max(1, Math.ceil(dt / (1 / 60))); for (const o of vivos) { for (let i = 0; i < sub; i++) o.paso(Math.min(dt / sub, 1 / 40)); o.deforma(); } }
  window.fisMs = performance.now() - tf0;
  if ((EST.fase == 'encuentro' || EST.fase == 'cierre') && EST.onda && VOZ.meta > .3 && !VOZ.alta && T - (VOZ.tUlt || -9) > 4) { VOZ.tUlt = T; emite(0, .9); } VOZ.alta = VOZ.meta > .3;
  for (const p of pulsos) { if (T - p.t0 > 16) continue; OBRAS.forEach((ob, k) => { if (p.dados.has(k)) return; const or = p.de < 0 ? p : OBRAS[p.de].pos, dx = ob.pos.x - or.x, dz = ob.pos.z - or.z, D = Math.hypot(dx, dz) + 1e-3; if (1.6 * (T - p.t0) >= D) { p.dados.add(k); const f = p.f * 1.5 / (1 + D * .06); vivos.filter(v => (v.ob || 0) == k).forEach((v, q) => v.golpe(dx / D, dz / D, f * (.6 + .5 * Math.sin(q * 2.3 + k)))); ob.bump = f; ob.tHit = T; if (p.de >= 0) ob.tcol = OBRAS[p.de].col; if (p.orden < 1) ob.eco = { t: T + .8, f: p.f * .6, o: p.orden + 1 }; } }); }
  OBRAS.forEach((ob, k) => { if (ob.eco && T >= ob.eco.t) { emite(k, ob.eco.f, ob.eco.o); ob.eco = null; } ob.bump = (ob.bump || 0) * Math.exp(-dt * .45); if (ob.tcol) { const meta = T - ob.tHit < 4.5 ? 1 : 0; ob.k += (meta - ob.k) * (1 - Math.exp(-dt * (meta ? .8 : .3))); ob.tinte(ob.tcol, ob.k); } });
  const SINC = Math.max(0, ...OBRAS.map(o => o.k || 0));
  if (OBRAS[0]) PU.uVoz.value = Math.max(vz, OBRAS[0].bump * .6);
  const resp = .5 + .5 * Math.sin(T * .82), em = EM.v * (1 + .5 * vz) * (USECOMP ? 1 : .6); brasa.color.setRGB(1 * em, .55 * em, .28 * em); const en = EM.v * (.75 + .35 * resp + .5 * vz); nucleo.color.setRGB(.55 * en, .30 * en, .13 * en);
  luzInterior.forEach((L, i) => L.intensity = LI.v * (.8 + .25 * Math.sin(T * .6 + i * 1.7) * (1 - SINC) + .7 * vz + .28 * SINC * (.5 + .5 * Math.sin(T * 1.9))));
  for (let i = 0; i < 4; i++) { let c = POOLC[i]; if (c) { const ob = ESP > 0 ? OBRAS[i] : null; let k = POOL.v * (.85 + .2 * Math.sin(T * (.5 + i * .13) + i * 2.1) + (i == 0 ? .7 * vz : 0)); if (OBRAS[i] && OBRAS[i].vis != null) k *= OBRAS[i].vis; if (ob) { k *= 1 + ESP * (.7 + 1.5 * (ob.k || 0) + 1.0 * (ob.bump || 0)); const m = ESP * .75; c = [c[0] + (ob.col.r * 1.3 + .2 - c[0]) * m, c[1] + (ob.col.g * 1.3 + .2 - c[1]) * m, c[2] + (ob.col.b * 1.3 + .2 - c[2]) * m]; } WU.uLc.value[i].setRGB(c[0] * k, c[1] * k, c[2] * k); } }
  for (const [m, w, f] of giran) m.rotation.y = f + T * w + .12 * Math.sin(T * w * 3 + f);
  if (corola) { corola.position.y = .66 + .025 * Math.sin(T * .41); corola.rotation.z = -.15 + .03 * Math.sin(T * .29 + 1); }
  if (window.sinRender) return; renderer.info.reset(); if (USECOMP && !renderer.xr.isPresenting) composer.render(); else renderer.render(scene, cam); }
// ================= RESONANCIAS 0.4: creación libre, voz, encuentro, guardado, sonido, métricas =================
// POROSO en tiempo real: tubo calado en el shader (instantáneo). Conserva la respiración. La versión de celdas reales queda para calidad alta.
const matPorosoVivo = (col, nu, nv, hund = 0) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uAmb: FU.uAmb, uSunC: FU.uSunC, uSunD: FU.uSunD, uGlow: FU.uGlow, uTime: FU.uTime, uVoz: PU.uVoz, uCol: { value: new THREE.Color(col) }, uTin: { value: new THREE.Color(1, 1, 1) }, uTk: { value: 0 }, uN: { value: new THREE.Vector2(nu, nv) }, uIn: { value: hund } },
  vertexShader: `uniform float uTime,uVoz,uIn; varying vec2 vUv; varying vec3 vN,vW; varying float vResp; void main(){ vUv=uv; vec3 p=position-normal*uIn; float el=.4+.6*(.5+.5*sin(p.x*5.1+1.3)*sin(p.y*4.3+.7)); float ola=sin(uTime*.82-uv.x*5.5+.6*sin(uTime*.23)); float r=ola*.5+.5; r=r*r*(3.-2.*r); vResp=r;
   p+=normal*((.045+.03*uVoz)*(r-.4)*el+.07*uVoz+.006*sin(dot(p,vec3(9.1,7.3,8.7))-uTime*1.3)); p.x+=.018*sin(p.y*2.6+uTime*.41)*el; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 uAmb,uSunC,uSunD,uCol,uTin; uniform float uGlow,uTk,uVoz; uniform vec2 uN; varying vec2 vUv; varying vec3 vN,vW; varying float vResp;
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){ vec2 g=vUv*uN; vec2 ci=floor(g), f=fract(g); float d1=9., big=0.;
 for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 o=vec2(float(i),float(j)); vec2 id=ci+o; id.y=mod(id.y,uN.y); vec2 c=o+.25+.5*vec2(h2(id),h2(id+7.3)); float r=.36+.22*h2(id+3.1); float d=length(f-c)-r; if(d<d1){ d1=d; big=r; } }
 float ext=smoothstep(0.,.03,vUv.x)*(1.-smoothstep(.94,1.,vUv.x)); if(d1<0.||ext<.3) discard;
 vec3 V=normalize(cameraPosition-vW), N=normalize(vN); if(!gl_FrontFacing) N=-N; float nv=max(dot(N,V),0.); vec3 L=normalize(uSunD);
 float borde=1.-smoothstep(0.,.16,d1); vec3 base=mix(uCol,uTin*(.7+.5*uCol),uTk*.5); base=mix(base,vec3(1.,.80,.50),.38); float canto=smoothstep(0.,.07,d1); base*=mix(.5,1.,canto)*mix(1.,1.18,smoothstep(.07,.16,d1)*(1.-smoothstep(.16,.3,d1)))*(gl_FrontFacing?1.:1.2);
 float dif=.5+.5*dot(N,L); vec3 col=base*(uAmb*1.5+uSunC*dif*.6)+uSunC*pow(max(dot(reflect(-V,N),L),0.),40.)*.5+base*pow(1.-nv,2.5)*(uAmb+.15);
 col+=base*vec3(1.,.88,.68)*(uGlow*1.0*(.6+.6*vResp)+.25*uVoz)*(gl_FrontFacing?.8:1.5);
 gl_FragColor=vec4(col,1.); }` });
// luz interior del poroso: un cuerpo suave adentro del calado, para que los poros dejen ver luz y no vacío
const matNucleoVivo = (col, hund) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, uniforms: { uGlow: FU.uGlow, uTime: FU.uTime, uVoz: PU.uVoz, uCol: { value: new THREE.Color(col).lerp(new THREE.Color('#ffd9a0'), .5) }, uIn: { value: hund } },
  vertexShader: `uniform float uTime,uIn,uVoz; varying float vF,vR; void main(){ float r=.5+.5*sin(uTime*.82-uv.x*5.5+.6*sin(uTime*.23)); r=r*r*(3.-2.*r); vR=r; vec3 p=position-normal*uIn*(1.-.25*r-.3*uVoz); vec4 w=modelMatrix*vec4(p,1.); vec3 N=normalize(mat3(modelMatrix)*normal), V=normalize(cameraPosition-w.xyz); vF=max(dot(N,V),0.); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 uCol; uniform float uGlow,uVoz; varying float vF,vR; void main(){ float k=(.10+uGlow*.9)*(.55+.55*vR+.4*uVoz)*pow(vF,1.6); gl_FragColor=vec4(uCol*k,1.); }` });
const PAL = { ambar: '#ffb060', coral: '#ff8a7a', agua: '#59d6c8', indigo: '#7a86f2', perla: '#f2ecff' };
const EST = { mat: 'fluido', col: 'ambar', fase: 'inicio', trazos: [], hechos: [], tFin: 0, tt: 1, toques: 0, tCierre: null }; let ESP = 0, PAUSA = false, fuegos = null, rotulo = null;
const blanco = new THREE.Color(1, 1, 1);
const EU = { uTime: FU.uTime, uS: { value: 1.4 }, uH: { value: innerHeight } }; let APA = 0; const CRECE = []; let insP = '';
{ const N = CAL == 'baja' ? 280 : 560, p = new Float32Array(N * 3), a = new Float32Array(N * 3); let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { const az = rnd() * 6.283, el = Math.asin(.03 + .97 * rnd()), R = 900; p[i * 3] = Math.cos(az) * Math.cos(el) * R; p[i * 3 + 1] = Math.sin(el) * R; p[i * 3 + 2] = Math.sin(az) * Math.cos(el) * R; a[i * 3] = .5 + rnd() * rnd() * 2.2; a[i * 3 + 1] = .3 + rnd() * 1.6; a[i * 3 + 2] = rnd() * 6.283; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aA', new THREE.BufferAttribute(a, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: EU,
    vertexShader: `attribute vec3 aA; uniform float uTime,uS,uH; varying float vI; varying float vD; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float tw=.55+.45*sin(uTime*aA.y*1.7+aA.z); float des=pow(max(0.,sin(uTime*aA.y*.21+aA.z*3.)),36.); vI=uS*(.4*tw+1.5*des)*aA.x; vD=des; gl_PointSize=clamp(uH*.0045*aA.x*(1.+2.4*des),1.5,uH*.022); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vI; varying float vD; void main(){ vec2 c=gl_PointCoord-.5; float r=dot(c,c)*4.; float g=exp(-r*9.); float cr=vD*(exp(-abs(c.x)*40.)+exp(-abs(c.y)*40.))*exp(-r*2.5); gl_FragColor=vec4(vec3(.85,.9,1.)*vI*(g+cr),1.); }` })); m.frustumCulled = false; m.renderOrder = -5; scene.add(m); }
// luces que despierta la persona al tocar el agua: quedan en el mar hasta el final
const DESP = { n: 0, N: 96, p: new Float32Array(288), a: new Float32Array(288), c: new Float32Array(288), u: { uTime: FU.uTime, uK: { value: 1.3 }, uH: { value: innerHeight } } };
{ for (let i = 0; i < 96; i++) DESP.a[i * 3] = 1e9; const g = DESP.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(DESP.p, 3)); g.setAttribute('aA', new THREE.BufferAttribute(DESP.a, 3)); g.setAttribute('color', new THREE.BufferAttribute(DESP.c, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: DESP.u,
    vertexShader: `attribute vec3 aA; attribute vec3 color; uniform float uTime,uK,uH; varying vec3 vC; void main(){ float e=uTime-aA.x; float v=smoothstep(0.,2.2,e); vec3 pp=position; pp.y+=min(max(e,0.),4.)*.22*aA.y+.14*sin(uTime*.8+aA.z); pp.x+=.12*sin(uTime*.5+aA.z*2.); vec4 mv=modelViewMatrix*vec4(pp,1.); float d=-mv.z; vC=color*v*uK*(.72+.28*sin(uTime*1.3*aA.y+aA.z))*(1.+1.8*exp(-max(e,0.)*.5)); gl_PointSize=clamp(aA.y*uH*1.2/d,3.,uH*.04); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 c=gl_PointCoord-.5; float r=dot(c,c)*4.; float g=exp(-r*5.)*.85+exp(-r*26.)*.5; if(g<.01) discard; gl_FragColor=vec4(vC*g,1.); }` })); m.frustumCulled = false; scene.add(m); }
function despierta(x, z) { const cs = Object.values(PAL); for (let k = 0; k < 3; k++) { const i = DESP.n++ % DESP.N, an = Math.random() * 3.1416, r = 1.5 + Math.random() * 7 + k * 2; DESP.p[i * 3] = x + Math.cos(an) * r; DESP.p[i * 3 + 1] = .22; DESP.p[i * 3 + 2] = z - Math.sin(an) * r - 1; DESP.a[i * 3] = T + k * .4; DESP.a[i * 3 + 1] = .5 + Math.random() * .8; DESP.a[i * 3 + 2] = Math.random() * 6.283; const c = new THREE.Color(cs[Math.floor(Math.random() * cs.length)]).lerp(new THREE.Color('#ffc880'), .15 + .3 * Math.random()); DESP.c[i * 3] = c.r; DESP.c[i * 3 + 1] = c.g; DESP.c[i * 3 + 2] = c.b; nota(8 + k * 2 + Math.floor(Math.random() * 2), 'estrella', { g: .5, x: DESP.p[i * 3], y: 1, z: DESP.p[i * 3 + 2], t: AC ? AC.currentTime + .25 + k * .4 : 0 }); }
  DESP.g.attributes.position.needsUpdate = DESP.g.attributes.aA.needsUpdate = DESP.g.attributes.color.needsUpdate = true; }
// ---- materia nueva: BRASAS. Partículas incandescentes que suben despacio alrededor del gesto. No es fuego: es calor que flota.
function brasas(pts, esc, col, L, seed, ob) { const N = Math.round(Math.min(1500, Math.max(160, L * 260)) * (CAL == 'baja' ? .5 : 1)), P = new Float32Array(N * 3), A = new Float32Array(N * 4), Cc = new Float32Array(N * 3); let sd = 31 + seed * 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, c2 = col.clone().lerp(new THREE.Color('#fff2d8'), .6), cc = new THREE.Color();
  for (let i = 0; i < N; i++) { const u = rnd(), f = u * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(f)), t = f - k, q = rnd(), rr = esc * .34 * Math.pow(q, .6) * (.45 + .55 * Math.sin(u * Math.PI)) + .015, an = rnd() * 6.283, h = rnd() - .5;
    P[i * 3] = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t + Math.cos(an) * rr; P[i * 3 + 1] = Math.max(.05, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t + h * rr * .6); P[i * 3 + 2] = pts[k][2] + (pts[k + 1][2] - pts[k][2]) * t + Math.sin(an) * rr;
    A[i * 4] = rnd(); A[i * 4 + 1] = .3 + rnd() * .9; A[i * 4 + 2] = .5 + rnd() * 1.3; A[i * 4 + 3] = rr; cc.copy(c2).lerp(col, Math.pow(q, .6)); Cc[i * 3] = cc.r; Cc[i * 3 + 1] = cc.g; Cc[i * 3 + 2] = cc.b; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aA', new THREE.BufferAttribute(A, 4)); g.setAttribute('color', new THREE.BufferAttribute(Cc, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: FU.uTime, uH: EU.uH, uVz: ob ? { value: 0 } : PU.uVoz, uEsc: { value: esc }, uTk: { value: 0 }, uTin: { value: new THREE.Color() } },
    vertexShader: `attribute vec4 aA; attribute vec3 color; uniform float uTime,uH,uVz,uEsc,uTk; uniform vec3 uTin; varying vec3 vC; void main(){ float s=fract(aA.x+uTime*aA.y*.11); vec3 pp=position; pp.y+=s*uEsc*(.9+uVz*.8); pp.x+=sin(uTime*aA.y*.9+aA.x*40.)*.05*(.4+s); pp.z+=cos(uTime*aA.y*.7+aA.x*31.)*.05*(.4+s); float vida=pow(sin(3.14159*s),.6); float fl=.7+.3*sin(uTime*aA.y*6.+aA.x*90.); vC=mix(color,uTin,uTk*.6)*vida*fl*(3.2+uVz*1.6); vec4 mv=modelViewMatrix*vec4(pp,1.); gl_PointSize=clamp(aA.z*uH*.042*(1.-.5*s)/-mv.z,2.,uH*.04); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 c=gl_PointCoord-.5; float r=dot(c,c)*4.; float g=exp(-r*5.)*.7+exp(-r*24.)*.6; if(g<.01) discard; gl_FragColor=vec4(vC*g,1.); }` })); m.frustumCulled = false; return m; }
// ---- el encuentro se ve: partículas de cada fuego viajan hacia el otro, y después se juntan en el medio, donde nace lo nuevo
const PT = { uTime: FU.uTime, uH: EU.uH, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uM: { value: new THREE.Vector3() }, uF: { value: 0 }, uC: { value: 0 }, uCA: { value: new THREE.Color() }, uCB: { value: new THREE.Color() } }; let puente = null, semilla = null;
function armaPuente() { if (puente) return; const N = CAL == 'baja' ? 320 : 700, a = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) a[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aA', new THREE.BufferAttribute(a, 4));
  puente = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: PT,
    vertexShader: `attribute vec4 aA; uniform float uTime,uH,uF,uC; uniform vec3 uA,uB,uM,uCA,uCB; varying vec3 vC; void main(){ float dir=step(.5,aA.y); float s=fract(aA.x+uTime*(.05+.04*aA.z)); vec3 a=mix(uA,uB,dir), b=mix(uB,uA,dir); vec3 lado=normalize(cross(b-a,vec3(0.,1.,0.))); vec3 ctrl=(a+b)*.5+vec3(0.,1.1+.7*aA.z,0.)+lado*(.9+(aA.w-.5)*.7); vec3 p=mix(mix(a,ctrl,s),mix(ctrl,b,s),s); p+=vec3(sin(uTime*.9+aA.x*50.),cos(uTime*.7+aA.x*37.),sin(uTime*.6+aA.x*23.))*.07; float cv=smoothstep(aA.w*.6,aA.w*.6+.4,uC); float an=uTime*(.5+aA.z)+aA.x*6.283; float rr=(.25+.9*aA.z)*(1.-.5*uC); vec3 q=uM+vec3(cos(an)*rr,(aA.w-.5)*1.4+.2*sin(an*.7),sin(an)*rr); p=mix(p,q,cv); float al=mix(sin(3.14159*s),1.,cv)*step(fract(aA.x*7.31),uF)*min(1.,uF*3.); vec3 c=mix(uCA,uCB,dir); c=mix(c,(uCA+uCB)*.6,cv*.7); vC=c*al*(2.2+.5*sin(uTime*3.+aA.x*80.))*mix(1.,.38,cv); vec4 mv=viewMatrix*vec4(p,1.); gl_PointSize=clamp(uH*.12*(.5+aA.z)/-mv.z,2.5,uH*.04); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 c=gl_PointCoord-.5; float r=dot(c,c)*4.; float g=exp(-r*5.)*.8+exp(-r*24.)*.5; if(g<.01) discard; gl_FragColor=vec4(vC*g,1.); }` })); puente.frustumCulled = false; scene.add(puente);
  semilla = new THREE.Sprite(new THREE.SpriteMaterial({ map: manoS.material.map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false })); scene.add(semilla); }
function brote(pts, esc, col, seed) { const g = new THREE.Group(); let sd = 53 + seed * 13; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const mat = new THREE.MeshPhysicalMaterial({ color: col.clone().lerp(blanco, .18), roughness: .42, metalness: 0, sheen: 1, sheenRoughness: .4, sheenColor: col.clone().offsetHSL(.08, 0, .1), clearcoat: .5, emissive: col.clone(), emissiveIntensity: .30 });
  const punta = new THREE.MeshBasicMaterial({ color: col.clone().lerp(new THREE.Color('#fff4d6'), .55), toneMapped: false }), esf = new THREE.SphereGeometry(1, 10, 8);
  const rama = (P, r0, nivel) => { const C = cinta(P, { seg: nivel ? 26 : 70, rad: nivel ? 6 : 9, radio: u => Math.max(.004, r0 * (1 - .82 * u) * (1 + .12 * Math.sin(u * 19 + seed))), achat: () => 1, giro: 0 }); const m = new THREE.Mesh(C.g, mat); m.castShadow = true; m.frustumCulled = false; g.add(m);
    const f = P[P.length - 1], y = new THREE.Mesh(esf, punta); y.position.set(f[0], f[1], f[2]); y.scale.setScalar(Math.max(.012, r0 * .55)); g.add(y);
    if (nivel >= 2) return; const n = nivel ? 1 + Math.floor(rnd() * 2) : Math.round(4 + 5 * esc);
    for (let i = 0; i < n; i++) { const u = nivel ? .35 + rnd() * .5 : .12 + .8 * (i + rnd() * .6) / n, o = C.curve.getPointAt(u), t = C.curve.getTangentAt(u), an = rnd() * 6.283, lat = new THREE.Vector3(Math.cos(an), .25 + rnd() * .5, Math.sin(an)).addScaledVector(t, .5).normalize(), L = esc * (nivel ? .22 + rnd() * .2 : .38 + rnd() * .5) * (1 - .4 * u), Q = [];
      for (let k = 0; k < 5; k++) { const w = k / 4; Q.push([o.x + lat.x * L * w + Math.sin(w * 3 + an) * L * .12, Math.max(.04, o.y + lat.y * L * w + L * .55 * w * w), o.z + lat.z * L * w + Math.cos(w * 3 + an) * L * .12]); } rama(Q, r0 * (nivel ? .5 : .42) * (1 - .5 * u) + .004, nivel + 1); } };
  rama(pts, .07 * esc + .012, 0); return g; }
function sigue() { if (EST.fase == 'crear') listo(); else if (EST.fase == 'voz') etapa('encuentro'); }
// ---- música: un mismo motivo que vuelve. Al principio lo tocan las estrellas, suelto; con Galeano lo canta una voz baja; al final suena entero.
const TEMA = [7, 9, 10, 9, 7, 5, 7, -1, 9, 10, 12, 10, 9, 7, 5, -1, 7, 9, 10, 12, 14, 12, 10, -1, 9, 10, 9, 7, 5, 7, 7, -1], MUS = { t: 0, i: 0, te: 0 };
function musica(f, te) { if (!AC || AC.state != 'running') return; const c = EST.luz || 0, dk = T < duck ? .5 : 1;
  if (f == 'bienvenida' && te > 1.5 && te < 52 && T > MUS.te) { MUS.te = T + (te < 12 ? 1.9 : te < 35 ? 1.1 : 2.4) + Math.random() * 2.4; const r = Math.random(); nota(9 + Math.floor(r * 6), 'estrella', { g: (.8 + .2 * r) * dk, x: (r - .5) * 14, y: 6, z: -10 - r * 6 }); }
  const modo = f == 'bienvenida' ? (te < 2 ? 0 : te < 35 ? 1 : 2) : f == 'crear' || f == 'voz' ? 3 : f == 'cierre' || f == 'fin' ? 4 : 0; if (!modo || T < MUS.t) return; MUS.t = T + [0, 2.8, 3.1, 5.2, 2.3][modo]; const gr = TEMA[MUS.i++ % TEMA.length]; if (gr < 0) return;
  if (modo == 1) nota(gr + 5, 'estrella', { g: 1 * dk, x: -4 + (MUS.i % 5) * 2, y: 5, z: -11 });
  else if (modo == 2) nota(gr, 'canto', { g: .45 * dk, x: -2, y: 3, z: -13 });
  else if (modo == 3) { if (!gesto) nota(gr - 5, 'canto', { g: .22 * dk, x: 3, y: 3, z: -16 }); }
  else { nota(gr, 'canto', { g: (.5 + .4 * c) * dk, x: prota.position.x, y: 3, z: prota.position.z - 3 }); if (MUS.i % 4 == 1) nota(gr - 10, 'canto', { g: (.4 + .3 * c) * dk, x: 0, y: 2, z: -12 }); if (c > .4 && MUS.i % 2 == 0) nota(gr + 5, 'estrella', { g: .7 * dk, x: 5, y: 10, z: -26 }); } }

// ---- PRUEBA ALTA: poroso de celdas reales desde un trazo libre, generado por partes (unos ms por cuadro) para no frenar la imagen
const TRAB = [];
function* porosoGen({ campo, min, max, sx, colA, colB }) { let tc = performance.now(); const LOTE = +Q.get('lote') || 6, pausa = () => performance.now() - tc > LOTE;
  const nx = Math.ceil((max[0] - min[0]) / sx), ny = Math.ceil((max[1] - min[1]) / sx), nz = Math.ceil((max[2] - min[2]) / sx);
  const V = new Float32Array((nx + 1) * (ny + 1) * (nz + 1)), I = (x, y, z) => x + (nx + 1) * (y + (ny + 1) * z);
  for (let z = 0; z <= nz; z++) for (let y = 0; y <= ny; y++) { for (let x = 0; x <= nx; x++) V[I(x, y, z)] = campo(min[0] + x * sx, min[1] + y * sx, min[2] + z * sx); if (pausa()) { yield; tc = performance.now(); } }
  const pos = [], idx = [], cache = new Map(); const co = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], ed = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  const vert = (x, y, z, e) => { const a = co[ed[e][0]], b = co[ed[e][1]], ia = I(x + a[0], y + a[1], z + a[2]), ib = I(x + b[0], y + b[1], z + b[2]), key = ia < ib ? ia * 4294967 + ib : ib * 4294967 + ia; let id = cache.get(key); if (id !== undefined) return id;
    const va = V[ia], vb = V[ib], t = va / (va - vb); id = pos.length / 3; pos.push(min[0] + (x + a[0] + (b[0] - a[0]) * t) * sx, min[1] + (y + a[1] + (b[1] - a[1]) * t) * sx, min[2] + (z + a[2] + (b[2] - a[2]) * t) * sx); cache.set(key, id); return id; };
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) { for (let x = 0; x < nx; x++) { let ci = 0; for (let k = 0; k < 8; k++) if (V[I(x + co[k][0], y + co[k][1], z + co[k][2])] < 0) ci |= 1 << k; if (!edgeTable[ci]) continue;
    for (let t = ci * 16; triTable[t] != -1; t += 3) idx.push(vert(x, y, z, triTable[t]), vert(x, y, z, triTable[t + 2]), vert(x, y, z, triTable[t + 1])); } if (pausa()) { yield; tc = performance.now(); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); yield; tc = performance.now();
  const n = pos.length / 3, nor = g.attributes.normal.array, col = new Float32Array(n * 3), cA = new THREE.Color(colA), cB = new THREE.Color(colB), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], d = .035; let ao = Math.min(1, Math.max(0, campo(x + nor[i * 3] * d, y + nor[i * 3 + 1] * d, z + nor[i * 3 + 2] * d) / d)); ao = Math.pow(ao, 1.2);
    const v = vnoise(x * 4, y * 4, z * 4); c.lerpColors(cA, cB, v * .5 + (1 - ao) * .35).multiplyScalar(.62 + .38 * ao); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; if ((i & 255) == 0 && pausa()) { yield; tc = performance.now(); } }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; }
function porosoReal(pts, r, col, g, grp, ob, seed) { let cx = 0, cy = 0, cz = 0; pts.forEach(q => { cx += q[0] / pts.length; cy += q[1] / pts.length; cz += q[2] / pts.length; }); cy -= .15;
  const P = pts.map(q => [q[0] - cx, q[1] - cy, q[2] - cz]), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; P.forEach(q => { for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], q[k] - r - .12); mx[k] = Math.max(mx[k], q[k] + r + .12); } });
  const cuerpo = (x, y, z) => { let d = 1e9; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9))), u = (i + t) / (P.length - 1); d = smin(d, Math.hypot(px - bx * t, py - by * t, pz - bz * t) - r * (.72 + .28 * Math.sin(u * 7 + seed)) * Math.min(1, u * 6 + .45, (1 - u) * 6 + .45), .1); } return d; };
  const cA = new THREE.Color('#ffe6b4').lerp(col, .30), cB = new THREE.Color('#f7bd6c').lerp(col, .42), t0 = performance.now();
  TRAB.push({ gen: porosoGen({ campo: campoPanal(1, 11 + seed, cuerpo, 1.7, .15), min: mn, max: mx, sx: +Q.get('vox') || (CAL == 'alta' ? .017 : .024), colA: cA, colB: cB }), cpu: 0, t0, fin(geo, cpu) { if (!g.parent) { geo.dispose(); return; }
    const m = new THREE.Mesh(geo, matPoroso(ob ? { value: 0 } : PU.uVoz)); m.position.set(cx, cy, cz); m.castShadow = true; m.frustumCulled = false; g.children.forEach(o => { if (o.userData.tubo) o.visible = false; }); g.add(m); OBRAS[ob].tinte = tintesDe(grp);
    MET.poroso = { segundos: +((performance.now() - t0) / 1000).toFixed(1), cpuMs: Math.round(cpu), vertices: geo.attributes.position.count }; } }); }
function trabaja() { const j = TRAB[0]; if (!j) return; const t = performance.now(), r = j.gen.next(); j.cpu += performance.now() - t; if (r.done) { TRAB.shift(); j.fin(r.value, j.cpu); } }
function agrega(pts, mat, colN, grp = prota, ob = 0) { const v0 = vivos.length, col = new THREE.Color(PAL[colN] || colN), g = new THREE.Group(); let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); const esc = Math.min(1.15, Math.max(.22, L / 4.6));
  if (mat == 'fluido') { const t = blanco.clone().lerp(col, .45); g.add(lamina(pts, .60 * esc, 1.1 + (pts.length % 3) * .3, '#' + t.getHexString(), { fase: v0, seg: 520, gr: .105 })); }
  else if (mat == 'fibroso') { const c2 = col.clone().lerp(blanco, .45), c3 = col.clone().offsetHSL(.16, 0, 0), c4 = col.clone().offsetHSL(-.10, 0, -.05), hx = c => '#' + c.getHexString(); let cx = 0, cy = 0, cz = 0; pts.forEach(q => { cx += q[0] / pts.length; cy += q[1] / pts.length; cz += q[2] / pts.length; });
    const m = membrana(pts, { ancho: u => (.36 + .20 * Math.sin(u * Math.PI)) * esc, onda: .085, giro: .14, seed: 3 + v0, plieg: 10, nudos: [0, .5, 1], bolsa: .14, nf: 180, colores: [hx(col), hx(c2), hx(c3)] }); g.add(m); vivo(m, m.userData.C, Object.assign({ seed: 4 + v0 }, CONDUCTA.fibroso));
    if (CAL != 'baja') { const m2 = membrana(pts.map(q => [cx + (q[0] - cx) * .9, cy + (q[1] - cy) * .93 + .05, cz + (q[2] - cz) * .86 + .12]), { ancho: u => (.27 + .15 * Math.sin(u * Math.PI)) * esc, onda: .07, giro: .12, seed: 6 + v0, plieg: 13, nudos: [0, .5, 1], bolsa: .11, nf: 150, colores: [hx(c3), hx(c4), hx(c2)] }); g.add(m2); vivo(m2, m2.userData.C, Object.assign({ seed: 4.6 + v0 }, CONDUCTA.fibroso)); } }
  else if (mat == 'brasas') g.add(brasas(pts, esc, col, L, v0, ob));
  else if (mat == 'brote') g.add(brote(pts, esc, col, v0));
  else { const r = .36 * esc, C = cinta(pts, { seg: Math.round(220 * KQ + 60), rad: Math.round(40 * KQ + 12), radio: u => r * (.75 + .25 * Math.sin(u * 7 + v0)) * Math.min(1, u * 8 + .35, (1 - u) * 8 + .35), achat: () => .9, giro: .4 }); const nv = Math.max(5, Math.round(6.283 * r / .14)), nu = Math.max(6, Math.round(L / .14)); const m = new THREE.Mesh(C.g, matPorosoVivo(col, nu, nv)); m.frustumCulled = false; m.userData.tubo = 1; g.add(m); g.userData.poroso = true; if (CAL != 'baja' && !Q.has('sinmc')) porosoReal(pts, r * 1.45, col, g, grp, ob, v0); const mi = new THREE.Mesh(C.g, matPorosoVivo(col.clone().multiplyScalar(.8), Math.round(nu * 1.45), Math.round(nv * 1.45), r * .2)); mi.frustumCulled = false; mi.userData.tubo = 1; g.add(mi);
    const ni = new THREE.Mesh(C.g, matNucleoVivo(col, r * .42)); ni.frustumCulled = false; ni.renderOrder = -1; g.add(ni); }
  for (let i = v0; i < vivos.length; i++) { vivos[i].ob = ob; if (ob) vivos[i].voz0 = true; } grp.add(g); OBRAS[ob].tinte = tintesDe(grp); OBRAS[ob].col = col; return { g, v0 }; }
function deshacer() { if (EST.fase != 'crear' || !EST.hechos.length) return; const h = EST.hechos.pop(); EST.trazos.pop(); prota.remove(h.g); h.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); vivos.splice(h.v0); OBRAS[0].tinte = tintesDe(prota); nota(3, h.m || 'fluido', { g: .25 }); ins(EST.trazos.length ? '' : 'Elegí una materia y dibujá en el aire.'); }
// ---- dibujo: el gesto en pantalla se lleva a un plano frente a la persona, con algo de profundidad
const ray = new THREE.Raycaster(), plano = new THREE.Plane(new THREE.Vector3(0, 0, 1), 6.5), tmp = new THREE.Vector3(); let gesto = null;
const lineaG = new THREE.BufferGeometry(); lineaG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3)); const linea = new THREE.Line(lineaG, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, toneMapped: false })); linea.frustumCulled = false; linea.visible = false; scene.add(linea);
function puntoEn(e) { const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam); return ray.ray.intersectPlane(plano, tmp) ? [tmp.x, Math.max(.12, tmp.y), tmp.z] : null; }
const PLU = { p: null, meta: null }, CN = 400, cintaG = new THREE.BufferGeometry(); cintaG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CN * 6), 3)); cintaG.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(CN * 4), 2));
{ const ix = []; for (let i = 0; i < CN - 1; i++) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } cintaG.setIndex(ix); }
const cintaM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(1, 1, 1) }, uT: { value: 0 } },
  vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 uC; uniform float uT; varying vec2 vU; void main(){ float e=1.-abs(vU.y*2.-1.); float a=pow(e,1.5)*(.30+.70*smoothstep(0.,.3,vU.x))*(.8+.2*sin(vU.x*46.-uT*5.)); gl_FragColor=vec4(mix(uC,vec3(1.),.35*pow(e,4.))*a*1.25,1.); }` });
const cintaV = new THREE.Mesh(cintaG, cintaM); cintaV.frustumCulled = false; cintaV.visible = false; cintaV.renderOrder = 6; scene.add(cintaV);
function cintaVe(G) { const n = Math.min(G.length, CN), a = cintaG.attributes.position, uv = cintaG.attributes.uv; if (n < 2) { cintaV.visible = false; return; } const o = G.length - n;
  for (let i = 0; i < n; i++) { const p = G[o + i], q0 = G[o + Math.max(0, i - 1)], q1 = G[o + Math.min(n - 1, i + 1)]; let tx = q1[0] - q0[0], ty = q1[1] - q0[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const u = i / (n - 1), w = (.035 + .075 * Math.sin(Math.PI * Math.min(1, u * 1.15))) * Math.min(1, (n - 1 - i) / 5 + .2) * Math.min(1, i / 3 + .25);
    a.setXYZ(i * 2, p[0] - ty * w, p[1] + tx * w, p[2]); a.setXYZ(i * 2 + 1, p[0] + ty * w, p[1] - tx * w, p[2]); uv.setXY(i * 2, u, 0); uv.setXY(i * 2 + 1, u, 1); }
  a.needsUpdate = true; uv.needsUpdate = true; cintaG.setDrawRange(0, (n - 1) * 6); cintaV.visible = true; cintaM.uniforms.uC.value.set(PAL[EST.col] || '#ffffff'); }
// la mano: una perla de luz que marca dónde se toca o se dibuja, con su luz sobre el agua
const MANO = { t: null, p: new THREE.Vector3(0, 1, -6), ut: -9, k: 0, agua: false };
const manoS = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,244,225,.85)'); g.addColorStop(.5, 'rgba(255,220,180,.22)'); g.addColorStop(1, 'rgba(255,220,180,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 })); sp.renderOrder = 7; sp.visible = false; scene.add(sp); return sp; })();
function apunta(e) { if (XR.on) return; const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam);
  if (EST.fase == 'crear') { if (ray.ray.intersectPlane(plano, tmp)) { MANO.t = [tmp.x, Math.max(.12, tmp.y), tmp.z]; MANO.agua = false; MANO.ut = T; } }
  else if (EST.fase != 'inicio' && ray.ray.intersectPlane(planoAgua, tmp) && tmp.distanceTo(cam.position) < 45) { MANO.t = [tmp.x, .04, tmp.z]; MANO.agua = true; MANO.ut = T; } }
function pasoMano(dt) { const ve = !XR.on && MANO.t && T - MANO.ut < 5 && EST.fase != 'fin'; MANO.k += ((ve ? 1 : 0) - MANO.k) * (1 - Math.exp(-dt * 5)); manoS.visible = MANO.k > .02; const L = WU.uLp.value[3], C = WU.uLc.value[3]; if (!manoS.visible) return;
  const o = gesto && PLU.p ? PLU.p : MANO.t; MANO.p.lerp(tmp.set(o[0], o[1], o[2]), 1 - Math.exp(-dt * 14)); manoS.position.copy(MANO.p); const s = (gesto ? .34 : .24) * (1 + .08 * Math.sin(T * 3)); manoS.scale.set(s, s, 1); manoS.material.opacity = MANO.k * .95;
  const c = cintaM.uniforms.uC.value.set(PAL[EST.col] || '#ffffff'), k = MANO.k * (gesto ? .9 : .5) / (1 + MANO.p.y * .35); L.set(MANO.p.x, MANO.p.z, .7 + MANO.p.y * .45); C.setRGB((.6 + .4 * c.r) * k, (.6 + .4 * c.g) * k, (.6 + .4 * c.b) * k);
  if (MANO.agua && !dedo.on) WU.uDedo.value.set(MANO.p.x, MANO.p.z, Math.max(WU.uDedo.value.z, .28 * MANO.k), 1); }
function pasoGesto(dt) { cintaM.uniforms.uT.value = T; if (!gesto || !PLU.meta) return; const k = 1 - Math.exp(-dt * 11); for (let i = 0; i < 3; i++) PLU.p[i] += (PLU.meta[i] - PLU.p[i]) * k; const u = gesto[gesto.length - 1];
  if (Math.hypot(PLU.p[0] - u[0], PLU.p[1] - u[1]) > .045 && gesto.length < 600) { trazoSuena(PLU.p, u); gesto.push(PLU.p.slice()); } cintaVe(gesto.concat([PLU.p])); }
renderer.domElement.addEventListener('pointerdown', e => { apunta(e); if (tocaAgua(e, 1)) return; if (EST.fase != 'crear' || EST.trazos.length >= 5) return; const p = puntoEn(e); if (p) { gesto = [p]; PLU.raw = [p.slice()]; PLU.p = p.slice(); PLU.meta = p.slice(); renderer.domElement.setPointerCapture(e.pointerId); } });
renderer.domElement.addEventListener('pointermove', e => { apunta(e); if (!gesto) { if (dedo.on) tocaAgua(e, 0); return; } const p = puntoEn(e); if (p) { PLU.meta = p.slice(); const u = PLU.raw[PLU.raw.length - 1]; if (Math.hypot(p[0] - u[0], p[1] - u[1]) > .03 && PLU.raw.length < 1500) PLU.raw.push(p.slice()); } });
// al soltar: el recorrido se suaviza, se reparte parejo a lo largo y gana algo de profundidad. Nada de tramos rectos ni quiebres.
function organico(G, k) { let P = G.map(q => q.slice()); for (let r = 0; r < 3; r++) { const Q = P.map(q => q.slice()); for (let i = 1; i < P.length - 1; i++) for (let c = 0; c < 3; c++) Q[i][c] = (P[i - 1][c] + 2 * P[i][c] + P[i + 1][c]) / 4; P = Q; }
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const Lt = S[S.length - 1], n = Math.min(18, Math.max(6, Math.round(Lt / .34))), pts = []; let j = 0;
  for (let i = 0; i < n; i++) { const d = Lt * i / (n - 1); while (j < S.length - 2 && S[j + 1] < d) j++; const t = (d - S[j]) / Math.max(1e-6, S[j + 1] - S[j]), x = P[j][0] + (P[j + 1][0] - P[j][0]) * t, y = P[j][1] + (P[j + 1][1] - P[j][1]) * t, fin = Math.min(1, i / 2, (n - 1 - i) / 2 + .4);
    pts.push([x - prota.position.x + .05 * Math.sin(d * 2.3 + k) * fin, Math.max(.12, y + .04 * Math.cos(d * 1.9 + k * 2) * fin), .55 * Math.sin(d * .9 + k * 1.7) * Math.min(1, i / 2)]); } return pts; }
const suelta = () => { dedo.on = false; if (!gesto) return; const G = PLU.raw || gesto; gesto = null; cintaV.visible = false; let Lg = 0; for (let i = 1; i < G.length; i++) Lg += Math.hypot(G[i][0] - G[i - 1][0], G[i][1] - G[i - 1][1]); if (G.length < 4 || Lg < .5) return;
  crea(organico(G, EST.trazos.length)); };
function crea(pts) { const t0 = performance.now(), hh = agrega(pts, EST.mat, EST.col); hh.m = EST.mat; EST.hechos.push(hh); CRECE.push({ g: hh.g, p: pts[0], t0: T }); hh.g.scale.setScalar(.03); EST.trazos.push({ p: pts.map(q => q.map(x => +x.toFixed(3))), m: EST.mat, c: EST.col }); MET.gesto = performance.now() - t0; frase(EST.trazos[EST.trazos.length - 1], prota.position); ins(EST.trazos.length >= 5 ? 'Tu fuego está completo. Tocá CONTINUAR.' : EST.trazos.length == 2 ? 'Cuando quieras, tocá CONTINUAR.' : ''); }
function gestoAuto() { if (EST.fase != 'crear' || EST.trazos.length >= 5) return; const n = EST.trazos.length, a = n * 2.4 + .7, x0 = Math.sin(a) * 1.3, pts = []; for (let i = 0; i < 8; i++) { const u = i / 7; pts.push([x0 + Math.sin(u * 3.1 + a) * .9 * (.4 + u), .25 + u * (2.2 + .5 * Math.cos(a)), .5 * Math.sin(u * 2.6 + a)]); } crea(pts); }
renderer.domElement.addEventListener('pointerup', suelta); renderer.domElement.addEventListener('pointercancel', suelta);
// ---- guardado: solo la receta de la obra (gestos, materia, color). Nada de voz. Respaldo local y nube compartida (Supabase).
const CLAVE = 'resonancias.vivo.v1', REAL = Q.has('real'); const guardadas = () => { try { return JSON.parse(localStorage.getItem(CLAVE) || '[]'); } catch (e) { return []; } };
const SB = 'https://udpiljwtpedlulzclbln.supabase.co/rest/v1/resonancias_obras', SK = 'sb_publishable_AKqdUSaPYdnPK5F2catqCg_czVejpDs'; // clave pública de solo lectura y alta; no es un secreto
const conTiempo = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
async function bajaNube() { if (Q.has('ejemplo') || Q.has('local')) return null; try { const r = await fetch(SB + '?select=receta,nombre,prueba,creada&order=creada.desc&limit=8' + (REAL ? '&prueba=eq.false' : ''), { headers: { apikey: SK } }); if (!r.ok) return null; return (await r.json()).filter(o => o.receta && Array.isArray(o.receta.trazos)).map(o => ({ trazos: o.receta.trazos, nombre: o.nombre, prueba: o.prueba })); } catch (e) { return null; } }
async function subeNube(o) { if (Q.has('local')) return false; try { const r = await fetch(SB, { method: 'POST', keepalive: true, headers: { apikey: SK, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ receta: { trazos: o.trazos }, nombre: o.nombre || null, prueba: !REAL, version: '0.3' }) }); return r.ok; } catch (e) { return false; } }
async function sincroniza() { const L = guardadas(); let n = 0; for (const o of L) if (!o.sub && !o.espera) { if (await subeNube(o)) { o.sub = true; n++; } } if (n) try { localStorage.setItem(CLAVE, JSON.stringify(L)); } catch (e) { } MET.nube = L.filter(o => o.sub).length + ' subidas de ' + L.length; return n; }
const NUBE = await conTiempo(bajaNube(), 2500);
const PREV = (NUBE && NUBE.length ? NUBE : Q.has('ejemplo') ? [] : guardadas().slice().reverse()); // obras anteriores, la más nueva primero
let anterior = null; function cargaAnterior() { if (!PREV.length) return false; const o = PREV[0]; anterior = o; for (let i = vivos.length - 1; i >= 0; i--) if (vivos[i].ob == 1) vivos.splice(i, 1); while (vecina.children.length) vecina.remove(vecina.children[0]); o.trazos.slice(0, 5).forEach(t => agrega(t.p, t.m, t.c, vecina, 1)); return true; }
function listo() { if (EST.fase != 'crear' || !EST.trazos.length) return; EST.tFin = T; try { const L = guardadas(); L.push({ v: 1, fecha: new Date().toISOString(), trazos: EST.trazos, espera: true }); localStorage.setItem(CLAVE, JSON.stringify(L.slice(-12))); MET.guardada = true; } catch (e) { MET.guardada = false; } etapa(SINMIC ? 'encuentro' : 'voz'); }
function cierraObra(nombre) { nombre = String(nombre || '').trim().slice(0, 24); let ok = false; try { const L = guardadas(), o = L[L.length - 1]; if (o && o.espera) { delete o.espera; if (nombre) { o.nombre = nombre; ok = true; } localStorage.setItem(CLAVE, JSON.stringify(L)); } } catch (e) { } sincroniza(); return ok; }
addEventListener('pagehide', () => { if (MET.guardada) cierraObra(''); });
const $ = i => document.getElementById(i); let tNar = -9;
const VOZA = {}, VID = { 'El agua te responde.': 'agua-toque', 'Eso no existía hasta recién.': 'crear-primero' }; let duck = -9;
function guia(t) { dice(t); cartel.n = t || ''; if (t) { const p = insP; ins(''); insP = p; } xrTexto(); const el = $('nar'); if (el) { if (t) { el.textContent = t; el.classList.add('ver'); } else el.classList.remove('ver'); } if (!t && insP) { const p = insP; insP = ''; ins(p); } }
const SINMIC = (() => { try { return !navigator.mediaDevices || (document.featurePolicy && !document.featurePolicy.allowsFeature('microphone')); } catch (e) { return false; } })();
function ins(t) { if (t && cartel.n) { insP = t; return; } insP = ''; cartel.i = (t || '').replace('Tocá el agua.', 'Acercá una mano al agua.').replace('tocá CONTINUAR', 'tocá CONTINUAR con un dedo').replace('Tocá CONTINUAR', 'Tocá CONTINUAR con un dedo').replace('Elegí una materia y dibujá en el aire.', 'Tocá una materia. Para dibujar, juntá el pulgar y el índice y mové la mano.'); xrTexto(); const el = $('ins'); if (!el) return; if (t) { el.textContent = t; el.classList.add('ver'); } else el.classList.remove('ver'); }
// ---- voz: solo el volumen del micrófono, nada se graba. Alternativa: mantener apretado DAR ALIENTO o la barra espaciadora.
let analizador = null, bufV = null, vozManual = 0, vozUso = 0, crece = 0; async function micro() { try { const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false } }); const src = AC.createMediaStreamSource(st); analizador = AC.createAnalyser(); analizador.fftSize = 512; bufV = new Float32Array(512); src.connect(analizador); MET.micro = 'activo'; } catch (e) { MET.micro = 'no disponible'; if (EST.fase == 'voz') etapa('encuentro'); } return MET.micro; }
addEventListener('keydown', e => { if (e.code == 'Space' && e.target.tagName != 'INPUT') { vozManual = 1; e.preventDefault(); } }); addEventListener('keyup', e => { if (e.code == 'Space') vozManual = 0; });
// ---- sonido: una sola escala para todo (re pentatónica), así cualquier gesto suena bien. Cada materia tiene su timbre.
const ESC = [0, 2, 4, 7, 9], FREC = g => 146.83 * Math.pow(2, Math.floor(g / 5) + ESC[((g % 5) + 5) % 5] / 12), grado = y => Math.max(0, Math.min(13, Math.round((y - .2) / 4.2 * 12)));
let AC = null, SON = null; function audioOn() { if (AC) return; AC = new (window.AudioContext || window.webkitAudioContext)(); const comp = AC.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(AC.destination); const out = AC.createGain(); out.gain.value = .55; out.connect(comp);
  const rev = AC.createConvolver(), ib = AC.createBuffer(2, AC.sampleRate * 3.2, AC.sampleRate); for (let c = 0; c < 2; c++) { const d = ib.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.6); } rev.buffer = ib; const wet = AC.createGain(); wet.gain.value = .42; rev.connect(wet); wet.connect(out);
  const bus = AC.createGain(); bus.connect(out); bus.connect(rev);
  const tono = (f, g0) => { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; g.gain.value = g0; o.connect(g); g.connect(out); o.start(); return g; };
  const nb = AC.createBuffer(1, AC.sampleRate * 3, AC.sampleRate), ch = nb.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  const soplo = (f, q) => { const s = AC.createBufferSource(); s.buffer = nb; s.loop = true; const b = AC.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const g = AC.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(out); s.start(); return g; };
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = .4; const mg = AC.createGain(); mg.gain.value = 0; lp.connect(mg); mg.connect(out); mg.connect(rev); const voces = ACORDES[0].map((f, i) => { const o = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain(); o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 1.004; g.gain.value = i == 0 ? .5 : .28; o.connect(g); o2.connect(g); g.connect(lp); o.start(); o2.start(); return [o, o2]; });
  SON = { bus, nb, lp, mg, voces, ac: 0, tAc: 0, mar: soplo(520, .5), por: soplo(430, 1.2), porT: tono(196, 0), fib: soplo(4600, .8), arm: tono(369.99, 0), arm2: tono(739.99, 0) };
  const l = AC.listener, d = new THREE.Vector3(); cam.getWorldDirection(d); if (l.positionX) { l.positionX.value = cam.position.x; l.positionY.value = cam.position.y; l.positionZ.value = cam.position.z; l.forwardX.value = d.x; l.forwardY.value = d.y; l.forwardZ.value = d.z; l.upY.value = 1; l.upX.value = 0; l.upZ.value = 0; } else { l.setPosition(cam.position.x, cam.position.y, cam.position.z); l.setOrientation(d.x, d.y, d.z, 0, 1, 0); } }
// una nota en el espacio. o: g (0 a 1), x y z (de dónde viene), t (cuándo), gota (toque de agua)
function nota(gr, mat, o = {}) { if (!AC || AC.state != 'running') return; MET.notas++; const t = Math.max(AC.currentTime, o.t || 0) + .015, f = FREC(gr), g = o.g ?? .6, out = AC.createGain(), pan = AC.createPanner(); pan.panningModel = CAL == 'baja' ? 'equalpower' : 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 7; pan.rolloffFactor = .6; pan.positionX.value = o.x ?? 0; pan.positionY.value = o.y ?? 1.5; pan.positionZ.value = o.z ?? -6.5; out.connect(pan); pan.connect(SON.bus);
  const osc = (tipo, fr, g0, a, d, f0) => { const os = AC.createOscillator(), gn = AC.createGain(); os.type = tipo; if (f0) { os.frequency.setValueAtTime(f0, t); os.frequency.exponentialRampToValueAtTime(fr, t + .09); } else os.frequency.value = fr; gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g0, t + a); gn.gain.setTargetAtTime(0, t + a, d / 3); os.connect(gn); gn.connect(out); os.start(t); os.stop(t + a + d * 2); };
  if (o.gota) { osc('sine', f * 4, .10 * g, .004, .32, f * 6.2); osc('sine', f * 2, .05 * g, .01, .5); }
  else if (mat == 'estrella') { osc('sine', f * 4, .05 * g, .3, 2.8); osc('sine', f * 8.02, .012 * g, .45, 2.2); osc('sine', f * 6, .012 * g, .02, .5); }
  else if (mat == 'canto') { osc('triangle', f * 2, .075 * g, .6, 3.2); osc('sine', f * 2.006, .06 * g, .7, 3.4); osc('sine', f * 4, .012 * g, .8, 2.5); }
  else if (mat == 'brote') { osc('triangle', f, .09 * g, .02, .9); osc('sine', f * 2, .05 * g, .03, 1.3); osc('sine', f * 3.01, .014 * g, .01, .4); }
  else if (mat == 'brasas') { osc('sine', f * 3, .07 * g, .01, .5); osc('triangle', f * 1.5, .04 * g, .05, 1.1); osc('sine', f * 6.02, .012 * g, .004, .2); }
  else if (mat == 'fluido') { osc('sine', f * 2, .15 * g, .07, 2.6); osc('sine', f * 2 * 2.756, .022 * g, .012, .9); osc('sine', f * 4.01, .018 * g, .12, 1.7); }
  else if (mat == 'fibroso') { osc('triangle', f, .06 * g, .3, 1.7); osc('sine', f * 2.003, .035 * g, .4, 1.9); const s = AC.createBufferSource(); s.buffer = SON.nb; s.loop = true; const b = AC.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f * 4; b.Q.value = 16; const gn = AC.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(.5 * g, t + .35); gn.gain.setTargetAtTime(0, t + .35, .5); s.connect(b); b.connect(gn); gn.connect(out); s.start(t, Math.random() * 2); s.stop(t + 3.2); }
  else { osc('sine', f, .20 * g, .004, .6); osc('sine', f * 3.98, .045 * g, .003, .16); osc('sine', f * .5, .07 * g, .004, .32); }
  setTimeout(() => { try { pan.disconnect(); } catch (e) { } }, 9000); }
// el gesto suena mientras se dibuja: altura = nota, velocidad = intensidad, materia = timbre, dirección = adorno
let tsAc = 0, tsT = 0, tsN = 0;
function trazoSuena(p, u) { tsAc += Math.hypot(p[0] - u[0], p[1] - u[1]); const paso = EST.mat == 'poroso' ? .30 : EST.mat == 'fibroso' ? .50 : .60; if (tsAc < paso) return; const ya = performance.now() / 1000, vel = tsAc / Math.max(.03, ya - tsT); tsAc = 0; tsT = ya; nota(grado(p[1]) + (p[0] - u[0] > 0 && tsN % 3 == 2 ? 2 : 0), EST.mat, { g: Math.min(1, .28 + vel * .07), x: p[0], y: p[1], z: -6.5 }); tsN++; }
// identidad sonora de una obra: sale de sus propios gestos (no se guarda aparte)
const melodia = trazos => trazos.flatMap(t => t.p.filter((q, i) => i % 2 == 0 || i == t.p.length - 1).map(q => ({ gr: grado(q[1]), m: t.m, x: q[0] }))).slice(0, 14);
function frase(tr, pos, g = .35, sep = .22) { if (!AC) return; melodia([tr]).forEach((n, i) => nota(n.gr, n.m, { g, t: AC.currentTime + .35 + i * sep, x: pos.x + n.x, y: 1.5, z: pos.z })); }
function gota(x, z, amp) { nota(5 + Math.floor((Math.abs(x * 3.1 + z * 1.7) % 1) * 8 + Math.abs(x + z)) % 8, '', { gota: 1, g: .35 + .5 * amp, x, y: 0, z }); }
const ACORDES = [[73.42, 220, 329.63, 369.99], [61.74, 185, 293.66, 440], [55, 220, 329.63, 493.88], [92.5, 220, 329.63, 440]]; // re, si menor, la, fa sostenido menor: todas notas de la escala
function suena(vz, SINC) { if (!SON) return; if (T - SON.tAc > 19) { SON.tAc = T; SON.ac = (SON.ac + 1) % 4; SON.voces.forEach((v, i) => { const f = ACORDES[SON.ac][i]; v[0].frequency.setTargetAtTime(f, AC.currentTime, 2.6); v[1].frequency.setTargetAtTime(f * 1.004, AC.currentTime, 2.6); }); } SON.mg.gain.setTargetAtTime(EST.fase == 'inicio' ? 0 : (.085 + .03 * ESP + .07 * (EST.luz || 0)) * (T < duck ? .45 : 1), AC.currentTime, T < duck ? .4 : (EST.fase == 'bienvenida' && T - ET.t0 < 12 ? 3 : 2)); SON.lp.frequency.setTargetAtTime(480 + 700 * ESP + 500 * (EST.luz || 0) + 250 * vz, AC.currentTime, 1.5); const hay = m => EST.trazos.some(t => t.m == m) ? 1 : 0, r = (.5 + .5 * Math.sin(T * .82 - 1.2)) ** 2, s = (g, v) => g.gain.setTargetAtTime(v, AC.currentTime, .15);
  s(SON.mar, .012 + .01 * racha(T * .3)); s(SON.por, hay('poroso') * (.02 + .10 * r * (1 + vz))); s(SON.porT, hay('poroso') * .02 * r); s(SON.fib, hay('fibroso') * (.006 + .02 * racha(T * 1.45)) * (1 + vz)); s(SON.arm, .035 * SINC); s(SON.arm2, .014 * SINC); }
// ---- tocar el agua
const planoAgua = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), dedo = { on: false, x: 0, z: 0, k: 0, ac: 0, ut: -9, up: -9 }; let nTo = 0;
function tocaAgua(e, baja) { if (!['bienvenida', 'agua', 'voz', 'encuentro', 'cierre', 'fin'].includes(EST.fase)) return false; if (baja) { dedo.on = true; dedo.nuevo = true; try { renderer.domElement.setPointerCapture(e.pointerId); } catch (_) { } } if (!dedo.on) return true;
  const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam); if (!ray.ray.intersectPlane(planoAgua, tmp) || tmp.distanceTo(cam.position) > 45) { dedo.fuera = true; return true; } dedo.fuera = false;
  if (!dedo.nuevo) dedo.ac += Math.hypot(tmp.x - dedo.x, tmp.z - dedo.z); dedo.x = tmp.x; dedo.z = tmp.z; const dtm = T - dedo.ut;
  if (dedo.nuevo || (dedo.ac > .32 && dtm > .08)) { const amp = dedo.nuevo ? .8 : Math.max(.35, Math.min(1, .3 + dedo.ac / Math.max(.05, dtm) * .1)); WU.uTo.value[nTo++ % 8].set(dedo.x, dedo.z, T, amp); dedo.ac = 0; dedo.ut = T; dedo.nuevo = false; gota(dedo.x, dedo.z, amp); EST.toques++; if (EST.toques == 1) EST.tToque = T; if (EST.fase == 'bienvenida' && T - ET.t0 > 35) { EST.tqB = (EST.tqB || 0) + 1; despierta(dedo.x, dedo.z); olaFuegos = T; ins(''); }
    if (EST.fase == 'encuentro' && T - dedo.up > 2.5) { dedo.up = T; emite(0, .85); EST.llamadas = (EST.llamadas || 0) + 1; if (EST.llamadas == 1) ins(''); } else if (EST.fase == 'cierre' && T - dedo.up > 3.5) { dedo.up = T; emiteEn(dedo.x, dedo.z, .45); EST.tqC = (EST.tqC || 0) + 1; olaFuegos = T; } } return true; }
// ---- métricas reales
const MET = { calidad: CAL, resolucion: Math.round(W * SS) + ' x ' + Math.round(H * SS), fps: 0, ms: 0, fisica: 0, triangulos: 0, llamadas: 0, gesto: 0, micro: 'sin pedir', notas: 0, lentos: 0, lentos0: 0, nube: NUBE ? NUBE.length + ' obras bajadas' : 'sin conexión, uso lo guardado acá' }; let nF = 0, tAc = 0, tHora = 0;
function mide(dtReal) { nF++; tAc += dtReal; if (tAc >= 1) { MET.fps = +(nF / tAc).toFixed(1); MET.ms = +(tAc / nF * 1000).toFixed(1); nF = 0; tAc = 0; MET.fisica = +window.fisMs.toFixed(1); MET.triangulos = renderer.info.render.triangles; MET.llamadas = renderer.info.render.calls; if (!Q.has('cal') && !Q.has('fija') && !XR.on && EST.fase != 'inicio' && MET.fps < 24 && (window.ESC || 1) > .42) { window.ESC = (window.ESC || 1) * (MET.fps < 12 ? .7 : .85); renderer.setPixelRatio(SS * window.ESC); composer.setPixelRatio(SS * window.ESC); MET.resolucion = Math.round(innerWidth * SS * window.ESC) + ' x ' + Math.round(innerHeight * SS * window.ESC); } if (EST.fase == 'inicio' && !Q.has('cal') && CAL != 'baja' && ++MET.lentos0 > 1 && MET.fps < 18 && !Q.has('fija')) { if (++MET.lentos >= 3) { sessionStorage.setItem('resonancias.cal', CAL == 'alta' ? 'media' : 'baja'); location.reload(); } } const el = $('met'); if (el && el.style.display == 'block') el.textContent = `etapa ${EST.fase} · calidad ${MET.calidad} · imagen ${MET.resolucion} · ${MET.fps} cuadros/s · ${MET.ms} ms · física ${MET.fisica} ms · ${(MET.triangulos / 1000).toFixed(0)} mil triángulos · ${MET.llamadas} llamadas · último gesto ${MET.gesto.toFixed(0)} ms · micrófono ${MET.micro} · nube: ${MET.nube}`; } }
// ---- etapas. Los tiempos son orientativos: casi todas avanzan por lo que hace la persona.
// 'n' = narración (la voz se graba cuando el guion esté aprobado; por ahora es texto). 'i' = indicación funcional.
const LIN = {
  bienvenida: [[14, 'n', 'Qué increíble pensar que, de alguna manera, todos venimos de las estrellas.'], [23, 'n', 'Compartimos un mismo origen y, sin embargo, no hay dos personas iguales.'], [32, 'n', ''], [36, 'n', 'Eduardo Galeano cuenta que, una vez, un hombre pudo mirar el mundo desde muy arriba.'], [44.5, 'n', 'Lo que descubrió fue «un mar de fueguitos».'], [50.5, 'n', ''], [51.5, 'i', 'Tocá el agua.'], [58, '*', ''], [59, 'n', 'No había dos iguales. Cada uno tenía su color, su intensidad, su manera de moverse.'], [69, 'n', 'Y algunos, al encontrarse, encendían algo en los demás.'], [75, '*', ''], [78, 'n', 'Pero este mar todavía no conoce tu fuego.'], [84, 'n', '¿Te animás a crearlo?'], [89, 'n', '']],
  agua: [],
  crear: [[.5, 'n', 'Dibujá en el aire. Dejá que tus manos encuentren su propia forma de hacerlo.'], [9, 'n', ''], [16, 'i', 'Elegí una materia y dibujá en el aire.']],
  voz: [[1, 'n', 'Si querés, hablale bajito. Tu fuego te escucha.'], [8, 'n', '']],
  encuentro: [[2, 'n', 'Alguien estuvo acá antes que vos.'], [7, 'n', 'No conocemos su nombre, pero podemos encontrarnos con algo que dejó.'], [15, 'n', 'Tocá el agua. Tu fuego lo va a llamar.'], [22, 'n', ''], [30, 'i', 'Tocá el agua.']],
  cierre: [[4, 'n', 'Algún día, otras manos se van a acercar a la luz que dejaste hoy.'], [13, 'n', 'Y quizás, sin conocerte, alguien descubra en ella algo que todavía no había imaginado.'], [23, 'n', ''], [27, 'n', 'A veces encendemos algo en otra persona sin darnos cuenta.'], [36, 'n', '¿Qué habrás encendido vos, sin saberlo?'], [44, 'n', ''], [52, 'n', 'Tu fuego ya es parte del mar.'], [59, 'n', ''], [108, '#', '']],
  fin: [] };
{ const ids = { bienvenida: ['inicio-1', 'inicio-2', 'bienvenida-1', 'bienvenida-2', 'bienvenida-3', 'bienvenida-4', 'bienvenida-5', 'bienvenida-6'], crear: ['crear-1'], voz: ['voz-1'], encuentro: ['encuentro-1', 'encuentro-2', 'encuentro-3'], cierre: ['cierre-1', 'cierre-2', 'cierre-huella-1', 'cierre-huella-2', 'cierre-3'] }; Object.entries(LIN).forEach(([f, L]) => { let k = 0; L.forEach(l => { if (l[1] == 'n' && l[2]) VID[l[2]] = ids[f][k++]; }); }); }
['Eso no existía antes de que llegaras.', 'Y ahora tiene vida propia.', 'Mirá lo que pasa… basta un encuentro para que algo cambie en los dos.', 'Y entre los dos nace algo que ninguno tenía.'].forEach((t, i) => { VID[t] = ['crear-nace', 'crear-vida', 'encuentro-cambio', 'encuentro-nace'][i]; });
function dice(t) { const a = t && VOZA[VID[t]]; if (!a) return; try { a.currentTime = 0; const p = a.play(); if (p && p.catch) p.catch(() => { MET.vozFalla = (MET.vozFalla || 0) + 1; }); MET.voz = (MET.voz || 0) + 1; duck = T + (a.duration || 4) + .4; } catch (e) { } }
if (!Q.has('sinvoz')) fetch('voz/lista.json?v=82', { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).then(L => L.forEach(id => { const a = new Audio('voz/' + id + '.mp3?v=82'); a.preload = 'auto'; a.addEventListener('error', () => { delete VOZA[id]; MET.vozFalla = (MET.vozFalla || 0) + 1; }); VOZA[id] = a; })).catch(() => { });
const ET = { t0: 0, n: 0 }; let SEQ = [], iSeq = 0, tCoro = 0, nCoro = 0;
function etapa(f) { EST.fase = f; ET.t0 = T; ET.n = 0; document.body.dataset.etapa = f; ins(''); if (f == 'encuentro') { EST.tFin = T; armaSeq(); } if (f == 'crear' || f == 'voz') guia(''); }
// la música del encuentro sale de las dos obras: primero contesta la anterior, después la propia, después se trenzan y aparece una tercera voz entre las dos
function armaSeq() { const A = melodia(EST.trazos), B = anterior ? melodia(anterior.trazos.slice(0, 5)) : [7, 9, 6, 4, 7, 5].map((gr, i) => ({ gr, m: i % 2 ? 'fluido' : 'fibroso', x: 0 })); const P = .56 + .05 * ((A.length + B.length) % 4); SEQ = []; iSeq = 0; let t = 16;
  B.forEach((n, i) => SEQ.push({ t: t + i * P * 2, q: 1, ...n, g: .5 })); t += B.length * P * 2 + 2.5; A.forEach((n, i) => SEQ.push({ t: t + i * P * 2, q: 0, ...n, g: .55 })); t += A.length * P * 2 + 2;
  for (let i = 0; t < 135; i++, t += P * 2) { const a = A[i % A.length], b = B[(i * 2 + 1) % B.length]; SEQ.push({ t, q: 0, ...a, g: .42 }, { t: t + P, q: 1, ...b, g: .40 }); if (i % 2 == 1) SEQ.push({ t: t + P * .5, q: 2, gr: Math.round((a.gr + b.gr) / 2), m: 'fluido', x: 0, g: .34 }); } SEQ.sort((x, y) => x.t - y.t); }
let kIntro = 2.3, olaFuegos = -99, nueva = null, HALOS = [], MON = 1;
// la mezcla: de un gesto de cada obra nace una tercera forma, con los colores de las dos. No reemplaza a ninguna.
function nace() { if (nueva) return; const g = new THREE.Group(), ob = OBRAS.length; OBRAS.push({ pos: g.position, col: new THREE.Color('#ffffff'), k: 0, vis: 1, tinte: () => { } });
  const A = EST.trazos, B = anterior && anterior.trazos && anterior.trazos.length ? anterior.trazos : EJ[0].trazos; if (!A.length) return;
  const re = (p, n) => { const o = []; for (let i = 0; i < n; i++) { const f = i / (n - 1) * (p.length - 1), k = Math.min(p.length - 2, Math.floor(f)), t = f - k; o.push([0, 1, 2].map(c => p[k][c] + (p[k + 1][c] - p[k][c]) * t)); } return o; };
  const cA = new THREE.Color(PAL[A[0].c] || '#ffffff'), cB = new THREE.Color(PAL[B[0].c] || '#ffffff');
  for (let i = 0; i < 2; i++) { const a = re(A[i % A.length].p, 9), b = re(B[i % B.length].p, 9), pts = a.map((q, j) => [(q[0] + b[j][0]) * .4, Math.max(.15, (q[1] + b[j][1]) * .46), (q[2] - b[j][2]) * .5]); agrega(pts, i ? B[0].m : A[0].m, '#' + cA.clone().lerp(cB, i ? .65 : .35).getHexString(), g, ob); }
  g.scale.setScalar(.001); scene.add(g); nueva = { g, t0: T }; [4, 7, 9].forEach((gr, i) => nota(gr, i == 1 ? B[0].m : A[0].m, { g: .5, x: (prota.position.x + vecina.position.x) / 2, z: -9, t: AC ? AC.currentTime + i * .5 : 0 })); }
function ciclo(dtReal) { trabaja(); const dt = Math.min(.05, dtReal), te = T - ET.t0, f = EST.fase;
  if (analizador) { analizador.getFloatTimeDomainData(bufV); let e = 0; for (let i = 0; i < 512; i++) e += bufV[i] * bufV[i]; VOZ.meta = Math.max(vozManual, Math.min(1, Math.sqrt(e / 512) * 11)); if (VOZ.meta < .05) VOZ.meta = vozManual; } else VOZ.meta = vozManual; if (XR.aliento) VOZ.meta = Math.max(VOZ.meta, 1);
  if (['inicio', 'bienvenida', 'agua', 'crear'].includes(f)) VOZ.meta = 0; if (VOZ.meta > .18) vozUso += dt;
  const L = LIN[f] || []; while (ET.n < L.length && te >= L[ET.n][0]) { const l = L[ET.n++]; if (l[1] == 'n') guia(l[2]); else if (l[1] == 'i') { const ya = f == 'bienvenida' ? EST.toques : f == 'crear' ? EST.trazos.length : f == 'encuentro' ? EST.llamadas : 0; if (!ya) ins(l[2]); } else if (l[1] == '+') nace(); else if (l[1] == '*') { olaFuegos = T; nota(9 + ET.n % 3, 'fluido', { g: .35, x: -8 + ET.n, z: -40 }); emiteEn(-6 + ET.n * 2, -30, .5); } else document.dispatchEvent(new Event('cierre')); }
  if (f == 'inicio') EST.rev = -1; else if (f == 'bienvenida') EST.rev = te < 35 ? -1 : Math.min(1, (te - 35) / 52) + .06 * (EST.tqB || 0); else EST.rev = 2; if (f == 'bienvenida' && te > 92) { ins(''); etapa('crear'); }
  { let a = f == 'inicio' ? 0 : f == 'bienvenida' ? Math.max(0, Math.min(1, (te - 42) / 40)) : 1; APA = a * a * (3 - 2 * a); lejos.visible = APA > .01; lejos.scale.y = Math.max(.001, APA); const sm = f == 'inicio' ? 1.3 : f == 'bienvenida' && te < 35 ? 1.7 : f == 'cierre' || f == 'fin' ? 1.3 : .9; EU.uS.value += (sm * L3(0, 0, 1, TT) - EU.uS.value) * (1 - Math.exp(-dt * .6)); DESP.u.uK.value = (1.2 + 1.8 * (EST.luz || 0)) * (.55 + .45 * L3(0, .3, 1, TT)); }
  for (let i = CRECE.length - 1; i >= 0; i--) { const c = CRECE[i]; let u = Math.min(1, (T - c.t0) / 1.8); u = 1 - Math.pow(1 - u, 3); const e = .03 + .97 * u; c.g.scale.setScalar(e); c.g.position.set(c.p[0] * (1 - e), c.p[1] * (1 - e), c.p[2] * (1 - e)); if (u >= 1) CRECE.splice(i, 1); }
  musica(f, te);
  if (f == 'agua') { if (EST.toques == 1 && !EST.dijoAgua) { EST.dijoAgua = true; ins(''); guia('El agua te responde.'); tNar = T; } if (EST.dijoAgua && tNar > 0 && T - tNar > 7) { guia(''); tNar = -9; } if ((EST.toques >= 5 && T - EST.tToque > 16) || te > 80) { guia(''); etapa('crear'); } }
  if (f == 'crear') { if (EST.trazos.length == 1 && !EST.dijoCrear) { EST.dijoCrear = true; guia('Eso no existía antes de que llegaras.'); tNar = T; } if (EST.dijoCrear && !EST.dijoVida && tNar > 0 && T - tNar > 6.5) { EST.dijoVida = true; guia('Y ahora tiene vida propia.'); tNar = T; } else if (EST.dijoVida && tNar > 0 && T - tNar > 7) { guia(''); tNar = -9; } }
  if (f == 'voz') { if (VOZ.v > .2 && T - (EST.tPad || 0) > .55 && EST.trazos.length) { EST.tPad = T; const M = melodia(EST.trazos), n = M[(EST.nPad = (EST.nPad || 0) + 1) % M.length]; nota(n.gr, n.m, { g: .2 + .5 * VOZ.v, x: prota.position.x + n.x, z: prota.position.z }); } if (te > (analizador ? 36 : 24) || (vozUso > 3 && te > 13)) etapa('encuentro'); }
  if (f == 'encuentro') { const ll = EST.llamadas || 0, meta = Math.min(1, .22 * Math.min(1, te / 10) + .26 * ll + Math.max(0, (te - 38) / 16)); EST.acer = (EST.acer || 0) + (meta - (EST.acer || 0)) * (1 - Math.exp(-dt * .45)); let ua = Math.min(1, EST.acer * 1.02); ua = ua * ua * (3 - 2 * ua); vecina.position.set(-16 + (-5.4 + 16) * ua, 0, -78 + (-9.8 + 78) * ua); ESP = Math.min(1, te / 20); ESP = ESP * ESP * (3 - 2 * ESP);
    if (!EST.onda && te > 19 && !ll) { EST.onda = true; emite(0, .9); }
    if (ll && !EST.calloI) { EST.calloI = true; ins(''); }
    if (!EST.llego && ua > .97) { EST.llego = T; EST.llA = ll; EST.tPul = T; emite(1, .8); armaPuente(); ins(''); guia('Mirá lo que pasa… basta un encuentro para que algo cambie en los dos.'); }
    if (EST.llego) { const tl = T - EST.llego; EST.flu = Math.min(1, tl / 14 + .12 * (ll - EST.llA)); if (tl > 8 && !EST.calloM) { EST.calloM = true; guia(''); }
      if (T - EST.tPul > 5.5 && !nueva) { EST.tPul = T; EST.nPul = (EST.nPul || 0) + 1; emite(EST.nPul % 2, .6); }
      if (!EST.conv && (EST.flu >= 1 || tl > 16)) EST.conv = T;
      if (EST.conv && !nueva && T - EST.conv > 5) { nace(); EST.llN = ll; if (nueva) guia('Y entre los dos nace algo que ninguno tenía.'); else EST.sinN = true; }
      if (nueva) { const tn = T - nueva.t0, mt = Math.min(1, tn / 16 + .12 * (ll - EST.llN)); nueva.k = (nueva.k || 0) + (mt - (nueva.k || 0)) * (1 - Math.exp(-dt * .6)); if (tn > 8 && !EST.calloN) { EST.calloN = true; guia(''); } if ((nueva.k > .94 && tn > 14) || tn > 30) { ins(''); guia(''); etapa('cierre'); } }
      else if (EST.sinN && T - EST.conv > 12) etapa('cierre'); }
    if (te > 150) { ins(''); etapa('cierre'); } }
  if (f == 'encuentro' || f == 'cierre' || f == 'fin') { const ts = T - EST.tFin, pos = [prota.position, vecina.position]; while (iSeq < SEQ.length && SEQ[iSeq].t <= ts) { const n = SEQ[iSeq++], p = n.q < 2 ? pos[n.q] : { x: (pos[0].x + pos[1].x) / 2, z: (pos[0].z + pos[1].z) / 2 }; nota(n.gr, n.m, { g: n.g * (f == 'encuentro' ? 1 : .3), x: p.x + n.x, z: p.z }); } }
  if (puente) { const enc = f == 'encuentro', kn = nueva ? Math.min(1, nueva.k || 0) : 0, mF = enc ? (EST.flu || 0) * (1 - .9 * kn * kn) : 0, mC = EST.conv ? Math.min(1, (T - EST.conv) / 8) : 0; PT.uF.value += (mF - PT.uF.value) * (1 - Math.exp(-dt * 1.2)); PT.uC.value = mC * mC * (3 - 2 * mC); PT.uA.value.copy(prota.position).y = 1.5 * MON; PT.uB.value.copy(vecina.position).y = 1.9; PT.uM.value.set((prota.position.x + vecina.position.x) / 2, 1.3, (prota.position.z + vecina.position.z) / 2 - 1.4); PT.uCA.value.copy(OBRAS[0].col); PT.uCB.value.copy(OBRAS[1].col); puente.visible = PT.uF.value > .004;
    const so = PT.uC.value * (1 - kn) * PT.uF.value; semilla.visible = so > .01; semilla.position.copy(PT.uM.value); semilla.scale.setScalar(.8 + 2.2 * PT.uC.value); semilla.material.opacity = so * .8; semilla.material.color.copy(OBRAS[0].col).lerp(OBRAS[1].col, .5); }
  if (EST.fase == 'cierre' && EST.tCierre == null) EST.tCierre = T;
  if (f == 'cierre' || f == 'fin') { ESP = 1; const tc = T - EST.tCierre, u = Math.min(1, tc / 62), e = u * u * (3 - 2 * u); prota.position.set(-1.6 * e, 0, -6.5 - 9 * e); vecina.position.set(-5.4 - 2.5 * e, 0, -9.8 - 10 * e); WU.uBase.value.copy(prota.position); WU.uLp.value[0].x = prota.position.x; WU.uLp.value[0].y = prota.position.z; WU.uLp.value[1].x = vecina.position.x; WU.uLp.value[1].y = vecina.position.z; if (rotulo) { rotulo.position.x = vecina.position.x; rotulo.position.z = vecina.position.z; }
    otras.forEach((o, i) => { let v = Math.max(0, Math.min(1, (tc - 4 - i * 8) / 16)); v = v * v * (3 - 2 * v); o.g.visible = v > 0; o.g.scale.setScalar(Math.max(.001, o.s * (.55 + .45 * v))); o.ob.vis = v; });
    // armonía colectiva: cada obra revelada canta una nota propia, de a una, desde su lugar
    if (tc > 8 && T - tCoro > 2.9 && otras.length) { tCoro = T; const o = otras[nCoro % otras.length], M = melodia(o.rec.trazos), n = M[Math.floor(nCoro / otras.length) % M.length]; nCoro++; if (o.ob.vis > .3) nota(n.gr, n.m, { g: .5, x: o.g.position.x, z: o.g.position.z }); }
    if (f == 'cierre' && tc > 150) etapa('fin'); }
  WU.uBase.value.copy(prota.position); WU.uLp.value[0].set(prota.position.x, prota.position.z, 2.2 * Math.max(.2, XR.base) * (EST.trazos.length ? MON : .02)); WU.uLp.value[1].x = vecina.position.x; WU.uLp.value[1].y = vecina.position.z;
  { const c = (f == 'cierre' || f == 'fin') ? Math.min(1, (T - EST.tCierre) / 35) : 0; NIGHT.value = L3(.0, .10, .55, TT) * (1 + .5 * ESP + .9 * c); FU.uGlow.value = Math.max(FU.uGlow.value, 0) ; EST.luz = c; }
  crece += (VOZ.v - crece) * (1 - Math.exp(-dt * 1.3)); prota.scale.setScalar(XR.base * (1 + .16 * crece)); xrPaso(dt);
  dedo.k += ((dedo.on && !dedo.fuera ? 1 : 0) - dedo.k) * (1 - Math.exp(-dt * 7)); WU.uDedo.value.set(dedo.x, dedo.z, dedo.k, (T - dedo.ut < 8 || dedo.k > .01) ? 1 : 0);
  // el cielo acompaña toda la experiencia, muy despacio
  const metaTT = { inicio: 1, bienvenida: te < 35 ? 1 : .40, agua: .4, crear: .30, voz: .34, encuentro: .56, cierre: 1, fin: 1 }[f], vel = { bienvenida: .0125, crear: .003, voz: .003, encuentro: .0035, cierre: .013 }[f] || .004; EST.tt += Math.max(-dt * vel, Math.min(dt * vel, metaTT - EST.tt)); SU.uNub.value = T * .0035; if (Q.has('tt')) EST.tt = +Q.get('tt');
  if (T - tHora > (XR.on ? 2.5 : .4) && Math.abs(EST.tt - TT) > .002) { hora(EST.tt); tHora = T; if (f == 'cierre' || f == 'fin') { WU.uLp.value[0].x = prota.position.x; WU.uLp.value[0].y = prota.position.z; WU.uLp.value[1].x = vecina.position.x; WU.uLp.value[1].y = vecina.position.z; } }
  if (fuegos) { const n = Math.max(0, (EST.tt - .3) / .7), c = f == 'cierre' || f == 'fin' ? Math.min(1, (T - EST.tCierre) / 60 + .085 * (EST.tqC || 0)) : 0; { const m = f == 'inicio' || f == 'bienvenida' ? 2.3 : (f == 'crear' || f == 'voz' || f == 'agua') ? .35 : 0; kIntro += (m - kIntro) * (1 - Math.exp(-dt * .5)); } fuegos.material.uniforms.uOla.value = T - olaFuegos; fuegos.material.uniforms.uRev.value = EST.rev == null ? 2 : EST.rev; fuegos.material.uniforms.uK.value = kIntro + n * n * (.35 + .3 * ESP + 2.9 * c + .4 * Math.max(0, ...OBRAS.map(o => o.k || 0))); fuegos.material.uniforms.uTime.value = T; }
  if (rotulo) rotulo.material.opacity = ESP * .85;
  { const gr = !XR.on && ['voz', 'encuentro', 'cierre', 'fin'].includes(f) ? 1.5 : 1; MON += (gr - MON) * (1 - Math.exp(-dt * .25)); prota.scale.setScalar(XR.base * MON * (1 + .16 * crece)); if (!XR.on) vecina.scale.setScalar(1.35);
    if (nueva) { if (f != 'encuentro') nueva.k = (nueva.k || 0) + (1 - (nueva.k || 0)) * (1 - Math.exp(-dt * .3)); let v = nueva.k || 0; v = v * v * (3 - 2 * v); nueva.g.position.set((prota.position.x + vecina.position.x) / 2, 0, (prota.position.z + vecina.position.z) / 2 - 1.4); nueva.g.scale.setScalar(Math.max(.001, v * 1.15)); }
    const nk = L3(0, .30, 1, TT); HALOS.forEach((h, i) => { const sz = h.f[2] * 3.4; h.sp.position.set(h.f[0].x, sz * .45, h.f[0].z); h.sp.scale.set(sz * .95, sz * .95, 1); h.sp.material.opacity = nk * APA * (h.o ? h.o.ob.vis : 1) * .40 * (.85 + .15 * Math.sin(T * .7 + i * 1.9)); }); }
  pasoGesto(dt); pasoMano(dt); frame(dt); T += Math.max(0, Math.min(.5, dtReal) - dt); suena(VOZ.v, Math.max(0, ...OBRAS.map(o => o.k || 0))); mide(dtReal); }
addEventListener('resize', () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h); composer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); if (fuegos) fuegos.material.uniforms.uH.value = h; EU.uH.value = DESP.u.uH.value = h; });
cargaAnterior();
// ---- obras anteriores a distintas distancias: las guardadas en este navegador; si faltan, obras de EJEMPLO (no son de personas)
const EJ = [{ trazos: [{ p: [[-.6, .2, 0], [-.9, 1.0, .3], [-.2, 1.9, .2], [.5, 2.6, -.2], [.1, 3.4, 0]], m: 'fluido', c: 'coral' }, { p: [[-1.2, .5, .2], [-.3, 1.3, -.3], [.8, 1.1, .2], [1.3, 2.0, 0]], m: 'fibroso', c: 'ambar' }] },
  { trazos: [{ p: [[.4, .2, 0], [.9, 1.0, .2], [.3, 1.8, -.2], [-.5, 2.3, .1], [-.3, 3.0, 0]], m: 'poroso', c: 'ambar' }, { p: [[-.8, .3, .2], [-.2, 1.2, .4], [.6, 2.0, 0], [.2, 2.9, -.3]], m: 'fluido', c: 'indigo' }] },
  { trazos: [{ p: [[-1.4, .6, 0], [-.5, 1.6, .4], [.5, 1.2, -.3], [1.4, 2.2, 0]], m: 'fibroso', c: 'perla' }, { p: [[0, .2, 0], [.3, 1.1, .2], [-.3, 2.0, .1], [.1, 2.9, 0]], m: 'fluido', c: 'agua' }] }];
const SITIOS = [[7.2, -15.5, 1.25], [-13.5, -23, 1.6], [3.5, -31, 2.0]], otras = [];
if (VISTA == 'escena') { const L = PREV.slice(1), n = CAL == 'baja' ? 2 : 3, nuevos = [];
  for (let i = 0; i < n; i++) { const rec = L[i] || EJ[i], g = new THREE.Group(); g.position.set(SITIOS[i][0], 0, SITIOS[i][1]); g.scale.setScalar(SITIOS[i][2]); lejos.add(g); const ob = OBRAS.length; OBRAS.push({ pos: g.position, col: new THREE.Color('#ffffff'), k: 0, vis: 0, tinte: () => { } }); g.visible = false; rec.trazos.slice(0, 3).forEach(t => agrega(t.p, t.m, t.c, g, ob)); nuevos.push([g.position, [.8, .7, .6], 2.4]); otras.push({ g, ejemplo: !L[i], rec, s: SITIOS[i][2], ob: OBRAS[ob] }); }
  const iv = faros.findIndex(f => f[0] === vecina.position), fv = faros.splice(iv, 1)[0]; faros.unshift(fv, ...nuevos); HALOS = faros.map((f, i) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: manoS.material.map, color: new THREE.Color(f[1][0], f[1][1], f[1][2]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false })); scene.add(sp); return { sp, f, o: i >= 1 && i <= nuevos.length ? otras[i - 1] : null }; });
  // el mar de fueguitos: luces lejanas, cada una con su color y su ritmo. Aparecen con la noche. No son llamas.
  const NF = CAL == 'baja' ? 140 : 420, fp = new Float32Array(NF * 3), fc = new Float32Array(NF * 3), fa = new Float32Array(NF * 3), cs = Object.values(PAL).map(c => new THREE.Color(c)); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < NF; i++) { const a = -Math.PI / 2 + (rnd() - .5) * 3.6 - .25, r = 38 + 300 * Math.pow(rnd(), 1.6); fp[i * 3] = Math.cos(a) * r; fp[i * 3 + 1] = .5 + rnd() * rnd() * (1.5 + r * .03); fp[i * 3 + 2] = Math.sin(a) * r - 6.5; const c = cs[Math.floor(rnd() * cs.length)].clone().lerp(new THREE.Color('#ffc880'), .10 + .30 * rnd()); fc[i * 3] = c.r; fc[i * 3 + 1] = c.g; fc[i * 3 + 2] = c.b; fa[i * 3] = .6 + rnd() * 1.1; fa[i * 3 + 1] = .25 + rnd() * .8; fa[i * 3 + 2] = rnd() * 6.283; }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.BufferAttribute(fc, 3)); fg.setAttribute('aA', new THREE.BufferAttribute(fa, 3));
  fuegos = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uTime: { value: 0 }, uOla: { value: 99 }, uRev: { value: 2 }, uH: { value: innerHeight } },
    vertexShader: `attribute vec3 color; attribute vec3 aA; uniform float uTime,uH,uK,uOla,uRev; varying vec3 vC; void main(){ vec3 pp=position; pp.y+=(.5+.5*sin(uTime*aA.y*.6+aA.z))*aA.x*(.4+.012*length(position.xz)); pp.x+=sin(uTime*aA.y*.37+aA.z*2.)*aA.x*.5; vec4 mv=modelViewMatrix*vec4(pp,1.); float d=-mv.z; float lat=.62+.38*sin(uTime*aA.y+aA.z); lat*=.85+.15*sin(uTime*aA.y*2.7+aA.z*3.); float ol=exp(-pow((d-30.-uOla*55.)/26.,2.)); float tu=fract(aA.z*.1592*7.)*.9+.04; vC=color*uK*lat*exp(-d*.0032)*(1.+1.6*ol)*smoothstep(tu-.05,tu+.03,uRev); gl_PointSize=clamp(aA.x*uH*1.5/d,3.,uH*.03); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 c=gl_PointCoord-.5; float r=dot(c,c)*4.; float g=exp(-r*5.)*.85+exp(-r*26.)*.5; if(g<.01) discard; gl_FragColor=vec4(vC*g,1.); }` })); fuegos.frustumCulled = false; scene.add(fuegos);
  // nombre de la persona anterior, solo si lo dejó con su consentimiento
  if (anterior && anterior.nombre) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const x = cv.getContext('2d'); x.font = '500 46px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(String(anterior.nombre).slice(0, 24), 256, 50); rotulo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0, depthWrite: false, fog: false })); rotulo.scale.set(2.6, .49, 1); rotulo.position.set(vecina.position.x, 4.6, vecina.position.z); scene.add(rotulo); } }
hora(EST.tt); document.body.dataset.etapa = 'inicio';
function comenzar() { if (EST.fase != 'inicio') return; audioOn(); AC.resume(); etapa(Q.get('etapa') || 'bienvenida'); sincroniza(); }
function previa(m) { EST.mat = m; [4, 6, 9].forEach((g, i) => nota(g, m, { g: .5, t: AC ? AC.currentTime + i * .16 : 0, x: -1.5 })); }
window.app = { get nueva() { return nueva; }, crea, TRAB, VID, organico, MANO, comenzar, sigue, despierta, material: previa, color: c => { EST.col = c; nota(8, 'fluido', { g: .25, x: -1.5 }); }, deshacer, listo, micro: async () => { audioOn(); return micro(); }, voz: v => { vozManual = v; }, metricas: () => MET, estado: EST, borrarTodo: () => localStorage.removeItem(CLAVE), PAL, agrega, gestoAuto, cierraObra, entrarXR: () => entrarXR(), get xr() { return XR; }, otras, etapa, avanza: seg => { window.sinRender = 1; for (let i = 0; i < seg * 20; i++) ciclo(.05); window.sinRender = 0; }, pausa: b => { PAUSA = !!b; if (AC) (PAUSA ? AC.suspend() : AC.resume()); }, api: { hora, emite, VOZ, OBRAS, vivos, SEQ: () => SEQ, WU } };
// ================= MODO CASCO (WebXR): manos o controles. Sentada, sin mover la cámara. SIN PROBAR EN CASCO REAL (probado con el emulador IWER de Meta). =================
// El agua queda a la altura de las manos de una persona sentada (?agua=metros sobre el piso). La obra se dibuja cerca, a escala chica, y al terminar se aleja y crece.
const XR = { on: false, rig: null, agua: +Q.get('agua') || .62, esc: .14, base: 1, pun: [], bot: [], ui: null, quiereNombre: false, sal: 0 };
const rig = new THREE.Group(); scene.add(rig); XR.rig = rig; const v3 = () => new THREE.Vector3();
function pastilla(txt, w, h, claro, sinFondo) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w); const x = cv.getContext('2d'), H = cv.height; if (!sinFondo) { x.fillStyle = claro ? 'rgba(246,241,255,.95)' : 'rgba(22,15,40,.82)'; x.beginPath(); x.roundRect(4, 4, 504, H - 8, H / 2); x.fill(); x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 4; x.stroke(); }
  x.fillStyle = claro ? '#241a40' : '#f6f1ff'; x.font = `600 ${Math.round(H * (sinFondo ? .62 : .36))}px "Avenir Next","Segoe UI",system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; try { x.letterSpacing = '4px'; } catch (e) { } x.fillText(txt.toUpperCase(), 256, H / 2 + 2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false })); }
function boton(obj, r, etapas, fn, o = {}) { const b = Object.assign({ g: obj, r, etapas, fn, wp: v3(), tu: -9, pulso: 0, e0: obj.scale.x, vis: 0 }, o); XR.bot.push(b); XR.ui.add(obj); obj.visible = false; return b; }
// cartel de texto en el mundo (no pegado a la cara): narración arriba, indicación abajo
const cartel = { cv: document.createElement('canvas'), n: '', i: '', a: 0 }; cartel.cv.width = 1536; cartel.cv.height = 420;
function xrTexto() { if (!XR.ui) return; const x = cartel.cv.getContext('2d'); x.clearRect(0, 0, 1536, 420); const parte = (t, px, peso) => { x.font = `${peso} ${px}px "Avenir Next","Segoe UI",system-ui,sans-serif`; const L = []; let l = ''; for (const w of t.split(' ')) { if (x.measureText(l + ' ' + w).width > 1440 && l) { L.push(l); l = w; } else l = l ? l + ' ' + w : w; } if (l) L.push(l); return L; };
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = 'rgba(16,8,34,.9)'; x.shadowBlur = 18; x.fillStyle = '#f6f1ff'; if (cartel.n) parte(cartel.n, 78, 400).forEach((l, k) => x.fillText(l, 768, 70 + k * 96));
  if (cartel.i) { const L = parte(cartel.i, 52, 500), w = Math.min(1500, Math.max(...L.map(l => x.measureText(l).width)) + 110), y0 = 300 - (L.length - 1) * 32; x.shadowBlur = 0; x.fillStyle = 'rgba(22,15,40,.8)'; x.beginPath(); x.roundRect(768 - w / 2, y0 - 50, w, 100 + (L.length - 1) * 64, 50); x.fill(); x.fillStyle = '#f6f1ff'; L.forEach((l, k) => x.fillText(l, 768, y0 + k * 64)); }
  cartel.m.material.map.needsUpdate = true; }
function armaXR() { const a = XR.agua, ui = XR.ui = new THREE.Group(); rig.add(ui);
  cartel.m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cartel.cv), transparent: true, depthWrite: false, toneMapped: false, fog: false })); cartel.m.material.map.colorSpace = THREE.SRGBColorSpace; cartel.m.position.set(0, a + 1.0, -2.6); cartel.m.renderOrder = 20; ui.add(cartel.m);
  // muestras vivas de cada materia: son esculturas mínimas hechas con el mismo sistema
  const ob = OBRAS.length; OBRAS.push({ pos: new THREE.Vector3(0, 0, -9999), col: new THREE.Color('#fff'), k: 0, tinte: () => { } }); XR.sel = new THREE.Mesh(new THREE.TorusGeometry(.052, .0035, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false })); XR.sel.rotation.x = Math.PI / 2; ui.add(XR.sel); XR.sel.visible = false;
  [['fluido', 'perla', -.44], ['fibroso', 'agua', -.31], ['poroso', 'ambar', -.18], ['brasas', 'coral', -.05], ['brote', 'agua', .08]].forEach(([m, c, x], k) => { const g = new THREE.Group(), gg = new THREE.Group(); agrega([[-.25, .15, 0], [.3, .8, .2], [-.3, 1.5, -.1], [.2, 2.2, .1], [0, 2.8, 0]], m, c, gg, ob); gg.scale.setScalar(.036); g.add(gg); const et = pastilla(m, .11, .028, false, true); et.position.set(0, -.022, .03); g.add(et); g.position.set(x, a + .16, -.42 + Math.abs(x + .31) * .25); g.rotation.y = .5;
    boton(g, .075, ['crear'], () => { previa(m); XR.sel.position.copy(g.position).y += .004; }, { cy: .05, mat: m }); if (k == 0) XR.sel.position.copy(g.position).y += .004; });
  const orbe = new THREE.Mesh(new THREE.SphereGeometry(.03, 24, 16), new THREE.MeshBasicMaterial({ color: PAL[EST.col], toneMapped: false, fog: false })), gc = new THREE.Group(), ec = pastilla('Cambiar color', .15, .034, false, true); orbe.position.y = .035; ec.position.set(0, -.012, .02); gc.add(orbe, ec); gc.position.set(-.31, a + .04, -.30); gc.rotation.y = .5;
  boton(gc, .06, ['crear'], () => { const K = Object.keys(PAL), c = K[(K.indexOf(EST.col) + 1) % K.length]; EST.col = c; orbe.material.color.set(PAL[c]); nota(8, 'fluido', { g: .25 }); XR.pun.forEach(P => P.punto.material.color.set(PAL[c])); }, { cy: .03 });
  const pon = (txt, x, y, z, w, claro, etapas, fn, o) => { const p = pastilla(txt, w, .075, claro); p.position.set(x, a + y, z); p.rotation.set(-.45, x > .1 ? -.45 : x < -.1 ? .45 : 0, 0, 'YXZ'); return boton(p, .07, etapas, fn, o); };
  pon('Atrás', .20, .12, -.36, .16, false, ['crear'], () => deshacer()); pon('Continuar', .39, .12, -.30, .22, true, ['crear'], () => sigue());
  pon('Continuar', .30, .14, -.34, .24, true, ['voz'], () => sigue());
  const s = pon('Salir', -.52, .78, -.8, .15, false, null, () => { XR.sal = 1; }, { r: .09 }); s.g.scale.setScalar(.75); s.e0 = .75;
  pon('Seguir', -.12, .42, -.48, .19, true, null, () => { XR.sal = 0; }, { cond: () => XR.sal == 1 }); pon('Salir', .12, .42, -.48, .16, false, null, () => { XR.sal = 0; const se = renderer.xr.getSession(); if (se) se.end(); }, { cond: () => XR.sal == 1 });
  pon('Sin nombre', -.14, .40, -.48, .22, true, null, () => { XR.preg = 0; cierraObra(''); guia('Tu fuego queda en el mar. Gracias.'); }, { cond: () => XR.preg == 1 }); pon('Con mi nombre', .14, .40, -.48, .25, false, null, () => { XR.preg = 0; XR.quiereNombre = true; guia('Al salir, quien te acompaña lo va a anotar. Gracias.'); }, { cond: () => XR.preg == 1 });
  XR.bot.forEach(b => { if (b.etapas == null && !b.cond) b.cond = () => XR.sal == 0; });
  // manos: una perla por articulación; punta del pincel con el color elegido
  for (let i = 0; i < 2; i++) { const c = renderer.xr.getController(i), h = renderer.xr.getHand(i), g = renderer.xr.getControllerGrip(i); rig.add(c, h, g);
    const perlas = new THREE.InstancedMesh(new THREE.SphereGeometry(.0075, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf2e6ff, transparent: true, opacity: .85, toneMapped: false, fog: false }), 25); perlas.frustumCulled = false; perlas.count = 0; scene.add(perlas);
    const punto = new THREE.Mesh(new THREE.SphereGeometry(.011, 14, 10), new THREE.MeshBasicMaterial({ color: PAL[EST.col], toneMapped: false, fog: false })); punto.visible = false; scene.add(punto);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3)); const ln = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, toneMapped: false })); ln.frustumCulled = false; ln.visible = false; prota.add(ln);
    const P = { c, h, g, perlas, punto, ln, src: null, pinza: false, pts: null, en: new Set(), ind: v3(), pos: v3(), ag: { on: false, x: 0, z: 0, ac: 0, ut: -9, up: -9, nuevo: true } }; XR.pun.push(P);
    c.addEventListener('selectstart', () => { P.pinza = true; }); c.addEventListener('selectend', () => { P.pinza = false; }); c.addEventListener('connected', e => { P.src = e.data; }); c.addEventListener('disconnected', () => { P.src = null; P.pinza = false; }); } }
async function entrarXR() { if (!navigator.xr || XR.on) return 'sin casco'; audioOn(); AC.resume(); if (!Q.has('sinmic')) await conTiempo(micro(), 9000);
  renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1); let s; try { s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] }); } catch (e) { MET.xr = 'no se pudo entrar: ' + e.message; return MET.xr; }
  if (!XR.ui) armaXR(); rig.position.set(1.1, -XR.agua, 1.6); rig.rotation.y = .135; rig.add(cam); cam.position.set(0, 0, 0); cam.rotation.set(0, 0, 0); await renderer.xr.setSession(s); XR.on = true; MET.xr = 'en sesión'; document.body.classList.add('xr');
  s.addEventListener('end', () => { XR.on = false; MET.xr = 'terminada'; document.body.classList.remove('xr'); if (AC) AC.suspend(); PAUSA = true; document.dispatchEvent(new CustomEvent('finxr', { detail: { nombre: XR.quiereNombre } })); });
  if (EST.fase == 'inicio') etapa(Q.get('etapa') || 'bienvenida'); sincroniza(); xrTexto(); return 'ok'; }
const mI = new THREE.Matrix4(), dirL = v3(), posL = v3();
function aguaMano(P, bajo, x, z, prof) { const A = P.ag; if (!bajo) { A.on = false; A.nuevo = true; return; } A.on = true; if (!A.nuevo) A.ac += Math.hypot(x - A.x, z - A.z); A.x = x; A.z = z; const dtm = T - A.ut;
  if ((A.nuevo && dtm > .25) || (A.ac > .07 && dtm > .09)) { const amp = A.nuevo ? .75 : Math.max(.35, Math.min(1, .3 + A.ac / Math.max(.05, dtm) * .5)); WU.uTo.value[nTo++ % 8].set(x, z, T, amp * .55); A.ac = 0; A.ut = T; dedo.ut = T; gota(x, z, amp); EST.toques++; if (EST.toques == 1) EST.tToque = T; if (EST.fase == 'bienvenida' && T - ET.t0 > 35 && T - (EST.tDesp || 0) > 1.2) { EST.tDesp = T; EST.tqB = (EST.tqB || 0) + 1; despierta(x, z - 3); olaFuegos = T; ins(''); } if ((EST.fase == 'encuentro' || EST.fase == 'cierre') && T - A.up > 3.5) { A.up = T; emiteEn(x, z, .45); if (EST.fase == 'cierre') { EST.tqC = (EST.tqC || 0) + 1; olaFuegos = T; } else { EST.llamadas = (EST.llamadas || 0) + 1; emite(0, .85); } } } A.nuevo = false; }
function xrPaso(dt) { if (!XR.on) return; const f = EST.fase, a = XR.agua; cam.getWorldPosition(posL); cam.getWorldDirection(dirL);
  if (AC && AC.listener.positionX) { const l = AC.listener; l.positionX.value = posL.x; l.positionY.value = posL.y; l.positionZ.value = posL.z; l.forwardX.value = dirL.x; l.forwardY.value = dirL.y; l.forwardZ.value = dirL.z; }
  // la obra: cerca y chica mientras se crea; al llegar el encuentro se aleja sola y crece (la persona no se mueve)
  if (f == 'crear' && !XR.puesta) { XR.puesta = true; XR.base = XR.esc; tmp.set(0, 0, -1).applyQuaternion(rig.quaternion); prota.position.set(posL.x + tmp.x * .52, 0, posL.z + tmp.z * .52); XR.p0 = prota.position.clone(); }
  if (f == 'encuentro' && XR.p0) { let u = Math.min(1, (T - ET.t0) / 11); u = u * u * (3 - 2 * u); prota.position.set(XR.p0.x * (1 - u), 0, XR.p0.z + (-6.5 - XR.p0.z) * u); XR.base = XR.esc + (1 - XR.esc) * u * u; if (u >= 1) XR.p0 = null; }
  
  // botones: aparecen y se van según la etapa
  XR.ui.updateMatrixWorld(true); for (const b of XR.bot) { const ver = (b.etapas ? b.etapas.includes(f) : true) && (!b.cond || b.cond()) && f != 'inicio'; b.vis += ((ver ? 1 : 0) - b.vis) * (1 - Math.exp(-dt * 2.2)); b.g.visible = b.vis > .02; b.activo = ver && b.vis > .6; b.pulso *= Math.exp(-dt * 5); b.g.scale.setScalar(b.e0 * (.6 + .4 * b.vis) * (1 + .12 * b.pulso)); b.g.getWorldPosition(b.wp); if (b.cy) b.wp.y += b.cy; b.sostenido = false; }
  XR.sel.visible = f == 'crear'; XR.preg = XR.preg || 0; let aliento = 0, agua = false;
  for (const P of XR.pun) { if (!P.src) { P.perlas.count = 0; P.punto.visible = false; continue; } const mano = !!P.src.hand; let n = 0;
    if (mano) { const J = P.h.joints, i1 = J['index-finger-tip'], t1 = J['thumb-tip']; if (!i1 || !t1) continue; for (const k in J) { const j = J[k]; if (j.visible !== false && n < 25) { j.updateWorldMatrix(true, false); P.perlas.setMatrixAt(n++, j.matrixWorld); } } i1.getWorldPosition(P.ind); t1.getWorldPosition(tmp); P.pos.copy(P.ind); if (P.pinza) P.pos.lerp(tmp, .5); }
    else { P.g.getWorldPosition(P.ind); P.pos.copy(P.ind); } P.perlas.count = n; P.perlas.instanceMatrix.needsUpdate = true;
    P.punto.visible = f == 'crear'; P.punto.position.copy(P.pos); P.punto.scale.setScalar(P.pinza ? 1.5 : 1);
    const bajo = P.ind.y < .03 && f != 'inicio'; aguaMano(P, bajo, P.ind.x, P.ind.z); if (bajo) { agua = true; dedo.x = P.ind.x; dedo.z = P.ind.z; }
    let enBoton = false; for (const b of XR.bot) { if (!b.activo) { P.en.delete(b); continue; } const d = b.wp.distanceTo(P.ind); if (d < b.r) { enBoton = true; if (b.sost) aliento = 1; if (!P.en.has(b)) { P.en.add(b); if (T - b.tu > .7 && !P.pts) { b.tu = T; b.pulso = 1; if (!b.mat && !b.sost) nota(6, 'poroso', { g: .3 }); b.fn(); } } } else if (d > b.r * 1.35) P.en.delete(b); }
    if (f == 'crear' && P.pinza && (!enBoton || P.pts) && EST.trazos.length < 5 && XR.sal == 0) { const e = XR.esc, q = [(P.pos.x - prota.position.x) / e, Math.max(.12, P.pos.y / e), (P.pos.z - prota.position.z) / e]; if (!P.pts) { P.pts = [q]; } else { const u = P.pts[P.pts.length - 1]; if (Math.hypot(q[0] - u[0], q[1] - u[1], q[2] - u[2]) > .09 && P.pts.length < 600) { trazoSuena(q, u); P.pts.push(q); const at = P.ln.geometry.attributes.position; P.pts.forEach((p, i) => at.setXYZ(i, p[0], p[1], p[2])); at.needsUpdate = true; P.ln.geometry.setDrawRange(0, P.pts.length); P.ln.visible = true; } } }
    else if (P.pts) { const G = P.pts; P.pts = null; P.ln.visible = false; if (G.length >= 5 && f == 'crear') { const m = Math.min(11, Math.max(5, Math.round(G.length / 5))), pts = []; for (let i = 0; i < m; i++) pts.push(G[Math.round(i / (m - 1) * (G.length - 1))].slice()); crea(pts); } } }
  XR.aliento = aliento; if (agua) { dedo.on = true; dedo.fuera = false; XR.dedo = true; } else if (XR.dedo) { dedo.on = false; XR.dedo = false; }
  cartel.a += (((cartel.n || cartel.i) ? 1 : 0) - cartel.a) * (1 - Math.exp(-dt * 1.4)); cartel.m.material.opacity = cartel.a; cartel.m.visible = cartel.a > .02; }
document.addEventListener('cierre', () => { if (XR.on) { XR.preg = 1; guia('¿Querés dejar tu nombre junto a tu fuego?'); } });

const reloj = new THREE.Clock(); renderer.setAnimationLoop(() => { const d = reloj.getDelta(); if (!PAUSA) ciclo(d); }); window.vivoListo = true;

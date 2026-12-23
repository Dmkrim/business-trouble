import * as T from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/libs/meshopt_decoder.module.js';
import { PEOPLE, PERIOD, START, DOG, CAT, plan, at, ground, stepGround } from './walks.js';

const $ = id => document.getElementById(id);
const LIGHTS = ['sunrise', 'noon', 'sunset', 'night'];
const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------- film look: the same curve as in the rendered pictures
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/, `
vec3 CustomToneMapping( vec3 color ) {
  const mat3 inM = mat3( vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ), vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ), vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 ) );
  const mat3 outM = mat3( vec3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826 ), vec3( -0.11060664309660323, 1.157823702216272, -0.11060664309660294 ), vec3( -0.016493938717834573, -0.016493938717834257, 1.2519364065950405 ) );
  color = inM * ( LINEAR_SRGB_TO_LINEAR_REC2020 * ( color * toneMappingExposure ) );
  color = clamp( ( log2( max( color, 1e-10 ) ) + 12.47393 ) / 16.499999, 0.0, 1.0 );
  vec3 x2 = color * color, x4 = x2 * x2;
  color = 15.5 * x4 * x2 - 40.14 * x4 * color + 31.96 * x4 - 6.868 * x2 * color + 0.4298 * x2 + 0.1191 * color - 0.00232;
  color = pow( max( color, vec3( 0.0 ) ), vec3( 1.22 ) );
  float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ); color = l + 1.18 * ( color - l );
  color = pow( max( outM * color, vec3( 0.0 ) ), vec3( 2.2 ) );
  return clamp( LINEAR_REC2020_TO_LINEAR_SRGB * color, 0.0, 1.0 );
}`);

const canvas = $('view');
const R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.CustomToneMapping; R.autoClear = false;
const S = new T.Scene(), cam = new T.PerspectiveCamera(48, 0.75, 3, 200);
const v3 = (x, y, z, o = new T.Vector3()) => o.set(x, z, -y);          // street metres -> screen world

// ---------------------------------------------------------------- loading
let done = 0, total = 1; const bar = n => { done += n; $('bar').style.width = Math.min(100, done / total * 100) + '%'; $('pct').textContent = Math.min(100, Math.round(done / total * 100)) + '%'; };
async function get(url, kind) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done: end, value } = await rd.read(); if (end) break; parts.push(value); n += value.length; bar(value.length); }
  const b = new Blob(parts); return kind === 'json' ? JSON.parse(await b.text()) : kind === 'buf' ? b.arrayBuffer() : b;
}
async function picture(url, filter = T.LinearFilter) {
  const bmp = await createImageBitmap(await get(url), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' });
  const t = new T.Texture(bmp); t.flipY = false; t.colorSpace = T.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = filter; t.needsUpdate = true; R.initTexture(t); bmp.close?.(); return t;
}

// ---------------------------------------------------------------- the street picture, with depth so people can walk behind things
const bgU = { a: { value: null }, b: { value: null }, k: { value: 0 }, depth: { value: null }, mask: { value: null }, rect: { value: new T.Vector4(0, 0, 1, 1) }, time: { value: 0 } };
const bg = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
  uniforms: bgU, toneMapped: false, depthFunc: T.AlwaysDepth,
  vertexShader: 'varying vec2 p; uniform vec4 rect; void main(){ p = rect.xy + uv * rect.zw; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
  fragmentShader: `varying vec2 p; uniform sampler2D a, b, depth, mask; uniform float k, time;
  void main(){
    float m = texture2D( mask, p ).r; vec2 q = p;
    if ( m > 0.01 ) {                                                  // leaves move in the wind, trunks and houses do not
      float gust = 0.6 + 0.4 * sin( time * 0.45 + p.x * 9.0 );
      q += m * gust * vec2( sin( time * 1.7 + p.y * 42.0 + p.x * 17.0 ) + 0.5 * sin( time * 3.1 + p.x * 90.0 ), 0.55 * sin( time * 2.2 + p.x * 60.0 + p.y * 25.0 ) ) * vec2( 0.0016, 0.0011 );
    }
    gl_FragColor = vec4( mix( texture2D( a, q ).rgb, texture2D( b, q ).rgb, k ), 1.0 );
    vec4 d = texture2D( depth, q );
    gl_FragDepth = min( 1.0, ( d.r * 255.0 * 256.0 + d.g * 255.0 ) / 65535.0 + 0.00035 );
  }`
}));
bg.frustumCulled = false; bg.renderOrder = -10; S.add(bg);

// ---------------------------------------------------------------- light
const sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 90 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 2.5;
const probe = new T.LightProbe(); S.add(sun, sun.target, probe);
const lampSpots = [[10.9, -3.62, 3.8, 30], [-5.5, -3.62, 3.8, 30], [6, -11.6, 3.8, 30], [20, -3.62, 3.8, 30], [7.5, -0.35, 1.9, 13]];
const lamps = lampSpots.map(([x, y, z]) => { const l = new T.PointLight(0xffb062, 0, 0, 2); v3(x, y, z, l.position); S.add(l); return l; });
v3(6.5, -4.5, 0, sun.target.position); sun.target.updateMatrixWorld();
let L, now = 'noon', from = 'noon', mixT = 1, vis;
const st = { dir: new T.Vector3(), col: new T.Color(), sh: Array.from({ length: 9 }, () => new T.Vector3()) };
const lerp = (a, b, k) => a + (b - a) * k;
function applyLight(k) {
  const A = L.lights[from], B = L.lights[now];
  v3(...A.dir, st.dir).lerp(v3(...B.dir, new T.Vector3()), k).normalize(); sun.position.copy(st.dir).multiplyScalar(42).add(sun.target.position);
  sun.color.setRGB(...A.sun.map((v, i) => lerp(v, B.sun[i], k))); sun.intensity = 1;
  for (let i = 0; i < 9; i++) probe.sh.coefficients[i].set(...A.sh[i].map((v, c) => lerp(v, B.sh[i][c], k)));
  lamps.forEach((l, i) => l.intensity = lampSpots[i][3] * lerp(A.lamps, B.lamps, k));
  R.toneMappingExposure = 2 ** lerp(A.exp, B.exp, k); shadowMat.uniforms.power.value = lerp(A.shadow, B.shadow, k); blobK = lerp(A.blob, B.blob, k);
}
function sunAt(name, x, y, layer) {                                    // how much direct sun reaches this place (0..1)
  const o = L.vis, X = Math.min(o.w - 1, Math.max(0, Math.round((x - o.x) / o.s))), Y = Math.min(o.h - 1, Math.max(0, Math.round((y - o.y) / o.s)));
  const i = LIGHTS.indexOf(name); return i > 2 ? 1 : vis[(Y * o.w + X) * 4 * 2 + i * 2 + layer] / 255;
}

// ---------------------------------------------------------------- ground that only receives shadows
let blobK = 0.5; const shadowMat = new T.ShaderMaterial({
  lights: true, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12,
  uniforms: T.UniformsUtils.merge([T.UniformsLib.lights, { power: { value: 0.5 }, va: { value: null }, k: { value: 1 }, wa: { value: new T.Vector3() }, wb: { value: new T.Vector3() } }]),
  vertexShader: `#include <common>
  #include <shadowmap_pars_vertex>
  varying vec2 vu; void main(){ vu = uv; vec3 objectNormal = vec3( 0.0, 1.0, 0.0 ); vec3 transformedNormal = normalMatrix * objectNormal; vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
  #include <shadowmap_vertex>
  gl_Position = projectionMatrix * viewMatrix * worldPosition; }`,
  fragmentShader: `#include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  varying vec2 vu; uniform sampler2D va; uniform float power, k; uniform vec3 wa, wb;
  void main(){ vec3 v = texture2D( va, vu ).rgb; float lit = mix( dot( v, wa ), dot( v, wb ), k ); gl_FragColor = vec4( 0.015, 0.018, 0.03, power * lit * ( 1.0 - getShadowMask() ) ); }`
});
function makeGround() {
  const xs = [], ys = [], P = [], U = [], I = [], o = L.vis;
  for (let x = -8; x <= 40; x += 0.4) xs.push(+x.toFixed(2)); xs.push(-3, -2, 2.4, 3.4); xs.sort((a, b) => a - b);
  for (const [a, b, s] of [[0, -3.2, 0.4], [-3.3, -3.99, 0.115], [-4.0, -4.14, 0.14], [-4.152, -4.3, 0.074], [-4.4, -11, 0.4], [-11.16, -14.5, 0.8]]) for (let y = a; y >= b - 1e-6; y -= s) ys.push(+y.toFixed(3));
  for (const y of ys) for (const x of xs) { P.push(x, ground(x, y), -y); U.push((x - o.x) / (o.w * o.s), (y - o.y) / (o.h * o.s)); }
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new T.Mesh(g, shadowMat); shadowMat.side = T.DoubleSide; m.receiveShadow = true; m.renderOrder = -5; m.frustumCulled = false; S.add(m);
}
// soft dark spot where a shoe or a paw touches the ground
const spot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
const spotGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const makeSpot = (w, l) => { const m = new T.Mesh(spotGeo, new T.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false, toneMapped: false, color: 0x05060a, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -16 })); m.scale.set(w, 1, l); m.renderOrder = -4; S.add(m); return m; };

// ---------------------------------------------------------------- people and animals
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const actors = []; const sunUniforms = new WeakMap();
function tune(mat, u) {                                                // each person gets only the sun that reaches the place where he stands
  mat.metalness = 0; mat.envMapIntensity = 0;
  mat.onBeforeCompile = s => { s.uniforms.uSun = u; s.fragmentShader = 'uniform float uSun;\n' + s.fragmentShader.replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= uSun;')); };
  mat.customProgramCacheKey = () => 'sun';
}
async function actor(file, opt) {
  const g = await loader.parseAsync(await get('models/' + file + '.glb', 'buf'), ''), o = g.scene, u = { value: 1 }, faces = [];
  const ani = Math.min(8, R.capabilities.getMaxAnisotropy());
  o.traverse(m => {
    if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const q = m.material; tune(q, u);
    for (const k of ['map', 'normalMap']) if (q[k]) q[k].anisotropy = ani;
    if (q.transparent || q.alphaTest) { q.transparent = false; q.alphaTest = 0.4; q.alphaToCoverage = true; q.side = T.DoubleSide; }
    if (/Whisker/.test(q.name)) m.visible = false;
    if (/Eye_/.test(q.name)) { q.color.multiplyScalar(0.45); q.emissive?.setScalar(0); }
    if (/Fur/.test(q.name)) { q.color.multiplyScalar(0.62); q.roughness = 0.95; }
    if (m.morphTargetDictionary) faces.push(m);
  });
  const h = new T.Group(); h.add(o); S.add(h);
  const mx = new T.AnimationMixer(o), act = {}; for (const c of g.animations) { const a = mx.clipAction(c); a.play(); a.setEffectiveWeight(0); act[c.name] = a; a.time = Math.random() * c.duration; }
  const bone = n => { let r; o.traverse(b => { if (b.isBone && b.name.replace(/[\s_]/g, '') === n) r = b; }); return r; };
  const A = { file, h, o, u, mx, act, faces, w: {}, ang: 0, blink: 1 + Math.random() * 3, look: 0, lookTo: 0, ...opt };
  A.feet = opt.kind === 'person' ? ['L', 'R'].map(s => ({ thigh: bone(`Bip01${s}Thigh`), calf: bone(`Bip01${s}Calf`), foot: bone(`Bip01${s}Foot`), toe: bone(`Bip01${s}Toe0`), spot: makeSpot(0.24, 0.42), rest: 0.105 }))
    : opt.kind === 'dog' ? ['L Toe0', 'R Toe0', 'L Finger0', 'R Finger0'].map(n => ({ foot: bone('dog' + n.replace(' ', '')), spot: makeSpot(0.17, 0.22), rest: 0.055 })) : [];
  if (opt.kind === 'person') {                                         // find heel and toe tip while standing still
    act.idle.setEffectiveWeight(1); mx.update(0); h.updateMatrixWorld(true);
    for (const f of A.feet) { f.foot.getWorldPosition(Vc); f.toe.getWorldPosition(Vb); Vt.subVectors(Vb, Vc).setY(0).normalize(); f.heel = f.foot.worldToLocal(new T.Vector3(Vc.x - Vt.x * 0.06, 0, Vc.z - Vt.z * 0.06)); f.tip = f.toe.worldToLocal(new T.Vector3(Vb.x + Vt.x * 0.06, 0, Vb.z + Vt.z * 0.06)); }
  } else if (opt.kind === 'dog') { act.idle.setEffectiveWeight(1); mx.update(0); h.updateMatrixWorld(true); for (const f of A.feet) { f.foot.getWorldPosition(Vc); f.rest = Vc.y; } }
  A.tail = opt.kind === 'cat' ? bone('Tail1') : null; A.neck = bone('Bip01Neck'); A.head = bone('Bip01Head'); A.touch = [A.neck, A.head, A.tail, ...(opt.kind === 'person' ? A.feet.flatMap(f => [f.thigh, f.calf, f.foot]) : [])].filter(Boolean).map(b => ({ bone: b, clean: b.quaternion.clone() })); A.under = makeSpot(...(opt.kind === 'person' ? [0.85, 0.95] : opt.kind === 'dog' ? [0.5, 1.25] : [0.26, 0.5]));
  actors.push(A); return A;
}
const Q = new T.Quaternion(), QA = new T.Quaternion(), QB = new T.Quaternion(), Va = new T.Vector3(), Vb = new T.Vector3(), Vc = new T.Vector3(), Vt = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
function rotateWorld(b, q) { b.parent.getWorldQuaternion(QA); b.quaternion.premultiply(QB.copy(QA).invert().multiply(q).multiply(QA)); b.updateWorldMatrix(false, true); }
function plantLeg(f, dy) {                                             // bends the knee so the shoe stands exactly on a ramp or step
  f.thigh.getWorldPosition(Va); f.calf.getWorldPosition(Vb); f.foot.getWorldPosition(Vc); Vt.copy(Vc); Vt.y += dy; f.foot.getWorldQuaternion(Q); const keep = Q.clone();
  const a = Va.distanceTo(Vb), b = Vb.distanceTo(Vc), d0 = Va.distanceTo(Vc), d = Math.min(Va.distanceTo(Vt), (a + b) * 0.9995), ang = x => Math.acos(T.MathUtils.clamp((a * a + b * b - x * x) / (2 * a * b), -1, 1));
  const axis = new T.Vector3().crossVectors(Va.clone().sub(Vb), Vc.clone().sub(Vb)); if (axis.lengthSq() < 1e-8) return; axis.normalize();
  rotateWorld(f.calf, new T.Quaternion().setFromAxisAngle(axis, ang(d) - ang(d0)));
  f.foot.getWorldPosition(Vc); rotateWorld(f.thigh, new T.Quaternion().setFromUnitVectors(Vc.sub(Va).normalize(), Vt.sub(Va).normalize()));
  f.foot.parent.getWorldQuaternion(QA); f.foot.quaternion.copy(QA.invert().multiply(keep)); f.foot.updateWorldMatrix(false, true);
}
const angleTo = (a, b) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
function glide(o, key, target, speed, dt, max = 1e9) {                  // moves a value to its target softly, without a sudden start or stop
  if (o[key] == null) { o[key] = target; o[key + 'V'] = 0; return target; } if (!dt) return o[key]; o[key + 'V'] ??= 0;
  const x = speed * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), lim = 2 * max / speed, d = Math.max(-lim, Math.min(lim, o[key] - target)), t = o[key] - d, q = (o[key + 'V'] + speed * d) * dt;
  o[key + 'V'] = (o[key + 'V'] - speed * q) * e; return o[key] = t + (d + q) * e;
}
let clock = params.has('t') ? +params.get('t') : 8;
function place(A) {
  if (A.kind === 'dog') {
    const m = A.master, q = at(m.plan, clock + m.start), q2 = at(m.plan, clock + m.start - 0.35); if (q.hidden) return q;
    const l = Math.hypot(...q.dir) || 1, d = [q.dir[0] / l, q.dir[1] / l], w = q.v > 0.02 || !A.side ? d : A.side; A.side = q.v > 0.02 ? d : A.side;
    const wa = Math.atan2(w[1], w[0]); A.offA = A.offA == null ? null : A.offA; glide(A, 'offA', A.offA == null ? wa : A.offA + angleTo(A.offA, wa), 3.2, A.dt); const e = [Math.cos(A.offA), Math.sin(A.offA)];
    return { ...q, dir: q.v > 0.02 ? d : e, x: q.x - e[1] * DOG.side - e[0] * DOG.back, y: q.y + e[0] * DOG.side - e[1] * DOG.back, clip: q.v > 0.02 ? 'walk' : 'idle' };
  }
  return at(A.plan, clock + A.start);
}
function update(A, dt) {
  A.dt = dt; const p = place(A), show = !p.hidden && p.x < 41.5 && p.x > -4.4; A.pos = p; A.h.visible = show; A.under.visible = show; for (const f of A.feet) f.spot.visible = show; if (!show) { A.shown = false; return; }
  const target = Math.atan2(p.dir[0], -p.dir[1]);
  if (!A.shown) { A.ang = target; A.angV = 0; A.px = p.x; A.py = p.y; for (const k of ['w', 'feel', 'gap', 'goal']) A[k] = k === 'w' ? {} : null; }
  A.goal = A.ang + angleTo(A.ang, target); glide(A, 'ang', A.goal, p.v > 0.05 ? 9 : 6.5, dt, 3.4); const turning = p.v < 0.05 ? Math.min(1, Math.abs(A.angV) / 1.2) : 0;
  const real = A.kind === 'dog' && A.shown && dt > 0 ? Math.min(2.4, Math.hypot(p.x - A.px, p.y - A.py) / dt) : p.v; if (A.kind === 'dog') { if (!A.shown) A.v = null; glide(A, 'v', real, 14, dt); } else A.v = real; A.px = p.x; A.py = p.y; A.shown = true;
  // walking clip runs exactly as fast as the ground passes, so shoes do not slide
  const walk = Math.max(Math.min(1, Math.max(0, A.v) / (A.speed * 0.6)), turning * 0.6), rest = p.clip === 'walk' ? 'idle' : p.clip;
  for (const n in A.act) { const w = n === 'walk' ? walk : n === rest ? 1 - walk : 0; glide(A.w, n, w, n === 'walk' ? 13 : 9, dt); }
  let sum = 0; for (const n in A.act) sum += Math.max(0, A.w[n]); for (const n in A.act) A.act[n].setEffectiveWeight(Math.max(0, A.w[n]) / (sum || 1));
  if (A.act.walk) A.act.walk.setEffectiveTimeScale(Math.max(0.35 + 0.5 * turning, A.v / A.speed)); for (const b of A.touch) b.bone.quaternion.copy(b.clean); A.mx.update(dt); for (const b of A.touch) b.clean.copy(b.bone.quaternion);
  const gy = stepGround(p.x, p.y); v3(p.x, p.y, gy, A.h.position); A.h.rotation.y = A.ang;
  if (A.tail && A.w.sit > 0.01) { A.o.updateWorldMatrix(true, true); rotateWorld(A.tail, Q.setFromAxisAngle(Va.set(Math.cos(A.ang), 0, -Math.sin(A.ang)), 0.66 * A.w.sit)); }
  // head turns, blinking, a small smile
  if (A.neck && walk < 2) {
    A.lookT = (A.lookT ?? 1) - dt; if (A.lookT < 0) { A.lookT = 1.6 + Math.random() * 3.5; A.lookTo = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 0.9; }
    glide(A, 'look', A.lookTo, 4, dt); A.o.updateWorldMatrix(true, true);
    rotateWorld(A.neck, Q.setFromAxisAngle(UP, A.look * 0.4)); rotateWorld(A.head, Q.setFromAxisAngle(UP, A.look * 0.6));
    A.blink -= dt; if (A.blink < -0.16) A.blink = 1.8 + Math.random() * 3.6; const e = A.blink < 0 ? Math.sin(Math.min(1, -A.blink / 0.16) * Math.PI) : 0;
    for (const m of A.faces) { const D = m.morphTargetDictionary, I = m.morphTargetInfluences; I[D.blinkL] = I[D.blinkR] = e; I[D.smileL] = I[D.smileR] = A.smile || 0.12; }
  }
  // shoes on the real ground
  A.h.updateMatrixWorld(true); let low = 0; const G = [];
  for (const f of A.feet) { f.foot.getWorldPosition(Vc); const g = stepGround(Vc.x, -Vc.z); G.push(g); low = Math.min(low, g - gy); }
  if (A.kind === 'person') {
    A.h.position.y += low; A.h.updateMatrixWorld(true); A.feet.forEach((f, i) => { const dy = G[i] - gy - low; if (Math.abs(dy) > 0.0004) plantLeg(f, dy); });
    // heel and toe tip of the lower shoe always touch the ground: no sinking, no floating
    let gap = 9; for (const f of A.feet) for (const [b, q] of [[f.foot, f.heel], [f.toe, f.tip]]) { Vc.copy(q); b.localToWorld(Vc); gap = Math.min(gap, Vc.y - stepGround(Vc.x, -Vc.z)); }
    A.h.position.y -= glide(A, 'gap', gap, 32, dt); A.h.updateMatrixWorld(true);
  } else if (A.kind === 'dog') { let gap = 9; for (const f of A.feet) { f.foot.getWorldPosition(Vc); gap = Math.min(gap, Vc.y - stepGround(Vc.x, -Vc.z) - f.rest); } A.h.position.y -= glide(A, 'gap', gap, 32, dt); A.h.updateMatrixWorld(true); }
  A.feet.forEach((f, i) => { f.foot.getWorldPosition(Vc); const up = Vc.y - G[i] - f.rest, s = Math.max(0, 1 - up / 0.13); f.spot.position.set(Vc.x + Math.sin(A.ang) * (A.kind === 'person' ? 0.07 : 0), G[i] + 0.004, Vc.z + Math.cos(A.ang) * (A.kind === 'person' ? 0.07 : 0)); f.spot.rotation.y = A.ang; f.spot.material.opacity = s * blobK; });
  A.under.position.set(A.h.position.x, gy + 0.003, A.h.position.z); A.under.rotation.y = A.ang; A.under.material.opacity = blobK * 0.5;
  A.u.value = lerp(sunAt(from, p.x, p.y, 1), sunAt(now, p.x, p.y, 1), mixT) * 0.35 * (1 - Math.exp(-dt * 8)) / 0.35 + A.u.value * Math.exp(-dt * 8); if (dt === 0) A.u.value = sunAt(now, p.x, p.y, 1);
}

// ---------------------------------------------------------------- falling leaves
const leafN = 14, leaf = new T.InstancedMesh(new T.PlaneGeometry(0.05, 0.028), new T.MeshLambertMaterial({ color: 0x5d7030, side: T.DoubleSide }), leafN), Lf = Array.from({ length: leafN }, () => ({ t: Math.random() * 9, x: 0, y: 0, s: 1 }));
leaf.frustumCulled = false; S.add(leaf); const M4 = new T.Matrix4(), Eu = new T.Euler();
function leaves(dt, t) { Lf.forEach((l, i) => { l.t += dt; if (l.t > 11 || !l.on) { l.on = 1; l.t = l.t > 11 ? 0 : l.t; const tr = Math.random() < 0.6 ? 14.2 : 24; l.x = tr - Math.random() * 3 + 0.8; l.y = -3.3 + (Math.random() - 0.5) * 3; l.s = 0.7 + Math.random() * 0.7; l.p = Math.random() * 9; }
  const g = ground(l.x, l.y), z = Math.max(g + 0.012, 4.4 - l.t * 0.62), fly = z > g + 0.02 ? 1 : 0; l.x -= dt * fly * 0.35; if (fly) l.r = t * 2.4 + l.p; Eu.set(fly * Math.sin(l.r) * 1.2, l.r, fly * Math.cos(l.r * 1.3) - Math.PI / 2 * 0, 'YXZ'); Q.setFromEuler(Eu); if (!fly) Q.setFromEuler(Eu.set(-Math.PI / 2, 0, l.r)); M4.compose(v3(l.x + fly * Math.sin(l.r * 0.5) * 0.25, l.y, z, Va), Q, Vb.setScalar(l.s)); leaf.setMatrixAt(i, M4); }); leaf.instanceMatrix.needsUpdate = true; }

// ---------------------------------------------------------------- camera window inside the big picture
const AR = 0.75, view = { cx: 0.44, cy: 0.5, z: 1, tz: 1, tx: 0.44, ty: 0.5, follow: null }; const V2 = new T.Vector3();
function size() { const s = $('stage').getBoundingClientRect(); view.a = s.width / s.height; R.setPixelRatio(Math.min(devicePixelRatio, quality)); R.setSize(s.width, s.height, false); }
let quality = 2; addEventListener('resize', size);
function camera(dt) {
  if (view.follow?.pos && view.follow.h.visible) { const A = view.follow; V2.copy(A.h.position); V2.y += A.kind === 'person' ? 1.0 : 0.35; V2.project(base); view.tx = V2.x / 2 + 0.5; view.ty = V2.y / 2 + 0.5; }
  const k = dt ? 1 - Math.exp(-dt * 4.5) : 1; view.z = lerp(view.z, view.tz, k); const w = Math.min(1, view.a / AR) / view.z, h = Math.min(1, AR / view.a) / view.z; view.w = w; view.h = h;
  view.cx = lerp(view.cx, T.MathUtils.clamp(view.tx, w / 2, 1 - w / 2), k); view.cy = lerp(view.cy, T.MathUtils.clamp(view.ty, h / 2, 1 - h / 2), k); const cx = T.MathUtils.clamp(view.cx, w / 2, 1 - w / 2), cy = T.MathUtils.clamp(view.cy, h / 2, 1 - h / 2);
  bgU.rect.value.set(cx - w / 2, cy - h / 2, w, h); cam.setViewOffset(1440, 1920, (cx - w / 2) * 1440, (1 - cy - h / 2) * 1920, w * 1440, h * 1920);
}
const base = new T.PerspectiveCamera(48, AR, 3, 200);

// ---------------------------------------------------------------- touch: drag to look, two fingers or wheel to zoom, tap somebody to follow
const pts = new Map(); let pinch = 0, moved = 0;
canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); moved = 0; pinch = 0; });
canvas.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.hypot(dx, dy); const r = canvas.getBoundingClientRect();
  if (pts.size === 1 && moved > 8) { setFollow(null, true); view.tx = T.MathUtils.clamp(view.tx - dx / r.width * view.w, view.w / 2, 1 - view.w / 2); view.ty = T.MathUtils.clamp(view.ty + dy / r.height * view.h, view.h / 2, 1 - view.h / 2); }
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) view.tz = T.MathUtils.clamp(view.tz * d / pinch, 1, 2.6); pinch = d; }
});
const up = e => { const one = pts.size === 1; pts.delete(e.pointerId); pinch = 0; if (one && moved < 8 && e.type === 'pointerup') tap(e); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); view.tz = T.MathUtils.clamp(view.tz * Math.exp(-e.deltaY * 0.001), 1, 2.6); }, { passive: false });
function tap(e) { const r = canvas.getBoundingClientRect(); let best = null, bd = 46; for (const A of actors) { if (!A.h.visible) continue; V2.copy(A.h.position); V2.y += A.kind === 'person' ? 0.95 : 0.3; V2.project(cam); const d = Math.hypot((V2.x / 2 + 0.5) * r.width - (e.clientX - r.left), (0.5 - V2.y / 2) * r.height - (e.clientY - r.top)); if (d < bd) { bd = d; best = A; } } if (best) setFollow(best); else setFollow(null); }
function setFollow(A, keep) { view.follow = A; if (A) view.tz = 1.9; else if (!keep) { view.tz = 1; view.tx = 0.44; view.ty = 0.5; } for (const b of $('who').children) b.setAttribute('aria-pressed', A ? (b.dataset.k === A.kind) : b.dataset.k === 'street' && !keep); }
let nextP = 0;
for (const b of $('who').children) b.onclick = () => { const k = b.dataset.k; if (k === 'street') return setFollow(null); if (k === 'person') { const v = actors.filter(a => a.kind === 'person' && a.h.visible && a.pos.x > 0.5 && a.pos.x < 16 && a.pos.y > -8); if (v.length) setFollow(v[nextP++ % v.length]); return; } const A = actors.find(a => a.kind === k); if (A.h.visible) setFollow(A); else say('Shield is on his way. Try again in a few seconds.'); };
let sayT; function say(t) { $('say').textContent = t; $('say').classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => $('say').classList.remove('on'), 2600); }

// ---------------------------------------------------------------- day and night
const pics = {};
function setLight(n, quick) { if (n === now && !quick) return; from = quick ? n : mixT < 0.5 ? from : now; now = n; mixT = quick ? 1 : 0; bgU.a.value = pics[from]; bgU.b.value = pics[now]; document.body.dataset.light = n; for (const b of $('light').children) b.setAttribute('aria-pressed', b.dataset.k === n); const e = i => new T.Vector3(i === 0, i === 1, i === 2); shadowMat.uniforms.wa.value.copy(e(LIGHTS.indexOf(from))); shadowMat.uniforms.wb.value.copy(e(LIGHTS.indexOf(now))); }
let auto = false, autoT = 0;
for (const b of $('light').children) b.onclick = () => { if (b.dataset.k === 'auto') { auto = !auto; autoT = 0; b.setAttribute('aria-pressed', auto); if (auto) setLight(LIGHTS[(LIGHTS.indexOf(now) + 1) % 4]); return; } auto = false; $('auto').setAttribute('aria-pressed', false); setLight(b.dataset.k); $('auto').setAttribute('aria-pressed', false); };

// ---------------------------------------------------------------- run
let time = 0, last = 0, frames = 0, ft = 0, slow = 0, low = 999;
function step(dt) {
  time += dt; clock += dt; bgU.time.value = time; if (auto && (autoT += dt) > 11) { autoT = 0; setLight(LIGHTS[(LIGHTS.indexOf(now) + 1) % 4]); $('auto').setAttribute('aria-pressed', true); }
  if (mixT < 1) mixT = Math.min(1, mixT + dt / 3.5); const k = mixT * mixT * (3 - 2 * mixT); bgU.k.value = k; shadowMat.uniforms.k.value = k; applyLight(k);
  for (const A of actors) update(A, dt); leaves(dt, time); camera(dt);
}
function draw() { R.clear(); R.render(S, cam); }
function loop(t) {
  requestAnimationFrame(loop); if (document.hidden) { last = t; return; } const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t; step(dt); draw();
  frames++; if (t - ft > 1000) { const f = Math.round(frames * 1000 / (t - ft)); if (time > 4) { low = Math.min(low, f); slow = f < 42 ? slow + 1 : 0; if (slow > 2 && quality > 1) { quality = Math.max(1, quality - 0.35); slow = 0; low = 999; size(); } } $('fps').textContent = `${f} frames per second, lowest ${low === 999 ? f : low}. Sharpness ${quality.toFixed(2)}`; frames = 0; ft = t; }
}
async function start() {
  L = await get('street/street.json', 'json'); total = L.bytes; const pv = v3(...L.cam.pos), lk = v3(...L.cam.look, new T.Vector3());
  for (const c of [cam, base]) { c.position.copy(pv); c.up.set(0, 1, 0); c.lookAt(lk); c.updateMatrixWorld(); c.updateProjectionMatrix(); } base.matrixWorldInverse.copy(base.matrixWorld).invert();
  const [n, d, m, vp] = await Promise.all([picture('street/noon.webp'), picture('street/depth.png', T.NearestFilter), picture('street/leaves.webp'), get('street/sun.bin', 'buf')]);
  pics.noon = n; bgU.depth.value = d; bgU.mask.value = m; vis = new Uint8Array(vp);
  const o = L.vis, g = new Uint8Array(o.w * o.h * 4); for (let i = 0; i < o.w * o.h; i++) { for (let c = 0; c < 3; c++) g[i * 4 + c] = vis[i * 8 + c * 2]; g[i * 4 + 3] = 255; }
  const vt = new T.DataTexture(g, o.w, o.h); vt.minFilter = vt.magFilter = T.LinearFilter; vt.needsUpdate = true; shadowMat.uniforms.va.value = vt; makeGround();
  const jobs = Object.entries(PEOPLE).map(([k, a]) => actor(k, { kind: 'person', speed: a.speed, plan: plan(a), start: START[k] || 0, smile: k === 'Chef_Female_01' ? 0.55 : 0.12 }));
  const people = await Promise.all(jobs); const dog = await actor('Shield', { kind: 'dog', speed: 0.625 }); dog.master = people.find(p => p.file === DOG.of); await actor('Cat', { kind: 'cat', speed: 0.17, plan: plan(CAT), start: 3 });
  sun.shadow.mapSize.setScalar(2048); await Promise.all(['sunrise', 'sunset', 'night'].map(async k => pics[k] = await picture(`street/${k}.webp`)));
  size(); setLight(LIGHTS.includes(params.get('light')) ? params.get('light') : 'noon', true); step(0); draw(); $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 900);
  window.game = { step, draw, actors, view, setLight, setFollow, set clock(v) { clock = v; }, get clock() { return clock; }, R, T }; if (!params.has('still')) requestAnimationFrame(loop);
}
start().catch(e => { console.error(e); $('msg').textContent = 'The street could not load. Check the internet connection and open the app again.'; });

$('info').onclick = () => $('about').showModal(); $('close').onclick = () => $('about').close();
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname)) {
  const had = navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && time < 20) location.reload(); });   // a new version opens by itself
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}

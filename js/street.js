// The living street: the rendered picture, people, animals, vans, weather and defenses.
import * as T from 'three';
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../lib/libs/meshopt_decoder.module.js';
import { PEOPLE, PERIOD, START, CAT, plan, at, ground, stepGround, flat } from './walks.js';

const LIGHTS = ['sunrise', 'noon', 'sunset', 'night'];
export let R; const S = new T.Scene(), cam = new T.PerspectiveCamera(50, 1.35, 3, 200), base = new T.PerspectiveCamera(50, 1.35, 3, 200);
export const scene = S, camera3 = cam, THREE = T;
const v3 = (x, y, z, o = new T.Vector3()) => o.set(x, z, -y);          // street metres -> screen world

// loading, with the number of bytes for the progress picture
let onBytes = () => {};
async function get(url, kind) {
  const r = await fetch(url, /streets\//.test(url) ? { cache: 'no-cache' } : undefined);   // never an old street from the memory of the browser
  if (!r.ok) throw new Error(url + ' ' + r.status);
  const rd = r.body.getReader(), parts = [];
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); onBytes(value.length); }
  const b = new Blob(parts); return kind === 'json' ? JSON.parse(await b.text()) : kind === 'buf' ? b.arrayBuffer() : b;
}
async function picture(url, filter = T.LinearFilter) {
  const bmp = await createImageBitmap(await get(url), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' });
  const t = new T.Texture(bmp); t.flipY = false; t.colorSpace = T.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = filter; t.needsUpdate = true; R.initTexture(t); bmp.close?.(); return t;
}
const lerp = (a, b, k) => a + (b - a) * k;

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


// ---------------------------------------------------------------- the street picture, with depth so people can walk behind things
const bgU = { a: { value: null }, b: { value: null }, k: { value: 0 }, depth: { value: null }, mask: { value: null }, rect: { value: new T.Vector4(0, 0, 1, 1) }, time: { value: 0 }, wind: { value: 1 }, gloom: { value: 0 }, inv: { value: new T.Matrix4() }, px: { value: new T.Vector2(1 / 2560, 1 / 1900) }, curb: { value: 1 }, dark: { value: 0 } };
const bg = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
  uniforms: bgU, toneMapped: false, depthFunc: T.AlwaysDepth,
  vertexShader: 'varying vec2 p; uniform vec4 rect; void main(){ p = rect.xy + uv * rect.zw; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
  fragmentShader: `varying vec2 p; uniform sampler2D a, b, depth, mask; uniform float k, time, wind, gloom, curb, dark; uniform mat4 inv; uniform vec2 px;
  vec3 at_( vec2 u ){ return mix( texture2D( a, u ).rgb, texture2D( b, u ).rgb, k ); }
  void main(){
    if ( p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0 ) {            // zoomed out: a calm dark frame around the whole place
      vec2 o = max( max( -p, p - 1.0 ), 0.0 ); float s = exp( -70.0 * length( o ) ); gl_FragColor = vec4( mix( vec3( 0.055, 0.105, 0.19 ), vec3( 0.015, 0.03, 0.06 ), s ), 1.0 ); gl_FragDepth = 0.0; return;
    }
    float m = texture2D( mask, p ).r; vec2 q = p;
    if ( m > 0.01 ) {                                                  // only leaves move: a slow swing and a small flutter. Trunks, lamps and houses stand still
      float gust = 0.6 + 0.4 * sin( time * 0.45 + p.x * 9.0 );
      q += m * wind * gust * ( vec2( sin( time * 0.9 + p.x * 11.0 ), 0.35 * sin( time * 1.1 + p.x * 13.0 + p.y * 5.0 ) ) * 0.0010 + vec2( sin( time * 2.6 + p.y * 71.0 + p.x * 38.0 ), sin( time * 2.1 + p.x * 83.0 ) ) * 0.00042 );
    }
    vec3 c = mix( texture2D( a, q ).rgb, texture2D( b, q ).rgb, k ); vec4 d = texture2D( depth, q );
    if ( gloom > 0.01 ) {                                              // rain: cool light, clear edges, a bright cloudy sky and a wet shining curb
      vec2 e = max( px * 1.6, fwidth( p ) * 1.2 ); vec3 soft = ( at_( q + vec2( e.x, 0.0 ) ) + at_( q - vec2( e.x, 0.0 ) ) + at_( q + vec2( 0.0, e.y ) ) + at_( q - vec2( 0.0, e.y ) ) ) * 0.25;
      vec3 s = clamp( c + ( c - soft ) * 0.6, 0.0, 1.0 ); float gr = dot( s, vec3( 0.3, 0.6, 0.1 ) ); vec3 g = mix( vec3( gr ), s, 0.68 ); g = ( g + 0.10 * g * ( 1.0 - g ) ) * vec3( 0.78, 0.85, 0.96 );
      float sky = smoothstep( 0.97, 0.995, d.r ); g = mix( g, vec3( 0.47, 0.53, 0.61 ) * ( 0.80 + 0.22 * gr ) + 0.03 * sin( p.x * 9.0 + p.y * 14.0 + time * 0.25 ), sky );
      float dz = ( d.r * 255.0 * 256.0 + d.g * 255.0 ) / 65535.0; vec4 w = inv * vec4( q * 2.0 - 1.0, dz * 2.0 - 1.0, 1.0 ); w /= w.w; float y = -w.z, aa = max( fwidth( y ) * 0.9, 0.012 );
      if ( curb > 0.5 && sky < 0.01 && w.y < 0.22 ) { float l = smoothstep( 0.075 + aa, 0.075, abs( y + 4.075 ) ) + 0.7 * smoothstep( 0.075 + aa, 0.075, abs( y + 11.08 ) ); g += l * vec3( 0.20, 0.24, 0.29 ); if ( y < -4.2 && y > -11.0 ) g *= 0.88 + 0.10 * sin( y * 3.0 + w.x * 0.7 ) * gr; }
      c = mix( c, g, gloom );
    }
    if ( dark > 0.01 ) { float gr = dot( c, vec3( 0.3, 0.6, 0.1 ) ); c = mix( c, mix( vec3( gr ), c, 0.4 ) * vec3( 0.36, 0.44, 0.62 ), dark ); }   // no electricity
    gl_FragColor = vec4( c, 1.0 );
    gl_FragDepth = min( 1.0, ( d.r * 255.0 * 256.0 + d.g * 255.0 ) / 65535.0 + 0.00035 );
  }`
}));
bg.frustumCulled = false; bg.renderOrder = -10; S.add(bg);

// ---------------------------------------------------------------- light
const sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 90 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 2.5;
const probe = new T.LightProbe(); S.add(sun, sun.target, probe);
const lampSpots = [[10.9, -3.62, 3.8, 30], [-5.5, -3.62, 3.8, 30], [6, -11.6, 3.8, 30], [20, -3.62, 3.8, 30], [7.5, -0.35, 1.9, 13]];
const lamps = lampSpots.map(([x, y, z]) => { const l = new T.PointLight(0xffb062, 0, 0, 2); v3(x, y, z, l.position); S.add(l); return l; });
v3(6.2, -4.5, 0, sun.target.position); sun.target.updateMatrixWorld();
let gloom = 0, windNow = 1; let L, now = 'noon', from = 'noon', mixT = 1, vis;
const st = { dir: new T.Vector3(), col: new T.Color(), sh: Array.from({ length: 9 }, () => new T.Vector3()) };
function applyLight(k) {
  const A = L.lights[from], B = L.lights[now];
  v3(...A.dir, st.dir).lerp(v3(...B.dir, new T.Vector3()), k).normalize(); sun.position.copy(st.dir).multiplyScalar(flat.on ? 60 : 42).add(sun.target.position);
  sun.color.setRGB(...A.sun.map((v, i) => lerp(v, B.sun[i], k))); sun.intensity = 1 - 0.85 * gloom;
  for (let i = 0; i < 9; i++) probe.sh.coefficients[i].set(...A.sh[i].map((v, c) => lerp(v, B.sh[i][c], k)));
  lamps.forEach((l, i) => l.intensity = ( 1 - dark ) * (L.poles ? L.poles[i][3] : lampSpots[i][3]) * Math.max(lerp(A.lamps, B.lamps, k), gloom * 0.4) * (l.on ?? 1) + (l.extra || 0));
  R.toneMappingExposure = ( 1 - 0.40 * gloom ) * ( 1 - 0.5 * dark ) * 2 ** lerp(A.exp, B.exp, k); shadowMat.uniforms.power.value = lerp(A.shadow, B.shadow, k); blobK = lerp(A.blob, B.blob, k);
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
let grounded = null, plain = null;
function makeGround() {
  if (plain) plain.visible = flat.on; if (grounded) grounded.visible = !flat.on;
  if (flat.on) { if (plain) return; const o = L.vis, w = o.w * o.s, h = o.h * o.s; plain = new T.Mesh(new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2).translate(o.x + w / 2, 0.012, -o.y - h / 2), shadowMat); shadowMat.side = T.DoubleSide; plain.receiveShadow = true; plain.renderOrder = -5; plain.frustumCulled = false; S.add(plain); return; }
  if (grounded) return;
  const xs = [], ys = [], P = [], U = [], I = [], o = L.vis;
  for (let x = -8; x <= 40; x += 0.4) xs.push(+x.toFixed(2)); xs.push(-3, -2, 2.4, 3.4); xs.sort((a, b) => a - b);
  for (const [a, b, s] of [[0, -3.2, 0.4], [-3.3, -3.99, 0.115], [-4.0, -4.14, 0.14], [-4.152, -4.3, 0.074], [-4.4, -11, 0.4], [-11.16, -14.5, 0.8]]) for (let y = a; y >= b - 1e-6; y -= s) ys.push(+y.toFixed(3));
  for (const y of ys) for (const x of xs) { P.push(x, ground(x, y), -y); U.push((x - o.x) / (o.w * o.s), (y - o.y) / (o.h * o.s)); }
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new T.Mesh(g, shadowMat); shadowMat.side = T.DoubleSide; m.receiveShadow = true; m.renderOrder = -5; m.frustumCulled = false; S.add(m); grounded = m;
}
// soft dark spot where a shoe or a paw touches the ground
const spot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
const spotGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const makeSpot = (w, l) => { const m = new T.Mesh(spotGeo, new T.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false, toneMapped: false, color: 0x05060a, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -16 })); m.scale.set(w, 1, l); m.renderOrder = -4; S.add(m); return m; };

// ---------------------------------------------------------------- people and animals
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
export const actors = [];
function tune(mat, u) {                                                // each person gets only the sun that reaches the place where he stands
  mat.metalness = 0; mat.envMapIntensity = 0;
  mat.onBeforeCompile = s => { s.uniforms.uSun = u; s.fragmentShader = 'uniform float uSun;\n' + s.fragmentShader.replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= uSun;')); };
  mat.customProgramCacheKey = () => 'sun';
}
export const DIR = { bakery: 'bakerytop', flowers: 'flowertop' };                 // the folder of a place, if it has another name
const C5 = ['Construction_Male_01', 'Construction_Male_04', 'Construction_Male_05', 'Construction_Male_06', 'Construction_Male_07', 'Construction_Male_08', 'Business_Male_01', 'truck'], C7 = [...C5, 'Construction_Male_02', 'Medical_Male_02', 'Business_Male_05'], SHOPM = ['Medical_Male_03', 'Medical_Female_02', 'Business_Female_04'], CREWF = new Set([...C7, ...SHOPM]);
export const CREW = { parking: ['Construction_Male_07', 'Construction_Male_08', 'Business_Male_01', 'Business_Male_05'], factory: [...C5, 'Business_Male_05'], bigfactory: C7, building: C7, harbour: C7, flowers: SHOPM, mall: ['Construction_Male_07', 'Business_Male_01', 'Business_Male_05', ...SHOPM] };      // people who work in several places: one folder for all
const raw = {}, HOMES = { Business_Female_01: 'streets/bigfactory/', Construction_Male_03: 'streets/building/', Business_Male_02: 'streets/mall/', Pilot_Female_01: 'streets/harbour/', Medical_Male_01: 'streets/bakerytop/', Medical_Female_01: 'streets/bakerytop/', Business_Female_03: 'streets/bakerytop/',  Female_Adult_17: 'streets/beach/', Female_Adult_03: 'streets/beach/', Male_Adult_04: 'streets/online/', Male_Adult_14: 'streets/online/', buoy: 'streets/beach/', chest: 'streets/beach/', car_suv: 'streets/parking/', car_saloon: 'streets/parking/', car_fast: 'streets/parking/', car_pickup: 'streets/parking/', car_sport: 'streets/parking/', car_taxi: 'streets/parking/' }, MEN_ = ['Construction_Male_01', 'Construction_Male_04', 'Construction_Male_05', 'Construction_Male_06', 'Construction_Male_07', 'Construction_Male_08', 'Business_Male_01'], load = file => raw[file] ||= get((CREWF.has(file) ? 'streets/crew/' : HOMES[file] || 'models/') + file + '.glb', 'buf').then(b => loader.parseAsync(b, ''));
function copy(src) {                                                   // a second person with the same pictures, but with his own bones
  const c = src.clone(), A = [], B = []; src.traverse(x => A.push(x)); c.traverse(x => B.push(x)); const m = new Map(A.map((x, i) => [x, B[i]]));
  A.forEach((x, i) => { if (x.isMesh) B[i].material = x.material.clone(); if (x.isSkinnedMesh) { B[i].skeleton = new T.Skeleton(x.skeleton.bones.map(b => m.get(b)), x.skeleton.boneInverses); B[i].bindMatrix.copy(x.bindMatrix); B[i].bindMatrixInverse.copy(x.bindMatrixInverse); } if (x.morphTargetInfluences) B[i].morphTargetInfluences = x.morphTargetInfluences.slice(); }); return c;
}
const FURS = [null, [0.16, 0.155, 0.16], [1.25, 1.27, 1.32], [0.62, 0.64, 0.68], [0.75, 0.5, 0.32], [1.3, 1.08, 0.78], [0.3, 0.19, 0.12], [0.42, 0.43, 0.5]]; let cats = 0;   // orange, black, white, grey, brown
function dye(q, u, fur) { tune(q, u); const old = q.onBeforeCompile; q.onBeforeCompile = s => { old(s); s.uniforms.fur = { value: new T.Vector3(...fur) }; s.fragmentShader = 'uniform vec3 fur;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float gy = dot( diffuseColor.rgb, vec3( 0.4, 0.4, 0.2 ) ); diffuseColor.rgb = pow( gy, 0.7 ) * fur;'); }; q.customProgramCacheKey = () => 'cat'; }
async function actor(file, opt) {
  const g = await load(file), mv = opt.kind === 'person' ? await load('moves') : null, o = copy(g.scene), u = { value: 1 }, faces = [], fur = opt.thief ? FURS[cats++ % FURS.length] : null;
  const ani = Math.min(8, R.capabilities.getMaxAnisotropy());
  o.traverse(m => {
    if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const q = m.material; if (fur && /Fur/.test(q.name)) dye(q, u, fur); else if (opt.coat && !/eye|tongue|teeth/i.test(q.name)) dye(q, u, opt.coat); else tune(q, u);
    for (const k of ['map', 'normalMap']) if (q[k]) q[k].anisotropy = ani;
    if (q.transparent || q.alphaTest) { q.transparent = false; q.alphaTest = 0.4; q.alphaToCoverage = true; q.side = T.DoubleSide; }
    if (/Whisker/.test(q.name)) m.visible = false;
    if (/Eye_/.test(q.name)) { q.color.multiplyScalar(0.45); q.emissive?.setScalar(0); }
    if (/Fur/.test(q.name)) { q.color.multiplyScalar(0.62); q.roughness = 0.95; }
    if (m.morphTargetDictionary) faces.push(m);
  });
  const h = new T.Group(); h.add(o); S.add(h);
  const mx = new T.AnimationMixer(o), act = {}; const clips = g.animations.slice(); if (mv) { let hip, from; o.traverse(b => { if (/Pelvis/.test(b.name)) hip = b; }); mv.scene.traverse(b => { if (/Pelvis/.test(b.name)) from = b; });
    for (const c of mv.animations) { const k = c.clone(); for (const t of k.tracks) if (/Pelvis.position/.test(t.name)) { t.values = t.values.slice(); for (let i = 0; i < t.values.length; i++) t.values[i] = hip.position.getComponent(i % 3) + (t.values[i] - from.position.getComponent(i % 3)); } clips.push(k); } }
  for (const c of clips) { c.name = c.name.split('.')[0]; const a = mx.clipAction(c); a.setEffectiveWeight(0); act[c.name] = a; a.time = Math.random() * c.duration; }
  const bone = n => { let r; o.traverse(b => { if (b.isBone && b.name.replace(/[\s_]/g, '') === n) r = b; }); return r; };
  const A = { file, h, o, u, mx, act, faces, w: {}, ang: 0, blink: 1 + Math.random() * 3, look: 0, lookTo: 0, ...opt }; A.rest = act.idle ? 'idle' : Object.keys(act).find(n => !/walk|run/.test(n)) || 'walk';
  A.feet = opt.kind === 'person' ? ['L', 'R'].map(s => ({ thigh: bone(`Bip01${s}Thigh`), calf: bone(`Bip01${s}Calf`), foot: bone(`Bip01${s}Foot`), toe: bone(`Bip01${s}Toe0`), spot: makeSpot(0.24, 0.42), rest: 0.105 }))
    : opt.kind === 'dog' ? ['L Toe0', 'R Toe0', 'L Finger0', 'R Finger0'].map(n => ({ foot: bone('dog' + n.replace(' ', '')), spot: makeSpot(0.17, 0.22), rest: 0.055 })) : [];
  if (opt.kind === 'person') {                                         // find heel and toe tip while standing still
    (act[A.rest] || act.walk).setEffectiveWeight(1); mx.update(0); h.updateMatrixWorld(true);
    for (const f of A.feet) { f.foot.getWorldPosition(Vc); f.toe.getWorldPosition(Vb); Vt.subVectors(Vb, Vc).setY(0).normalize(); f.heel = f.foot.worldToLocal(new T.Vector3(Vc.x - Vt.x * 0.06, 0, Vc.z - Vt.z * 0.06)); f.tip = f.toe.worldToLocal(new T.Vector3(Vb.x + Vt.x * 0.06, 0, Vb.z + Vt.z * 0.06)); }
  } else if (opt.kind === 'dog') { act.idle.setEffectiveWeight(1); mx.update(0); h.updateMatrixWorld(true); for (const f of A.feet) { f.foot.getWorldPosition(Vc); f.rest = Vc.y; } }
  A.tail = opt.kind === 'cat' ? bone('Tail1') : null; A.neck = bone('Bip01Neck'); A.head = bone('Bip01Head'); if (opt.kind === 'person') { A.arms = ['L', 'R'].map(q => ({ s: q === 'L' ? 1 : -1, u: bone(`Bip01${q}UpperArm`), f: bone(`Bip01${q}Forearm`), h: bone(`Bip01${q}Hand`) })); A.spine = bone('Bip01Spine1'); } if (file === 'Goose') A.wings = ['L', 'R'].map(q => ({ s: q === 'L' ? 1 : -1, u: bone(`goose${q}UpperArm`), f: bone(`goose${q}Forearm`) }));
  if (file === 'Cat') { A.legs = [['Front', 'L', 0], ['Front', 'R', 0.5], ['Hind', 'L', 2.5], ['Hind', 'R', 2.95]].map(([k, s, ph]) => ({ ph, front: k === 'Front', up: bone(k + 'Upper' + s), low: bone(k + 'Lower' + s), pas: bone(k + 'Pastern' + s) })); A.back = bone('Spine'); A.jaw = bone('Head'); }
  A.touch = [...(A.legs || []).flatMap(l => [l.up, l.low, l.pas]), A.back, A.neck, A.head, A.tail, A.spine, ...(A.arms || []).flatMap(a => [a.u, a.f]), ...(A.wings || []).flatMap(a => [a.u, a.f]), ...(opt.kind === 'person' ? A.feet.flatMap(f => [f.thigh, f.calf, f.foot]) : [])].filter(Boolean).map(b => ({ bone: b, clean: b.quaternion.clone() })); A.under = makeSpot(...(opt.kind === 'person' ? [0.85, 0.95] : opt.kind === 'dog' ? [0.5, 1.25] : [0.26, 0.5]));
  h.visible = false; actors.push(A); return A;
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
// arms, back and wings that act on top of the walking clip: push, lift, carry, hammer, flap
const Fd = new T.Vector3(), Sd = new T.Vector3(), Dd = new T.Vector3(), Qi = new T.Quaternion();
function aim(b, tip, d, k) { if (k < 0.01) return; b.getWorldPosition(Va); tip.getWorldPosition(Vb); Vb.sub(Va).normalize(); rotateWorld(b, Q.setFromUnitVectors(Vb, Vt.copy(d).normalize()).slerp(Qi, 1 - k)); }
function pose(A, p, dt) {
  const P = A.pose; if (!P || !(A.arms || A.wings || A.legs)) return; A.h.updateMatrixWorld(true); Fd.set(Math.sin(A.ang), 0, Math.cos(A.ang)); Sd.set(Fd.z, 0, -Fd.x); const t = clock;
  if (A.legs) { const k = glide(P, 'gallopK', P.gallop || 0, 12, dt); if (k < 0.01) return; A.beat = (A.beat || 0) + dt * (7 + 5.5 * Math.min(4, A.v || 2)); const b = A.beat; A.h.position.y += k * (0.035 + 0.045 * Math.sin(b + 0.9)); A.h.updateMatrixWorld(true); rotateWorld(A.back, Q.setFromAxisAngle(Sd, k * 0.2 * Math.sin(b + 1.4)));
    for (const l of A.legs) { const q = b + l.ph, sw = Math.sin(q); rotateWorld(l.up, Q.setFromAxisAngle(Sd, -k * (l.front ? 0.12 + 0.85 * sw : -0.05 + 0.8 * sw))); const fold = Math.max(0, Math.cos(q)); rotateWorld(l.low, Q.setFromAxisAngle(Sd, k * (l.front ? 1.0 : -0.75) * fold)); if (l.pas) rotateWorld(l.pas, Q.setFromAxisAngle(Sd, k * (l.front ? 0.5 : 0.7) * fold)); } return; }
  if (A.wings) { const k = glide(P, 'flapK', P.flap || 0, 14, dt), w = Math.sin(t * 30) * 0.9 + 0.35; if (k > 0.01) for (const a of A.wings) { rotateWorld(a.u, Q.setFromAxisAngle(Fd, -a.s * (0.9 + w) * k)); rotateWorld(a.f, Q.setFromAxisAngle(Fd, -a.s * w * 0.5 * k)); } return; }
  const push = P.push || 0, wind = P.wind || 0, up = glide(P, 'upK', P.up || 0, 16, dt), carry = glide(P, 'carryK', P.carry || 0, 12, dt), work = glide(P, 'workK', P.work || 0, 12, dt), serve = glide(P, 'serveK', P.serve || 0, 14, dt), film = glide(P, 'filmK', P.film || 0, 9, dt);
  const lean = push * 0.42 - wind * 0.16 + carry * 0.1; if (Math.abs(lean) > 0.01) rotateWorld(A.spine, Q.setFromAxisAngle(Sd, lean));
  for (const a of A.arms) { const s = a.s;
    if (up > 0.01) { const q = Math.sin(t * 17 + s * 1.3); aim(a.u, a.f, Dd.set(0, 0.75 + 0.35 * q, 0).addScaledVector(Sd, s * 0.8).addScaledVector(Fd, 0.25 * q), up); aim(a.f, a.h, Dd.set(0, 1, 0).addScaledVector(Sd, s * 0.45 * Math.sin(t * 21 + s)), up); }
    if (carry > 0.01) { aim(a.u, a.f, Dd.set(0, -0.72, 0).addScaledVector(Fd, 0.62).addScaledVector(Sd, s * 0.12), carry); aim(a.f, a.h, Dd.set(0, 0.1, 0).addScaledVector(Fd, 1).addScaledVector(Sd, -s * 0.42), carry); }
    if (serve > 0.01 && s < 0) { aim(a.u, a.f, Dd.set(0, -0.5, 0).addScaledVector(Fd, 0.7), serve); aim(a.f, a.h, Dd.set(0, 0.25, 0).addScaledVector(Fd, 1), serve); }
    if (film > 0.01) { if (s < 0) { const q = 0.05 * Math.sin(t * 2.3); aim(a.u, a.f, Dd.set(0, -0.28 + q, 0).addScaledVector(Fd, 0.85), film); aim(a.f, a.h, Dd.set(0, 0.62 + q, 0).addScaledVector(Fd, 0.7), film); } else { const q = Math.sin(t * 6); aim(a.u, a.f, Dd.set(0, -0.8, 0).addScaledVector(Sd, s * 0.45), film); aim(a.f, a.h, Dd.set(0, 0.35 + 0.35 * q, 0).addScaledVector(Fd, 0.9).addScaledVector(Sd, s * 0.25), film); } }
    if (work > 0.01) { const q = s < 0 ? Math.sin(t * 15) : 0.1; aim(a.u, a.f, Dd.set(0, -0.35 + 0.75 * q * (s < 0), 0).addScaledVector(Fd, 0.9).addScaledVector(Sd, s * 0.12), work); aim(a.f, a.h, Dd.set(0, 0.15 + 0.8 * q * (s < 0), 0).addScaledVector(Fd, 1).addScaledVector(Sd, -s * 0.2), work); }
    if (wind > 0.01) { aim(a.u, a.f, Dd.set(0, -0.75, 0).addScaledVector(Fd, -0.55).addScaledVector(Sd, s * 0.25), wind); aim(a.f, a.h, Dd.set(0, 0.35, 0).addScaledVector(Fd, 1), wind); }
    if (push > 0.01) { aim(a.u, a.f, Dd.set(0, 0.06, 0).addScaledVector(Fd, 1).addScaledVector(Sd, s * 0.05), push); aim(a.f, a.h, Dd.set(0, 0.10, 0).addScaledVector(Fd, 1).addScaledVector(Sd, -s * 0.04), push); }
  }
}
const angleTo = (a, b) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
function glide(o, key, target, speed, dt, max = 1e9) {                  // moves a value to its target softly, without a sudden start or stop
  if (o[key] == null) { o[key] = target; o[key + 'V'] = 0; return target; } if (!dt) return o[key]; o[key + 'V'] ??= 0;
  const x = speed * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), lim = 2 * max / speed, d = Math.max(-lim, Math.min(lim, o[key] - target)), t = o[key] - d, q = (o[key + 'V'] + speed * d) * dt;
  o[key + 'V'] = (o[key + 'V'] - speed * q) * e; return o[key] = t + (d + q) * e;
}
let clock = 8; export const time = () => clock;
const OFF = { hidden: true, x: 60, y: -2, v: 0, dir: [1, 0], clip: 'idle' };
const RUN = { run: 2.85, run_m: 2.88, run_f: 2.77, run_x: 3.5, run_y: 2.24, run_z: 5.84 };
function place(A) { return !A.mode ? OFF : A.mode === 'free' ? A.f : A.mode === 'plan' ? at(A.plan, clock + A.start) : at(A.script, clock - A.t0); }
function update(A, dt) {
  A.dt = dt; const p = place(A), show = !p.hidden && (flat.on ? p.x < 46 && p.x > -16 : p.x < 43 && p.x > -8.7); A.pos = p; A.h.visible = show; A.under.visible = show; for (const f of A.feet) f.spot.visible = show; if (!show) { A.shown = false; return; }
  const target = Math.atan2(p.dir[0], -p.dir[1]);
  if (!A.shown) { A.ang = target; A.angV = 0; A.px = p.x; A.py = p.y; for (const k of ['w', 'feel', 'gap', 'goal']) A[k] = k === 'w' ? {} : null; }
  A.goal = A.ang + angleTo(A.ang, target); glide(A, 'ang', A.goal, p.turn || (p.v > 0.05 ? 9 : 6.5), dt, p.turn ? 14 : 3.4); const turning = p.v < 0.05 ? Math.min(1, Math.abs(A.angV) / 1.2) : 0;
  const real = A.kind === 'dog' && A.shown && dt > 0 ? Math.min(A.mode === 'free' ? 9 : 3.4, Math.hypot(p.x - A.px, p.y - A.py) / dt) * (p.air ? 0 : 1) : p.v; if (A.kind === 'dog') { if (!A.shown) A.v = null; glide(A, 'v', real, p.air ? 40 : 14, dt); } else A.v = real; A.px = p.x; A.py = p.y; A.shown = true;
  // walking clip runs exactly as fast as the ground passes, so shoes do not slide
  if (A.legs && A.pose) A.pose.gallop = A.v > 0.55 || p.z > 0.02 ? 1 : 0;
  const walk = A.legs && A.pose?.gallop ? 0 : Math.max(Math.min(1, Math.max(0, A.v) / (Math.min(A.speed, 1) * 0.6)), turning * 0.6), rest = p.clip !== 'walk' && A.act[p.clip] ? p.clip : A.rest, gait = A.run && A.act[A.run === true ? 'run' : A.run] ? A.run === true ? 'run' : A.run : 'walk', rv = A.kind === 'dog' ? 5.6 : RUN[gait] || 2.85;
  for (const n in A.act) { const w = n === gait ? walk : n === rest ? 1 - walk : 0; glide(A.w, n, w, p.air ? 40 : n === 'walk' ? 13 : p.air ? 40 : p.turn ? 16 : 9, dt); }
  let sum = 0; for (const n in A.act) sum += Math.max(0, A.w[n]); for (const n in A.act) { const q = A.act[n], w = Math.max(0, A.w[n]) / (sum || 1); if (w > 0.002) { if (!q.isRunning()) q.play(); q.setEffectiveWeight(w); } else if (q.isRunning()) { const t = q.time; q.stop(); q.time = t; } }
  if (A.act.walk) A.act.walk.setEffectiveTimeScale(Math.max(0.35 + 0.5 * turning, A.v / A.speed)); if (gait !== 'walk') A.act[gait].setEffectiveTimeScale(p.kick || Math.max(0.5, A.v / rv)); for (const b of A.touch) b.bone.quaternion.copy(b.clean); A.mx.update(dt); for (const b of A.touch) b.clean.copy(b.bone.quaternion);
  const gy = stepGround(p.x, p.y); v3(p.x, p.y, gy, A.h.position); A.h.rotation.set(0, A.ang, 0);
  if (A.big || flat.on) A.h.scale.setScalar((A.big || 1) * (flat.on ? 1.15 : 1));
  pose(A, p, dt);
  if (p.z > 0.01 || p.tilt) {                                           // in the air: turn around the middle of the body
    const mid = (A.kind === 'person' ? 0.92 : 0.36) * (A.big || 1), low = A.kind === 'person' ? Math.abs(Math.sin(p.tilt || 0)) * 0.72 : 0; A.h.rotation.set(p.tilt || 0, A.ang, 0, 'YXZ'); Va.set(0, mid, 0).applyEuler(A.h.rotation); A.h.position.set(p.x - Va.x, gy + (p.z || 0) + mid - Va.y - low * (A.big || 1), -p.y - Va.z);
    for (const f of A.feet) f.spot.visible = false; A.under.position.set(p.x, gy + 0.004, -p.y); A.under.material.opacity = blobK * Math.max(0.12, 0.7 - 0.35 * (p.z || 0)); A.u.value = sunAt(now, p.x, p.y, 1); A.gap = null; return;
  }
  if (flat.on) {                                                        // from above: flat ground, small people. The shoes need no planting
    for (const f of A.feet) f.spot.visible = false; A.under.position.set(p.x, 0.02, -p.y); A.under.rotation.y = A.ang; A.under.material.opacity = blobK * 0.75; const u = lerp(sunAt(from, p.x, p.y, 1), sunAt(now, p.x, p.y, 1), mixT); A.u.value = dt ? lerp(A.u.value, u, 1 - Math.exp(-dt * 8)) : u; return;
  }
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


// ---------------------------------------------------------------- the cast: loaded when needed, hidden when free
const SPEED = { Male_Adult_03: 0.821, Business_Female_02: 0.9347, Female_Adult_08: 1.322, Delivery_Male_01: 1.3484, Male_Adult_12: 1.0117, Chef_Female_01: 1.2138, Female_Adult_12: 1.5305, Male_Adult_17: 1.4954, Business_Male_04: 1.3484, Male_Adult_20: 1.0117, Male_Adult_06: 1.3484, Male_Adult_09: 1.4954, Male_Adult_16: 1.0117, Male_Adult_10: 1.3484, Female_Adult_04: 1.322, Male_Adult_11: 1.0117, Security_Female_01: 1.2138, Security_Male_01: 1.0117, Construction_Female_01: 1.322, Gardener_Male_01: 1.0117, Male_Adult_01: 1.3484, Female_Adult_05: 0.9347, Shield: 0.625, Goose: 0.4, Cat: 0.17, Female_Adult_11: 1.322, Wood_Male_01: 1.0117, Female_Adult_01: 1.322, Male_Adult_13: 1.3484, Male_Adult_02: 1.0117, Female_Adult_17: 1.322, Female_Adult_03: 1.322, Male_Adult_04: 1.3484, Male_Adult_14: 1.0117 };
const cast = {};
const COATS = { Luna: [1.35, 1.22, 1.02], Rex: [0.30, 0.31, 0.36], Bruno: [0.62, 0.34, 0.2] };   // three more dogs: cream, black and chocolate
export function call(file) { return cast[file] ||= actor(COATS[file] ? 'Shield' : file, { coat: COATS[file], kind: file === 'Shield' || COATS[file] ? 'dog' : file === 'Cat' ? 'cat' : 'person', speed: SPEED[COATS[file] ? 'Shield' : file] || 1.2 }).then(A => (A.name = file, A)); }
export function stand(A, x, y, face = [-0.6, -0.8], clip = 'idle') { A.mode = 'script'; A.run = false; A.t0 = clock; A.script = plan({ speed: 1, once: 1, legs: [{ go: [[x, y], [x, y - 0.01]], stop: 1e6, face, clip }] }); }
export function walk(A, pts, { face = [-0.6, -0.8], clip = 'idle', speed, run = false, gone = false } = {}) {
  const here = A.mode && A.pos && !A.pos.hidden && A.h.visible, moving = here && A.pos.v > 0.1; if (here) pts = [[A.pos.x, A.pos.y], ...pts.filter((p, i) => i || Math.hypot(p[0] - A.pos.x, p[1] - A.pos.y) > 0.05)];
  if (pts.length < 2) return 0; A.mode = 'script'; A.run = run; A.t0 = clock; const v = speed || (run ? 2.85 : A.kind === 'dog' ? 1.6 : A.speed);
  A.script = plan({ speed: v, once: 1, legs: [{ go: pts, stop: gone ? 0.01 : 1e6, face: gone ? null : face, clip, soft: here && !moving }] }); return A.script.legs[0].dur;
}
export const free = A => { if (A) { A.mode = null; A.shown = false; A.pose = null; A.big = 0; A.h.scale.setScalar(1); A.look = 0; } };
// free movement for the action: action.js writes the place, the speed and the direction into A.f
export function hold(A, x, y, dir = [0, -1]) { A.mode = 'free'; A.f = { x, y, z: 0, tilt: 0, v: 0, dir, clip: 'idle', turn: 16 }; A.pose = { push: 0, wind: 0, up: 0, carry: 0, work: 0, serve: 0, film: 0, flap: 0 }; A.run = false; return A; }
const spare = {}; export async function spawn(file) { const L_ = spare[file] ||= []; let A = L_.find(a => !a.mode && !a.busy); if (!A) { A = await actor(file, { kind: file === 'Cat' ? 'cat' : 'person', thief: true, speed: SPEED[file] || 1.2 }); A.name = file; L_.push(A); } A.busy = true; return A; }
export function release(A) { A.busy = false; free(A); }
export const slowSun = () => sun.color.r;
let dark = 0, darkTo = 0; export const blackout = v => { darkTo = v ? 1 : 0; };
export const siteOn = () => flat.on;
export function crowd(on) { on = on && !flat.on; for (const f of ['Male_Adult_03', 'Business_Female_02']) call(f).then(A => { if (on) { A.mode = 'plan'; A.plan ||= plan(PEOPLE[f]); A.start = START[f] || 0; } else free(A); }); call('Cat').then(A => { A.mode = on ? 'plan' : null; A.plan ||= plan(CAT); A.start = 3; }); }

// ---------------------------------------------------------------- vans and things that stand on the street
let shine; function reflection() { if (shine) return shine; const s = new T.Scene(), g = new T.SphereGeometry(10, 24, 16), c = [], p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10; const k = y > 0 ? [0.55 + 0.5 * y, 0.62 + 0.55 * y, 0.75 + 0.75 * y] : [0.16, 0.14, 0.12]; c.push(...k); } g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); s.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }))); const pm = new T.PMREMGenerator(R); shine = pm.fromScene(s, 0.03).texture; pm.dispose(); return shine; }
const shiny = [];
async function thing(file) { const g = await loader.parseAsync(await get('models/' + file + '.glb', 'buf'), ''); const u = { value: 1 }; g.scene.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; const metal = m.material.metalness; tune(m.material, u); if (/van/.test(file)) { m.material.metalness = m.material.name === 'metal' ? 0.6 : 0; m.material.envMap = reflection(); m.material.customProgramCacheKey = () => 'sun-env'; shiny.push(m.material); } else m.material.metalness = Math.min(0.2, metal); } }); return { o: g.scene, u }; }
const vans = {};
export function van(file) {
  return vans[file] ||= thing(file).then(({ o, u }) => { const h = new T.Group(); h.add(o); S.add(h); h.visible = false; const V = { name: file, kind: 'van', h, u, wheels: [], blink: [], px: 0 }; o.traverse(m => { if (/Wheel/.test(m.name) && !/Wheel/.test(m.parent?.name || '')) V.wheels.push(m); if (m.isMesh && m.material.name === 'amber') { m.material = m.material.clone(); tune(m.material, u); m.material.emissive.set(0xff7a00); m.material.emissiveIntensity = 0; V.blink.push(m.material); } }); V.under = makeSpot(2.7, 5.6); things.push(V); return V; });
}
const things = [];
export function drive(V, pts, { gone = false } = {}) { const here = V.mode && V.h.visible; if (here) pts = [[V.pos.x, V.pos.y], ...pts]; V.mode = 1; V.t0 = clock; V.script = plan({ speed: 6.5, once: 1, legs: [{ go: pts, stop: gone ? 0.01 : 1e6, face: gone ? null : [-1, 0], soft: here }] }); V.warn = false; return V.script.legs[0].dur; }
export function park(V, x, y, warn = false) { V.mode = 1; V.t0 = clock; V.script = plan({ speed: 5, once: 1, legs: [{ go: [[x + 0.02, y], [x, y]], stop: 1e6, face: [-1, 0] }] }); V.warn = warn; }
function updateVan(V, dt) {
  const p = V.mode ? at(V.script, clock - V.t0) : OFF; V.pos = p; const on = !p.hidden && p.x < 58 && p.x > -12.5; V.h.visible = V.under.visible = on; if (!on) return; const g = (ground(p.x, p.y - 0.8) + ground(p.x, p.y + 0.8)) / 2; v3(p.x, p.y, g, V.h.position); const a = Math.atan2(p.dir[0], -p.dir[1]); glide(V, 'ang', V.ang == null ? a : V.ang + angleTo(V.ang, a), 4, dt); V.h.rotation.y = V.ang;
  for (const w of V.wheels) w.rotateX(p.v * dt / 0.34); V.u.value = lerp(sunAt(from, p.x, p.y, 1), sunAt(now, p.x, p.y, 1), mixT); V.under.position.set(V.h.position.x, g + 0.01, V.h.position.z); V.under.rotation.y = V.ang; V.under.material.opacity = blobK; for (const m of V.blink) m.emissiveIntensity = V.warn && clock % 0.9 < 0.45 ? 5 : 0;
}
// defenses that can be seen
export const SPOT = { left: [1.55, -1.45], door: [8.3, -1.5], right: [12.0, -1.75], road: [10.5, -5.5], inside: [4.6, -0.1] };
const props = {}; let halo;
const glowTex = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); };
const glow = glowTex(); const sprite = (color, size, add = true) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glow, color, transparent: true, depthWrite: false, toneMapped: false, blending: add ? T.AdditiveBlending : T.NormalBlending })); s.scale.setScalar(size); S.add(s); s.visible = false; return s; };
async function prop(key, file) { if (props[key]) return props[key]; const { o, u } = await thing(file); const h = new T.Group(); h.add(o); S.add(h); h.visible = false; return props[key] = { h, u, pop: 0 }; }
export async function showCard(id, place, on) {
  const [x, y] = SPOT[place] || [0, 0]; let p;
  if (id === 'lamp') { p = await prop('lamp-' + place, 'lamp'); v3(x + (place === 'left' ? -0.55 : 0.5), y - 0.2, ground(x, y), p.h.position); p.glow ||= sprite(0xffc36b, 1.5); p.glow.position.copy(p.h.position); p.glow.position.y += 3.4; p.glow.visible = on; const l = lamps[place === 'left' ? 1 : 3]; if (on) { l.position.copy(p.glow.position); l.extra = 7; } else l.extra = 0; }
  else if (id === 'camera') { p = await prop('camera-' + place, 'camera'); const at = { left: [0.6, -0.28, 3.0], door: [7.5, -0.42, 3.95], right: [12.6, 0.02, 2.9] }[place]; v3(...at, p.h.position); p.h.scale.setScalar(1.7); p.turn = 0.55; p.led ||= sprite(0xff3b30, 0.22); p.led.position.copy(p.h.position); p.led.visible = on; }
  else if (id === 'stock') { p = await prop('stock', 'boxes'); v3(3.55, -0.75, ground(3.5, -1), p.h.position); p.h.scale.setScalar(1.15); }
  else if (id === 'spare') { p = await prop('spare', 'toolbox'); v3(6.55, -0.62, ground(6, -1), p.h.position); p.h.scale.setScalar(1.35); p.h.rotation.y = 0.5; }
  else if (id === 'crumbs') { p = props['crumbs-' + place]; if (!p) { const h = new T.Group(), u = { value: 1 }; for (const [bx, col, fill, hi] of [[-0.26, 0x2f7fd0, 0x6b3d1c, 0.075], [0.26, 0xe8e4da, 0xf7f4ec, 0.07]]) { const pts = [[0, 0.01], [0.2, 0], [0.225, 0.02], [0.19, 0.12], [0.175, 0.12], [0.15, 0.05], [0, 0.045]].map(q => new T.Vector2(...q)), b = new T.Mesh(new T.LatheGeometry(pts, 28), new T.MeshStandardMaterial({ color: col, roughness: 0.35, side: T.DoubleSide })), f = new T.Mesh(new T.CylinderGeometry(0.172, 0.15, 0.03, 24).translate(0, hi + 0.012, 0), new T.MeshStandardMaterial({ color: fill, roughness: fill > 0xf00000 ? 0.25 : 0.9 })); for (const m of [b, f]) { m.position.x = bx; m.castShadow = m.receiveShadow = true; tune(m.material, u); h.add(m); } if (bx < 0) for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.14 * Math.sqrt(i / 26), k = new T.Mesh(new T.IcosahedronGeometry(0.022, 1), f.material); k.position.set(bx + Math.cos(a) * r, hi + 0.035, Math.sin(a) * r); h.add(k); } } h.scale.setScalar(1.35); S.add(h); p = props['crumbs-' + place] = { h, u, pop: 0 }; } v3(x + (place === 'left' ? -0.6 : 0.9), y - 0.5, ground(x, y) + 0.005, p.h.position); p.h.rotation.y = 0.5; }
  else if (id === 'guard') { const A = await call(place === 'left' ? 'Security_Female_01' : 'Security_Male_01'); if (on) stand(A, x, y, place === 'left' ? [-0.95, -0.4] : place === 'right' ? [0.5, -0.85] : [-0.4, -0.9]); else free(A); return; }
  else if (id === 'service') { const A = await call('Construction_Female_01'); if (on) stand(A, 6.0, -0.55, [0.1, 1], 'work'); else free(A); return; }
  else if (id === 'second') { const V = await van('van2'); if (on) park(V, 18.6, -5.7); else V.mode = null; return; }
  else if (id === 'shutters') { shutters(on ? 0.16 : 0); return; }
  else return;
  if (on && !p.h.visible) p.pop = 0.001; p.h.visible = on;
}
export function clearCards() { for (const k in props) { props[k].h.visible = false; if (props[k].glow) props[k].glow.visible = false; if (props[k].led) props[k].led.visible = false; } lamps.forEach((l, i) => { l.extra = 0; v3(...(L.poles ? L.poles[i] : lampSpots[i]).slice(0, 3), l.position); }); shutters(0); for (const f of ['Security_Female_01', 'Security_Male_01', 'Construction_Female_01']) cast[f]?.then(free); vans.van2?.then(V => V.mode = null); vans.van?.then(V => V.mode = null); }
// sacks, boxes and coins that lie on the street during the action
const loose = { sack: [], boxes: [], croissant: [], coin: [], tyre: [], phone: [], fire: [], ext: [], parasol: [], ball: [], chute: [], buoy: [], chest: [], bouquet: [] };
export const floor = (x, y) => ground(x, y);
export const yawOf = (x, y) => Math.atan2(cam.position.x - x, cam.position.z + y);
export function handOf(A) { const a = A.arms?.find(a => a.s < 0); if (!a) return null; a.h.getWorldPosition(Hv); return [Hv.x, -Hv.z, Hv.y]; } const Hv = new T.Vector3();
export function foam(x, y, tx, ty) { for (let i = 0; i < 3; i++) { const k = 2.1 + Math.random() * 0.5, d = Math.hypot(tx - x, ty - y) || 1; smoke.add({ x: x + (tx - x) / d * 0.4, y: y + (ty - y) / d * 0.4, z: 1.05, vx: (tx - x) * k + (Math.random() - 0.5) * 0.6, vy: (ty - y) * k + (Math.random() - 0.5) * 0.6, vz: -1.1, g: 4.6, life: 0.5, s0: 0.12, s1: 0.95, c: [0.92, 0.95, 1], a: 0.85 }); } }
export function fumes(x, y, k) { smoke.add({ x: x + (Math.random() - 0.5) * 0.3, y, z: 0.9 * k + 0.4, vx: -0.15 + Math.random() * 0.4, vy: -0.05, vz: 0.9 + Math.random() * 0.4, life: 1.8, s0: 0.3 * k, s1: 1.3 * k, c: [0.13, 0.12, 0.12], a: 0.4 }); }
const FLAME = `varying vec2 p; uniform float t, s; float h( vec2 q ){ return fract( sin( dot( q, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); } float n( vec2 q ){ vec2 i = floor( q ), f = fract( q ); f = f * f * ( 3. - 2. * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
  void main(){ vec2 q = vec2( ( p.x - 0.5 ) * 2., p.y ); float v = n( vec2( q.x * 2.4 + s, q.y * 2.6 - t * 2.4 ) ) * 0.6 + n( vec2( q.x * 5. - s, q.y * 5. - t * 4.2 ) ) * 0.28 + n( vec2( q.x * 11., q.y * 9. - t * 6.5 ) ) * 0.12; q.x += ( v - 0.5 ) * 0.9 * q.y; float w = 0.78 * sqrt( max( 0., 1. - q.y ) ) * ( 0.55 + 0.45 * smoothstep( 0., 0.18, q.y ) ), d = abs( q.x ) / max( w, 0.01 ); float i = 1.15 - d * 0.85 - q.y * 0.75 + ( v - 0.5 ) * 1.25; float a = smoothstep( 0.05, 0.35, i ) * smoothstep( 0., 0.05, p.y ) * smoothstep( 1., 0.8, p.y );
  vec3 c = mix( vec3( 0.75, 0.07, 0.01 ), vec3( 1., 0.36, 0.03 ), smoothstep( 0.1, 0.5, i ) ); c = mix( c, vec3( 1., 0.74, 0.2 ), smoothstep( 0.45, 0.85, i ) ); c = mix( c, vec3( 1., 0.96, 0.72 ), smoothstep( 0.85, 1.25, i ) ); gl_FragColor = vec4( c * a, a * 0.82 ); }`; let sackGeo, coinGeo;
export async function item(kind) {
  let p = loose[kind].find(q => !q.on && !q.held); if (!p) { const h = new T.Group(), u = { value: 1 }; let base = 1;
    if (kind === 'sack') { sackGeo ||= new T.LatheGeometry([[0, 0], [0.17, 0.01], [0.235, 0.09], [0.245, 0.2], [0.2, 0.32], [0.1, 0.4], [0.065, 0.43], [0.09, 0.49], [0.125, 0.53], [0, 0.5]].map(q => new T.Vector2(...q)), 18); const m = new T.Mesh(sackGeo, new T.MeshStandardMaterial({ color: 0x8a6a3e, roughness: 0.95 })), b = new T.Mesh(new T.TorusGeometry(0.075, 0.018, 8, 16).rotateX(Math.PI / 2).translate(0, 0.43, 0), new T.MeshStandardMaterial({ color: 0xc8a13a, roughness: 0.6 })); for (const x of [m, b]) { x.castShadow = true; tune(x.material, u); h.add(x); } }
    else if (kind === 'coin') { coinGeo ||= new T.CylinderGeometry(0.12, 0.12, 0.028, 20).rotateX(Math.PI / 2); const m = new T.Mesh(coinGeo, new T.MeshStandardMaterial({ color: 0xffb52e, roughness: 0.32, emissive: 0x7a4300, emissiveIntensity: 0.9 })); m.castShadow = true; tune(m.material, u); m.material.metalness = 0.35; h.add(m); }
    else if (kind === 'phone') { const a = new T.Mesh(new T.BoxGeometry(0.085, 0.17, 0.012), new T.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.25 })), b = new T.Mesh(new T.PlaneGeometry(0.074, 0.155).translate(0, 0, 0.0075), new T.MeshBasicMaterial({ color: 0x86c4ff })), c = sprite(0xff3322, 0.09); c.position.set(0.02, 0.05, -0.02); a.castShadow = true; tune(a.material, u); h.add(a, b, c); base = 1.25; }
    else if (kind === 'fire') { const m = new T.Mesh(new T.PlaneGeometry(1.15, 1.7).translate(0, 0.83, 0), new T.ShaderMaterial({ uniforms: { t: { value: 0 }, s: { value: Math.random() * 50 } }, vertexShader: 'varying vec2 p; void main(){ p = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: FLAME, transparent: true, depthWrite: false, toneMapped: false, premultipliedAlpha: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor })); m.onBeforeRender = () => { m.material.uniforms.t.value = clock; }; const g = sprite(0xff6a1a, 3.2); g.position.set(0, 0.45, 0.05); g.material.opacity = 0.5; h.add(m, g); }
    else if (makers[kind]) base = await makers[kind](h, u);
    else { const g = await load(kind); const o = g.scene.clone(); o.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.castShadow = true; tune(m.material, u); } }); base = kind === 'boxes' ? 0.62 : kind === 'tyre' ? 1.15 : kind === 'ext' ? 0.9 : 2.1; h.add(o); }
    S.add(h); p = { kind, h, u, base, under: makeSpot(...(kind === 'coin' ? [0.3, 0.3] : kind === 'ball' ? [1.9, 1.9] : kind === 'parasol' ? [0.8, 1.9] : kind === 'bouquet' ? [0.45, 0.45] : [0.7, 0.7])) }; loose[kind].push(p); } p.on = true; p.x = p.y = 0; p.z = 0; p.ry = 0; p.rx = 0; p.k = 1; return p;
}
export const makers = {}, hooks = [];                                   // wow.js adds its own things here
export const kit = { raw: f => load(f), env: () => reflection(), shiny, tune, spot: makeSpot, sprite, puff: o => smoke?.add(o), spark: o => sparks?.add(o), sun: (x, y) => sunAt(now, x, y, 1), light: () => ({ lum: 0.30 + 0.62 * Math.min(1, sun.color.r / 5) * (1 - gloom * 0.55), dir: st.dir }), async model(file, u) { const g = await load(file), o = g.scene.clone(); o.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.castShadow = m.receiveShadow = true; m.material.metalness = Math.min(0.2, m.material.metalness); tune(m.material, u); } }); return o; } };
export const drop = p => { p.on = p.held = false; p.h.visible = p.under.visible = false; };
function items() { for (const k in loose) for (const p of loose[k]) { p.h.visible = p.under.visible = p.on; if (!p.on) continue; const g = ground(p.x, p.y); v3(p.x, p.y, g + p.z, p.h.position); p.q ? p.h.quaternion.copy(p.q) : p.h.rotation.set(p.rx, p.ry, 0, 'YXZ'); p.h.scale.setScalar(p.base * p.k); p.under.position.set(p.x, g + 0.004, -p.y); p.under.material.opacity = blobK * Math.max(0.1, 0.8 - p.z * 0.5); p.u.value = sunAt(now, p.x, p.y, 1); } }
let zoneM; export function zone(x, y, r, on) { if (!zoneM) { zoneM = new T.Group(); const mat = o => new T.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: o, depthWrite: false, toneMapped: false }); const a = new T.Mesh(new T.RingGeometry(0.965, 1, 72).rotateX(-Math.PI / 2), mat(0.75)), b = new T.Mesh(new T.CircleGeometry(0.965, 72).rotateX(-Math.PI / 2), mat(0.09)); a.renderOrder = b.renderOrder = -3; zoneM.add(a, b); S.add(zoneM); } zoneM.visible = !!on; if (on) { v3(x, y, ground(x, -3) + 0.03, zoneM.position); zoneM.scale.setScalar(r * (1 + 0.015 * Math.sin(clock * 3))); } }
export const vansNow = () => things.filter(V => V.mode && V.h.visible && V.pos && !V.pos.hidden).map(V => V.pos);
export const equipment = (id, place) => props[id + '-' + place];
export function dust(x, y, n = 6, k = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; smoke.add({ x: x + Math.cos(a) * 0.15, y: y + Math.sin(a) * 0.15, z: 0.12, vx: Math.cos(a) * 1.1 * k, vy: Math.sin(a) * 0.9 * k, vz: 0.35, g: 0.3, life: 0.5 + Math.random() * 0.3, s0: 0.25 * k, s1: 0.8 * k, c: [0.5, 0.45, 0.38], a: 0.4 }); } }
export function feathers(x, y) { for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28; smoke.add({ x, y, z: 0.5, vx: Math.cos(a) * 1.3, vy: Math.sin(a) * 1.1, vz: 1.2 + Math.random(), g: 2.2, life: 1.1, s0: 0.1, s1: 0.07, c: [0.95, 0.95, 0.92], a: 1 }); } }
export function ring(x, y, n = 44) { for (let i = 0; i < n; i++) { const a = i / n * 6.28; sparks.add({ x, y, z: 0.25, vx: Math.cos(a) * 7, vy: Math.sin(a) * 7, vz: 0.4, g: 0.6, life: 0.65, s0: 0.42, s1: 0.1, c: [1, 0.7, 0.2] }); } }
// roller shutters in front of the shop windows
const shut = { v: 0, to: 0, m: [] }; export function shutters(to) {
  if (!shut.m.length) { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d'); for (let i = 0; i < 32; i++) { const g = x.createLinearGradient(0, i * 8, 0, i * 8 + 8); g.addColorStop(0, '#6d7378'); g.addColorStop(0.35, '#a9afb3'); g.addColorStop(0.8, '#8b9196'); g.addColorStop(1, '#3f4448'); x.fillStyle = g; x.fillRect(0, i * 8, 64, 8); } for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(60,45,30,${Math.random() * 0.12})`; x.fillRect(Math.random() * 64, Math.random() * 256, 1 + Math.random() * 3, 4 + Math.random() * 22); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; for (const [a, b] of [[3.42, 6.62], [6.85, 8.15], [8.38, 11.58]]) { const g = new T.PlaneGeometry(b - a, 1); g.translate(0, -0.5, 0); const u = { value: 1 }, m = new T.Mesh(g, new T.MeshStandardMaterial({ map: t.clone(), roughness: 0.6 })); tune(m.material, u); m.u = u; v3((a + b) / 2, -0.17, 2.86, m.position); m.receiveShadow = true; S.add(m); shut.m.push(m); } }
  shut.to = to;
}
// smoke, sparks and dust
class Puff { constructor(n, add) { this.n = n; this.d = Array.from({ length: n }, () => ({ t: 9 })); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('c', new T.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('s', new T.BufferAttribute(new Float32Array(n), 1)); this.p = new T.Points(g, new T.ShaderMaterial({ uniforms: { map: { value: glow }, h: { value: 800 } }, transparent: true, depthWrite: false, toneMapped: false, blending: add ? T.AdditiveBlending : T.NormalBlending, vertexShader: 'attribute vec4 c; attribute float s; varying vec4 vc; uniform float h; void main(){ vc = c; vec4 m = modelViewMatrix * vec4( position, 1.0 ); gl_PointSize = s * h / -m.z; gl_Position = projectionMatrix * m; }', fragmentShader: `varying vec4 vc; uniform sampler2D map; float h( vec2 q ){ return fract( sin( dot( q, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); } float n( vec2 q ){ vec2 i = floor( q ), f = fract( q ); f = f * f * ( 3. - 2. * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); } void main(){ vec2 q = gl_PointCoord - 0.5; ${ add ? 'gl_FragColor = vec4( vc.rgb, vc.a * texture2D( map, gl_PointCoord ).a ); return;' : '' } float e = length( q ) * 2.0; float v = n( q * 5.0 + vc.a * 1.7 + 7.0 ) * 0.6 + n( q * 11.0 - vc.a ) * 0.4; float a = smoothstep( 1.0, 0.25, e + ( v - 0.5 ) * 0.9 ); gl_FragColor = vec4( vc.rgb * ( 0.7 + 0.6 * v ) * ( 1.15 + 0.5 * -q.y ), vc.a * a ); }` })); this.p.frustumCulled = false; S.add(this.p); }
  add(o) { const d = this.d.find(d => d.t >= (d.life || 0)); if (d) Object.assign(d, { t: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, s0: 0.1, s1: 0.1, c: [1, 1, 1], a: 1 }, o); }
  step(dt) { const P = this.p.geometry.attributes; this.d.forEach((d, i) => { d.t += dt; const k = d.t / (d.life || 1); if (k >= 1 || !d.life) { P.s.array[i] = 0; return; } d.vz -= d.g * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; P.position.setXYZ(i, d.x, d.z, -d.y); P.s.array[i] = lerp(d.s0, d.s1, k); P.c.setXYZW(i, ...d.c, d.a * Math.min(1, k * 6) * (1 - k)); }); P.position.needsUpdate = P.c.needsUpdate = P.s.needsUpdate = true; } }
let smoke, sparks; const fx = { smoke: 0 };
export const setSmoke = v => fx.smoke = v;
export function burst(x, y, z, kind = 'gold', n = 24) { const C = { gold: [1, 0.72, 0.2], orange: [1, 0.4, 0.08], green: [0.3, 1, 0.45] }[kind]; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 0.8 + Math.random() * 1.8; sparks.add({ x, y, z, vx: Math.cos(a) * v * 0.7, vy: Math.sin(a) * v * 0.5, vz: 1 + Math.random() * 2.2, g: 5, life: 0.7 + Math.random() * 0.7, s0: 0.13, s1: 0.03, c: C }); } }
// rain and storm light on top of the picture
const rain = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: 0 }, k: { value: 0 }, a: { value: 0.6 }, f: { value: 0 }, far: { value: 0 } }, vertexShader: 'varying vec2 p; void main(){ p = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
  fragmentShader: `varying vec2 p; uniform float t, k, a, f, far; float h( vec2 q ){ return fract( sin( dot( q, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
  float layer( vec2 u, float s, float v ){ s *= 1.0 + 0.7 * far; u.x += u.y * 0.16; u *= vec2( s * a, s * 0.09 ); float c = floor( u.x ); u.y += t * v + h( vec2( c, s ) ) * 20.0; float r = floor( u.y ), x = fract( u.x ) - 0.5, y = fract( u.y ); float on = step( 0.72, h( vec2( c, r ) + s ) ); return on * smoothstep( 0.10, 0.0, abs( x + ( h( vec2( r, c ) ) - 0.5 ) * 0.6 ) ) * smoothstep( 0.0, 0.5, y ) * smoothstep( 1.0, 0.75, y ); }
  void main(){ float r = layer( p, 60.0, 9.0 ) * 0.34 + layer( p + 0.3, 95.0, 11.0 ) * 0.22 + layer( p + 0.7, 150.0, 13.0 ) * 0.13; gl_FragColor = vec4( vec3( 0.84, 0.90, 0.97 ), r * k * ( 1.0 - 0.55 * far ) ); gl_FragColor = mix( gl_FragColor, vec4( 0.9, 0.95, 1.0, 1.0 ), f * 0.32 ); }` }));
rain.frustumCulled = false; rain.renderOrder = 50; rain.visible = false; S.add(rain); let stormTo = 0, stormV = 0, flash = 0;
export const storm = v => { stormTo = v; }; export const lightning = () => { flash = 1; };

// ---------------------------------------------------------------- which part of the picture is on the screen
let AR = 1.347, PW = 2560, PH = 1900; export const view = { cx: 0.5, cy: 0.5, z: 1, tx: 0.5, ty: 0.5, tz: 1, a: 0.6, u: 1, ox: 0, oy: 0 }; let lastLook = 'street', wide = null; export const isWide = () => !!wide; let quality = Math.min(2, globalThis.devicePixelRatio || 1), canvas; export const speed = { fps: 60, low: 999 };
const TALL = { street: [0.505, 0.5, 1.12], shop: [0.51, 0.45, 2.0], action: [0.57, 0.375, 1.75], plan: [0.555, 0.43, 1.25], right: [0.64, 0.46, 1.9], left: [0.42, 0.37, 1.9] }, WIDE = { street: [0.5, 0.47, 1.05], shop: [0.52, 0.45, 2.1], action: [0.57, 0.42, 1.62], plan: [0.54, 0.43, 1.35], right: [0.64, 0.45, 1.9], left: [0.42, 0.38, 1.9] }, SITE = { street: [0.5, 0.5, 1.0], shop: [0.5, 0.5, 1.15], action: [0.5, 0.5, 1.0], plan: [0.5, 0.5, 0] };   // 0 = the whole place
// a place from above can be seen completely: fit is the zoom where nothing is cut off
export const fit = () => Math.min(view.a / AR, AR / view.a); const low = () => flat.on ? fit() : 1, tz = () => view.tz || yard()[2];
// the place itself: everything between the fences, and nothing of it under the buttons (view.side, view.top)
let yk = '', yv = [0.5, 0.5, 1]; function yard() { const m = view.side || 8, t = view.top || 46, b = view.foot || 8, W = view.w_ || 400, H = view.h_ || 600, X_ = view.box || [-7.5, 39.5, -29.5, 2], k = [m, t, b, W, H, shopNow, X_].join(); if (k === yk) return yv; yk = k; const P = [[X_[0], X_[2]], [X_[1], X_[2]], [X_[0], X_[3]], [X_[1], X_[3]]].map(q => onPicture(...q)), X = P.map(p => p[0]), Y = P.map(p => p[1]), x0 = Math.max(0, Math.min(...X)), x1 = Math.min(1, Math.max(...X)), y0 = Math.max(0, Math.min(...Y)), y1 = Math.min(1, Math.max(...Y)), z = Math.max(fit(), Math.min(Math.min(1, view.a / AR) * (1 - 2 * m / W) / (x1 - x0), Math.min(1, AR / view.a) * (1 - (t + b) / H) / (y1 - y0))), h = Math.min(1, AR / view.a) / z; return yv = [(x0 + x1) / 2, (y0 + y1) / 2 + (t - b) / 2 / H * h, z]; }
export function look(name, now_) { lastLook = name; [view.tx, view.ty, view.tz] = (flat.on ? SITE : wide ? WIDE : TALL)[name] || SITE.street; view.ox = view.oy = 0; if (now_) { view.cx = view.tx; view.cy = view.ty; view.z = zoomNow(); } }
// zoom: u is the wish of the player. 1 = normal. A street is never smaller than the screen.
const ZMAX = 4.2, zoomNow = () => T.MathUtils.clamp(tz() * (view.follow ? 1 : view.u), low(), ZMAX);
export function zoom(f, set) { view.u = T.MathUtils.clamp(set ?? T.MathUtils.clamp(tz() * view.u, low(), ZMAX) * f / tz(), flat.on ? 0.2 : 0.4, flat.on ? 7 : 2.6); return view.u; }
export const zoomEnd = () => { const z = tz() * view.u; return z <= low() * 1.01 ? -1 : z >= ZMAX - 0.02 || !flat.on && view.u >= 2.59 ? 1 : 0; };
export function pan(dx, dy) { if (!view.r) return; view.ox -= dx / view.w_ * view.r[2]; view.oy += dy / view.h_ * view.r[3]; view.cx -= dx / view.w_ * view.r[2]; view.cy += dy / view.h_ * view.r[3]; }
export function follow(A) { view.follow = A; }
export function resize() { if (!canvas) return; const p_ = canvas.parentElement, r = { width: p_.clientWidth, height: p_.clientHeight }; if (!r.width || !r.height) return; view.a = r.width / r.height; const w_ = view.a > 1; if (w_ !== wide) { wide = w_; look(lastLook, true); } R.setPixelRatio(Math.min(devicePixelRatio, quality)); R.setSize(r.width, r.height, false); view.w_ = r.width; view.h_ = r.height; }
const V2 = new T.Vector3();
function rectFor(cx, cy, z, a) { const w = Math.min(1, a / AR) / z, h = Math.min(1, AR / a) / z; cx = w >= 1 ? 0.5 : T.MathUtils.clamp(cx, w / 2, 1 - w / 2); cy = h >= 1 ? 0.5 : T.MathUtils.clamp(cy, h / 2, 1 - h / 2); return [cx - w / 2, cy - h / 2, w, h]; }
function useRect([x, y, w, h]) { bgU.rect.value.set(x, y, w, h); cam.setViewOffset(PW, PH, x * PW, (1 - y - h) * PH, w * PW, h * PH); view.r = [x, y, w, h]; if (smoke) smoke.p.material.uniforms.h.value = sparks.p.material.uniforms.h.value = view.h_ * R.getPixelRatio() * 0.62 / h; }
function camera(dt) { if (flat.on && !view.tz) { const y = yard(); view.tx = y[0]; view.ty = y[1]; } if (view.follow?.h?.visible) { V2.copy(view.follow.h.position); V2.y += 0.9; V2.project(base); view.tx = V2.x / 2 + 0.5; view.ty = V2.y / 2 + 0.5; } const k = dt ? 1 - Math.exp(-dt * 3.2) : 1; const live_ = document.body.classList.contains('fight'); if (live_ && !view.hold) { view.ox *= Math.exp(-(dt || 0) * 0.9); view.oy *= Math.exp(-(dt || 0) * 0.9); } const zt = zoomNow(), hw = Math.min(1, view.a / AR) / zt / 2, hh = Math.min(1, AR / view.a) / zt / 2, gx = hw >= 0.5 ? 0.5 : T.MathUtils.clamp(view.tx + view.ox, hw, 1 - hw), gy = hh >= 0.5 ? 0.5 : T.MathUtils.clamp(view.ty + view.oy, hh, 1 - hh); view.ox = gx - view.tx; view.oy = gy - view.ty; view.z = lerp(view.z, zt, dt ? 1 - Math.exp(-dt * (view.hold ? 16 : 6)) : 1); if (!view.hold) { view.cx = lerp(view.cx, gx, k); view.cy = lerp(view.cy, gy, k); } view.shake = Math.max(0, (view.shake || 0) - (dt || 0) * 2.6); const q = view.shake ** 2 * 0.016; useRect(rectFor(view.cx + q * Math.sin(run * 61), view.cy + q * Math.sin(run * 53 + 1), view.z, view.a)); }
export function toScreen(x, y, z) { v3(x, y, z, V2).project(cam); return [(V2.x / 2 + 0.5) * view.w_, (0.5 - V2.y / 2) * view.h_]; }

export function onPicture(x, y) { v3(x, y, 0.9, V2).project(base); return [V2.x / 2 + 0.5, V2.y / 2 + 0.5]; }
export function toGround(px, py) { const a = new T.Vector3(px / view.w_ * 2 - 1, 1 - py / view.h_ * 2, 0.5).unproject(cam).sub(cam.position), k = (0.1 - cam.position.y) / Math.min(-0.02, a.y); return [cam.position.x + a.x * k, -(cam.position.z + a.z * k)]; }
export const shake = v => { view.shake = Math.max(view.shake || 0, v); };
// ---------------------------------------------------------------- day, night and the clock
const pics = {}; export const lightNow = () => now;
export function setLight(n, quick) { if (n === now && !quick) return; from = quick ? n : mixT < 0.5 ? from : now; now = n; mixT = quick ? 1 : 0; useLight(); }
function useLight() { bgU.a.value = pics[from]; bgU.b.value = pics[now]; const e = i => new T.Vector3(i === 0, i === 1, i === 2); shadowMat.uniforms.wa.value.copy(e(LIGHTS.indexOf(from))); shadowMat.uniforms.wb.value.copy(e(LIGHTS.indexOf(now))); }
let run = 0; export const wallTime = () => run;
export function step(dt) {
  run += dt; clock += dt; stormV = lerp(stormV, stormTo, 1 - Math.exp(-dt * 1.4)); gloom = stormV * 0.95; flash = Math.max(0, flash - dt * 1.8); windNow = 1 + stormV * 1.15; bgU.time.value += dt * (1 + stormV * 0.7); bgU.wind.value = windNow; bgU.gloom.value = gloom; dark += (darkTo - dark) * (1 - Math.exp(-dt * 7)); bgU.dark.value = dark; rain.visible = stormV > 0.02; rain.material.uniforms.t.value = run; rain.material.uniforms.k.value = stormV; rain.material.uniforms.a.value = view.a; rain.material.uniforms.f.value = flash; rain.material.uniforms.far.value = view.r ? T.MathUtils.clamp((view.r[3] - 0.4) / 0.45, 0, 1) : 0;
  if (mixT < 1) mixT = Math.min(1, mixT + dt / 3); const k = mixT * mixT * (3 - 2 * mixT); bgU.k.value = k; shadowMat.uniforms.k.value = k; applyLight(k);
  const lum = 0.35 + 0.65 * Math.min(1, sun.color.r / 5) * (1 - gloom * 0.6); for (const m of shiny) m.envMapIntensity = lum;
  for (const A of actors) update(A, dt); for (const V of things) updateVan(V, dt); leaves(dt, run);
  items(); for (const f of hooks) f(dt);
  for (const key in props) { const p = props[key]; if (!p.h.visible) continue; if (p.pop < 1) { p.pop = Math.min(1, p.pop + dt * 2.6); const q = p.pop, b = 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2; p.base ??= p.h.scale.x; p.h.scale.setScalar(p.base * Math.max(0.02, b)); } if (p.turn) p.h.rotation.y = 0.15 + Math.sin(run * 0.8) * p.turn; if (p.led?.visible) p.led.material.opacity = run % 1.6 < 0.8 ? 0.9 : 0.25; const q = p.h.position; p.u.value = sunAt(now, q.x, -q.z, 1); }
  shut.v += Math.sign(shut.to - shut.v) * Math.min(Math.abs(shut.to - shut.v), dt * 0.7); for (const m of shut.m) { m.visible = shut.v > 0.01; m.scale.y = Math.max(0.01, 2.0 * shut.v); m.material.map.repeat.y = shut.v; m.material.map.offset.y = 0; m.u.value = sunAt(now, m.position.x, -0.5, 1); }
  if (fx.smoke > 0.01 && Math.random() < dt * 34 * fx.smoke) smoke.add({ x: 4.6 + Math.random() * 1.6, y: -0.35, z: 1.9 + Math.random() * 0.5, vx: -0.25 + Math.random() * 0.6, vy: -0.28, vz: 0.42 + Math.random() * 0.3, life: 2.6 + Math.random(), s0: 0.35, s1: 1.9, c: [0.34, 0.33, 0.33].map(v => v * (0.6 + 0.7 * lum)), a: 0.42 * Math.min(1, fx.smoke) });
  smoke.step(dt); sparks.step(dt); camera(dt);
}
export function draw() { R.setRenderTarget(null); R.clear(); R.render(S, cam); }
// one small picture of the shop in another light, for the 100 futures
export function drawTile(rt, light, rect, dark = 0) {
  const keep = [from, now, mixT, gloom, bgU.k.value, view.r, rain.visible]; from = now = light; mixT = 1; gloom = dark; bgU.gloom.value = dark; bgU.k.value = 1; shadowMat.uniforms.k.value = 1; useLight(); applyLight(1); rain.visible = false; useRect(rect); const tone = R.toneMapping; R.setRenderTarget(rt); R.clear(); R.render(S, cam); R.setRenderTarget(null);
  [from, now, mixT, gloom] = keep; bgU.k.value = keep[4]; shadowMat.uniforms.k.value = keep[4]; bgU.gloom.value = gloom; rain.visible = keep[6]; useLight(); applyLight(mixT * mixT * (3 - 2 * mixT)); useRect(keep[5]);
}

// ---------------------------------------------------------------- start and change of place
export async function open(canvas_, progress) {
  canvas = canvas_; R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.CustomToneMapping; R.autoClear = false; sun.shadow.mapSize.setScalar(2048); smoke = new Puff(130, false); sparks = new Puff(320, true); smoke.p.renderOrder = 20; sparks.p.renderOrder = 21; addEventListener('resize', resize);
}
const streets = {}; export let shopNow = null;
export async function loadStreet(id, bytes) {
  onBytes = bytes || (() => {}); if (!streets[id]) { const dir = 'streets/' + (DIR[id] || id) + '/'; const s = { L: await get(dir + 'street.json', 'json') }; const own = [...Object.keys(HOMES).filter(f => HOMES[f] === dir), ...(CREW[id] || []), ...(id === 'mall' ? ['Business_Female_03'] : [])].map(load), [d, m, sunBin, ...p] = await Promise.all([picture(dir + 'depth.png', T.NearestFilter), picture(dir + 'leaves2.webp').catch(() => picture(dir + 'leaves.webp')), get(s.L.sun ? dir + 'sun.bin' : 'streets/sun.bin', 'buf'), ...LIGHTS.filter(k => s.L.lights[k]).map(k => picture(dir + k + '.webp'))]); Object.assign(s, { d, m, vis: new Uint8Array(sunBin), pics: Object.fromEntries(LIGHTS.filter(k => s.L.lights[k]).map((k, i) => [k, p[i]])) }); await Promise.all(own); if (!s.pics.sunrise) { s.pics.sunrise = s.pics.noon; s.L.lights.sunrise = s.L.lights.noon; } if (!s.pics.night) { s.pics.night = s.pics.sunset; s.L.lights.night = s.L.lights.sunset; } streets[id] = s; }
  for (const k in streets) if (k !== id) { const o = streets[k]; o.d.dispose(); o.m.dispose(); for (const n in o.pics) o.pics[n].dispose(); delete streets[k]; }   // keep only one street in the memory of the phone
  const s = streets[id]; L = s.L; vis = s.vis; Object.assign(pics, s.pics); bgU.depth.value = s.d; bgU.mask.value = s.m; shopNow = id; flat.on = !!L.site; { const c = sun.shadow.camera, big_ = L.vis.w > 250, k = flat.on ? big_ ? 41 : 27 : 0; Object.assign(c, k ? { left: -k, right: k, top: k, bottom: -k, far: big_ ? 190 : 130 } : { left: -16, right: 16, top: 14, bottom: -14, far: 90 }); c.updateProjectionMatrix(); sun.shadow.bias = k ? -0.0012 : -0.0006; v3(...(k ? big_ ? [27, -19, 0] : [15, -13, 0] : [6.2, -4.5, 0]), sun.target.position); sun.target.updateMatrixWorld(); lamps.forEach((l, i) => { v3(...(L.poles ? L.poles[i] : lampSpots[i]).slice(0, 3), l.position); }); }
  const pv = v3(...L.cam.pos), lk = v3(...L.cam.look, new T.Vector3()); AR = L.cam.w / L.cam.h; PW = L.cam.w; PH = L.cam.h; leaf.visible = id !== 'beach' && !flat.on; bgU.curb.value = flat.on ? 0 : 1; for (const c of [cam, base]) { c.fov = L.cam.fov; c.near = L.cam.near || 3; c.far = L.cam.far || 200; c.aspect = AR; c.position.copy(pv); c.up.set(0, 1, 0); c.lookAt(lk); c.updateMatrixWorld(); c.updateProjectionMatrix(); } bgU.inv.value.multiplyMatrices(base.matrixWorld, base.projectionMatrixInverse); bgU.px.value.set(1 / PW, 1 / PH);
  { const old = shadowMat.uniforms.va.value; old?.dispose(); const o = L.vis, g = new Uint8Array(o.w * o.h * 4); for (let i = 0; i < o.w * o.h; i++) { for (let c = 0; c < 3; c++) g[i * 4 + c] = vis[i * 8 + c * 2]; g[i * 4 + 3] = 255; } const vt = new T.DataTexture(g, o.w, o.h); vt.minFilter = vt.magFilter = T.LinearFilter; vt.needsUpdate = true; shadowMat.uniforms.va.value = vt; makeGround(); }
  setLight(now, true); look(lastLook, true); resize();
}
let last = 0, frames = 0, ft = 0, slow = 0;
export function measure(t) { frames++; if (t - ft > 1000) { const f = Math.round(frames * 1000 / (t - ft)); speed.fps = f; if (run > 6) { speed.low = Math.min(speed.low, f); slow = f < 42 ? slow + 1 : 0; if (slow > 2 && quality > 1) { quality = Math.max(1, quality - 0.35); slow = 0; resize(); } } speed.quality = quality; frames = 0; ft = t; } }

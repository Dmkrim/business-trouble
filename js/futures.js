// 100 Futures: the shop breaks into 100 windows. Every window is one real run of the engine.
import * as T from 'three';
import * as St from './street.js';
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../lib/libs/meshopt_decoder.module.js';

const N = 10, COUNT = 100, CODE = { theft: 1, machine: 2, supplier: 3, storm: 4, goose: 5, parade: 5, accident: 2, fire: 6, review: 7, wind: 4, hacker: 7, invoice: 3, rush: 5 }, TILE = ['sunrise', 'noon', 'sunset', 'night'];
const S = new T.Scene(), cam = new T.PerspectiveCamera(50, 0.7, 0.1, 60); S.background = new T.Color(0x06121f);
const U = { snap: { value: null }, tiles: { value: null }, go: { value: 0 }, play: { value: 0 }, show: { value: 0 }, t: { value: 0 }, spin: { value: 0 }, pick: { value: -1 }, pickK: { value: 0 }, screen: { value: new T.Vector3() }, wall: { value: new T.Vector4() } };
const geo = new T.InstancedBufferGeometry(); { const p = new T.PlaneGeometry(1, 1, 1, 1); geo.index = p.index; geo.setAttribute('position', p.attributes.position); geo.setAttribute('uv', p.attributes.uv); geo.instanceCount = COUNT; }
const cell = new Float32Array(COUNT * 4), ev = new Float32Array(COUNT * 4), st = new Float32Array(COUNT * 4);
for (let i = 0; i < COUNT; i++) cell.set([i % N, Math.floor(i / N), Math.random(), i], i * 4);
const aCell = new T.InstancedBufferAttribute(cell, 4), aEv = new T.InstancedBufferAttribute(ev, 4), aSt = new T.InstancedBufferAttribute(st, 4); geo.setAttribute('cell', aCell); geo.setAttribute('ev', aEv); geo.setAttribute('st', aSt);
const mat = new T.ShaderMaterial({ uniforms: U, side: T.DoubleSide, toneMapped: false,
  vertexShader: `attribute vec4 cell, ev, st; varying vec2 u; varying vec4 vc, ve; varying float vGo, vState, vPick, vEdge; uniform float go, t, spin, pick, pickK; uniform vec3 screen; uniform vec4 wall;
  mat3 ry( float a ){ float c = cos( a ), s = sin( a ); return mat3( c, 0., -s, 0., 1., 0., s, 0., c ); } mat3 rx( float a ){ float c = cos( a ), s = sin( a ); return mat3( 1., 0., 0., 0., c, s, 0., -s, c ); }
  void main(){ u = uv; vc = cell; ve = ev; float r = cell.z; vec2 g = ( cell.xy + 0.5 ) / 10.0 - 0.5;
    float d = length( g ) * 0.55 + r * 0.25, k = clamp( go * 1.8 - d, 0.0, 1.0 ); k = k * k * ( 3.0 - 2.0 * k ); vGo = k;
    vec3 a = vec3( g * screen.xy, -screen.z ), b = vec3( g.x * wall.x, g.y * wall.y + wall.z, -wall.w - g.x * g.x * 3.0 );
    vec2 sa = screen.xy / 10.0, sb = vec2( wall.x, wall.y ) / 10.0 * 0.90;
    vec3 c = mix( a, b, k ) + sin( k * 3.14159 ) * vec3( g * 5.0, 1.6 + 2.5 * r ); vec2 s = mix( sa, sb, k );
    float f = clamp( ( t - st.z ) / 0.45, 0.0, 1.0 ), turn = step( 0.5, abs( st.x - st.y ) ) * f; vState = f < 0.5 ? st.x : st.y;
    mat3 m = ry( sin( k * 3.14159 ) * ( r - 0.5 ) * 7.0 + turn * 6.28318 + ( 1.0 - k ) * 0.0 + k * g.x * 0.5 ) * rx( sin( k * 3.14159 ) * ( fract( r * 7.0 ) - 0.5 ) * 6.0 );
    c.y += k * 0.02 * sin( t * 1.3 + r * 20.0 ); float me = 1.0 - step( 0.5, abs( cell.w - pick ) ); vPick = me; vEdge = s.x;
    if ( spin > 0.0 ) { float w = spin * spin * 9.0 + spin * 2.0 * r, q = length( c.xy - vec2( 0.0, wall.z ) ); vec2 o = c.xy - vec2( 0.0, wall.z ); float cs = cos( w ), sn = sin( w ); vec3 z = vec3( mat2( cs, sn, -sn, cs ) * o * ( 1.0 + spin * ( 0.6 + r ) ) + vec2( 0.0, wall.z ), c.z + spin * ( r - 0.3 ) * 7.0 ); c = mix( z, vec3( 0.0, 0.0, -screen.z ), me * pickK ); s = mix( s, screen.xy, me * pickK ); m = ry( spin * ( 1.0 - me * pickK ) * 5.0 * ( r - 0.5 ) ) * m; if ( me > 0.5 ) m = ry( ( 1.0 - pickK ) * spin * 3.14159 * 2.0 ); }
    gl_Position = projectionMatrix * viewMatrix * vec4( c + m * vec3( position.xy * s, 0.0 ), 1.0 ); }`,
  fragmentShader: `varying vec2 u; varying vec4 vc, ve; varying float vGo, vState, vPick, vEdge; uniform sampler2D snap, tiles; uniform float play, show, t, pickK;
  float h( vec2 q ){ return fract( sin( dot( q, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); } float n( vec2 q ){ vec2 i = floor( q ), f = fract( q ); f = f * f * ( 3. - 2. * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
  void main(){ vec2 p = gl_FrontFacing ? u : vec2( 1.0 - u.x, u.y ); vec3 A = texture2D( snap, ( vc.xy + p ) / 10.0 ).rgb; vec2 q = clamp( p, 0.004, 0.996 ); vec3 B = texture2D( tiles, vec2( ( ve.y + q.x ) / 4.0, q.y ) ).rgb;
    float on = smoothstep( ve.z, ve.z + 0.5, play ), code = ve.x, s = vc.z * 50.0;
    if ( code > 0.5 && code < 1.5 ) { vec2 l = vec2( 0.5 + 0.3 * sin( t * 0.9 + s ), 0.38 + 0.1 * cos( t * 1.3 + s ) ); B = mix( B, B * vec3( 0.34, 0.42, 0.70 ) + B * vec3( 2.4, 2.1, 1.3 ) * smoothstep( 0.24, 0.10, length( p - l ) ), on ); }
    if ( code > 1.5 && code < 2.5 ) { float m = n( p * vec2( 4., 3. ) + vec2( s, -t * 1.6 ) ) * 0.7 + n( p * 9. + vec2( s, -t * 2.6 ) ) * 0.4; m *= smoothstep( 0.1, 0.5, p.y + 0.25 ); B = mix( B, vec3( 0.16, 0.15, 0.15 ), on * clamp( m * 1.25 - 0.2, 0., 0.9 ) ); B += vec3( 0.9, 0.35, 0.05 ) * on * smoothstep( 0.35, 0.0, length( p - vec2( 0.4, 0.25 ) ) ) * ( 0.35 + 0.25 * sin( t * 7. + s ) ); }
    if ( code > 2.5 && code < 3.5 ) { float g = dot( B, vec3( 0.33 ) ); B = mix( B, vec3( g ) * vec3( 0.85, 0.8, 0.72 ), on * 0.85 ); }
    if ( code > 3.5 && code < 4.5 ) { float g = dot( B, vec3( 0.33 ) ); vec2 r = vec2( p.x + p.y * 0.2, p.y ) * vec2( 26., 3.5 ); float c = floor( r.x ); r.y += t * 6. + h( vec2( c, s ) ) * 9.; float l = step( 0.6, h( vec2( c, floor( r.y ) ) ) ) * smoothstep( 0.5, 0.1, abs( fract( r.x ) - 0.5 ) ) * fract( r.y ); B = mix( B, mix( vec3( g ), B, 0.35 ) * vec3( 0.42, 0.5, 0.62 ) + l * 0.45, on ); }
    if ( code > 5.5 && code < 6.5 ) { float f = n( vec2( p.x * 5. + s, p.y * 4. - t * 2.2 ) ) * 0.65 + n( vec2( p.x * 11., p.y * 9. - t * 4. ) ) * 0.35; float q = smoothstep( 0.0, 0.5, f + 0.28 - p.y * 1.15 ); B = mix( B * 0.8, mix( vec3( 1.6, 0.25, 0.02 ), vec3( 2., 1.3, 0.35 ), q * f ), on * q ); }
    if ( code > 6.5 ) { float g = dot( B, vec3( 0.33 ) ); B = mix( B, mix( vec3( g ), vec3( g * 1.7, g * 0.5, g * 0.5 ), 0.55 + 0.25 * sin( t * 3. + s ) ), on * 0.9 ); }
    if ( code > 4.5 && code < 5.5 ) { vec2 r = p * vec2( 7., 7. ); r.y += t * 1.5; float c = h( floor( r ) + s ); B = mix( B, vec3( h( vec2( c, 1. ) ), h( vec2( c, 2. ) ), h( vec2( c, 3. ) ) ), on * step( 0.72, c ) * step( length( fract( r ) - 0.5 ), 0.22 ) ); }
    float shut = vState * show; float line = 0.6 + 0.4 * sin( p.y * 80. ); B = mix( B, mix( vec3( 0.26, 0.25, 0.25 ) * line, B, step( p.y, 1.0 - shut * 0.72 ) * 0.4 ), shut * 0.9 );
    vec3 rim = mix( vec3( 0.12, 0.95, 0.42 ), vec3( 1.0, 0.27, 0.10 ), vState ), glass = vec3( 0.45, 0.75, 1.0 ); rim = mix( glass, rim, show ); float e = min( min( p.x, 1. - p.x ), min( p.y, 1. - p.y ) ); B += rim * smoothstep( 0.30, 0.0, e ) * 0.30 * ( 0.4 + 0.6 * show ); B = mix( rim * ( 0.75 + 0.5 * p.y ), B, smoothstep( 0.045, 0.07, e ) );
    B += smoothstep( 0.03, 0.0, abs( p.x - p.y * 0.5 - fract( t * 0.16 + vc.z ) * 3.0 + 0.7 ) ) * 0.12; vec3 C = mix( A + rim * smoothstep( 0.05, 0.0, e ) * smoothstep( 0.0, 0.08, vGo ) * 0.8, B, smoothstep( 0.25, 0.7, vGo ) ); gl_FragColor = vec4( mix( C, C * 1.05, vPick * pickK ), 1.0 ); }` });
const wall = new T.Mesh(geo, mat); wall.frustumCulled = false; S.add(wall);
const dust = (() => { const g = new T.BufferGeometry(), p = new Float32Array(240 * 3); for (let i = 0; i < 240; i++) p.set([(Math.random() - 0.5) * 26, (Math.random() - 0.5) * 30, -14 - Math.random() * 16], i * 3); g.setAttribute('position', new T.BufferAttribute(p, 3)); const m = new T.Points(g, new T.PointsMaterial({ color: 0x5d9be0, size: 0.07, transparent: true, opacity: 0.7, toneMapped: false })); S.add(m); return m; })();
const key = new T.DirectionalLight(0xfff0d0, 5); key.position.set(-3, 5, 6); const rimL = new T.DirectionalLight(0x7fb8ff, 3); rimL.position.set(5, -1, 3); S.add(key, rimL, new T.HemisphereLight(0xbfd8ff, 0x6b4a18, 1.6));
let digits, number = new T.Group(), shown = -1, pulse = 0; S.add(number); const gold = new T.MeshStandardMaterial({ color: 0xf2b83c, metalness: 0.55, roughness: 0.28 });
let rt, snap, tileRT, tile = 0, ready = false, active = false, time = 0, target = null, count = { v: 0, to: 0, on: false };
export async function load() { if (digits) return; const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/digits.glb'); digits = {}; g.scene.traverse(m => { if (m.isMesh) { digits[(m.name.match(/\d/) || m.parent.name.match(/\d/))[0]] = m; } }); gold.envMap = null; }
function setNumber(v) { v = Math.round(v); if (v === shown || !digits) return; shown = v; number.clear(); const s = String(v); let x = -(s.length - 1) * 0.27; for (const c of s) { const d = digits[c], m = new T.Mesh(d.geometry, gold); m.position.copy(d.position); m.quaternion.copy(d.quaternion); m.scale.copy(d.scale); const g = new T.Group(); g.add(m); g.position.x = x; x += 0.54; number.add(g); } pulse = 1; }
export const isOn = () => active;
export function layout() { const a = St.view.a; cam.aspect = a; cam.updateProjectionMatrix(); const tan = Math.tan(25 * Math.PI / 180), D = 6, H = 2 * D * tan, W = H * a, W2 = 11, h2 = 2 * W2 * tan, w2 = h2 * a, hh = Math.min(h2 * 0.74, w2 * 0.98 * 1.12); U.screen.value.set(W, H, D); const ww = Math.min(w2 * 0.97, hh / 0.9); U.wall.value.set(ww, hh, -h2 * 0.5 + hh * 0.5 + h2 * 0.02, W2); number.userData = { y: h2 * 0.5 - (h2 - hh) * 0.46, s: Math.min(1.9, (h2 - hh) * 0.62), z: -W2 }; }
const shopRect = [0.10, 0.36, 0.52, 0.36];
function describe(rs) { rs.forEach((r, i) => { let b = null; r.out.forEach((o, k) => { if (o.net > 0 && (!b || o.net > b.net)) b = { net: o.net, k }; }); ev[i * 4] = b ? CODE[r.types[b.k]] || 0 : 0; ev[i * 4 + 1] = Math.min(3, i * 7 % 4); ev[i * 4 + 2] = 0.8 + (i * 37 % 100) / 100 * 2.4; }); aEv.needsUpdate = true; }
export function enter(rs, long) {
  const R = St.R; if (!rt) { rt = new T.WebGLRenderTarget(1024, 256, { colorSpace: T.NoColorSpace }); snap = new T.WebGLRenderTarget(512, 720); tileRT = [0, 1, 2, 3].map(() => new T.WebGLRenderTarget(256, 256)); U.snap.value = snap.texture; for (const x of [snap, ...tileRT]) { x.isXRRenderTarget = true; x.texture.colorSpace = T.SRGBColorSpace; x.texture.internalFormat = 'RGBA8'; } }
  layout(); St.drawTile(snap, St.lightNow(), St.view.r.slice()); for (let i = 0; i < 4; i++) paint(i); Object.assign(count, { v: 0, to: 0, on: false }); describe(rs); rs.forEach((r, i) => st.set([r.open ? 0 : 1, r.open ? 0 : 1, -9, 0], i * 4)); aSt.needsUpdate = true;
  U.go.value = 0; U.play.value = 0; U.show.value = 0; U.spin.value = 0; U.pick.value = -1; U.pickK.value = 0; setNumber(0); number.visible = false; active = true; target = { long, t: 0, open: rs.filter(r => r.open).length };
}
const flat = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { a: { value: null }, x: { value: 0 } }, vertexShader: 'uniform float x; varying vec2 p; void main(){ p = uv; gl_Position = vec4( ( uv.x + x ) / 4.0 * 2.0 - 1.0, uv.y * 2.0 - 1.0, 0.0, 1.0 ); }', fragmentShader: 'varying vec2 p; uniform sampler2D a; void main(){ gl_FragColor = vec4( texture2D( a, p ).rgb, 1.0 ); }' })), fs = new T.Scene(), fc = new T.Camera(); flat.frustumCulled = false; fs.add(flat);
function paint(i) { St.drawTile(tileRT[i], TILE[i], shopRect); flat.material.uniforms.a.value = tileRT[i].texture; flat.material.uniforms.x.value = i; const R = St.R; R.setRenderTarget(rt); R.render(fs, fc); R.setRenderTarget(null); U.tiles.value = rt.texture; }
export function change(rs, sound) {                                    // the player changed the plan: the wall answers
  if (!active) return; describe(rs); let n = 0; rs.forEach((r, i) => { const v = r.open ? 0 : 1, old = st[i * 4 + 1]; if (v !== old) { const w = (i % N + Math.floor(i / N)) * 0.045; st.set([old, v, time + w, 0], i * 4); n++; if (sound && n % 3 === 0) sound(w + 0.2); } else st[i * 4] = old; }); aSt.needsUpdate = true; target.open = rs.filter(r => r.open).length; count.to = target.open; return n;
}
export function step(dt) {
  if (!active) return; time += dt; U.t.value = time; const g = target; g.t += dt; const L = g.long, a = L ? 2.6 : 1.1, p = L ? 5 : 1.5; U.go.value = Math.min(1.2, g.t / a); U.play.value = Math.max(0, (g.t - a * 0.7) * (L ? 1 : 2.6)); const v = g.t - a - p; U.show.value = Math.min(1, Math.max(0, v / 0.7));
  if (v > 0 && !count.on) { count.on = true; count.to = g.open; number.visible = true; g.done?.(); } if (count.on) { const d = count.to - count.v; count.v += Math.sign(d) * Math.min(Math.abs(d), Math.max(14, Math.abs(d) * 3) * dt); setNumber(count.v); }
  pulse = Math.max(0, pulse - dt * 4); const q = number.userData, s = q.s * (1 + pulse * 0.07) * Math.min(1, Math.max(0.01, v * 2.5)); number.scale.setScalar(s); number.position.set(0, q.y, q.z); number.rotation.y = Math.sin(time * 0.9) * 0.28; number.rotation.x = 0.08 + Math.sin(time * 0.7) * 0.05; dust.rotation.z = time * 0.01;
  if (g.pick != null) { g.pt = (g.pt || 0) + dt; U.pick.value = g.pick; U.spin.value = Math.min(1, g.pt / 1.7); const k = Math.min(1, Math.max(0, (g.pt - 0.9) / 1.0)); U.pickK.value = k * k * (3 - 2 * k); number.visible = g.pt < 0.35; if (g.pt > 2.0) { active = false; g.end?.(); } }
  tile = (tile + 1) % 8; if (tile % 2 === 0 && U.spin.value === 0) paint(tile >> 1);
}
export const ended = () => new Promise(r => target.done = r);
export function become(i) { target.pick = i; target.pt = 0; return new Promise(r => target.end = r); }
export function stop() { active = false; }
export function draw() { St.R.setRenderTarget(null); St.R.clear(); St.R.render(S, cam); }

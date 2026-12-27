// Where everybody walks. Street metres: x = along the street, y = away from the houses (minus = to the road).
// No graphics here, so the walks can be tested alone. All people share one clock that repeats every PERIOD seconds.
export const PERIOD = 64;
const Z = 0.13;
export const flat = { on: false };                    // places that are seen from above have flat ground
export function ground(x, y) {                       // height of the pavement, ramp, curb and road
  if (flat.on) return 0;
  const road = -0.032 + 0.03 * Math.cos((y + 7.6) / 3.5 * 1.3) * 0.6 + 0.006 * Math.sin(x * 0.9) * Math.cos(y * 1.3);
  if (y <= -11.15) return Z;
  if (y <= -4.15) return Math.max(road, y > -4.3 ? 0.034 + (road - 0.034) * (-4.15 - y) / 0.15 : road);
  const low = Math.min(1, Math.max(0, (-2 - x), (x - 2.4)));   // 0 on the ramp, 1 on the normal curb
  if (y <= -4.0) return 0.034 + (Z - 0.034) * low;
  if (y <= -3.3 && low < 1) return 0.034 + (Z - 0.034) * Math.max(low, (y + 4.02) / 0.72);
  return Z;
}
export function stepGround(x, y) {                   // the same ground, softened over 20 cm, so a step is walked smoothly
  if (flat.on) return 0; let s = 0; for (let i = -4; i <= 4; i++) s += ground(x, y + i * 0.028) * (5 - Math.abs(i)); return s / 25;
}
// go: points to walk through. stop: seconds, face: turn to this direction [x,y], clip: what to do
export const PEOPLE = {
  Male_Adult_03: { speed: 0.821, legs: [
    { go: [[42, -1.2], [15.5, -1.2], [13.6, -1.75], [12.2, -2.45], [9, -2.45], [4, -2.3], [0, -1.8], [-8.6, -1.6]], stop: 0 }] },
  Business_Female_02: { speed: 0.9347, legs: [
    { go: [[-8.6, -2.7], [-4.5, -2.75], [0, -3.0], [4, -3.2], [9, -3.2], [12.2, -3.05], [14, -2.45], [16, -2.3], [42, -2.35]], stop: 0 }] },
  Female_Adult_08: { speed: 1.322, legs: [
    { go: [[1.0, -10.4], [1.0, -4.6], [1.7, -3.4], [3.4, -2.75], [5.2, -2.55], [6.0, -1.95]], stop: 7, face: [0.25, 1] },
    { go: [[6.0, -1.95], [6.7, -2.55], [9, -2.8], [12, -2.45], [15, -2.35], [42, -2.35]], stop: 0 }] },
  Delivery_Male_01: { speed: 1.3484, every: 32, legs: [
    { go: [[-5, -2.4], [-2, -2.55], [-0.9, -3.4], [-0.6, -4.7], [-0.6, -10.4]], stop: 9 },
    { go: [[-0.6, -10.4], [-0.6, -4.7], [-0.9, -3.4], [-2, -2.55], [-5, -2.4]], stop: 0 }] },
  Male_Adult_12: { speed: 1.0117, legs: [
    { go: [[1.5, -10.4], [1.5, -4.7], [2.2, -3.4], [4, -2.75], [5.6, -2.6]], stop: 9, face: [0.75, 0.45] },
    { go: [[5.6, -2.6], [8, -2.65], [10.5, -2.6], [13, -1.95], [42, -1.9]], stop: 0 }] },
  Chef_Female_01: { speed: 1.2138, every: 32, legs: [
    { go: [[8.55, -1.35], [8.55, -1.36]], stop: 8, face: [-0.8, -0.6], clip: 'idle' },
    { go: [[8.55, -1.35], [8.4, -2.0], [7.4, -2.25], [6.5, -2.0], [6.05, -1.25]], stop: 10, face: [-0.35, 1], clip: 'idle' },
    { go: [[6.05, -1.25], [6.5, -2.0], [7.4, -2.25], [8.4, -2.0], [8.55, -1.35]], stop: 6, face: [-0.8, -0.6], clip: 'wave' }] },
};
export const START = {"Male_Adult_03":20.2,"Business_Female_02":35.0,"Female_Adult_08":7.8,"Delivery_Male_01":3.4,"Male_Adult_12":41.8,"Chef_Female_01":45};                               // filled by the timetable test
export const DOG = { of: 'Male_Adult_12', side: -0.68, back: 0.05 };
export const CAT = { speed: 0.32, every: 56, legs: [
  { go: [[3.15, -0.62], [3.15, -0.63]], stop: 16, face: [-0.6, -0.8], clip: 'sit' },
  { go: [[3.15, -0.62], [2.9, -1.05], [2.1, -1.2], [1.2, -1.15], [0.9, -0.75]], stop: 14, face: [0.3, -1], clip: 'sit' },
  { go: [[0.9, -0.75], [1.2, -1.2], [2.1, -1.35], [2.9, -1.05], [3.15, -0.62]], stop: 6, face: [-0.6, -0.8], clip: 'idle' }] };

function curve(pts) {                                  // smooth line through the points, measured in metres
  const P = [pts[0].map((v, i) => 2 * v - pts[1][i]), ...pts, pts.at(-1).map((v, i) => 2 * v - pts.at(-2)[i])], out = [[...pts[0], 0]];
  for (let i = 1; i < P.length - 2; i++) {
    const [a, b, c, d] = [P[i - 1], P[i], P[i + 1], P[i + 2]], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.08));
    const t = (p, q) => Math.max(1e-4, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])));
    const t1 = t(a, b), t2 = t1 + t(b, c), t3 = t2 + t(c, d), L = (p, q, u, v, s) => p.map((x, k) => x + (q[k] - x) * (s - u) / (v - u));
    for (let k = 1; k <= n; k++) {
      const s = t1 + (t2 - t1) * k / n, A1 = L(a, b, 0, t1, s), A2 = L(b, c, t1, t2, s), A3 = L(c, d, t2, t3, s), B1 = L(A1, A2, 0, t2, s), B2 = L(A2, A3, t1, t3, s), q = L(B1, B2, t1, t2, s), l = out.at(-1);
      out.push([q[0], q[1], l[2] + Math.hypot(q[0] - l[0], q[1] - l[1])]);
    }
  }
  return out;
}
const ACC = 1.4;                                       // speeding up and slowing down, m/s2
export function plan(a) {                              // turns the legs into a timetable
  let t = 0; const out = [];
  a.legs.forEach((g, i) => {
    const line = curve(g.go), len = line.at(-1)[2], v = a.speed, soft0 = i > 0 || len < 0.1 || g.soft, soft1 = g.stop > 0 && g.face;
    const r = v / ACC, d = v * r / 2, dur = len < 0.1 ? 0 : len / v + (soft0 ? r / 2 : 0) + (soft1 ? r / 2 : 0);
    out.push({ line, len, v, r, d, soft0, soft1, t0: t, dur, stop: g.stop, face: g.face, clip: g.clip }); t += dur + g.stop;
  });
  const every = a.every || PERIOD; if (a.every && t < every && !a.once) { out.at(-1).stop += every - t; t = every; }
  return { legs: out, total: t, every };
}
function dist(l, t) {
  if (l.soft0 && t < l.r) return [ACC * t * t / 2, ACC * t];
  const e = l.dur - t; if (l.soft1 && e < l.r) return [l.len - ACC * e * e / 2, ACC * e];
  return [(l.soft0 ? l.d : 0) + l.v * (t - (l.soft0 ? l.r : 0)), l.v];
}
export function at(p, t) {                             // place, speed and direction at time t
  t = ((t % p.every) + p.every) % p.every;
  if (t >= p.total) return { hidden: true, x: 60, y: -2, v: 0, dir: [1, 0] };
  let l = p.legs[0]; for (const q of p.legs) if (t >= q.t0) l = q;
  const u = t - l.t0, moving = u < l.dur, [s, v] = moving ? dist(l, u) : [l.len, 0], L = l.line;
  let i = 1; while (i < L.length - 1 && L[i][2] < s) i++;
  const a = L[i - 1], b = L[i], f = b[2] > a[2] ? Math.min(1, Math.max(0, (s - a[2]) / (b[2] - a[2]))) : 0;
  let dir = !moving && l.face ? l.face : [b[0] - a[0], b[1] - a[1]];
  if (!moving) {                                       // look where to go before leaving, so nobody walks sideways
    const k = p.legs.indexOf(l), n = p.legs[k + 1] || (p.total >= p.every - 0.01 ? p.legs[0] : null);
    if (n && n.len > 0.1 && l.stop > 2.4 && u > l.dur + l.stop - 1.5) { const q = n.line[Math.min(3, n.line.length - 1)]; dir = [q[0] - n.line[0][0], q[1] - n.line[0][1]]; }
  }
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, v, dir, clip: moving ? 'walk' : (l.clip === 'wave' && u > l.dur + l.stop - 1.8) ? 'idle' : l.clip || 'idle' };
}

// Tall or wide screen. First we ask the phone to turn the screen. If the phone refuses, the game turns its own picture.
export let side = 0;                       // 0 = the phone shows the right direction, 90 or -90 = the game turns the picture
let mode = 'auto', lean = 0, first = true, seen = '';
const real = () => innerWidth > innerHeight, wait = ms => new Promise(r => setTimeout(r, ms));
export const lying = () => side ? !real() : real();
// a point of the glass -> a point of the game picture
export const local = (x, y) => side === 90 ? [y, innerWidth - x] : side === -90 ? [innerHeight - y, x] : [x, y];
export function rect(el) { const r = el.getBoundingClientRect(); if (!side) return r; const [a, b] = [local(r.left, r.top), local(r.right, r.bottom)], left = Math.min(a[0], b[0]), top = Math.min(a[1], b[1]); return { left, top, width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1]) }; }
export function fit() {
  side = real() ? 0 : mode === 'wide' ? (lean || 90) : mode === 'auto' ? lean : 0;
  const w = side ? innerHeight : innerWidth, h = side ? innerWidth : innerHeight, b = document.body, c = b.classList, s = b.style, key = [w, h, side].join(); if (key === seen) return; const again = seen !== ''; seen = key;
  document.documentElement.style.setProperty('--vw', w / 100 + 'px'); document.documentElement.style.setProperty('--vh', h / 100 + 'px');
  c.toggle('land', w > h); c.toggle('turned', !!side); c.toggle('back', side === -90); c.toggle('slim', w <= 380); c.toggle('low7', h <= 700); c.toggle('low4', w > h && h <= 390);
  s.width = side ? w + 'px' : ''; s.height = side ? h + 'px' : ''; s.transform = side === 90 ? `translateX(${innerWidth}px) rotate(90deg)` : side === -90 ? `translateY(${innerHeight}px) rotate(-90deg)` : '';
  scrollTo(0, 0); if (again) dispatchEvent(new Event('resize'));
}
// set the mode. byHand: the player has just touched the screen, so the browser lets us open full screen
export async function use(m, byHand) {
  mode = m; if (byHand) first = false; fit(); const o = window.screen.orientation, d = document;
  try {
    if (m === 'auto') { if (d.fullscreenElement) await d.exitFullscreen(); o?.unlock?.(); }
    else { const want = m === 'wide'; if (byHand && !d.fullscreenElement && real() !== want && o?.lock) await d.documentElement.requestFullscreen({ navigationUI: 'hide' }); await o?.lock?.(want ? 'landscape' : 'portrait'); }
  } catch { /* the phone says no: fit() turns the picture */ }
  await wait(60); fit();
}
let was = real(); addEventListener('resize', () => { if (real() !== was) { was = real(); if (!was) { lean = 0; since = 0; } } fit(); });
document.addEventListener('fullscreenchange', () => setTimeout(fit, 80));
document.addEventListener('click', () => { if (first && mode !== 'auto' && !document.fullscreenElement) use(mode, true); first = false; });
// Auto: the installed app can still hold the screen tall. Then the tilt sensor tells us how the phone lies. The data stays in this function.
let cand = 0, since = 0;
if (/Android/.test(navigator.userAgent)) addEventListener('devicemotion', e => {
  const g = e.accelerationIncludingGravity; if (!g || g.x == null) return; const x = g.x, y = g.y, now = performance.now();
  const c = Math.abs(x) > 6.2 && Math.abs(y) < 4.6 ? (x > 0 ? 90 : -90) : Math.abs(y) > 6.2 && Math.abs(x) < 4.6 ? 0 : null;
  if (c === null) { since = 0; return; } if (c !== cand || !since) { cand = c; since = now; return; }
  if (now - since > 900 && c !== lean) { if (c === 0 && mode === 'wide') return; lean = c; fit(); }   // wait a little: a healthy phone turns by itself first
});
fit();

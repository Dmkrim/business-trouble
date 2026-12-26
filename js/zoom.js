// Zoom: two fingers, the small buttons + and -, or the mouse wheel. The game remembers the zoom.
import * as St from './street.js';
import * as Turn from './turn.js';
export function start(stage, { change, busy, calm }) {
  const F = new Map(); let d0 = 0, u0 = 1, mid = null, pinch = false; const box = document.createElement('div'); box.id = 'zoom'; box.innerHTML = '<button data-z="1" aria-label="Closer"><img src="icons3d/zoomin.webp" alt=""></button><button data-z="-1" aria-label="Further away"><img src="icons3d/zoomout.webp" alt=""></button>'; stage.append(box);
  const show = () => { const e = St.zoomEnd(); box.children[0].disabled = e > 0; box.children[1].disabled = e < 0; }, at = e => { const r = Turn.rect(stage), [x, y] = Turn.local(e.clientX, e.clientY); return [x - r.left, y - r.top]; };
  const measure = () => { const [a, b] = [...F.values()]; return [Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]; };
  const ok = e => !busy() && !e.target.closest('button,a,.inv');
  stage.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || !ok(e)) return; F.set(e.pointerId, at(e)); if (F.size === 2) { pinch = true; St.view.hold = true; [d0, mid] = measure(); u0 = St.zoom(1); calm(); } if (F.size > 1) e.stopPropagation(); }, true);
  addEventListener('pointermove', e => { if (!F.has(e.pointerId)) return; F.set(e.pointerId, at(e)); if (!pinch) return; e.stopPropagation(); if (F.size < 2) return; const [d, m] = measure(); St.zoom(1, u0 * d / d0); St.pan(m[0] - mid[0], m[1] - mid[1]); mid = m; }, true);
  const up = e => { if (!F.delete(e.pointerId)) return; if (pinch) { e.stopPropagation(); if (F.size === 0) { pinch = false; St.view.hold = false; calm(); change(St.view.u); show(); } } };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  stage.addEventListener('wheel', e => { if (busy()) return; e.preventDefault(); St.zoom(Math.exp(-e.deltaY * 0.0012)); change(St.view.u); show(); }, { passive: false });
  box.onclick = e => { const b = e.target.closest('[data-z]'); if (!b) return; St.zoom(b.dataset.z > 0 ? 1.28 : 1 / 1.28); change(St.view.u); show(); };
  setInterval(() => { const b = busy(); box.style.visibility = b ? 'hidden' : ''; if (!b) show(); }, 250);
}

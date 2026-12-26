// The risk engine. No graphics here: it can be tested alone.
// A level has risks. Each risk has a chance and a damage. A plan is a list of cards on places.
// The same function decides the 100 futures and the real level, so no number on the screen is invented.

export const PLACES = {                       // where a card can stand
  left: { name: 'Left side' }, right: { name: 'Right side' }, door: { name: 'Shop door' },
  road: { name: 'Road' }, inside: { name: 'Inside the shop', room: 2 }, office: { name: 'Office desk', room: 2 }
};

// chance and damage: what is left after the card (0.25 = a quarter is left). pay: the part that somebody else pays.
// near: the card is strong only against trouble that comes from its own side. far: strength for the other side.
export const CARDS = {
  lamp:     { name: 'Street light', kind: 'Reduce', cost: 50,  places: ['left', 'right'], vs: { theft: { chance: 0.4, far: 1 } } },
  camera:   { name: 'Camera', kind: 'Reduce', cost: 80,  places: ['left', 'right', 'door'], vs: { theft: { chance: 0.35, far: 0.7, door: 0.5 } } },
  guard:    { name: 'Guard', kind: 'Reduce', cost: 160, places: ['left', 'right', 'door'], vs: { theft: { chance: 0.1, far: 0.6, door: 0.2 }, parade: { damage: 0.3, any: 1 } } },
  service:  { name: 'Regular service', kind: 'Reduce', cost: 100, places: ['inside'], vs: { machine: { chance: 0.25 } } },
  spare:    { name: 'Spare parts', kind: 'Reduce', cost: 70, places: ['inside'], vs: { machine: { damage: 0.4 } } },
  newoven:  { name: 'New machine', kind: 'Avoid', cost: 250, places: ['inside'], vs: { machine: { chance: 0 } } },
  insurance:{ name: 'Insurance', kind: 'Share', cost: 60, places: ['office'], vs: { theft: { pay: 0.8 }, machine: { pay: 0.8 }, storm: { pay: 0.8 }, fire: { pay: 0.8 }, accident: { pay: 0.5 }, wind: { pay: 0.8 } } },
  contract: { name: 'Clear contract', kind: 'Share', cost: 45, places: ['office'], vs: { supplier: { pay: 0.5 } } },
  second:   { name: 'Second supplier', kind: 'Reduce', cost: 80, places: ['road'], vs: { supplier: { chance: 0.2 } } },
  stock:    { name: 'Extra stock', kind: 'Reduce', cost: 55, places: ['inside'], vs: { supplier: { damage: 0.35 } } },
  shutters: { name: 'Shutters', kind: 'Reduce', cost: 90, places: ['door'], vs: { storm: { damage: 0.2 }, theft: { chance: 0.6 } } },
  closed:   { name: 'Close early', kind: 'Avoid', cost: 120, places: ['office'], vs: { theft: { chance: 0 } } },
  reply:    { name: 'Reply team', kind: 'Reduce', cost: 55, places: ['office'], vs: { review: { damage: 0.3 } } },
  quality:  { name: 'Better service', kind: 'Reduce', cost: 95, places: ['inside'], vs: { review: { chance: 0.3 } } },
  alarm:    { name: 'Fire alarm', kind: 'Reduce', cost: 45, places: ['inside'], vs: { fire: { damage: 0.4 } } },
  sprinkler:{ name: 'Sprinkler', kind: 'Reduce', cost: 170, places: ['inside'], vs: { fire: { damage: 0.1 } } },
  tidy:     { name: 'Clean workshop', kind: 'Reduce', cost: 60, places: ['inside'], vs: { accident: { chance: 0.3 }, fire: { chance: 0.6 } } },
  sandbags: { name: 'Sand bags', kind: 'Reduce', cost: 50, places: ['door'], vs: { storm: { damage: 0.45 } } },
  forecast: { name: 'Weather warning', kind: 'Reduce', cost: 30, places: ['office'], vs: { storm: { damage: 0.7 }, wind: { chance: 0.6 } } },
  anchors:  { name: 'Strong stands', kind: 'Reduce', cost: 40, places: ['inside'], vs: { wind: { chance: 0.25 } } },
  passwords:{ name: 'Strong passwords', kind: 'Reduce', cost: 40, places: ['office'], vs: { hacker: { chance: 0.4 } } },
  firewall: { name: 'Firewall', kind: 'Reduce', cost: 120, places: ['office'], vs: { hacker: { chance: 0.15 } } },
  backup:   { name: 'Backup copy', kind: 'Reduce', cost: 60, places: ['inside'], vs: { hacker: { damage: 0.3 } } },
  rule:     { name: 'Two people check', kind: 'Reduce', cost: 35, places: ['office'], vs: { invoice: { chance: 0.25 } } },
  training: { name: 'Team training', kind: 'Reduce', cost: 75, places: ['inside'], vs: { invoice: { chance: 0.4 }, hacker: { chance: 0.6 }, rush: { damage: 0.7 } } },
  helpers:  { name: 'Extra helpers', kind: 'Reduce', cost: 80, places: ['inside'], vs: { rush: { damage: 0.3 }, review: { chance: 0.6 } } },
  crumbs:   { name: 'Cat food', kind: 'Reduce', cost: 15, places: ['left', 'right'], vs: { goose: { chance: 0.15, far: 0.9 } } }
};

// Two free helpers. They work only where they stand.
export const HELPERS = {
  shield: { name: 'Shield', places: ['left', 'right', 'door'], vs: { theft: 0.45, goose: 0.1, parade: 0.6 }, door: 0.75 },
  owner:  { name: 'Owner', places: ['inside', 'road'], vs: { machine: 0.7, supplier: 0.7, storm: 0.8 } }
};

export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export const cardCost = (level, id) => level.costs?.[id] ?? CARDS[id].cost;
export const spent = (level, plan) => plan.cards.reduce((s, c) => s + cardCost(level, c.id) + (c.up ? upCost(level, c.id) : 0), 0);
export const upCost = (level, id) => Math.round(cardCost(level, id) * 0.4 / 5) * 5;
export const reserve = (level, plan) => level.budget - spent(level, plan);

// What a plan leaves of one risk: chance, damage and the part that insurance or a contract pays.
// base: the chance before the plan. It is different when an earlier trouble makes this one more likely (risk.after).
export function left(level, plan, risk, base = risk.chance) {
  let chance = base, damage = risk.damage, own = 1, insured = 0; const by = [];
  for (const c of plan.cards) {
    const e = CARDS[c.id].vs[risk.type]; if (!e) continue; let k = 1;
    const side = !['left', 'right'].includes(risk.from) || e.any ? 'near' : c.at === 'door' ? 'door' : CARDS[c.id].places.includes('left') ? (c.at === risk.from ? 'near' : 'far') : 'near';
    const soft = v => c.up ? v * 0.5 : v;
    if (e.chance != null) { k = side === 'near' ? e.chance : e[side] ?? 1; if (k < 1) chance *= soft(k); }
    if (e.damage != null) { k = side === 'far' ? e.far ?? 1 : e.damage; damage *= soft(k); }
    if (e.pay != null) { const p = c.up ? Math.min(0.95, e.pay + 0.1) : e.pay; k = 1 - p; if (c.id === 'insurance' && level.limit) insured = p; else own *= 1 - p; }
    if (k < 1) by.push(c.id);
  }
  for (const h of ['shield', 'owner']) {
    const at = plan[h], e = HELPERS[h].vs[risk.type]; if (!at || e == null) continue;
    const here = at === risk.from || (risk.from === 'sky' && at === 'inside'); const k = here ? e : h === 'shield' && at === 'door' && ['left', 'right'].includes(risk.from) ? HELPERS.shield.door : 1;
    if (k < 1) { damage *= k; by.push(h); }
  }
  if (insured && damage > 0) own *= 1 - Math.min(insured, level.limit / damage);   // the insurance company pays only up to its limit
  return { chance, damage, own, net: damage * own, by };
}

// One risk in one future. u is the luck of the day for this risk (0 to 1).
// how often this trouble really comes, together with the troubles before it
export function chanceOf(level, plan, i) { const r = level.risks[i], a = left(level, plan, r).chance; if (r.after == null) return a; const p = chanceOf(level, plan, r.after); return p * left(level, plan, r, r.then).chance + (1 - p) * a; }
export const baseOf = (risk, before) => risk.after != null && before ? risk.then : risk.chance;
export function happen(level, plan, risk, u, before = false, beforeAll = before) {
  const l = left(level, plan, risk, baseOf(risk, before)), hit = u < l.chance, would = u < baseOf(risk, beforeAll);
  return { hit, would, by: l.by, loss: hit ? Math.round(l.damage) : 0, paid: hit ? Math.round(l.damage * (1 - l.own)) : 0, net: hit ? Math.round(l.net) : 0, full: would ? risk.damage : 0 };
}
export const luck = (level, seed) => { const r = rng(seed); return level.risks.map(() => r()); };
export function run(level, plan, lucks) {
  const out = []; level.risks.forEach((r, i) => { const b = r.after != null ? out[r.after] : null; out.push(happen(level, plan, r, lucks[i], !!b?.hit, !!b?.would)); }); const net = out.reduce((s, o) => s + o.net, 0), full = out.reduce((s, o) => s + o.full, 0);
  const room = level.strength + reserve(level, plan);
  return { out, net, full, saved: full - net, open: net < room, health: Math.max(0, Math.round(100 * (1 - net / room))) };
}
export function futures(level, plan, seed, n = 100) { const r = []; for (let i = 0; i < n; i++) r.push(run(level, plan, luck(level, seed * 1000 + i))); return r; }

// The exact average of a plan: every possible combination of good and bad luck, with its probability.
export function exact(level, plan) {
  const L = level.risks.map(r => left(level, plan, r)), L2 = level.risks.map(r => r.after != null ? left(level, plan, r, r.then).chance : 0), room = level.strength + reserve(level, plan), n = L.length; const v = level.goal?.vip, vm = level.goal?.vipMax ?? 0; let avg = 0, open = 0, vip = 0;
  for (let m = 0; m < 1 << n; m++) { let p = 1, net = 0; for (let i = 0; i < n; i++) { const a = level.risks[i].after, c = a != null && m >> a & 1 ? L2[i] : L[i].chance; if (m >> i & 1) { p *= c; net += Math.round(L[i].net); } else p *= 1 - c; } avg += p * net; if (net < room) open += p; if (v != null && m >> v & 1 && L[v].net > vm) vip += p; }
  return { cost: spent(level, plan), avg, open, total: spent(level, plan) + avg, worth: spent(level, plan) + avg + (1 - open) * level.strength * 1.5 + vip * level.strength };   // a closed shop costs one and a half times its strength
}
export function plansOf(level) {                // every plan that the budget allows
  const out = [], ids = level.cards, use = {}, given = level.fixed || []; for (const c of given) use[c.at] = (use[c.at] || 0) + 1;
  const helpers = []; for (const s of HELPERS.shield.places) for (const o of HELPERS.owner.places) helpers.push({ shield: level.helpers?.includes('shield') ? s : null, owner: level.helpers?.includes('owner') ? o : null });
  const seen = new Set(), H = helpers.filter(h => { const k = h.shield + h.owner; if (seen.has(k)) return false; seen.add(k); return true; });
  (function go(i, cards, cost) {
    if (i === ids.length) { for (const h of H) out.push({ cards: cards.slice(), ...h }); return; }
    go(i + 1, cards, cost); const c = cost + cardCost(level, ids[i]); if (c > level.budget) return;
    for (const at of CARDS[ids[i]].places) { if (level.places && !level.places.includes(at)) continue; const n = use[at] || 0; if (n >= (PLACES[at].room || 1)) continue; use[at] = n + 1; cards.push({ id: ids[i], at }); go(i + 1, cards, c); cards.pop(); use[at] = n; }
  })(0, given.slice(), 0);
  return out;
}
const memo = new WeakMap();
export function best(level) {
  if (memo.has(level)) return memo.get(level);
  const base = exact(level, { cards: level.fixed || [], shield: level.helpers?.includes('shield') ? 'door' : null, owner: level.helpers?.includes('owner') ? 'inside' : null }).worth; let b = null;
  for (const p of plansOf(level)) { if (!allowed(level, p)) continue; const e = exact(level, p); if (!b || e.worth < b.e.worth) b = { plan: p, e }; }
  const r = { ...b, base }; memo.set(level, r); return r;
}
// goals that depend on the plan
export function allowed(level, plan) {
  const g = level.goal || {}; if (g.noInsurance && plan.cards.some(c => c.id === 'insurance')) return false; if (g.maxSpend != null && spent(level, plan) > g.maxSpend) return false;
  if (g.green && exact(level, plan).open * 100 < g.green) return false; return true;
}
// How good the plan is, from 0 to 100. Luck is not in this number.
export function planMark(level, plan) { const b = best(level), e = exact(level, plan), span = Math.max(20, b.base - b.e.worth); return Math.max(0, Math.min(100, Math.round(100 * (1 - (e.worth - b.e.worth) / span)))); }
// How lucky the day was: how many of the 100 futures were worse or the same.
export function luckMark(fs, net) { const w = fs.filter(f => f.net > net).length, s = fs.filter(f => f.net === net).length; return Math.round(w + s / 2); }
export function judge(level, plan, result) {     // goal and stars at the end of a level
  const g = level.goal || {}, vip = g.vip == null || result.out[g.vip].net <= (g.vipMax ?? 0), ok = result.open && allowed(level, plan) && vip;
  const mark = planMark(level, plan), stars = [ok, ok && spent(level, plan) <= level.spendGoal, ok && mark >= 85]; return { win: ok, vip, mark, stars, count: stars.filter(Boolean).length };
}

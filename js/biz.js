// The business part: the money of the company, hiring before the day, and the report with profit and loss.
export const START = 300;
export const ITEMS = {
  stock: { name: 'Bouquets', icon: 'bouquet', text: 'Buy flowers for the day. What you do not sell, fades in the evening.', step: 5, unit: 5 },
  dog: { name: 'One more dog', icon: 'dog', text: 'Dogs are fast and jump on thieves by themselves.', cost: 25 },
  guard: { name: 'Guard', icon: 'guard', text: 'A guard walks around and stops thieves in his area.', cost: 45 },
  worker: { name: 'Worker', icon: 'service', text: 'Workers change tyres, repair gates and help customers.', cost: 40 },
  lamp: { name: 'Street light', icon: 'lamp', text: 'Thieves are slower in the light. Sometimes a flash stops them.', cost: 25, max: 1 },
  camera: { name: 'Camera', icon: 'camera', text: 'Thieves need more time and you see them early.', cost: 35, max: 1 },
  fence: { name: 'Repair the fence', icon: 'fence', text: 'Closes the two holes. Thieves can only come through the gates.', cost: 45, max: 1 },
  tools: { name: 'Better tools', icon: 'spare', text: 'All repairs go faster.', cost: 25, max: 1 },
  insurance: { name: 'Insurance', icon: 'insurance', text: 'Pays half of everything that thieves take today.', cost: 30, max: 1 }
};
const M = v => (v < 0 ? '−$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
export const nameOf = (L, k) => k === 'dog' && L.site ? 'Dog' : ITEMS[k].name;
export const priceOf = (L, k) => k === 'stock' ? L.cost : L.costs?.[k] ?? ITEMS[k].cost;
export const costOf = (L, hire) => Object.entries(hire).reduce((a, [k, n]) => a + n * priceOf(L, k), 0);
export const maxOf = (L, k) => L.max_?.[k] ?? ITEMS[k].max ?? 1;
// the best plan that the money allows
export function suggest(L, money) { const h = { ...L.plan }; const order = L.cut || ['insurance', 'tools', 'camera', 'lamp', 'fence', 'guard', 'worker', 'dog']; while (costOf(L, h) > money) { const k = order.find(k => h[k] > 0); if (k) h[k]--; else if (h.stock > 5) h.stock -= 5; else break; } for (const k in h) if (!h[k]) delete h[k]; return h; }
export const least = L => Math.max(60, 60 + 20 * Math.floor((L.n - 11) / 5)) + (L.cost ? L.cost * 10 : 0);

export function board(c, L, hire, money, sel) {
  const left = money - costOf(L, hire), cards = L.hire.map(k => { const I = { ...ITEMS[k], name: nameOf(L, k) }, n = hire[k] || 0, p = priceOf(L, k); return `<div class="card hire ${n ? 'used' : ''}" data-h="${k}" role="button" tabindex="0" aria-label="${I.name}, ${n} chosen">${n ? `<span class="where">${k === 'stock' ? n : maxOf(L, k) > 1 ? 'x' + n : 'Yes'}</span>` : ''}${c.ico(I.icon)}<span>${I.name}</span><span class="cost">${k === 'stock' ? M(p * 5) + ' for 5' : M(p)}</span>${n ? `<button class="less" data-less="${k}" aria-label="Less">−</button>` : ''}</div>`; });
  const I = sel && ITEMS[sel]; return `<div class="about" aria-live="polite">${c.note || (I ? `<b>${nameOf(L, sel)}:</b> ${I.text}` : L.tip)}</div><div class="cards">${cards.join('')}</div><div class="row"><button id="sg">${c.ico('plan')}Suggest</button><button class="gold" id="go">${c.ico('play')}Start! <small>${M(left)} left</small></button></div>`;
}
export function info(c, L, money, top) { return `<b>Level ${L.n}: ${L.title}</b><div class="bizinfo"><span>${c.ico('safe')}<em>${M(money)}</em><u>company money</u></span><span>${c.ico(L.shop === 'flowers' ? 'heart' : 'car')}<em>about ${L.guests}</em><u>${L.shop === 'flowers' ? 'customers' : 'cars'}</u></span><span>${c.ico('theft')}<em>about ${L.crooks}</em><u>thieves</u></span><span>${c.ico('trophy')}<em>${M(L.target)}</em><u>goal for star 2</u></span></div>${top ? `<p class="bank">The bank helps you with ${M(top)}. You can always continue.</p>` : ''}`; }

// ---------------------------------------------------------------- profit and loss
export function count(L, hire, act) {
  const T = act.tally, plus = [], minus = [], add = (l, n, v, i) => v && l.push([n, v, i]);
  if (L.shop === 'flowers') add(plus, `${T.sold} bouquets sold`, T.sales, 'bouquet'); else add(plus, `${T.cars} cars paid`, T.sales, 'car');
  add(plus, `${T.vip} VIP guest${T.vip > 1 ? 's' : ''}`, (T.vip || 0) * 60, 'star'); add(plus, `Help for ${T.helped} customer${T.helped === 1 ? '' : 's'}`, (T.tips || 0) - (T.vip || 0) * 60, 'heart'); const back = hire.insurance ? Math.round(T.stolen / 2) : 0; add(plus, 'Insurance paid', back, 'insurance');
  for (const k of L.hire) if (hire[k]) add(minus, k === 'stock' ? `${hire.stock} bouquets bought` : maxOf(L, k) > 1 && hire[k] > 1 ? `${hire[k]} ${{ dog: 'dogs', guard: 'guards', worker: 'workers' }[k]}` : nameOf(L, k), hire[k] * priceOf(L, k), ITEMS[k].icon);
  add(minus, 'Money back for angry drivers', T.refund || 0, 'review'); add(minus, `Thieves took ${T.stolenN} time${T.stolenN === 1 ? '' : 's'}`, T.stolen, 'theft'); const sum = l => l.reduce((a, q) => a + q[1], 0), profit = sum(plus) - sum(minus);
  const saved = T.by.push + T.by.dog + T.by.guard + (T.by.gate || 0), did = act.total ? act.stopped / act.total : 1;
  return { plus, minus, profit, saved, did, stars: [profit > 0, profit >= L.target, profit > 0 && did >= 0.8 && T.angry <= L.calm] };
}
// what was a good choice, in simple words
export function lessons(L, hire, act, r) {
  const T = act.tally, out = [], good = (n, cost, v) => out.push(v >= cost * 1.5 ? `${n} cost ${M(cost)} and saved ${M(v)}. <b class="g">Good choice!</b>` : v >= cost ? `${n} cost ${M(cost)} and saved ${M(v)}. <b class="g">OK.</b>` : `${n} cost ${M(cost)} and saved only ${M(v)}. <b class="r">Too expensive today.</b>`);
  if (L.shop === 'flowers' && !hire.dog) out.push(T.by.dog ? `Shield saved ${M(T.by.dog)} for free.` : 'Shield caught nobody today. Try the Patrol command.'); else if (hire.dog) good(L.shop === 'flowers' ? 'Your dogs' : hire.dog > 1 ? 'The dogs' : 'The dog', hire.dog * priceOf(L, 'dog'), T.by.dog);
  if (hire.guard) good(hire.guard > 1 ? 'The guards' : 'The guard', hire.guard * priceOf(L, 'guard'), T.by.guard); if (hire.worker) out.push(`The workers finished ${T.jobs || 0} job${T.jobs === 1 ? '' : 's'} for ${M(hire.worker * priceOf(L, 'worker'))}.`);
  if (T.by.gate) out.push(`The closed gate saved ${M(T.by.gate)}. <b class="g">Well done!</b>`); if (T.by.push) out.push(`You stopped thieves yourself and saved ${M(T.by.push)}.`);
  if (L.shop === 'flowers') { if (act.stock > 6) out.push(`${act.stock} bouquets were left. Buy fewer next time.`); else if (act.stock === 0) out.push('All flowers are sold. With more flowers you could earn more.'); if (T.angry > 2) out.push(`${T.angry} customers went away. Stay at the shop more, and let dogs and guards protect.`); } else if (T.angry > 1) out.push(`${T.angry} customers were angry. ${hire.worker ? 'Help at the gates earlier.' : 'A worker can help them.'}`);
  if (T.stolen > 60 && !hire.insurance && L.hire.includes('insurance')) out.push('Insurance pays half of the stolen money.'); return out.slice(0, 5);
}
export const table = (r, c) => `<table class="pl"><tr><th colspan="2">Money in</th></tr>${r.plus.map(([n, v, i]) => `<tr><td>${c.ico(i)}${n}</td><td class="g">+${M(v)}</td></tr>`).join('') || '<tr><td>Nothing today</td><td>$0</td></tr>'}<tr><th colspan="2">Money out</th></tr>${r.minus.map(([n, v, i]) => `<tr><td>${c.ico(i)}${n}</td><td class="r">−${M(v)}</td></tr>`).join('') || '<tr><td>Nothing</td><td>$0</td></tr>'}<tr class="sum_"><td>${r.profit >= 0 ? 'Profit' : 'Loss'}</td><td class="${r.profit >= 0 ? 'g' : 'r'}">${r.profit >= 0 ? '+' : ''}${M(r.profit)}</td></tr></table>`;
export { M as money };

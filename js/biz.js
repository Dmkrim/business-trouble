// The business part: the money of the company, hiring before the day, and the report with profit and loss.
export const START = 300;
export const ITEMS = {
  stock: { name: 'Bouquets', icon: 'bouquet', text: 'Fresh flowers for the first day. Every morning you can buy more.', step: 5 },
  flour: { name: 'Flour', icon: 'flour', text: 'One sack fills one oven with four breads. Every morning you can buy more.', step: 3, cost: 5 },
  baker: { name: 'Baker', icon: 'oven', text: 'Works at the ovens, but slower than you. Two bakers never let bread burn.', cost: 13, day: 1 },
  florist: { name: 'Florist', icon: 'water', text: 'Waters the flowers and fills the tables from the cold room.', cost: 13, day: 1 },
  dog: { name: 'One more dog', icon: 'dog', text: 'Dogs are fast and jump on thieves by themselves.', cost: 10, day: 1 },
  guard: { name: 'Guard', icon: 'guard', text: 'A guard walks around and stops thieves in his area.', cost: 18, day: 1 },
  worker: { name: 'Worker', icon: 'service', text: 'Workers change tyres, repair gates and help customers.', cost: 20, day: 1 },
  cut: { name: 'Cut room', icon: 'cut', text: 'This worker cuts wood. Without him there are no new toys.', cost: 11, day: 1 },
  paint: { name: 'Paint room', icon: 'paint', text: 'Painting takes longer than cutting. Two workers are twice as fast.', cost: 11, day: 1 },
  build: { name: 'Build room', icon: 'build', text: 'The slowest room. The slowest room decides how many toys you can sell.', cost: 11, day: 1 },
  pack: { name: 'Pack room', icon: 'pack', text: 'Puts every toy in a box and sends it to the shop.', cost: 11, day: 1 },
  seller: { name: 'Seller', icon: 'seller', text: 'Sells in the shop. Without a seller, you must stand behind the counter.', cost: 11, day: 1 },
  wood: { name: 'Wood', icon: 'wood', text: 'One piece of wood makes one toy. Every morning you can buy more.', step: 5, cost: 6, max: 30 },
  lamp: { name: 'Street light', icon: 'lamp', text: 'Thieves are slower in the light. Sometimes a flash stops them.', cost: 25, max: 1 },
  camera: { name: 'Camera', icon: 'camera', text: 'Thieves need more time and you see them early.', cost: 35, max: 1 },
  fence: { name: 'Repair the fence', icon: 'fence', text: 'Closes the two holes. Thieves can only come through the gates.', cost: 45, max: 1 },
  tools: { name: 'Better tools', icon: 'spare', text: 'All repairs go faster.', cost: 25, max: 1 },
  insurance: { name: 'Insurance', icon: 'insurance', text: 'Pays half of everything that thieves take in this level.', cost: 30, max: 1 }
};
const M = v => (v < 0 ? '−$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
export const nameOf = (L, k) => k === 'worker' && L.shop === 'factory' ? 'Worker' : k === 'dog' && L.site ? 'Dog' : ITEMS[k].name;
export const priceOf = (L, k) => k === 'stock' ? L.cost : L.costs?.[k] ?? (k === 'insurance' && L.days ? 15 + 8 * L.days : ITEMS[k].cost);
export const GOODS = { bakery: 'flour', flowers: 'stock', factory: 'wood' };
export const daily = (L, hire) => Object.entries(hire).reduce((a, [k, n]) => a + (ITEMS[k].day ? n * priceOf(L, k) : 0), 0);   // what the staff costs every day
export const costOf = (L, hire) => Object.entries(hire).reduce((a, [k, n]) => a + n * priceOf(L, k), 0);
export const maxOf = (L, k) => L.max_?.[k] ?? ITEMS[k].max ?? 1;
// the best plan that the money allows
export function suggest(L, money) { const h = { ...L.plan }; const order = L.cut || (L.shop === 'factory' ? ['insurance', 'tools', 'camera', 'fence', 'guard', 'dog', 'seller', 'paint', 'build'] : 0) || ['insurance', 'tools', 'camera', 'lamp', 'fence', 'guard', 'worker', 'dog', 'florist', 'baker', 'seller']; while (costOf(L, h) > money) { const k = order.find(k => h[k] > 0); if (k) h[k]--; else if (h.stock > 5) h.stock -= 5; else if (h.wood > 5) h.wood -= 5; else if (h.flour > 3) h.flour -= 3; else break; } for (const k in h) if (!h[k]) delete h[k]; return h; }
export const least = L => costOf(L, L.plan || {}) + 25 + (L.days > 1 ? daily(L, L.plan || {}) : 0);

export function board(c, L, hire, money, sel) {
  const left = money - costOf(L, hire), cards = L.hire.map(k => { const I = { ...ITEMS[k], name: nameOf(L, k) }, n = hire[k] || 0, p = priceOf(L, k); return `<div class="card hire ${n ? 'used' : ''}" data-h="${k}" role="button" tabindex="0" aria-label="${I.name}, ${n} chosen">${n ? `<span class="where">${ITEMS[k].step ? n : maxOf(L, k) > 1 ? 'x' + n : 'Yes'}</span>` : ''}${c.ico(I.icon)}<span>${I.name}</span><span class="cost">${ITEMS[k].step ? M(p * ITEMS[k].step) + ' for ' + ITEMS[k].step : M(p) + (ITEMS[k].day && L.days > 1 ? ' a day' : '')}</span>${n ? `<button class="less" data-less="${k}" aria-label="Less">−</button>` : ''}</div>`; });
  const I = sel && ITEMS[sel]; return `<div class="about" aria-live="polite">${c.note || (I ? `<b>${nameOf(L, sel)}:</b> ${I.text}` : L.tip)}</div><div class="cards">${cards.join('')}</div><div class="row"><button id="sg">${c.ico('plan')}Suggest</button><button class="gold" id="go">${c.ico('play')}Start! <small>${M(left)} left</small></button></div>`;
}
export function info(c, L, money, top) { return `<b>Level ${L.n}: ${L.title}</b>${L.news ? `<p class="fresh">${c.ico(L.news[0])}<span><b>New: ${L.news[1]}.</b> ${L.news[2]}</span></p>` : ''}<div class="bizinfo"><span>${c.ico('day')}<em>${L.days}</em><u>${L.late ? 'day' : L.days > 1 ? 'days and nights' : 'day and night'}</u></span><span>${c.ico('safe')}<em>${M(money)}</em><u>company money</u></span><span>${c.ico(L.shop === 'parking' ? 'car' : 'heart')}<em>about ${L.guests}</em><u>${L.shop === 'parking' ? 'cars' : 'customers'}</u></span><span>${c.ico('theft')}<em>about ${L.crooks}</em><u>thieves</u></span><span>${c.ico('trophy')}<em>${M(L.target)}</em><u>goal for star 2</u></span></div>${top ? `<p class="bank">The bank helps you with ${M(top)}. You can always continue.</p>` : ''}`; }

// ---------------------------------------------------------------- profit and loss
export function count(L, hire, act) {
  const T = act.tally, plus = [], minus = [], add = (l, n, v, i) => v && l.push([n, v, i]);
  if (L.shop === 'flowers') { add(plus, `${T.sold} bouquets sold`, T.sales - T.order - T.leftV, 'bouquet'); add(plus, `${T.ordered} for the wedding`, T.order, 'heart'); add(plus, `${T.left} flowers left, sold cheap`, T.leftV, 'stock'); } else if (L.shop === 'bakery') { add(plus, `${T.sold} breads sold`, T.sales - T.order - T.leftV, 'bread'); add(plus, `${T.ordered} birthday cake${T.ordered === 1 ? '' : 's'}`, T.order, 'cake'); add(plus, `${T.left} old breads, sold cheap`, T.leftV, 'bread'); } else if (L.shop === 'factory') { add(plus, `${T.sold} toys sold in the shop`, T.sales - T.order - T.leftV, 'seller'); add(plus, `${T.ordered} toys for the lorry`, T.order, 'truck'); add(plus, `${T.left} toys left, half price`, T.leftV, 'pack'); add(plus, 'The inspector was happy', T.insp, 'rule'); } else add(plus, `${T.cars} cars paid`, T.sales, 'car');
  add(plus, `${T.vip} VIP guest${T.vip > 1 ? 's' : ''}`, (T.vip || 0) * 60, 'star'); add(plus, `Help for ${T.helped} customer${T.helped === 1 ? '' : 's'}`, (T.tips || 0) - (T.vip || 0) * 60 - (T.insp || 0), 'heart'); const back = hire.insurance ? Math.round(T.stolen / 2) : 0; add(plus, 'Insurance paid', back, 'insurance');
  const D = act.days || 1, g = GOODS[L.shop], dd = D > 1 ? `, ${D} days` : ''; if (g && hire[g] + act.goods) { const n = (hire[g] || 0) + act.goods; add(minus, `${n} ${{ flour: 'sacks of flour', stock: 'bouquets bought', wood: 'pieces of wood' }[g]}`, n * priceOf(L, g), ITEMS[g].icon); }
  for (const k of L.hire) if (hire[k] && k !== g) add(minus, (['cut', 'paint', 'build', 'pack'].includes(k) ? `${hire[k] > 1 ? '2 workers' : 'Worker'}: ${ITEMS[k].name.toLowerCase()}` : maxOf(L, k) > 1 && hire[k] > 1 ? `${hire[k]} ${{ dog: 'dogs', guard: 'guards', worker: 'workers', baker: 'bakers', florist: 'florists' }[k]}` : nameOf(L, k)) + (ITEMS[k].day ? dd : ''), hire[k] * priceOf(L, k) * (ITEMS[k].day ? D : 1), ITEMS[k].icon);
  add(minus, 'Ideas in the morning and decisions', act.offers || 0, 'plan');
  add(minus, L.shop === 'parking' ? 'Money back and damage' : 'Damage and penalties', T.refund || 0, 'review'); add(minus, `Thieves took ${T.stolenN} time${T.stolenN === 1 ? '' : 's'}`, T.stolen, 'theft'); const sum = l => l.reduce((a, q) => a + q[1], 0), profit = sum(plus) - sum(minus);
  const saved = T.by.push + T.by.dog + T.by.guard + (T.by.gate || 0), did = act.total ? act.stopped / act.total : 1;
  return { plus, minus, profit, saved, did, stars: [profit > 0, profit >= L.target, profit > 0 && did >= 0.8 && T.angry <= L.calm] };
}
// what was a good choice, in simple words
export function lessons(L, hire, act, r) {
  const T = act.tally, D = act.days || 1, out = [], good = (n, cost, v) => out.push(v >= cost * 1.5 ? `${n} cost ${M(cost)} and saved ${M(v)}. <b class="g">Good choice!</b>` : v >= cost ? `${n} cost ${M(cost)} and saved ${M(v)}. <b class="g">OK.</b>` : `${n} cost ${M(cost)} and saved only ${M(v)}. <b class="r">Too expensive today.</b>`);
  if (hire.dog) good(hire.dog > 1 ? 'The dogs' : 'The dog', hire.dog * priceOf(L, 'dog') * D, T.by.dog);
  if (hire.guard) good(hire.guard > 1 ? 'The guards' : 'The guard', hire.guard * priceOf(L, 'guard') * D, T.by.guard); if (hire.worker) out.push(`The workers finished ${T.jobs || 0} job${T.jobs === 1 ? '' : 's'} for ${M(hire.worker * priceOf(L, 'worker') * D)}.`);
  if (T.by.gate) out.push(`The closed gate saved ${M(T.by.gate)}. <b class="g">Well done!</b>`); if (T.by.push) out.push(`You stopped thieves yourself and saved ${M(T.by.push)}.`);
  if (L.shop === 'factory') { const N = { cut: 'Cut', paint: 'Paint', build: 'Build', pack: 'Pack' }, slow = T.rooms.slice().sort((a, b) => b.wait - a.wait)[0]; if (slow?.wait > 25) out.unshift(`<b>${N[slow.k]}</b> was the slow room. Toys waited there. ${hire[slow.k] > 1 ? 'Help in this room yourself.' : 'One more worker there makes everything faster.'}`); if (T.wood > 4) out.push(`${T.wood} pieces of wood were left. Buy less next time.`); else if (!T.wood && T.left < 3) out.push('All wood was used. With more wood you could earn more.'); if (T.left > 4) out.push(`${T.left} toys were not sold in the shop. ${hire.seller ? 'Sell together with the seller.' : 'A seller could help.'}`); if (T.angry > 2) out.push(`${T.angry} customers went away without a toy.`); if (T.order) out.push(`The big order brought ${M(T.order)}. Fast hands win big orders.`); }
  else if (L.shop === 'bakery') { if (T.burnt) out.unshift(`${T.burnt} oven${T.burnt === 1 ? '' : 's'} with bread burned. That is ${M(T.burnt * L.batch * L.price)} lost. ${hire.baker ? 'Gold rings first!' : 'A baker watches the ovens.'}`); if (T.left > 8 * D) out.push(`${T.left} breads were old in the evening. Bake less before the shop closes.`); if (T.angry > 2) out.push(`${T.angry} customers went away without bread.`); if (T.flour > 4) out.push(`${T.flour} sacks of flour were left. Buy less.`); if (T.order) out.push(`Birthday cakes brought ${M(T.order)}.`); }
  else if (L.shop === 'flowers') { if (T.wilt > 2) out.unshift(`${T.wilt} flowers died without water. ${hire.florist ? 'Water the red rings yourself.' : 'A florist waters them.'}`); if (T.left > 10) out.push(`${T.left} flowers were left. Buy fewer next time.`); else if (T.left < 3) out.push('All flowers are sold. With more flowers you could earn more.'); if (T.angry > 2) out.push(`${T.angry} customers went away. Fill the empty tables and stand at the counter.`); if (T.order) out.push(`The wedding brought ${M(T.order)}.`); } else if (T.angry > 1) out.push(`${T.angry} customers were angry. ${hire.worker ? 'Help at the gates earlier.' : 'A worker can help them.'}`);
  if (T.stolen > 60 && !hire.insurance && L.hire.includes('insurance')) out.push('Insurance pays half of the stolen money.'); return out.slice(0, 5);
}
export const table = (r, c) => `<table class="pl"><tr><th colspan="2">Money in</th></tr>${r.plus.map(([n, v, i]) => `<tr><td>${c.ico(i)}${n}</td><td class="g">+${M(v)}</td></tr>`).join('') || '<tr><td>Nothing today</td><td>$0</td></tr>'}<tr><th colspan="2">Money out</th></tr>${r.minus.map(([n, v, i]) => `<tr><td>${c.ico(i)}${n}</td><td class="r">−${M(v)}</td></tr>`).join('') || '<tr><td>Nothing</td><td>$0</td></tr>'}<tr class="sum_"><td>${r.profit >= 0 ? 'Profit' : 'Loss'}</td><td class="${r.profit >= 0 ? 'g' : 'r'}">${r.profit >= 0 ? '+' : ''}${M(r.profit)}</td></tr></table>`;
export { M as money };

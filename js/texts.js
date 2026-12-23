// All words of the game that are not in the levels. Simple English, short sentences.
export const THREAT = {
  theft: { name: 'Theft', icon: 'theft', say: 'Somebody may take things from the shop.', hit: 'Things were taken.', none: 'Nobody took anything.', word: ['rare', 'possible', 'likely'] },
  machine: { name: 'Broken machine', icon: 'machine', say: 'The machine may break. No work, no sales.', hit: 'The machine broke.', none: 'The machine works well.' },
  supplier: { name: 'Late supplier', icon: 'supplier', say: 'A supplier brings what the shop sells. The van may be late.', hit: 'The van came too late.', none: 'The van came on time.' },
  storm: { name: 'Storm', icon: 'storm', say: 'Wind and water may damage the shop.', hit: 'The storm damaged the shop.', none: 'The storm passed by.' },
  goose: { name: 'Runaway goose', icon: 'goose', say: 'A goose escaped from the park. It loves shops.', hit: 'The goose made a big mess.', none: 'The goose walked past.' },
  parade: { name: 'Parade', icon: 'parade', say: 'A happy crowd fills the pavement. Customers cannot come in.', hit: 'The crowd blocked the door.', none: 'The parade was short.' }
};
export const SIDE = { left: 'from the left', right: 'from the right', road: 'on the road', inside: 'inside the shop', sky: 'from the sky', door: 'at the door' };
export const CARDTEXT = {
  lamp: 'Light makes theft rarer on its own side.', camera: 'Makes theft rarer. At the door it watches both sides a little.', guard: 'Very strong on one side. Expensive.', service: 'A repair worker checks the machine. It breaks less often.', spare: 'Parts are ready. The repair is fast and cheaper.', newoven: 'A new machine never breaks today. Very expensive.',
  insurance: 'You pay a little now. If something bad happens, the insurance company pays most of it. It does not pay for late vans.', contract: 'A written promise. If the van is late, the supplier pays half.', second: 'A second company can bring goods too. One late van is no problem.', stock: 'Extra goods in the shop. You can sell while you wait.', shutters: 'Metal covers for the windows. Good against storms, helps against theft.', closed: 'Close before the dark. No theft, but you lose evening sales.', crumbs: 'Geese follow crumbs. This trail leads away from the shop.'
};
export const KIND = { Avoid: 'Avoid: do not do the risky thing.', Reduce: 'Reduce: make the chance or the damage smaller.', Share: 'Share: somebody else pays a part.', Accept: 'Accept: do nothing and keep some cash ready.' };
// Name it last: the idea was seen in the level, now it gets its name.
export const IDEAS = {
  1: ['Risk', 'A risk is something bad that may happen. It has a chance and a damage.'], 2: ['Average loss', 'Chance times damage. It shows what a risk costs you on an average day.'], 4: ['Shop-closing risk', 'If the damage could close the shop, protect against it, even when it is rare.'],
  5: ['Reduce', 'You can make the chance smaller or the damage smaller. Compare the prices.'], 6: ['Avoid', 'Sometimes the best answer is not to do the risky thing.'], 7: ['Accept', 'Small troubles may cost less than protection. Keep some cash ready.'], 9: ['Good plan, bad day', 'A good plan can still have a bad day. Judge the plan, not the luck.'], 10: ['Share', 'Insurance costs a little every time and pays when the big day comes.'],
  11: ['One supplier', 'If only one company brings your goods, its problem is your problem.'], 13: ['Extra stock', 'Goods that wait for a bad day. They cost money, so do not keep too much.'], 15: ['The most important thing', 'Protect first what you cannot lose.'], 16: ['Weak point', 'The place with no protection. The next dollar works best there.'], 17: ['Contract', 'A written promise that says who pays when something goes wrong.'], 20: ['Backup plan', 'A second way to do the same work when the first way stops.']
};
export const CASES = {
  bakery: { title: 'The coffee cart', lines: ['Ana sells coffee from a cart. Her machine broke on a Saturday.', 'She lost one day of sales. That was $400.', 'A service visit costs $50. She pays it every spring now.', 'It still broke once more. But only once in three years.'], ask: 'Which machine or tool in your work must never stop?', tip: 'Write its name today. Ask what one service visit costs.' },
  flowers: { title: 'The candle maker', lines: ['Leo makes candles at home. He bought all his wax from one company.', 'In December the wax came two weeks late.', 'He lost his best month. That was $1,800.', 'Now he buys from two companies and keeps one extra box.'], ask: 'What do you buy from only one place?', tip: 'Find one more seller today. You do not need to change now.' }
};
export const CREDITS = `<h3>People, dog and goose</h3><p>Microsoft Rocketbox Avatar Library. MIT License. Copyright (c) 2020 Microsoft. The movements of the dog and the goose were made for this game.</p><h3>Cat and vans</h3><p><a href="https://vinish.dev/free-3d-models/" target="_blank" rel="noopener">3D models by vinish.dev</a>, CC BY 4.0. Changed: fewer polygons, new colors, some parts removed.</p><h3>Buildings, trees, flowers, objects, surfaces and sky</h3><p><a href="https://polyhaven.com" target="_blank" rel="noopener">Poly Haven</a>, CC0.</p><h3>3D display</h3><p>three.js, MIT License. meshoptimizer, MIT License.</p><h3>Font in the numbers and signs</h3><p>Liberation Sans and Liberation Serif, SIL Open Font License.</p><p><a href="licenses.txt" target="_blank">Full license texts</a></p>`;
export const ADVICE = 'This is a game. In real life, ask a professional.';
export const howWords = p => p < 0.25 ? 'rare' : p < 0.5 ? 'possible' : p < 0.75 ? 'likely' : 'very likely';
export const sizeWords = (d, s) => d < s * 0.25 ? 'small' : d < s * 0.6 ? 'medium' : d < s ? 'big' : 'could close the shop';

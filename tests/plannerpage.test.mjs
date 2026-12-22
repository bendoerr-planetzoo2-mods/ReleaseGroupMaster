// The Group Planner page on a planner with a made-up storage: what it shows, and what a click does
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeDocument } from './helpers/dom.mjs';
import { type } from './helpers/herds.mjs';
const M = '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/';
const { createPlanner } = await import(`${M}planner.js`);
const { createPlannerPage } = await import(`${M}plannerpage.js`);

const animals = (prefix, n, o = () => ({})) => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, name: `${prefix.toUpperCase()}${i}`, female: i % 2 === 1,
    genes: { vitality: 0.5, longevity: 0.5, fertility: 0.5, immunity: 0.5 }, out: null, ...o(i) }));
const pair = [{ ...type('pair', 1, 1, 0.2, 0, 0, 0.3), name: 'Mating Pair' }];

async function open(data, { used = 0, reserves = {}, make = async () => ({ ok: true }) } = {}) {
    const document = fakeDocument(), body = document.body;
    let page, t = 0;
    const source = {
        species: async () => ({ species: Object.keys(data).map(id => ({ id, name: id, picture: `img/${id}.png`, reserves: reserves[id] })), slots: { used, total: 100 } }),
        read: async id => { if (data[id] instanceof Error) throw data[id]; return { types: pair, pairs: () => 0.5, ...data[id] }; },
        make,
    };
    const planner = createPlanner(source, { now: () => (t += 0.01), setTimeout: fn => { setImmediate(fn); }, pause: () => 0, changed: w => page && page.changed(w) });
    page = createPlannerPage(planner, { document, body, setTimeout: fn => fn() });
    // The page doesn't wait for the plan; the tests do
    let opened;
    const plan = planner.open;
    planner.open = () => (opened = plan());
    page.show();
    await opened;
    return {
        page, planner, body,
        species: () => body.all('RGM_sp').map(e => e.text()),
        cards: () => body.all('RGM_card').map(e => e.text()),
        cart: () => body.all('RGM_cartCard').map(e => e.text()),
        pick: name => body.all('RGM_sp').find(e => e.text().startsWith(name)).fire('click'),
        card: i => body.all('RGM_card')[i],
        button: text => body.all('BEAST_button').find(b => b.textContent.startsWith(text) && !b.classList.contains('RGM_off')),
        top: () => body.one('RGM_top').text(),
        cartHead: () => body.one('RGM_paneHead').children.slice(0, 2).map(e => e.textContent),
        ticks: () => body.all('RGM_tickFill').map(e => e.classList.contains('RGM_ticked')),
        search(text) { const i = body.one('RGM_searchInput'); i.value = text; i.fire('input'); },
        foot: () => body.one('RGM_foot').textContent,
        tip: e => { e.fire('mouseenter'); const x = body.one('RGM_tip'); return x && x.classList.contains('RGM_tipOn') ? x.textContent : null; },
    };
}

test('all species: each with its groups, and what each group is', async () => {
    const p = await open({ Bear: { animals: animals('b', 4) }, Lion: { animals: animals('l', 2) }, Wolf: { animals: animals('w', 1) } });
    assert.deepEqual(p.species(), ['All species 3 groups 7', 'Bear 2 groups 4', 'Lion 1 group 2', 'Wolf No group 1']);
    assert.deepEqual(p.cards(), ['Mating Pair 50% 20% 50% 30% B0 50 B1 50 50', 'Mating Pair 50% 20% 50% 30% B2 50 B3 50 50', 'Mating Pair 50% 20% 50% 30% L0 50 L1 50 50']);
    assert.deepEqual(p.body.all('RGM_section').map(e => e.text()), ['Bear 2 groups · 4 animals', 'Lion 1 group · 2 animals']);
    assert.equal(p.top(), 'All species 3 groups · 6 animals');
    assert.equal(p.tip(p.body.one('RGM_limit')), 'Longevity 50%, at least 20%');
});

test('the wildlife reserves that suit a species stand on its heading', async () => {
    const p = await open({ Bear: { animals: animals('b', 2) }, Lion: { animals: animals('l', 2) }, Newt: { animals: animals('n', 2) } }, { reserves: { Bear: ['Sweden Reserve', 'Poland Reserve'], Newt: [] } });
    assert.deepEqual(p.body.all('RGM_section').map(e => e.text()), ['Bear 1 group · 2 animals Sweden Reserve · Poland Reserve', 'Lion 1 group · 2 animals', 'Newt 1 group · 2 animals No Wildlife Reserve']);
    assert.equal(p.top(), 'All species 3 groups · 6 animals');
    p.pick('Bear');
    assert.equal(p.top(), 'Bear 1 group · 2 animals Sweden Reserve · Poland Reserve');
    assert.equal(p.tip(p.body.one('RGM_top').children.at(-1)), 'Suitable Wildlife Reserves');
});

test('one species: its own groups, and why animals are left out', async () => {
    const p = await open({ Bear: { animals: animals('b', 7, i => ({ out: i > 4 ? 'tagged Keep' : null })) }, Lion: { animals: animals('l', 2) }, Wolf: new Error('No answer') });
    p.pick('Bear');
    assert.equal(p.cards().length, 2);
    assert.equal(p.body.all('RGM_section').length, 0);
    assert.equal(p.top(), 'Bear 2 groups · 4 animals');
    assert.equal(p.foot(), 'Left out: 2 tagged Keep · 1 fits no group');
    assert.equal(p.body.one('RGM_foot').classList.contains('RGM_off'), false);
    p.pick('Wolf');
    assert.equal(p.body.one('RGM_empty').textContent, 'No answer');
    p.pick('All');
    assert.deepEqual([p.cards().length, p.foot()], [3, '']);
    assert.ok(p.body.one('RGM_foot').classList.contains('RGM_off'), 'no empty line');
});

test('nothing in storage, and a storage that can\'t be read', async () => {
    assert.equal((await open({})).body.one('RGM_empty').textContent, 'No release group can be made');
    const document = fakeDocument();
    let page;
    const planner = createPlanner({ species: async () => { throw new Error('Play online to plan groups'); } }, { now: () => 0, setTimeout() {}, changed: w => page.changed(w) });
    page = createPlannerPage(planner, { document, body: document.body, setTimeout: fn => fn() });
    page.show();
    assert.equal(document.body.one('RGM_empty').textContent, 'Planning');
    await new Promise(r => setTimeout(r, 5));
    assert.equal(document.body.one('RGM_empty').textContent, 'Play online to plan groups');
});

test('the cart: a click in, a click out, a click on its card, Add all, Clear', async () => {
    const p = await open({ Bear: { animals: animals('b', 4) } }, { used: 30 });
    p.card(1).fire('click');
    assert.deepEqual(p.cart(), ['Bear 2 animals Mating Pair']);
    assert.ok(p.card(1).classList.contains('RGM_cardOn') && !p.card(0).classList.contains('RGM_cardOn'));
    assert.deepEqual(p.ticks(), [false, true]);
    assert.deepEqual(p.cartHead(), ['Cart', '1 group · 2 animals']);
    assert.equal(p.button('Form').textContent, 'Form 1 group');
    assert.ok(p.body.all('BEAST_strong').some(e => e.textContent === '31/100'));
    p.card(1).fire('click');
    assert.deepEqual([p.cart(), p.button('Form').classList.contains('BEAST_disabled')], [[], true]);
    p.button('Add all').fire('click');
    assert.equal(p.cart().length, 2);
    assert.ok(p.button('Add all').classList.contains('BEAST_disabled'));
    assert.equal(p.tip(p.body.one('RGM_cartCard')), 'Click to remove');
    p.body.one('RGM_cartCard').fire('click');
    assert.equal(p.cart().length, 1);
    p.button('Clear').fire('click');
    assert.deepEqual([p.cart().length, p.cartHead()], [0, ['Cart', '']]);
});

test('a picked group: its signs and limits are white themselves', async () => {
    const p = await open({ Bear: { animals: animals('b', 4) } });
    const white = i => [...p.card(i).all('BEAST_icon'), ...p.card(i).all('RGM_limit').flatMap(l => l.all('BEAST_strong').concat(l.all('BEAST_faint')))].map(e => e.classList.contains('RGM_lit'));
    assert.equal(white(0).length, 8, '2 limits with a sign and two numbers, 2 animals');
    p.card(0).fire('click');
    assert.deepEqual([new Set(white(0)), new Set(white(1))], [new Set([true]), new Set([false])]);
    p.card(0).fire('click');
    assert.deepEqual(new Set(white(0)), new Set([false]));
});

test('no free slot: said on the species and on the group', async () => {
    const p = await open({ Bear: { animals: animals('b', 4) }, Lion: { animals: animals('l', 2) } }, { used: 99 });
    assert.equal(p.cards().length, 1);
    assert.equal(p.species().filter(x => x.includes('No free slot')).length, 1);
    p.card(0).fire('click');
    p.pick(p.species().find(x => x.includes('No free slot')).split(' ')[0]);
    const line = p.body.one('RGM_cardLine');
    assert.ok(line.classList.contains('RGM_cardOff'));
    assert.equal(p.tip(line), 'No free slots');
    p.card(0).fire('click');
    assert.equal(p.cart().length, 1, 'and a click does nothing');
});

test('the species search: names only, and the groups stay', async () => {
    const p = await open({ Bear: { animals: animals('b', 4) }, Lion: { animals: animals('l', 2) }, Wolf: { animals: animals('w', 1) } });
    p.search(' LI ');
    assert.deepEqual(p.species(), ['Lion 1 group 2']);
    assert.equal(p.cards().length, 3);
    p.pick('Lion');
    assert.deepEqual([p.species(), p.cards().length], [['Lion 1 group 2'], 1], 'a pick keeps the search');
    p.search('tiger');
    assert.deepEqual([p.species(), p.body.one('RGM_empty').textContent], [[], 'No species match']);
    p.body.one('RGM_searchClear').fire('click');
    assert.equal(p.species().length, 4);
});

test('a gene limit in the game\'s colors; the diversity has none', async () => {
    const p = await open({ Bear: { animals: animals('b', 2, i => ({ genes: { vitality: 1, longevity: 0.2 + i / 10, fertility: 1, immunity: 1 } })) } });
    const colors = () => p.card(0).all('RGM_limit').map(l => ['BEAST_good', 'BEAST_warn', 'BEAST_bad'].filter(c => l.one('BEAST_strong').classList.contains(c)));
    assert.deepEqual(colors(), [['BEAST_bad'], []]);
});

test('every slot taken: not one group, and that is why', async () => {
    const p = await open({ Bear: { animals: animals('b', 4) }, Wolf: { animals: animals('w', 1) } }, { used: 100 });
    assert.deepEqual(p.species().slice(1), ['Bear No free slot 4', 'Wolf No group 1']);
    assert.equal(p.body.one('RGM_empty').textContent, 'No free slots');
    assert.ok(p.body.one('RGM_room').all('BEAST_strong')[1].classList.contains('BEAST_bad') && p.body.one('RGM_fill').classList.contains('RGM_fillFull'));
    p.pick('Wolf');
    assert.equal(p.body.one('RGM_empty').textContent, 'No release group can be made');
});

test('Form: each group\'s end is told, and Stop shows while it runs', async () => {
    let let1;
    const gate = new Promise(r => { let1 = r; });
    const p = await open({ Bear: { animals: animals('b', 4) } }, { make: async g => { await gate; return g.animals[0].id === 'b0' ? { ok: true } : { ok: false, why: 'An animal is listed on the Market' }; } });
    p.button('Add all').fire('click');
    p.button('Form').fire('click');
    await new Promise(setImmediate);
    assert.deepEqual(p.cartHead(), ['Forming 1 of 2', '']);
    assert.equal(p.button('Form'), undefined);
    assert.ok(p.button('Stop'));
    assert.deepEqual(p.cart(), ['Bear 2 animals Forming', 'Bear 2 animals Mating Pair']);
    p.body.all('RGM_cartCard')[1].fire('click');
    assert.equal(p.cart().length, 2, 'nothing is taken out while it runs');
    let1();
    await new Promise(r => setTimeout(r, 20));
    assert.deepEqual(p.cart(), ['Bear 2 animals Mating Pair · Formed', 'Bear 2 animals An animal is listed on the Market']);
    assert.equal(p.button('Stop'), undefined);
    assert.equal(p.cards().length, 1, 'the formed group is no longer proposed');
    assert.deepEqual(p.species()[1], 'Bear 1 group 2');
});

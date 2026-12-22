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

async function open(data, { used = 0, make = async () => ({ ok: true }) } = {}) {
    const document = fakeDocument(), body = document.body;
    let page, t = 0;
    const source = {
        species: async () => ({ species: Object.keys(data).map(id => ({ id, name: id, picture: `img/${id}.png` })), slots: { used, total: 100 } }),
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
        cart: () => body.all('RGM_cartRow').map(e => e.text()),
        pick: name => body.all('RGM_sp').find(e => e.text().startsWith(name)).fire('click'),
        card: i => body.all('RGM_card')[i],
        button: text => body.all('BEAST_button').find(b => b.textContent.startsWith(text) && !b.classList.contains('RGM_off')),
        titles: () => body.all('RGM_title').map(e => e.textContent),
        foot: () => body.one('RGM_foot').textContent,
        tip: e => { e.fire('mouseenter'); const x = body.one('RGM_tip'); return x && x.classList.contains('RGM_tipOn') ? x.textContent : null; },
    };
}

test('all species: each with its groups, and what each group is', async () => {
    const p = await open({ Bear: { animals: animals('b', 4) }, Lion: { animals: animals('l', 2) }, Wolf: { animals: animals('w', 1) } });
    assert.deepEqual(p.species(), ['All species 3 groups 7', 'Bear 2 groups 4', 'Lion 1 group 2', 'Wolf No group 1']);
    assert.deepEqual(p.cards(), ['Mating Pair 50% 20% 50% 30% B0 50 B1 50 50', 'Mating Pair 50% 20% 50% 30% B2 50 B3 50 50', 'Mating Pair 50% 20% 50% 30% L0 50 L1 50 50']);
    assert.deepEqual(p.body.all('RGM_section').map(e => e.text()), ['Bear 2 groups · 4 animals', 'Lion 1 group · 2 animals']);
    assert.equal(p.titles()[0], '3 Release Groups · 6 animals');
    assert.equal(p.tip(p.body.one('RGM_limit')), 'Longevity 50%, at least 20%');
});

test('one species: its own groups, and why animals are left out', async () => {
    const p = await open({ Bear: { animals: animals('b', 7, i => ({ out: i > 4 ? 'tagged Keep' : null })) }, Lion: { animals: animals('l', 2) }, Wolf: new Error('No answer') });
    p.pick('Bear');
    assert.equal(p.cards().length, 2);
    assert.equal(p.body.all('RGM_section').length, 0);
    assert.equal(p.foot(), 'Left out: 2 tagged Keep · 1 fits no group');
    p.pick('Wolf');
    assert.equal(p.body.one('RGM_empty').textContent, 'No answer');
    p.pick('All');
    assert.deepEqual([p.cards().length, p.foot()], [3, '']);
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

test('the cart: a click in, a click out, its x, Add all, Clear', async () => {
    const p = await open({ Bear: { animals: animals('b', 4) } }, { used: 30 });
    p.card(1).fire('click');
    assert.deepEqual(p.cart(), ['Bear Mating Pair · 2 animals']);
    assert.ok(p.card(1).classList.contains('RGM_cardOn') && !p.card(0).classList.contains('RGM_cardOn'));
    assert.equal(p.button('Form').textContent, 'Form 1 group');
    assert.ok(p.body.all('BEAST_strong').some(e => e.textContent === '31 / 100'));
    p.card(1).fire('click');
    assert.deepEqual([p.cart(), p.button('Form').classList.contains('BEAST_disabled')], [[], true]);
    p.button('Add all').fire('click');
    assert.equal(p.cart().length, 2);
    assert.ok(p.button('Add all').classList.contains('BEAST_disabled'));
    p.body.one('RGM_remove').fire('click');
    assert.equal(p.cart().length, 1);
    p.button('Clear').fire('click');
    assert.deepEqual([p.cart().length, p.titles()[1]], [0, '0 groups']);
});

test('a picked group: its signs and limits are white themselves', async () => {
    const p = await open({ Bear: { animals: animals('b', 4) } });
    const white = i => [...p.card(i).all('BEAST_icon'), ...p.card(i).all('BEAST_faint')].map(e => e.classList.contains('RGM_lit'));
    assert.equal(white(0).length, 7, 'the tick, 2 limits with a sign and a number, 2 animals');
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
    assert.ok(p.card(0).classList.contains('RGM_cardOff'));
    assert.equal(p.tip(p.card(0)), 'No free slots');
    p.card(0).fire('click');
    assert.equal(p.cart().length, 1, 'and a click does nothing');
});

test('every slot taken: not one group, and that is why', async () => {
    const p = await open({ Bear: { animals: animals('b', 4) }, Wolf: { animals: animals('w', 1) } }, { used: 100 });
    assert.deepEqual(p.species().slice(1), ['Bear No free slot 4', 'Wolf No group 1']);
    assert.equal(p.body.one('RGM_empty').textContent, 'No free slots');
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
    assert.equal(p.titles()[1], 'Forming 1 of 2');
    assert.equal(p.button('Form'), undefined);
    assert.ok(p.button('Stop'));
    assert.deepEqual(p.cart(), ['Bear Forming', 'Bear Mating Pair · 2 animals']);
    assert.equal(p.body.one('RGM_remove'), null, 'nothing is taken out while it runs');
    let1();
    await new Promise(r => setTimeout(r, 20));
    assert.deepEqual(p.cart(), ['Bear Mating Pair · Formed', 'Bear An animal is listed on the Market']);
    assert.equal(p.button('Stop'), undefined);
    assert.equal(p.cards().length, 1, 'the formed group is no longer proposed');
    assert.deepEqual(p.species()[1], 'Bear 1 group 2');
});

// The planner: species read and planned one after another, the cart, the slots, and the groups made
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES, herd, random, type } from './helpers/herds.mjs';
const { FULL, TAKEN, createPlanner } = await import('../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/planner.js');
const { createProblem } = await import('../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/model.js');
const { PRICES } = await import('../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/slots.js');

const named = (t, name) => ({ ...t, name });
const pair = [named(type('pair', 1, 1), 'Pair')];
// n animals, males and females in turn; low genes first
const animals = (prefix, n, o = () => ({})) => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, name: `N${String(i).padStart(2, '0')}`, female: i % 2 === 1, stage: 'adult',
    genes: { vitality: 0.5, longevity: i / 100, fertility: 0.5, immunity: 0.5 }, out: null, ...o(i) }));

function setUp(data, { slots = { used: 0, total: 100 }, make = async () => ({ ok: true }) } = {}) {
    const log = [], waits = [];
    let t = 0;
    const source = {
        species: async () => ({ species: Object.keys(data).map(id => ({ id, name: id })), slots }),
        read: async id => {
            log.push(id);
            if (data[id] instanceof Error) throw data[id];
            return { pairs: () => 1, types: pair, ...data[id] };
        },
        make: async g => { log.push(`make ${g.species} ${g.animals.map(a => a.id).join('+')}`); return make(g); },
    };
    const env = { now: () => (t += 0.01), setTimeout: (fn, ms) => { waits.push(ms); setImmediate(fn); }, pause: () => 1.5, changed: w => log.push(w) };
    return { p: createPlanner(source, env), log, waits, reads: () => log.filter(x => data[x]) };
}
async function until(yes) {
    for (let i = 0; i < 1000 && !yes(); i++) await new Promise(setImmediate);
    assert.ok(yes());
}
const ids = groups => groups.map(g => g.animals.map(a => a.id).join('+'));

test('every species is read once and planned, by name; the one looked at comes first', async () => {
    const { p, reads } = setUp({ Zebra: { animals: animals('z', 4) }, Bear: { animals: animals('b', 2) }, Lion: { animals: animals('l', 3) } });
    p.look('Lion');
    await p.open();
    assert.deepEqual(reads(), ['Lion', 'Bear', 'Zebra']);
    assert.deepEqual(p.species().map(s => [s.id, s.status, s.own.length, s.animals, s.spare]), [['Bear', 'ready', 1, 2, 0], ['Lion', 'ready', 1, 3, 1], ['Zebra', 'ready', 2, 4, 0]]);
    assert.equal(p.proposed().length, 4);
    assert.deepEqual(ids(p.proposed('Lion')), ['l0+l1'], 'the lowest genes go');
});

test('a group shows its type, its animals by sex, and its means', async () => {
    const { p } = setUp({ Bear: { animals: animals('b', 2), pairs: () => 0.4 } });
    await p.open();
    const [g] = p.proposed();
    assert.deepEqual([g.type.name, g.animals.map(a => a.female), g.means.longevity, g.means.diversity, g.score], ['Pair', [false, true], 0.005, 0.4, 38]);
});

test('animals that can\'t go are left out and counted by why, and pair values stay with their animals', async () => {
    const list = animals('b', 7, i => ({ out: i < 2 ? 'Tagged Keep' : i === 2 ? 'Animal is pregnant' : i === 6 ? 'listed' : null, away: i === 6 }));
    const asked = new Set();
    const { p } = setUp({ Bear: { animals: list, types: [named(type('pair', 1, 1, 0, 0, 0, 0.5), 'Pair')], pairs: (a, b) => { asked.add(a).add(b); return (a === 4 && b === 3) || (a === 3 && b === 4) ? 1 : 0; } } });
    await p.open();
    assert.deepEqual([...p.species()[0].out], [['Tagged Keep', 2], ['Animal is pregnant', 1], ['listed', 1]]);
    assert.equal(p.species()[0].animals, 6, 'one that isn\'t in storage now isn\'t counted there');
    assert.deepEqual(ids(p.proposed()), ['b4+b3']);
    assert.ok([0, 1, 2].every(i => !asked.has(i)), 'nothing is asked about the ones left out');
    assert.equal(p.species()[0].spare, 1);
});

test('a species that can\'t be read says why, and the others go on', async () => {
    const { p } = setUp({ Bear: new Error('No answer from the game'), Lion: { animals: animals('l', 2) } });
    await p.open();
    assert.deepEqual(p.species().map(s => [s.status, s.why]), [['failed', 'No answer from the game'], ['ready', undefined]]);
    const none = createPlanner({ species: async () => { throw new Error('Not online'); } }, { changed() {}, now: () => 0, setTimeout() {} });
    await none.open();
    assert.deepEqual(none.state(), { status: 'failed', why: 'Not online' });
});

test('the cart: in and out, never more than the free slots', async () => {
    const { p } = setUp({ Bear: { animals: animals('b', 8) } }, { slots: { used: 97, total: 100 } });
    await p.open();
    assert.equal(p.free(), 3);
    const g = p.proposed();
    assert.equal(g.length, 3, 'no more is proposed than there are slots');
    p.toggle(g[0]);
    assert.deepEqual([p.inCart(g[0]), p.cart().length], [true, 1]);
    p.toggle(g[0]);
    assert.equal(p.cart().length, 0);
    p.addAll(g);
    assert.equal(p.cart().length, 3);
    assert.equal(p.blocked({ animals: [{ id: 'x' }], key: 'x' }), FULL);
    p.clear();
    assert.equal(p.cart().length, 0);
});

const sum = groups => groups.reduce((n, g) => n + g.animals.length, 0);
const alone = [named(type('one', 1, 0), 'One'), named(type('girl', 0, 1), 'Girl')];

test('one species with fewer slots than groups: its own list is planned for the slots too', async () => {
    const free = async (n, types, slots) => {
        const { p, waits } = setUp({ Bear: { animals: animals('b', n), types } }, { slots: { used: 100 - slots, total: 100 } });
        await p.open();
        assert.deepEqual(ids(p.proposed('Bear')).sort(), ids(p.proposed()).sort(), 'the same as on All species');
        assert.ok(p.proposed('Bear').length <= slots);
        return { sent: sum(p.proposed('Bear')), slices: waits.length, s: p.species()[0] };
    };
    const pairs = [...alone, ...pair], four = [...alone, named(type('four', 2, 2), 'Four')];
    const two = await free(6, pairs, 2);
    assert.equal(two.sent, 4, 'two pairs, not two alone');
    assert.equal(two.slices, 1 + PRICES.length, 'planned once at each price, for both lists');
    assert.equal((await free(4, four, 1)).sent, 4, 'the four together, not one alone');
    assert.equal((await free(16, pairs, 5)).sent, 10);
    const { sent, s } = await free(7, pairs, 3);
    assert.deepEqual([sent, s.spare, s.cut], [6, 0, true], 'what is left has no slot; it isn\'t called unfit');
    // Every group has a slot, or there is none at all: nothing more to plan
    for (const slots of [100, 6, 0]) assert.equal((await free(6, alone, slots)).slices, 1);
});

test('closed while one species is planned for the slots, and opened again: planned anew', async () => {
    const { p, waits } = setUp({ Bear: { animals: animals('b', 6), types: [...alone, ...pair] } }, { slots: { used: 98, total: 100 } });
    p.open();
    await until(() => waits.length >= 5);
    p.close();
    for (let i = 0; i < 20; i++) await new Promise(setImmediate);
    assert.equal(waits.length, 5, 'the old work stops');
    await p.open();
    assert.deepEqual(ids(p.proposed('Bear')), ['b0+b1', 'b2+b3']);
});

// The most animals that at most `slots` groups can release, by trying them all
function most(p, slots) {
    const sets = [];
    for (let set = 1; set < 2 ** p.n; set++) {
        const who = p.animals.map((_, i) => i).filter(i => set & (1 << i)), females = who.filter(i => p.animals[i].female).length;
        if (p.types.some(t => t.females === females && t.males === who.length - females && p.short(t, who) === 0)) sets.push([set, who.length]);
    }
    let best = new Int8Array(2 ** p.n);
    for (let k = 0; k < slots; k++) {
        const next = Int8Array.from(best);
        for (const [set, size] of sets) for (let all = set; all < next.length; all = (all + 1) | set) next[all] = Math.max(next[all], best[all ^ set] + size);
        best = next;
    }
    return best[best.length - 1];
}
test('one species with few slots: as many animals as any groups could release', async () => {
    let short = 0, cut = 0;
    for (const [i, [name, types]] of Object.entries(SPECIES).entries()) {
        for (const slots of [1, 2, 3]) {
            const h = herd(11, random(70 + i), { quality: 0.65 });
            const list = h.animals.map((a, k) => ({ ...a, id: `${k}`, name: `A${k}`, out: null }));
            const { p } = setUp({ [name]: { animals: list, types: types.map(t => named(t, t.id)), pairs: h.pairs } }, { slots: { used: 100 - slots, total: 100 } });
            await p.open();
            const best = most(createProblem({ animals: list, types, pairs: h.pairs }), slots), got = sum(p.proposed(name));
            assert.ok(got <= best, `${name}, ${slots} slots: ${got} of ${best}`);
            short += best - got;
            cut += p.species()[0].cut ? 1 : 0;
        }
    }
    assert.ok(cut >= 10, `${cut} of 30 had too few slots`);
    assert.equal(short, 0);
});

test('fewer slots than groups: all species share them so the most animals go; one species has its own plan', async () => {
    const one = [named(type('one', 1, 0), 'One'), named(type('girl', 0, 1), 'Girl')], four = [named(type('four', 2, 2), 'Four')];
    const { p } = setUp({ Bear: { animals: animals('b', 6), types: one }, Lion: { animals: animals('l', 8), types: four } }, { slots: { used: 0, total: 3 } });
    await p.open();
    assert.deepEqual(p.proposed().map(g => g.animals.length).sort(), [1, 4, 4]);
    assert.equal(p.proposed('Bear').length, 3, 'as many of its own as there are slots');
    p.addAll(p.proposed('Lion'));
    const bears = p.proposed('Bear');
    p.toggle(bears[0]);
    assert.equal(p.blocked(bears[1]), FULL);
});

test('formed while other species are planned: its animals aren\'t offered again when the slots are shared', async () => {
    // Once while Lion is read, once while Lion is planned for the shared slots
    for (const now of [bear => bear.status === 'ready', bear => bear.priced]) {
        const { p } = setUp({ Bear: { animals: animals('b', 8) }, Lion: { animals: animals('l', 8) } }, { slots: { used: 95, total: 100 } });
        const open = p.open();
        await until(() => p.species().length && now(p.species()[0]));
        assert.ok(!p.species()[0].shared, 'not shared yet');
        p.toggle(p.proposed('Bear')[0]);
        await Promise.all([p.make(), open]);
        assert.deepEqual(p.results().map(r => r.group.animals.map(a => a.id).join('+')), ['b0+b1']);
        assert.ok(p.species().every(s => s.shared), 'the slots were shared');
        assert.deepEqual([p.free(), p.proposed().length, ids(p.proposed()).includes('b0+b1')], [4, 4, false]);
    }
});

test('an animal can\'t be in the cart twice, by way of two plans', async () => {
    const { p } = setUp({ Bear: { animals: animals('b', 4) } });
    await p.open();
    const g = p.proposed()[0];
    p.toggle(g);
    const other = { key: 'other', animals: [g.animals[0], { id: 'new' }] };
    assert.equal(p.blocked(other), TAKEN);
    p.toggle(other);
    assert.equal(p.cart().length, 1);
});

test('making: one after another with the pause, made groups leave, one that fails says why', async () => {
    const { p, log, waits } = setUp({ Bear: { animals: animals('b', 6) } }, { slots: { used: 10, total: 100 }, make: async g => (g.animals[0].id === 'b2' ? { ok: false, why: 'An animal is listed on the Market' } : { ok: true }) });
    await p.open();
    p.addAll(p.proposed());
    waits.length = 0;
    const run = p.make();
    assert.equal(p.making().total, 3);
    p.toggle(p.proposed()[0]);
    p.clear();
    assert.equal(p.cart().length, 3, 'the cart stands while groups are made');
    await run;
    assert.deepEqual(log.filter(x => x.startsWith('make')), ['make Bear b0+b1', 'make Bear b2+b3', 'make Bear b4+b5']);
    assert.deepEqual(waits, [1500, 1500], 'no pause after the last');
    assert.deepEqual(p.results().map(r => [r.ok, r.why]), [[true, null], [false, 'An animal is listed on the Market'], [true, null]]);
    assert.deepEqual([p.cart().length, p.making(), p.slots().used, p.species()[0].animals], [0, null, 12, 2]);
    assert.deepEqual(ids(p.proposed()), ['b2+b3'], 'the one that failed is still proposed');
});

test('making: a call that throws counts as failed; Stop ends after the group in hand', async () => {
    const { p, log } = setUp({ Bear: { animals: animals('b', 6) } }, { make: async () => { p.stop(); throw new Error('Gone'); } });
    await p.open();
    p.addAll(p.proposed());
    await p.make();
    assert.equal(log.filter(x => x.startsWith('make')).length, 1);
    assert.deepEqual(p.results().map(r => r.why), ['Gone']);
    assert.equal(p.cart().length, 2, 'the rest stay in the cart');
    assert.equal(p.making(), null);
});

test('closed and opened again: old work stops, and everything is read anew', async () => {
    const { p, reads } = setUp({ Bear: { animals: animals('b', 2) }, Lion: { animals: animals('l', 2) } });
    const first = p.open();
    p.close();
    await first;
    assert.deepEqual(reads(), []);
    await p.open();
    p.addAll(p.proposed());
    await p.open();
    assert.deepEqual([reads().length, p.cart().length], [4, 0]);
});

test('closed and opened again while a group is made: read only after it, and its result is told', async () => {
    let done;
    const stored = animals('b', 4);
    const data = { Bear: { animals: stored } }, slots = { used: 98, total: 100 };
    const { p, log, reads } = setUp(data, { slots, make: () => new Promise(r => { done = r; }) });
    await p.open();
    p.addAll(p.proposed());
    const run = p.make();
    await new Promise(setImmediate);
    p.close();
    const again = p.open();
    await new Promise(setImmediate);
    assert.deepEqual([reads().length, p.state().status, p.cart().length], [1, 'loading', 0], 'nothing is read yet');
    // The game finishes it: its animals leave the storage and a slot goes
    stored.splice(0, 2);
    slots.used = 99;
    done({ ok: true });
    await Promise.all([run, again]);
    assert.deepEqual([ids(p.proposed()), p.slots().free, p.making()], [['b2+b3'], 1, null]);
    assert.deepEqual(p.results().map(r => [r.group.animals[0].id, r.ok]), [['b0', true]]);
    assert.equal(log.filter(x => x.startsWith('make')).length, 1, 'the rest of the old cart isn\'t made');
});

test('the game still lists a made group\'s animals: they aren\'t offered again', async () => {
    let done;
    const { p } = setUp({ Bear: { animals: animals('b', 6) } }, { make: () => new Promise(r => { done = r; }) });
    await p.open();
    p.toggle(p.proposed()[0]);
    const run = p.make();
    await new Promise(setImmediate);
    done({ ok: true });
    await run;
    await p.open();
    assert.deepEqual([ids(p.proposed()), p.species()[0].animals], [['b2+b3', 'b4+b5'], 4], 'made, then opened again');
    p.toggle(p.proposed()[0]);
    const late = p.make();
    await new Promise(setImmediate);
    const again = p.open();
    done({ ok: true });
    await Promise.all([late, again]);
    assert.deepEqual([ids(p.proposed()), p.species()[0].animals], [['b4+b5'], 2], 'opened again while it was made');
});

test('no answer from the game: the group isn\'t offered again, and its slot counts', async () => {
    const { p } = setUp({ Bear: { animals: animals('b', 4) } }, { slots: { used: 10, total: 100 }, make: async () => ({ ok: false, unsure: true, why: 'No answer from the game' }) });
    await p.open();
    p.toggle(p.proposed()[0]);
    await p.make();
    assert.deepEqual([ids(p.proposed()), p.slots().used, p.results().map(r => [r.ok, r.why])], [['b2+b3'], 11, [[false, 'No answer from the game']]]);
});

test('a whole storage: every plan keeps its limits', async () => {
    const data = Object.fromEntries(Object.entries(SPECIES).map(([name, types], i) => {
        const h = herd(20, random(40 + i), { quality: 0.6 });
        return [name, { animals: h.animals.map((a, k) => ({ ...a, id: `${name}${k}`, name: `A${k}`, out: k % 7 === 0 ? 'Tagged Keep' : null })), types: types.map(t => named(t, t.id)), pairs: h.pairs }];
    }));
    const { p } = setUp(data);
    await p.open();
    const seen = new Set();
    for (const g of p.proposed()) {
        assert.deepEqual([g.animals.filter(a => !a.female).length, g.animals.filter(a => a.female).length], [g.type.males, g.type.females]);
        for (const limit of ['longevity', 'fertility', 'immunity']) assert.ok(g.means[limit] >= g.type[limit] - 1e-6);
        assert.ok(g.animals.length === 1 || g.means.diversity >= g.type.diversity - 1e-6);
        for (const a of g.animals) { assert.ok(!a.out && !seen.has(a.id)); seen.add(a.id); }
    }
    assert.ok(p.proposed().length > 20);
});

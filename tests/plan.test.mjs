// The plan: the score, the limits, the bound, the exact plan, matching, the search and the slots
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES, herd, random, type } from './helpers/herds.mjs';
const M = '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/';
const { geneScore, shownScore } = await import(`${M}score.js`);
const { ANIMAL, animalsIn, createProblem, sizeOf } = await import(`${M}model.js`);
const { createBound } = await import(`${M}bound.js`);
const { exact } = await import(`${M}exact.js`);
const { matchable, matching, mostPairs } = await import(`${M}matching.js`);

const animal = (female, longevity = 0.5, fertility = 0.5, immunity = 0.5, vitality = 0.5) => ({ female, genes: { vitality, longevity, fertility, immunity } });
const close = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} and ${b}`);
const everyone = p => p.males.concat(p.females);

// Every plan there is, one by one: only for a handful of animals
function bruteForce(p) {
    const n = p.n;
    const groups = [];
    for (let set = 1; set < 2 ** n; set++) {
        const members = Array.from({ length: n }, (_, i) => i).filter(i => set & (1 << i));
        for (const t of p.types) if (sizeOf(t) === members.length && !p.wrong([{ type: t, members }])) { groups.push({ set, worth: p.worth(members) }); break; }
    }
    const best = from => set => {
        let top = 0;
        for (let i = from; i < groups.length; i++) if (!(groups[i].set & set)) top = Math.max(top, groups[i].worth + best(i + 1)(set | groups[i].set));
        return top;
    };
    return best(0)(0);
}

test('the gene score: the mean of the four genes, or of an exhibit animal\'s two', () => {
    const a = animal(false, 0.2, 0.4, 0.6, 1);
    close(geneScore(a), 0.55, 'four genes');
    close(geneScore({ ...a, exhibit: true }), 0.3, 'an exhibit animal');
    assert.deepEqual([shownScore(a), shownScore({ genes: {} }), geneScore({ genes: { vitality: 7 } })], [55, null, null]);
});

test('a limit holds for each animal, at its number and not just under it', () => {
    for (const [gene, place] of [['longevity', 1], ['fertility', 2], ['immunity', 3]]) {
        const at = v => animal(false, ...[1, 2, 3].map(k => (k === place ? v : 0)));
        const limit = { ...type('t', 2, 0), [gene]: 0.25 };
        const p = createProblem({ animals: [at(1), at(Math.fround(0.25)), at(Math.fround(2.99 / 12)), at(Math.fround(4 / 12))], types: [limit] });
        assert.equal(p.short(limit, [1, 3]), 0, `${gene}: exactly 25%, and over`);
        assert.ok(p.short(limit, [0, 2]) > 0, `${gene}: a high one doesn't make up for one just under`);
        assert.deepEqual(p.males, [2, 1, 3, 0].filter(i => i !== 2), 'an animal that no type takes is left out');
        assert.equal(p.fits(type('girls', 0, 1), 0), false, 'nor does a type take the other sex');
    }
});

test('diversity: the mean of the pairs; one animal alone always has enough', () => {
    const d = [[1, 0.2, 0.4], [0.2, 1, 0.6], [0.4, 0.6, 1]];
    const p = createProblem({ animals: [animal(false), animal(false), animal(false)], types: [], pairs: (a, b) => d[a][b] });
    const t = v => type('t', 3, 0, 0, 0, 0, v);
    assert.equal(p.short(t(0.4), [0, 1, 2]), 0);
    assert.ok(p.short(t(0.41), [0, 1, 2]) > 0);
    assert.equal(p.short(type('one', 1, 0, 0, 0, 0, 0.9), [0]), 0);
    let asked = 0;
    createProblem({ animals: [animal(false), animal(false)], types: [], pairs: () => { asked += 1; return 1; } }).short(type('t', 2, 0, 0.1), [0, 1]);
    assert.equal(asked, 0, 'a type without the limit needs no pair values');
});

test('two animals: their one pair has to meet the diversity limit', () => {
    const pair = type('pair', 1, 1, 0, 0, 0, 0.45);
    const at = d => createProblem({ animals: [animal(false), animal(true)], types: [pair], pairs: () => d });
    assert.ok(at(0.3).short(pair, [0, 1]) > 0);
    assert.equal(at(0.45).short(pair, [0, 1]), 0);
});

test('a type for no animals is left out: the bound still ends', () => {
    const p = createProblem({ animals: [animal(false), animal(true)], types: [type('nobody', 0, 0), type('t', 1, 0)] });
    assert.deepEqual([p.types.length, animalsIn(createBound(p).worth)], [1, 1]);
});

test('one more animal beats any gene saving', () => {
    const p = createProblem({ animals: Array.from({ length: 250 }, () => animal(false, 1, 1, 1, 1)).concat(animal(false, 0, 0, 0, 0)), types: [type('t', 1, 0)] });
    assert.ok(p.planWorth(Array.from({ length: 250 }, (_, i) => ({ members: [i] }))) > p.planWorth(Array.from({ length: 249 }, (_, i) => ({ members: [i] }))));
    assert.ok(p.worth([250]) > p.worth([0]), 'and of as many animals, the lower genes');
    assert.equal(animalsIn(p.planWorth([{ members: [0, 1, 2] }])), 3);
    assert.equal(ANIMAL > 250, true);
});

test('wrong() sees a wrong sex, a limit missed and an animal used twice', () => {
    const t = type('t', 1, 1, 0.4);
    const p = createProblem({ animals: [animal(false), animal(true), animal(true, 0), animal(false)], types: [t] });
    const say = (...sets) => p.wrong(sets.map(members => ({ type: t, members })));
    assert.deepEqual([say([0, 1]), say([1, 2]), say([0, 2]), say([0, 1], [3, 1])], [null, 'the wrong sexes', 'a limit missed', 'an animal twice']);
});

test('the exact plan is the best of all plans, counted out one by one', () => {
    let seen = 0;
    for (const [name, types] of Object.entries(SPECIES)) {
        for (let k = 0; k < 8; k++) {
            const R = random(100 + k), h = herd(name === 'pack' ? 9 : 8, R, { quality: [0.35, 0.5][k % 2] });
            const p = createProblem({ ...h, types, price: k % 4 === 3 ? 1.5 : 0 }), e = exact(p, everyone(p));
            close(e.worth, bruteForce(p), `${name} ${k}`);
            assert.equal(p.wrong(e.groups), null);
            close(e.worth, p.planWorth(e.groups), 'its worth is its groups\'');
            if (e.groups.length) seen += 1;
        }
    }
    assert.ok(seen > 40, `${seen} herds had a plan`);
});

test('no plan beats the bound, and herds with no limits reach it', () => {
    for (const [name, types] of Object.entries(SPECIES)) {
        for (let k = 0; k < 12; k++) {
            const h = herd(6 + k % 6, random(200 + k), { quality: [0.3, 0.45, 0.6][k % 3], females: [0.5, 0.3, 0.8][k % 3] });
            const p = createProblem({ ...h, types, price: k % 5 === 4 ? 1.01 : 0 }), b = createBound(p), e = exact(p, everyone(p));
            assert.ok(e.worth <= b.worth + 1e-6, `${name} ${k}: ${e.worth} over ${b.worth}`);
            if (name === 'free') close(e.worth, b.worth, 'no limits');
        }
    }
});

test('the bound leaves out what the genes can\'t reach', () => {
    const t = type('t', 2, 0, 0.5);
    const p = createProblem({ animals: [animal(false, 0.6), animal(false, 0.5), animal(false, 0), animal(false, 0)], types: [t] });
    assert.equal(animalsIn(createBound(p).worth), 2, 'only two animals reach the limit');
});

test('the bound leaves enough animals for each type', () => {
    // Four animals, and groups of 1, 1 and 2 to use them all; but only one animal is good enough for
    // either of the single ones
    const types = [type('a', 1, 0, 0.5), type('b', 1, 0, 0, 0.5), type('c', 2, 0, 0, 0, 0.5)];
    const other = animal(false, 0, 0, 0.6);
    const p = createProblem({ animals: [animal(false, 0.6, 0.6, 0), other, other, other], types }), b = createBound(p);
    assert.equal(animalsIn(b.worth), 3);
    assert.ok(b.mixes(20).every(c => c[0] + c[1] <= 1), 'no mix asks for that animal twice');
});

test('the bound counts only the pairs that can be made', () => {
    const p = createProblem({ animals: [animal(false), animal(false), animal(true), animal(true)], types: [type('pair', 1, 1, 0, 0, 0, 0.45)], pairs: (a, b) => (a + b === 2 ? 0.5 : 0.1) });
    close(createBound(p).worth, exact(p, everyone(p)).worth, 'only the first male and the first female fit');
    assert.equal(animalsIn(createBound(p).worth), 2);
});

test('the bound allows the easiest way to use the same animals', () => {
    for (const types of [[type('two', 2, 0, 0.5), type('one', 1, 0)], [type('one', 1, 0), type('two', 2, 0, 0.5)]]) {
        const p = createProblem({ animals: [animal(false, 0.1), animal(false, 0.1)], types });
        assert.equal(animalsIn(createBound(p).worth), 2, 'two singles, though the pair is out of reach');
    }
});

test('a type for one animal counts only those that meet its limits', () => {
    const p = createProblem({ animals: [animal(false, 0.6), animal(false, 0.4), animal(true, 0.9)], types: [type('one', 1, 0, 0.5)] });
    assert.equal(animalsIn(createBound(p).worth), 1);
});

test('the mixes come best first, and each fits the herd', () => {
    const p = createProblem({ ...herd(30, random(5)), types: SPECIES.pride });
    const mixes = createBound(p).mixes(20);
    assert.ok(mixes.length > 1 && mixes.length <= 20, `${mixes.length} mixes`);
    const used = mixes.map(c => c.reduce((s, n, k) => [s[0] + n * p.types[k].males, s[1] + n * p.types[k].females], [0, 0]));
    assert.ok(used.every(([m, f]) => m <= p.males.length && f <= p.females.length));
    assert.ok(used.every(([m, f], i) => !i || m + f <= used[i - 1][0] + used[i - 1][1]));
});

test('a big herd\'s bound is quick', () => {
    const p = createProblem({ ...herd(250, random(9)), types: SPECIES.pride });
    const start = performance.now();
    createBound(p).mixes(40);
    assert.ok(performance.now() - start < 1000);
});

test('matching gives the exact plan for singles and pairs', () => {
    assert.deepEqual(Object.keys(SPECIES).filter(s => matchable(SPECIES[s])), ['single', 'pairs', 'pairOnly']);
    for (const name of ['single', 'pairs', 'pairOnly']) {
        for (let k = 0; k < 40; k++) {
            const p = createProblem({ ...herd(4 + k % 9, random(300 + k), { quality: [0.3, 0.5][k % 2], females: [0.5, 0.2, 0.9][k % 3] }), types: SPECIES[name], price: k % 4 === 3 ? 1.5 : 0 });
            const g = matching(p);
            assert.equal(p.wrong(g), null);
            close(p.planWorth(g), exact(p, everyone(p)).worth, `${name} ${k}`);
        }
    }
    assert.deepEqual(matching(createProblem({ animals: [], types: SPECIES.pairs })), []);
});

test('the most pairs at once', () => {
    // a goes with x and y, b only with x
    const ok = [[0, 2], [0, 3], [1, 2]];
    const pair = type('pair', 1, 1, 0, 0, 0, 0.5);
    const p = createProblem({ animals: [animal(false), animal(false), animal(true), animal(true)], types: [pair], pairs: (a, b) => (ok.some(([m, f]) => (m === a && f === b) || (m === b && f === a)) ? 1 : 0) });
    assert.equal(mostPairs(p, pair), 2);
});

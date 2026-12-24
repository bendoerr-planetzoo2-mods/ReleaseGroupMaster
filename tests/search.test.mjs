// The search, the slices it runs in, and the slots: each against the exact answer
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES, herd, random, type } from './helpers/herds.mjs';
const M = '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/';
const { animalsIn, createProblem } = await import(`${M}model.js`);
const { createBound } = await import(`${M}bound.js`);
const { exact } = await import(`${M}exact.js`);
const { matching } = await import(`${M}matching.js`);
const { fill, search } = await import(`${M}search.js`);
const { SMALL, planInSlices, planNow, planSteps, randomOf } = await import(`${M}plan.js`);
const { PRICES, fewer, share } = await import(`${M}slots.js`);

const close = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} and ${b}`);
const everyone = p => p.males.concat(p.females);
const steps = (p, n, seed = 1) => {
    const s = search(p, random(seed));
    let r, last = 0;
    for (let i = 0; i < n; i++) {
        r = s.next();
        assert.ok(r.value.worth >= last - 1e-6, 'never worse than the step before');
        last = r.value.worth;
        assert.equal(p.wrong(r.value.groups), null, 'a plan at every step');
        assert.ok(r.value.groups.every(g => p.worth(g.members) > 0), 'no group the plan is better without');
        close(r.value.worth, p.planWorth(r.value.groups), 'its worth');
        if (r.done) break;
    }
    return r;
};

test('the search finds the exact plan of small herds', () => {
    let proven = 0, n = 0;
    for (const [name, types] of Object.entries(SPECIES)) {
        for (let k = 0; k < 6; k++) {
            const p = createProblem({ ...herd(11 + k % 4, random(400 + k), { quality: [0.3, 0.45, 0.6][k % 3], founders: [4, 12][k % 2] }), types, price: k === 5 ? 1.01 : 0 });
            const r = steps(p, 400);
            close(r.value.worth, exact(p, everyone(p)).worth, `${name} ${k}`);
            n += 1;
            if (r.done) proven += 1;
        }
    }
    assert.ok(proven > n / 4, `${proven} of ${n} proven`);
});

test('bigger herds of singles and pairs: the search reaches what matching proves', () => {
    for (let k = 0; k < 4; k++) {
        const p = createProblem({ ...herd(30, random(500 + k), { quality: 0.45 }), types: SPECIES.pairs });
        const best = p.planWorth(matching(p));
        assert.equal(animalsIn(steps(p, 1500).value.worth), animalsIn(best));
        assert.ok(createBound(p).worth >= best - 1e-6);
    }
});

test('big groups: 40 animals in packs of 8', () => {
    const p = createProblem({ ...herd(40, random(7), { quality: 0.6 }), types: SPECIES.pack });
    const r = steps(p, 600);
    assert.ok(animalsIn(r.value.worth) >= animalsIn(createBound(p).worth) - 8, `${animalsIn(r.value.worth)} of ${animalsIn(createBound(p).worth)}`);
});

test('the choosiest type gets its animals first, also when they have the lowest scores', () => {
    const animals = [0, 0, 0.4, 0.4].map(fertility => ({ female: true, genes: { vitality: fertility ? 0 : 1, longevity: 0, fertility, immunity: 0 } }));
    const p = createProblem({ animals, types: [type('any', 0, 2), type('choosy', 0, 2, 0, 0.15)] });
    const groups = fill(p, [1, 1], random(1));
    assert.equal(p.wrong(groups), null);
    assert.deepEqual(groups.map(g => [g.type.id ?? g.type.name, g.members.slice().sort()]).sort(), [['any', [0, 1]], ['choosy', [2, 3]]]);
});

test('a tight mix is filled every time', () => {
    // Exactly as many good ones as the choosy type needs, with the lowest scores or with the highest
    for (const best of [0, 1]) {
        const animals = Array.from({ length: 60 }, (_, i) => ({ female: true, genes: { vitality: i % 2 ? 1 - best : best, longevity: 0, fertility: i % 2 ? 0 : 0.4, immunity: 0 } }));
        const p = createProblem({ animals, types: [type('any', 0, 2), type('choosy', 0, 3, 0, 0.15)] });
        let looks = 0;
        const counted = { ...p, short: (t, m) => { looks += 1; return p.short(t, m); } };
        for (let seed = 1; seed <= 10; seed++) assert.equal(p.wrong(fill(counted, [15, 10], random(seed))), null);
        assert.ok(looks <= 10 * 25, `${looks} looks: the choosy type is served first, so nothing has to be swapped`);
    }
});

test('the search goes on until its plan is proven', () => {
    const p = createProblem({ ...herd(40, random(8), { quality: 0.45 }), types: SPECIES.twos });
    const all = search(p, random(1));
    let r;
    for (let k = 0; k < 400 && !(r = all.next()).done; k++);
    assert.ok(!r.done || r.value.proven, 'it never gives up early');
});

test('a mix that can\'t be filled ends', () => {
    const animals = Array.from({ length: 8 }, () => ({ female: true, genes: { vitality: 0, longevity: 0, fertility: 0.1, immunity: 0 } }));
    assert.equal(fill(createProblem({ animals, types: [type('two', 0, 2, 0, 0.15)] }), [4], random(1)), null);
});

test('with a price on slots, a group that costs more than its animals is left out', () => {
    const animals = Array.from({ length: 5 }, (_, i) => ({ female: i > 2, genes: { vitality: 0.5, longevity: 0.5, fertility: 0.5, immunity: 0.5 } }));
    const types = [type('one', 1, 0), type('four', 2, 2)];
    for (const [price, sizes] of [[0, [1, 4]], [0.5, [1, 4]], [2.5, [4]]]) {
        const made = fill(createProblem({ animals, types, price }), [1, 1], random(1));
        assert.deepEqual(made.map(g => g.members.length).sort(), sizes, `at ${price}`);
    }
    const p = createProblem({ ...herd(40, random(9), { quality: 0.45 }), types: [type('one', 1, 0, 0.3), type('girl', 0, 1), type('four', 2, 2, 0.4, 0.4), ...SPECIES.pride], price: 2.5 });
    steps(p, 60);
});

test('planNow takes the way that fits the species', () => {
    const env = { now: () => performance.now() };
    const small = createProblem({ ...herd(SMALL, random(1)), types: SPECIES.pride });
    close(planNow(small, random(1), env).worth, exact(small, everyone(small)).worth, 'small');
    const pairs = createProblem({ ...herd(60, random(2)), types: SPECIES.pairs });
    assert.equal(planNow(pairs, random(1), env).proven, true);
    const free = createProblem({ ...herd(60, random(3)), types: SPECIES.free });
    assert.equal(planNow(free, random(1), env).proven, true, 'no limits: proven at once');
    for (const p of [createProblem({ animals: [], types: SPECIES.pride }), createProblem({ ...herd(5, random(1)), types: [] })]) assert.deepEqual(planNow(p, random(1), env), { groups: [], worth: 0, proven: true });
    assert.equal(randomOf('Oryx')(), randomOf('Oryx')());
    assert.notEqual(randomOf('Oryx')(), randomOf('Lion')());
});

test('in slices: each short, rests between, one answer, and none once cancelled', () => {
    // Every look at the clock takes 1 ms
    const make = () => {
        const waiting = [];
        let t = 0;
        return { now: () => (t += 1), setTimeout: (fn, ms) => waiting.push({ fn, ms }), waiting, time: () => t };
    };
    const p = createProblem({ ...herd(40, random(8), { quality: 0.45 }), types: SPECIES.twos });
    const env = make(), done = [];
    planInSlices(p, random(1), env, plan => done.push(plan), { ms: 60, sliceMs: 6, restMs: 10 });
    assert.equal(done.length, 0, 'nothing is worked out in the call itself');
    let slices = 0;
    while (env.waiting.length) {
        const before = env.time(), { fn, ms } = env.waiting.shift();
        assert.equal(ms, slices ? 10 : 0);
        fn();
        slices += 1;
        assert.ok(env.time() - before <= 12, 'a slice ends in time');
    }
    assert.equal(done.length, 1);
    assert.equal(p.wrong(done[0].groups), null);
    assert.ok(slices > 4, `${slices} slices`);
    const off = make(), never = [];
    const cancel = planInSlices(p, random(1), off, plan => never.push(plan), { ms: 60 });
    off.waiting.shift().fn();
    cancel();
    while (off.waiting.length) off.waiting.shift().fn();
    assert.equal(never.length, 0);
});

test('fewer groups: the best known plan for each number of them', () => {
    const plans = fewer([{ groups: ['aaaa', 'bb', 'c'] }, { groups: ['ddddddd'] }], g => g.length);
    assert.deepEqual(plans.map(x => x.worth), [0, 7, 7, 7]);
    assert.deepEqual(plans[2].groups, ['ddddddd'], 'two groups can do no better than the one');
});

test('fewer groups: of plans that are as good, the first with the fewest groups', () => {
    // As the genes of the same animals add up in another order: a hair apart
    const worth = { abc: 3, ab: 2, c: 1 + 1e-12, ac: 2, b: 1 + 1e-12, d: 1, e: 1.5 };
    const best = plans => fewer(plans.map(groups => ({ groups })), g => worth[g]).map(x => x.groups);
    assert.deepEqual(best([['ab', 'c'], ['abc']]), [[], ['abc'], ['abc']], 'not in two what goes in one');
    assert.deepEqual(best([['ab', 'd'], ['ac', 'b']]), [[], ['ab'], ['ab', 'd']], 'the first one stays');
    assert.deepEqual(best([['ab', 'd'], ['ac', 'e']]), [[], ['ab'], ['ac', 'e']], 'unless there is better');
});
test('fewer groups: the best of a plan stay, whatever their order', () => {
    assert.deepEqual(fewer([{ groups: ['c', 'aaaa', 'bb'] }], g => g.length).map(x => x.worth), [0, 4, 6, 7]);
});

test('sharing the slots: the best choice, against every choice', () => {
    const R = random(3);
    for (let k = 0; k < 30; k++) {
        const species = Array.from({ length: 4 }, () => fewer([{ groups: Array.from({ length: Math.floor(R() * 5) }, () => 1 + Math.floor(R() * 9)) }], g => g));
        for (const slots of [0, 1, 3, 6, 40]) {
            let best = 0;
            const go = (i, left, sum) => {
                best = Math.max(best, sum);
                if (i < species.length) species[i].forEach((x, n) => { if (n <= left) go(i + 1, left - n, sum + x.worth); });
            };
            go(0, slots, 0);
            const got = share(species, slots);
            assert.equal(got.flat().reduce((a, b) => a + b, 0), best);
            assert.ok(got.flat().length <= slots && got.length === 4);
        }
    }
});

test('with a price on slots, bigger groups win', () => {
    const h = herd(40, random(11), { quality: 0.7 });
    const plan = price => planNow(createProblem({ ...h, types: [type('one', 1, 0), type('girl', 0, 1), type('four', 2, 2)], price }), random(1), { now: () => performance.now() }, 100);
    const count = PRICES.slice(0, 6).map(x => plan(x).groups.length);
    assert.equal(plan(0).groups.length <= 40 && count.every((n, i) => !i || n <= count[i - 1]), true, String(count));
    assert.ok(count.at(-1) <= 10, 'only fours are left');
});

// The plan under the game's own limits, on made-up herds and on a real storage. Local only: the game's
// limits aren't in this repo. RGM_LIMITS names the folder that holds wts/release-group-limits.csv and
// data/22-storage.txt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { herd, random } from './helpers/herds.mjs';
const M = '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/';
const { animalsIn, createProblem } = await import(`${M}model.js`);
const { createBound } = await import(`${M}bound.js`);
const { exact } = await import(`${M}exact.js`);
const { planNow, planSteps, randomOf } = await import(`${M}plan.js`);
const { search } = await import(`${M}search.js`);
const { PRICES, fewer, share } = await import(`${M}slots.js`);

const at = process.env.RGM_LIMITS;
const has = at && existsSync(`${at}/wts/release-group-limits.csv`);
const env = { now: () => performance.now() };
const species = {};
if (has) {
    for (const line of readFileSync(`${at}/wts/release-group-limits.csv`, 'utf8').trim().split(/\r?\n/).slice(1)) {
        const [name, id, , males, females, any, longevity, fertility, immunity, diversity] = line.split(',');
        if (name === 'default' || Number(any)) continue;
        (species[name] ??= []).push({ id, males: +males, females: +females, longevity: longevity / 100, fertility: fertility / 100, immunity: immunity / 100, diversity: diversity / 100 });
    }
}
const names = Object.keys(species).sort(), types = Object.values(species).flat().length;
const run = (name, fn) => test(name, { skip: has ? false : 'skipped: 0 of 197 types (set RGM_LIMITS)' }, fn);

run('the exact plan of a small herd, for every species, by the search alone', () => {
    assert.equal(types, 197);
    let short = 0;
    names.forEach((s, i) => {
        const p = createProblem({ ...herd(12, random(i), { quality: [0.3, 0.45, 0.6][i % 3] }), types: species[s] });
        const steps = search(p, random(1));
        let r;
        for (let k = 0; k < 250 && !(r = steps.next()).done; k++);
        assert.equal(p.wrong(r.value.groups), null, s);
        if (r.value.worth < exact(p, p.males.concat(p.females)).worth - 1e-6) short += 1;
    });
    assert.equal(short, 0, `${short} of ${names.length} species fell short`);
});

run('herds of 50 with fair genes: nearly every plan is at the bound', t => {
    let missed = 0, all = 0;
    names.forEach((s, i) => {
        const p = createProblem({ ...herd(50, random(900 + i), { quality: 0.6, founders: 12 }), types: species[s] });
        const plan = planNow(p, randomOf(s), env, 60);
        assert.equal(p.wrong(plan.groups), null, s);
        all += animalsIn(plan.worth);
        if (!plan.proven) missed += animalsIn(createBound(p).worth) - animalsIn(plan.worth);
    });
    t.diagnostic(`${all} animals planned; at most ${missed} more could be`);
    assert.ok(missed < all * 0.02);
});

run('a real storage: no species could release more animals, and the slots shared', t => {
    const storage = {};
    for (const line of readFileSync(`${at}/data/22-storage.txt`, 'utf8').split('\n')) {
        const m = line.match(/\[Animal_(\w+)\] sex (\d) .*fertility ([\d.e-]+), immunity ([\d.e-]+), longevity ([\d.e-]+), size ([\d.e-]+)/);
        if (m && species[m[1].toLowerCase()]) (storage[m[1].toLowerCase()] ??= []).push({ female: m[2] === '1', genes: { fertility: +m[3], immunity: +m[4], longevity: +m[5], vitality: +m[6] } });
    }
    const start = performance.now();
    const list = Object.entries(storage).map(([s, animals], i) => ({ s, animals, pairs: herd(animals.length, random(50 + i)).pairs }));
    const plan = (x, price, ms) => { const p = createProblem({ ...x, types: species[x.s], price }); return { p, ...planNow(p, randomOf(x.s), env, ms) }; };
    const plans = list.map(x => plan(x, 0));
    const animals = plans.reduce((n, x) => n + animalsIn(x.worth), 0), groups = plans.reduce((n, x) => n + x.groups.length, 0);
    t.diagnostic(`${animals} animals in ${groups} groups, ${plans.filter(x => x.proven).length} of ${plans.length} species proven, ${(performance.now() - start).toFixed(0)} ms`);
    assert.ok(plans.every(x => animalsIn(x.worth) === animalsIn(createBound(x.p).worth) && !x.p.wrong(x.groups)));
    assert.ok(animals > 140 && groups > 40);
    const few = list.map((x, i) => fewer([plans[i], ...PRICES.map(c => plan(x, c, 40))], g => plans[i].p.worth(g.members)));
    for (const slots of [10, 30]) {
        const got = share(few, slots);
        assert.ok(got.flat().length <= slots);
        t.diagnostic(`${slots} slots: ${got.flat().reduce((n, g) => n + g.members.length, 0)} animals`);
    }
});

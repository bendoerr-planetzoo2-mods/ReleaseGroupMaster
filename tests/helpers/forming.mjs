// Groups formed at any time while the slots are short, and the most animals that could still be released
import { SPECIES, herd, random } from './herds.mjs';

const MEANS = ['longevity', 'fertility', 'immunity'];
// The most animals that 0, 1, 2 ... groups can release, by trying them all
export function most(animals, types, pairs, slots) {
    const sets = [];
    for (let set = 1; set < 2 ** animals.length; set++) {
        const who = animals.map((_, i) => i).filter(i => set & (1 << i)), females = who.filter(i => animals[i].female).length;
        const pair = who.flatMap((a, k) => who.slice(k + 1).map(b => pairs(a, b)));
        if (types.some(t => t.females === females && t.males === who.length - females && who.every(i => MEANS.every(g => animals[i].genes[g] >= t[g] - 1e-6))
            && (!pair.length || pair.reduce((a, b) => a + b, 0) / pair.length >= t.diversity - 1e-6))) sets.push([set, who.length]);
    }
    const known = new Map();
    // The first animal that is free goes in no group, or in one of its sets
    const go = (free, groups) => {
        if (!free || !groups) return 0;
        const key = free * 128 + groups;
        if (!known.has(key)) {
            const one = free & -free;
            known.set(key, sets.reduce((n, [set, size]) => (set & one && (set & free) === set ? Math.max(n, size + go(free ^ set, groups - 1)) : n), go(free ^ one, groups)));
        }
        return known.get(key);
    };
    return Array.from({ length: slots + 1 }, (_, n) => go(2 ** animals.length - 1, n));
}

const size = groups => groups.reduce((n, g) => n + g.animals.length, 0);
const turn = () => new Promise(setImmediate);

// Two species with 2 to 6 free slots, and up to three runs of Form at random times. Returns what is wrong
// with the lists after it all: [] when each releases as many animals as any groups could
export async function formAnyTime(createPlanner, seed, { kinds = Object.values(SPECIES), n = 8 } = {}) {
    const R = random(90000 + seed), slots = 2 + Math.floor(R() * 5), names = ['Bear', 'Lion'], wrong = [], gone = new Set();
    const data = Object.fromEntries(names.map(name => {
        const h = herd(n, R, { quality: 0.45 + 0.25 * R() });
        return [name, { animals: h.animals.map((a, i) => ({ ...a, id: name + i, name: `A${i}`, out: null })), types: kinds[Math.floor(R() * kinds.length)].map(t => ({ ...t, name: t.id })), pairs: h.pairs }];
    }));
    const source = {
        species: async () => ({ species: names.map(id => ({ id, name: id })), slots: { used: 100 - slots, total: 100 } }),
        read: async id => data[id],
        make: async g => {
            if (R() < 0.1) return { ok: false, why: 'Refused' };
            for (const a of g.animals) {
                if (gone.has(a.id)) wrong.push(`${a.id} made twice`);
                gone.add(a.id);
            }
            return { ok: true };
        },
    };
    let t = 0, done = false;
    const p = createPlanner(source, { now: () => (t += 0.01), setTimeout: fn => setImmediate(fn), pause: () => 0, changed() {} });
    const runs = [p.open().then(() => { done = true; })];
    for (let k = 1 + Math.floor(R() * 3); k > 0; k--) {
        for (let wait = R() < 0.3 ? 1000 : Math.floor(R() * 60); wait > 0 && !(done && wait > 60); wait--) await turn();
        if (!p.species().length || p.making()) continue;
        for (const g of p.proposed([null, ...names][Math.floor(R() * 3)])) if (R() < 0.5 && p.cart().length < 3) p.toggle(g);
        runs.push(p.make());
    }
    await Promise.all(runs);

    const free = p.free(), all = p.proposed();
    const best = names.map(name => {
        const { animals, types, pairs } = data[name], at = animals.map((_, i) => i).filter(i => !gone.has(animals[i].id));
        return most(at.map(i => animals[i]), types, (a, b) => pairs(at[a], at[b]), free);
    });
    const lists = [...names.map((name, i) => [name, p.proposed(name), best[i][free]]), ['All species', all, Math.max(...best[0].map((x, i) => x + best[1][free - i]))]];
    for (const [name, list, could] of lists) {
        if (list.length > free) wrong.push(`${name}: ${list.length} groups for ${free} slots`);
        if (size(list) !== could) wrong.push(`${name}: ${size(list)} of ${could} animals`);
        const ids = list.flatMap(g => g.animals.map(a => a.id));
        if (new Set(ids).size < ids.length || ids.some(id => gone.has(id))) wrong.push(`${name}: an animal twice`);
        for (const g of list) if (g.animals.filter(a => a.female).length !== g.type.females || g.animals.length !== g.type.females + g.type.males) wrong.push(`${name}: a group with the wrong sexes`);
    }
    return { wrong, few: free > 0 && p.species().reduce((a, s) => a + s.best.groups.length, 0) > free };
}

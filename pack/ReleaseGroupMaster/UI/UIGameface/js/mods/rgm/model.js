// One species' planning problem: which animals can make which release groups.
//
// Every group that meets its type's limits is a possible set of animals, and a plan is sets that share
// no animal. A plan's worth is its animals first, and their low gene scores second, so the best plan
// releases the most animals and, among those, the lowest genes.

import { geneScore } from './score.js';

// One more animal is worth more than any difference in gene scores: they add up to 250 at most, the
// animals that storage holds
export const ANIMAL = 1000;
// The game's genes are 32-bit numbers, so one that is exactly on a limit can read just under it
const SLACK = 1e-6;
const MEANS = ['longevity', 'fertility', 'immunity'];

export const sizeOf = t => t.males + t.females;
export const animalsIn = worth => Math.max(0, Math.ceil(worth / ANIMAL - 1e-9));

// animals: [{ id, female, genes, exhibit }]
// types: [{ id, males, females, longevity, fertility, immunity, diversity }], the limits 0 to 1
// pairs(a, b): the diversity of two animals (their places in the list), 0 to 1. Asked only for types
// with a diversity limit
// price: what a group costs, in animals. Above 0, small groups give way to bigger ones (slots.js)
export function createProblem({ animals, types: asked, pairs = () => 1, price = 0 }) {
    const n = animals.length;
    const types = asked.filter(t => sizeOf(t) > 0);     // a group of nobody could be made without end
    const score = animals.map(a => geneScore(a) ?? 0);
    const gene = Object.fromEntries(MEANS.map(g => [g, animals.map(a => a.genes[g] ?? 0)]));
    const cost = price * ANIMAL;

    // How far an animal is from a type's gene limits. The game shows a group's averages, but takes no
    // animal that is under a limit itself
    const under = (t, i) => MEANS.reduce((miss, g) => miss + (t[g] ? Math.max(0, t[g] - gene[g][i] - SLACK) : 0), 0);
    const fits = (t, i) => under(t, i) === 0 && (animals[i].female ? t.females : t.males) > 0;

    // How far a group is from its type's limits. 0 when it meets them all
    function short(t, members) {
        const k = members.length;
        let miss = 0;
        for (const i of members) miss += under(t, i);
        // An animal's diversity is the mean of its pairs with the others, and the group's the mean of
        // its animals'. That is the mean of all pairs. One animal alone always meets the limit
        if (t.diversity && k > 1) {
            let sum = 0;
            for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) sum += pairs(members[a], members[b]);
            miss += Math.max(0, t.diversity - (2 * sum) / (k * (k - 1)) - SLACK);
        }
        return miss;
    }

    const worth = members => {
        let w = -cost;
        for (const i of members) w += ANIMAL - score[i];
        return w;
    };
    // groups: [{ type, members }]
    const planWorth = groups => groups.reduce((w, g) => w + worth(g.members), 0);

    // Why a plan isn't one, or null: for tests, and as a last check before a plan is shown
    function wrong(groups) {
        const seen = new Set();
        for (const { type: t, members } of groups) {
            if (members.length !== sizeOf(t) || members.filter(i => animals[i].female).length !== t.females) return 'the wrong sexes';
            if (short(t, members) > 0) return 'a limit missed';
            for (const i of members) {
                if (seen.has(i)) return 'an animal twice';
                seen.add(i);
            }
        }
        return null;
    }

    const by = (a, b) => score[a] - score[b] || a - b;
    const all = animals.map((_, i) => i).filter(i => types.some(t => fits(t, i)));
    return {
        animals, types, n, score, gene, cost, pairs, fits, short, worth, planWorth, wrong,
        // each sex's animals that some type takes, the lowest gene scores first
        males: all.filter(i => !animals[i].female).sort(by),
        females: all.filter(i => animals[i].female).sort(by),
        byScore: by,
    };
}
export { MEANS };

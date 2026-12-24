// A good plan for a species too big to solve exactly, better the longer it runs.
//
// It starts from the mix of group types the counts allow at best: fills it, then swaps animals of the
// same sex until every group meets its limits. From there it takes a few groups and some animals left
// over, finds their best regrouping, and keeps it if it is no worse. It ends by itself when the plan
// reaches the bound: then no plan is better.
import { createBound } from './bound.js';
import { exact } from './exact.js';
import { sizeOf } from './model.js';

const MIXES = 40;           // tried as a start
const TRIES = 4;            // shuffles of each
const STUCK = 400;          // swaps in a row that don't help
const POOL = 12;            // animals regrouped exactly
const BIG_POOL = 40;        // animals regrouped by swaps, for types too big for that

function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}
const some = (n, random) => Math.floor(random() * n);

// One try at a mix: its groups filled with the lowest scores each type takes, the choosiest type first,
// then swapped until all limits hold. p can be a part of a species: its males and females are the ones
// used. Returns groups or null
export function fill(p, mix, random) {
    const left = p.males.concat(p.females);
    // The type's animals of one sex, taken out of those left; any others if there are too few
    const take = (type, female, k) => {
        const mine = left.filter(i => p.animals[i].female === female);
        const fit = mine.filter(i => p.fits(type, i)), who = fit.concat(mine.filter(i => !p.fits(type, i))).slice(0, k);
        for (const i of who) left.splice(left.indexOf(i), 1);
        return shuffle(who, random);
    };
    const takers = p.types.map(t => p.males.concat(p.females).filter(i => p.fits(t, i)).length);
    const groups = [];
    for (const k of p.types.map((_, i) => i).sort((a, b) => takers[a] - takers[b])) {
        const type = p.types[k];
        const males = take(type, false, mix[k] * type.males), females = take(type, true, mix[k] * type.females);
        if (males.length < mix[k] * type.males || females.length < mix[k] * type.females) return null;
        for (let c = 0; c < mix[k]; c++) groups.push({ type, members: [...males.splice(0, type.males), ...females.splice(0, type.females)] });
    }
    const female = i => p.animals[i].female;
    const miss = groups.map(g => p.short(g.type, g.members));
    for (let stuck = 0; miss.some(x => x > 0); stuck++) {
        if (stuck >= STUCK) return null;
        const a = some(groups.length, random), b = some(groups.length + (left.length ? 1 : 0), random);
        if (a === b) continue;
        const from = groups[a].members, to = b === groups.length ? left : groups[b].members;
        const i = some(from.length, random), j = some(to.length, random);
        if (female(from[i]) !== female(to[j])) continue;
        [from[i], to[j]] = [to[j], from[i]];
        const missA = p.short(groups[a].type, from), missB = to === left ? 0 : p.short(groups[b].type, to);
        if (missA + missB < miss[a] + (to === left ? 0 : miss[b]) - 1e-12) {
            miss[a] = missA;
            if (to !== left) miss[b] = missB;
            stuck = 0;
        }
        else [from[i], to[j]] = [to[j], from[i]];
    }
    // Swaps can have brought better animals in: put lower ones back where the limits allow it
    for (let again = true; again;) {
        again = false;
        for (const g of groups) {
            for (let i = 0; i < g.members.length; i++) {
                for (let j = 0; j < left.length; j++) {
                    const x = g.members[i], y = left[j];
                    if (female(x) !== female(y) || p.score[y] >= p.score[x]) continue;
                    g.members[i] = y;
                    if (p.short(g.type, g.members) > 0) g.members[i] = x;
                    else {
                        left[j] = x;
                        again = true;
                    }
                }
            }
        }
    }
    // With a price on slots a group can cost more than its animals are worth: better without it
    return groups.filter(g => p.worth(g.members) > 0);
}

// Yields the best plan so far, { groups, worth, proven }, after each step. Take as many steps as there
// is time for. It returns when the plan is proven
export function* search(p, random) {
    const bound = createBound(p);
    const top = Math.max(...p.types.map(sizeOf));
    let groups = [], worth = 0;
    const plan = () => ({ groups, worth, proven: worth >= bound.worth - 1e-6 });
    yield plan();

    function regroup() {
        // Types too big for the exact way go by swaps now and then
        const swaps = top * 2 > POOL && random() < 0.3;
        const room = swaps ? BIG_POOL : POOL;
        const keep = groups.slice(), pool = [];
        for (let k = groups.length ? 1 + some(3, random) : 0; k > 0 && keep.length; k--) {
            const g = some(keep.length, random);
            if (pool.length + keep[g].members.length > room) continue;
            pool.push(...keep.splice(g, 1)[0].members);
        }
        const used = new Set(groups.flatMap(g => g.members));
        const left = p.males.concat(p.females).filter(i => !used.has(i)).sort(p.byScore);
        // Of the animals left over, the low scores more often
        while (pool.length < room && left.length) pool.push(left.splice(random() < 0.5 ? Math.floor(random() * random() * left.length) : some(left.length, random), 1)[0]);
        shuffle(pool, random);
        const before = worth - p.planWorth(keep);
        let made = null;
        if (swaps) {
            const inPool = new Set(pool);
            const part = { ...p, males: p.males.filter(i => inPool.has(i)), females: p.females.filter(i => inPool.has(i)) };
            for (const mix of createBound(part).mixes(3)) {
                made = fill(part, mix, random);
                if (made) break;
            }
        }
        else made = exact(p, pool).groups;
        if (!made) return;
        const after = p.planWorth(made);
        // As good counts too: another plan of the same worth can lead on to a better one
        if (after < before - 1e-9) return;
        groups = keep.concat(made);
        worth = p.planWorth(groups);
    }

    for (const mix of bound.mixes(MIXES)) {
        for (let t = 0; t < TRIES; t++) {
            const made = fill(p, mix, random);
            if (made && p.planWorth(made) > worth) {
                groups = made;
                worth = p.planWorth(made);
            }
            if (plan().proven) return plan();
            yield plan();
            if (made) break;
        }
        regroup();
        if (plan().proven) return plan();
        yield plan();
    }
    while (!plan().proven) {
        regroup();
        yield plan();
    }
    return plan();
}

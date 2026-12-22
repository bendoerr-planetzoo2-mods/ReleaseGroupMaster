// What no plan can beat, and the mixes of group types that could reach it.
//
// From the counts alone: every number of males and females that some mix of types uses up. Each type
// takes only the animals that meet its limits, so a mix must also leave enough of those for every type
// (Hall's condition). The bound takes the lowest gene scores there are and leaves diversity out, so it
// can be better than any real plan, never worse. A plan that reaches it is proven the best.
import { ANIMAL, sizeOf } from './model.js';
import { mostPairs } from './matching.js';

const STEPS = 5000;         // looking for the mixes of one count
const sums = list => {
    const s = [0];
    for (const x of list) s.push(s[s.length - 1] + x);
    return s;
};

// How many groups of a type there can be
function most(p, t) {
    if (t.males === 1 && t.females === 1 && t.diversity) return mostPairs(p, t);
    const groups = (list, k) => (k ? Math.floor(list.filter(i => p.fits(t, i)).length / k) : Infinity);
    return Math.min(groups(p.males, t.males), groups(p.females, t.females));
}

// For each set of types (bit by bit): how many males, and how many females, at least one of them takes
function takers(p) {
    return [p.males, p.females].map(list => {
        const by = list.map(i => p.types.reduce((bits, t, k) => bits | (p.fits(t, i) ? 1 << k : 0), 0));
        return Array.from({ length: 1 << p.types.length }, (_, set) => by.filter(bits => bits & set).length);
    });
}

export function createBound(p) {
    const M = p.males.length, F = p.females.length, W = F + 1;
    const cap = p.types.map(t => most(p, t));
    const low = [sums(p.males.map(i => p.score[i])), sums(p.females.map(i => p.score[i]))];
    const [maleTakers, femaleTakers] = takers(p);
    // Whether every type of a mix can have its animals at once. c: how many groups of each type
    function leavesEnough(c) {
        for (let set = 1; set < maleTakers.length; set++) {
            let m = 0, f = 0;
            p.types.forEach((t, k) => {
                if (!(set & (1 << k))) return;
                m += c[k] * t.males;
                f += c[k] * t.females;
            });
            if (m > maleTakers[set] || f > femaleTakers[set]) return false;
        }
        return true;
    }
    // For each count of males and females: the fewest groups that use up exactly those
    let few = new Float64Array((M + 1) * W).fill(Infinity);
    few[0] = 0;
    p.types.forEach((t, k) => {
        const f2 = Float64Array.from(few);
        for (let m = 0; m <= M; m++) {
            for (let f = 0; f <= F; f++) {
                const from = m * W + f;
                if (few[from] === Infinity) continue;
                for (let c = 1; c <= cap[k] && m + c * t.males <= M && f + c * t.females <= F; c++) {
                    const to = (m + c * t.males) * W + f + c * t.females;
                    f2[to] = Math.min(f2[to], few[from] + c);
                }
            }
        }
        few = f2;
    });
    const states = [];
    for (let m = 0; m <= M; m++) {
        for (let f = 0; f <= F; f++) {
            const at = m * W + f;
            if (few[at] === Infinity || m + f === 0) continue;
            const worth = (m + f) * ANIMAL - low[0][m] - low[1][f] - few[at] * p.cost;
            if (worth > 0) states.push({ m, f, worth });
        }
    }
    states.sort((a, b) => b.worth - a.worth);

    // The mixes that use up exactly m males and f females, at most `limit`. all: every one was tried
    function mixesOf(s, limit) {
        const out = [], c = p.types.map(() => 0);
        let steps = 0;
        const go = (k, m, f) => {
            if (out.length >= limit || (steps += 1) > STEPS) return;
            if (m === 0 && f === 0) {
                if (leavesEnough(c)) out.push(c.slice());
                return;
            }
            if (k === p.types.length) return;
            const t = p.types[order[k]];
            const max = Math.min(cap[order[k]], t.males ? Math.floor(m / t.males) : Infinity, t.females ? Math.floor(f / t.females) : Infinity);
            for (let x = max; x >= 0; x--) {
                c[order[k]] = x;
                go(k + 1, m - x * t.males, f - x * t.females);
            }
            c[order[k]] = 0;
        };
        go(0, s.m, s.f);
        return { out, all: steps <= STEPS };
    }
    // The biggest types first, so the first mixes found use the fewest groups
    const order = p.types.map((_, i) => i).sort((a, b) => sizeOf(p.types[b]) - sizeOf(p.types[a]));
    // Counts that no mix can reach go, down to the first that one can
    while (states.length) {
        const { out, all } = mixesOf(states[0], 1);
        if (out.length || !all) break;
        states.shift();
    }

    // The mixes, the best first, at most `limit`: [how many groups of each type]
    function mixes(limit, perState = 8) {
        const found = [];
        for (const s of states) {
            if (found.length >= limit) break;
            found.push(...mixesOf(s, Math.min(perState, limit - found.length)).out);
        }
        return found;
    }

    return { worth: states.length ? states[0].worth : 0, mixes };
}

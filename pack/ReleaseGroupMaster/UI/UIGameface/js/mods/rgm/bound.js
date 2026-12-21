// What no plan can beat, and the mixes of group types that could reach it.
//
// From the counts alone: every number of males and females that some mix of types uses up. A mix also
// has to pass one test on the genes: even the herd's best animals must add up to its limits. The bound
// takes the lowest gene scores there are, so it can be better than any real plan, never worse. A plan
// that reaches it is proven the best.
import { ANIMAL, MEANS, sizeOf } from './model.js';
import { mostPairs } from './matching.js';

const sums = list => {
    const s = [0];
    for (const x of list) s.push(s[s.length - 1] + x);
    return s;
};

// How many groups of a type there can be
function most(p, t) {
    if (sizeOf(t) === 1) return (t.males ? p.males : p.females).filter(i => p.short(t, [i]) === 0).length;
    if (t.males === 1 && t.females === 1 && (t.diversity || MEANS.some(g => t[g]))) return mostPairs(p, t);
    return Math.min(t.males ? Math.floor(p.males.length / t.males) : Infinity, t.females ? Math.floor(p.females.length / t.females) : Infinity);
}

export function createBound(p) {
    const M = p.males.length, F = p.females.length, W = F + 1;
    const cap = p.types.map(t => most(p, t));
    const low = [sums(p.males.map(i => p.score[i])), sums(p.females.map(i => p.score[i]))];
    const top = MEANS.map(g => [p.males, p.females].map(list => sums(list.map(i => p.gene[g][i]).sort((a, b) => b - a))));
    // For each count of males and females: the fewest groups that use up exactly those, and the least
    // each gene has to add up to. The least of each may come from different mixes: that only loosens it
    let few = new Float64Array((M + 1) * W).fill(Infinity);
    let need = MEANS.map(() => new Float64Array((M + 1) * W).fill(Infinity));
    few[0] = 0;
    for (const x of need) x[0] = 0;
    p.types.forEach((t, k) => {
        const f2 = Float64Array.from(few), n2 = need.map(x => Float64Array.from(x));
        for (let m = 0; m <= M; m++) {
            for (let f = 0; f <= F; f++) {
                const from = m * W + f;
                if (few[from] === Infinity) continue;
                for (let c = 1; c <= cap[k] && m + c * t.males <= M && f + c * t.females <= F; c++) {
                    const to = (m + c * t.males) * W + f + c * t.females;
                    f2[to] = Math.min(f2[to], few[from] + c);
                    MEANS.forEach((g, i) => { n2[i][to] = Math.min(n2[i][to], need[i][from] + c * sizeOf(t) * t[g]); });
                }
            }
        }
        few = f2;
        need = n2;
    });
    const states = [];
    for (let m = 0; m <= M; m++) {
        for (let f = 0; f <= F; f++) {
            const at = m * W + f;
            if (few[at] === Infinity || m + f === 0) continue;
            if (MEANS.some((g, i) => need[i][at] > top[i][0][m] + top[i][1][f] + 1e-6)) continue;
            const worth = (m + f) * ANIMAL - low[0][m] - low[1][f] - few[at] * p.cost;
            if (worth > 0) states.push({ m, f, worth });
        }
    }
    states.sort((a, b) => b.worth - a.worth);

    // The mixes, the best first, at most `limit`: [how many groups of each type]
    function mixes(limit, perState = 8) {
        const out = [];
        for (const s of states) {
            if (out.length >= limit) break;
            const c = p.types.map(() => 0);
            let found = 0, steps = 0;
            const go = (k, m, f) => {
                if (found >= perState || out.length >= limit || (steps += 1) > 5000) return;
                if (m === 0 && f === 0) {
                    out.push(c.slice());
                    found += 1;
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
        }
        return out;
    }
    // The biggest types first, so the first mixes found use the fewest groups
    const order = p.types.map((_, i) => i).sort((a, b) => sizeOf(p.types[b]) - sizeOf(p.types[a]));

    return { worth: states.length ? states[0].worth : 0, mixes };
}

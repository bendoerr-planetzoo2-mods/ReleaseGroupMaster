// The best plan when a species' groups are only single animals and pairs of one male and one female:
// a maximum-weight matching, solved exactly by the Hungarian method.
import { sizeOf } from './model.js';

const single = t => sizeOf(t) === 1;
const couple = t => t.males === 1 && t.females === 1;
export const matchable = types => types.every(t => single(t) || couple(t));

// The least total cost of giving each row its own column. cost: a square of numbers. Returns each
// column's row
function assign(cost) {
    const n = cost.length;
    const u = Array(n + 1).fill(0), v = Array(n + 1).fill(0), row = Array(n + 1).fill(0), way = Array(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
        const least = Array(n + 1).fill(Infinity), used = Array(n + 1).fill(false);
        let j = 0;
        row[0] = i;
        do {
            used[j] = true;
            let delta = Infinity, next = 0;
            for (let k = 1; k <= n; k++) {
                if (used[k]) continue;
                const c = cost[row[j] - 1][k - 1] - u[row[j]] - v[k];
                if (c < least[k]) {
                    least[k] = c;
                    way[k] = j;
                }
                if (least[k] < delta) {
                    delta = least[k];
                    next = k;
                }
            }
            for (let k = 0; k <= n; k++) {
                if (used[k]) {
                    u[row[k]] += delta;
                    v[k] -= delta;
                }
                else least[k] -= delta;
            }
            j = next;
        } while (row[j] !== 0);
        while (j) {
            row[j] = row[way[j]];
            j = way[j];
        }
    }
    return row.slice(1).map(r => r - 1);
}

export function matching(p) {
    const { males, females } = p;
    // The best a set of animals can be alone or as a pair, or null
    const best = (members, types) => {
        const type = types.find(t => p.short(t, members) === 0);
        const worth = type ? p.worth(members) : 0;
        return worth > 0 ? { type, members, worth } : null;
    };
    const singles = p.types.filter(single), couples = p.types.filter(couple);
    const alone = Array(p.n).fill(null);
    for (const i of males) alone[i] = best([i], singles.filter(t => t.males));
    for (const i of females) alone[i] = best([i], singles.filter(t => t.females));
    const size = Math.max(males.length, females.length);
    if (!size) return [];
    const pair = Array.from({ length: size }, () => Array(size).fill(null));
    // What a pair adds over its two animals alone
    const cost = pair.map((_, m) => Array.from({ length: size }, (__, f) => {
        if (m >= males.length || f >= females.length) return 0;
        const a = males[m], b = females[f], both = best([a, b], couples);
        const gain = both ? both.worth - (alone[a]?.worth ?? 0) - (alone[b]?.worth ?? 0) : 0;
        if (gain <= 0) return 0;
        pair[m][f] = both;
        return -gain;
    }));
    const groups = [], paired = new Set();
    assign(cost).forEach((m, f) => {
        const g = pair[m][f];
        if (!g) return;
        groups.push(g);
        for (const i of g.members) paired.add(i);
    });
    for (let i = 0; i < p.n; i++) if (alone[i] && !paired.has(i)) groups.push(alone[i]);
    return groups.map(({ type, members }) => ({ type, members }));
}

// The most pairs of one type that can be made at once
export function mostPairs(p, t) {
    const mate = new Map();
    const place = (m, seen) => {
        for (const f of p.females) {
            if (seen.has(f) || p.short(t, [m, f]) > 0) continue;
            seen.add(f);
            if (!mate.has(f) || place(mate.get(f), seen)) {
                mate.set(f, m);
                return true;
            }
        }
        return false;
    };
    return p.males.filter(m => place(m, new Set())).length;
}

// The best plan for a few animals, exactly: every group they could make, then the best way to put
// groups together. The work doubles with each animal, so it is for about a dozen.

function* choose(list, k, from = 0, picked = []) {
    if (!k) {
        yield picked;
        return;
    }
    for (let i = from; i <= list.length - k; i++) {
        picked.push(list[i]);
        yield* choose(list, k - 1, i + 1, picked);
        picked.pop();
    }
}

// members: the animals to use (their places in the problem's list), at most 20
export function exact(p, members) {
    const n = members.length;
    const males = [], females = [];
    members.forEach((x, i) => (p.animals[x].female ? females : males).push(i));
    // The groups by their lowest animal. best[set] is the best worth using only the animals in the set
    const groups = Array.from({ length: n }, () => []);
    for (const type of p.types) {
        const fit = list => list.filter(i => p.fits(type, members[i]));
        const m2 = fit(males), f2 = fit(females);
        if (type.males > m2.length || type.females > f2.length) continue;
        for (const m of choose(m2, type.males)) {
            for (const f of choose(f2, type.females)) {
                const places = [...m, ...f], who = places.map(i => members[i]);
                const worth = p.worth(who);
                if (worth <= 0 || p.short(type, who) > 0) continue;
                let set = 0;
                for (const i of places) set |= 1 << i;
                groups[Math.min(...places)].push({ set, worth, type, members: who });
            }
        }
    }
    const best = new Float64Array(2 ** n), pick = Array(2 ** n).fill(null);
    for (let set = 1; set < best.length; set++) {
        const low = 31 - Math.clz32(set & -set);
        best[set] = best[set & (set - 1)];
        for (const g of groups[low]) {
            if ((g.set & set) !== g.set) continue;
            const w = g.worth + best[set ^ g.set];
            if (w > best[set]) {
                best[set] = w;
                pick[set] = g;
            }
        }
    }
    const plan = [];
    for (let set = best.length - 1; set;) {
        const g = pick[set];
        if (g) plan.push({ type: g.type, members: g.members });
        set = g ? set ^ g.set : set & (set - 1);
    }
    return { groups: plan, worth: best[best.length - 1] };
}

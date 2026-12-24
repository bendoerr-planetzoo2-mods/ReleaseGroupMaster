// Sharing the free release-group slots among the species, when the plans have more groups than there
// are slots.
//
// Give a slot a price in animals and plan each species again: small groups drop out as the price
// rises. Each species then has plans with fewer and fewer groups. Of those, the best choice for the
// slots there are is found exactly (a knapsack).

export const PRICES = [0.5, 1.01, 1.5, 2.01, 2.5, 3.01, 3.5, 4.01, 4.5, 5.01, 6.01, 8.01];
const ROUNDING = 1e-6;       // the same animals in other groups can add up a hair differently

// plans: a species' plans, { groups } each. weigh(group): its worth with no price on slots.
// Returns [{ groups, worth }] by number of groups: the best plan known with at most that many. If some are
// as good, the one with the fewest groups, and then the first. Leaving the least worthy groups out of a
// plan makes a plan too
export function fewer(plans, weigh) {
    const out = [{ groups: [], worth: 0 }];
    for (const plan of plans) {
        const groups = plan.groups.map(g => ({ g, w: weigh(g) })).sort((a, b) => b.w - a.w);
        let worth = 0;
        groups.forEach(({ w }, i) => {
            worth += w;
            if (!out[i + 1] || worth > out[i + 1].worth + ROUNDING) out[i + 1] = { groups: groups.slice(0, i + 1).map(x => x.g), worth };
        });
    }
    for (let i = 1; i < out.length; i++) if (out[i].worth < out[i - 1].worth + ROUNDING) out[i] = out[i - 1];
    return out;
}

// species: each one's fewer(). Returns each one's groups, at most `slots` in all
export function share(species, slots) {
    let best = Array.from({ length: slots + 1 }, () => ({ worth: 0, take: [] }));
    for (const plans of species) {
        // In here `best` is still the species before: one species can't fill the same slots twice
        best = best.map((_, n) => {
            let top = null;
            for (let k = 0; k < plans.length && k <= n; k++) {
                const worth = best[n - k].worth + plans[k].worth;
                if (!top || worth > top.worth) top = { worth, take: [...best[n - k].take, plans[k].groups] };
            }
            return top;
        });
    }
    return best[slots].take;
}

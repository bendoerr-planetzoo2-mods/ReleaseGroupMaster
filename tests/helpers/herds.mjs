// Made-up herds and group types for the plan's tests. The types have the shapes the game's have, not
// its numbers. Pair values are drawn as measured ones look: how many of 60 gene comparisons differ.
export function random(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const type = (id, males, females, longevity = 0, fertility = 0, immunity = 0, diversity = 0) => ({ id, males, females, longevity, fertility, immunity, diversity });

export const SPECIES = {
    free: [type('mixed', 1, 3), type('males', 3, 0)],
    single: [type('male', 1, 0, 0.3, 0, 0.35), type('female', 0, 1, 0.35, 0, 0.3)],
    pairs: [type('male', 1, 0, 0.3, 0, 0.35), type('female', 0, 1, 0.35, 0, 0.3), type('pair', 1, 1, 0.2, 0.35, 0, 0.45)],
    pairOnly: [type('pair', 1, 1, 0, 0.4, 0.3, 0.45)],
    herd: [type('mixed', 2, 4, 0.35, 0.4, 0, 0.42), type('males', 4, 0, 0.35, 0, 0.4, 0.42), type('females', 0, 4, 0.4, 0, 0.35)],
    family: [type('family', 2, 2, 0.45, 0.4, 0.4, 0.42), type('pair', 1, 1, 0.4, 0.45, 0, 0.45)],
    pride: [type('pride', 1, 3, 0.45, 0.4, 0.4, 0.42), type('females', 0, 3, 0.4, 0.45, 0.35), type('male', 1, 0, 0.45, 0, 0.45)],
    pack: [type('pack', 4, 4, 0.45, 0.4, 0, 0.42)],
    either: [type('two', 2, 0, 0.55), type('one', 1, 0, 0, 0, 0.5), type('four', 2, 2), type('mixed', 1, 1, 0.5, 0.5)],
    twos: [type('males', 2, 0, 0, 0, 0, 0.45), type('mixed', 1, 2, 0, 0.4, 0, 0.4)],
};

// quality: how good the genes are, 0 to 1. founders: the fewer, the closer the kin
export function herd(n, R, { quality = 0.45, founders = 8, females = 0.5 } = {}) {
    const LOCI = 15, FREQ = [0.7, 0.18, 0.08];
    const allele = () => { let u = R(), i = 0; while (i < 3 && u > FREQ[i]) u -= FREQ[i++]; return i; };
    let pool = Array.from({ length: founders }, () => Array.from({ length: LOCI }, () => [allele(), allele()]));
    for (let g = 0; g < 2; g++) {
        pool = Array.from({ length: Math.max(founders, n) }, () => {
            const [a, b] = [pool[Math.floor(R() * pool.length)], pool[Math.floor(R() * pool.length)]];
            return a.map((x, i) => [x[R() < 0.5 ? 0 : 1], b[i][R() < 0.5 ? 0 : 1]]);
        });
    }
    const differ = (a, b) => a.reduce((d, x, i) => d + x.reduce((e, p) => e + b[i].reduce((f, q) => f + (p === q ? 0 : 1), 0), 0), 0) / (4 * LOCI);
    const value = pool.slice(0, n).map((a, i) => pool.slice(0, n).map((b, j) => (i === j ? 1 : differ(a, b))));
    // the game's genes are twelfths, sent as 32-bit numbers
    const gene = () => { let c = 0; for (let i = 0; i < 12; i++) if (R() < quality) c += 1; return Math.fround(c / 12); };
    const animals = Array.from({ length: n }, (_, i) => ({ id: `a${i}`, female: R() < females, genes: { vitality: gene(), longevity: gene(), fertility: gene(), immunity: gene() } }));
    return { animals, pairs: (a, b) => value[a][b] };
}

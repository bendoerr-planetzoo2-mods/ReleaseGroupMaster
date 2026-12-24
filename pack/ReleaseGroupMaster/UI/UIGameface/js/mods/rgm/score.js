// The same score as in Trade Center Master and Gene Lens Master. An exhibit animal has only longevity and fertility.

export const GENES = ['vitality', 'longevity', 'fertility', 'immunity'];
const EXHIBIT = ['longevity', 'fertility'];

// animal: { genes: { vitality, longevity, fertility, immunity } (0 to 1, or left out), exhibit }
// 0 to 1, or null if it has no gene
export function geneScore(animal) {
    const known = (animal.exhibit ? EXHIBIT : GENES).map(g => animal.genes[g]).filter(v => typeof v === 'number' && v >= 0 && v <= 1);
    return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

export const shownScore = animal => {
    const s = geneScore(animal);
    return s == null ? null : Math.round(s * 100);
};

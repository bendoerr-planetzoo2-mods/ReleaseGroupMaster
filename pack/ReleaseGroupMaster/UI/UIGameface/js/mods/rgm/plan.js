// The best plan for one species, by the way that fits it: exactly where that can be done, else by the
// search. And the time it may take: in slices, so the page keeps drawing.
import { exact } from './exact.js';
import { matchable, matching } from './matching.js';
import { search } from './search.js';

export const SMALL = 13;            // animals solved exactly
export const LIMIT_MS = 300;        // of work a species, unless the plan is proven before

// The same numbers each time for the same species, so its plan doesn't change by itself
export function randomOf(text) {
    let a = 2166136261;
    for (const c of String(text)) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Steps towards the plan. Each yields the best so far: { groups: [{ type, members }], worth, proven }
export function* planSteps(p, random) {
    if (!p.n || !p.types.length) return { groups: [], worth: 0, proven: true };
    if (p.n <= SMALL) return { ...exact(p, p.males.concat(p.females)), proven: true };
    if (matchable(p.types)) {
        const groups = matching(p);
        return { groups, worth: p.planWorth(groups), proven: true };
    }
    return yield* search(p, random);
}

// Take steps for ms of work. env: { now() }. Returns { plan, done }
function work(steps, ms, env, last) {
    const start = env.now();
    let plan = last;
    do {
        const r = steps.next();
        plan = r.value;
        if (r.done) return { plan, done: true };
    } while (env.now() - start < ms);
    return { plan, done: false };
}

// The plan at once, for tests
export const planNow = (p, random, env, ms = LIMIT_MS) => work(planSteps(p, random), ms, env, null).plan;

// The plan in slices: sliceMs of work, then restMs for the page. done(plan) comes once, unless the
// returned function has cancelled it. env: { now(), setTimeout }
export function planInSlices(p, random, env, done, { ms = LIMIT_MS, sliceMs = 6, restMs = 10 } = {}) {
    const steps = planSteps(p, random);
    let left = ms, last = null, off = false;
    const slice = () => {
        if (off) return;
        const start = env.now();
        const r = work(steps, Math.min(sliceMs, left), env, last);
        last = r.plan;
        left -= env.now() - start;
        if (r.done || left <= 0) done(last);
        else env.setTimeout(slice, restMs);
    };
    env.setTimeout(slice, 0);
    return () => { off = true; };
}

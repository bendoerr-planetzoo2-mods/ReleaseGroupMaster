// The Group Planner's work: read each species' stored animals, plan its groups, keep the cart, and have
// the groups in it made. The page (plannerpage.js) draws it. No game imports, so Node tests it.
import { createProblem } from './model.js';
import { planInSlices, randomOf } from './plan.js';
import { shownScore } from './score.js';
import { PRICES, fewer, share } from './slots.js';

const PRICED_MS = 60;       // of work a species and price, when the slots have to be shared
export const FULL = 'No free slots', TAKEN = 'An animal is already in the cart';

const MEANS = ['longevity', 'fertility', 'immunity'];
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

// source: {
//   species() -> promise of { species: [{ id, name, picture, reserves }], slots: { used, total } },
//   read(id) -> promise of { animals: [{ id, name, female, stage, genes, exhibit, out, away }], types, pairs(a, b) },
//       one at a time; out is why an animal can't be planned, or null; away: it isn't in storage now; a
//       type is model.js's with a name
//   make(group) -> promise of { ok, why, unsure }; unsure: the game may still finish it }
// env: { now(), setTimeout, pause() (seconds between groups made), changed(what) }: 'plan' when what is
// proposed has changed, 'cart' when only the cart has
export function createPlanner(source, env) {
    let list = [];                          // the species, by name
    const slots = { used: 0, total: 0 };
    const cart = new Map();                 // key -> group
    let results = [];                       // what became of the groups in the last run: { group, ok, why }
    let making = null;                      // { total, done, group, stopping } while groups are made
    let inHand = null;                      // the group being made, a promise of its result: it goes on when the page closes
    const left = new Set();                 // the animals in groups made: for a moment the game still lists them as stored
    let first = null;                       // the species the player looks at is read first
    let status = 'loading', why = null;
    let turn = 0;                           // raised by open() and close(): older work stops

    const byId = id => list.find(s => s.id === id);
    const free = () => Math.max(0, slots.total - slots.used);

    function groupOf(s, { type, members }) {
        const animals = members.map(i => ({ ...s.problem.animals[i], shown: shownScore(s.problem.animals[i]) })).sort((a, b) => a.female - b.female || (a.name < b.name ? -1 : 1));
        const means = Object.fromEntries(MEANS.map(g => [g, mean(animals.map(a => a.genes[g] ?? 0))]));
        let sum = 0, pairs = 0;
        for (let a = 0; a < members.length; a++) for (let b = a + 1; b < members.length; b++) { sum += s.problem.pairs(members[a], members[b]); pairs += 1; }
        means.diversity = pairs ? sum / pairs : 1;
        return { key: `${s.id} ${animals.map(a => a.id).sort().join(' ')}`, species: s.id, type, animals, means, score: Math.round(mean(animals.map(a => a.shown ?? 0))) };
    }
    // The biggest groups first
    const groupsOf = (s, groups) => groups.map(g => groupOf(s, g)).sort((a, b) => b.animals.length - a.animals.length || a.score - b.score || (a.key < b.key ? -1 : 1));

    // Never comes back once open() or close() has been called: what waits for it ends there
    const plan = (s, price, ms) => new Promise(resolve => {
        const mine = turn;
        const problem = price ? createProblem({ animals: s.problem.animals, types: s.problem.types, pairs: s.problem.pairs, price }) : s.problem;
        planInSlices(problem, randomOf(s.id), env, p => { if (mine === turn) resolve(p); }, ms ? { ms } : {});
    });

    // The plans to choose from when slots are short: with a price on each slot, fewer and bigger groups.
    // Made once, for the species' own list and for All species
    async function priced(s) {
        if (!s.priced) {
            const all = [s.best];
            for (const price of PRICES) all.push(await plan(s, price, PRICED_MS));
            s.priced = all;
        }
        return s.priced;
    }
    // The best of them for each number of groups. Animals in groups made since are gone
    function byCount(s, plans) {
        const here = g => !g.members.some(i => left.has(s.problem.animals[i].id));
        return fewer(plans.map(p => ({ groups: p.groups.filter(here) })), g => s.problem.worth(g.members));
    }

    async function planSpecies(s) {
        const mine = turn;
        s.status = 'reading';
        env.changed('plan');
        let data;
        try {
            data = await source.read(s.id);
        }
        catch (e) {
            if (mine !== turn) return;
            s.status = 'failed';
            s.why = String((e && e.message) || e);
            env.changed('plan');
            return;
        }
        if (mine !== turn) return;
        const stored = data.animals.filter(a => !left.has(a.id));
        const animals = stored.filter(a => !a.out);
        s.animals = stored.filter(a => !a.away).length;
        s.out = new Map();
        for (const a of stored) if (a.out) s.out.set(a.out, (s.out.get(a.out) || 0) + 1);
        // The pair values are asked by the animals' places in the whole list
        const place = animals.map(a => data.animals.indexOf(a));
        s.problem = createProblem({ animals, types: data.types, pairs: (a, b) => data.pairs(place[a], place[b]) });
        s.status = 'planning';
        env.changed('plan');
        s.best = await plan(s, 0);
        const own = byCount(s, free() && s.best.groups.length > free() ? await priced(s) : [s.best]);
        s.own = groupsOf(s, own[Math.min(free(), own.length - 1)].groups);
        s.cut = s.own.length < s.best.groups.length;       // by too few free slots
        s.spare = animals.length - s.best.groups.reduce((n, g) => n + g.members.length, 0);
        s.status = 'ready';
        env.changed('plan');
    }

    // More groups than slots: find the ones that release the most animals
    async function shareSlots() {
        const planned = list.filter(s => s.status === 'ready' && s.best.groups.length);
        if (!free() || planned.reduce((n, s) => n + s.best.groups.length, 0) <= free()) return;
        for (const s of planned) await priced(s);
        // Groups can have been made meanwhile
        share(planned.map(s => byCount(s, s.priced)), free()).forEach((groups, i) => { planned[i].shared = groupsOf(planned[i], groups); });
        env.changed('plan');
    }

    async function open() {
        const mine = turn += 1;
        status = 'loading';
        why = null;
        results = [];
        cart.clear();
        env.changed('plan');
        // The storage is read once that group is out of it
        if (inHand) {
            const late = await inHand;
            if (mine !== turn) return;
            results = [late];
            if (late.ok || late.unsure) leave(late.group);
        }
        try {
            const r = await source.species();
            if (mine !== turn) return;
            Object.assign(slots, r.slots);
            list = r.species.map(s => ({ ...s, status: 'waiting', animals: null, own: [], shared: null, out: new Map(), spare: 0 }))
                .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
            status = 'ready';
        }
        catch (e) {
            if (mine !== turn) return;
            list = [];
            status = 'failed';
            why = String((e && e.message) || e);
        }
        env.changed('plan');
        for (;;) {
            const next = list.find(s => s.id === first && s.status === 'waiting') || list.find(s => s.status === 'waiting');
            if (!next) break;
            await planSpecies(next);
            if (mine !== turn) return;
        }
        await shareSlots();
    }

    // ----- the cart
    const inCart = g => cart.has(g.key);
    // Why a group can't go in, or null
    function blocked(g) {
        if (making) return 'Release groups are being made';
        if (cart.size >= free()) return FULL;
        const taken = new Set([...cart.values()].flatMap(x => x.animals.map(a => a.id)));
        return g.animals.some(a => taken.has(a.id)) ? TAKEN : null;
    }
    function toggle(g) {
        if (making) return;
        if (inCart(g)) cart.delete(g.key);
        else if (!blocked(g)) cart.set(g.key, g);
        env.changed('cart');
    }
    // As many as there is room for
    function addAll(groups) {
        for (const g of groups) if (!inCart(g) && !blocked(g)) cart.set(g.key, g);
        env.changed('cart');
    }
    function clear() {
        if (making) return;
        cart.clear();
        env.changed('cart');
    }

    const leave = g => { for (const a of g.animals) left.add(a.id); };
    // A made group's animals have left the storage
    function gone(g) {
        leave(g);
        slots.used += 1;
        const s = byId(g.species), ids = new Set(g.animals.map(a => a.id));
        const stays = x => !x.animals.some(a => ids.has(a.id));
        s.own = s.own.filter(stays);
        if (s.shared) s.shared = s.shared.filter(stays);
        s.animals -= g.animals.length;
    }
    const wait = seconds => new Promise(resolve => env.setTimeout(resolve, seconds * 1000));

    async function make() {
        if (making || !cart.size) return;
        const mine = turn, groups = [...cart.values()];
        results = [];
        making = { total: groups.length, done: 0, group: null, stopping: false };
        for (const g of groups) {
            if (making.stopping || mine !== turn) break;
            making.group = g;
            env.changed('cart');
            inHand = source.make(g).then(r => ({ group: g, ok: r.ok === true, why: r.why || null, unsure: r.unsure === true }),
                e => ({ group: g, ok: false, why: String((e && e.message) || e), unsure: false }));
            const r = await inHand;
            inHand = null;
            if (mine !== turn) break;
            cart.delete(g.key);
            making.done += 1;
            making.group = null;
            results.push(r);
            // Not sure counts as gone: its animals may be in a group by now
            if (r.ok || r.unsure) gone(g);
            env.changed('plan');
            if (making.done < groups.length && !making.stopping) await wait(env.pause());
        }
        making = null;
        env.changed('cart');
    }

    return {
        open, make, toggle, addAll, clear, inCart, blocked, free,
        stop() {
            if (making) making.stopping = true;
            env.changed('cart');
        },
        close() { turn += 1; },
        look(id) { first = id; },
        // what is proposed: for one species its own best plan, for all of them the plan that shares the slots
        proposed: id => (id ? byId(id).own : list.flatMap(s => s.shared || s.own)),
        ofAll: s => s.shared || s.own,
        species: () => list,
        cart: () => [...cart.values()],
        results: () => results,
        making: () => making,
        slots: () => ({ ...slots, free: free() }),
        state: () => ({ status, why }),
    };
}

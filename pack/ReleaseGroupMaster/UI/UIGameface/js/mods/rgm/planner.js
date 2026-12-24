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
    let working = null;                     // the turn that work() plans for now
    let formed = false, shared = false;     // groups were made since the lists were chosen; the slots are shared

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

    // The animals of a species that no group has taken since it was read, by their places
    const isHere = (s, i) => !left.has(s.problem.animals[i].id);
    const here = s => s.problem.animals.map((_, i) => i).filter(i => isHere(s, i));

    // Never comes back once open() or close() has been called: what waits for it ends there
    const plan = (s, price, ms) => new Promise(resolve => {
        const mine = turn, at = here(s), { animals, types, pairs } = s.problem;
        const problem = createProblem({ animals: at.map(i => animals[i]), types, pairs: (a, b) => pairs(at[a], at[b]), price });
        planInSlices(problem, randomOf(s.id), env, p => {
            if (mine === turn) resolve({ groups: p.groups.map(g => ({ type: g.type, members: g.members.map(i => at[i]) })) });
        }, ms ? { ms } : {});
    });

    // The plans to choose from when slots are short: with a price on each slot, fewer and bigger groups.
    // Made once for the species' own list and for All species, and again when groups have taken animals
    async function priced(s) {
        const n = here(s).length;
        if (s.pricedFor !== n) {
            const all = [s.best];
            for (const price of PRICES) all.push(await plan(s, price, PRICED_MS));
            s.priced = all;
            s.pricedFor = n;
        }
        return s.priced;
    }
    // The best of them for each number of groups, less the groups with animals that are gone. What the lists
    // show now comes first, so they only change for something better
    const byCount = (s, plans) => fewer([s.ownPlan, s.sharedPlan, ...plans].filter(Boolean).map(p => ({ groups: p.groups.filter(g => g.members.every(i => isHere(s, i))) })), g => s.problem.worth(g.members));

    // The best plan, when there is a slot for each of its groups
    function setBest(s, plans) {
        s.best = byCount(s, plans).pop();
        s.spare = here(s).length - s.best.groups.reduce((n, g) => n + g.members.length, 0);
    }
    // The species' own list: the best plan with no more groups than there are free slots
    async function choose(s) {
        const own = byCount(s, free() && s.best.groups.length > free() ? await priced(s) : [s.best]);
        s.ownPlan = own[Math.min(free(), own.length - 1)];
        s.own = groupsOf(s, s.ownPlan.groups);
        s.cut = s.own.length < s.best.groups.length;       // by too few free slots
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
        setBest(s, [await plan(s)]);
        await choose(s);
        s.status = 'ready';
        env.changed('plan');
    }

    // After groups are made there are fewer slots, and animals are gone
    async function renew(s) {
        // A group from another plan can have taken some of a group's animals: the others need a new one
        const broken = s.best.groups.some(g => g.members.some(i => isHere(s, i)) && !g.members.every(i => isHere(s, i)));
        setBest(s, broken ? [s.best, await plan(s)] : [s.best]);
        if (!broken && !s.cut && s.best.groups.length <= free()) return;       // its list still has them all
        await choose(s);
        env.changed('plan');
    }

    // More groups than slots: find the ones that release the most animals
    async function shareSlots() {
        const planned = list.filter(s => s.status === 'ready' && s.best.groups.length);
        const few = free() > 0 && planned.reduce((n, s) => n + s.best.groups.length, 0) > free();
        if (few) for (const s of planned) await priced(s);
        // Groups can have been made meanwhile
        const parts = few ? share(planned.map(s => byCount(s, s.priced)), free()) : [];
        for (const s of list) s.shared = null;
        parts.forEach((groups, i) => {
            planned[i].sharedPlan = { groups };
            planned[i].shared = groupsOf(planned[i], groups);
        });
        env.changed('plan');
    }

    // One thing after another, until all of it is done: the lists once a run has made groups, the species
    // that aren't planned yet, and then the slots for all of them
    async function work() {
        if (working === turn) return;       // it comes to that too
        const mine = working = turn;
        for (;;) {
            const next = list.find(s => s.id === first && s.status === 'waiting') || list.find(s => s.status === 'waiting');
            if (formed && !making) {
                formed = shared = false;
                for (const s of list) if (s.status === 'ready') await renew(s);
            }
            else if (next) await planSpecies(next);
            else if (!shared) {
                shared = true;
                await shareSlots();
            }
            else break;
            if (mine !== turn) return;
        }
        working = null;
    }

    async function open() {
        const mine = turn += 1;
        status = 'loading';
        why = null;
        formed = shared = false;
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
        await work();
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
            if (r.ok || r.unsure) {
                gone(g);
                formed = true;
            }
            env.changed('plan');
            if (making.done < groups.length && !making.stopping) await wait(env.pause());
        }
        making = null;
        env.changed('cart');
        if (mine === turn) await work();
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

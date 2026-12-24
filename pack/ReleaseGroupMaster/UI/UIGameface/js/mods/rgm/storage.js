// The Group Planner's source (planner.js): asks Lua (rgm.storage.lua, rgm.groups.lua) and gives its answers
// the planner's shape. No game imports, so Node tests it.
import { nameOf, reserveNames } from './park.js';
import { listOf } from './ui.js';

// The game's diversity of two animals: the share of their genes that differ, place by place. It counts 60
// places, and gives the page 48 of them; the other 12 were the same in every pair measured
const PLACES = 60;
export function diversityOf(a, b) {
    let n = Math.abs(a.length - b.length);
    for (let i = Math.min(a.length, b.length) - 1; i >= 0; i--) if (a[i] !== b[i]) n += 1;
    return n / PLACES;
}

const KEEP = 4;                 // the storage tag's number
const WARNINGS = { Injury: 'injured', Disease: 'sick', Pregnant: 'pregnant', OldAge: 'too old', Infertile: 'infertile', CashSeeded: 'adopted for cash', NoReleaseToWild: 'not for release' };
// Shoals count fish of any sex and need a health: this release plans none of them
const plannable = t => !t.any && !t.juveniles;

// env: { engine, translate(text) }
export function createStorage(env) {
    const waits = new Map();        // question -> { resolve, reject }
    let pause = 1.5;
    let locked = new Set();

    // Only the last question of a kind is answered, so an older one ends here
    const ask = (key, event, ...values) => new Promise((resolve, reject) => {
        settle(key, null, 'Asked again');
        waits.set(key, { resolve, reject });
        env.engine.trigger(event, ...values);
    });
    function settle(key, value, why) {
        const w = waits.get(key);
        if (!w) return;
        waits.delete(key);
        if (why) w.reject(new Error(why));
        else w.resolve(value);
    }

    env.engine.on('RGM_SpeciesList', t => {
        if (t.pause != null) pause = t.pause;
        settle('species', t, t.why);
    });
    env.engine.on('RGM_Stored', t => settle(`stock ${t.id}`, t, t.why));
    env.engine.on('RGM_Made', t => settle(`make ${t.key}`, { ok: t.ok === true, why: t.why || null, unsure: t.unsure === true }));

    return {
        pause: () => pause,
        async species() {
            const t = await ask('species', 'RGM_Species', 1);
            const list = listOf(t.species);
            locked = new Set(list.filter(s => s.locked).map(s => s.id));
            return {
                species: list.map(s => ({ id: s.id, name: nameOf(s.name, s.id, env.translate), picture: `img/AnimalThumbnails/Textures/${String(s.picture).replace(/^T/, 't')}.png`, reserves: reserveNames(s.reserves, env.translate) })),
                slots: { used: t.used, total: t.total },
            };
        },
        async read(id) {
            const t = await ask(`stock ${id}`, 'RGM_Stock', id);
            const shoals = !listOf(t.types).some(plannable);
            // Why an animal can't be planned, or null
            const outOf = a => (!a.shown ? 'not shown in Storage' : a.listed ? 'listed on the Market' : locked.has(id) ? 'of a species not researched yet' : shoals ? 'in shoals, which aren\'t planned yet'
                : a.tag === KEEP ? 'tagged Keep' : a.warning ? WARNINGS[a.warning] || 'refused by the game' : null);
            const animals = listOf(t.animals).map(a => ({ id: a.id, name: a.name, female: a.female, stage: a.stage, genes: a.genes, exhibit: false, away: a.listed === true || !a.shown, out: outOf(a) }));
            const letters = listOf(t.animals).map(a => a.letters);
            const types = listOf(t.types).filter(plannable).map(k => ({ ...k, name: nameOf(k.name, String(k.name || '').replace('WildTerritory_SocialGroupType_', ''), env.translate) }));
            return { animals, types, pairs: (a, b) => diversityOf(letters[a], letters[b]) };
        },
        make: g => ask(`make ${g.key}`, 'RGM_Make', g.key, g.species, g.type.id, g.animals.map(a => a.id).join(',')),
    };
}

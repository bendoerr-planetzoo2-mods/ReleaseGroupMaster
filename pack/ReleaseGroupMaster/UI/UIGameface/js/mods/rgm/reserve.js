// The Reserve Release page: the finished groups this reserve takes, which ones to release, and how the
// release goes. The releasing itself is Lua's (rgm.reserve.lua). No game imports, so Node tests it.
import { counted, createUi, listOf, number, RECHECK_MS, reservesText } from './ui.js';

const CREDITS = 'img/icons/Icon_ConservationCredits.svg';
// The room for the texts: the columns' widths in rgm.css, less their padding
// Wide: the reserves of a group without a state
export const ROOM = { Species: 13, Type: 11, Reserves: 20.75, State: 10, Wide: 31.3 };

// The game's picture of a species: the male's, or the one picture of a fish that lives in shoals
export const portraitOf = (species, type) => `img/AnimalThumbnails/Textures/thumbnail_${species}_${/Shoal/.test(type) ? 'u' : 'm'}_normal.png`;

// env: { document, body, ask(event, ...values), hide(), cutscene(), names: { species(row), type(row), reserves(row) },
//        setTimeout }
export function createReserve(env) {
    const ui = createUi(env);
    const { el, add } = ui;
    let rows = [];          // in the order shown
    let others = [];        // the finished groups this reserve doesn't take: { species, speciesName, typeName, animals, reserves }
    let note = 'Loading';   // instead of the rows, while there are none
    let run = null;         // { total, at, had, released, credits, stopping } while Lua releases
    let last = null;        // the last run: { total, released, credits, why, unseen }
    let shown = false;

    const rowOf = id => rows.find(r => r.id === id);
    const picked = () => rows.filter(r => r.picked);
    const free = r => !run && !r.gone;

    // ----- the page, built once and changed in place
    const main = el('RGM_main');
    const left = el('RGM_left BEAST_pane'), right = el('RGM_right');
    const count = el('BEAST_soft RGM_said');
    // The heading's box picks every group, or none when all are
    const all = ui.tickBox();
    const open = () => rows.filter(r => !r.gone);
    const allOn = () => open().length > 0 && open().every(r => r.picked);
    all.root.addEventListener('click', () => pickAll(!allOn()));
    ui.addTip(all.root, () => (run || !open().length ? null : allOn() ? 'Deselect all' : 'Select all'));
    const head = add(el('RGM_line RGM_headLine'), all.root, add(el('BEAST_tableHead RGM_head BEAST_label'), el('BEAST_cell RGM_cPicture'), el('BEAST_cell RGM_cSpecies', 'Species'),
        el('BEAST_cell RGM_cType', 'Release Group'), el('BEAST_cell RGM_cAnimals', 'Animals'), el('BEAST_cell RGM_cCredits', 'Reward'), el('BEAST_cell RGM_cReserves', 'Wildlife Reserves'), el('BEAST_cell RGM_cState')));
    const well = ui.scroller('RGM_well');
    const empty = el('RGM_empty BEAST_soft');
    add(left, add(el('RGM_line RGM_topLine'), add(el('RGM_top'), el('BEAST_title', 'Release Groups'), count)), head, well.root);

    const fact = (label, withIcon) => {
        const value = el('BEAST_strong');
        const root = add(el('RGM_fact'), el('RGM_factName', label), add(el('RGM_value'), withIcon ? ui.icon(CREDITS, 'RGM_coin') : null, value));
        return { root, set: text => ui.setText(value, text) };
    };
    const groups = fact('Release Groups'), animals = fact('Animals'), reward = fact('Reward', true);
    const go = ui.button('', () => release());
    const runTitle = el('BEAST_title');
    const fill = el('RGM_fill');
    const released = fact('Released'), earned = fact('Earned', true);
    const said = el('RGM_why');
    const stop = ui.button('BEAST_secondary', () => {
        if (!run) return;
        run.stopping = true;
        env.ask('RGM_Stop', 1);
        paint();
    });
    const runPart = add(el('RGM_run'), runTitle, add(el('RGM_track'), fill), released.root, earned.root, said);
    add(right, add(el('BEAST_pane RGM_fullPane'), add(el('RGM_paneHead'), el('BEAST_title', 'Selected')), groups.root, animals.root, reward.root, runPart,
        el('RGM_grow'), add(el('RGM_paneFoot'), go.root, stop.root)));
    add(main, left, right);
    env.body.appendChild(main);

    // What both kinds of rows show of a group
    function cells(r, room) {
        const picture = el('RGM_picture');
        picture.style.backgroundImage = `url(/${portraitOf(r.species, r.type)})`;
        const species = ui.textBox('BEAST_strong', ROOM.Species, 'bold'), type = ui.textBox('', ROOM.Type);
        species.set(r.speciesName);
        type.set(r.typeName);
        r.suits = ui.textBox('', room);
        return [add(el('BEAST_cell RGM_cPicture'), picture), add(el('BEAST_cell RGM_cSpecies'), species.root), add(el('BEAST_cell RGM_cType'), type.root),
            el('BEAST_cell RGM_cAnimals', number(r.animals))];
    }
    function setReserves(r) {
        const { text, tip } = reservesText(r.reserves);
        r.suits.set(text, tip);
    }
    function buildRow(r) {
        r.root = el('BEAST_row RGM_row');
        r.tick = ui.tickBox();
        r.line = add(el('RGM_line RGM_rowLine'), r.tick.root, r.root);
        r.worth = el('BEAST_strong');
        r.coin = ui.icon(CREDITS, 'RGM_coin');
        r.said = ui.textBox('RGM_state', ROOM.State);
        add(r.root, ...cells(r, ROOM.Reserves), add(el('BEAST_cell RGM_cCredits'), r.worth, r.coin), add(el('BEAST_cell RGM_cReserves'), r.suits.root), add(el('BEAST_cell RGM_cState'), r.said.root));
        r.line.addEventListener('click', () => {
            if (!free(r)) return;
            r.picked = !r.picked;
            paint();
        });
    }

    // A group for another reserve: no box, no reward
    function otherRow(r) {
        const box = ui.tickBox();
        ui.setClass(box.root, 'RGM_noTick', true);
        const root = add(el('BEAST_row BEAST_off RGM_row RGM_other'), ...cells(r, ROOM.Wide), el('BEAST_cell RGM_cCredits'), add(el('BEAST_cell RGM_cReserves RGM_wide'), r.suits.root));
        setReserves(r);
        return add(el('RGM_line RGM_rowLine'), box.root, root);
    }

    const STATES = { releasing: () => 'Releasing', released: () => 'Released', failed: r => r.why };
    function paintRow(r) {
        ui.setClass(r.root, 'BEAST_on', r.picked);
        ui.setClass(r.root, 'BEAST_off', r.gone);
        ui.setClass(r.line, 'RGM_free', free(r));
        // The game restyles only what a class is set on, not what is inside it
        ui.setClass(r.coin, 'RGM_lit', r.picked);
        r.tick.set(r.picked);
        ui.setClass(r.tick.root, 'RGM_noTick', r.gone);
        ui.setClass(r.said.root, 'BEAST_good', r.state === 'released');
        ui.setClass(r.said.root, 'BEAST_bad', r.state === 'failed');
        ui.setText(r.worth, r.credits == null ? '–' : number(r.credits));
        setReserves(r);
        r.said.set(r.state ? STATES[r.state](r) : '');
    }

    function paint() {
        const p = picked();
        ui.setText(count, rows.length ? counted(open().length, 'group') : '');
        all.set(allOn());
        ui.setClass(all.root, 'RGM_free', !run && open().length > 0);
        for (const r of rows) paintRow(r);
        groups.set(number(p.length));
        animals.set(number(p.reduce((n, r) => n + r.animals, 0)));
        // One unknown makes the sum unknown
        reward.set(p.some(r => r.credits == null) ? '–' : number(p.reduce((n, r) => n + r.credits, 0)));
        go.set({ label: p.length ? `Release ${counted(p.length, 'group')}` : 'Release', disabled: !!run || !p.length });
        const show = run || last;
        ui.setClass(runPart, 'RGM_off', !show);
        ui.setClass(go.root, 'RGM_off', !!run);
        ui.setClass(stop.root, 'RGM_off', !run);
        if (!show) return;
        ui.setText(runTitle, run ? `Releasing ${number(Math.max(1, run.at))} of ${number(run.total)}` : 'Last release');
        fill.style.width = `${Math.round((100 * (run ? Math.max(0, run.at - 1) : show.released)) / show.total)}%`;
        released.set(`${number(show.released)} of ${number(show.total)}`);
        earned.set(number(show.credits));
        const why = run ? '' : ({ stopped: 'Stopped', silent: 'The game gave no answer' }[last.why] || '');
        ui.setText(said, why);
        // A text once written leaves its line behind when it goes
        ui.setClass(said, 'RGM_off', !why);
        stop.set({ label: run && run.stopping ? 'Stopping' : 'Stop', disabled: !run || run.stopping });
    }

    function draw() {
        ui.clear(well.content);
        const by = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
        for (const list of [rows, others]) list.sort((a, b) => by(a.speciesName, b.speciesName) || by(a.typeName, b.typeName) || (b.credits || 0) - (a.credits || 0) || by(a.id, b.id));
        for (const r of rows) {
            if (!r.root) buildRow(r);
            well.content.appendChild(r.line);
        }
        if (!rows.length) well.content.appendChild(empty);
        if (others.length) well.content.appendChild(el('RGM_group BEAST_label BEAST_soft', `${counted(others.length, 'group')} this reserve doesn\'t take`));
        for (const r of others) well.content.appendChild(otherRow(r));
        ui.setText(empty, note);
        paint();
        well.update();
    }

    function pickAll(on) {
        if (run) return;
        for (const r of open()) r.picked = on;
        paint();
    }

    function release() {
        const p = picked();
        // The last run's marks go
        for (const r of rows) if (!r.gone) r.state = '';
        run = { total: p.length, at: 0, had: new Set(), released: 0, credits: 0, stopping: false };
        last = null;
        const cutscene = env.cutscene();
        env.ask('RGM_Release', p.map(r => r.id).join(','), cutscene);
        paint();
        // The page would cover the cutscene
        if (cutscene) env.hide();
    }

    // ----- from Lua
    function onGroups(t) {
        if (t.why) {
            note = t.why;
            if (!rows.length) draw();
            return;
        }
        const list = listOf(t.groups);
        const old = new Map(rows.map(r => [r.id, r]));
        const known = new Map(others.map(r => [r.id, r.reserves]));
        others = list.filter(g => !g.ok).map(g => ({ id: g.id, species: g.species, type: g.type, animals: g.animals, speciesName: env.names.species(g), typeName: env.names.type(g),
            reserves: env.names.reserves(g) || known.get(g.id) || null }));
        rows = list.filter(g => g.ok).map(g => {
            const r = old.get(g.id) || { id: g.id, species: g.species, type: g.type, animals: g.animals, speciesName: env.names.species(g), typeName: env.names.type(g), reserves: null, credits: null, picked: false, state: '' };
            old.delete(g.id);
            // Lua leaves the reward and the reserves out just after a release
            if (g.credits != null) r.credits = g.credits;
            r.reserves = env.names.reserves(g) || r.reserves;
            return r;
        });
        // A group with a result stays in sight until the page is opened again
        for (const r of old.values()) {
            if (!r.state) continue;
            r.gone = true;
            r.picked = false;
            rows.push(r);
            others = others.filter(o => o.id !== r.id);
        }
        note = others.length ? 'This reserve takes none of your release groups' : 'No finished release groups';
        draw();
    }

    function onGroup(t) {
        const r = rowOf(t.id);
        // Lua turns a group away without a word before: its first word is its turn
        if (run) run.at = run.had.add(t.id).size;
        if (run && t.state === 'released') {
            run.released += 1;
            run.credits += t.credits || 0;
        }
        if (r) {
            r.state = t.state;
            r.why = t.why;
            if (t.credits != null) r.credits = t.credits;
            if (t.state !== 'releasing') r.picked = false;
            if (t.state === 'released') r.gone = true;
            if (t.state === 'releasing') well.reveal(r.line);
        }
        paint();
    }

    function onDone(t) {
        const total = run ? run.total : t.released;
        run = null;
        last = { total: Math.max(1, total), released: t.released, credits: t.credits, why: t.why, unseen: !shown };
        for (const r of rows) if (r.state === 'releasing') r.state = '';
        paint();
    }

    function show() {
        shown = true;
        if (!run) {
            // A run that ended with the page shut, as with the cutscene, shows its results first
            if (last && last.unseen) last.unseen = false;
            else {
                rows = rows.filter(r => !r.gone);
                for (const r of rows) r.state = '';
                last = null;
            }
            env.ask('RGM_List', 1);
        }
        draw();
        // The player's Font Size can have changed, and a page just shown isn't laid out yet
        for (const ms of RECHECK_MS) {
            env.setTimeout(() => {
                ui.measure(main);
                for (const r of rows) for (const x of [...(r.names || []), ...(r.said ? [r.said] : [])]) x.again();
            }, ms);
        }
    }

    function hide() {
        shown = false;
        ui.hideTip();
    }

    return { show, hide, onGroups, onGroup, onDone };
}

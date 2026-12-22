// The Group Planner page: the species on the left, the release groups proposed in the middle, the cart on
// the right. planner.js does the work. No game imports, so Node tests it.
import { counted, createUi, levelOf, number, RECHECK_MS, reservesText } from './ui.js';
import { textEm } from './text.js';

const LIMITS = [
    ['longevity', 'Longevity', 'img/icons/IconLongevity.svg'],
    ['fertility', 'Fertility', 'img/icons/IconFertility.svg'],
    ['immunity', 'Immunity', 'img/icons/IconImmunity.svg'],
    ['diversity', 'Genetic Diversity', 'img/icons/Icon_GeneticDiversity.svg'],
];
const RESERVE = 'img/icons/IconReleaseToWild.svg';
const SEX = { male: 'img/icons/IconMale.svg', female: 'img/icons/IconFemale.svg' };
// The room for the texts: rgm.css's widths, less their padding
export const ROOM = { species: 7.6, type: 17, member: 6.4, line: 18.6, cartName: 13, top: 50, section: 56 };
export const percent = v => `${Math.round(v * 100)}%`;
const LINES = { waiting: () => 'Waiting', reading: () => 'Reading', planning: () => 'Planning', failed: () => 'Not read',
    ready: s => (s.shown ? counted(s.shown, 'group') : s.own.length || s.cut ? 'No free slot' : 'No group') };

// env: { document, body, setTimeout }; planner: planner.js's
export function createPlannerPage(planner, env) {
    const ui = createUi(env);
    const { el, add } = ui;
    let chosen = null;          // a species, or null: all of them
    let query = '';             // the species' search
    let cards = [];             // the proposed groups on the page: { group, paint() }

    // ----- the page, built once
    const main = el('RGM_main');
    const find = ui.search('Species Search', text => {
        query = text;
        drawSpecies();
    });
    const speciesWell = ui.scroller('RGM_spWell');
    const top = el('RGM_top');
    const every = ui.button('BEAST_secondary', () => planner.addAll(planner.proposed(chosen)));
    const groupsWell = ui.scroller('RGM_well');
    const foot = el('RGM_foot BEAST_soft');
    const slotsText = el('BEAST_strong');
    const slotsFill = el('RGM_fill'), slotsNew = el('RGM_fill RGM_fillNew');
    const cartTitle = el('BEAST_title'), cartFacts = el('BEAST_soft RGM_said');
    const clear = ui.button('BEAST_secondary', () => planner.clear());
    const cartWell = ui.scroller('RGM_cards');
    const form = ui.button('', () => planner.make());
    const stop = ui.button('BEAST_secondary', () => planner.stop());
    every.set({ label: 'Add all' });
    clear.set({ label: 'Clear' });
    add(main,
        add(el('RGM_side BEAST_pane'), find, speciesWell.root),
        add(el('RGM_left BEAST_pane'), add(el('RGM_line RGM_topLine'), top, every.root), groupsWell.root, foot),
        add(el('RGM_right RGM_cart'),
            add(el('RGM_room'), el('BEAST_strong', 'Release group slots'), add(el('RGM_track'), slotsFill, slotsNew), slotsText),
            add(el('BEAST_pane RGM_fullPane'), add(el('RGM_paneHead'), cartTitle, cartFacts, clear.root), cartWell.root, add(el('RGM_paneFoot'), form.root, stop.root))));
    env.body.appendChild(main);

    // ----- the species
    function speciesRow(s, name, line, count, pick) {
        const on = s ? chosen === s.id : chosen == null;
        const row = el(`RGM_sp${on ? ' RGM_spOn' : ''}`);
        const art = el(s ? 'RGM_spArt' : 'RGM_spAll');
        art.style.backgroundImage = `url(/${s ? s.picture : 'img/icons/IconAnimals.svg'})`;
        const title2 = ui.textBox('RGM_spName', ROOM.species, 'bold'), under = ui.textBox('RGM_spLine', ROOM.species);
        title2.set(name);
        under.set(line);
        add(row, el('RGM_spPill'), add(el('RGM_spPicture'), add(el('RGM_spSticker'), el('RGM_spShape')), art),
            add(el('RGM_spInner'), add(el('RGM_spWords'), title2.root, under.root), el('RGM_spCount', count == null ? '' : number(count))));
        row.addEventListener('click', pick);
        return row;
    }
    function drawSpecies() {
        ui.clear(speciesWell.content);
        const list = planner.species();
        const pick = id => () => {
            chosen = id;
            if (id) planner.look(id);
            draw();
        };
        for (const s of list) s.shown = planner.ofAll(s).length;
        const busy = list.filter(s => s.status !== 'ready' && s.status !== 'failed').length;
        const n = list.reduce((a, s) => a + s.shown, 0);
        const wanted = query.trim().toLowerCase();
        const shown = list.filter(s => s.name.toLowerCase().includes(wanted));
        if (!wanted) speciesWell.content.appendChild(speciesRow(null, 'All species', busy ? `${number(list.length - busy)} of ${number(list.length)} planned` : counted(n, 'group'), list.reduce((a, s) => a + (s.animals || 0), 0), pick(null)));
        for (const s of shown) speciesWell.content.appendChild(speciesRow(s, s.name, LINES[s.status](s), s.animals, pick(s.id)));
        if (wanted && !shown.length) speciesWell.content.appendChild(el('RGM_empty BEAST_soft', 'No species match'));
        speciesWell.update();
    }

    // ----- the proposed groups
    // lit: takes the parts that turn white on a picked card. The game restyles only what a class is set
    // on, not what is inside it
    function member(a, lit) {
        const name = ui.textBox('RGM_memberName', ROOM.member);
        name.set(a.name);
        const sex = ui.icon(SEX[a.female ? 'female' : 'male'], a.female ? 'RGM_female' : 'RGM_male');
        lit.push(sex);
        return add(el('RGM_member'), sex, name.root, el('RGM_memberScore BEAST_strong', a.shown == null ? '–' : String(a.shown)));
    }
    function limits(g, lit) {
        const box = el('RGM_limits');
        for (const [key, name, src] of LIMITS) {
            if (!g.type[key]) continue;
            const sign = ui.icon(src, 'RGM_limitIcon'), least = el('BEAST_faint RGM_limitMin', percent(g.type[key]));
            // The game has colors for a gene, none for the diversity
            const has = el(`BEAST_strong${key === 'diversity' ? '' : ` ${levelOf(g.means[key])}`}`, percent(g.means[key]));
            lit.push(sign, least, has);
            const l = add(el('RGM_limit'), sign, has, least);
            box.appendChild(ui.addTip(l, () => `${name} ${percent(g.means[key])}, at least ${percent(g.type[key])}`));
        }
        return box;
    }
    function card(g) {
        const box = el('RGM_card');
        const type = ui.textBox('BEAST_strong RGM_typeName', ROOM.type, 'bold');
        type.set(g.type.name);
        const tick = ui.tickBox();
        const lit = [];
        const members = el('RGM_members');
        for (const a of g.animals) members.appendChild(member(a, lit));
        add(box, add(el('RGM_cardType'), type.root, limits(g, lit)), members, ui.addTip(el('RGM_cardScore', String(g.score)), () => 'Average gene score'));
        const root = add(el('RGM_line RGM_cardLine'), tick.root, box);
        root.addEventListener('click', () => planner.toggle(g));
        // Why it can't be added, while it can't
        ui.addTip(root, () => (planner.inCart(g) ? null : planner.blocked(g)));
        return {
            group: g, root,
            paint() {
                const on = planner.inCart(g);
                ui.setClass(box, 'RGM_cardOn', on);
                ui.setClass(root, 'RGM_cardOff', !on && !!planner.blocked(g));
                tick.set(on);
                for (const e of lit) ui.setClass(e, 'RGM_lit', on);
            },
        };
    }
    // Why animals stay in storage, for one species
    function left(s) {
        const parts = [...s.out].map(([reason, n]) => `${number(n)} ${reason}`);
        if (s.spare) parts.push(`${number(s.spare)} ${s.spare === 1 ? 'fits' : 'fit'} no group`);
        return parts.length ? `Left out: ${parts.join(' · ')}` : '';
    }
    // A species' name with its picture, what is planned of it, and the reserves that suit it. room: the line's
    function heading(e, s, groups, animals, room) {
        ui.clear(e);
        const facts = groups ? `${counted(groups, 'group')} · ${counted(animals, 'animal')}` : '';
        add(e, s ? ui.portrait(s.picture) : null, el('BEAST_title', s ? s.name : 'All species'), el('BEAST_soft RGM_said', facts));
        const suits = reservesText(s && s.reserves);
        if (suits.text) {
            // Less the picture, the gaps and the sign
            const text = ui.textBox('', room - 6 - textEm(s.name, 'bold') * 1.1112 - textEm(facts, 'regular'));
            text.set(suits.text, suits.tip);
            add(e, ui.icon(RESERVE, 'RGM_reserveIcon'), text.root);
        }
        return e;
    }
    function drawGroups() {
        ui.clear(groupsWell.content);
        cards = [];
        const state = planner.state();
        const list = planner.species().filter(s => !chosen || s.id === chosen);
        for (const s of list) {
            const groups = chosen ? planner.proposed(s.id) : planner.ofAll(s);
            if (!chosen && !groups.length) continue;
            const animals = groups.reduce((n, g) => n + g.animals.length, 0);
            if (!chosen) groupsWell.content.appendChild(heading(el('RGM_section'), s, groups.length, animals, ROOM.section));
            for (const g of groups) {
                const c = card(g);
                cards.push(c);
                groupsWell.content.appendChild(c.root);
            }
        }
        const one = chosen ? list[0] : null;
        if (!cards.length) {
            const busy = state.status === 'loading' || list.some(s => s.status !== 'ready' && s.status !== 'failed');
            const words = state.status === 'failed' ? state.why : one && one.status === 'failed' ? one.why : busy ? 'Planning' : list.some(s => s.cut) ? 'No free slots' : 'No release group can be made';
            groupsWell.content.appendChild(el('RGM_empty BEAST_soft', words));
        }
        heading(top, one, cards.length, cards.reduce((a, c) => a + c.group.animals.length, 0), ROOM.top);
        ui.setText(foot, one && one.status === 'ready' ? left(one) : '');
        ui.setClass(foot, 'RGM_off', !foot.textContent);
        groupsWell.update();
    }

    // ----- the cart
    function cartCard(g, state, words, onRemove) {
        const species = planner.species().find(s => s.id === g.species);
        const name = ui.textBox('BEAST_strong RGM_cartName', ROOM.cartName, 'bold');
        const under = ui.textBox(`RGM_cartLine ${state === 'failed' ? 'BEAST_bad' : state === 'made' ? 'BEAST_good' : 'BEAST_soft'}`, ROOM.line);
        name.set(species ? species.name : g.species);
        under.set(words || g.type.name);
        const root = add(el('RGM_cartCard'), add(el('RGM_cartTop'), name.root, el('BEAST_soft', counted(g.animals.length, 'animal'))), under.root);
        if (onRemove) {
            ui.setClass(root, 'RGM_free', true);
            root.addEventListener('click', onRemove);
            ui.addTip(root, () => 'Click to remove');
        }
        return root;
    }
    function drawCart() {
        const cart = planner.cart(), making = planner.making(), slots = planner.slots(), results = planner.results();
        ui.clear(cartWell.content);
        for (const r of results) cartWell.content.appendChild(cartCard(r.group, r.ok ? 'made' : 'failed', r.ok ? `${r.group.type.name} · Formed` : r.why));
        for (const g of cart) cartWell.content.appendChild(cartCard(g, '', making && making.group === g ? 'Forming' : null, making ? null : () => planner.toggle(g)));
        cartWell.update();
        ui.setText(slotsText, `${number(slots.used + (making ? 0 : cart.length))}/${number(slots.total)}`);
        const full = slots.total > 0 && slots.used >= slots.total;
        ui.setClass(slotsText, 'BEAST_bad', full);
        ui.setClass(slotsFill, 'RGM_fillFull', full);
        const share = n => `${slots.total ? (100 * n) / slots.total : 0}%`;
        slotsFill.style.width = share(slots.used);
        slotsNew.style.width = share(cart.length);
        ui.setText(cartTitle, making ? `Forming ${number(Math.min(making.done + 1, making.total))} of ${number(making.total)}` : 'Cart');
        ui.setText(cartFacts, cart.length && !making ? `${counted(cart.length, 'group')} · ${counted(cart.reduce((n, g) => n + g.animals.length, 0), 'animal')}` : '');
        clear.set({ label: 'Clear', disabled: !!making || !cart.length });
        form.set({ label: cart.length ? `Form ${counted(cart.length, 'group')}` : 'Form', disabled: !!making || !cart.length });
        ui.setClass(form.root, 'RGM_off', !!making);
        ui.setClass(stop.root, 'RGM_off', !making);
        stop.set({ label: making && making.stopping ? 'Stopping' : 'Stop', disabled: !making || making.stopping });
        const open = planner.proposed(chosen).filter(g => !planner.inCart(g));
        every.set({ label: 'Add all', disabled: !open.some(g => !planner.blocked(g)) });
        for (const c of cards) c.paint();
    }

    function draw() {
        if (chosen && !planner.species().some(s => s.id === chosen)) chosen = null;
        drawSpecies();
        drawGroups();
        drawCart();
    }

    return {
        // what: planner.js's changed()
        changed: what => (what === 'cart' ? drawCart() : draw()),
        show() {
            draw();
            // The player's Font Size can have changed, and a page just shown isn't laid out yet
            for (const ms of RECHECK_MS) env.setTimeout(() => ui.measure(main), ms);
            planner.open();
        },
        hide() {
            ui.hideTip();
            planner.close();
        },
    };
}

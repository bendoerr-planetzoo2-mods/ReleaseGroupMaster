// The pieces the pages are made of, in the game's look, on BEAST's shared classes (fieldkit.css).
// After Zoo Breeding Master's, and the check box after Trade Center Master's. No game imports, so Node
// tests it.
import { fitTextEm, textEm } from './text.js';

export const RECHECK_MS = [0, 60, 250, 800];    // the game lays a new box out later: measure again then
export const WHEEL_PX = 90;
const THUMB_MIN = 0.2;
const SPARE_EM = 0.1;                           // the font's widths are within about 1%
const TIP_REM = 28;                             // rgm.css's widest tooltip
const SEARCH_MS = 250;                          // after the last key

// Lua's empty table can arrive as an object
export const listOf = v => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []));
export const number = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const counted = (n, one) => `${number(n)} ${one}${n === 1 ? '' : 's'}`;

// The game's colors for a gene: under a third is bad, from two thirds good
export const levelOf = v => (v < 0.33 ? 'BEAST_bad' : v >= 0.66 ? 'BEAST_good' : 'BEAST_warn');

// The wildlife reserves that suit a species: their names, and a tooltip. names: a list, or null (not known)
export const reservesText = names => (!names ? { text: '', tip: null } : names.length ? { text: names.join(' · '), tip: 'Suitable Wildlife Reserves' }
    : { text: 'No Wildlife Reserve', tip: 'Conservation Projects or Quick Release only' });

// The scrollbar's thumb, as shares of its track
export function thumbOf(view, total, top) {
    if (!(view > 0) || !(total > view + 1)) return { show: false, size: 1, at: 0 };
    const size = Math.max(THUMB_MIN, Math.min(1, view / total));
    return { show: true, size, at: Math.max(0, Math.min(1, (top || 0) / (total - view))) * (1 - size) };
}

// env: { document, setTimeout }
export function createUi(env) {
    const doc = env.document;

    function el(cls, text) {
        const e = doc.createElement('div');
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }
    function add(parent, ...children) {
        for (const c of children) if (c) parent.appendChild(c);
        return parent;
    }
    const clear = e => { while (e.firstChild) e.removeChild(e.firstChild); };
    // Only a change is written
    const setText = (e, text) => { if (e.textContent !== text) e.textContent = text; };
    const setClass = (e, cls, on) => { if (e.classList.contains(cls) !== !!on) e.classList[on ? 'add' : 'remove'](cls); };

    function icon(src, cls = '') {
        const i = el(`BEAST_icon${cls ? ` ${cls}` : ''}`);
        i.style.backgroundImage = `url(/${src})`;
        return i;
    }

    // Boxes are in rem and text in em, and the player's Font Size sets how many em a rem holds. Two
    // boxes stay on the page to measure it. Until they are laid out they read 0, and 1 stands: the
    // least there can be, so no text runs over.
    let emPerRem = 1;
    let remPx = 18;
    let probes = null;
    function measure(host) {
        if (!probes) {
            probes = [el('RGM_probeRem'), el('RGM_probeEm')];
            add(host, ...probes);
        }
        const [r, m] = probes.map(e => (e.getBoundingClientRect ? e.getBoundingClientRect().width : 0));
        if (r > 0 && m > 0) {
            emPerRem = r / m;
            remPx = r / 10;
        }
        return emPerRem;
    }
    const fit = (text, rem, weight = 'regular') => fitTextEm(text, rem * emPerRem - SPARE_EM, weight);

    // One tooltip, under what the mouse is over, or over it in the page's lowest quarter
    let tip = null;
    let tipOf = null;       // what it is of, while it shows
    const hideTip = () => {
        if (tip) setClass(tip, 'RGM_tipOn', false);
        tipOf = null;
    };
    const onPage = e => { while (e && e !== doc.body) e = e.parentNode; return !!e; };
    function addTip(target, words) {
        target.addEventListener('mouseenter', () => {
            const text = words();
            if (!text) return;
            if (!tip) {
                tip = el('RGM_tip');
                doc.body.appendChild(tip);
                // A part drawn anew under the mouse says nothing when the mouse leaves it
                doc.body.addEventListener('mousemove', () => { if (tipOf && !onPage(tipOf)) hideTip(); });
            }
            tip.textContent = text;
            const r = target.getBoundingClientRect ? target.getBoundingClientRect() : null;
            const page = doc.body.getBoundingClientRect ? doc.body.getBoundingClientRect() : null;
            if (r && page) {
                const over = r.bottom > page.top + page.height * 0.75;
                tip.style.top = over ? 'auto' : `${Math.round(r.bottom + 4)}px`;
                tip.style.bottom = over ? `${Math.round(page.bottom - r.top + 4)}px` : 'auto';
                // Its own box isn't laid out yet, so its width comes from its words
                const wide = Math.min(TIP_REM, textEm(text, 'regular') / emPerRem + 1.2) * remPx;
                tip.style.left = `${Math.round(Math.max(page.left, Math.min(r.left, page.right - wide)))}px`;
            }
            setClass(tip, 'RGM_tipOn', true);
            tipOf = target;
        });
        target.addEventListener('mouseleave', hideTip);
        target.addEventListener('mousedown', hideTip);
        return target;
    }
    // A text cut to its room. set(text, tip) writes it; while it is cut the whole text is the tooltip, else tip
    function textBox(cls, rem, weight = 'regular') {
        const root = el(cls);
        let full = '', other = null;
        const set = (text, tip2 = null) => {
            full = text == null ? '' : String(text);
            other = tip2;
            setText(root, fit(full, rem, weight));
        };
        addTip(root, () => (root.textContent !== full ? full : other));
        return { root, set, again: () => set(full, other) };
    }

    // set({ label, disabled }) changes it in place: a button drawn anew between its press and its
    // release loses the click
    function button(cls, onClick) {
        const root = el(`BEAST_button${cls ? ` ${cls}` : ''}`);
        let off = false;
        root.addEventListener('click', () => { if (!off) onClick(); });
        return {
            root,
            set({ label, disabled = false }) {
                off = disabled;
                setText(root, label);
                setClass(root, 'BEAST_disabled', off);
            },
        };
    }

    // The game's check box. set(on) changes it in place
    function tickBox() {
        const root = el('RGM_tick'), fill = el('RGM_tickFill');
        add(root, add(el('RGM_tickBox'), el('RGM_tickFrame'), fill));
        return { root, set: on => setClass(fill, 'RGM_ticked', on) };
    }

    // A species' picture in a circle, before its name
    function portrait(picture) {
        const e = el('RGM_portrait');
        e.style.backgroundImage = `url(/${picture})`;
        return e;
    }

    // The game's search field. set(text) runs a moment after the last key. Enter and Esc take the caret out
    // and keep the text, as the game's do
    function search(prompt, set) {
        const root = el('RGM_search');
        const input = doc.createElement('input');
        input.className = 'RGM_searchInput';
        input.type = 'text';
        input.value = '';
        input.maxLength = 40;
        const wipe = el('RGM_searchClear');
        const back = el('RGM_searchFill'), frame = el('RGM_searchFrame'), words = el('RGM_searchPrompt', prompt);
        add(root, back, frame, el('RGM_searchIcon'), words, input, wipe);
        let last = '', seq = 0;
        const mark = () => {
            for (const e of [back, words, wipe]) setClass(e, 'RGM_hasText', !!input.value);
        };
        const apply = () => {
            seq += 1;
            mark();
            if (input.value === last) return;
            last = input.value;
            set(last);
        };
        input.addEventListener('input', () => {
            mark();
            seq += 1;
            const mine = seq;
            env.setTimeout(() => { if (mine === seq) apply(); }, SEARCH_MS);
        });
        input.addEventListener('keydown', e => {
            const enter = e.key === 'Enter' || e.keyCode === 13;
            if (!enter && e.key !== 'Escape' && e.keyCode !== 27) return;
            e.stopPropagation();
            if (enter) apply();
            input.blur();
        });
        // The game restyles only what a class is set on, so each part gets it
        const focus = on => { for (const e of [root, back, frame]) setClass(e, 'RGM_focused', on); };
        input.addEventListener('focus', () => focus(true));
        input.addEventListener('blur', () => focus(false));
        wipe.addEventListener('click', () => {
            input.value = '';
            apply();
        });
        return root;
    }

    // A box that scrolls by the wheel, with the game's scrollbar while its content is taller
    function scroller(cls) {
        const root = el(`RGM_scroll ${cls}`);
        const view = el('RGM_view'), content = el('RGM_content');
        const bar = el('RGM_bar'), thumb = el('RGM_thumb');
        add(root, add(view, content), add(bar, thumb));
        const box = e => (e.getBoundingClientRect ? e.getBoundingClientRect() : { top: 0, bottom: 0, height: 0 });
        function draw() {
            const t = thumbOf(box(view).height, view.scrollHeight || 0, view.scrollTop || 0);
            setClass(bar, 'RGM_barOn', t.show);
            thumb.style.top = `${(t.at * 100).toFixed(2)}%`;
            thumb.style.height = `${(t.size * 100).toFixed(2)}%`;
        }
        function to(top) {
            view.scrollTop = Math.max(0, Math.min(Math.max(0, (view.scrollHeight || 0) - box(view).height), top));
            draw();
        }
        view.addEventListener('wheel', e => {
            e.preventDefault();
            e.stopPropagation();
            hideTip();
            to((view.scrollTop || 0) + (e.deltaY > 0 ? WHEEL_PX : -WHEEL_PX));
        });
        return {
            root, content,
            update: () => { for (const ms of RECHECK_MS) env.setTimeout(draw, ms); },
            // Bring a child into view
            reveal(e) {
                const v = box(view), r = box(e);
                if (r.top < v.top) to((view.scrollTop || 0) - (v.top - r.top));
                else if (r.bottom > v.bottom) to((view.scrollTop || 0) + (r.bottom - v.bottom));
            },
        };
    }

    return { el, add, clear, setText, setClass, icon, measure, fit, addTip, hideTip, textBox, button, tickBox, portrait, search, scroller };
}

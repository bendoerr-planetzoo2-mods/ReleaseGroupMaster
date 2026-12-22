// The Group Planner's button on the Release Groups tab, first in the right side of its header, before the
// slots bar. After Trade Center Master's toolbar.js: a copy of the header's own white round button, so its
// look, hover and size are the game's. No game imports, so Node tests it.
export const TAB = 'AnimalMarketReleaseGroups_root';
const HOST = 'AnimalMarketReleaseGroups_rightSideHeader', FILTERS = 'AnimalMarketReleaseGroups_headerFilters';
const PASSING = ['hover', 'down', 'focused', 'disabled', 'toggled'];

function each(e, fn) {
    fn(e);
    for (const c of Array.from(e.children || [])) each(c, fn);
}

// env: { document, icon, label, onClick() }
export function createHeader(env) {
    const doc = env.document;
    const groups = new WeakMap();   // a header -> our element, kept because the game takes it out as it redraws
    let tip = null;

    function make(cls, ...children) {
        const e = doc.createElement('div');
        e.className = cls;
        for (const c of children) e.appendChild(c);
        return e;
    }
    // The game's own tooltip (Tooltip.js), under the button's left
    function showTip(button, on) {
        if (!tip) {
            const label = make('Tooltip_label');
            label.textContent = env.label;
            tip = make('RGM_gameTip', make('Tooltip_root positionTop hasBody', make('Tooltip_content positionTop hasBody',
                make('Tooltip_bg positionTop hasBody'), make('Tooltip_border positionTop hasBody'), make('Tooltip_body positionTop hasBody', label))));
        }
        if (on && button.getBoundingClientRect) {
            const r = button.getBoundingClientRect();
            tip.style.left = `${Math.round(r.right)}px`;
            tip.style.top = `${Math.round(r.top)}px`;
        }
        if (on) doc.body.appendChild(tip);
        else if (tip.parentNode) tip.parentNode.removeChild(tip);
    }
    const hover = (button, on) => {
        each(button, e => e.classList[on ? 'add' : 'remove']('hover'));
        showTip(button, on);
    };

    function build(filters) {
        const white = Array.from(filters.querySelectorAll('.Button_root')).find(b => b.classList.contains('round40') && b.classList.contains('white'));
        if (!white) return null;
        const button = white.cloneNode(true);
        each(button, e => { for (const c of PASSING) e.classList.remove(c); });
        const icon = button.querySelector('.Button_icon');
        if (icon) icon.style.backgroundImage = `url(/${env.icon})`;
        button.addEventListener('mouseenter', () => hover(button, true));
        button.addEventListener('mouseleave', () => hover(button, false));
        button.addEventListener('click', () => {
            // The page covers the button, so its mouseleave never comes
            hover(button, false);
            env.onClick();
        });
        return make('RGM_header', button);
    }

    // After each update of the tab's component
    return function keep(root) {
        const host = root.querySelector(`.${HOST}`), filters = root.querySelector(`.${FILTERS}`);
        if (!host || !filters) return;
        const group = groups.get(host) || build(filters);
        if (!group) return;
        groups.set(host, group);
        if (host.firstChild !== group) host.insertBefore(group, host.firstChild);
    };
}

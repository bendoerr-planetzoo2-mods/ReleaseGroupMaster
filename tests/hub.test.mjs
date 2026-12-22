// The hub's side: the button on the Release Groups tab, and the page it opens
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeDocument } from './helpers/dom.mjs';
const { install } = await import('../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/hub.js');

// The header as the game draws it, and the few calls the button uses that the stand-in page lacks
function dress(n) {
    n.querySelectorAll = s => n.all(s.slice(1)).map(dress);
    n.querySelector = s => n.querySelectorAll(s)[0] || null;
    n.insertBefore = (c, before) => {
        n.appendChild(c);
        n.children.splice(n.children.indexOf(c), 1);
        n.children.splice(before ? n.children.indexOf(before) : n.children.length, 0, c);
    };
    return n;
}
function open(o = {}) {
    const document = fakeDocument(), asked = [], on = {}, shown = [];
    const make = (cls, ...children) => {
        const e = document.createElement('div');
        e.className = cls;
        for (const c of children) e.appendChild(c);
        e.cloneNode = () => dress(make(e.className, ...e.children.map(c => c.cloneNode())));
        return dress(e);
    };
    const button = cls => make(`Button_root ${cls}`, make(`Button_icon ${cls}`));
    // The classes as the game has them on this tab
    const filters = make('AnimalMarketReleaseGroups_headerFilters', ...(o.noWhite ? [] : [button('round roundInputIconOutsideTop white hover toggled')]), button('round40 secondary roundInputIconOutsideTop disabled'));
    const bar = make('CapacityBar_root'), right = make('AnimalMarketReleaseGroups_rightSideHeader', bar);
    const root = make('AnimalMarketReleaseGroups_root', filters, right);
    let after, show, hide;
    install({
        engine: { on: (e, fn) => { on[e] = fn; }, trigger: (...a) => asked.push(a) }, document,
        page: { body: document.createElement('div'), show: () => { shown.push('show'); show(); }, onShow: fn => { show = fn; }, onHide: fn => { hide = fn; } },
        hook: (id, fn) => { assert.equal(id, 'AnimalMarketReleaseGroups_root'); after = fn; },
        translate: t => t, now: () => 0, setTimeout: () => {},
    });
    return { document, asked, shown, root, right, bar, update: () => after(root), hide: () => hide(), button: () => right.one('RGM_header') && right.one('RGM_header').children[0] };
}

test('the button is the header\'s own white one, first on the right, and stays one', () => {
    const p = open();
    p.update();
    assert.deepEqual(p.right.children.map(c => c.className), ['RGM_header', 'CapacityBar_root']);
    assert.equal(p.button().className, 'Button_root round roundInputIconOutsideTop white', 'without the state the game\'s button was in');
    assert.equal(p.button().children[0].style.backgroundImage, 'url(/img/icons/IconReleaseToWild.svg)');
    const first = p.button();
    p.update();
    // The game takes it out as it redraws
    p.right.removeChild(p.right.children[0]);
    p.update();
    assert.equal(p.button(), first, 'the same button goes back');
    assert.equal(p.right.children.length, 2);
});

test('a header without the button to copy is left alone', () => {
    const p = open({ noWhite: true });
    p.update();
    assert.deepEqual(p.right.children.map(c => c.className), ['CapacityBar_root']);
});

test('the pointer over it: the game\'s hover and its tooltip', () => {
    const p = open();
    p.update();
    p.button().fire('mouseenter');
    assert.ok(p.button().classList.contains('hover'));
    assert.equal(p.document.body.one('RGM_gameTip').text(), 'Group Planner');
    p.button().fire('mouseleave');
    assert.ok(!p.button().classList.contains('hover'));
    assert.equal(p.document.body.one('RGM_gameTip'), null);
});

test('a click opens the page, which asks for the species', () => {
    const p = open();
    p.update();
    p.button().fire('mouseenter');
    p.button().fire('click');
    assert.deepEqual([p.shown, p.asked], [['show'], [['RGM_Species', 1]]]);
    assert.equal(p.document.body.one('RGM_gameTip'), null, 'the tooltip goes with it');
    p.hide();
});

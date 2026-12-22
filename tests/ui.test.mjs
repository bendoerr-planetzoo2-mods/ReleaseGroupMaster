// The pages' pieces: numbers, texts cut to their room, the scrollbar, the tooltip
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeDocument } from './helpers/dom.mjs';
import { counted, createUi, levelOf, listOf, number, thumbOf } from '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/ui.js';
import { fitTextEm, textEm } from '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/text.js';

test('numbers and counts', () => {
    assert.deepEqual([0, 999, 1000, 1234567.4].map(number), ['0', '999', '1,000', '1,234,567']);
    assert.deepEqual([counted(1, 'group'), counted(0, 'group'), counted(2000, 'group')], ['1 group', '0 groups', '2,000 groups']);
    assert.deepEqual([listOf([1]), listOf({}), listOf({ 1: 'a' }), listOf(null)], [[1], [], ['a'], []]);
});

test('a gene\'s color, as the game\'s', () => {
    assert.deepEqual([0, 0.32, 0.33, 0.65, 0.66, 1].map(levelOf), ['BEAST_bad', 'BEAST_bad', 'BEAST_warn', 'BEAST_warn', 'BEAST_good', 'BEAST_good']);
});

test('the search: a moment after the last key, at once with Enter, and Esc keeps the text', () => {
    const later = [], got = [];
    const ui = createUi({ document: fakeDocument(), setTimeout: fn => later.push(fn) });
    const root = ui.search('Species Search', t => got.push(t)), input = root.one('RGM_searchInput');
    const type = t => { input.value = t; input.fire('input'); };
    const press = key => { let passed = true; input.fire('keydown', { key, stopPropagation() { passed = false; } }); return passed; };
    type('b');
    type('bu');
    assert.ok(root.one('RGM_searchPrompt').classList.contains('RGM_hasText'));
    later.shift()();
    assert.deepEqual(got, [], 'too soon after the second key');
    later.shift()();
    assert.deepEqual(got, ['bu'], 'one answer for two keys');
    type('buf');
    assert.equal(press('Enter'), false, 'the page doesn\'t hear it');
    press('Enter');
    assert.deepEqual([got, input.blurs], [['bu', 'buf'], 2], 'the same text is no news');
    for (const fn of later.splice(0)) fn();
    assert.deepEqual(got, ['bu', 'buf'], 'and not again later');
    assert.deepEqual([press('Escape'), press('a'), input.value, input.blurs], [false, true, 'buf', 3]);
    input.fire('focus');
    assert.ok(root.classList.contains('RGM_focused') && root.one('RGM_searchFrame').classList.contains('RGM_focused'));
    input.fire('blur');
    assert.equal(root.classList.contains('RGM_focused'), false);
    root.one('RGM_searchClear').fire('click');
    assert.deepEqual([got.at(-1), input.value, root.one('RGM_searchClear').classList.contains('RGM_hasText')], ['', '', false]);
});

test('the tooltip stays on the page, and goes when what it is of has gone', () => {
    const at = { page: { left: 0, top: 0, width: 1920, height: 1080 }, low: { left: 1900, top: 1000, width: 10, height: 20 }, high: { left: 100, top: 100, width: 10, height: 20 }, RGM_probeRem: { width: 180, height: 1 }, RGM_probeEm: { width: 180, height: 1 } };
    const document = fakeDocument(n => at[n.className]);
    document.body.getBoundingClientRect = () => ({ ...at.page, right: 1920, bottom: 1080 });
    const ui = createUi({ document, setTimeout() {} });
    const low = ui.addTip(ui.el('low'), () => 'Genetic Diversity 52%, at least 25%'), high = ui.addTip(ui.el('high'), () => 'Short');
    document.body.appendChild(low);
    document.body.appendChild(high);
    ui.measure(document.body);
    document.layOut(document.body);
    ui.measure(document.body);
    low.fire('mouseenter');
    const tip = document.body.one('RGM_tip');
    assert.deepEqual([tip.style.top, tip.style.bottom], ['auto', '84px'], 'over it, low on the page');
    assert.ok(parseInt(tip.style.left, 10) < 1650, `${tip.style.left}: not past the page's edge`);
    high.fire('mouseenter');
    assert.deepEqual([tip.style.left, tip.style.top, tip.style.bottom], ['100px', '124px', 'auto']);
    document.body.fire('mousemove');
    assert.ok(tip.classList.contains('RGM_tipOn'));
    document.body.removeChild(high);
    document.body.fire('mousemove');
    assert.equal(tip.classList.contains('RGM_tipOn'), false);
});

test('a text is cut to its room, at a word when that leaves enough', () => {
    assert.equal(fitTextEm('Short', 10), 'Short');
    const cut = fitTextEm('The server refused it (NotAllowed, code 13)', 12, 'regular');
    assert.ok(cut.endsWith('…') && textEm(cut, 'regular') <= 12, cut);
    assert.equal(fitTextEm('Pneumonoultramicroscopic', 5).at(-1), '…');
    assert.equal(fitTextEm('', 1), '');
    for (let em = 5; em < 14; em += 0.1) assert.doesNotMatch(fitTextEm('Sweden Reserve · Poland Reserve', em, 'regular'), /[ ·]…$/, 'no sign left before the cut');
});

test('the scrollbar\'s thumb', () => {
    assert.deepEqual(thumbOf(100, 90, 0), { show: false, size: 1, at: 0 });
    assert.deepEqual(thumbOf(100, 200, 100), { show: true, size: 0.5, at: 0.5 });
    assert.equal(thumbOf(100, 10000, 0).size, 0.2);
});

test('the wheel scrolls within the content, and a row out of sight is brought in', () => {
    const document = fakeDocument();
    const ui = createUi({ document, setTimeout: fn => fn() });
    const s = ui.scroller('X');
    const view = s.root.one('RGM_view');
    view.scrollHeight = 300;
    view.getBoundingClientRect = () => ({ top: 0, bottom: 100, height: 100 });
    s.update();
    assert.ok(s.root.one('RGM_bar').classList.contains('RGM_barOn'));
    view.fire('wheel', { deltaY: -1 });
    assert.equal(view.scrollTop, 0);
    for (let i = 0; i < 5; i++) view.fire('wheel', { deltaY: 1 });
    assert.equal(view.scrollTop, 200);
    const row = { getBoundingClientRect: () => ({ top: -50, bottom: -30 }) };
    s.reveal(row);
    assert.equal(view.scrollTop, 150);
    s.reveal({ getBoundingClientRect: () => ({ top: 110, bottom: 130 }) });
    assert.equal(view.scrollTop, 180);
    s.reveal({ getBoundingClientRect: () => ({ top: 10, bottom: 30 }) });
    assert.equal(view.scrollTop, 180, 'one in sight stays put');
});

test('a cut text has its whole text as the tooltip, and more room uncuts it', () => {
    const box = { RGM_probeRem: 180, RGM_probeEm: 180 };
    const document = fakeDocument(n => (box[n.className] ? { width: box[n.className], height: 1 } : { width: 10, height: 10 }));
    const ui = createUi({ document, setTimeout: fn => fn() });
    const t = ui.textBox('X', 6);
    document.body.appendChild(t.root);
    t.set('Maternal Family Group');
    assert.ok(t.root.textContent.endsWith('…'));
    t.root.fire('mouseenter');
    const tip = document.body.one('RGM_tip');
    assert.deepEqual([tip.textContent, tip.classList.contains('RGM_tipOn')], ['Maternal Family Group', true]);
    t.root.fire('mouseleave');
    assert.equal(tip.classList.contains('RGM_tipOn'), false);
    // Font Size 50%: twice the em in a rem
    ui.measure(document.body);
    box.RGM_probeEm = 90;
    document.layOut(document.body);
    assert.equal(ui.measure(document.body), 2);
    t.again();
    assert.equal(t.root.textContent, 'Maternal Family Group');
    t.root.fire('mouseenter');
    assert.equal(tip.classList.contains('RGM_tipOn'), false, 'a whole text needs none');
});

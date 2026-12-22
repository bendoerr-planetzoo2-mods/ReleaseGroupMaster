// The pages' pieces: numbers, texts cut to their room, the scrollbar, the tooltip
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeDocument } from './helpers/dom.mjs';
import { counted, createUi, listOf, number, thumbOf } from '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/ui.js';
import { fitTextEm, textEm } from '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/text.js';

test('numbers and counts', () => {
    assert.deepEqual([0, 999, 1000, 1234567.4].map(number), ['0', '999', '1,000', '1,234,567']);
    assert.deepEqual([counted(1, 'group'), counted(0, 'group'), counted(2000, 'group')], ['1 group', '0 groups', '2,000 groups']);
    assert.deepEqual([listOf([1]), listOf({}), listOf({ 1: 'a' }), listOf(null)], [[1], [], ['a'], []]);
});

test('a text is cut to its room, at a word when that leaves enough', () => {
    assert.equal(fitTextEm('Short', 10), 'Short');
    const cut = fitTextEm('The server refused it (NotAllowed, code 13)', 12, 'regular');
    assert.ok(cut.endsWith('…') && textEm(cut, 'regular') <= 12, cut);
    assert.equal(fitTextEm('Pneumonoultramicroscopic', 5).at(-1), '…');
    assert.equal(fitTextEm('', 1), '');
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

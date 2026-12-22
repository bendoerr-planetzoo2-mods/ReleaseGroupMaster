// The Reserve Release page: the list, picking, a run as Lua tells it, and what is asked of Lua
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeDocument } from './helpers/dom.mjs';
import { createReserve, portraitOf } from '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/reserve.js';
import { install, nameOf } from '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/park.js';

const group = (id, o = {}) => ({ id, species: 'Oryx', type: '[Mixed]', animals: 6, ok: true, credits: 100, ...o });

function open({ groups = [group('a'), group('b', { animals: 3, credits: 50 }), group('c', { ok: false })], cutscene = false } = {}) {
    const document = fakeDocument();
    const asked = [];
    let hidden = 0;
    const page = createReserve({ document, body: document.body, ask: (...a) => asked.push(a), hide: () => { hidden += 1; }, cutscene: () => cutscene,
        names: { species: g => g.species, type: g => g.type, reserves: g => g.reserves || null }, setTimeout: fn => fn() });
    page.show();
    if (groups) page.onGroups({ groups });
    const body = document.body;
    const rows = () => body.all('RGM_row').filter(r => !r.classList.contains('RGM_other'));
    const button = text => body.all('BEAST_button').find(b => b.textContent.startsWith(text));
    return {
        page, body, asked, rows, button, hidden: () => hidden,
        row: i => rows()[i].text(),
        click: i => rows()[i].fire('click'),
        on: () => rows().map((r, i) => (r.classList.contains('BEAST_on') ? i : null)).filter(i => i != null),
        all: () => body.one('RGM_headLine').one('RGM_tick').fire('click'),
        ticks: () => [body.one('RGM_headLine'), ...body.all('RGM_rowLine').filter(l => !l.one('RGM_other'))].flatMap(l => l.all('RGM_tickFill')).map(e => e.classList.contains('RGM_ticked')),
        facts: () => Object.fromEntries(body.all('RGM_fact').map(f => [f.children[0].textContent, f.one('BEAST_strong').textContent])),
        others: () => [...body.all('RGM_group'), ...body.all('RGM_other')].map(e => e.text()),
        count: () => body.one('RGM_top').text(),
        run: () => (body.one('RGM_run').classList.contains('RGM_off') ? null : body.one('RGM_run').children[0].textContent),
        off: text => button(text).classList.contains('BEAST_disabled'),
    };
}

test('opening asks for the list, and shows the groups this reserve takes', () => {
    const p = open({ groups: null });
    assert.deepEqual(p.asked, [['RGM_List', 1]]);
    assert.equal(p.body.one('RGM_empty').textContent, 'Loading');
    p.page.onGroups({ groups: [group('a'), group('b', { species: 'Bear', credits: undefined }), group('c', { ok: false })] });
    assert.deepEqual([p.row(0), p.row(1)], ['Bear [Mixed] 6 –', 'Oryx [Mixed] 6 100'], 'by species; no reward known is a dash');
    assert.equal(p.count(), 'Release Groups 2 groups');
    assert.deepEqual(p.others(), ['1 group this reserve doesn\'t take', 'Oryx [Mixed] 6']);
    p.page.onGroups({ groups: [group('a')] });
    assert.deepEqual(p.others(), []);
});

test('one species: by type, then the highest reward', () => {
    const p = open({ groups: [group('a', { credits: 1 }), group('b', { type: '[Bachelor]' }), group('c', { credits: 9 })] });
    assert.deepEqual([0, 1, 2].map(p.row), ['Oryx [Bachelor] 6 100', 'Oryx [Mixed] 6 9', 'Oryx [Mixed] 6 1']);
});

test('a new list: the picks and the rows stay, a group that left the storage goes', () => {
    const p = open();
    p.click(1);
    const row = p.rows()[1];
    p.page.onGroups({ groups: [group('b', { animals: 3, credits: 50 }), group('d', { species: 'Zebra' })] });
    assert.deepEqual([p.row(0), p.row(1), p.rows().length, p.on()], ['Oryx [Mixed] 3 50', 'Zebra [Mixed] 6 100', 2, [0]]);
    assert.equal(p.rows()[0], row, 'the same row, not a new one');
    p.click(0);
    assert.deepEqual(p.on(), [], 'and one click is one click');
});

test('a picked group\'s reward has a white sign', () => {
    const p = open();
    const white = () => p.rows().map(r => r.one('RGM_coin').classList.contains('RGM_lit'));
    p.click(1);
    assert.deepEqual(white(), [false, true]);
    p.click(1);
    assert.deepEqual(white(), [false, false]);
});

test('nothing to show says why', () => {
    const p = open({ groups: [] });
    assert.equal(p.body.one('RGM_empty').textContent, 'No finished release groups');
    p.page.onGroups({ groups: {} });
    assert.equal(p.body.one('RGM_empty').textContent, 'No finished release groups', 'Lua\'s empty table can be an object');
    p.page.onGroups({ groups: [group('a', { ok: false }), group('b', { ok: false })] });
    assert.equal(p.body.one('RGM_empty').textContent, 'This reserve takes none of your release groups');
    assert.equal(p.others()[0], '2 groups this reserve doesn\'t take');
    p.page.onGroups({ why: 'The game has changed' });
    assert.equal(p.body.one('RGM_empty').textContent, 'The game has changed');
});

test('the wildlife reserves that suit a group, taken here or not', () => {
    const p = open({ groups: [group('a', { reserves: ['Rift', 'Tanzania'] }), group('b', { species: 'Bear' }), group('c', { ok: false, species: 'Penguin', reserves: [] }), group('d', { ok: false, species: 'Deer', reserves: ['Highlands'] })] });
    assert.deepEqual([p.row(0), p.row(1)], ['Bear [Mixed] 6 100', 'Oryx [Mixed] 6 100 Rift · Tanzania']);
    assert.deepEqual(p.others(), ['2 groups this reserve doesn\'t take', 'Deer [Mixed] 6 Highlands', 'Penguin [Mixed] 6 No Wildlife Reserve'], 'by species');
    const tip = e => { e.fire('mouseenter'); return p.body.one('RGM_tip').textContent; };
    assert.equal(tip(p.rows()[1].one('RGM_cReserves').children[0]), 'Suitable Wildlife Reserves');
    assert.equal(tip(p.body.all('RGM_other')[1].one('RGM_cReserves').children[0]), 'Conservation Projects or Quick Release only');
    p.body.all('RGM_other')[0].fire('click');
    p.all();
    assert.deepEqual([p.on(), p.facts()['Release Groups']], [[0, 1], '2'], 'the others can\'t be picked');
    // Lua leaves them out just after a release
    p.page.onGroups({ groups: [group('a'), group('d', { ok: false, species: 'Deer' })] });
    assert.deepEqual([p.row(0), p.others()[1]], ['Oryx [Mixed] 6 100 Rift · Tanzania', 'Deer [Mixed] 6 Highlands']);
});

test('a list that fails leaves the groups on show', () => {
    const p = open();
    p.page.onGroups({ why: 'The game has changed' });
    assert.equal(p.rows().length, 2);
});

test('picking: a click, the heading\'s box, and the totals', () => {
    const p = open();
    assert.ok(p.off('Release'));
    p.click(0);
    assert.deepEqual([p.on(), p.facts()['Release Groups'], p.facts().Animals, p.facts().Reward], [[0], '1', '6', '100']);
    assert.deepEqual(p.ticks(), [false, true, false], 'the heading\'s box, then the rows\'');
    assert.equal(p.button('Release').textContent, 'Release 1 group');
    p.click(0);
    assert.deepEqual(p.on(), []);
    p.click(1);
    p.all();
    assert.deepEqual([p.on(), p.facts().Animals, p.facts().Reward, p.ticks()], [[0, 1], '9', '150', [true, true, true]], 'some picked: the box picks the rest');
    p.all();
    assert.deepEqual([p.on(), p.ticks()], [[], [false, false, false]]);
    p.body.all('RGM_rowLine')[1].one('RGM_tick').fire('click');
    assert.deepEqual(p.on(), [1], 'a press on a row\'s box is one on the row');
    assert.deepEqual(p.asked, [['RGM_List', 1]], 'picking asks nothing of Lua');
});

test('nothing to pick: the heading\'s box stays empty', () => {
    const p = open({ groups: [] });
    p.all();
    assert.deepEqual(p.ticks(), [false]);
});

test('one reward not known: no total', () => {
    const p = open({ groups: [group('a'), group('b', { credits: undefined })] });
    p.all();
    assert.equal(p.facts().Reward, '–');
});

test('Release sends the picked groups, in the order shown, and only once', () => {
    const p = open({ groups: [group('a', { species: 'Zebra' }), group('b'), group('c', { species: 'Bear' })] });
    p.button('Release').fire('click');
    assert.equal(p.asked.length, 1, 'nothing picked, nothing sent');
    p.click(0);
    p.click(2);
    p.button('Release').fire('click');
    p.button('Release').fire('click');
    assert.deepEqual(p.asked.slice(1), [['RGM_Release', 'c,a', false]]);
    assert.equal(p.run(), 'Releasing 1 of 2');
    assert.equal(p.hidden(), 0);
    p.click(1);
    p.all();
    assert.deepEqual(p.on(), [0, 2], 'the picks stand while it runs');
    assert.ok(p.button('Release').classList.contains('RGM_off') && !p.button('Stop').classList.contains('RGM_off'), 'Stop is in Release\'s place');
});

test('with the cutscene the page makes way', () => {
    const p = open({ cutscene: true });
    p.click(0);
    p.button('Release').fire('click');
    assert.deepEqual([p.asked[1], p.hidden()], [['RGM_Release', 'a', true], 1]);
});

test('a run: each group\'s state, the count, the credits, its end', () => {
    const p = open();
    p.all();
    p.button('Release').fire('click');
    p.page.onGroup({ id: 'a', state: 'releasing' });
    assert.equal(p.row(0), 'Oryx [Mixed] 6 100 Releasing');
    p.page.onGroup({ id: 'a', state: 'released', credits: 120 });
    assert.equal(p.row(0), 'Oryx [Mixed] 6 120 Released', 'the reward the server sent');
    p.page.onGroup({ id: 'b', state: 'releasing' });
    assert.deepEqual([p.run(), p.facts().Released, p.facts().Earned, p.on()], ['Releasing 2 of 2', '1 of 2', '120', [1]]);
    p.page.onGroup({ id: 'b', state: 'failed', why: 'The server refused it' });
    assert.equal(p.row(1), 'Oryx [Mixed] 3 50 The server refused it');
    p.page.onDone({ released: 1, credits: 120 });
    assert.deepEqual([p.run(), p.facts().Released, p.facts().Earned, p.body.one('RGM_why').textContent], ['Last release', '1 of 2', '120', '']);
    assert.ok(p.body.all('BEAST_button').find(b => b.textContent === 'Stop').classList.contains('RGM_off'));
    assert.ok(p.body.one('RGM_why').classList.contains('RGM_off'), 'no empty line under the credits');
    // Lua's new list: a is gone, b is still there
    p.page.onGroups({ groups: [group('b', { animals: 3, credits: undefined })] });
    assert.deepEqual([p.row(0), p.row(1)], ['Oryx [Mixed] 6 120 Released', 'Oryx [Mixed] 3 50 The server refused it'], 'results stay in sight; a reward left out is kept');
    assert.equal(p.count(), 'Release Groups 1 group');
    p.click(0);
    assert.deepEqual(p.on(), [], 'a released group can\'t be picked');
    assert.deepEqual(p.body.all('RGM_rowLine').map(l => l.one('RGM_tick').classList.contains('RGM_noTick')), [true, false], 'and has no box');
    p.all();
    assert.deepEqual(p.on(), [1], 'one that failed can');
    p.button('Release').fire('click');
    assert.deepEqual([p.asked.at(-1), p.row(1)], [['RGM_Release', 'b', false], 'Oryx [Mixed] 3 50'], 'and its old mark goes');
});

test('a group this reserve no longer takes stays in sight with its reason', () => {
    const p = open({ groups: [group('a')] });
    p.click(0);
    p.button('Release').fire('click');
    p.page.onGroup({ id: 'a', state: 'failed', why: "Not for this reserve" });
    p.page.onDone({ released: 0, credits: 0 });
    p.page.onGroups({ groups: [group('a', { ok: false })] });
    assert.equal(p.row(0), "Oryx [Mixed] 6 100 Not for this reserve");
    assert.deepEqual(p.others(), [], 'and only once');
    p.click(0);
    assert.deepEqual(p.on(), []);
    p.page.show();
    p.page.onGroups({ groups: [group('a', { ok: false })] });
    assert.deepEqual([p.rows().length, p.others().length], [0, 2], 'then below, once the results have gone');
});

test('Stop asks once; the run\'s end says why it ended', () => {
    for (const [why, words] of [['stopped', 'Stopped'], ['silent', 'The game gave no answer']]) {
        const p = open();
        p.all();
        p.button('Release').fire('click');
        p.page.onGroup({ id: 'a', state: 'releasing' });
        p.button('Stop').fire('click');
        p.button('Stopping').fire('click');
        assert.deepEqual(p.asked.slice(2), [['RGM_Stop', 1]]);
        p.page.onDone({ released: 0, credits: 0, why });
        assert.equal(p.body.one('RGM_why').textContent, words);
        assert.equal(p.body.one('RGM_why').classList.contains('RGM_off'), false);
        assert.equal(p.row(0), 'Oryx [Mixed] 6 100', 'a group without a result has no mark');
        assert.equal(p.facts().Released, '0 of 2');
    }
});

test('opened again: the results go; in a run everything stays', () => {
    const p = open();
    p.all();
    p.button('Release').fire('click');
    p.page.onGroup({ id: 'a', state: 'releasing' });
    p.page.onGroup({ id: 'a', state: 'released', credits: 100 });
    p.page.hide();
    p.page.show();
    assert.equal(p.rows().length, 2);
    assert.equal(p.run(), 'Releasing 1 of 2');
    assert.equal(p.asked.filter(a => a[0] === 'RGM_List').length, 1, 'no new list in a run');
    p.page.onDone({ released: 1, credits: 100 });
    p.page.show();
    assert.deepEqual([p.rows().length, p.run(), p.asked.at(-1)], [1, null, ['RGM_List', 1]]);
});

test('groups turned away at their turn count as well', () => {
    const p = open({ groups: [group('a'), group('b'), group('c')] });
    p.all();
    p.button('Release').fire('click');
    p.page.onGroup({ id: 'a', state: 'failed', why: 'No longer in storage' });
    p.page.onGroup({ id: 'b', state: 'releasing' });
    assert.deepEqual([p.run(), p.body.one('RGM_fill').style.width], ['Releasing 2 of 3', '33%']);
    p.page.onGroup({ id: 'b', state: 'released', credits: 1 });
    assert.equal(p.run(), 'Releasing 2 of 3', 'its end is not another turn');
});

test('a run that ends with the page shut, as with the cutscene: its results wait for the player, once', () => {
    const p = open({ cutscene: true });
    p.all();
    p.button('Release').fire('click');
    p.page.hide();
    p.page.onGroup({ id: 'a', state: 'releasing' });
    p.page.onGroup({ id: 'a', state: 'released', credits: 100 });
    p.page.onGroup({ id: 'b', state: 'releasing' });
    p.page.onGroup({ id: 'b', state: 'failed', why: 'The server refused it' });
    p.page.onDone({ released: 1, credits: 100 });
    p.page.onGroups({ groups: [group('b', { animals: 3, credits: 50 })] });
    p.page.show();
    p.page.onGroups({ groups: [group('b', { animals: 3, credits: 50 })] });
    assert.deepEqual([p.row(0), p.row(1), p.run()], ['Oryx [Mixed] 6 100 Released', 'Oryx [Mixed] 3 50 The server refused it', 'Last release']);
    p.page.hide();
    p.page.show();
    assert.deepEqual([p.rows().length, p.row(0), p.run()], [1, 'Oryx [Mixed] 3 50', null]);
});

test('a run this page didn\'t start ends with nothing released: an empty bar', () => {
    const p = open();
    p.page.onDone({ released: 0, credits: 0, why: 'silent' });
    assert.equal(p.body.one('RGM_fill').style.width, '0%');
});

test('buttons and rows are changed in place, so a press isn\'t lost', () => {
    const p = open();
    p.all();
    p.button('Release').fire('click');
    p.page.onGroup({ id: 'a', state: 'releasing' });
    const before = [...p.rows(), p.button('Stop')];
    p.page.onGroup({ id: 'a', state: 'released', credits: 1 });
    p.page.onGroup({ id: 'b', state: 'releasing' });
    assert.ok([...p.rows(), p.button('Stop')].every((e, i) => e === before[i]));
});

test('a species\' picture; a shoal\'s has its own name', () => {
    assert.equal(portraitOf('Oryx', '[WildTerritory_SocialGroupType_MixedGroup]'), 'img/AnimalThumbnails/Textures/thumbnail_Oryx_m_normal.png');
    assert.equal(portraitOf('Sardine', '[WildTerritory_SocialGroupType_MixedShoal]'), 'img/AnimalThumbnails/Textures/thumbnail_Sardine_u_normal.png');
});

test('names: the game\'s, or the ID in words', () => {
    const translate = t => ({ '[Animal_Oryx]': 'Gemsbok', '[Bad]': '!Bad!' })[t] || t;
    assert.deepEqual([nameOf('[Animal_Oryx]', 'Oryx', translate), nameOf('[Animal_New_One]', 'New_One', translate), nameOf('[Bad]', 'Bad_Id', translate), nameOf(undefined, 'X_Y', translate)],
        ['Gemsbok', 'New One', 'Bad Id', 'X Y']);
});

test('the button shows only in a reserve, and opens and closes the page', () => {
    const document = fakeDocument(), on = {}, asked = [];
    let reserve, shown = false, onShow, button = null, removed = 0;
    install({ engine: { on: (n, f) => { on[n] = f; }, trigger: (...a) => asked.push(a) }, document,
        page: { body: document.body, isShown: () => shown, show() { shown = true; onShow(); }, hide() { shown = false; }, onShow: f => { onShow = f; }, onHide() {} },
        cutscene: () => false, addButton: b => { button = b; return () => { removed += 1; button = null; }; }, onReserve: f => { reserve = f; }, translate: t => t, setTimeout() {} });
    assert.equal(button, null);
    reserve(false);
    reserve(undefined);
    assert.equal(button, null, 'not in a zoo');
    reserve(true);
    const first = button;
    reserve(true);
    assert.equal(button, first, 'added once');
    assert.deepEqual([button.mod, button.icon, button.label], ['ReleaseGroupMaster', 'img/icons/IconReleaseToWild.svg', 'Reserve Release']);
    assert.equal(button.isOn(), false);
    button.onClick();
    assert.deepEqual([button.isOn(), asked], [true, [['RGM_List', 1]]]);
    on.RGM_Groups({ groups: [group('a', { speciesName: '[Animal_Oryx]', type: '[WildTerritory_SocialGroupType_MixedGroup]' })] });
    assert.equal(document.body.one('RGM_row').text(), 'Oryx MixedGroup 6 100');
    button.onClick();
    assert.equal(shown, false);
    reserve(false);
    assert.equal(removed, 1);
    reserve(true);
    assert.ok(button, 'back in a reserve');
});

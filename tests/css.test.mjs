// The stylesheet: nothing the game's page engine doesn't support, every class used has a style and
// the other way round, and the columns fit the page
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { ROOM as PLANNER } from '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/plannerpage.js';
import { ROOM } from '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/reserve.js';
import { textEm } from '../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/text.js';

const UI = new URL('../pack/ReleaseGroupMaster/UI/UIGameface/', import.meta.url);
const css = readFileSync(new URL('css/mods/rgm.css', UI), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = css.split(/[;{}]/).map(d => d.trim()).filter(d => /^[\w-]+\s*:/.test(d));
const js = readdirSync(new URL('js/mods/rgm/', UI)).map(f => readFileSync(new URL(`js/mods/rgm/${f}`, UI), 'utf8')).join('\n');
const lua = readFileSync(new URL('../pack/ReleaseGroupMaster/Main/database.releasegroupmasterluadatabase.lua', import.meta.url), 'utf8');

test('only what the game\'s page engine supports', () => {
    assert.deepEqual(rules.filter(d => /var\(\s*--[\w-]+\s*,/.test(d)), [], 'no fallback in a var()');
    assert.deepEqual(rules.filter(d => /^(border|border-color|border-(top|right|bottom|left)|background|font|margin|padding|outline)\s*:/.test(d) && d.includes('var(')), [], 'no variable in a shorthand');
    assert.deepEqual(css.match(/:(not|last-child|first-child|nth-child|before|after)\b/g), null);
    assert.deepEqual(rules.filter(d => /^(text-overflow|gap|display:\s*(grid|block))/.test(d)), []);
    assert.deepEqual(rules.filter(d => /\d(px)\b/.test(d)), [], 'no px');
    assert.deepEqual(rules.filter(d => /#[0-9a-f]{3,6}\b/i.test(d)), [], 'the game\'s colours only by their variables');
});

test('every rule closes before the next one opens', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    assert.deepEqual(bare.replace(/[^{}]/g, '').replace(/\{\}/g, ''), '');
});

test('a hidden part stays hidden whatever its own display', () => {
    assert.match(css.trim(), /\.RGM_off \{\s*display: none;\s*\}$/);
});

test('every class used has a style, and every style a use', () => {
    const styled = new Set(css.match(/\.RGM_\w+/g).map(c => c.slice(1)));
    // Not classes: the events between the page and Lua
    const used = new Set((js.match(/RGM_[A-Za-z]\w*/g) || []).filter(c => !/^RGM_(List|Groups|Group|Release|Done|Stop|Make|Made|Species|SpeciesList|Stock|Stored)$/.test(c)));
    assert.deepEqual([...used].filter(c => !styled.has(c)).sort(), []);
    assert.deepEqual([...styled].filter(c => !used.has(c)).sort(), []);
});

const rem = (cls, name) => Number(css.match(new RegExp(`(?:^|\\})\\s*\\.${cls}\\s*\\{([^}]*)\\}`))[1].match(new RegExp(`(?:^|;)\\s*${name}:\\s*([\\d.]+)rem`))[1]);

// What a line of a list has for its row: the pane less its padding, the well's, and the check box
const PANE = 2 * 0.5555555556, WELL = 0.2777777778 + 0.8888888889;
const row = pane => pane - PANE - WELL - rem('RGM_tick', 'width') - rem('RGM_tick', 'margin-right');

test('the columns fit the page', () => {
    const page = Number(lua.match(/width = (\d+), where = "park"/)[1]);
    // Less the row's edge and padding
    const room = row(page - 2 * rem('RGM_main', 'padding') - rem('RGM_right', 'width') - rem('RGM_right', 'margin-left')) - 2 * 0.1111111111 - 2 * 0.2777777778;
    const sum = list => list.reduce((n, c) => n + rem(`RGM_c${c}`, 'width'), 0), same = ['Picture', 'Species', 'Type', 'Animals', 'Credits'];
    const wide = Number(css.match(/\.RGM_wide \{\s*width: ([\d.]+)rem/)[1]);
    for (const n of [sum([...same, 'Reserves', 'State']), sum(same) + wide]) assert.ok(n <= room, `${n.toFixed(2)}rem of ${room.toFixed(2)}rem`);
    // A species suits three of the game's reserves at most
    assert.ok(textEm('Great Rift Valley Reserve · Tanzania Reserve', 'regular') < ROOM.Reserves - 0.1 && textEm('Scottish Highlands · Sweden Reserve · Poland Reserve', 'regular') < ROOM.Wide - 0.1);
    assert.ok(ROOM.Wide <= wide - rem('RGM_cReserves', 'padding-left') - 0.2777777778);
});

test('the Group Planner\'s parts fit, and so do its texts', () => {
    const middle = 98 - 2 * rem('RGM_main', 'padding') - rem('RGM_side', 'width') - rem('RGM_side', 'margin-right') - rem('RGM_cart', 'width') - rem('RGM_right', 'margin-left');
    const card = row(middle) - 2 * 0.1111111111 - 0.5555555556 - 0.8333333333;
    const members = card - rem('RGM_cardType', 'width') - rem('RGM_cardScore', 'width');
    assert.ok(members >= 3 * rem('RGM_member', 'width'), `${members.toFixed(1)}rem for the animals`);
    const line = rem('RGM_cart', 'width') - PANE - 0.6666666667 - 2 * 0.5555555556;
    const has = {
        type: rem('RGM_cardType', 'width'),
        member: rem('RGM_member', 'width') - rem('RGM_memberScore', 'width') - rem('RGM_memberScore', 'margin-right') - 0.8888888889 - 0.2777777778,
        line,
        cartName: line - textEm('100 animals', 'regular'),
    };
    for (const k of Object.keys(has)) assert.ok(PLANNER[k] <= has[k] + 1e-6 && PLANNER[k] > has[k] - 0.6, `${k}: ${PLANNER[k]}rem of ${has[k].toFixed(2)}rem`);
});

test('a text\'s room is its column\'s', () => {
    const side = 0.2777777778;      // BEAST_cell's padding, each side
    for (const [c, left] of [['Species', side], ['Type', side], ['Reserves', rem('RGM_cReserves', 'padding-left')], ['State', side]]) {
        const has = rem(`RGM_c${c}`, 'width') - left - side;
        assert.ok(ROOM[c] <= has + 1e-6 && ROOM[c] > has - 0.5, `${c}: ${ROOM[c]}rem of ${has.toFixed(2)}rem`);
    }
});

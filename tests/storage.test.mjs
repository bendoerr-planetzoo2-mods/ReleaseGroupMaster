// The Group Planner's source on a stand-in for Lua: its questions, and the answers in the planner's shape
import test from 'node:test';
import assert from 'node:assert/strict';
const { createStorage, diversityOf } = await import('../pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/storage.js');

function open() {
    const on = {}, asked = [];
    const names = { '[FrontEndMenu_ScenarioName_Career_Wild_06]': 'Tanzania Reserve', '[Animal_Oryx]': 'Gemsbok', '[WildTerritory_SocialGroupType_Mixed]': 'Mixed Group' };
    const source = createStorage({ engine: { on: (e, fn) => { on[e] = fn; }, trigger: (...a) => asked.push(a) }, translate: t => names[t] || t });
    return { source, asked, say: (e, t) => on[e](t) };
}
const animal = (id, o = {}) => ({ id, name: id, female: true, stage: 1, genes: { vitality: 1, longevity: 1, fertility: 1, immunity: 1 }, letters: 'AABB', listed: false, shown: true, ...o });
const type = (id, o = {}) => ({ id, name: '[WildTerritory_SocialGroupType_Mixed]', males: 1, females: 1, any: 0, juveniles: 0, longevity: 0.15, fertility: 0, immunity: 0, diversity: 0, ...o });

test('diversity: the places that differ, out of 60', () => {
    assert.equal(diversityOf('AABBCC', 'AABBCC'), 0);
    assert.equal(diversityOf('ABBBCD', 'BABBCC'), 3 / 60, 'the order in a pair of letters counts');
    assert.equal(diversityOf('AAAA', 'AA'), 2 / 60, 'a missing letter differs');
    assert.equal(diversityOf('A'.repeat(48), 'B'.repeat(48)), 0.8);
});

test('the species with animals, their pictures, the slots and the pause', async () => {
    const p = open();
    const answer = p.source.species();
    assert.deepEqual(p.asked, [['RGM_Species', 1]]);
    p.say('RGM_SpeciesList', { species: [{ id: 'Oryx', name: '[Animal_Oryx]', picture: 'Thumbnail_Oryx_m_normal', locked: false, reserves: ['[FrontEndMenu_ScenarioName_Career_Wild_06]', '[FrontEndMenu_ScenarioName_Career_Wild_07]'] }, { id: 'Fish', name: '[Animal_Fish]', picture: 'Thumbnail_Fish', reserves: {} }, { id: 'Red_Fox', name: '[Animal_Red_Fox]', picture: 'Thumbnail_Red_Fox_m_normal' }], used: 22, total: 100, pause: 4 });
    assert.deepEqual(await answer, { slots: { used: 22, total: 100 }, species: [
        { id: 'Oryx', name: 'Gemsbok', picture: 'img/AnimalThumbnails/Textures/thumbnail_Oryx_m_normal.png', reserves: ['Tanzania Reserve', 'Career Wild 07'] },
        { id: 'Fish', name: 'Fish', picture: 'img/AnimalThumbnails/Textures/thumbnail_Fish.png', reserves: [] },
        { id: 'Red_Fox', name: 'Red Fox', picture: 'img/AnimalThumbnails/Textures/thumbnail_Red_Fox_m_normal.png', reserves: null }] });
    assert.equal(p.source.pause(), 4);
});

test('one species: its animals, why one is left out, its types and its pairs', async () => {
    const p = open();
    const answer = p.source.read('Oryx');
    assert.deepEqual(p.asked, [['RGM_Stock', 'Oryx']]);
    p.say('RGM_Stored', { id: 'Zebra', animals: [], types: [] });
    p.say('RGM_Stored', { id: 'Oryx', animals: { 1: animal('a'), 2: animal('b', { listed: true, letters: 'AAAA' }), 3: animal('c', { letters: 'BBBB' }) },
        types: [type(0), type(1, { any: 15, males: 0, females: 0 }), type(2, { juveniles: 1 })] });
    const r = await answer;
    assert.deepEqual(r.animals.map(a => [a.id, a.out]), [['a', null], ['b', 'listed on the Market'], ['c', null]], 'also from a table that came as an object');
    assert.deepEqual(r.types.map(t => [t.id, t.name, t.males, t.longevity]), [[0, 'Mixed Group', 1, 0.15]], 'no shoals, and nothing that asks for juveniles');
    assert.deepEqual([r.pairs(0, 1), r.pairs(1, 2), r.pairs(0, 2)], [2 / 60, 4 / 60, 2 / 60]);
});

test('what the game or the player holds back, and why', async () => {
    const p = open();
    const answer = p.source.read('Oryx');
    p.say('RGM_Stored', { id: 'Oryx', types: [type(0)], animals: [animal('a', { warning: 'Injury', tag: 0 }), animal('b', { warning: 'Infertile', tag: 4 }), animal('c', { tag: 1 }), animal('d', { warning: 'SomethingNew' }), animal('e', { listed: true, warning: 'OldAge' }), animal('f', { shown: false, tag: 0 })] });
    const { animals } = await answer;
    assert.deepEqual(animals.map(a => a.out), ['injured', 'tagged Keep', null, 'refused by the game', 'listed on the Market', 'not shown in Storage']);
    assert.deepEqual(animals.map(a => a.away), [false, false, false, false, true, true], 'these two aren\'t in storage now');
});

test('a species of shoals', async () => {
    const p = open();
    const answer = p.source.read('Fish');
    p.say('RGM_Stored', { id: 'Fish', animals: [animal('a')], types: [type(0, { males: 0, females: 0, any: 15, health: 0.3 })] });
    assert.deepEqual([(await answer).animals[0].out, (await answer).types.length], ['in shoals, which aren\'t planned yet', 0]);
});

test('a species not researched yet: its animals are counted and left out', async () => {
    const p = open();
    const list = p.source.species();
    p.say('RGM_SpeciesList', { species: [{ id: 'Oryx', name: '', picture: '', locked: true }], used: 0, total: 100 });
    await list;
    assert.equal(p.source.pause(), 1.5, 'BEAST didn\'t say');
    const answer = p.source.read('Oryx');
    p.say('RGM_Stored', { id: 'Oryx', animals: [animal('a')], types: [type(0)] });
    assert.equal((await answer).animals[0].out, 'of a species not researched yet');
});

test('an answer that says why is an error; a new question ends the old one', async () => {
    const p = open();
    const first = p.source.read('Oryx');
    p.say('RGM_Stored', { id: 'Oryx', why: 'The game gave no limits' });
    await assert.rejects(first, /The game gave no limits/);
    const old = p.source.species(), next = p.source.species();
    await assert.rejects(old, /Asked again/);
    p.say('RGM_SpeciesList', { species: [], used: 1, total: 2 });
    assert.deepEqual((await next).slots, { used: 1, total: 2 });
    p.say('RGM_SpeciesList', { species: [], used: 1, total: 2 });
});

test('making a group: its animals by ID, and what became of it', async () => {
    const p = open();
    const g = { key: 'Oryx a b', species: 'Oryx', type: type(3), animals: [animal('a'), animal('b')] };
    const answer = p.source.make(g);
    assert.deepEqual(p.asked, [['RGM_Make', 'Oryx a b', 'Oryx', 3, 'a,b']]);
    p.say('RGM_Made', { key: 'Oryx a b', ok: true, id: 'G1' });
    assert.deepEqual(await answer, { ok: true, why: null, unsure: false });
    const bad = p.source.make(g);
    p.say('RGM_Made', { key: 'Oryx a b', ok: false, why: 'An animal is listed on the Market' });
    assert.deepEqual(await bad, { ok: false, why: 'An animal is listed on the Market', unsure: false });
    const unsure = p.source.make(g);
    p.say('RGM_Made', { key: 'Oryx a b', ok: false, why: 'No answer from the game', unsure: true });
    assert.equal((await unsure).unsure, true);
});

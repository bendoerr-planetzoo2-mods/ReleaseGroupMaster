// Release Group Master on BEAST's park page: the Reserve Release page and its button in the left
// toolbar, which shows only in a wildlife reserve. BEAST calls start(mod) once. install takes all it
// needs, so Node tests it.
import { createReserve } from './reserve.js';
import { listOf } from './ui.js';

const NAME = 'ReleaseGroupMaster';
const ICON = 'img/icons/IconReleaseToWild.svg';
const LABEL = 'Reserve Release';

// The game's name for a text such as "[Animal_Oryx_Gemsbok]", or the ID in words
export function nameOf(text, id, translate) {
    const t = text ? translate(text) : '';
    return t && t !== text && !/^!.*!$/.test(t) ? t : String(id || '').replace(/[[\]]/g, '').replace(/_/g, ' ').trim();
}

// The reserves Lua lists (Game.Reserves), as the player reads them, or null: not known
export const reserveNames = (list, translate) => (list ? listOf(list).map(t => nameOf(t, String(t).replace('FrontEndMenu_ScenarioName_', ''), translate)) : null);

// env: { engine, document, page (BEAST's), cutscene(), addButton(spec) -> remove, onReserve(fn) (calls
//        fn(true) in a reserve, now and on each change), translate(text), setTimeout }
export function install(env) {
    const main = createReserve({
        document: env.document,
        body: env.page.body,
        ask: (event, ...values) => env.engine.trigger(event, ...values),
        hide: () => env.page.hide(),
        cutscene: env.cutscene,
        names: {
            species: g => nameOf(g.speciesName, g.species, env.translate),
            type: g => nameOf(g.type, String(g.type || '').replace('WildTerritory_SocialGroupType_', ''), env.translate),
            reserves: g => reserveNames(g.reserves, env.translate),
        },
        setTimeout: env.setTimeout,
    });
    env.engine.on('RGM_Groups', main.onGroups);
    env.engine.on('RGM_Group', main.onGroup);
    env.engine.on('RGM_Done', main.onDone);
    env.page.onShow(main.show);
    env.page.onHide(main.hide);
    let remove = null;
    env.onReserve(on => {
        if (on && !remove) {
            remove = env.addButton({ mod: NAME, id: 'reserve', icon: ICON, label: LABEL, order: 20,
                onClick: () => (env.page.isShown() ? env.page.hide() : env.page.show()), isOn: () => env.page.isShown() });
        }
        else if (!on && remove) {
            remove();
            remove = null;
        }
    });
    return main;
}

export async function start(mod) {
    const [{ addToolbarButton }, Loc, { DataStoreHelper }] = await Promise.all([import('/js/beast/hooks.js'),
        import('/js/common/core/Localisation.js'), import('/js/common/util/DataStoreHelper.js')]);
    install({
        engine: globalThis.engine,
        document: globalThis.document,
        page: mod.pages.get('Reserve'),
        cutscene: () => mod.settings.get('cutscene') === true,
        addButton: addToolbarButton,
        // The HUD's own mark for a wildlife reserve
        onReserve(fn) {
            const helper = new DataStoreHelper();
            helper.addPropertyListener(['ui', 'HUD'], 'releaseToWildHUD', fn);
            helper.getAllPropertiesNow();
        },
        translate: text => Loc.translate(text),
        setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    });
}

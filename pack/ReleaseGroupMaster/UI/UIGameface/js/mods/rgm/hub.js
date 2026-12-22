// Release Group Master on BEAST's hub page: the Group Planner page, and its button on the Release Groups tab.
// BEAST calls start(mod) once. install takes all it needs, so Node tests it.
import { createHeader, TAB } from './header.js';
import { createPlanner } from './planner.js';
import { createPlannerPage } from './plannerpage.js';
import { createStorage } from './storage.js';

const NAME = 'ReleaseGroupMaster';

// env: { engine, document, page (BEAST's), hook(root, after), translate(text), now(), setTimeout }
export function install(env) {
    const storage = createStorage({ engine: env.engine, translate: env.translate });
    let main = null;
    const planner = createPlanner(storage, { now: env.now, setTimeout: env.setTimeout, pause: storage.pause, changed: what => main && main.changed(what) });
    main = createPlannerPage(planner, { document: env.document, body: env.page.body, setTimeout: env.setTimeout });
    env.page.onShow(main.show);
    env.page.onHide(main.hide);
    env.hook(TAB, createHeader({ document: env.document, icon: 'img/icons/IconReleaseToWild.svg', label: 'Group Planner', onClick: () => env.page.show() }));
    return planner;
}

export async function start(mod) {
    const [{ addComponentHook }, Loc] = await Promise.all([import('/js/beast/hooks.js'), import('/js/common/core/Localisation.js')]);
    install({
        engine: globalThis.engine,
        document: globalThis.document,
        page: mod.pages.get('Planner'),
        hook: (root, after) => addComponentHook({ mod: NAME, id: 'planner', root, after }),
        translate: text => Loc.translate(text),
        now: () => globalThis.performance.now(),
        setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    });
}

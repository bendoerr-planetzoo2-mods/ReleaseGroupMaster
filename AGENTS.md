# Agent guide: Release Group Master

Read this first. Updated: 2026-12-21.

## 1. Bottom line

1.1. Release Group Master (RGM) is a Planet Zoo 2 mod, loaded through BEAST. It plans and makes release groups from the animals in storage, and releases the finished ones into a wildlife reserve. Spec: `docs/2026-12-21 Release Group Master spec.md`. Build plan: `docs/2026-12-21 Release Group Master release 1 plan.md`. Work the plan's steps in order; each step is one PR.

1.2. Sister repos: `bendoerr-planetzoo2-mods/BEAST` (the loader), `bendoerr-planetzoo2-mods/TradeCenterMaster` (the look, the gene score), `bendoerr-planetzoo2-mods/ZooBreedingMaster` (park pages, work in a running park). Read them and copy from them; never change them from here.

1.3. If the code or the game contradicts a step, stop, record the deviation and its reason in the plan's section 9, then continue.

## 2. Rules

2.1. Never write to the game install or the Saves folder, except installing a mod into `<install>\Win64\ovldata\<Mod>`, only while the game is closed, after copying the saves and backing up the mods already there.

2.2. Never commit game files, text extracted from the game, or the table of the game's release group limits. Tests use made-up group types; the real table is read from outside the repo (plan 3.9).

2.3. Branches and PRs; squash merges; never push to `main` or tags. Commit with the global git identity; commits are GPG-signed. Never override the identity or skip signing.

2.4. Line endings: LF (`.gitattributes`).

2.5. Docs: NATO style. Bottom line first, numbered paragraphs, tables. Grade facts **proven** (seen in game), **offline** (read from game files or tested outside the game) or **guess**.

2.6. Code comments are short and plain: what a reader needs to know, with no plan, spec or session codes.

2.7. Do not change Windows security settings; the owner sets them.

2.8. **Actions run on their button's click:** no second click, no confirm dialog. The check marks and the cart are the player's check (spec 3.7, 4.2). A reviewer who thinks an action needs a confirm raises it as a question to the owner, not a change.

2.9. **The look follows the game.** RGM's pages follow BEAST's `DESIGN.md`: the game's own colors, sizes, icons, words and controls, with BEAST's shared classes (`fieldkit.css`). A departure from the game needs the owner's explicit approval; review advice is not approval.

2.10. Commit subjects and PR titles are for readers who have never seen the plan. GitHub makes the PR title the commit subject on `main`, so write both the same way:

| Rule | Detail |
|---|---|
| Say what it does | Imperative, capitalized, no full stop, no scope or prefix |
| Start with a gitmoji | The emoji itself, not its shortcode |
| Plain words | No plan, spec, session or step codes. Mods by their full names |
| Short | At most 72 characters, not counting the gitmoji but counting the PR number GitHub adds |
| Attribution | No "Co-Authored-By" or "Generated with" lines, in commits or PRs |

## 3. Environment

| Item | Path |
|---|---|
| Game install | `D:\SteamLibrary\steamapps\common\Planet Zoo 2` |
| Mods folder | `<install>\Win64\ovldata` |
| cobra-tools and its Python | `C:\Users\Rowl\Projects\Helix\cache\tools` (`cobra-tools`, `venv`) |
| Lua 5.3.6 | cobra-tools' `modules\formats\utils\luadec\lua.exe` (and `luac.exe`) |
| BEAST checkout (`BEAST`) | `C:\Users\Rowl\Projects\BEAST` |
| Session findings, the limits table, the optimizer's bench | `C:\Users\Rowl\Projects\Helix\cache\rgm-probe` (never committed) |

## 4. Commands

| Task | Command (from this repo's root unless said) |
|---|---|
| Build the pack | from a BEAST checkout: `<venv python> tools\build_pack.py --cobra-tools <cobra-tools> --python <venv python> --src <ReleaseGroupMaster>\pack\ReleaseGroupMaster --out <scratch>` |
| Lua tests | `BEAST=<BEAST checkout> lua tests/lua/test_<name>.lua`. Without `BEAST`, `test_beast.lua` is skipped and says so, unless `CI` is set or `BEAST_REQUIRED=1`: then it fails. CI checks out BEAST's `main` and sets `BEAST` |
| Global names | `python tools/check_globals.py --luac <luac> pack/ReleaseGroupMaster/Main/*.lua`; its own test: `python tests/test_check_globals.py <luac>` |
| Page tests (Node 22+) | `node --test "tests/**/*.test.mjs"`. With `RGM_LIMITS=<the session findings' folder>` the plan is also tested under the game's own limits; without it those tests are skipped and say so |
| Test builds | Every push to `main` whose tests pass publishes the pack as a pre-release, `v<version>.<yymmddhhmmss>` (the commit's time, UTC). The version in the game does not change (`.github/workflows/ci.yml`, job `pack`, which runs BEAST's `pack.yml`) |
| Cut a release | 1. Bump `version` in `pack/ReleaseGroupMaster/Main/database.releasegroupmasterluadatabase.lua` in a pull request and merge it. The notes list the commits since the last release; to write them by hand, add `docs/release-notes/vX.Y.Z.md`. 2. Preview: `gh workflow run release.yml -f tag=vX.Y.Z`, then read the run summary. 3. The owner pushes the tag on `main`: `git fetch origin && git tag vX.Y.Z origin/main && git push origin vX.Y.Z`. The release publishes only once CI on that commit has passed, and waits up to 20 minutes for a run still going |

## 5. Layout

| Path | What |
|---|---|
| `pack/ReleaseGroupMaster/Main/database.releasegroupmasterluadatabase.lua` | Tells BEAST about the mod (`AddBEASTMod`) |
| `pack/ReleaseGroupMaster/Main/rgm.groups.lua` | Makes a finished release group from animals in storage, on the Release Groups tab |
| `pack/ReleaseGroupMaster/Main/rgm.storage.lua` | Reads the animals in storage and what each kind of group needs, on the Release Groups tab |
| `pack/ReleaseGroupMaster/Main/rgm.game.lua` | What the Lua modules share: the log, reading the screens' data, the page's events |
| `pack/ReleaseGroupMaster/Main/rgm.reserve.lua` | Releases finished groups into the open reserve, on BEAST's park tick |
| `pack/ReleaseGroupMaster/UI/UIGameface/js/mods/rgm/` | Page code: `park.js` (the button, the wiring), `reserve.js` (the Reserve Release page), `hub.js` and `header.js` (the Group Planner's button and wiring), `storage.js` (what Lua read, in the planner's shape), `plannerpage.js` (the Group Planner page) on `planner.js` (its work: reading, planning, the cart, forming), `plan.js` (the plan for one species) with `model.js`, `bound.js`, `exact.js`, `matching.js`, `search.js`, `slots.js` and `score.js`, `ui.js` and `text.js` (the pieces pages are made of) |
| `pack/ReleaseGroupMaster/UI/UIGameface/css/mods/rgm.css` | The pages' styles. `tests/css.test.mjs` checks that every class has a use and a style |
| `tests/lua/` | Lua tests |
| `tests/` | Node tests (`*.test.mjs`), a small stand-in for the page's DOM (`helpers/dom.mjs`), and the global-name check's own test |
| `tools/` | The global-name check |

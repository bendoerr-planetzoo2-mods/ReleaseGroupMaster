# Release Group Master

A Planet Zoo 2 mod that makes and releases release groups in a few clicks, where the game takes one click at a time.

[Install](#install) · [Something wrong?](#if-something-looks-wrong) · [AI use](#how-ai-is-used-here) · [For developers](#for-developers)

- **Group Planner**, on the Release Groups tab in Animal Trading & Storage. It works out which release groups free the most animals from your storage, sending the lowest genes first. You put the groups you want in a cart, and **Form** makes them, finished and ready.
- **Reserve Release**, on the left toolbar in a wildlife reserve. It lists your finished groups that this reserve takes. You pick some or all, and **Release** releases them one after another.

## Is it safe to install?

- **It acts only when you click.** Nothing is formed or released until you press Form or Release. Your ticks and the cart are the check.
- **It leaves out what it should.** Animals tagged Keep, animals you've listed on the Market, animals the game refuses, species you haven't researched yet, and species that live in shoals are never put in a group.
- **It never edits your save files.** After a release without the cutscene, it asks the game for its usual autosave, as the cutscene does. That way the release isn't lost if the game closes before the next save.
- **It works through the game.** It forms and releases groups with the game's own functions, which talk to the game's servers. It opens no connections of its own, and it waits between server actions (BEAST's action pause).
- **It stops if the game changes.** If a game update removes something it needs, it says what's missing and does nothing.
- **It's easy to remove.** It's one folder. Its one setting, whether to play the release cutscene, is kept in your player profile, and only if you change it.

## How AI is used here

AI agents wrote most of Release Group Master's code and documents, at Ben Doerr's direction, and Ben merged every change. Three AI agents, OldManBendoBot, Lilith and code kitten, reviewed every code change from #4 on. Most pull requests record what Ben saw when he tried the change in the game.

## Install

> [!NOTE]
> There's no download yet. Release Group Master is still being built.

You need [BEAST](https://github.com/bendoerr/BEAST) and a franchise played online.

1. Close the game.
2. Install BEAST, as its README says.
3. Put the `ReleaseGroupMaster` folder in the game's `Win64\ovldata` folder, beside `BEAST`.
4. Start the game. The line at the bottom left of the main menu names Release Group Master once it has loaded.

To release groups, open a wildlife reserve and press the Reserve Release button on the left toolbar.

> [!CAUTION]
> A release is permanent. Check the groups you've picked before you press Release.

**Updating?** Replace the old `ReleaseGroupMaster` folder with the new one.

**Removing it?** Close the game and delete the `ReleaseGroupMaster` folder. Groups it has formed or released stay as they are. Its setting stays in your player profile, unused.

## If something looks wrong

- **It isn't showing up.** The line at the bottom left of the main menu names mods that were skipped or failed, and says why. If another mod replaces the Release Groups tab or a reserve's screen, BEAST's mods are off there.
- **"The game has changed: … is missing".** A game update changed something the mod uses. It does nothing until it is updated.
- **"The game didn't show the animals' storage tags".** Without the tags it can't tell which animals you keep, so it plans nothing. Close the Group Planner and open it again.
- **"An empty group is still on the Release Groups tab".** The Planner makes an empty group for a moment to see which animals the game refuses, and the game didn't remove it in time. Delete it on the Release Groups tab.
- **Found a bug?** Tell the place you got Release Group Master from.

That's all you need to play. Everything below is for developers.

---

# For developers

- **What it's made of:** two pages in JavaScript and four Lua engines, in [`pack/ReleaseGroupMaster`](pack/ReleaseGroupMaster). [AGENTS.md](AGENTS.md) has the layout, the rules and the commands.
- **What it does and why:** the [spec](docs/2026-12-21%20Release%20Group%20Master%20spec.md), the [release 1 plan](docs/2026-12-21%20Release%20Group%20Master%20release%201%20plan.md) and the [test report from inside the game](docs/experiments).

## Build

You need Windows, Python, [cobra-tools](https://github.com/OpenNaja/cobra-tools) and a [BEAST](https://github.com/bendoerr/BEAST) checkout. From the BEAST checkout:

```powershell
python tools\build_pack.py --cobra-tools C:\path\to\cobra-tools --src C:\path\to\ReleaseGroupMaster\pack\ReleaseGroupMaster --out build
```

Then copy `build\ReleaseGroupMaster` to the game's `Win64\ovldata` folder, with the game closed.

## Test

You don't need the game. From the repo's root, with Node 22 or newer, Lua 5.3 and Python:

```powershell
node --test "tests/**/*.test.mjs"
lua5.3 tests/lua/test_reserve.lua
python tests/test_check_globals.py luac5.3
python tools/check_globals.py --luac luac5.3 pack/ReleaseGroupMaster/Main/*.lua
```

Each `tests/lua/test_*.lua` file is its own test. Set `BEAST` to a BEAST checkout to run `test_beast.lua` too.

## Credits

[ACKNOWLEDGMENTS.md](ACKNOWLEDGMENTS.md) says who did what. [MIT licence](LICENSE). Release Group Master is unofficial and isn't affiliated with Frontier Developments.

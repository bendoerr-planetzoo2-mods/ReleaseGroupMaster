# Release Group Master

A Planet Zoo 2 mod that makes and releases release groups in a few clicks, where the game takes one click at a time.

[Install](#install) · [Something wrong?](#if-something-looks-wrong) · [AI use](#how-ai-is-used-here) · [For developers](#for-developers)

- **Group Planner**, on the Release Groups tab in Animal Trading & Storage. It works out which release groups free the most animals from your storage, sending the lowest genes first. You put the groups you want in a cart, and **Form** makes them, finished and ready.
- **Reserve Release**, on the left toolbar in a wildlife reserve. It lists your finished groups that this reserve takes. You pick some or all, and **Release** releases them one after another.

## Is it safe to install?

- **It acts only when you click.** Nothing is formed or released until you press Form or Release. Your ticks and the cart are the check.
- **Opening the Planner reads, then tidies up.** For each species it makes an empty group for a moment, to see which animals the game refuses, then deletes it. It sets your Storage search and filters aside while it reads the Keep tags, then puts them back.
- **It leaves out what it should.** Animals tagged Keep, animals you've listed on the Market, animals the game refuses, species you haven't researched yet, and species that live in shoals are never put in a group.
- **It never edits your save files.** When a run of releases without the cutscene ends, it asks the game for its usual autosave, as the cutscene does, so the releases aren't lost if the game closes before its next save.
- **It works through the game.** It forms and releases groups with the game's own functions, which talk to the game's servers. It opens no connections of its own. Between one group and the next, when forming and when releasing, it waits BEAST's action pause.
- **It stops if the game changes.** If a game update removes something it needs, it says what's missing and does nothing.
- **It's easy to remove.** It's one folder. Its one setting, whether to play the release cutscene, is off by default. It's kept in your player profile only if you change it on BEAST's settings page.

## How AI is used here

**AI wrote most of the code and documentation in Release Group Master. I directed all of it.**

I've been a software engineer for 20 years, and software craftsmanship is what I've built my name on. I won't put that name on anything that doesn't meet the standards I've held my whole career. That includes Release Group Master.

So no, it isn't vibe coded. Vibe coding tends to chase one thing, "it works", at the cost of everything else. I hold Release Group Master to four: it has to work, perform well, be good to use and be maintainable.

I work with AI the way a principal engineer works with junior engineers. I'm involved in every part of the project: I set the direction, make the calls and decide when something is good enough. I leave the typing to the AI, and it's very fast at it.

If the past year of AI has taught me anything, it's that the value of my work is in the outcome, and for me the outcome is more than "it works".

## Install

> [!NOTE]
> There's no download yet. Release Group Master is still being built.

You need [BEAST](https://github.com/bendoerr/BEAST), in its newest version, and a franchise played online. Early test builds of BEAST 0.1 lack parts Release Group Master needs.

1. Close the game.
2. Install BEAST, as its README says.
3. Put the `ReleaseGroupMaster` folder in the game's `Win64\ovldata` folder, beside `BEAST`.
4. Start the game. The line at the bottom left of the main menu names the mods that loaded, such as `ReleaseGroupMaster 0.1`.

> [!CAUTION]
> Don't install it with PZ2QoL. PZ2QoL replaces the same game screens, and BEAST then turns its mods off there.

To form groups, open the Group Planner on the Release Groups tab. To release them, open a wildlife reserve and press the Reserve Release button on the left toolbar.

> [!CAUTION]
> Forming and releasing are both permanent. Formed animals can't return to your zoos. Check the cart before you press Form, and your picks before you press Release.

**Updating?** Close the game, then replace the old `ReleaseGroupMaster` folder with the new one.

**Removing it?** Close the game and delete the `ReleaseGroupMaster` folder. Groups it has formed or released stay as they are. Its setting stays in your player profile, unused.

## If something looks wrong

- **It isn't showing up.** The line at the bottom left of the main menu marks a mod that didn't load as failed, or as skipped with the reason. If a message says BEAST's mods are off, another mod such as PZ2QoL has probably replaced the same screens. See BEAST's README.
- **"The game has changed: … is missing".** A game update changed something the mod uses. It does nothing until it is updated.
- **"The game didn't show the animals' storage tags".** Without the tags it can't tell which animals you keep, so it plans nothing. Close the Group Planner and open it again.
- **"… empty group is still on the Release Groups tab".** The mod asked the game to delete a group it made, and got no answer in time. If an unfinished group is left on the tab, delete it there.
- **Found a bug?** Tell the place you got Release Group Master from.

That's all you need to play. Everything below is for developers.

---

# For developers

- **What it's made of:** the pages in JavaScript and the Lua that runs in the game, in [`pack/ReleaseGroupMaster`](pack/ReleaseGroupMaster). [AGENTS.md](AGENTS.md) has the layout, the rules and the commands.
- **What it does and why:** the [spec](docs/2026-12-21%20Release%20Group%20Master%20spec.md), the [release 1 plan](docs/2026-12-21%20Release%20Group%20Master%20release%201%20plan.md) and the [test report from inside the game](docs/experiments).

## Build

You need Windows, [cobra-tools](https://github.com/OpenNaja/cobra-tools), a [BEAST](https://github.com/bendoerr/BEAST) checkout, and Python 3.11 or newer with cobra-tools' packages installed. To use another Python, add `--python FILE`. From the BEAST checkout:

```powershell
python tools\build_pack.py --cobra-tools C:\path\to\cobra-tools --src C:\path\to\ReleaseGroupMaster\pack\ReleaseGroupMaster --out build
```

Then copy `build\ReleaseGroupMaster` to the game's `Win64\ovldata` folder, with the game closed.

## Test

You don't need the game. CI runs these steps on Ubuntu, with Lua 5.3, Python and Node 22 or newer. `test_beast.lua` checks the registration against BEAST's own code: set `BEAST` to a BEAST checkout, or it's skipped.

```bash
git ls-files -z '*.lua' | xargs -0 -n1 luac5.3 -p
python3 tests/test_check_globals.py luac5.3
python3 tools/check_globals.py --luac luac5.3 $(git ls-files 'pack/*/Main/*.lua')
failed=0; for f in tests/lua/test_*.lua; do lua5.3 "$f" || { echo "FAILED $f"; failed=1; }; done; test $failed -eq 0
node --test "tests/**/*.test.mjs"
```

## Credits

[ACKNOWLEDGMENTS.md](ACKNOWLEDGMENTS.md) says who did what. [MIT licence](LICENSE). Release Group Master is unofficial and isn't affiliated with Frontier Developments.

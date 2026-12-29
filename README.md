<p align="center">
  <img src="docs/brand/rgm-wordmark.svg" width="500" alt="Release Group Master: animal release toolkit, a Planet Zoo 2 BEAST mod">
</p>

<h3 align="center">Master the return to the wild.</h3>

<p align="center">
  <a href="docs/player-guide.md">Player guide</a> ·
  <a href="#how-it-packs-your-groups">How it packs</a> ·
  <a href="#install">Install</a> ·
  <a href="#if-something-looks-wrong">Something wrong?</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#for-developers">For developers</a> ·
  <a href="#ai-disclosure">AI disclosure</a>
</p>

A Planet Zoo 2 mod that puts release groups together for you and releases them in a few clicks.

<p align="center">
  <a href="docs/player-guide.md#group-planner"><img src="docs/images/group-planner.png" width="860" alt="The Group Planner: planned groups for all species, with three of them in the cart"></a>
</p>

<p align="center">
  <a href="docs/player-guide.md#reserve-release"><img src="docs/images/reserve-release.png" width="860" alt="Reserve Release in the Great Rift Valley Reserve, with one Cape Buffalo group selected"></a>
</p>

It adds two pages:

- **Group Planner**, on the Release Groups tab in Animal Trading & Storage. It works out which groups free the most animals from your storage, lowest genes first. Put the ones you want in the cart and press **Form**.
- **Reserve Release**, on the left toolbar in a wildlife reserve. It lists your finished groups. Pick some or all of those this reserve takes and press **Release**.

## BEAST Ecosystem

| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; | GitHub | Nexus | What it does |
|:---:|---|---|---|
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/BEAST/main/docs/brand/beast-paw.svg" width="40" height="40" alt=""> | [BEAST](https://github.com/bendoerr-planetzoo2-mods/BEAST) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/105) | **Unleash the ecosystem.** UI/UX Modding Framework and Loader. Lets mods share the game's screens. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/TradeCenterMaster/main/docs/brand/tcm-icon.svg" width="40" height="40" alt=""> | [Trade Center Master](https://github.com/bendoerr-planetzoo2-mods/TradeCenterMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/106) | **Master the market.** Discover market insights, list, trade, release and reprice your animals in bulk. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/ZooBreedingMaster/main/docs/brand/zbm-icon.svg" width="40" height="40" alt=""> | [Zoo Breeding Master](https://github.com/bendoerr-planetzoo2-mods/ZooBreedingMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/107) | **Master the family tree.** Plans each species' breeding and makes the moves, when you say so or by itself. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/ReleaseGroupMaster/main/docs/brand/rgm-icon.svg" width="40" height="40" alt=""> | [Release Group Master](https://github.com/bendoerr-planetzoo2-mods/ReleaseGroupMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/108) | **Master the return to the wild.** Optimize, pack and automate release groups. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/GeneLensMaster/main/docs/brand/glm-icon.svg" width="40" height="40" alt=""> | [Gene Lens Master](https://github.com/bendoerr-planetzoo2-mods/GeneLensMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/109) | **Master the gene pool.** Discover the game's hidden genetics. |

## How it packs your groups

Packing release groups is a puzzle, because every group you make leaves fewer animals for the next one. Say you have 2 male and 8 female blue wildebeest. Two mixed groups, each a male with three females, release 8 animals and leave 2 females behind. Two groups of four females, plus each male on his own, release all 10.

The Group Planner solves that puzzle for each species in your storage. It looks for:

1. **The most animals released.**
2. **Then the lowest genes.** If two plans release the same number, it takes the one with the lower average genes.

The most animals comes first, so your best ones can end up in the plan too. Tag the ones you want to stay **Keep** in storage. The [FAQ](#faq) says what else it leaves out.

Every group it plans meets the game's own limits for that kind of group: how many males and females it needs, the lowest longevity, fertility and immunity each animal can have, and how much genetic diversity the group needs as a whole. The mod reads those limits from the game.

How it finds the plan depends on the herd:

| Herd | What it does | Is it the best plan? |
|---|---|---|
| 13 animals or fewer | Looks at every group they could make and picks the best combination | Always |
| Any number, if the species only goes alone or as a male and a female | Works out the best matches | Always |
| Bigger herds of other species | Works out the best result any plan could reach. Then it builds a plan and keeps regrouping a few animals at a time to get closer to it | Usually. A plan that reaches that result can't be beaten, so the mod stops there. Otherwise you get the best plan it finds in 0.3 seconds of computing |

**Not enough free slots?** Every release group takes a slot. If a plan has more groups than you have free slots, the mod plans again for the slots you have, and bigger groups win. **All species** shares the slots among your species, and a single species' page plans as if it had them all. With two free slots, the wildebeest above go in two groups of four, mixed or all female.

It's the same kind of puzzle as arranging kidney swaps between donors and patients, and the mod uses methods from that field. The [spec](docs/2026-12-21%20Release%20Group%20Master%20spec.md#3b-the-plan-the-optimizer) has the math, the tests and the sources.

## Install

> [!NOTE]
> **Questions or trouble?** Come and ask on [Discord](https://discord.gg/xZvnJqwAX9).

> [!CAUTION]
> **Compatibility:** Don't use it with other mods that change the game's interface, unless they're BEAST mods too. Those mods take over a whole game screen, and Release Group Master won't show up on a screen another mod has taken.

1. Install [BEAST](https://github.com/bendoerr-planetzoo2-mods/BEAST) first: 1.0 or a newer 1.x.
2. Download the `ReleaseGroupMaster` zip from [Nexus](https://www.nexusmods.com/planetzoo2/mods/108) or the [latest release](https://github.com/bendoerr-planetzoo2-mods/ReleaseGroupMaster/releases/latest) and unzip it.
3. Close the game.
4. Open the game's folder. In Steam, right-click Planet Zoo 2, then **Manage** > **Browse local files**.
5. Put the `ReleaseGroupMaster` folder in `Win64\ovldata`, next to the `BEAST` folder.
6. Start the game. The line at the bottom left of the main menu names the mods that loaded.

It works only in an online Franchise.

**Updating?** Close the game and replace the old `ReleaseGroupMaster` folder with the new one.

**Removing it?** Close the game and delete the `ReleaseGroupMaster` folder. Groups you've already formed or released stay as they are.

## If something looks wrong

> [!NOTE]
> **Questions or trouble?** Come and ask on [Discord](https://discord.gg/xZvnJqwAX9).

- **It isn't showing up, or a message says BEAST's mods are off.** The line at the bottom left of the main menu names the mods that loaded, and says why any were skipped. Another mod may have replaced the same screens.
- **"The game has changed: … is missing".** A game update changed something the mod uses, so it needs a new version.
- **"The game didn't show the animals' storage tags".** Close the Group Planner and open it again.
- **"… empty group is still on the Release Groups tab".** Delete that group on the tab.
- **Found a bug?** You can also [open an issue](https://github.com/bendoerr-planetzoo2-mods/ReleaseGroupMaster/issues) or talk to me on [Discord](https://discord.gg/xZvnJqwAX9).

## Maintenance Commitment

I am committing to maintain BEAST and its four mods for a minimum of 12 months (all of 2027), even if I stop playing. That means I'll make sure they continue to work with each game release, and I'll address issues and help troubleshoot.

## FAQ

**Can I undo a group or a release?**<br>
No. Animals in a finished group can't go back to a zoo, and released animals are gone.

**Will it use animals I want to keep?**<br>
Not if you tag them Keep. It also skips animals listed on the Market, animals the game won't take, such as sick or pregnant ones, species you haven't researched yet, and species that live in shoals.

**Can I watch the release cutscene?**<br>
Yes. Turn on **Play release cutscene** on BEAST's settings page.

**Why does an empty group appear when I open the Group Planner?**<br>
It makes one for a moment to see which animals the game will take, then deletes it.

**Does it change my save?**<br>
It doesn't edit the file. It forms and releases groups through the game, and the game autosaves after a run of releases.

**Why does it wait between groups?**<br>
So it doesn't hammer the game's servers. The wait is 1.5 seconds. You can change it on BEAST's settings page, down to 1 second.

That's all you need to play. Everything below is for developers.

---

# For developers

- **What it's made of:** the pages in JavaScript and the Lua that runs in the game, in [`pack/ReleaseGroupMaster`](pack/ReleaseGroupMaster). [AGENTS.md](AGENTS.md) has the layout, the rules and the commands.
- **What it does and why:** the [spec](docs/2026-12-21%20Release%20Group%20Master%20spec.md), the [release 1 plan](docs/2026-12-21%20Release%20Group%20Master%20release%201%20plan.md) and the [test report from inside the game](docs/experiments).
- **What it looks like:** the [logo, colours and typefaces](docs/brand).

## Build

You need Windows, [cobra-tools](https://github.com/OpenNaja/cobra-tools), a [BEAST](https://github.com/bendoerr-planetzoo2-mods/BEAST) checkout, and Python 3.11 or newer with cobra-tools' packages installed. To use another Python, add `--python FILE`. From the BEAST checkout:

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

---

## AI Disclosure

### What AI costs the planet

Planet Zoo 2 is a game that encourages conservation, and I use AI to make mods for it. AI runs in data centers that use a lot of electricity and water. Much of that electricity still comes from [burning fossil fuels](https://www.iea.org/reports/energy-and-ai/energy-supply-for-ai). That's bad for the climate and it's bad for animals. If that's why you don't like seeing AI in a Planet Zoo mod, I get it, and I think it's a fair reason to skip this one.

I still use AI, and I don't know what my share of the damage is. In December 2026 I started donating $100 a month to the [Renewable Energy Wildlife Institute](https://rewi.org). They fund and do research on building wind and solar without hurting wildlife, like stopping turbines when eagles or bats are near. I don't think a donation cancels anything out. It just seemed like the right place to start.

If you want to help too:

- **Go to a local hearing.** It's free. Clean energy projects often need local approval, and the folks who support them often don't show up.
- **Support a group that gets folks there.** [Greenlight America](https://www.greenlightamerica.org) does this across the US. A local group is great too.
- **Help protect wildlife near wind and solar.** [Donate to REWI](https://rewi.org/get-involved/donate/).

### How AI is used here

**AI wrote most of the code and documentation in Release Group Master. I directed all of it.**

I've been a software engineer for 20 years, and software craftsmanship is what I've built my name on. I won't put that name on anything that doesn't meet the standards I've held my whole career. That includes Release Group Master.

So no, it isn't vibe coded. Vibe coding tends to chase one thing, "it works", at the cost of everything else. I hold Release Group Master to four: it has to work, perform well, be good to use and be maintainable.

I work with AI the way a principal engineer works with junior engineers. I'm involved in every part of the project: I set the direction, make the calls and decide when something is good enough. I leave the typing to the AI, and it's very fast at it.

If the past year of AI has taught me anything, it's that the value of my work is in the outcome, and for me the outcome is more than "it works".

## License

[MIT license](LICENSE) · [Acknowledgments](ACKNOWLEDGMENTS.md)

Release Group Master is unofficial and isn't affiliated with Frontier Developments.

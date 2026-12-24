# Release Group Master: release 1 plan (2026-12-21)

Status: approved. Builds release 1 of the [spec](2026-12-21%20Release%20Group%20Master%20spec.md) (draft 7).

## 1. Bottom line

1.1. Release 1 is the whole spec, in two pieces: **Reserve Release** first, then the **Group Planner**. Each works without the other.

1.2. RGM needs nothing new from BEAST (6.1).

1.3. Three stages, each ending in a check:

| Stage | Builds | Check |
|---|---|---|
| 1 | Reserve Release: the engine, the page, the button and the cutscene setting | S3: groups released in a reserve |
| 2 | The plan: the optimizer, outside the game | Tests against the exact best plan |
| 3 | The Group Planner: reading storage, the page and the cart, Form | S4: what the game tells about stored animals. S5: groups formed; release 1 whole |

1.4. After stage 1 RGM can be installed and used with Reserve Release alone.

1.5. **Deviation clause:** if the code or the game contradicts a step, stop, record the deviation and its reason in section 9, then continue.

## 2. Approach

2.1. **Game facts before code that rests on them.** Section 6.3 lists what isn't proven yet. Each item is checked in the first session that can, before the step that needs it is finished.

2.2. **Follow the game's own path.** Where the game already does a thing (the release, the cutscene, the save, the group limits), RGM makes the same call and keeps no rule of its own.

2.3. **Pictures first.** Each page is drawn as a picture and agreed before it is built.

## 3. Decisions

| # | Decision | Reason |
|---|---|---|
| 3.1 | Layout as Trade Center Master's: `pack/ReleaseGroupMaster/`, Lua `Main/rgm.*`, page code `js/mods/rgm/` | One pattern across the mods |
| 3.2 | **Reserve code runs on BEAST's park tick.** The page's events only queue work | The tick has BEAST's park guard, time limit and error switch. Zoo Breeding Master moves animals from it (its S38), and it ran in the reserve during S1. A release from it isn't tried yet (6.3 a); if it fails, the engine runs from `GameHelpers.ModeHelper.Advance`, which S1 and S2 proved |
| 3.3 | **Instant release:** `RequestReleaseCommittedGroup`. **With the cutscene:** the game's own queue, `SetQueuedReleaseGroup`, which the park HUD empties by itself | The Release Groups tab's own Release button uses that queue (S1 3.10). RGM then needs no handle on the HUD |
| 3.4 | **A release counts when the server says so:** `CommittedGroupRewardCC` brings the reward, `CommittedGroupReleased` the result (`bSuccessful`). With no answer in 10 s, RGM reads the list again: a group that is gone was released, one still there was not, and the run stops | Answers came in 0.3 to 0.8 s (S1 3.11). After silence, going on could hide a fault |
| 3.5 | **An autosave ends every run of instant releases** that released anything, after Stop or a refusal too: wait for `api.save.IsBusy()` to clear, then `api.save.RequestAutosave(player, "zooauto")` | The cutscene does exactly this (`editors.animal.releasetowilduimode.lua` 199 to 202) and the instant call doesn't. Without it, a game closed before the next save loses the released animals: the server has already taken the group |
| 3.6 | The reserve's button shows while the HUD's own flag `releaseToWildHUD` is on | The game sets it from the park's setting (`windows.mainhud.lua` 222 to 223), and its own pages read it |
| 3.7 | BEAST's action pause comes between releases, and between groups as they form | One pause for every mod (Trade Center Master's spec 8.2) |
| 3.8 | The optimizer is plain JavaScript with no game imports, carried from the bench that tested it (spec 3B.4a) | It is tested and timed without the game |
| 3.9 | **The game's limits table is never committed.** The repo's tests use made-up group types of every kind. A local test reads the real table named by `RGM_LIMITS`; without it the test is skipped with a counted line ("0 of 197 types") | Game data stays out of the repo, and a silent skip would look like a pass |
| 3.10 | Shared code is copied from Trade Center Master, and from Zoo Breeding Master's own pages. Each copy names its source | The spec's "no other mod needed" (12.1 i) |
| 3.11 | CI as the sister mods': Lua 5.3 compile and tests, Node 22 and 24, the bare-global check. It also checks out BEAST at a pinned commit and runs RGM's registration through BEAST's own code | BEAST is public. GitHub's checks fail on the private repos for now, so every suite is also run locally and the PR says so |
| 3.12 | One PR per step, squash-merged on the owner's word | As the sister mods |
| 3.13 | Sessions continue from S1 and S2. Reports go in this repo's `docs/experiments/`. Saves are copied first | |

## 4. Traceability

| Spec | Requirement | Steps |
|---|---|---|
| 2.2 | The reserve's toolbar button (3.6) | R2 |
| 4.1, 4.4 | The list, All and None, the total; how many groups need another reserve | R1, R2 |
| 4.2, 4.2a | Release, each row's result, Stop, the autosave | R1, R2 |
| 4.3, 4.3a | Both ways to release; the cutscene setting | R1, R2 |
| 3.3, 3B.1 to 3B.4, 3B.7 | The plan rule and the optimizer | P1, P2 |
| 3.6a, 3B.8, 3.9 | Slots | P2, P4 |
| 3.4, 3.4a | The animals left out, and why | P3 |
| 3.5, 3.6 | Limits and type names, read live | P3 |
| 3B.5, 3B.6 | Diversity pairs | P3 |
| 2.1, 3.1, 3.2 | The Planner's button and page; proposed groups; the cart | P4 |
| 3.7, 5.1 | Form | P5 |
| 9 | Speed | S3, S5 |

## 5. Steps

5.1. One PR per step, in order. The pack builds and every test passes after each.

5.2. **Stage 1: Reserve Release**

| # | Step | Files | Verify |
|---|---|---|---|
| R0 | Scaffold: the registration, CI, `AGENTS.md`, `CLAUDE.md`, `README.md`, `ACKNOWLEDGMENTS.md`, `LICENSE` (MIT, as Trade Center Master) | `Manifest.xml`, `Main/database.releasegroupmasterluadatabase.lua`, `.github/workflows/ci.yml`, `tools/check_globals.py` | The pack builds with BEAST's `tools/build_pack.py`; BEAST's own code accepts the registration |
| R1 | The reserve engine. In detail: 5.2a | `Main/rgm.reserve.lua`, `tests/lua/test_reserve.lua` | 5.2a |
| R2 | The page: a picture agreed first; then the button, the list, All, None, Release with its count and total, Stop, each row's result, the line for groups that need another reserve, and the "Play release cutscene" setting on BEAST's settings page | `js/mods/rgm/park.js`, `reserve.js`, `ui.js`, `text.js`; `css/mods/rgm.css` | Node: the list, the totals, a run's rows, a list that changes during a run, a page closed and opened again mid-run. Every class used is in the CSS |
| S3 | In Tanzania Reserve 2 and one zoo: 5.2b | | The report, with screenshots |

5.2a. **R1 in detail**

| Part | What it does | Verify (Lua, on a fake game) |
|---|---|---|
| The list | On the page's ask, and after each release: `GetReleaseGroupUIData()` once `WaitingForReleaseGroupData()` is false. Sends each group's ID, species, type name, animals and whether this reserve takes it (`bCanBeReleased`) | Groups taken and not taken; data still loading; an empty list |
| The reward | `creditsValue` from the Release Groups screen's data (6.3 b) | Known and not known |
| A run | The checked groups in the page's order, one at a time. Before each, its `bCanBeReleased` is read again | A group no longer taken ends its row, and the run goes on |
| Instant | The call, then the server's answer (3.4) | Released; refused by message; refused by server error (`AddServerErrorListener`); no answer, with the group gone and with it still there |
| With the cutscene | The queue (3.3). The next group waits until the cutscene mode has ended | One queued at a time; the reserve closed mid-cutscene |
| Stop | Ends the run after the group in hand | Stop before the first, between two and during one |
| The autosave | 3.5 | Once a run; none when nothing was released; it waits while a save is busy; none after cutscene releases, which save by themselves |
| Leaving | Trading & Storage open: the tick stands still and the run goes on after it. The reserve closed: the run ends and the message receivers are removed | Both, and no receiver left behind |

5.2b. **S3 in detail**

| # | Check |
|---|---|
| a | The button shows in the reserve and not in the zoo; Esc, the X, and a quit with the page open |
| b | The list against the game's own Release Groups tab, and the reward of each group before that tab is opened in this run of the game (6.3 b) |
| c | One group released instantly from BEAST's park tick (6.3 a), then three in a run, then a run stopped midway. Each reward against the server's message and the credits |
| d | The autosave after the run. Then a quit and a reload: the released animals are in the reserve |
| e | The reserve paused: what a release does (6.3 c) |
| f | The setting on: two groups with the cutscene, one after the other |
| g | Another reserve that refuses some groups: the line that counts them. Nothing is released there |
| h | Frame times with the page open, shut, and during a run |

It uses about eight of the owner's 30 finished groups.

5.3. **Stage 2: the plan, outside the game**

| # | Step | Files | Verify |
|---|---|---|---|
| P1 | The model: animals, types, limits, the gene score (Trade Center Master's `genes.js`), the bound (spec 3B.4 step 1), and the exact plan for small herds (step 2) | `js/mods/rgm/score.js`, `model.js`, `bound.js`, `exact.js` | Node: each limit at, just under and just over its number; the score against Trade Center Master's; the exact plan against a brute-force count of every plan on tiny herds; no plan beats the bound |
| P2 | Pairs by matching, the search, the time limit in slices, and the slots shared by price (spec 3B.4 steps 3 to 6, 3B.7, 3B.8) | `matching.js`, `search.js`, `slots.js`, `plan.js` | Node: matching and the search each equal the exact plan on seeded small herds; every plan meets every limit; a plan stopped at any slice is valid; the slots are never exceeded. Local, with `RGM_LIMITS`: the bench's results again (spec 3B.4a) |

5.4. **Stage 3: the Group Planner**

| # | Step | Files | Verify |
|---|---|---|---|
| S4 | What the game tells about stored animals, with the probe (RGMProbe 0.2.0, test equipment kept outside this repo): 6.3 d to h. It can run in the same start of the game as S3 | | The findings, and P3's way of reading chosen from them |
| P3 | The reader: the species with stored animals; each animal's ID, genes, listing, storage tag and the game's own refusal; each type's limits and name; the pair values where a type has a diversity limit | `Main/rgm.storage.lua`, `js/mods/rgm/storage.js` | Lua: read in steps, each waiting for the game; a tab closed mid-read; the scratch group deleted on every way out. Node: every reason to leave an animal out (spec 3.4), counted |
| P4 | The page: a picture agreed first; then the header button, the species list, the proposed groups, the cart, the slots used and free. Form is drawn and disabled | `js/mods/rgm/hub.js`, `planner.js`, `specieslist.js`, `cart.js`, `rgm.css` | Node: all species and one species; the cart never holds more groups than there are free slots; an animal is in one group at most; plans arrive a species at a time |
| P5 | Form (spec 3.7, 5.1): create, fill, save, finalize, one group at a time; Stop; a failed group deleted, its row saying why | `Main/rgm.groups.lua`, `cart.js` | Lua, on a fake game: each step waits for its answer; a refusal at each step; a listed member (code 5); the tab closed midway; no pending group left behind that RGM made |
| S5 | One species planned and formed, then a cart across several species; the plan's counts and averages against the game's own dialog; animals tagged Keep, listed and pregnant left out; the plan's time on the page; frame times. Then the new groups released with Reserve Release. Release 1 whole | | The report, with screenshots |

## 6. Findings

6.1. **BEAST has every part already** (`main` `31d0347`): hub and park pages, the left-toolbar button, component hooks for the Release Groups header, park ticks with the park guard, settings, the action pause, and server errors.

6.2. **What the code shows beyond the spec's draft 5:**

| # | Fact | Grade |
|---|---|---|
| a | S1's failed park calls came from the **hub** page's events; no event from a park page was tried. Spec 5.2 said "a page event" | Read from the probe's code |
| b | The cutscene autosaves the reserve; the instant call doesn't (3.5). Both sessions' reserve saves were written after their instant releases | Offline; the saves by their times |
| c | A refused release has its own message, `CommittedGroupReleased` with `bSuccessful` false | Offline (`editors.animal.releasetowilduimode.lua` 354 to 361) |
| d | The HUD clears its queue after one try, also when a cutscene is still running, so a second group queued too soon is lost | Offline (`windows.mainhud.lua` 1945 to 1950, 2049 to 2053) |
| e | The Release Groups screen fills `groups` as it opens (`UpdateAvailableReleaseGroups`), so `creditsValue` may be missing before that | Offline (`startscreen.globe.releasegroupshubmode.lua` 56) |
| f | The release dialog's animals carry their storage tag, so Keep can be read there | S1 3.2; seen only with no tag set. **Wrong:** the field is there, but always 0 (S8) |
| g | The game's compare-mates screen reads a stored animal's genes and listing by its ID (`GetMarketAnimalGenes`, `GetMarketAnimalCompareMatesData`). Zoo Breeding Master uses both in a zoo (its S39) | Proven in a zoo; not tried in the hub |
| h | The slots are in the screen's data: `groupsInStorage` and `storageCapacity` | Offline (`AnimalMarketReleaseGroups.js`) |
| i | The game sends a message for each step of a group: `PendingGroupCreated`, `PendingGroupUpdated`, `PendingGroupCommitted`, `CommittedGroupCreated`, `PendingGroupDeleted`, with its ID | Offline (the game's own objectives use three of them; all five names are in the game's program) |
| j | `GetAnimalsThatCanBeReleasedForSpecies` gives a species' animals that may be released, by ID, with name, sex and age. No group is needed for it | Offline (`editors.wildterritory.releasegroupstoragemode.lua` 402); tried in S4 |

6.3. **What wasn't proven when this plan was approved,** where it was checked, and the answer ([report](experiments/2026-12-21%20Sessions%20S3%20to%20S5.md)):

| # | Question | Session | If the answer is no | Answer |
|---|---|---|---|---|
| a | Does a release work from BEAST's park tick? | S3 | The engine runs from `ModeHelper.Advance` (3.2) | Yes |
| b | Is `creditsValue` there before the Release Groups tab is opened? | S3 | RGM asks for the update the tab asks for (6.2 e); failing that, a row shows its reward once released, and there is no total | No. RGM asks for the update, and has to name the reserve first |
| c | Does a release work while the reserve is paused? | S3 | The run waits until time runs | Yes |
| d | Do the by-ID reads (6.2 g) work in the hub? | S4 | Animals are matched to Storage's rows, as spec 3.4a says | Yes |
| e | Can the species with stored animals, and their animals, be read without making a scratch group for each? | S4 | One scratch group a species, made when its plan is asked for | The animals yes; the game's refusals no. The storage tag is in neither place (S8, spec 3.4c). So one empty group a species, or one for each sex |
| f | Does a scratch group take a slot, and what happens with none free? | S4 | The Planner says how many slots are free, and plans nothing at none | It does, until it is deleted (S6). None free: RGM makes none, as the game's own tab, and says so (tests only) |
| g | How fast can pair values be read? 0.4 s an animal is proven; 76 of S2's animals take 30 s at that pace | S4 | Species without a diversity limit are planned first; the others arrive as they are measured | Not needed: diversity follows from the genes (spec 3B.6) |
| h | What does a shoal's second number limit? | S4 | Shoals are left out of release 1, and the species list says so | The shoal's least health. Shoals stay out of release 1 |

## 7. Do not touch

- Game files and saves. The game makes its own autosave when asked (3.5).
- The sister mods' repos: read and copied from, never changed.
- BEAST, unless a session shows it needs a change; that is a PR of its own.
- Out of scope (spec 1.4): choosing breeders, listing on the Market, building reserves.

## 8. Risks and rollback

8.1. **A release can't be undone.** Nothing is released without a check mark and a press of Release. S3 starts with one group.

8.2. **A run cut off by a crash.** The groups released since the last save are gone from storage and missing from the reserve. The autosave comes at the end of the run, about a minute for 30 groups at BEAST's default pause.

8.3. **Forming can't be undone.** The game's finalize dialog says so: the animals can't go back to a zoo, and juveniles mature. The cart is the player's check, and S5 starts with one species.

8.4. **A crash while pairs are measured** leaves an empty pending group. The player can delete it in the game's own tab.

8.5. **The plan on the game's page may be slower** than on the test computer. It runs in slices with a time limit, and S5 measures it.

8.6. **A game update can change the screens' calls.** Each engine checks that its calls exist before a run, and the page says what is missing.

8.7. **Rollback:** delete `Win64\ovldata\ReleaseGroupMaster` with the game closed. RGM keeps one setting in the player profile and nothing else.

## 9. Deviations

| # | Step | What | Why |
|---|---|---|---|
| 9.1 | R2, P4 | The pages are built before their pictures were agreed. The pictures are drawn from the real page code | The owner asked for building without stops. Both pages are still open to change |
| 9.2 | P1, P2 | Pair matching is in P1 | The bound counts the most breeding pairs with it |
| 9.3 | P4, P5 | The Planner's page and the Form engine come before S4 and P3. The storage reader is a plug: `planner.js` says what it has to give | They rest on calls S1 and S2 proved. What is left for after S4 is the reader, the header button and the page's registration |
| 9.4 | P5 | Form waits for the game's own messages, not for changes on the screen | 6.2 i. To be seen in the hub in S4 |
| 9.5 | P4 | With fewer slots than groups, all species share the slots, and one species shows its own best plan for the free slots. An animal that is in the cart by one plan can't go in by the other | With 10 slots shared, small groups would vanish from their own species' page |
| 9.6 | P1, P2 | The gene limits hold for each animal, not for the group's average. The model, the bound, the exact plan and the search follow | S4: the edit window greys out every animal under a limit (spec 3.5) |
| 9.7 | P3 | No pairs are measured: the page works diversity out from the gene letters. The empty group is made for the game's refusals and the storage tag instead | S4: 6.3 e and g |
| 9.8 | S5 | Animals tagged Keep, pregnant or sick weren't seen left out, and the plan wasn't held against the finalize window number by number | The player has set no tags, and no line read named a sick or pregnant animal. RGM confirms the finalize window at once |
| 9.9 | P5 | Form uses the calls below the tab's functions, with its own group's ID, and knows a finished group by `PendingGroupCommitted` | The tab's functions work on the selected group, which the player can change (spec 5.1b) |
| 9.10 | P3 | The storage tag comes from the Storage tab's list, not from the empty group | S8: the edit window never has it, so animals tagged Keep were planned (spec 3.4c) |
| 9.11 | P4 | After a run of Form both lists are chosen again (spec 3.6a). They were chosen only when the Planner opened | Reviews of #22: with few slots, a list kept the plan for the old number of slots. In one test it offered 3 animals where 6 could go |

## 10. Sources

- Spec: `docs/2026-12-21 Release Group Master spec.md` (draft 6).
- Sessions S1 and S2: `Helix\cache\rgm-probe\FINDINGS.md`. The bench: `Helix\cache\rgm-probe\optimizer-bench`.
- BEAST `main` `31d0347`: `README.md`; `beast.modpages.lua`, `beast.tick.lua`, `beast.world.lua`, `beast.errors.lua`, `beast.settings.lua`; `toolbarcore.js`, `hooks.js`.
- Zoo Breeding Master: release 1 plan (this plan's layout); `AGENTS.md` section 6; `zbm.moves.lua`, `zbm.fetch.lua`, `zbm.facts.lua`.
- Trade Center Master: release 1 plan; `toolbar.js`, `genes.js`.
- The game's code, build 27267441: `windows.mainhud.lua`, `editors.animal.releasetowilduimode.lua`, `startscreen.globe.releasegroupshubmode.lua`, `gamehelpers.modehelper.lua`, `editors.animal.comparematespopup.lua`, `AnimalMarketReleaseGroups.js`.

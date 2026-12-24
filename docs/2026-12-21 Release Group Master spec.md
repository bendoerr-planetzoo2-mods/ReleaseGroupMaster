# Release Group Master: spec (2026-12-21)

Status: draft 9: a storage row without its animal's permanent ID is matched by what it shows, and the row's timer tells what is on the Market (3.4c). Draft 8 was: the storage tag is read from the Storage tab's list (3.4c), because the edit window never has it. Draft 7 was what sessions S3 to S5 showed in the game: each animal has to meet the gene limits (3.5), diversity is worked out from the genes (3B.5, 3B.6), animals are read by ID (3.4a), and the game's own refusals come from an empty group (3.4b). Draft 6 was what the release 1 plan's reading of the code changed: the autosave after a run (4.2a), how the button knows a reserve (2.2), where the park engine runs (5.2), and reading animals by ID (3.4a). Draft 5 was: animals tagged Keep are left out (3.4), Reserve Release is built first (12.1), and the optimizer is rebuilt on the mathematics and tested (3B). Draft 4 was every limit read from the game's files (3.5), the diversity rule proven (3B.5), and how animals are matched (3.4a), from session S2. Draft 3 was releasing without the cutscene by default, with a setting to play it (4.3), and limits read live, per species (3.5). Draft 2 was the owner's answers to draft 1's choices (12.1), the genetics limits and the optimizer (3B). Built from the owner's shape, data sessions S1 and S2 (`Helix\cache\rgm-probe\FINDINGS.md`) sessions S3 to S5 ([report](experiments/2026-12-21%20Sessions%20S3%20to%20S5.md)) and the research in section 13. No choice is open.

## 1. Bottom line

1.1. Release Group Master (RGM) is the release-group mod for BEAST. It does two jobs the game does one click at a time:
- plan and form release groups from the animals in storage, lowest genes first;
- release the finished groups into a wildlife reserve.

1.2. **Pieces:**

| Piece | What it does | Where |
|---|---|---|
| Group Planner | For one species or all of them: proposes the set of release groups that releases the most storage animals, sending the lowest genes first. The player puts groups in a cart, and Form makes them, finished and ready | Mod page in Animal Trading & Storage |
| Reserve Release | In a reserve: lists the finished groups this reserve accepts. The player picks all or some, and Release releases them one after another | Mod page in the reserve |
| The hub engine | Creates, fills, saves and finalizes groups through the game's own Release Groups handlers | Lua, in the hub |
| The park engine | Releases groups through the park HUD's own release handler, from the park's mode loop | Lua, in the reserve |

1.3. **Style rules** (as TCM and ZBM): the game's look and components; labels, numbers and tooltips only, no explanations; tooltips as brief as possible and exact; the game's own names (US English).

1.4. **Not RGM's:** choosing which animals to keep for breeding (Zoo Breeding Master's job), listing on the Market (Trade Center Master's), and reserve building (terrain, ecosystems, research).

## 2. The ways in

2.1. **Group Planner:** a button in the header of the Release Groups tab, a copy of the header's own round button, as TCM's desk buttons are on the Storage and Trading tabs.

2.2. **Reserve Release:** a button in the reserve's left toolbar, where ZBM's button sits in a zoo. It shows only in a reserve, by the HUD's own flag, `releaseToWildHUD`, which the game sets from the park's setting (offline, `windows.mainhud.lua`).

2.3. Both need an online Franchise: forming and releasing go through the game's servers (S1: server answers and refusals came back for both).

## 3. Group Planner (hub page)

3.1. **Layout:** a BEAST page at most 98rem wide, in TCM's look.

| Region | Holds |
|---|---|
| Species list | As ZBM's and TCM's: Species Search, All species, then each species with animals in storage that can be released. Each row: picture, name, how many groups the plan proposes |
| Middle | The proposed groups, each with the game's check box before it: for All species, grouped by species; for one species, only its own |
| Slots | One line, as ZBM's Storage: the used slots, the cart's in pink. Red when all are taken |
| Cart | The groups chosen, as TCM's cards of selected animals: a click on one takes it out. Totals (groups, animals), Clear, and Form at the foot |

3.1a. **A species' heading** in the middle also names the wildlife reserves that suit it (4.5).

3.2. **A proposed group** shows its species, group type (the species' own name for it, 3.6), members (name, sex, age, gene score), the group's average score, and its averages against the type's limits. Longevity, fertility and immunity have the game's colors for a gene, as on TCM's desks; the game has none for the diversity.

3.3. **The plan rule,** in this order:
1. Release as many animals as possible.
2. Among plans that release the same number, release the lowest average genes, so the best animals stay in storage.

- An animal's genes are its gene score: the mean of vitality, longevity, fertility and immunity, × 100; longevity and fertility only for exhibit animals. RGM carries its own copy of the formula.
- The Planner proposes the whole plan (3B); the cart decides which groups are formed.

3.4. **Animals the plan leaves out,** each counted under the species so the player sees why:

| Left out | Why | Source |
|---|---|---|
| Listed on the Market (the row's timer, 3.4c) | The server refuses to finalize a group with a listed member (code 5), though the game's edit dialog lets it in. It isn't counted as stored either | S1 3.9; the Storage tab's list (3.4c) |
| Not shown in Storage | The game offers it for release, but the Storage tab's list doesn't have it, as with an animal whose group was just formed. Its tag can't be read, so it could be one the player keeps | The Storage tab's list (3.4c) |
| Refused by the game: injured, sick, pregnant, too old, infertile, bought for cash, not for release | The game's own rules | An empty group (3.4b) |
| Tagged Keep in Storage (`storageTag` 4) | The player marked it to stay. Releasing the most animals can otherwise take a whole herd, its best included | The Storage tab's list (3.4c) |
| Of a species not researched yet | The game locks it in the create window | The create window's species list |
| Fits no group | A gene under the limit of every type, or no partners left | The plan |

- An animal in one of the player's own unfinished groups, or still moving into storage: not checked yet. If the plan takes one, Form stops with a reason and deletes its own group (3.7).

3.4a. **Reading the animals:** each by its permanent ID (proven in S4). `GetAnimalsThatCanBeReleasedForSpecies` gives a species' animals, `GetMarketAnimalCompareMatesData` each one's four genes, age group and listing, `GetMarketAnimalGenes` its gene letters.

3.4b. **The empty group:** the game's refusals are only in the edit window. So each species that could make a group gets an empty pending group for a moment: made, opened, read and deleted. One group of a type with both sexes, or one for each sex. The player sees the game's "Saving" mark meanwhile. Whatever happens, the empty group is deleted, also when the player leaves the screen.

3.4c. **The storage tags** are only in the Storage tab's list. The edit window has the field, but it is always 0 (proven in S8). Each time the Planner opens, RGM asks the game for that list, as the tab does, reads each animal's tag by its permanent ID and closes the list again. The game shows the list through the player's search and filters, so they are set aside and put back, also after a failure or when the player leaves the screen. If the list doesn't come, nothing is planned and the page says why. An animal without a row is left out by itself, after the list has stood still for a second.

3.4d. **Matching a row to its animal:** a row gives its animal's permanent ID, except for an animal sent to storage from the zoo that is open (proven in S9). Then it gives a number of that zoo (ID type 0), which can't be translated on this screen: `EntityIDToAnimalGUID` answers with an empty text there. Such a row is matched by species, name, sex and the four genes, to two decimals. If nothing tells two animals apart, both count as tagged Keep if one is, and both as listed if one is. If there are fewer such rows than animals, none of those animals is taken: one of them has no row, and it could be the Keep.

3.4e. **Listed on the Market** is a row whose `auctionTimerSeconds` is over 0, as in Trade Center Master. The game's `bForSale` isn't used: it is also true for most animals just sent to storage from the open zoo, which aren't listed (proven in S9: 63 of 77).

3.5. **What a group must meet,** per species and type:

| Limit | Example | How common |
|---|---|---|
| Exact numbers of males and females | Lion, Pride: 1 male, 3 females | Every type but shoals. Groups have 1 to 10 animals; 91 of 197 types need just one |
| Minimum longevity, fertility and immunity, **for each animal** (proven in S4: the game greys out every animal under the limit, whatever the average) | Lion, Pride: 40%, 25%, 30% | 160 of 197 types have at least one gene limit, diversity included |
| Minimum genetic diversity, the group's average | Lion, Pride: 35% | 63 of 197 types, 20 to 50%. One animal alone counts as 100% |
| Shoals: a number of animals of any sex, and the shoal's least health | Clownfish: 15 animals; 30 | 20 types. Not planned in release 1 |

- **Source:** the game's `wildterritorysettings` files, one per species, in `GameMain\Main.ovl` (217 types, 105 species; build 1.0.15.1072384). They match S1's groups, the web guide, and the five types read live in S2. The table is `Helix\cache\rgm-probe\wts\release-group-limits.csv`; it is for planning and tests, and is never committed.
- **No limit asks for juveniles.** A juvenile counts as its sex (S1: a Masai giraffe mixed group of 2 males and 4 females held 3).
- **Read live:** RGM asks the game for the limits of each species it plans, from `createGroupData.requirements`, and keeps no table of its own, so a game update can't make one wrong. S2 read them with the create dialog closed.
- The plan never proposes a group that misses any limit.

3.6. **Types vary by species:** wildebeest offer Mixed, Male Bachelor Herd and Female Group. One type number can carry another name per species (type 3 is Female Group for wildebeest, Maternal Family for giraffe and leopard). RGM shows the game's name for each species (S1 3.5a).

3.6a. **Slots:** when fewer slots are free than the plan has groups, the plan releases the most animals the free slots allow, so bigger types win (3B.8). All species shares the slots; one species' own list is planned as if all of them were free for it. After a run of Form both are chosen again, for the animals and the slots that are left. The rest of a list then only changes for more animals, lower genes or fewer groups.

3.7. **Form** makes every group in the cart, one at a time, through the hub engine (5.1). Each group ends finalized, ready for release; one that fails is deleted. A row per group shows its progress and ends "Formed" or the reason it stopped. The game's own Release Groups grid updates as groups form.

3.8. **Rewards:** the game gives a group's reward (`creditsValue` for a reserve release, `quickReleaseValue` for a quick release) only once it's finalized: a pending group reads 0 (S1 3.2). So the Planner shows no reward before forming, and the grid shows it after.

3.9. **Space:** groups take the game's release-group slots (36/100 at the start of S1). The Planner shows the slots used and free, and the cart can't hold more groups than are free.

## 3B. The plan: the optimizer

3B.1. **The problem in mathematical terms** is weighted set packing. Every group that meets its type's limits (3.5) is a possible set of animals; the plan picks sets that share no animal. A set's weight is its number of animals, less a tiny amount for their gene scores, so the heaviest plan releases the most animals and, among those, the lowest genes. Species never mix, so each is solved on its own.

3B.2. **It is the kidney exchange problem in another field:** pick small groups that share nobody, to cover the most people. What is known there holds here (13):

| Group size | What the mathematics says |
|---|---|
| 1 or 2 | Solvable exactly and fast, as a maximum-weight matching |
| 3 or more, with limits | NP-hard: no fast method is known that is always exact. Real cases are still solved, by working with whole groups and stopping when an easy upper bound is met |

3B.3. **What that means for the game's 105 species:**

| Species | Kind | Solved by |
|---|---|---|
| 31 | One animal alone, or groups without limits | Counting |
| 18 | One animal alone, or one male and one female (50% diversity) | Matching, exact |
| 36 | Groups of 3 to 10 with limits, or a mix of kinds | Exact when the herd is small; else a search with a proof (3B.4) |
| 20 | Shoals | Not planned in release 1 (3.5) |

3B.4. **Steps, per species:**

| Step | What it does |
|---|---|
| 1. The bound | From the counts, find the most animals any mix of types could release, and the lowest genes that many could have. Leave out mixes the herd's genes can't reach even with its best animals. No plan can beat the bound |
| 2. Small herds | Up to 13 animals: try every group and keep the best plan, exactly |
| 3. Pairs | Only single animals and breeding pairs: matching, exact |
| 4. Start | Otherwise fill the bound's best mix, then swap animals of the same sex until every limit holds; step down a mix when one can't be filled |
| 5. Improve | Take a few groups and some left-over animals, find their best regrouping exactly, and keep it if it is no worse. Big groups, such as 8 wild dogs, are regrouped by step 4's swaps |
| 6. Stop | When the plan meets the bound it is proven the best. Otherwise stop at the time limit with the best plan found |

3B.4a. **Tested** outside the game on simulated herds under the game's real limits, against draft 4's method (fill, swap, step down):

| Test | Draft 4's method | This method |
|---|---|---|
| Small herds with a known best plan (10 to 16 animals) | Best plan in 92% of 990 herds; 281 of 8,875 animals missed | Best plan in all of 648 other herds, with steps 2 and 3 switched off |
| Breeding pairs, 24 to 60 animals (108 herds, exact answer known) | 1,266 of 3,598 animals missed | None missed |
| Groups with limits, 24 to 60 animals (216 herds) | 241 of 7,618 animals missed | 35 missed |
| The storage of session S2 (its real genes, simulated pair values) | 164 animals in 56 groups | The same plan, proven the best for every species in 17 ms together |

- The missed animals are counted against the best plan any method found in the test. Over the 324 larger herds, 89% of this method's plans were proven the best.
- Where it falls short: large groups in herds with weak genes (vultures, gorillas, Indian elephants). On the 12 hardest species it found 2,261 of the best known 2,266 animals in 0.3 s a herd, but could prove only 39% of its plans. More time helped little.
- These tests held the group's averages to the gene limits, as draft 6 did. With each animal held to them (3.5), the planning code's own tests still match the exact plan.
- The pair values are simulated to resemble ten measured giraffes (mean 0.42 against 0.44). The times are from Node on the owner's computer. In the game, all 17 species of the owner's storage were planned about 15 s after the page opened, reading included (S5).

3B.5. **Diversity:** a pair of animals has one value, the same both ways. A member's diversity is the average of its pair values with the other members, and the group's is the average over its members. Proven in S2 on ten Masai giraffes, to eight decimals.

3B.6. **A pair's value from the genes:** the number of the two animals' 48 gene letters that differ, place by place, divided by 60. It fits all 130 values S2 measured, to 4e-8 (S4). So nothing is measured in the game.

3B.7. **Speed:** the search runs on the page in slices, as ZBM's does, with a time limit of 0.3 s per species to start from. Most species stop far sooner, on a proof.

3B.8. **Sharing the slots,** when the plan has more groups than free slots: give a slot a price in animals and solve each species again at a few prices, so small groups drop out as the price rises. Then share the slots among those plans exactly (a knapsack). One species' own list takes, of its same plans, the best with no more groups than there are free slots. Tested on S2's storage with 5 to 50 slots: always within one animal of what any plan could release. One species' own list, for each of the 85 species with 11 simulated animals and 1, 2, 3 or 5 free slots: always as many animals as any groups could release, found by trying them all. The same held for both lists after groups were formed at random times, in 6,000 simulated cases of two species with 8 animals each, and in 1,200 with 9 animals each and the real species' types.

## 4. Reserve Release (park page)

4.1. **Layout:** a BEAST park page, in TCM's look.
- **The list:** every finished group the game says this reserve can take (`bCanBeReleased`, read in the park, S1 3.16). Each row: species, type, animals, reward (`creditsValue`), the wildlife reserves that suit it (4.5), and a check box before it, as on TCM's desks.
- **Controls:** the heading's check box picks every group, or none when all are picked. Release, with the count and the total reward, at the right side's foot; Stop takes its place during a run.

4.2. **Release** releases the checked groups one after another through the park engine (5.2). Each row ends "Released" with the reward the server sent (`CommittedGroupRewardCC`), or the reason it stopped. Stop ends the run after the group in progress.

4.2a. **Saving:** when a run without the cutscene ends, stopped or not, RGM asks the game for its own autosave if anything was released. The cutscene does the same by itself (offline). Without it, a game closed before the next save loses the released animals, because the server has already taken the group.

4.3. **The game's two ways to release,** both proven in S1:

| Way | Used | Time per group | Reward | What the player sees |
|---|---|---|---|---|
| The HUD's release (the game's own) | With "Play release cutscene" on | About 15 s, or less with Skip | Paid | The cutscene, an autosave, then the "Release Successful" pop-up |
| The bare call (`RequestReleaseCommittedGroup`) | By default | At once | Paid in full: the session's credit totals match it to the credit (6.1) | Nothing |

4.3a. **Play release cutscene** is a setting, off by default. When it is on, the game's cutscene, autosave and pop-up run as they do without RGM, one group after another.

4.4. **Groups this reserve doesn't take** are listed below the others, faint and without a check box, with the reserves that suit them.

4.5. **The wildlife reserves that suit a group** depend on its species alone. Two ways to them:

| Where | How |
|---|---|
| The Planner, per species | The game lists them as numbers (`suitability.suitableWildAreas` on each species in `createGroupData.animals`), and the numbers' names in `hubAnimalsData.wildAreas`. Whether a park has those names before Animal Trading & Storage has been opened is not known |
| Reserve Release, per group | The check the game's map makes: `IsReleaseGroupCompatibleWithWildAreaType(group, reserve)` for each reserve of the career's scenarios (`sWildAreaName`, `label`). It needs no visit to the hub |

Both agreed with the game's own "Suitable Wildlife Reserves" for the two species tried. Of 105 species, 59 suit one to three of the game's six reserves; the other 46 go only to Conservation Projects or Quick Release (offline, S1's dump).

## 5. The engines

5.1. **Hub engine** (Lua; called from the page's events, which is where the game's own Release Groups handlers run, S1 3B):

| Step | Calls (`wildterritory`, with RGM's own group's ID) | Checks |
|---|---|---|
| Create | `CreateNewPendingReleaseGroup(species, type)` | `PendingGroupCreated` brings the ID (`G#n`), a frame or two later |
| Fill | The tab's `SelectReleaseGroup(id)`, `StartEditingPendingReleaseGroup(id)`, then per animal `ChangePendingReleaseGroupAnimalSelection(id, animalGUID)` | The group is still the selected one |
| Save | `SaveChangesToPendingReleaseGroup(id)` | `PendingGroupUpdated` with the ID, then the tab's `selectedGroup.disableCommitGroup` is false: every limit is met. Always after filling: an edit starts from the saved state (S1 3.8) |
| Finalize | `UpdatePendingGroupCommitModalContext(id)`, `CommitPendingReleaseGroup(id)` | `PendingGroupCommitted` with the finished group's new ID. A refusal is only a server error (BEAST E7) of request 49; with a listed member it was code 5 in S1 and 13 in S6 |
| On a failure | `DeletePendingReleaseGroup(id)`, also for a group that comes only after RGM has given up | `PendingGroupDeleted`. The row says why |
| Read limits (3.5) | `_SelectSpeciesToCreate(species)`, then `_SelectSocialGroupToCreate(type)` per type | `createGroupData.requirements` holds the type's limits. The dialog can be closed (S2) |
| Read tags (3.4c) | `planetHub`: `StorageUISetCategory(franchise.StorageCategory_General)`, `StorageUIGetSortFilterSettings()` to keep the player's, `StorageUIResetFiltersToDefault()`, `StorageUIClearFilterText()`, `StorageUIRequestData()`. Then each row's `storageTag` in `animalStorageData.list`, `auctionTimerSeconds`, and `StorageGetIDAndAIDType(row)` for its permanent ID (type 2, or 4 for an exhibit animal; else 3.4d). At the end `StorageUISetSortFilterSettings(...)` and `StorageCategory_None`. The categories by name only: a wrong number crashes the game | `network.loadingItems` is over, and every animal has its row or the list has stood still for 1 s; 5 s at most |
| Read refusals (3.4b) | An empty pending group: create, select, `StartEditingPendingReleaseGroup(id)`, read `editGroupData.animals.unselected`, delete | The animals show in the window; the server's message says the group is gone |

5.1a. Each step waits for the game's answer, never a fixed time. BEAST's global action pause (TCM spec 8.2) comes between groups.

5.1b. **RGM never touches a group it didn't make.** The tab's own functions (`_SaveCurrentGroup()` and the others) work on whichever group is selected, and the player can select another at any time. So RGM uses the calls below them, which take an ID. The group has to stay selected while it is filled, because there is one edit at a time; when the player selects another, RGM stops and deletes its own.

5.2. **Park engine** (Lua; it runs on BEAST's park tick, and the page's events only queue work. A hub page's event reaches the hub's world, even in a park: the HUD's handler fails there and the server refuses the bare call, code 13. A `before` hook on `GameHelpers.ModeHelper.Advance` is proven to work, and is the way back if the tick isn't; S1 3.15, 3.16):

| Step | Call | Ends when |
|---|---|---|
| Release | `RequestReleaseCommittedGroup(groupGUID)`; with "Play release cutscene" on, the game's own queue, `SetQueuedReleaseGroup(groupGUID)`, which the HUD releases from | The server's `CommittedGroupReleased` and the territory's spawn (0.3–0.8 s, S1 3.11) |
| Cutscene | Only with the setting on | The cutscene mode exits (about 15 s; less with Skip) |
| Next | The next group, after BEAST's action pause | |
| End | The game's autosave (4.2a) | |

5.2a. One release at a time: the HUD ignores a release asked for while its cutscene runs (`_IsReleaseToWildInProgress`, offline). Releases chain: a second can start from the follow camera that follows a release (S1 3.14).

## 6. Game facts RGM rests on

6.1. All proven in S1 unless marked; the evidence is in `FINDINGS.md` and its logs.

| Fact | Grade |
|---|---|
| Every hub action works by calling the Release Groups screen's own methods from a page event | Proven |
| Park releases work from the park's mode loop; from a hub page's event they fail | Proven |
| A listed member blocks finalizing (server code 5) | Proven (one animal, twice) |
| An edit starts from the saved state | Proven |
| The data the Planner needs: `groups`, `selectedGroup`, `createGroupData`, `editGroupData` (L, F, I and genetic diversity; no vitality or size) | Proven |
| Storage rows carry all four genes, a listing timer and the storage tag | Proven by TCM (`animal.js`, `deskrows.js`) |
| `editGroupData` fills after `_EditCurrentGroup` without the game's dialog open | Proven (S2) |
| `GetTerritorySocialGroupsForSpecies` gives each type's male and female counts | Offline for RGM; ZBM reads it (`zbm.facts.lua`) |
| The bare `RequestReleaseCommittedGroup` (no cutscene) pays the group's reward in full | Proven by the session's totals: 1,097,406 to 1,105,040 is 7,634 = 2,154 + 1,707 + 2,223 (the bare call) + 1,550 (a Market sale). The game's Lua only shows the reward; the server credits it (offline) |
| The bare call puts the animals on the map | Proven (S2): the server's reward (+1,067) and release messages after 0.6 s, a new territory, and its 4 giraffes in it |
| Every species' limits | Offline (game files), matched by S1's groups and five types read live (S2) |
| A member's diversity is the mean of its pair values; a group's is the mean of its members | Proven (S2) |

## 7. What RGM needs from BEAST

| Part | For | State |
|---|---|---|
| E1 mod pages, hub and park | The Planner (hub), Reserve Release (park) | Built (ZBM uses park pages) |
| E4 settings | Play release cutscene (4.3a) | Built |
| E7 server errors | Finalize and release refusals (codes 5, 13) | Built |
| E8 component hooks | The Release Groups header button; the reserve's left-toolbar button | Built |
| Hooks (phase 2) | The Release Groups screen's methods (to know it's open); the cutscene's end | Built |
| Park ticks | The park engine | Built (ZBM moves animals on them) |
| The global action pause | Between groups | Built (TCM spec 8.2) |

## 8. Stored data

8.1. Only the setting (4.3a), in RGM's BEAST slot. The cart lasts only while the page is open.

## 9. Speed

9.1. Within the phase 4 budgets: under 0.5 ms a frame in steady play. The plan is worked out on the page, in slices, as ZBM's search is.

## 10. Sessions

10.1. Testing in Franchise is fine, any action, forming and releasing groups included. Forming and releasing need an online Franchise.

10.2. **Session S2** (2026-12-21) answered what the plan needed: live limits, the diversity rule, measuring with the dialog closed, a bare release's animals, and how rows match.

10.3. **Sessions S3 to S5** (2026-12-21) tried both pieces in the game: [report](experiments/2026-12-21%20Sessions%20S3%20to%20S5.md). Its sections 6, 8.3 and 9.5 list what isn't checked yet.

## 11. Grades

11.1. Facts are **proven** when a session saw them in game (build 1.0.15.1072384), **offline** when read from the game source pack (build 27267441) or another mod's code, else marked "not known".

## 12. Choices

12.1. **Decided:**

| # | Question | Answer |
|---|---|---|
| a | The gene score | The V, L, F, I mean with the exhibit rule: RGM's own copy of the formula |
| b, c | Which groups, and how many | The plan that releases the most animals, then the lowest genes (3.3), by set packing with a proof where one is possible (3B); the cart decides what is formed |
| d | Listed animals | Left out, with how many. Sick and injured ones too: the game greys them out |
| e | Genetics limits and diversity | Every animal meets its type's gene minimums, and the group its diversity (3.5, 3B) |
| f | The release cutscene | Off by default, with a setting to play it (4.3a) |
| g | Where the Planner opens | A button in the Release Groups tab's header, like TCM's |
| h | Where Reserve Release opens | The reserve's left toolbar, like ZBM's in a zoo |
| i | Other mods | None needed; code RGM shares with them is copied in |
| j | Name | ReleaseGroupMaster |
| k | Form | Finalizes each group. A group that fails is deleted, and its row says why |
| l | Animals tagged Keep | Left out of every plan (3.4) |
| m | What is built first | Reserve Release, then the Group Planner |
| n | Saving after a run of instant releases | RGM asks the game for its own autosave, once a run (4.2a) |

12.2. Nothing is open.

## 13. Sources

| Source | Where |
|---|---|
| The owner's shape | Session of 2026-12-20; memory `release-group-master.md` |
| Data session S1 | `Helix\cache\rgm-probe\FINDINGS.md`, `data\01`–`18`, `shots\` |
| Genetics limits | [dtgre.com: Finalise button greyed out](https://www.dtgre.com/2026/10/planet-zoo-2-release-group-finalise-button-greyed-out.html) (mountain hare: 2 males, 2 females, 15% fertility, 20% diversity); a fan guide, not Frontier's |
| Kidney exchange: pairs by matching, 3 or more NP-complete, whole-group method and early stop on an easy bound | [Abraham, Blum and Sandholm, 2007](https://ttic.edu/blum/Papers/ec150abraham.pdf), sections 3 and 5 |
| How often the easy bound is the answer (614 of 663 runs) | [Dickerson et al., 2016](https://arxiv.org/abs/1606.01623), section 5.1 |
| Weighted set packing: up to 2 is matching, 3 or more NP-hard | [Neuwohner, 2022](https://arxiv.org/abs/2202.01248), section 1 |
| Maximally diverse grouping: not this problem. It places every element and maximizes total diversity, with no minimum per group; only its swap moves are used | [Gallego et al., 2011 version](https://grafo.etsii.urjc.es/optsicom/mdgp/mdgp_jors11.pdf), sections 1 and 3 |
| The optimizer tests | `Helix\cache\rgm-probe\optimizer-bench` |
| The game's code | Game source pack `pz2-game-source-27267441`: `startscreen.globe.releasegroupshubmode.lua`, `windows.mainhud.lua`, `editors.animal.releasetowilduimode.lua`, `AnimalMarketReleaseGroups.js` and its dialogs, `ReleaseGroupsSchema.js` |
| Trade Center Master | bendoerr/TradeCenterMaster: spec (8.2, 11.1 z), `animal.js`, `deskrows.js`, `toolbar.js` |
| Zoo Breeding Master | bendoerr/ZooBreedingMaster: spec (2, 11), `zbm.facts.lua` |
| BEAST | bendoerr/BEAST: `docs/2026-12-01 Initial Spec.md`, `packs/BEAST/Main/beast.modpages.lua`, `beast.dispatcher.lua` |

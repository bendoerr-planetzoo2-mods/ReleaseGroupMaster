# Sessions S3, S4 and S5 (2026-12-21)

## 1. Bottom line

1.1. Release 1 works in the game from end to end: the Group Planner planned four groups from the player's storage, Form made them, and Reserve Release released them. 708 credits were promised and 708 were paid.

1.2. Two rules of the spec were wrong and are corrected (draft 7): the gene limits hold for **each animal**, not for the group's average, and diversity needs no measuring.

1.3. Build 1.0.15.1072384, on the owner's franchise. Saves were copied before every start. Two starts for S3 and S4 together (the first ended in a crash, 5.2), three for S5. All facts here are **proven** (seen in the game) unless marked.

## 2. S3: Reserve Release (Tanzania Reserve 2)

| Check (plan 5.2b) | Result |
|---|---|
| a. Button; Esc and X | Only in a reserve. Both close only the page. Quitting with the page open: not tried |
| b. The list and the rewards | 30 groups, as on the Release Groups tab. Rewards showed as dashes at first; fixed (2.1) |
| c. One group, a run of three, a run stopped | All released, every reward exact on the page and in the credits. Three groups take 4.0 s. After Stop the rest stay picked |
| d. The autosave, then a reload | The releases and the credits were there after a restart |
| e. The reserve paused | A release works and saves |
| f. The cutscene | Two groups ran one after the other, about 15 s each |
| g. Another reserve; a zoo | Done in S5 (4.4) |
| h. Frame times | 0.03 ms a frame with the page open. One frame of up to 10 ms when the page asks the game for the rewards |

2.1. **Rewards** are 0 in the park until the game is told which reserve is loaded and asked to work them out, from the park's own loop. That took 5.0, 5.5 and 6.4 s the three times it was logged, so the page waits up to 20 s. A group the reserve doesn't take never gets one.

2.2. The reward was 1.15 times the quick release value for every group, in both reserves that took them.

## 3. S4: what the game tells about stored animals

| Question (plan 6.3) | Answer |
|---|---|
| d. Reading animals by their ID in the hub | Works: name, sex, age, the four genes, their letters, the listing |
| e. Without an empty group for each species | Partly. The animals, yes. The game's refusals (injured, infertile, too old) are only in the edit window, so each species that could make a group gets an empty one for a moment. Too old was seen in S4's own empty groups. The storage tag was thought to be there too: it isn't (8.1) |
| f. An empty group and the slots | An unfinished group takes a slot (S6) until it is deleted. With no slot free: not tried |
| g. How fast pairs are measured | No measuring is needed (3.1) |
| h. A shoal's second number | The least health of the shoal |

3.1. **Diversity** of two animals is the number of their 48 gene letters that differ, place by place, divided by 60. This fits all 130 values measured in S2 to 4e-8.

3.2. **Gene limits hold for each animal.** With a limit of 20% the edit window greys out every animal under 20%, whatever the group's average. The finalize window shows averages.

3.3. For **diversity** the group's average has to meet the limit.

## 4. S5: groups planned, formed and released

4.1. **The plan:** 17 species, 44 groups, 137 of 215 stored animals, all shown about 15 s after the page opened. The species arrive one by one. In the two slowest spans of ten seconds around it the hub drew 535 and 549 frames instead of 600. The game's "Saving" mark shows while the empty groups are made and deleted. No empty group stayed behind, also when the screen was left in the middle.

| Left out, as meant | Seen |
|---|---|
| Listed on the Market | Wildebeest: 11 in storage counted, the listings not |
| Injured, infertile | Seven species' lines were read against their counts, and each adds up. Gemsbok: 2 injured, 2 infertile and 4 that fit no group are its 8 |
| Tagged Keep, sick, pregnant | Not seen here: the player had set no tags. Keep was seen in S8 |

4.2. **Form:**

| Run | Result |
|---|---|
| One gazelle herd (3 animals) | Formed in about 3 s |
| Three groups, Stop pressed after 1 s | The first was finished, the other two stayed in the cart |
| Those two: a buffalo herd and a gemsbok group with gene and diversity limits | Both formed, within 5 s |

The members were the planned ones, and the game marked every group "Ready for Release".

4.3. **Released** with Reserve Release: 4 of 4 groups, 15 animals, 708 credits (1,121,917 to 1,122,625). The credits and the reserve's species count (22 of 29, from 21) were there after a restart.

4.4. **Elsewhere:**

| Place | Result |
|---|---|
| Great Rift Valley Reserve | Takes all 22 groups, with the same rewards |
| Scottish Highlands | "This reserve takes none of your release groups" and "22 groups need another reserve" |
| A zoo (Halcyon Warthog Sanctuary) | No Reserve Release button. The Group Planner works there too |

## 5. Found and fixed

| Found | Fixed |
|---|---|
| Rewards were dashes until Trading & Storage had been open | The page asks the game itself (2.1) |
| The plan used group averages for the gene limits, and proposed injured and infertile animals | Each animal is held to the limits, and the game's refusals are read |
| The Planner's button was missing: the tab's button has other classes than Storage's | It copies the tab's own button |
| On a picked row the signs and limits kept their dark colors until the next redraw | They get the class themselves. **The game restyles an element when its own class changes, not when its parent's does** |
| In a reserve that takes no group, the page looked for rewards for 20 s | It waits only for groups the reserve takes |
| With every slot taken each species would wait 5 s and say it wasn't read. Found in the code; the game's own tab makes no group then | No empty group is tried, and the page says "No free slot" |

5.1. The last two fixes are proven by their tests only. The others were seen in the game.

5.2. **A crash in S4** came from the test equipment, not from the mod: a guessed number passed to the game's `StorageUISetCategory`. Nothing was lost.

## 6. Not checked

- An animal in one of the player's own unfinished groups, or still moving into storage. If the plan takes one, Form should fail with a reason and delete its own group.
- Sick or pregnant animals.
- A plan with fewer free slots than groups, or with none free: 78 of the 100 were free. Only the tests cover it.
- The plan's averages against the finalize window, number by number.

## 7. S6: Form after the reviews (2026-12-22)

7.1. The reviewers found that Form worked on whichever group was selected. A click on one of the player's own unfinished groups while a group was being filled would have finalized that one. Fixed (spec 5.1b) and seen in the game:

| Tried | Result |
|---|---|
| A test group with 1 of 9 animals is selected 0.9 s into forming another | The test group is untouched, still unfinished with its one animal. RGM's own group is deleted: "Another group was selected" |
| A group with a listed animal | The server refuses it; RGM's group is deleted |
| The page closed while a group is made, and opened again at once | It waits for that group, shows it as formed, and then reads the storage |

7.2. **What the game says** (recorded from its messages):

| When | Message |
|---|---|
| A group is made, saved, deleted | `PendingGroupCreated`, `PendingGroupUpdated`, `PendingGroupDeleted`, each with the unfinished group's ID |
| It is finalized, 0.5 s after the call | `PendingGroupCommitted` with the finished group's **new** ID |
| It is refused | None. Only the server's error, of request 49 (a release is 50) |

7.3. **Found in the game and fixed:** the first build waited for `PendingGroupCommitted` with the old ID, so a group that was made was reported as unanswered. And for a moment after finalizing the game still lists the group's animals as stored; the page now leaves them out itself.

7.4. An unfinished group takes a release-group slot.

7.5. **Two crashes while quitting** (2026-12-21 20:28 and 2026-12-22 09:54), each 2 s after the game had saved, came from the test equipment: its message recorder removes a listener in the wrong world as the park closes. Without the recorder the game quit cleanly four times.

7.6. Left in the franchise: three buffalo groups formed and not released (25 finished groups).

## 8. S8: the Keep tag (2026-12-22)

8.1. The player tagged ten African Leopards Keep, and the Planner still made groups of them. **The cause:** the Planner read the tag in the edit window. The window has the field, but it stayed 0 over 150 frames for the five leopards it showed, with all ten tagged in Storage. The tests had passed because their stand-in put the tag there.

8.2. **The fix** reads the tags from the Storage tab's list, each time the Planner opens (spec 3.4c). Seen in the game, in one start and four openings:

| Tried | Result |
|---|---|
| The Planner right after starting the game, with the Storage tab never opened | African Leopard: no group, "Left out: 10 tagged Keep" |
| Every species' line against the game's own list, 59 of 190 animals tagged Keep | 58 are left out as tagged Keep. The 29 gazelles were compared row by row. The 59th is a giraffe the game doesn't offer for release, so the Planner never gets it |
| Two animals of one species with the same name, one tagged and one not | Three such pairs of gazelles: the plan takes the one without the tag each time |
| A search, a filter for females and a sort set in Storage | Leaving the tab and coming back shows the same list with and without the Planner in between. The Planner itself sees every animal |
| Quitting | Clean, and the zoo was saved |

8.3. Only the tests cover a list that never comes, and leaving the screen while it is read.

## 9. S9: animals sent to storage from the open zoo (2026-12-24)

9.1. The Planner said "The game didn't show the animals' storage tags" in the player's game and planned nothing. Seen there, with 215 animals in storage:

| Seen | Result |
|---|---|
| The Storage tab's list | 215 rows, each with its tag |
| Each row's ID (207 rows caught) | 127 permanent IDs, 6 of exhibit animals, and 74 numbers of the open zoo (type 0) |
| `EntityIDToAnimalGUID` for those numbers, on this screen | An empty text for all 62 asked |
| `bForSale` of the 77 animals without a row by permanent ID | True for 63. No row in storage had a timer, so none was listed |
| Those 77 matched by species, name, sex and four genes | 75 fit one row each, all different. For 8 of those rows the ID wasn't caught. The rows of the other 2 animals weren't caught |

9.2. **Two faults:** the 14 that weren't "for sale" were waited for in vain, which stopped the whole Planner. The other 63 were left out as listed, though they aren't. S8 missed both, because after a fresh start every row had a permanent ID.

9.3. **The fix** (spec 3.4c to 3.4e), run on these real rows outside the game: each of the 187 animals whose row was caught with its ID matches one row, 120 by permanent ID and 67 by its marks, and none counts as listed. The 67 have no ID to hold the match against; no two of the 210 rows recorded look alike, whether the game offers the animal for release or not.

9.4. **Seen in the game**, in one start with the fixed build:

| Tried | Result |
|---|---|
| The Planner right after starting the game | 15 groups, from a list of 204 animals. Storage shows 215. Every row had a permanent ID, so this doesn't test the fix |
| A Cape buffalo without a tag sent to the zoo and back to storage. More animals went from the zoo to storage meanwhile | Nine new rows, all with numbers of the open zoo: 2 Cape buffalo, 3 gemsbok, 3 black rhinos and a gazelle |
| The Planner after that | 18 groups, from a list of 211 animals. The buffalo is in one of them. Storage shows 222, so both counts rose by 7 and no new animal is missing: the buffalo had been counted before, and so had one black rhino, or one left |
| Forming the group with that buffalo | Formed. The game shows it as "Ready for Release" |
| Quitting | Clean, and the zoo was saved |

9.5. **Not checked in the game:**

- Whether the game called that buffalo for sale. So it is still open whether the server accepts a group with an animal that is wrongly called for sale.
- A Keep tag on a row with a number of the open zoo: none of the nine had one, and the 4 buffalo left out as tagged Keep had permanent IDs. Outside the game (9.3), 8 of the 67 were tagged Keep, and all 8 were read as Keep.

# Release Group Master: player guide

Release Group Master plans release groups from your stored animals, forms them, and releases them in a wildlife reserve. To install it, see the [README](../README.md#install).

[Group Planner](#group-planner) · [Animals left out](#animals-left-out) · [Reserve Release](#reserve-release) · [Settings](#settings)

## Group Planner

In **Animal Trading & Storage** > **Release Groups**, press the round button left of the slots bar.

<img src="images/planner-button.png" width="860" alt="The Release Groups header, with the Group Planner button left of the slots bar">

<img src="images/group-planner.png" width="860" alt="The Group Planner: planned groups for all species, with three of them in the cart">

For each species, it looks for the groups that release the most animals. Between plans that release the same number, it takes the one with the lower average genes. [How it packs your groups](../README.md#how-it-packs-your-groups) has the details.

Click a group to add it to the cart, or press **Add all**. **Form** forms the groups in the cart, one at a time. It doesn't ask for confirmation, and you can't undo a formed group.

**Stop** ends the run after the current group and keeps the rest in the cart. Closing the page also ends it after the current group, but empties the cart.

<img src="images/groups.png" width="760" alt="Two planned African Wild Dog groups, the first one in the cart">

| On the page | Meaning |
|---|---|
| Number beside a species in the list | Its animals in Storage, without those on the Market |
| Reserves beside a species' name | The wildlife reserves that suit it. **No Wildlife Reserve**: only conservation projects or Quick Release |
| Percentages on a group | The group's average, then the game's minimum. Every animal meets the minimums for longevity, fertility and immunity. The group as a whole meets the one for genetic diversity |
| Number beside an animal | The average of its four genes |
| Number at the right of a group | The average of its animals' numbers |
| Faint group | You can't add it. Point at it for the reason |
| Release group slots | The slots in use plus the groups in the cart, out of all your slots |

If the plans need more slots than you have free, **All species** shares the free slots among your species. A species' own page plans as if it had them all.

## Animals left out

Click a species. The bottom of its page counts the animals left out, by reason.

<img src="images/left-out.png" width="560" alt="Left out: 4 tagged Keep, 1 infertile, 8 not shown in Storage, 5 fit no group">

| Left out | Meaning |
|---|---|
| Tagged Keep | They have the Keep tag in Storage. If you change tags, open the Planner again |
| Not shown in Storage | The game offers them for release, but the Storage tab doesn't list them, so the mod can't check them for a Keep tag |
| Fit no group | The mod found no group among the animals that remain |
| Of a species not researched yet | Includes species from DLC you don't own |
| In shoals | The mod doesn't plan shoals |
| Listed on the Market, injured, sick, pregnant, too old, infertile, adopted for cash, not for release | The game doesn't accept them in a release group |

## Reserve Release

In a wildlife reserve, press this button in the left toolbar:

<img src="images/reserve-button.png" width="130" alt="The Reserve Release button">

<img src="images/reserve-release.png" width="860" alt="Reserve Release in the Great Rift Valley Reserve, with one Cape Buffalo group selected">

It lists your finished release groups. Those this reserve doesn't take are faint, at the end of the list, with the reserves that take them.

Select groups and press **Release**. It doesn't ask for confirmation, and you can't get released animals back. **Stop** ends the run after the current group.

**Reward** is what the game pays for a group, in conservation credits. A dash means the game hasn't worked it out yet.

A run goes on if you close the page. It pauses while Animal Trading & Storage is open, and ends if you leave the reserve. The game autosaves after a run.

## Settings

The gear on either page opens them.

| Setting | Effect | Options | Default |
|---|---|---|---|
| Play release cutscene | Closes the page and plays the game's cutscene for each group, about 15 seconds | On, Off | Off |
| Seconds between actions | The wait between groups. Shared by all BEAST mods | 1 to 10 | 1.5 |

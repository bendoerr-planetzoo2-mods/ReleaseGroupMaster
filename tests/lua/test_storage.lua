-- Reading the storage on a stand-in for the game's Release Groups tab: the species, their animals and
-- limits, and every way it can go wrong, always with one answer.
-- Run from the repo's root: lua5.3 tests/lua/test_storage.lua
-- The game's calls here are stand-ins, so the real game can still differ.

local nPassed, nFailed = 0, 0
local function check(bOk, sWhat)
	if bOk then
		nPassed = nPassed + 1
	else
		nFailed = nFailed + 1
		print("FAIL " .. sWhat)
	end
end
local function is(sGot, sWant, sWhat)
	check(sGot == sWant, sWhat .. "\n     got  " .. tostring(sGot) .. "\n     want " .. tostring(sWant))
end

function module(sName)
	local t = package.loaded[sName] or {}
	package.loaded[sName] = t
	return t
end

local STEP = 0.02
local G, tSent, tOn, Storage, mode
local function note(s) G.tLog[#G.tLog + 1] = s end

local function animal(sName, nGender, nMaturity, o)
	local t = { sName = sName, nGender = nGender, nMaturity = nMaturity, bForSale = false, n = 0.5 }
	for k, v in pairs(o or {}) do t[k] = v end
	return t
end
local function genesOf(a) return a.genes or { 0.1, 0.2, 0.3, 0.4 } end
local function percent(n) return { value = "[PERCENTAGE:Value=(" .. n .. ")]" } end
local function game(tOptions)
	G = { nClock = 50, tLog = {}, tHub = {}, tFilters = { sFilterText = "", nAgeMin = 0 }, nCategory = 2, nDelay = 0.1, nMade = 174, tPending = {}, tReceivers = {}, tWarnings = {}, tTags = {}, tCreate = {}, tStore = { groupsInStorage = 22, storageCapacity = 100 },
		tSpecies = {
			Oryx = { a2 = animal("Bo", 1, 2), a1 = animal("Ada", 0, 0), a3 = animal("Cy", 0, 1, { bForSale = true }) },
			Zebra = {},
			Fish = { fish1 = animal("Fin", 2, 1) },
		},
		tTypes = {
			Oryx = {
				["0"] = { groupType = 0, animalGroupName = "[Mixed]", genders = { ["0"] = { gender = 0, value = 1 }, ["1"] = { gender = 1, value = 5 } },
					genetics = { Longevity = percent(15), geneticDiversity = percent(25) } },
				["2"] = { groupType = 2, animalGroupName = "[Bachelor]", genders = { ["0"] = { gender = 0, value = 3 }, ["1"] = { gender = 0, isJuvenile = true, value = 1 } }, genetics = {} },
			},
			Fish = { ["0"] = { groupType = 0, animalGroupName = "[Shoal]", genders = { ["0"] = { gender = 2, value = 15 } }, genetics = {} } },
		} }
	for k, v in pairs(tOptions or {}) do G[k] = v end
	tSent, tOn = {}, {}
end

-- What the create window shows, a moment after it's asked
local function later(fn, n) G.tDue = G.tDue or {} G.tDue[#G.tDue + 1] = { n = G.nClock + (n or G.nDelay), fn = fn } end
local wild = {
	GetAnimalsThatCanBeReleasedForSpecies = function(_, s)
		G.nAsked = (G.nAsked or 0) + 1
		return G.tSpecies[s]
	end,
	SetPendingGroupSpeciesToCreate = function(_, s) note("species " .. s) later(function() G.sPicked = s G.tCreate.groupTypes = G.tTypes[s] end) end,
	SetPendingGroupSocialGroupToCreate = function(_, n) note("type " .. n) later(function() G.tCreate.requirements = G.tTypes[G.sPicked][tostring(n)] end) end,
}
wild.GetSelectedHUBReleaseGroup = function() return G.sSelected end
local function message(sEvent, sId)
	for _, fn in ipairs(G.tReceivers) do
		fn({ { sEvent = sEvent, sReleaseGroupGUID = sId } })
	end
end
-- The tab: the player can select another group
mode = {
	SelectReleaseGroup = function(_, s)
		note(s == G.sSelected and "WINDOW OPENED" or "select " .. s)
		G.sSelected = s
	end,
}
-- The calls below the tab's functions: groups made, their edit window's data, groups deleted
wild.IsPendingReleaseGroup = function(_, s) return G.tPending[s] ~= nil end
wild.CreateNewPendingReleaseGroup = function(_, sSpecies, nType)
	note("make " .. sSpecies .. " " .. nType)
	check(G.nCategory == 2, "the Storage tab's list is closed before a group is made")
	if G.bFull then return end
	later(function()
		G.nMade = G.nMade + 1
		G.tPending["G#" .. G.nMade] = { sSpecies, nType }
		message("PendingGroupCreated", "G#" .. G.nMade)
	end, G.nCreate)
end
wild.StartEditingPendingReleaseGroup = function(_, sGroup)
	note("edit " .. sGroup)
	if G.bBlind then return end
	later(function()
		G.tWindow = {}
		local t = G.tPending[sGroup]
		if t == nil then return end
		local g = G.tTypes[t[1]][tostring(t[2])].genders
		local tSex = {}
		for _, x in pairs(g) do tSex[x.gender] = true end
		for sId, a in pairs(G.tSpecies[t[1]]) do
			if tSex[a.nGender] then
				local w = G.tWarnings[sId]
				-- The game's window has the field, but never the player's tag
				G.tWindow["Animal_" .. sId] = { disabled = w ~= nil, storageTag = 0, warningTooltips = w or {} }
			end
		end
	end)
end
wild.DeletePendingReleaseGroup = function(_, s)
	note("delete " .. s)
	if G.bNoDelete then return end
	later(function() G.tPending[s] = nil G.tWindow = nil message("PendingGroupDeleted", s) end)
end
local animals = {
	GetMarketAnimalCompareMatesData = function(_, sId, n)
		check(n == 2, "an animal is asked by its own ID")
		if G.sThrow == sId then error("no such animal") end
		for _, t in pairs(G.tSpecies) do
			local a = t[sId]
			if a then
				local g = genesOf(a)
				return { sName = a.sName, nGender = a.nGender, nMaturity = a.nMaturity, bForSale = a.bForSale or a.bZoo == true and not a.bQuiet, tGenes = { nLongevity = g[1], nSize = g[2], nFertility = g[3], nImmunity = g[4] } }
			end
		end
	end,
	GetMarketAnimalGenes = function() return { tImmunity = { "D", "D" }, tLongevity = { "A", "A" }, tSize = { "B", "B" }, tFertility = { "C", "C" } } end,
}
-- The Storage tab's list, which has the tags: only in its category, a moment after it's asked for, and
-- only the animals the player's filters let through
local function hub(s) G.tHub[#G.tHub + 1] = s end
local function copy(t)
	local c = {}
	for k, v in pairs(t) do c[k] = v end
	return c
end
-- bZoo: sent to storage from the zoo that is open. The game then gives the row a number of that zoo instead
-- of the permanent ID, and calls most of these animals for sale. A listed one has a timer in its row
local function row(sId)
	for sSpecies, t in pairs(G.tSpecies) do
		local a = t[sId]
		if a then
			local g = genesOf(a)
			return { sId = sId, bZoo = a.bZoo, storageTag = G.tTags[sId] or 0, auctionTimerSeconds = a.bForSale and 3600 or 0, species = "[Animal_" .. sSpecies .. "]",
				name = "[STRING_LITERAL:Value=|" .. a.sName .. "|]", gender = a.nGender + 0.0, longevity = g[1] + 6e-8, size = g[2], fertility = g[3], immunity = g[4] }
		end
	end
end
local franchise = { StorageCategory_General = 0, StorageCategory_None = 2 }
local planetHub = {
	StorageUISetCategory = function(n)
		check(n == 0 or n == 2, "a category by its name: another number crashes the game")
		hub("category " .. n)
		G.nCategory, G.tRows, G.bLoading = n, nil, false
	end,
	StorageUIGetSortFilterSettings = function() return copy(G.tFilters) end,
	StorageUISetSortFilterSettings = function(t) hub("filters") G.tFilters = copy(t) end,
	StorageUIResetFiltersToDefault = function() hub("reset") G.tFilters.nAgeMin = 0 end,
	StorageUIClearFilterText = function() hub("no text") G.tFilters.sFilterText = "" end,
	StorageUIRequestData = function()
		hub("request")
		if G.bNoRows then return end
		G.bLoading = true
		later(function()
			if G.nCategory ~= 0 then return end
			local tIds = {}
			for _, t in pairs(G.tSpecies) do
				for sId, a in pairs(t) do
					if string.find(a.sName, G.tFilters.sFilterText, 1, true) and a.nMaturity >= G.tFilters.nAgeMin and sId ~= G.sNoRow then tIds[#tIds + 1] = sId end
				end
			end
			table.sort(tIds)
			G.tRows = {}
			for i, sId in ipairs(tIds) do
				if i <= (G.nFirst or #tIds) then G.tRows["animal_" .. (i - 1)] = row(sId) end
			end
			G.bLoading = G.bEarly == true
			for _, r in pairs(G.bEarly and G.tRows or {}) do r.storageTag = 0 end
			if G.nFirst or G.bEarly then
				later(function()
					for i, sId in ipairs(tIds) do
						if G.tRows then G.tRows["animal_" .. (i - 1)] = row(sId) end
					end
					G.bLoading = false
				end)
			end
		end, G.nList)
	end,
	StorageGetIDAndAIDType = function(sRow)
		local r = G.tRows and G.tRows[sRow]
		G.nRead = (G.nRead or 0) + 1
		if r and r.bZoo then return 94294, 0 end
		-- 4: an exhibit animal's permanent ID
		if r then return r.sId, r.species == "[Animal_Fish]" and 4 or 2 end
	end,
}
api = {
	planetHub = planetHub,
	world = { GetWorldAPIs = function() return { wildterritory = wild, animals = animals, franchise = franchise } end },
	time = { GetTotalTimeUnscaled = function() return G.nClock end },
	ui2 = {
		GetNoCreateDataStoreContext = function(a, b) return b and a .. "/" .. b or a end,
		GetDataStoreElement = function(c, sKey)
			local sWho = string.match(c, "editGroupData/animals/unselected/(.+)$")
			if sWho then return G.tWindow and G.tWindow[sWho] and G.tWindow[sWho][sKey] end
			if c == "hubAnimalsData/network" then return G.bLoading end
			local sGene
			sWho, sGene = string.match(c, "^hubAnimalsData/animalStorageData/list/([%w_]+)/genetics/(%w+)$")
			if sWho then return sKey == "value" and G.tRows and G.tRows[sWho] and G.tRows[sWho][sGene] or nil end
			sWho = string.match(c, "^hubAnimalsData/animalStorageData/list/(.+)$")
			if sWho then return G.tRows and G.tRows[sWho] and G.tRows[sWho][sKey] end
			return G.tStore[sKey]
		end,
		GetDataStoreContextAsTable = function(c)
			local s = string.match(c, "[^/]+$")
			if string.find(c, "unselected/Animal_", 1, true) then return G.tWindow and G.tWindow[s] end
			if c == "hubAnimalsData/wildAreas" then
				return { x = { wildAreaUID = 1, wildAreaName = "[Tanzania]" }, y = { wildAreaUID = 5, wildAreaName = "[Rift]" } }
			end
			check(s == "animals" or s == "groupTypes" or s == "requirements", "only the create window's small lists are read whole: " .. c)
			if s ~= "animals" then return G.tCreate[s] end
			G.nReadAll = (G.nReadAll or 0) + 1
			if G.bNoSpecies then return nil end
			local t = {}
			for sId in pairs(G.tSpecies) do
				t["animal_" .. sId] = { id = sId, label = "[Animal_" .. sId .. "]", thumbnail = "Thumbnail_" .. sId, isLocked = G.sLocked == sId,
					suitability = { suitableWildAreas = sId == "Oryx" and { 1, not G.bNoName and 5 or 9 } or {} } }
			end
			return t
		end,
	},
	messaging = {
		MsgType_PlanetHubReleaseGroupMessage = 7,
		RegisterGlobalReceiver = function(_, fn) G.tReceivers[#G.tReceivers + 1] = fn end,
		UnregisterGlobalReceiver = function(_, fn)
			for i = #G.tReceivers, 1, -1 do
				if G.tReceivers[i] == fn then table.remove(G.tReceivers, i) end
			end
		end,
	},
}
local oView = {
	AddEventListener = function(_, sEvent, _, fn, oSelf) tOn[sEvent] = function(...) fn(oSelf, ...) end end,
	TriggerEventAtNextAdvance = function(_, sEvent, t) tSent[#tSent + 1] = { sEvent, t } end,
}
local function open(tOptions)
	RGMState = nil
	for _, s in ipairs({ "Game", "Storage" }) do
		package.loaded["RGM." .. s] = nil
		assert(loadfile("pack/ReleaseGroupMaster/Main/rgm." .. string.lower(s) .. ".lua"))("RGM." .. s)
	end
	Storage = package.loaded["RGM.Storage"]
	game(tOptions)
	Storage.Attach(oView, function() return 1.5 end)
end
local function run(nSeconds, bBusy)
	for _ = 1, math.floor(nSeconds / STEP + 0.5) do
		G.nClock = G.nClock + STEP
		for i = #(G.tDue or {}), 1, -1 do
			if G.nClock >= G.tDue[i].n then table.remove(G.tDue, i).fn() end
		end
		Storage.Tick(mode, bBusy == true)
	end
end
local function why(n) return tSent[n or #tSent] and tSent[n or #tSent][2].why end
local function log() return table.concat(G.tLog, ", ") end
local function tidy(sWhat)
	check(next(G.tPending) == nil, sWhat .. ": no empty group left")
	check(#G.tReceivers == 0, sWhat .. ": no listener left")
	check(string.find(log(), "WINDOW", 1, true) == nil, sWhat .. ": the game's window stays shut")
	check(G.nCategory == 2, sWhat .. ": the Storage tab's list is closed again")
end

-- The species with animals in storage
open()
tOn.RGM_Species(1)
check(#tSent == 0 and G.nAsked == nil, "the page's event does no work by itself")
run(1)
local t = tSent[1] and tSent[1][2]
check(#tSent == 1 and tSent[1][1] == "RGM_SpeciesList" and t.why == nil, "one answer")
is(t.species[1].id .. " " .. t.species[2].id .. " " .. #t.species, "Fish Oryx 2", "the species with animals, by ID")
check(t.species[2].name == "[Animal_Oryx]" and t.species[2].picture == "Thumbnail_Oryx" and t.species[2].locked == false, "a species' name and picture")
is(table.concat(t.species[2].reserves, "+") .. " " .. #t.species[1].reserves, "[Rift]+[Tanzania] 0", "the wildlife reserves that suit it")
check(t.used == 22 and t.total == 100 and t.pause == 1.5, "the slots, and the pause between actions")
is(log(), "", "no species or type is picked for the list")
G.tSpecies.Fish.fish1.bForSale = true
tOn.RGM_Species(1)
run(1)
check(#tSent[2][2].species == 1, "a species with only animals on the Market isn't listed")
check(G.nReadAll == 1 and #tSent == 2, "the game's list of species is read once a session")
open({ bNoName = true })
tOn.RGM_Species(1)
run(1)
check(tSent[1][2].species[2].reserves == nil, "a reserve without a name isn't left out in silence")
open({ sLocked = "Oryx" })
tOn.RGM_Species(1)
run(1)
check(tSent[1][2].species[2].locked == true, "a species not researched yet is marked")
open({ bNoSpecies = true })
tOn.RGM_Species(1)
run(1)
is(why(), "The game hasn't loaded its species", "no list of species")

-- One species: its animals, and what its types ask. Two or more males and no five females: only the
-- bachelors could be made, and they need a juvenile, so no empty group is made
open()
tOn.RGM_Stock("Oryx")
run(0.3)
check(#tSent == 0, "the limits take a moment")
run(1)
t = tSent[1][2]
check(#tSent == 1 and tSent[1][1] == "RGM_Stored" and t.id == "Oryx" and #t.animals == 3, "one answer with every animal")
local a = t.animals[2]
check(a.id == "a2" and a.name == "Bo" and a.female == true and a.stage == 2 and a.listed == false, "an animal, by ID")
check(t.animals[1].female == false and t.animals[1].stage == 0 and t.animals[3].listed == true, "a male juvenile, and one on the Market")
check(a.genes.longevity == 0.1 and a.genes.vitality == 0.2 and a.genes.fertility == 0.3 and a.genes.immunity == 0.4, "its genes; vitality is the game's size")
is(a.letters, "AABBCCDD", "its letters, always in one order")
local m, b = t.types[1], t.types[2]
check(#t.types == 2 and m.id == 0 and m.name == "[Mixed]" and m.males == 1 and m.females == 5 and m.any == 0 and m.juveniles == 0, "a type's animals")
check(m.longevity == 0.15 and m.diversity == 0.25 and m.fertility == 0 and m.immunity == 0, "its limits, 0 to 1")
check(b.id == 2 and b.males == 3 and b.females == 0 and b.juveniles == 1 and b.longevity == 0, "another type, with none of the first one's limits")
is(log(), "species Oryx, type 0, type 2", "the create window's steps, in order, and no group")
tidy("too few animals")
tOn.RGM_Stock("Oryx")
run(0.3)
check(#tSent == 2 and #tSent[2][2].types == 2, "a species' limits are read once a session")
is(log(), "species Oryx, type 0, type 2", "and not picked again")
G.tTypes.Fish["0"].genetics.shoalHealth = percent(30)
tOn.RGM_Stock("Fish")
run(1)
check(tSent[3][2].types[1].any == 15 and tSent[3][2].types[1].health == 0.3, "a shoal counts animals of any sex, and has a health")
check(string.find(log(), "make", 1, true) == nil, "no empty group of a shoal")

-- The empty group: the game's own warnings, and the player's tags
local function herd(nMales, nFemales)
	local t2 = {}
	for i = 1, nMales do t2["m" .. i] = animal("M" .. i, 0, 1) end
	for i = 1, nFemales do t2["f" .. i] = animal("F" .. i, 1, 1) end
	return t2
end
local function warned(t2)
	local s = {}
	for _, x in ipairs(t2) do
		if x.warning or x.tag ~= 0 then s[#s + 1] = x.id .. " " .. tostring(x.warning) .. " " .. tostring(x.tag) end
	end
	return table.concat(s, ", ")
end
open({ tWarnings = { m1 = { "[ReleaseGroups_AnimalWarning_Injury]" }, f1 = { "[ReleaseGroups_AnimalWarning_LowFertility]", "[ReleaseGroups_AnimalWarning_Infertile]" },
	f2 = { "[ReleaseGroups_AnimalWarning_LowImmunity]" } }, tTags = { f3 = 4 } })
G.tSpecies.Oryx = herd(2, 6)
tOn.RGM_Stock("Oryx")
run(2)
is(log(), "species Oryx, type 0, type 2, make Oryx 0, select G#175, edit G#175, delete G#175", "one empty group of a type with both sexes: made, opened and deleted")
is(warned(tSent[1][2].animals), "f1 Infertile 0, f3 nil 4, m1 Injury 0", "what the game says of an animal itself, and the tag; not what depends on the group")
tidy("one group")
open({ tWarnings = { m2 = { "[ReleaseGroups_AnimalWarning_OldAge]" }, f1 = { "[ReleaseGroups_AnimalWarning_Disease]" } } })
G.tSpecies.Oryx = herd(2, 2)
G.tTypes.Oryx = { ["3"] = { groupType = 3, animalGroupName = "[F]", genders = { ["0"] = { gender = 1, value = 1 } }, genetics = {} },
	["4"] = { groupType = 4, animalGroupName = "[M]", genders = { ["0"] = { gender = 0, value = 1 } }, genetics = {} } }
tOn.RGM_Stock("Oryx")
run(3)
is(warned(tSent[1][2].animals), "f1 Disease 0, m2 OldAge 0", "a species without a mixed type: one group for each sex")
check(string.find(log(), "make Oryx 4, select G#175, edit G#175, delete G#175, make Oryx 3, select G#176, edit G#176, delete G#176", 1, true) ~= nil, "one after the other: " .. log())
tidy("two groups")
G.tSpecies.Oryx = herd(0, 2)
G.tLog = {}
tOn.RGM_Stock("Oryx")
run(3)
is(log(), "make Oryx 3, select G#177, edit G#177, delete G#177", "only females: only their type")

G.tSpecies.Oryx = herd(1, 1)
G.tSpecies.Oryx.m1.bForSale, G.tSpecies.Oryx.f1.bForSale = true, true
G.tLog = {}
tOn.RGM_Species(1)
run(1)
tOn.RGM_Stock("Oryx")
run(1)
is(log(), "", "all of them on the Market: no empty group")

-- The player's tags, from the Storage tab's list. Its search and filters are theirs: set aside, and put back
local function filters() return G.tFilters.sFilterText .. " " .. G.tFilters.nAgeMin end
local LIST = "category 0, reset, no text, request, filters, category 2"
local function hubLog() return table.concat(G.tHub, ", ") end
local function tagsOf(t2)
	local s = {}
	for _, x in ipairs(t2) do s[#s + 1] = x.id .. " " .. tostring(x.tag) end
	return table.concat(s, ", ")
end
open({ tTags = { a1 = 4, a2 = 3, fish1 = 4 }, tFilters = { sFilterText = "Fin", nAgeMin = 1 } })
tOn.RGM_Species(1)
run(1)
check(#tSent == 1 and why() == nil and #tSent[1][2].species == 2, "the species come once the tags are read")
is(hubLog(), LIST, "the list is asked for once, without the player's filters")
is(filters(), "Fin 1", "and their search and filters are back")
tOn.RGM_Stock("Oryx")
run(1)
is(tagsOf(tSent[2][2].animals), "a1 4, a2 3, a3 0", "each animal has its own tag")
is(hubLog(), LIST, "a species' animals need no other look at the list")
G.tTags = {}
tOn.RGM_Species(1)
run(1)
tOn.RGM_Stock("Oryx")
run(1)
is(tagsOf(tSent[4][2].animals), "a1 0, a2 0, a3 0", "the Planner opened again: a tag taken off is gone")
is(hubLog(), LIST .. ", " .. LIST, "by a second look")
tidy("tags")

-- The list fills up in steps: a part of it isn't enough
open({ tTags = { fish1 = 4 }, nFirst = 1 })
tOn.RGM_Species(1)
run(0.16)
check(#tSent == 0 and G.tRows ~= nil, "not from the first rows")
run(1)
tOn.RGM_Stock("Fish")
run(1)
is(tagsOf(tSent[2][2].animals), "fish1 4", "the whole list")
open({ tTags = { fish1 = 4 }, bEarly = true })
tOn.RGM_Species(1)
run(0.16)
check(#tSent == 0 and G.tRows ~= nil, "not while the game still loads it")
run(1)
tOn.RGM_Stock("Fish")
run(1)
is(tagsOf(tSent[2][2].animals), "fish1 4", "but once it's loaded")

-- Animals sent to storage from the open zoo: their rows have no permanent ID. They are known by species,
-- name, sex and genes, and they aren't on the Market, whatever the game says
local function zoo(sName, nGender, genes, bListed) return animal(sName, nGender, 1, { bZoo = true, genes = genes, bForSale = bListed == true }) end
local function outsOf(t2)
	local s = {}
	for _, x in ipairs(t2) do s[#s + 1] = x.id .. " " .. x.tag .. (x.listed and " listed" or "") .. (x.shown and "" or " not shown") end
	return table.concat(s, ", ")
end
open({ tTags = { z1 = 4, z3 = 4, z5 = 4, fish1 = 4 } })
G.tSpecies.Oryx = { a1 = animal("Bo", 1, 1), z1 = zoo("Bo", 1), z2 = zoo("Bo", 0), z3 = zoo("Dalili", 1, { 0.5, 0.75, 1, 1 / 3 }), z4 = zoo("Dalili", 1, { 0.5, 0.75, 1, 5 / 12 }),
	z5 = zoo("Ade", 0, { 1, 1, 1, 1 }), z6 = zoo("Ade", 0, { 1, 1, 1, 1 }), z7 = zoo("Sold", 0, nil, true), z8 = zoo("Twin", 0, nil, true), z9 = zoo("Twin", 0) }
G.tSpecies.Oryx.z1.bQuiet = true
G.tSpecies.Zebra = { y1 = zoo("Bo", 1) }
G.tTypes.Zebra = G.tTypes.Oryx
tOn.RGM_Species(1)
run(0.5)
is(why(), nil, "the open zoo's animals don't stop the Planner")
is(tSent[1] and #tSent[1][2].species, 3, "a species with only such animals is listed too")
tOn.RGM_Stock("Oryx")
run(3)
is(outsOf(tSent[2] and tSent[2][2].animals or {}), "a1 0, z1 4, z2 0, z3 4, z4 0, z5 4, z6 4, z7 0 listed, z8 0 listed, z9 0 listed",
	"each has its own tag; two that nothing tells apart are both kept if one is, and both listed if one is; the timer tells what is listed")
tOn.RGM_Stock("Zebra")
run(3)
is(outsOf(tSent[3][2].animals), "y1 0", "the same name, sex and genes in another species is another animal")
tOn.RGM_Stock("Fish")
run(3)
is(outsOf(tSent[4][2].animals), "fish1 4", "an exhibit animal")
is(#G.tHub, 6, "the list was asked for once")
G.bNoRows = true
tOn.RGM_Species(1)
run(6)
tOn.RGM_Stock("Oryx")
run(6)
is(why(), "The game didn't show the animals' storage tags", "opened again without a list: the old tags don't count")

-- Two that nothing tells apart, with the Keep or the listing on the second row
open({ tTags = { z2 = 4 } })
G.tSpecies.Oryx = { z1 = zoo("Ade", 0), z2 = zoo("Ade", 0), z3 = zoo("Twin", 0), z4 = zoo("Twin", 0, nil, true) }
tOn.RGM_Stock("Oryx")
run(3)
is(outsOf(tSent[1][2].animals), "z1 4, z2 4, z3 0 listed, z4 0 listed", "the second row counts as much as the first")
-- One of the two rows is missing: whose is the other? Neither is taken
for _, sGone in ipairs({ "z1", "z2" }) do
	for _, bOwnId in ipairs({ false, true }) do
		open({ tTags = { z2 = 4 }, sNoRow = sGone })
		G.tSpecies.Oryx = { z1 = zoo("Ade", 0), z2 = zoo("Ade", 0), z3 = zoo("Bo", 0) }
		G.tSpecies.Oryx[sGone].bZoo = not bOwnId
		tOn.RGM_Stock("Oryx")
		run(4)
		is(outsOf(tSent[1][2].animals), "z1 0 not shown, z2 0 not shown, z3 0", "one row for two animals, " .. sGone .. " has none")
	end
end
-- The list comes in two parts, the Keep's row in the second
open({ tTags = { z2 = 4 }, nFirst = 2 })
G.tSpecies = { Oryx = { a1 = animal("Ada", 0, 1), z1 = zoo("Ade", 0), z2 = zoo("Ade", 0) } }
tOn.RGM_Stock("Oryx")
run(3)
is(outsOf(tSent[1][2].animals), "a1 0, z1 4, z2 4", "the first part isn't enough")
-- The list comes late and lacks an animal: the others are planned, whatever the moment
for i = 0, 40 do
	open({ sNoRow = "a2", nList = 3.6 + i * 0.03 })
	tOn.RGM_Species(1)
	run(6)
	check(#tSent == 1 and why() == nil and #tSent[1][2].species == 2, "a list after " .. (3.6 + i * 0.03) .. " s: " .. tostring(why()))
end

-- An animal the game offers for release that Storage doesn't show, as one whose group was just formed
open({ sNoRow = "a2", tFilters = { sFilterText = "Bo", nAgeMin = 1 } })
tOn.RGM_Species(1)
run(0.6)
check(#tSent == 0, "it is waited for a moment")
run(1)
check(#tSent == 1 and why() == nil and #tSent[1][2].species == 2, "then the others are planned")
is(filters(), "Bo 1", "the filters are back")
check(G.nRead < 60, "the rows aren't read every frame: " .. G.nRead)
local nHub = #G.tHub
tOn.RGM_Stock("Oryx")
run(1)
is(outsOf(tSent[2][2].animals), "a1 0, a2 0 not shown, a3 0 listed", "and it is told as not shown: it could be a Keep")
is(#G.tHub, nHub, "without another look at the list")
tidy("a missing row")
G.sNoRow = nil
G.tSpecies.Oryx.new = animal("New", 1, 1)
tOn.RGM_Stock("Oryx")
run(1)
is(outsOf(tSent[3][2].animals), "a1 0, a2 0, a3 0 listed, new 0", "an animal that is new since: the list is read again")
open({ sNoRow = "fish1" })
tOn.RGM_Species(1)
run(2)
is(#tSent[1][2].species, 1, "a species whose animals Storage doesn't show at all isn't listed")
open({ sNoRow = "f1" })
G.tSpecies.Oryx = { m1 = animal("M1", 0, 1), f1 = animal("F1", 1, 1) }
G.tTypes.Oryx = { ["3"] = { groupType = 3, animalGroupName = "[F]", genders = { ["0"] = { gender = 1, value = 1 } }, genetics = {} },
	["4"] = { groupType = 4, animalGroupName = "[M]", genders = { ["0"] = { gender = 0, value = 1 } }, genetics = {} } }
tOn.RGM_Stock("Oryx")
run(5)
is(log(), "species Oryx, type 3, type 4, make Oryx 4, select G#175, edit G#175, delete G#175", "no empty group for an animal that isn't in storage")
open({ bNoRows = true })
tOn.RGM_Species(1)
run(6)
is(why(), "The game didn't show the animals' storage tags", "no list")
check(#tSent == 1, "told once")
tidy("no list")
open()
G.tSpecies = { Oryx = {}, Fish = {} }
tOn.RGM_Species(1)
run(1)
check(#tSent == 1 and why() == nil and #tSent[1][2].species == 0 and #G.tHub == 0, "nothing in storage: nothing to look up")

-- Left, or asked again, while the list is open
for i = 1, 20 do
	open({ tFilters = { sFilterText = "Ada", nAgeMin = 1 } })
	tOn.RGM_Species(1)
	run(i * STEP)
	if i % 2 == 0 then
		Storage.OnLeave(mode)
	else
		tOn.RGM_Stock("Fish")
		run(1)
		check(tSent[#tSent][2].id == "Fish" and why() == nil, "asked again after " .. i .. " frames")
	end
	is(filters(), "Ada 1", "the player's filters after " .. i .. " frames")
	tidy("the list after " .. i .. " frames")
	local n = #G.tHub
	run(1)
	Storage.OnLeave(mode)
	check(#G.tHub == n, "and the Storage tab is left alone from then on")
end

-- A game update can take a call away, or make it fail
for _, sName in ipairs({ "StorageUISetCategory", "StorageUIGetSortFilterSettings", "StorageUISetSortFilterSettings", "StorageUIResetFiltersToDefault",
	"StorageUIClearFilterText", "StorageUIRequestData", "StorageGetIDAndAIDType" }) do
	local fnHub = planetHub[sName]
	planetHub[sName] = nil
	open()
	tOn.RGM_Species(1)
	run(1)
	is(why(), "The game has changed: " .. sName .. " is missing", sName)
	check(#G.tHub == 0, "and nothing is called without " .. sName)
	planetHub[sName] = fnHub
end
for sName, n in pairs(copy(franchise)) do
	franchise[sName] = nil
	open()
	tOn.RGM_Species(1)
	run(1)
	is(why(), "The game has changed: " .. sName .. " is missing", sName)
	check(#G.tHub == 0, "and no category is set without " .. sName)
	franchise[sName] = n
end
local fnRequest = planetHub.StorageUIRequestData
planetHub.StorageUIRequestData = function() error("no request") end
open({ tFilters = { sFilterText = "Ada", nAgeMin = 1 } })
tOn.RGM_Species(1)
run(1)
check(string.find(why(), "^The game's call failed: .*no request") ~= nil, "a request that fails")
is(filters(), "Ada 1", "the filters are back after it")
tidy("a request that fails")
planetHub.StorageUIRequestData = fnRequest

-- A group being made waits for the empty one, and the other way round
open()
G.tSpecies.Oryx = herd(2, 6)
tOn.RGM_Stock("Oryx")
for _ = 1, 100 do
	if Storage.Checking() then break end
	run(STEP)
end
check(Storage.Checking() == true, "checking: " .. log())
run(2, true)
check(Storage.Checking() == false and next(G.tPending) == nil and #tSent == 0, "the empty group goes, then the other one's turn comes")
run(0.1)
check(#tSent == 1, "and the answer after that")
tidy("a busy tab")

-- What can go wrong with it
open({ bFull = true })
G.tSpecies.Oryx = herd(2, 6)
tOn.RGM_Stock("Oryx")
run(8)
is(why(), "The game made no group to check the animals with", "no group made")
tidy("no group made")
open({ bFull = true, tStore = { groupsInStorage = 100, storageCapacity = 100 } })
G.tSpecies.Oryx = herd(2, 6)
tOn.RGM_Stock("Oryx")
run(1.5)
check(#tSent == 1 and why() == nil and #tSent[1][2].animals == 8 and #tSent[1][2].types == 2, "every slot taken: the animals and types without a wait")
check(string.find(log(), "make", 1, true) == nil, "and no empty group is tried: " .. log())
open({ bBlind = true })
G.tSpecies.Oryx = herd(2, 6)
tOn.RGM_Stock("Oryx")
run(8)
is(why(), "The game didn't show the animals", "no animals shown")
tidy("no animals shown")
open({ bNoDelete = true })
G.tSpecies.Oryx = herd(2, 6)
tOn.RGM_Stock("Oryx")
run(8)
is(why(), "An empty group is still on the Release Groups tab", "a group that doesn't go is told")
open()
G.tSpecies.Oryx = herd(2, 6)
tOn.RGM_Stock("Oryx")
for _ = 1, 100 do
	if next(G.tPending) ~= nil then break end
	run(STEP)
end
check(next(G.tPending) ~= nil, "left while it stands")
G.sSelected = "finished-group"
Storage.OnLeave(mode)
run(1)
check(string.find(log(), "delete finished-group", 1, true) == nil and #tSent == 0, "leaving deletes only the empty group: " .. log())
tidy("left")
open()
G.tSpecies.Oryx = herd(2, 6)
tOn.RGM_Stock("Oryx")
for _ = 1, 100 do
	if next(G.tPending) ~= nil then break end
	run(STEP)
end
tOn.RGM_Stock("Fish")
run(2)
check(#tSent == 2 and tSent[2][2].id == "Fish", "a new question waits until the empty group is gone")
tidy("asked again")
local fnEdit = wild.StartEditingPendingReleaseGroup
wild.StartEditingPendingReleaseGroup = function() error("no such group") end
open()
G.tSpecies.Oryx = herd(2, 6)
tOn.RGM_Stock("Oryx")
run(2)
check(string.find(why(), "^The game's call failed: .*no such group") ~= nil, "a call that fails")
tidy("a call that fails")
wild.StartEditingPendingReleaseGroup = nil
tOn.RGM_Stock("Oryx")
run(2)
is(why(), "The game has changed: StartEditingPendingReleaseGroup is missing", "a function the tab no longer has")
wild.StartEditingPendingReleaseGroup = fnEdit

-- An empty group the game makes only after RGM has given up on it
open({ nCreate = 6 })
G.tSpecies.Oryx = herd(2, 6)
tOn.RGM_Stock("Oryx")
run(9)
is(why(), "The game made no group to check the animals with", "made too late")
tidy("made too late")
open()
G.tSpecies.Oryx = herd(2, 6)
tOn.RGM_Stock("Oryx")
for _ = 1, 100 do
	if string.find(log(), "make", 1, true) then break end
	run(STEP)
end
check(next(G.tPending) == nil, "asked for, not there yet")
Storage.OnLeave(mode)
run(1)
tidy("left before the group was there")
-- Another question between a species' two empty groups
open()
G.tSpecies.Oryx = herd(2, 2)
G.tTypes.Oryx = { ["3"] = { groupType = 3, animalGroupName = "[F]", genders = { ["0"] = { gender = 1, value = 1 } }, genetics = {} },
	["4"] = { groupType = 4, animalGroupName = "[M]", genders = { ["0"] = { gender = 0, value = 1 } }, genetics = {} } }
tOn.RGM_Stock("Oryx")
for _ = 1, 100 do
	if string.find(log(), "delete", 1, true) and next(G.tPending) == nil and not Storage.Checking() then break end
	run(STEP)
end
check(string.find(log(), "make Oryx 3", 1, true) == nil, "between the two: " .. log())
tOn.RGM_Stock("Fish")
run(2)
check(#tSent == 1 and tSent[1][2].id == "Fish", "the new question is answered")
tidy("asked between two groups")

-- The player's own unfinished group P is never touched, whatever is selected and whenever they leave
for i = 1, 60 do
	open()
	G.tSpecies.Oryx, G.sSelected = herd(2, 6), "P"
	G.tPending.P = { "Oryx", 0 }
	tOn.RGM_Stock("Oryx")
	run(i * STEP)
	G.sSelected = "P"
	if i % 2 == 0 then Storage.OnLeave(mode) end
	run(3)
	check(G.tPending.P ~= nil and string.find(log() .. ",", " P[ ,]") == nil, "P after " .. i .. " frames: " .. log())
	G.tPending.P = nil
	tidy("P after " .. i .. " frames")
end

-- Many animals: a few a frame
local tHerd = {}
for i = 1, 35 do tHerd[string.format("h%02d", i)] = animal("H" .. i, i % 2, 1) end
open()
G.tSpecies.Oryx = tHerd
tOn.RGM_Species(1)
run(1)
tOn.RGM_Stock("Oryx")
run(3 * STEP)
check(#tSent == 1 and log() == "", "a big herd takes several frames")
run(2)
check(#tSent[2][2].animals == 35, "and comes whole")

-- A group being made picks species too, so the limits wait and start again
open()
tOn.RGM_Stock("Oryx")
run(0.25)
check(log() == "species Oryx, type 0" or log() == "species Oryx", "the limits have begun")
run(1, true)
check(#tSent == 0, "nothing while a group is made")
G.tLog = {}
G.tCreate = { groupTypes = G.tTypes.Fish }
run(1)
is(log(), "species Oryx, type 0, type 2", "the limits start again after it")
check(#tSent == 1 and #tSent[1][2].types == 2 and tSent[1][2].types[1].males == 1, "with the right species' types")

-- What can go wrong
open({ sThrow = "a2" })
tOn.RGM_Stock("Oryx")
run(1)
check(#tSent == 1 and string.find(why(), "^The game's call failed: .*no such animal") ~= nil, "a call that fails: " .. tostring(why()))
run(1)
check(#tSent == 1, "told once")
open()
G.tTypes.Oryx = {}
tOn.RGM_Stock("Oryx")
run(1)
is(why(), "The game gave no group types", "no types")
open()
G.tTypes.Oryx["0"].genders = {}
tOn.RGM_Stock("Oryx")
run(1)
is(why(), "The game gave no limits", "no animals asked for")
open()
G.tTypes.Oryx["0"].genetics.Appeal = percent(10)
tOn.RGM_Stock("Oryx")
run(1)
is(why(), "The game asks for something new: Appeal", "a limit this mod doesn't know")
local fn = animals.GetMarketAnimalGenes
animals.GetMarketAnimalGenes = nil
open()
tOn.RGM_Stock("Oryx")
run(1)
is(why(), "The game has changed: GetMarketAnimalGenes is missing", "a call the game no longer has")
animals.GetMarketAnimalGenes = fn
open()
tOn.RGM_Stock("Oryx")
run(0.1)
tOn.RGM_Stock("Fish")
run(1)
check(#tSent == 1 and tSent[1][2].id == "Fish", "the last question counts")
open()
tOn.RGM_Stock("Oryx")
run(0.1)
Storage.OnLeave(mode)
run(1)
check(#tSent == 0, "leaving the tab ends it")

print(nPassed .. " passed, " .. nFailed .. " failed")
if nFailed > 0 then
	os.exit(1)
end

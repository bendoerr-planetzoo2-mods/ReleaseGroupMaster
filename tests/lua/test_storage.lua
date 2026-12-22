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
local G, tSent, tOn, Storage
local function note(s) G.tLog[#G.tLog + 1] = s end

local function animal(sName, nGender, nMaturity, o)
	local t = { sName = sName, nGender = nGender, nMaturity = nMaturity, bForSale = false, n = 0.5 }
	for k, v in pairs(o or {}) do t[k] = v end
	return t
end
local function percent(n) return { value = "[PERCENTAGE:Value=(" .. n .. ")]" } end
local function game(tOptions)
	G = { nClock = 50, tLog = {}, nDelay = 0.1, tCreate = {}, tStore = { groupsInStorage = 22, storageCapacity = 100 },
		tSpecies = {
			Oryx = { a2 = animal("Bo", 1, 2), a1 = animal("Ada", 0, 0), a3 = animal("Cy", 0, 1, { bForSale = true }) },
			Zebra = {},
			Fish = { f1 = animal("Fin", 2, 1) },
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
local function later(fn) G.tDue = G.tDue or {} G.tDue[#G.tDue + 1] = { n = G.nClock + G.nDelay, fn = fn } end
local wild = {
	GetAnimalsThatCanBeReleasedForSpecies = function(_, s)
		G.nAsked = (G.nAsked or 0) + 1
		return G.tSpecies[s]
	end,
	SetPendingGroupSpeciesToCreate = function(_, s) note("species " .. s) later(function() G.sPicked = s G.tCreate.groupTypes = G.tTypes[s] end) end,
	SetPendingGroupSocialGroupToCreate = function(_, n) note("type " .. n) later(function() G.tCreate.requirements = G.tTypes[G.sPicked][tostring(n)] end) end,
}
local animals = {
	GetMarketAnimalCompareMatesData = function(_, sId, n)
		check(n == 2, "an animal is asked by its own ID")
		if G.sThrow == sId then error("no such animal") end
		for _, t in pairs(G.tSpecies) do
			local a = t[sId]
			if a then
				return { sName = a.sName, nGender = a.nGender, nMaturity = a.nMaturity, bForSale = a.bForSale, tGenes = { nLongevity = 0.1, nSize = 0.2, nFertility = 0.3, nImmunity = 0.4 } }
			end
		end
	end,
	GetMarketAnimalGenes = function() return { tImmunity = { "D", "D" }, tLongevity = { "A", "A" }, tSize = { "B", "B" }, tFertility = { "C", "C" } } end,
}
api = {
	world = { GetWorldAPIs = function() return { wildterritory = wild, animals = animals } end },
	time = { GetTotalTimeUnscaled = function() return G.nClock end },
	ui2 = {
		GetNoCreateDataStoreContext = function(a, b) return b and a .. "/" .. b or a end,
		GetDataStoreElement = function(_, sKey) return G.tStore[sKey] end,
		GetDataStoreContextAsTable = function(c)
			local s = string.match(c, "[^/]+$")
			check(s == "animals" or s == "groupTypes" or s == "requirements", "only the create window's small lists are read whole: " .. c)
			if s ~= "animals" then return G.tCreate[s] end
			G.nReadAll = (G.nReadAll or 0) + 1
			if G.bNoSpecies then return nil end
			local t = {}
			for sId in pairs(G.tSpecies) do
				t["animal_" .. sId] = { id = sId, label = "[Animal_" .. sId .. "]", thumbnail = "Thumbnail_" .. sId, isLocked = G.sLocked == sId }
			end
			return t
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
		Storage.Tick(bBusy == true)
	end
end
local function why(n) return tSent[n or #tSent] and tSent[n or #tSent][2].why end
local function log() return table.concat(G.tLog, ", ") end

-- The species with animals in storage
open()
tOn.RGM_Species(1)
check(#tSent == 0 and G.nAsked == nil, "the page's event does no work by itself")
run(1)
local t = tSent[1] and tSent[1][2]
check(#tSent == 1 and tSent[1][1] == "RGM_SpeciesList" and t.why == nil, "one answer")
is(t.species[1].id .. " " .. t.species[2].id .. " " .. #t.species, "Fish Oryx 2", "the species with animals, by ID")
check(t.species[2].name == "[Animal_Oryx]" and t.species[2].picture == "Thumbnail_Oryx" and t.species[2].locked == false, "a species' name and picture")
check(t.used == 22 and t.total == 100 and t.pause == 1.5, "the slots, and the pause between actions")
is(log(), "", "no species or type is picked for the list")
tOn.RGM_Species(1)
run(1)
check(G.nReadAll == 1 and #tSent == 2, "the game's list of species is read once a session")
open({ sLocked = "Oryx" })
tOn.RGM_Species(1)
run(1)
check(tSent[1][2].species[2].locked == true, "a species not researched yet is marked")
open({ bNoSpecies = true })
tOn.RGM_Species(1)
run(1)
is(why(), "The game hasn't loaded its species", "no list of species")

-- One species: its animals, and what its types ask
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
is(log(), "species Oryx, type 0, type 2", "the create window's steps, in order")
tOn.RGM_Stock("Oryx")
run(0.3)
check(#tSent == 2 and #tSent[2][2].types == 2, "a species' limits are read once a session")
is(log(), "species Oryx, type 0, type 2", "and not picked again")
tOn.RGM_Stock("Fish")
run(1)
check(tSent[3][2].types[1].any == 15, "a shoal counts animals of any sex")

-- Many animals: a few a frame
local tHerd = {}
for i = 1, 35 do tHerd[string.format("h%02d", i)] = animal("H" .. i, i % 2, 1) end
open()
G.tSpecies.Oryx = tHerd
tOn.RGM_Stock("Oryx")
run(3 * STEP)
check(#tSent == 0 and log() == "", "a big herd takes several frames")
run(1)
check(#tSent[1][2].animals == 35, "and comes whole")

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
Storage.OnLeave()
run(1)
check(#tSent == 0, "leaving the tab ends it")

print(nPassed .. " passed, " .. nFailed .. " failed")
if nFailed > 0 then
	os.exit(1)
end

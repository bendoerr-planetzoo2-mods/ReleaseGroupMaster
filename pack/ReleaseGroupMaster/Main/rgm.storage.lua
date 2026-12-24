-- RGM.Storage: what the Group Planner plans with: the species with animals in storage, the animals
-- themselves, and what the game asks of each kind of release group.
--
-- The page sends             and gets
--   RGM_Species(1)             RGM_SpeciesList({ species = { { id, name, picture, locked } }, used, total, pause })
--   RGM_Stock(species)         RGM_Stored({ id, animals = { ... }, types = { ... } })
-- or either with why = "..." instead. The last question of a kind is the one that counts.
--
-- animal  { id, name, female, stage, genes = { vitality, longevity, fertility, immunity }, letters, listed,
--         shown, warning, tag }
--         stage is 0 for a juvenile. letters are its 48 genes in a fixed order: two animals' diversity
--         is the number of places where theirs differ, out of 60. warning is why the game takes it into no
--         group, such as "Injury". shown: it's in the Storage tab's list. That list tells whether it's on the
--         Market (listed), and the player's storage tag (tag)
-- type    { id, name, males, females, any, juveniles, longevity, fertility, immunity, diversity, health }:
--         counts, and what each animal has to have from 0 to 1; for diversity the group's average
--
-- The work happens in the Release Groups tab's own frames, a little in each.
--
-- The warnings are only in the tab's edit window. So a species that could make a group gets an empty one
-- for a moment: made, opened, read and deleted, as the player could. One group with both sexes, or one
-- for each sex.
--
-- The tags are only in the Storage tab's list (the edit window has the field, always 0). So each opening
-- of the Planner asks the game for that list, as the tab does, reads it and closes it again. The game
-- shows it through the player's search and filters: they are set aside and put back.
--
-- A row gives its animal's permanent ID, but not for one sent to storage from the zoo that is open: then
-- it's a number of that zoo, which can't be translated here. Such a row is known by its species, name, sex
-- and genes. The game also calls most of those animals for sale (bForSale), so the row's timer counts.

local global   = _G
local api      = global.api
local pcall    = global.pcall
local tostring = global.tostring
local tonumber = global.tonumber
local pairs    = global.pairs
local ipairs   = global.ipairs
local type     = global.type
local string   = global.string
local table    = global.table
local math     = global.math

local Storage = module(...)

local SPECIES_A_FRAME = 20
local ANIMALS_A_FRAME = 10
local STEP_S          = 0.15   -- the game shows a species' types, or a type's limits, a moment after it's asked
local FRAME_MOST_S    = 0.5    -- a longer frame counts as this much
local BY_GUID         = 2      -- the game's numbers for "this ID is an animal's own" (CompareMatesUIUtils)
local EXHIBIT_GUID    = 4
local ANSWER_S        = 5      -- for the empty group: the game answers in a frame or two
local SETTLE_S        = 1      -- the Storage tab's list has come when no more rows do for this long
local KEEP            = 4      -- the storage tag's number
local TRAITS          = { "tLongevity", "tSize", "tFertility", "tImmunity" }
local GENES           = { { "nLongevity", "longevity" }, { "nSize", "size" }, { "nFertility", "fertility" }, { "nImmunity", "immunity" } }

local WILD    = { "GetAnimalsThatCanBeReleasedForSpecies", "SetPendingGroupSpeciesToCreate", "SetPendingGroupSocialGroupToCreate" }
local ANIMALS = { "GetMarketAnimalCompareMatesData", "GetMarketAnimalGenes" }
local TAB     = { "hubAnimalsData", "releaseGroupsData" }
local LIST    = { "StorageUISetCategory", "StorageUIGetSortFilterSettings", "StorageUISetSortFilterSettings", "StorageUIResetFiltersToDefault",
	"StorageUIClearFilterText", "StorageUIRequestData", "StorageGetIDAndAIDType" }
-- These depend on the group: the planner works them out itself
local BY_GROUP = { LowLongevity = true, LowFertility = true, LowImmunity = true, LowGeneticDiversity = true, AdultMale = true, AdultFemale = true, Juveniles = true }

if type(global.RGMState) ~= "table" then
	global.RGMState = {}
end
local S = global.RGMState
if type(S.tStorage) ~= "table" then
	-- tSpecies and tLimits stay for the whole session: the game doesn't change them
	S.tStorage = { nTime = 0, tLimits = {} }
end
local T = S.tStorage

local function game()
	return global.require("RGM.Game")
end

local function wild()
	return api.world.GetWorldAPIs().wildterritory
end

local function createData(sName)
	return game().Table({ "releaseGroupsData", "createGroupData", sName })
end

local function count(sKey)
	return tonumber(game().Value(TAB, sKey)) or 0
end

-- Closes the Storage tab's list, with the player's search and filters as they were
local function closeList()
	local tList = T.tList
	if tList ~= nil then
		T.tList = nil
		if tList.tFilters ~= nil then
			pcall(api.planetHub.StorageUISetSortFilterSettings, tList.tFilters)
		end
		pcall(api.planetHub.StorageUISetCategory, api.world.GetWorldAPIs().franchise.StorageCategory_None)
	end
end

-- What tells an animal from others where the permanent ID is missing. fnGene(g): the value of one of GENES
local function marksOf(sSpecies, sName, nSex, fnGene)
	local t = { tostring(sSpecies), tostring(sName), string.format("%.0f", tonumber(nSex) or -1) }
	for _, g in ipairs(GENES) do
		t[#t + 1] = string.format("%.2f", tonumber(fnGene(g)) or -1)
	end
	return table.concat(t, " ")
end

-- The Storage tab's rows, read one value at a time: the whole list can crash the game. Returns how many,
-- those with a permanent ID by it, and the others by their marks. A row is { tag, listed }
local function readRows()
	local n, tById, tByMarks = 0, {}, {}
	while true do
		local sRow = "animal_" .. n
		local function value(sKey, ...)
			return game().Value({ "hubAnimalsData", "animalStorageData", "list", sRow, ... }, sKey)
		end
		local nTag = tonumber(value("storageTag"))
		if nTag == nil then
			return n, tById, tByMarks
		end
		local r = { tag = nTag, listed = (tonumber(value("auctionTimerSeconds")) or 0) > 0 }
		local sId, nType = api.planetHub.StorageGetIDAndAIDType(sRow)
		if nType == BY_GUID or nType == EXHIBIT_GUID then
			tById[sId] = r
		else
			local sMarks = marksOf(value("species"), value("name"), value("gender"), function(g) return value("value", "genetics", g[2]) end)
			-- Two that nothing tells apart: neither is taken if one is a Keep or on the Market
			local o = tByMarks[sMarks] or r
			tByMarks[sMarks] = { tag = o.tag == KEEP and KEEP or r.tag, listed = o.listed or r.listed, nRows = (o.nRows or 0) + 1 }
		end
		n = n + 1
	end
end

-- Finds each animal's row. Returns how many have none. tOf: the animals' species
local function findRows(tIds, tOf, tById, tByMarks)
	local a, tMarks, tClaims, nNone = api.world.GetWorldAPIs().animals, {}, {}, 0
	for _, sId in ipairs(tIds) do
		if tById[sId] == nil then
			local d = a:GetMarketAnimalCompareMatesData(sId, BY_GUID)
			local s = marksOf("[Animal_" .. tOf[sId] .. "]", "[STRING_LITERAL:Value=|" .. tostring(d.sName) .. "|]", d.nGender, function(g) return (d.tGenes or {})[g[1]] end)
			tMarks[sId], tClaims[s] = s, (tClaims[s] or 0) + 1
		end
	end
	for _, sId in ipairs(tIds) do
		local r, s = tById[sId], tMarks[sId]
		-- More animals than rows: one has none, and it could be the Keep
		if s ~= nil and tByMarks[s] ~= nil and tClaims[s] <= tByMarks[s].nRows then
			r = tByMarks[s]
		end
		T.tRows[sId] = r or false
		nNone = nNone + (r and 0 or 1)
	end
	return nNone
end

local function answer(tJob, t)
	closeList()
	-- Its empty group goes in any case, also one that comes only now
	if tJob.tOwn ~= nil then
		pcall(game().Drop, tJob.tOwn)
	end
	T.tJob, T.tNext = T.tNext, nil
	if t.why ~= nil then
		game().Log("warn", "storage not read" .. (tJob.sSpecies and (": " .. tJob.sSpecies) or "") .. ": " .. t.why)
	end
	t.id = tJob.sSpecies
	pcall(tJob.oView.TriggerEventAtNextAdvance, tJob.oView, tJob.sSpecies and "RGM_Stored" or "RGM_SpeciesList", t)
end

local function stage(tJob, sStage)
	tJob.sStage, tJob.nAt = sStage, T.nTime
end

local function waited()
	return T.nTime - T.tJob.nAt >= STEP_S
end

-- Every species that release groups can be made of
local function allSpecies()
	if T.tSpecies == nil then
		local t = createData("animals")
		if t == nil then
			return nil
		end
		local tList = {}
		for _, a in pairs(t) do
			if type(a) == "table" and a.id ~= nil then
				tList[#tList + 1] = { id = a.id, name = a.label, picture = a.thumbnail, locked = a.isLocked == true or a.isDlcLocked == true,
					reserves = game().Reserves(a.suitability) }
			end
		end
		if #tList == 0 then
			return nil
		end
		table.sort(tList, function(a, b) return a.id < b.id end)
		T.tSpecies = tList
	end
	return T.tSpecies
end

local STAGES = {}

STAGES.start = function(tJob)
	local w = api.world.GetWorldAPIs()
	local sMissing = game().Missing(w.wildterritory, WILD) or game().Missing(w.animals, ANIMALS)
	if sMissing ~= nil then
		answer(tJob, { why = "The game has changed: " .. sMissing .. " is missing" })
		return
	end
	T.tRows = T.tRows or {}
	tJob.tOf = {}
	if tJob.sSpecies == nil then
		-- The player can have changed the tags since the last time
		T.tRows = {}
		tJob.i, tJob.tList, tJob.tIds = 0, {}, {}
		stage(tJob, "species")
		return
	end
	tJob.tIds, tJob.i, tJob.tAnimals = {}, 0, {}
	local bNew = false
	for sId in pairs(w.wildterritory:GetAnimalsThatCanBeReleasedForSpecies(tJob.sSpecies) or {}) do
		tJob.tIds[#tJob.tIds + 1] = sId
		tJob.tOf[sId] = tJob.sSpecies
		bNew = bNew or T.tRows[sId] == nil
	end
	table.sort(tJob.tIds)
	stage(tJob, bNew and "tags" or "animals")
end

-- The species with an animal in storage that isn't on the Market
local function answerSpecies(tJob)
	local tHas, tList = {}, {}
	for _, sId in ipairs(tJob.tIds) do
		local r = T.tRows[sId]
		tHas[tJob.tOf[sId]] = tHas[tJob.tOf[sId]] or (r and not r.listed)
	end
	for _, s in ipairs(tJob.tList) do
		if tHas[s.id] then
			tList[#tList + 1] = s
		end
	end
	answer(tJob, { species = tList, used = count("groupsInStorage"), total = count("storageCapacity"), pause = tJob.nPause })
end

STAGES.species = function(tJob)
	local tAll = allSpecies()
	if tAll == nil then
		answer(tJob, { why = "The game hasn't loaded its species" })
		return
	end
	for _ = 1, SPECIES_A_FRAME do
		tJob.i = tJob.i + 1
		local s = tAll[tJob.i]
		if s == nil then
			if #tJob.tIds > 0 then
				stage(tJob, "tags")
			else
				answerSpecies(tJob)
			end
			return
		end
		tJob.tList[#tJob.tList + 1] = s
		for sId in pairs(wild():GetAnimalsThatCanBeReleasedForSpecies(s.id) or {}) do
			tJob.tIds[#tJob.tIds + 1] = sId
			tJob.tOf[sId] = s.id
		end
	end
end

STAGES.tags = function(tJob)
	local h, f = api.planetHub, api.world.GetWorldAPIs().franchise
	-- By name only: a category the game doesn't know crashes it
	local sMissing = game().Missing(h, LIST) or f.StorageCategory_General == nil and "StorageCategory_General" or f.StorageCategory_None == nil and "StorageCategory_None"
	if sMissing then
		answer(tJob, { why = "The game has changed: " .. sMissing .. " is missing" })
		return
	end
	T.tList = {}
	h.StorageUISetCategory(f.StorageCategory_General)
	T.tList.tFilters = h.StorageUIGetSortFilterSettings()
	h.StorageUIResetFiltersToDefault()
	h.StorageUIClearFilterText()
	h.StorageUIRequestData()
	stage(tJob, "rows")
end

-- The rows come some frames later; the game's own page waits for loadingItems too
STAGES.rows = function(tJob, _, bLate)
	if game().Value({ "hubAnimalsData", "network" }, "loadingItems") ~= true and (bLate or T.nTime >= (tJob.nLook or 0)) then
		tJob.nLook = T.nTime + STEP_S
		local n, tById, tByMarks = readRows()
		if n ~= tJob.nRows then
			tJob.nRows, tJob.nSame = n, T.nTime
		end
		-- An animal can be offered for release and not be in storage, as one whose group was just formed
		if n > 0 and (findRows(tJob.tIds, tJob.tOf, tById, tByMarks) == 0 or bLate or T.nTime - tJob.nSame >= SETTLE_S) then
			closeList()
			if tJob.sSpecies == nil then
				answerSpecies(tJob)
			else
				stage(tJob, "animals")
			end
			return
		end
	end
	if bLate then
		-- Without the tags the plan could take an animal the player keeps
		answer(tJob, { why = "The game didn't show the animals' storage tags" })
	end
end

STAGES.animals = function(tJob)
	local a = api.world.GetWorldAPIs().animals
	for _ = 1, ANIMALS_A_FRAME do
		tJob.i = tJob.i + 1
		local sId = tJob.tIds[tJob.i]
		if sId == nil then
			tJob.tTypes = T.tLimits[tJob.sSpecies]
			stage(tJob, tJob.tTypes ~= nil and "groups" or "limits")
			return
		end
		local d, g = a:GetMarketAnimalCompareMatesData(sId, BY_GUID), a:GetMarketAnimalGenes(sId, BY_GUID)
		local tGenes, tLetters, r = d.tGenes or {}, {}, T.tRows[sId]
		for _, sTrait in ipairs(TRAITS) do
			tLetters[#tLetters + 1] = table.concat(g ~= nil and g[sTrait] or {})
		end
		tJob.tAnimals[#tJob.tAnimals + 1] = {
			id = sId, name = d.sName, female = d.nGender == 1, stage = d.nMaturity, listed = r and r.listed or false, shown = r and true or false,
			genes = { vitality = tGenes.nSize, longevity = tGenes.nLongevity, fertility = tGenes.nFertility, immunity = tGenes.nImmunity },
			letters = table.concat(tLetters), tag = r and r.tag or 0,
		}
	end
end

-- The create window's two steps, with the window closed: pick the species, then each of its types
STAGES.limits = function(tJob)
	tJob.tTypes, tJob.j = nil, 0
	wild():SetPendingGroupSpeciesToCreate(tJob.sSpecies)
	stage(tJob, "types")
end

local function nextType(tJob)
	tJob.j = tJob.j + 1
	local t = tJob.tTypes[tJob.j]
	if t == nil then
		T.tLimits[tJob.sSpecies] = tJob.tTypes
		stage(tJob, "groups")
		return
	end
	wild():SetPendingGroupSocialGroupToCreate(t.id)
	stage(tJob, "needs")
end

STAGES.types = function(tJob)
	if not waited() then
		return
	end
	tJob.tTypes = {}
	for _, g in pairs(createData("groupTypes") or {}) do
		if type(g) == "table" and g.groupType ~= nil then
			tJob.tTypes[#tJob.tTypes + 1] = { id = g.groupType, name = g.animalGroupName }
		end
	end
	if #tJob.tTypes == 0 then
		answer(tJob, { why = "The game gave no group types" })
		return
	end
	table.sort(tJob.tTypes, function(a, b) return a.id < b.id end)
	nextType(tJob)
end

-- A limit is text such as "[PERCENTAGE:Value=(15)]"
local function share(v)
	return (tonumber(v) or tonumber(string.match(tostring(v), "%d+%.?%d*")) or 0) / 100
end

STAGES.needs = function(tJob)
	if not waited() then
		return
	end
	local t, tNeeds = tJob.tTypes[tJob.j], createData("requirements")
	t.males, t.females, t.any, t.juveniles = 0, 0, 0, 0
	t.longevity, t.fertility, t.immunity, t.diversity, t.health = 0, 0, 0, 0, 0
	for _, g in pairs(tNeeds and tNeeds.genders or {}) do
		local sWho = g.isJuvenile and "juveniles" or g.gender == 0 and "males" or g.gender == 1 and "females" or "any"
		t[sWho] = t[sWho] + (tonumber(g.value) or 0)
	end
	for sGene, g in pairs(tNeeds and tNeeds.genetics or {}) do
		local s = string.lower(sGene)
		s = s == "geneticdiversity" and "diversity" or s == "shoalhealth" and "health" or s
		if t[s] == nil then
			answer(tJob, { why = "The game asks for something new: " .. sGene })
			return
		end
		t[s] = share(g.value)
	end
	if t.males + t.females + t.any + t.juveniles == 0 then
		answer(tJob, { why = "The game gave no limits" })
		return
	end
	nextType(tJob)
end

-- Which types to make an empty group of: one that takes both sexes, or one for each. None if the species
-- has too few animals for any group, or if every slot is taken: the game's own tab makes none then
STAGES.groups = function(tJob)
	if count("groupsInStorage") >= count("storageCapacity") then
		answer(tJob, { animals = tJob.tAnimals, types = tJob.tTypes })
		return
	end
	local tHave, tOf = { males = 0, females = 0 }, {}
	for _, a in ipairs(tJob.tAnimals) do
		if a.shown and not a.listed then
			local s = a.female and "females" or "males"
			tHave[s] = tHave[s] + 1
		end
	end
	for _, t in ipairs(tJob.tTypes) do
		if t.any == 0 and t.juveniles == 0 and t.males <= tHave.males and t.females <= tHave.females then
			local s = t.males > 0 and t.females > 0 and "both" or t.males > 0 and "males" or "females"
			tOf[s] = tOf[s] or t.id
		end
	end
	-- A type for both sexes shows both, whatever it needs; else only the sexes some group could use matter
	for _, t in ipairs(tJob.tTypes) do
		if t.males > 0 and t.females > 0 and t.any == 0 and t.juveniles == 0 and global.next(tOf) ~= nil then
			tOf.both = tOf.both or t.id
		end
	end
	tJob.tGroups = tOf.both ~= nil and { tOf.both } or { tOf.males or tOf.females, tOf.males and tOf.females }
	tJob.j = 0
	stage(tJob, "make")
end

STAGES.make = function(tJob, oMode)
	tJob.j = tJob.j + 1
	local nType = tJob.tGroups[tJob.j]
	if nType == nil then
		answer(tJob, { animals = tJob.tAnimals, types = tJob.tTypes })
		return
	end
	local sMissing = game().Missing(wild(), game().OWN) or game().Missing(wild(), { "StartEditingPendingReleaseGroup" }) or game().Missing(oMode, { "SelectReleaseGroup" })
	if sMissing ~= nil then
		answer(tJob, { why = "The game has changed: " .. sMissing .. " is missing" })
		return
	end
	stage(tJob, "made")
	tJob.tOwn = game().NewGroup(tJob.sSpecies, nType)
end

STAGES.made = function(tJob, oMode, bLate)
	local sId = tJob.tOwn.sId
	if sId ~= nil then
		oMode:SelectReleaseGroup(sId)
		wild():StartEditingPendingReleaseGroup(sId)
		stage(tJob, "look")
	elseif bLate then
		answer(tJob, { why = "The game made no group to check the animals with" })
	end
end

local WINDOW = { "hubAnimalsData", "releaseGroupsData", "editGroupData", "animals", "unselected" }
local function windowValue(sId, sKey)
	return game().Value({ WINDOW[1], WINDOW[2], WINDOW[3], WINDOW[4], WINDOW[5], "Animal_" .. sId }, sKey)
end

STAGES.look = function(tJob, _, bLate)
	local bSeen = false
	for _, a in ipairs(tJob.tAnimals) do
		local bOut = windowValue(a.id, "disabled")
		if bOut ~= nil then
			bSeen = true
			if bOut then
				local t = game().Table({ WINDOW[2], WINDOW[3], WINDOW[4], WINDOW[5], "Animal_" .. a.id })
				for _, s in pairs(t and t.warningTooltips or {}) do
					local sWhat = string.match(tostring(s), "AnimalWarning_(%w+)")
					if sWhat ~= nil and not BY_GROUP[sWhat] then
						a.warning = sWhat
					end
				end
			end
		end
	end
	if bSeen or bLate then
		tJob.bBlind = not bSeen
		stage(tJob, "delete")
		game().Drop(tJob.tOwn)
	end
end

STAGES.delete = function(tJob, _, bLate)
	if tJob.tOwn.bGone then
		if tJob.bBlind then
			answer(tJob, { why = "The game didn't show the animals" })
		else
			tJob.tOwn = nil
			stage(tJob, "make")
		end
	elseif bLate then
		local o = tJob.tOwn
		answer(tJob, { why = "An empty group is still on the Release Groups tab" })
		game().Forget(o)
	end
end

-- While the empty group exists, no other group may be made: there is one selected, and one edit, at a time
Storage.Checking = function()
	return T.tJob ~= nil and T.tJob.tOwn ~= nil
end

-- Every frame of the Release Groups tab. bBusy: a group is being made, which picks species and types too
Storage.Tick = function(oMode, bBusy)
	local bOk, nNow = pcall(api.time.GetTotalTimeUnscaled)
	nNow = bOk and tonumber(nNow) or 0
	T.nTime = T.nTime + math.max(0, math.min(FRAME_MOST_S, nNow - (T.nClock or nNow)))
	T.nClock = nNow
	pcall(game().Tidy)
	local tJob = T.tJob
	if tJob == nil then
		return
	end
	if bBusy and not Storage.Checking() then
		if tJob.sStage == "types" or tJob.sStage == "needs" then
			stage(tJob, "limits")
		end
		return
	end
	local bRan, sError = pcall(STAGES[tJob.sStage], tJob, oMode, T.nTime - tJob.nAt >= ANSWER_S)
	if not bRan and T.tJob == tJob then
		answer(tJob, { why = "The game's call failed: " .. tostring(sError) })
	end
end

-- The tab closes, and the page with it: no empty group stays behind
Storage.OnLeave = function()
	local tJob = T.tJob
	T.tJob, T.tNext = nil, nil
	closeList()
	if tJob == nil then
		return
	end
	if tJob.tOwn ~= nil then
		pcall(game().Drop, tJob.tOwn)
	end
end

Storage.Attach = function(oView, fnPause)
	local function ask(sSpecies)
		local tJob = { oView = oView, sSpecies = sSpecies, nPause = fnPause and fnPause() or nil }
		stage(tJob, "start")
		-- An empty group is deleted before anything else
		if Storage.Checking() then
			T.tNext = tJob
		else
			closeList()
			T.tJob = tJob
		end
	end
	game().On(oView, "RGM_Species", 1, function() ask(nil) end)
	game().On(oView, "RGM_Stock", 1, function(sSpecies) ask(tostring(sSpecies)) end)
end

-- RGM.Storage: what the Group Planner plans with: the species with animals in storage, the animals
-- themselves, and what the game asks of each kind of release group.
--
-- The page sends             and gets
--   RGM_Species(1)             RGM_SpeciesList({ species = { { id, name, picture, locked } }, used, total, pause })
--   RGM_Stock(species)         RGM_Stored({ id, animals = { ... }, types = { ... } })
-- or either with why = "..." instead. The last question of a kind is the one that counts.
--
-- animal  { id, name, female, stage, genes = { vitality, longevity, fertility, immunity }, letters, listed }
--         stage is 0 for a juvenile. letters are its 48 genes in a fixed order: two animals' diversity
--         is the number of places where theirs differ, out of 60
-- type    { id, name, males, females, any, juveniles, longevity, fertility, immunity, diversity }: counts,
--         and the least averages from 0 to 1
--
-- The work happens in the Release Groups tab's own frames, a little in each.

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
local BY_GUID         = 2      -- the game's number for "this ID is an animal's own" (CompareMatesUIUtils)
local TRAITS          = { "tLongevity", "tSize", "tFertility", "tImmunity" }

local WILD    = { "GetAnimalsThatCanBeReleasedForSpecies", "SetPendingGroupSpeciesToCreate", "SetPendingGroupSocialGroupToCreate" }
local ANIMALS = { "GetMarketAnimalCompareMatesData", "GetMarketAnimalGenes" }
local TAB     = { "hubAnimalsData", "releaseGroupsData" }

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

-- One of the create window's small lists as a table. The game fills them only when asked, so they
-- stand still here. Never read the Storage tab's list this way: that can crash the game.
local function createData(sName)
	local bOk, t = pcall(function()
		local c = api.ui2.GetNoCreateDataStoreContext("hubAnimalsData")
		for _, s in ipairs({ "releaseGroupsData", "createGroupData", sName }) do
			if c == nil then
				return nil
			end
			c = api.ui2.GetNoCreateDataStoreContext(c, s)
		end
		return c ~= nil and api.ui2.GetDataStoreContextAsTable(c) or nil
	end)
	return bOk and type(t) == "table" and t or nil
end

local function answer(tJob, t)
	T.tJob = nil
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
				tList[#tList + 1] = { id = a.id, name = a.label, picture = a.thumbnail, locked = a.isLocked == true or a.isDlcLocked == true }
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
	if tJob.sSpecies == nil then
		tJob.i, tJob.tList = 0, {}
		stage(tJob, "species")
		return
	end
	tJob.tIds, tJob.i, tJob.tAnimals = {}, 0, {}
	for sId in pairs(w.wildterritory:GetAnimalsThatCanBeReleasedForSpecies(tJob.sSpecies) or {}) do
		tJob.tIds[#tJob.tIds + 1] = sId
	end
	table.sort(tJob.tIds)
	stage(tJob, "animals")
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
			answer(tJob, { species = tJob.tList, used = tonumber(game().Value(TAB, "groupsInStorage")) or 0,
				total = tonumber(game().Value(TAB, "storageCapacity")) or 0, pause = tJob.nPause })
			return
		end
		if global.next(wild():GetAnimalsThatCanBeReleasedForSpecies(s.id) or {}) ~= nil then
			tJob.tList[#tJob.tList + 1] = s
		end
	end
end

STAGES.animals = function(tJob)
	local a = api.world.GetWorldAPIs().animals
	for _ = 1, ANIMALS_A_FRAME do
		tJob.i = tJob.i + 1
		local sId = tJob.tIds[tJob.i]
		if sId == nil then
			if T.tLimits[tJob.sSpecies] ~= nil then
				answer(tJob, { animals = tJob.tAnimals, types = T.tLimits[tJob.sSpecies] })
			else
				stage(tJob, "limits")
			end
			return
		end
		local d, g = a:GetMarketAnimalCompareMatesData(sId, BY_GUID), a:GetMarketAnimalGenes(sId, BY_GUID)
		local tGenes, tLetters = d.tGenes or {}, {}
		for _, sTrait in ipairs(TRAITS) do
			tLetters[#tLetters + 1] = table.concat(g ~= nil and g[sTrait] or {})
		end
		tJob.tAnimals[#tJob.tAnimals + 1] = {
			id = sId, name = d.sName, female = d.nGender == 1, stage = d.nMaturity, listed = d.bForSale == true,
			genes = { vitality = tGenes.nSize, longevity = tGenes.nLongevity, fertility = tGenes.nFertility, immunity = tGenes.nImmunity },
			letters = table.concat(tLetters),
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
		answer(tJob, { animals = tJob.tAnimals, types = tJob.tTypes })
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
	t.longevity, t.fertility, t.immunity, t.diversity = 0, 0, 0, 0
	for _, g in pairs(tNeeds and tNeeds.genders or {}) do
		local sWho = g.isJuvenile and "juveniles" or g.gender == 0 and "males" or g.gender == 1 and "females" or "any"
		t[sWho] = t[sWho] + (tonumber(g.value) or 0)
	end
	for sGene, g in pairs(tNeeds and tNeeds.genetics or {}) do
		local s = string.lower(sGene)
		s = s == "geneticdiversity" and "diversity" or s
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

-- Every frame of the Release Groups tab. bBusy: a group is being made, which picks species and types too
Storage.Tick = function(bBusy)
	local bOk, nNow = pcall(api.time.GetTotalTimeUnscaled)
	nNow = bOk and tonumber(nNow) or 0
	T.nTime = T.nTime + math.max(0, math.min(FRAME_MOST_S, nNow - (T.nClock or nNow)))
	T.nClock = nNow
	local tJob = T.tJob
	if tJob == nil then
		return
	end
	if bBusy then
		if tJob.sStage == "types" or tJob.sStage == "needs" then
			stage(tJob, "limits")
		end
		return
	end
	local bRan, sError = pcall(STAGES[tJob.sStage], tJob)
	if not bRan and T.tJob == tJob then
		answer(tJob, { why = "The game's call failed: " .. tostring(sError) })
	end
end

-- The tab closes: the page is gone with it
Storage.OnLeave = function()
	T.tJob = nil
end

Storage.Attach = function(oView, fnPause)
	local function ask(sSpecies)
		T.tJob = { oView = oView, sSpecies = sSpecies, nPause = fnPause and fnPause() or nil }
		stage(T.tJob, "start")
	end
	game().On(oView, "RGM_Species", 1, function() ask(nil) end)
	game().On(oView, "RGM_Stock", 1, function(sSpecies) ask(tostring(sSpecies)) end)
end

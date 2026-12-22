-- RGM.Storage: what the Group Planner plans with: the species with animals in storage, the animals
-- themselves, and what the game asks of each kind of release group.
--
-- The page sends             and gets
--   RGM_Species(1)             RGM_SpeciesList({ species = { { id, name, picture, locked } }, used, total, pause })
--   RGM_Stock(species)         RGM_Stored({ id, animals = { ... }, types = { ... } })
-- or either with why = "..." instead. The last question of a kind is the one that counts.
--
-- animal  { id, name, female, stage, genes = { vitality, longevity, fertility, immunity }, letters, listed,
--         warning, tag }
--         stage is 0 for a juvenile. letters are its 48 genes in a fixed order: two animals' diversity
--         is the number of places where theirs differ, out of 60. warning is why the game takes it into no
--         group, such as "Injury". tag is the player's storage tag
-- type    { id, name, males, females, any, juveniles, longevity, fertility, immunity, diversity, health }:
--         counts, and what each animal has to have from 0 to 1; for diversity the group's average
--
-- The work happens in the Release Groups tab's own frames, a little in each.
--
-- The warnings and tags are only in the tab's edit window. So a species that could make a group gets an
-- empty one for a moment: made, opened, read and deleted, as the player could. One group with both
-- sexes, or one for each sex.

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
local ANSWER_S        = 5      -- for the empty group: the game answers in a frame or two
local TRAITS          = { "tLongevity", "tSize", "tFertility", "tImmunity" }

local WILD    = { "GetAnimalsThatCanBeReleasedForSpecies", "SetPendingGroupSpeciesToCreate", "SetPendingGroupSocialGroupToCreate" }
local ANIMALS = { "GetMarketAnimalCompareMatesData", "GetMarketAnimalGenes" }
local TAB     = { "hubAnimalsData", "releaseGroupsData" }
local MODE    = { "_SelectSpeciesToCreate", "_SelectSocialGroupToCreate", "_ConfirmGroupCreation", "SelectReleaseGroup", "_EditCurrentGroup", "_ConfirmDeleteGroup" }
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

-- One of the tab's small lists as a table, by its path. The game fills them only when asked, so they
-- stand still here. Never read the Storage tab's list this way: that can crash the game.
local function smallTable(tPath)
	local bOk, t = pcall(function()
		local c = api.ui2.GetNoCreateDataStoreContext("hubAnimalsData")
		for _, s in ipairs(tPath) do
			if c == nil then
				return nil
			end
			c = api.ui2.GetNoCreateDataStoreContext(c, s)
		end
		return c ~= nil and api.ui2.GetDataStoreContextAsTable(c) or nil
	end)
	return bOk and type(t) == "table" and t or nil
end
local function createData(sName)
	return smallTable({ "releaseGroupsData", "createGroupData", sName })
end

local function count(sKey)
	return tonumber(game().Value(TAB, sKey)) or 0
end

local function answer(tJob, t)
	if tJob.fnDeaf ~= nil then
		tJob.fnDeaf()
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
			answer(tJob, { species = tJob.tList, used = count("groupsInStorage"),
				total = count("storageCapacity"), pause = tJob.nPause })
			return
		end
		-- The game counts the player's own listings on the Market too
		local a = api.world.GetWorldAPIs().animals
		for sId in pairs(wild():GetAnimalsThatCanBeReleasedForSpecies(s.id) or {}) do
			if a:GetMarketAnimalCompareMatesData(sId, BY_GUID).bForSale ~= true then
				tJob.tList[#tJob.tList + 1] = s
				break
			end
		end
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
		if not a.listed then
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
	local sMissing = game().Missing(oMode, MODE) or game().Missing(wild(), { "GetSelectedHUBReleaseGroup" })
	if sMissing ~= nil then
		answer(tJob, { why = "The game has changed: " .. sMissing .. " is missing" })
		return
	end
	tJob.fnDeaf = tJob.fnDeaf or game().ListenToGroups(function(sEvent, sId)
		if sEvent == "PendingGroupCreated" and tJob.sStage == "made" and tJob.sGroup == nil then
			tJob.sGroup = sId
		elseif sEvent == "PendingGroupDeleted" and sId == tJob.sGroup then
			tJob.sGroup = nil
		end
	end)
	stage(tJob, "made")
	oMode:_SelectSpeciesToCreate(tJob.sSpecies)
	oMode:_SelectSocialGroupToCreate(nType)
	oMode:_ConfirmGroupCreation()
end

STAGES.made = function(tJob, oMode, bLate)
	if tJob.sGroup ~= nil then
		oMode:SelectReleaseGroup(tJob.sGroup)
		oMode:_EditCurrentGroup()
		stage(tJob, "look")
	elseif bLate then
		answer(tJob, { why = "The game made no group to check the animals with" })
	end
end

local WINDOW = { "hubAnimalsData", "releaseGroupsData", "editGroupData", "animals", "unselected" }
local function windowValue(sId, sKey)
	return game().Value({ WINDOW[1], WINDOW[2], WINDOW[3], WINDOW[4], WINDOW[5], "Animal_" .. sId }, sKey)
end

STAGES.look = function(tJob, oMode, bLate)
	local bSeen = false
	for _, a in ipairs(tJob.tAnimals) do
		local bOut = windowValue(a.id, "disabled")
		if bOut ~= nil then
			bSeen = true
			a.tag = tonumber(windowValue(a.id, "storageTag")) or 0
			if bOut then
				local t = smallTable({ WINDOW[2], WINDOW[3], WINDOW[4], WINDOW[5], "Animal_" .. a.id })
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
		game().DeletePending(oMode, tJob.sGroup)
	end
end

STAGES.delete = function(tJob, _, bLate)
	if tJob.sGroup == nil then
		if tJob.bBlind then
			answer(tJob, { why = "The game didn't show the animals" })
		else
			stage(tJob, "make")
		end
	elseif bLate then
		answer(tJob, { why = "An empty group is still on the Release Groups tab" })
	end
end

-- While the empty group exists, no other group may be made: the game works on the one selected
Storage.Checking = function()
	return T.tJob ~= nil and (T.tJob.sStage == "made" or T.tJob.sStage == "look" or T.tJob.sStage == "delete")
end

-- Every frame of the Release Groups tab. bBusy: a group is being made, which picks species and types too
Storage.Tick = function(oMode, bBusy)
	local bOk, nNow = pcall(api.time.GetTotalTimeUnscaled)
	nNow = bOk and tonumber(nNow) or 0
	T.nTime = T.nTime + math.max(0, math.min(FRAME_MOST_S, nNow - (T.nClock or nNow)))
	T.nClock = nNow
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
		if tJob.sGroup ~= nil then
			pcall(game().DeletePending, oMode, tJob.sGroup)
		end
		answer(tJob, { why = "The game's call failed: " .. tostring(sError) })
	end
end

-- The tab closes, and the page with it: no empty group stays behind
Storage.OnLeave = function(oMode)
	local tJob = T.tJob
	T.tJob, T.tNext = nil, nil
	if tJob == nil then
		return
	end
	if tJob.sGroup ~= nil and tJob.sStage ~= "delete" then
		pcall(game().DeletePending, oMode, tJob.sGroup)
	end
	if tJob.fnDeaf ~= nil then
		tJob.fnDeaf()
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
			T.tJob = tJob
		end
	end
	game().On(oView, "RGM_Species", 1, function() ask(nil) end)
	game().On(oView, "RGM_Stock", 1, function(sSpecies) ask(tostring(sSpecies)) end)
end

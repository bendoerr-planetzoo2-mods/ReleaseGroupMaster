-- RGM.Groups: make a finished release group from animals in storage, in Animal Trading & Storage.
--
-- The page sends                                and gets
--   RGM_Make(key, species, type, "id,id,...")     RGM_Made({ key, ok, id, why }), once
-- key is the page's own name for the group. type is the game's number for the group type.
--
-- It does what the player does on the Release Groups tab, with the tab's own functions: make a
-- pending group, put the animals in, save, finalize. After each step it waits for the game's answer.
-- One group at a time. A group that can't be finished is deleted again.
--
-- Two things the game does: selecting a pending group that is already selected opens its window, so a
-- group is selected once. And an edit starts from what was last saved, so a group is saved in one go.

local global   = _G
local api      = global.api
local pcall    = global.pcall
local tostring = global.tostring
local tonumber = global.tonumber
local ipairs   = global.ipairs
local type     = global.type
local math     = global.math

local Groups = module(...)

local ANSWER_S     = 10     -- the game answers in well under a second; the server in a few
local STEP_S       = 0.2    -- between animals: the pace seen to work
local FRAME_MOST_S = 0.5    -- a longer frame counts as this much
local LISTED       = 5      -- the server's error when an animal is listed on the Market

local NEEDS = { "_SelectSpeciesToCreate", "_SelectSocialGroupToCreate", "_ConfirmGroupCreation", "SelectReleaseGroup", "_EditCurrentGroup",
	"_SelectAnimalInCurrentGroup", "_SaveCurrentGroup", "_OpenCommitGroupModal", "_ConfirmCommitGroup", "_ConfirmDeleteGroup" }
local SELECTED = { "hubAnimalsData", "releaseGroupsData", "selectedGroup" }

if type(global.RGMState) ~= "table" then
	global.RGMState = {}
end
local S = global.RGMState
if type(S.tGroups) ~= "table" then
	S.tGroups = { nTime = 0 }
end
local G = S.tGroups

local function game()
	return global.require("RGM.Game")
end

-- What the game says about its release groups
local function onMessages(tMessages)
	local tJob = G.tJob
	if tJob == nil then
		return
	end
	for _, t in ipairs(tMessages) do
		if t.sEvent == "PendingGroupCreated" and tJob.sStage == "create" and tJob.sId == nil then
			tJob.sId = t.sReleaseGroupGUID
		elseif t.sEvent == "CommittedGroupCreated" and tJob.sStage == "finalize" then
			tJob.sMade = t.sReleaseGroupGUID
		elseif t.sEvent == "PendingGroupCommitted" and tJob.sStage == "finalize" then
			tJob.bCommitted = true
		elseif t.sEvent == "PendingGroupDeleted" and tJob.sStage == "delete" then
			tJob.bDeleted = true
		end
	end
end

local function listen(bOn)
	local m = api.messaging
	if bOn and G.fnMessages == nil then
		m.RegisterGlobalReceiver(m.MsgType_PlanetHubReleaseGroupMessage, onMessages)
		G.fnMessages = onMessages
	elseif not bOn and G.fnMessages ~= nil then
		pcall(m.UnregisterGlobalReceiver, m.MsgType_PlanetHubReleaseGroupMessage, G.fnMessages)
		G.fnMessages = nil
	end
end

local function stage(tJob, sStage)
	tJob.sStage, tJob.nAt = sStage, G.nTime
end

local function answer(tJob, bOk, sWhy)
	G.tJob = nil
	listen(false)
	if bOk then
		game().Log("info", "made release group " .. tostring(tJob.sMade or tJob.sId) .. ": " .. tJob.sSpecies .. ", " .. #tJob.tIds .. " animals")
	else
		game().Log("warn", "release group not made: " .. tJob.sSpecies .. ": " .. sWhy)
	end
	pcall(tJob.oView.TriggerEventAtNextAdvance, tJob.oView, "RGM_Made", { key = tJob.sKey, ok = bOk, id = tJob.sMade, why = sWhy })
end

-- Delete what was made, then answer
local function failed(tJob, oMode, sWhy)
	if tJob.sId == nil or tJob.sStage == "delete" then
		answer(tJob, false, sWhy)
		return
	end
	tJob.sWhy = sWhy
	stage(tJob, "delete")
	game().DeletePending(oMode, tJob.sId)
end

local STAGES = {}

STAGES.start = function(tJob, oMode)
	local sMissing = game().Missing(oMode, NEEDS)
	if sMissing ~= nil then
		answer(tJob, false, "The game has changed: " .. sMissing .. " is missing")
		return
	end
	listen(true)
	stage(tJob, "create")
	oMode:_SelectSpeciesToCreate(tJob.sSpecies)
	oMode:_SelectSocialGroupToCreate(tJob.nType)
	oMode:_ConfirmGroupCreation()
end

STAGES.create = function(tJob, oMode, bLate)
	if tJob.sId ~= nil then
		oMode:SelectReleaseGroup(tJob.sId)
		oMode:_EditCurrentGroup()
		tJob.i = 0
		stage(tJob, "fill")
	elseif bLate then
		answer(tJob, false, "The game made no group")
	end
end

STAGES.fill = function(tJob, oMode)
	if G.nTime - tJob.nAt < (tJob.i + 1) * STEP_S then
		return
	end
	tJob.i = tJob.i + 1
	if tJob.tIds[tJob.i] ~= nil then
		oMode:_SelectAnimalInCurrentGroup(tJob.tIds[tJob.i])
		return
	end
	oMode:_SaveCurrentGroup()
	stage(tJob, "save")
end

-- The game allows finalizing once every limit is met
STAGES.save = function(tJob, oMode, bLate)
	if game().Value(SELECTED, "disableCommitGroup") == false then
		stage(tJob, "finalize")
		oMode:_OpenCommitGroupModal()
		oMode:_ConfirmCommitGroup()
	elseif bLate then
		failed(tJob, oMode, "The game says a limit isn't met")
	end
end

STAGES.finalize = function(tJob, oMode, bLate)
	if tJob.bCommitted or tJob.sMade ~= nil then
		answer(tJob, true)
	elseif tJob.sError ~= nil then
		failed(tJob, oMode, tJob.sError)
	elseif bLate then
		-- The server may still finish it, so it isn't deleted
		answer(tJob, false, "No answer from the game")
	end
end

STAGES.delete = function(tJob, _, bLate)
	if tJob.bDeleted then
		answer(tJob, false, tJob.sWhy)
	elseif bLate then
		answer(tJob, false, tJob.sWhy .. ". Its empty group is still on the Release Groups tab")
	end
end

-- Every frame of the Release Groups tab
Groups.Tick = function(oMode)
	local bOk, nNow = pcall(api.time.GetTotalTimeUnscaled)
	nNow = bOk and tonumber(nNow) or 0
	G.nTime = G.nTime + math.max(0, math.min(FRAME_MOST_S, nNow - (G.nClock or nNow)))
	G.nClock = nNow
	local tJob = G.tJob
	if tJob == nil then
		return
	end
	local bRan, sError = pcall(STAGES[tJob.sStage], tJob, oMode, G.nTime - tJob.nAt >= ANSWER_S)
	if not bRan and G.tJob == tJob then
		local bDeleted = pcall(failed, tJob, oMode, "The game's call failed: " .. tostring(sError))
		if not bDeleted then
			answer(tJob, false, "The game's call failed: " .. tostring(sError))
		end
	end
end

-- The player leaves the tab: delete a group that isn't finished, while its functions still work
Groups.OnLeave = function(oMode)
	local tJob = G.tJob
	if tJob == nil then
		return
	end
	if tJob.sId ~= nil and tJob.sStage ~= "finalize" and tJob.sStage ~= "delete" then
		pcall(game().DeletePending, oMode, tJob.sId)
	end
	answer(tJob, false, "The Release Groups tab was closed")
end

-- The server's error, from BEAST
Groups.OnServerError = function(nCode, sName)
	local tJob = G.tJob
	if tJob ~= nil and tJob.sStage == "finalize" then
		tJob.sError = tonumber(nCode) == LISTED and "An animal is listed on the Market"
			or ("The server refused it (" .. (sName and (sName .. ", ") or "") .. "code " .. tostring(nCode) .. ")")
	end
end

Groups.Make = function(oView, sKey, sSpecies, nType, sIds)
	local tIds = game().Ids(sIds)
	local tJob = { oView = oView, sKey = sKey, sSpecies = sSpecies, nType = math.tointeger(tonumber(nType)), tIds = tIds }
	if G.tJob ~= nil or tJob.nType == nil or #tIds == 0 then
		pcall(oView.TriggerEventAtNextAdvance, oView, "RGM_Made", { key = sKey, ok = false, why = G.tJob ~= nil and "Another group is being made" or "Nothing to make" })
		return
	end
	G.tJob = tJob
	stage(tJob, "start")
end

-- While a group is made, the game's choice of species and type is this engine's
Groups.Busy = function()
	return G.tJob ~= nil
end

Groups.Attach = function(oView)
	game().On(oView, "RGM_Make", 4, function(...) Groups.Make(oView, ...) end)
end

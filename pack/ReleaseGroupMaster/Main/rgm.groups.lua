-- RGM.Groups: make a finished release group from animals in storage, in Animal Trading & Storage.
--
-- The page sends                                and gets
--   RGM_Make(key, species, type, "id,id,...")     RGM_Made({ key, ok, id, why, unsure }), once
-- key is the page's own name for the group. type is the game's number for the group type. unsure: the
-- server may still finish it.
--
-- It does what the player does on the Release Groups tab: make a pending group, put the animals in, save,
-- finalize. After each step it waits for the game's answer. One group at a time. A group that can't be
-- finished is deleted again.
--
-- The group has to stay selected: the tab shows whether the selected one can be finalized, and there is
-- one edit at a time. So when the player selects another, RGM stops. All calls have the group's own ID.
--
-- Two things the game does: selecting a pending group that is already selected opens its window, so a
-- group is selected once. And an edit starts from what was last saved, so a group is saved in one go.

local global   = _G
local api      = global.api
local pcall    = global.pcall
local tostring = global.tostring
local tonumber = global.tonumber
local type     = global.type
local math     = global.math

local Groups = module(...)

local ANSWER_S     = 10     -- the game answers in well under a second; the server in a few
local REFUSED_S    = 2      -- a server error can be another request's: the group may still be finished
local STEP_S       = 0.2    -- between animals: the pace seen to work
local FRAME_MOST_S = 0.5    -- a longer frame counts as this much
local LISTED       = 5      -- the server's error when an animal is listed on the Market

local NEEDS = { "StartEditingPendingReleaseGroup", "ChangePendingReleaseGroupAnimalSelection", "SaveChangesToPendingReleaseGroup",
	"UpdatePendingGroupCommitModalContext", "CommitPendingReleaseGroup", "GetSelectedHUBReleaseGroup" }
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

local function wild()
	return api.world.GetWorldAPIs().wildterritory
end

local function stage(tJob, sStage)
	tJob.sStage, tJob.nAt = sStage, G.nTime
end

local function answer(tJob, bOk, sWhy, bUnsure)
	G.tJob = nil
	local o = tJob.tOwn
	if bOk then
		game().Log("info", "made release group " .. tostring(o.sMade or o.sId) .. ": " .. tJob.sSpecies .. ", " .. #tJob.tIds .. " animals")
	else
		game().Log("warn", "release group not made: " .. tJob.sSpecies .. ": " .. sWhy)
	end
	pcall(tJob.oView.TriggerEventAtNextAdvance, tJob.oView, "RGM_Made", { key = tJob.sKey, ok = bOk, id = o and o.sMade, why = sWhy, unsure = bUnsure })
end

-- Delete what was made, then answer
local function failed(tJob, sWhy)
	local o = tJob.tOwn
	if o == nil or o.sId == nil or tJob.sStage == "delete" then
		answer(tJob, false, sWhy)
	else
		tJob.sWhy = sWhy
		stage(tJob, "delete")
	end
	if o ~= nil then
		game().Drop(o)
	end
end

-- Whether the group is still the selected one. If not, it ends here
local function mine(tJob)
	if wild():GetSelectedHUBReleaseGroup() == tJob.tOwn.sId then
		return true
	end
	failed(tJob, "Another group was selected")
	return false
end

local STAGES = {}

STAGES.start = function(tJob, oMode)
	local sMissing = game().Missing(wild(), game().OWN) or game().Missing(wild(), NEEDS) or game().Missing(oMode, { "SelectReleaseGroup" })
	if sMissing ~= nil then
		answer(tJob, false, "The game has changed: " .. sMissing .. " is missing")
		return
	end
	stage(tJob, "create")
	tJob.tOwn = game().NewGroup(tJob.sSpecies, tJob.nType)
end

STAGES.create = function(tJob, oMode, bLate)
	local sId = tJob.tOwn.sId
	if sId ~= nil then
		oMode:SelectReleaseGroup(sId)
		wild():StartEditingPendingReleaseGroup(sId)
		tJob.i = 0
		stage(tJob, "fill")
	elseif bLate then
		failed(tJob, "The game made no group")
	end
end

STAGES.fill = function(tJob)
	if G.nTime - tJob.nAt < (tJob.i + 1) * STEP_S or not mine(tJob) then
		return
	end
	tJob.i = tJob.i + 1
	if tJob.tIds[tJob.i] ~= nil then
		wild():ChangePendingReleaseGroupAnimalSelection(tJob.tOwn.sId, tJob.tIds[tJob.i])
		return
	end
	wild():SaveChangesToPendingReleaseGroup(tJob.tOwn.sId)
	stage(tJob, "save")
end

-- The game allows finalizing once every limit is met by the group as it was saved
STAGES.save = function(tJob, _, bLate)
	if not mine(tJob) then
		return
	end
	local o = tJob.tOwn
	if game().Value(SELECTED, "disableCommitGroup") == false then
		stage(tJob, "finalize")
		o.bFinalizing = true
		wild():UpdatePendingGroupCommitModalContext(o.sId)
		wild():CommitPendingReleaseGroup(o.sId)
	elseif bLate then
		failed(tJob, "The game says a limit isn't met")
	end
end

STAGES.finalize = function(tJob, _, bLate)
	local o = tJob.tOwn
	if o.bCommitted or o.sMade ~= nil then
		answer(tJob, true)
		game().Forget(o)
	elseif tJob.sError ~= nil and G.nTime - tJob.nErrorAt >= REFUSED_S then
		failed(tJob, tJob.sError)
	elseif bLate then
		-- The server may still finish it, so it isn't deleted
		answer(tJob, false, "No answer from the game", true)
		game().Forget(o)
	end
end

STAGES.delete = function(tJob, _, bLate)
	if tJob.tOwn.bGone then
		answer(tJob, false, tJob.sWhy)
	elseif bLate then
		answer(tJob, false, tJob.sWhy .. ". Its empty group is still on the Release Groups tab")
		game().Forget(tJob.tOwn)
	end
end

-- Every frame of the Release Groups tab
Groups.Tick = function(oMode)
	local bOk, nNow = pcall(api.time.GetTotalTimeUnscaled)
	nNow = bOk and tonumber(nNow) or 0
	G.nTime = G.nTime + math.max(0, math.min(FRAME_MOST_S, nNow - (G.nClock or nNow)))
	G.nClock = nNow
	pcall(game().Tidy)
	local tJob = G.tJob
	if tJob == nil then
		return
	end
	local bRan, sError = pcall(STAGES[tJob.sStage], tJob, oMode, G.nTime - tJob.nAt >= ANSWER_S)
	if not bRan and G.tJob == tJob then
		sError = "The game's call failed: " .. tostring(sError)
		if not pcall(failed, tJob, sError) and G.tJob == tJob then
			answer(tJob, false, sError)
		end
	end
end

-- The player leaves the tab: delete a group that isn't finished
Groups.OnLeave = function()
	local tJob = G.tJob
	if tJob == nil then
		return
	end
	local o = tJob.tOwn
	if tJob.sStage == "finalize" then
		answer(tJob, false, "The Release Groups tab was closed before the game's answer", true)
		game().Forget(o)
		return
	end
	if o ~= nil then
		pcall(game().Drop, o)
	end
	answer(tJob, false, "The Release Groups tab was closed")
end

-- The server's error, from BEAST
Groups.OnServerError = function(nCode, sName)
	local tJob = G.tJob
	if tJob ~= nil and tJob.sStage == "finalize" and tJob.sError == nil then
		tJob.nErrorAt = G.nTime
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

-- RGM.Reserve: release finished groups into the open wildlife reserve.
--
-- The page sends                        and gets
--   RGM_List(1)                           RGM_Groups({ groups = { { id, species, type, animals, ok, credits } } })
--                                         or RGM_Groups({ why = "..." }). A second one follows if the
--                                         game still had to work out the rewards
--   RGM_Release("id,id,...", cutscene)    RGM_Group({ id, state, credits, why }) as each group's state
--                                         changes, then RGM_Done({ released, credits, why })
--   RGM_Stop(1)                           the run ends after the group in hand
--
-- ok       this reserve takes the group
-- credits  what the game pays, or nil if it hasn't said
-- state    "releasing", "released" or "failed"
-- why      in RGM_Done: "stopped", or "silent" (the game gave no answer). nil if the run got to its
--          end
--
-- The page's events only note what it wants. The work happens on BEAST's park tick, because a page
-- event can run in the hub's world, where the server refuses a release.
--
-- Without the cutscene a release is one call. With it, the group goes into the game's own queue,
-- and the park's HUD releases it and plays the cutscene. Either way the server's answer decides.
--
-- The cutscene ends with an autosave. The plain call doesn't, and the server has already taken the
-- group, so a game closed before the next save would lose the animals. A run therefore ends with
-- the game's own autosave.

local global   = _G
local api      = global.api
local pcall    = global.pcall
local type     = global.type
local tostring = global.tostring
local tonumber = global.tonumber
local pairs    = global.pairs
local ipairs   = global.ipairs
local string   = global.string
local table    = global.table
local math     = global.math

local Reserve = module(...)

local SILENT_S        = 10    -- without an answer for this long, look whether the group is gone
local REWARD_S        = 1     -- the reward can come just after the answer
local CUTSCENE_S      = 60    -- a cutscene takes about 15 s
local LOADING_S       = 20    -- the game can still be loading the groups when the reserve opens
local SETTLE_S        = 3     -- don't read the hub's list this soon after a release: the game may be rebuilding it
local REWARDS_S       = 20    -- just after loading, the game took 5 s to work them out
local LOOK_S          = 0.25  -- between looks at them
local PAUSE_S         = 1.5   -- between groups, if BEAST doesn't say
local FRAME_MOST_S    = 0.5   -- a longer frame counts as this much: a stall isn't silence
local RELEASE_REQUEST = 50    -- the server's number for a release, in its errors

local NEEDS = { "GetReleaseGroupUIData", "WaitingForReleaseGroupData", "RequestReleaseCommittedGroup" }

if type(global.RGMState) ~= "table" then
	global.RGMState = {}
end
local S = global.RGMState
if type(S.tReserve) ~= "table" then
	S.tReserve = { nTime = 0 }
end
local R = S.tReserve

local function log(sLevel, sText)
	pcall(function() global.require("BEAST.Log").Append(sLevel, "ReleaseGroupMaster", sText) end)
end

local function send(sEvent, t)
	if R.oView ~= nil then
		pcall(R.oView.TriggerEventAtNextAdvance, R.oView, sEvent, t)
	end
end

local function wild()
	return api.world.GetWorldAPIs().wildterritory
end

local function queue()
	return api.game.GetEnvironment():RequireInterface("Interfaces.IBackgroundWorldDataManager")
end

-- The first of the game's functions that is missing, or nil. A game update can rename one.
local function missing()
	local w = wild()
	if w == nil then
		return "wildterritory"
	end
	for _, sName in ipairs(NEEDS) do
		if type(w[sName]) ~= "function" then
			return sName
		end
	end
	return nil
end

-- What the game pays for a group, or nil: it's 0 until the game has worked it out (askRewards). One
-- value at a time: reading the whole list while the game rebuilds it can crash.
local function creditsOf(sId)
	local bOk, n = pcall(function()
		local c = "hubAnimalsData"
		c = api.ui2.GetNoCreateDataStoreContext(c)
		for _, sName in ipairs({ "releaseGroupsData", "groups", sId }) do
			if c == nil then
				return nil
			end
			c = api.ui2.GetNoCreateDataStoreContext(c, sName)
		end
		return c ~= nil and api.ui2.GetDataStoreElement(c, "creditsValue") or nil
	end)
	return bOk and type(n) == "number" and n > 0 and n or nil
end

-- The rewards depend on the reserve. The game works them out when it's told which one is loaded, and
-- does that only when its own Release Groups screen opens. So do what that screen does. It has to
-- run in the park's world: the hub's copy stands still while a park is open.
local function askRewards()
	local bOk, sError = pcall(function()
		local w = wild()
		w:SetWildAreaBackgroundWorld(queue():GetLoadedZooGuid())
		w:UpdateAvailableReleaseGroups()
	end)
	if not bOk then
		log("warn", "no rewards: " .. tostring(sError))
	end
	return bOk
end

-- A group this reserve doesn't take has none
local function rewardsKnown()
	for sId, g in pairs(wild():GetReleaseGroupUIData()) do
		if g.bCanBeReleased == true and creditsOf(sId) == nil then
			return false
		end
	end
	return true
end

local function sendList(bCredits)
	local tRows = {}
	for sId, g in pairs(wild():GetReleaseGroupUIData()) do
		tRows[#tRows + 1] = {
			id = sId,
			species = g.sSpeciesNameId,
			speciesName = g.sSpeciesLoc,
			type = g.sSocialGroupLoc,
			animals = #(g.tAnimals or {}),
			ok = g.bCanBeReleased == true,
			credits = bCredits and creditsOf(sId) or nil,
		}
	end
	table.sort(tRows, function(a, b) return a.id < b.id end)
	send("RGM_Groups", { groups = tRows })
end

-- The server's answers. The game sends them to every world, so they also come while Animal Trading &
-- Storage is open.
local function onMessages(tMessages)
	local tRun = R.tRun
	if tRun == nil or tRun.sId == nil then
		return
	end
	for _, t in ipairs(tMessages) do
		if t.sReleaseGroupGUID == tRun.sId then
			if t.sEvent == "CommittedGroupRewardCC" then
				tRun.nReward = tonumber(t.nRewardCC)
			elseif t.sEvent == "CommittedGroupReleased" then
				tRun.bReleased = t.bSuccessful ~= false
			end
		end
	end
end

local function listen()
	if R.fnMessages == nil then
		local m = api.messaging
		m.RegisterGlobalReceiver(m.MsgType_PlanetHubReleaseGroupMessage, onMessages)
		R.fnMessages = onMessages
	end
end

local function unlisten()
	if R.fnMessages ~= nil then
		local m = api.messaging
		pcall(m.UnregisterGlobalReceiver, m.MsgType_PlanetHubReleaseGroupMessage, R.fnMessages)
		R.fnMessages = nil
	end
end

local function stage(tRun, sStage)
	tRun.sStage, tRun.nAt = sStage, R.nTime
end

local function finish(sWhy)
	local tRun = R.tRun
	R.tRun = nil
	unlisten()
	log("info", "run over: " .. tRun.nReleased .. " of " .. #tRun.tIds .. " groups released, " .. tRun.nCredits .. " credits"
		.. (sWhy and (" (" .. sWhy .. ")") or ""))
	send("RGM_Done", { released = tRun.nReleased, credits = tRun.nCredits, why = sWhy })
	R.bList = true
end

-- The group in hand is done with. The cutscene still plays then, and the HUD drops a group queued
-- before it ends.
local function after(tRun)
	stage(tRun, tRun.bCutscene and "cutscene" or "pause")
end

local function released(tRun)
	tRun.nReleased = tRun.nReleased + 1
	tRun.nCredits = tRun.nCredits + (tRun.nReward or 0)
	R.nReleasedAt = R.nTime
	if not tRun.bCutscene then
		R.bSave = true
	end
	send("RGM_Group", { id = tRun.sId, state = "released", credits = tRun.nReward })
	after(tRun)
end

local function failed(tRun, sWhy)
	log("warn", (tRun.sId and "group " .. tRun.sId or "no group in hand") .. ", not released: " .. sWhy)
	if tRun.sId ~= nil then
		send("RGM_Group", { id = tRun.sId, state = "failed", why = sWhy })
	end
end

local STAGES = {}

STAGES.pick = function(tRun)
	if tRun.bStop then
		finish("stopped")
		return
	end
	tRun.sId = nil      -- the last group is done: a call that fails before the next one is nobody's
	local w = wild()
	if w:WaitingForReleaseGroupData() then
		return
	end
	listen()
	tRun.i = tRun.i + 1
	tRun.sId = tRun.tIds[tRun.i]
	if tRun.sId == nil then
		finish()
		return
	end
	local g = w:GetReleaseGroupUIData()[tRun.sId]
	if g == nil then
		failed(tRun, "No longer in storage")
		return
	end
	if g.bCanBeReleased ~= true then
		failed(tRun, "This reserve doesn't take it")
		return
	end
	tRun.nReward, tRun.bReleased, tRun.sError, tRun.bCutsceneOver = nil, nil, nil, false
	send("RGM_Group", { id = tRun.sId, state = "releasing" })
	stage(tRun, "wait")
	if tRun.bCutscene then
		queue():SetQueuedReleaseGroup(tRun.sId)
	else
		w:RequestReleaseCommittedGroup(tRun.sId)
	end
end

STAGES.wait = function(tRun)
	local nWaited = R.nTime - tRun.nAt
	if tRun.bReleased == true then
		if tRun.nReward == nil then
			tRun.nAnswered = tRun.nAnswered or R.nTime
			if R.nTime - tRun.nAnswered < REWARD_S then
				return
			end
		end
		tRun.nAnswered = nil
		released(tRun)
	elseif tRun.bReleased == false or tRun.sError ~= nil then
		failed(tRun, "The server refused it" .. (tRun.sError and (" (" .. tRun.sError .. ")") or ""))
		after(tRun)
	elseif nWaited >= SILENT_S then
		local bLoading = wild():WaitingForReleaseGroupData()
		if bLoading and nWaited < SILENT_S + LOADING_S then
			return
		end
		if not bLoading and wild():GetReleaseGroupUIData()[tRun.sId] == nil then
			released(tRun)
			return
		end
		-- Still queued: the HUD never took it, for example in the explorer mode
		if tRun.bCutscene and queue():GetQueuedReleaseGroup() == tRun.sId then
			queue():SetQueuedReleaseGroup(nil)
		end
		failed(tRun, "No answer from the game")
		finish("silent")
	end
end

STAGES.cutscene = function(tRun)
	if tRun.bCutsceneOver then
		stage(tRun, "pause")
	elseif R.nTime - tRun.nAt >= CUTSCENE_S then
		finish("silent")
	end
end

STAGES.pause = function(tRun)
	-- No need to wait before the end
	if tRun.bStop or tRun.i >= #tRun.tIds or R.nTime - tRun.nAt >= tRun.nPause then
		stage(tRun, "pick")
	end
end

local function list()
	local sMissing = missing()
	if sMissing ~= nil then
		R.bList = false
		log("error", "the game has no " .. sMissing)
		send("RGM_Groups", { why = "The game has changed: " .. sMissing .. " is missing" })
		return
	end
	R.nListAt = R.nListAt or R.nTime
	if wild():WaitingForReleaseGroupData() then
		if R.nTime - R.nListAt >= LOADING_S then
			R.bList, R.nListAt = false, nil
			send("RGM_Groups", { why = "The game hasn't loaded your release groups" })
		end
		return
	end
	R.bList, R.nListAt = false, nil
	local nSettled = R.nReleasedAt and R.nReleasedAt + SETTLE_S or 0
	local bRead = R.nTime >= nSettled
	sendList(bRead)
	R.tLook = not (bRead and rewardsKnown()) and { nNext = nSettled } or nil
end

-- Waits for the rewards, then sends the list again
local function look()
	local t = R.tLook
	if R.nTime < t.nNext then
		return
	end
	t.nNext = R.nTime + LOOK_S
	local bKnown = rewardsKnown()
	if bKnown or (t.nUntil ~= nil and R.nTime >= t.nUntil) then
		if t.nUntil ~= nil then
			log("info", string.format("rewards %s after %.2f s", bKnown and "known" or "not all known", R.nTime - t.nUntil + REWARDS_S))
		end
		R.tLook = nil
		sendList(true)
	elseif t.nUntil == nil then
		t.nUntil = R.nTime + REWARDS_S
		if not askRewards() then
			R.tLook = nil
		end
	end
end

-- As the release cutscene does it
local function save()
	if api.save.IsBusy() then
		return
	end
	R.bSave = false
	api.save.RequestAutosave(api.player.GetGameOwner(), "zooauto")
	log("info", "asked the game for its autosave")
end

-- BEAST switches the tick off after three errors, and a run with it
local function works(fn)
	local bRan, sError = pcall(fn)
	if not bRan then
		log("error", "the game's call failed: " .. tostring(sError))
	end
	return bRan
end

-- BEAST's park tick. It stands still while Animal Trading & Storage is open.
Reserve.Tick = function()
	local bOk, nNow = pcall(api.time.GetTotalTimeUnscaled)
	nNow = bOk and tonumber(nNow) or 0
	R.nTime = R.nTime + math.max(0, math.min(FRAME_MOST_S, nNow - (R.nClock or nNow)))
	R.nClock = nNow
	if R.bList and not works(list) then
		R.bList, R.nListAt, R.tLook = false, nil, nil
		send("RGM_Groups", { why = "The game didn't give your release groups" })
	end
	if R.tRun ~= nil then
		local tRun = R.tRun
		local bRan, sError = pcall(STAGES[tRun.sStage], tRun)
		if not bRan and R.tRun == tRun then
			-- Not known whether the group went, so stop here
			failed(tRun, "The game's call failed: " .. tostring(sError))
			finish("silent")
		end
	elseif R.bSave then
		if not works(save) then
			R.bSave = false
		end
	elseif R.tLook ~= nil and not works(look) then
		R.tLook = nil
	end
end

-- BEAST's world events: a run belongs to the reserve it started in. It needs no autosave then: the
-- game saves a park when the player leaves it, and the next one is another park
Reserve.OnWorld = function(sEvent)
	if sEvent == "park-close" or sEvent == "shutdown" then
		unlisten()
		R.tRun, R.bList, R.nListAt, R.tLook, R.bSave, R.nReleasedAt, R.oView = nil, false, nil, nil, false, nil, nil
	end
end

-- The server's error, from BEAST
Reserve.OnServerError = function(nCode, sName, nRequest)
	local tRun = R.tRun
	if tRun ~= nil and tRun.sStage == "wait" and tonumber(nRequest) == RELEASE_REQUEST then
		tRun.sError = (sName and (sName .. ", ") or "") .. "code " .. tostring(nCode)
	end
end

-- The release cutscene has ended, or was skipped
Reserve.OnCutsceneOver = function()
	if R.tRun ~= nil then
		R.tRun.bCutsceneOver = true
	end
end

Reserve.Release = function(sIds, bCutscene, nPause)
	if R.tRun ~= nil then
		return false
	end
	local tIds, tSeen = {}, {}
	for sId in string.gmatch(tostring(sIds or ""), "[^,]+") do
		if not tSeen[sId] then
			tSeen[sId] = true
			tIds[#tIds + 1] = sId
		end
	end
	if #tIds == 0 then
		return false
	end
	R.tRun = { tIds = tIds, i = 0, bCutscene = bCutscene == true, nPause = tonumber(nPause) or PAUSE_S, nReleased = 0, nCredits = 0 }
	stage(R.tRun, "pick")
	log("info", "run: " .. #tIds .. " groups" .. (bCutscene == true and ", with the cutscene" or ""))
	return true
end

-- fnPause gives the seconds to wait between groups (BEAST's action pause)
Reserve.Attach = function(oView, fnPause)
	R.oView = oView
	local function on(sEvent, nArgs, fn)
		oView:AddEventListener(sEvent, nArgs, function(_, ...)
			local bOk, sError = pcall(fn, ...)
			if not bOk then
				log("error", sEvent .. ": " .. tostring(sError))
			end
		end, oView)
	end
	on("RGM_List", 1, function() R.bList = true end)
	on("RGM_Release", 2, function(sIds, bCutscene) Reserve.Release(sIds, bCutscene, fnPause and fnPause()) end)
	on("RGM_Stop", 1, function()
		if R.tRun ~= nil then
			R.tRun.bStop = true
		end
	end)
end

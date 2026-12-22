-- The reserve engine on a stand-in for the game: the list, a run both ways, every way a release can
-- end, and what happens when the player leaves.
-- Run from the repo's root: lua5.3 tests/lua/test_reserve.lua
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

function module(sName)
	local t = package.loaded[sName] or {}
	package.loaded[sName] = t
	return t
end

local STEP = 0.1
local G                 -- the game
local tSent, tOn        -- what the page got, and its listeners
local Reserve

local function game(tOptions)
	G = { nClock = 100, tGroups = {}, tCredits = {}, tLog = {}, tReceivers = {}, tDue = {}, nReward = 500, nAnswer = 0.5 }
	for k, v in pairs(tOptions or {}) do
		G[k] = v
	end
	for _, s in ipairs({ "a", "b", "c" }) do
		G.tGroups[s] = { sSpeciesNameId = "Oryx", sSpeciesLoc = "[Oryx]", sSocialGroupLoc = "[Mixed]", bCanBeReleased = true, tAnimals = { {}, {} } }
	end
	tSent, tOn = {}, {}
end
local function note(s) G.tLog[#G.tLog + 1] = s end

local function message(sId, sEvent, t)
	t.sReleaseGroupGUID, t.sEvent = sId, sEvent
	for _, fn in pairs(G.tReceivers) do
		fn({ t })
	end
end

-- The game takes a release: the server answers after nAnswer seconds
local function take(sId)
	G.tDue[#G.tDue + 1] = { n = G.nClock + G.nAnswer, fn = function()
		if G.bSilent then
			return
		end
		if G.sServerError then
			Reserve.OnServerError(13, G.sServerError, 50)
			return
		end
		if G.bRefuse then
			message(sId, "CommittedGroupReleased", { bSuccessful = false })
			return
		end
		G.tGroups[sId] = nil
		if not G.bNoReward and not G.bLateReward then
			message(sId, "CommittedGroupRewardCC", { nRewardCC = G.nReward, bSuccessful = true })
		end
		message(sId, "CommittedGroupReleased", { nRewardCC = 0, bSuccessful = true })
		if G.bLateReward then
			G.tDue[#G.tDue + 1] = { n = G.nClock + 0.5, fn = function()
				message(sId, "CommittedGroupRewardCC", { nRewardCC = G.nReward, bSuccessful = true })
			end }
		end
	end }
end

local wild = {
	WaitingForReleaseGroupData = function()
		if G.bNoAnswer then error("no territories") end
		return G.bLoading == true
	end,
	GetReleaseGroupUIData = function() return G.tGroups end,
	RequestReleaseCommittedGroup = function(_, s)
		note("release " .. s)
		if G.bThrow then
			error("no mode helper")
		end
		take(s)
	end,
	SetWildAreaBackgroundWorld = function(_, s) note("reserve " .. tostring(s)) G.sReserve = s end,
	-- The game clears the list, then fills it over a few frames; without the reserve every reward is 0
	UpdateAvailableReleaseGroups = function()
		note("work out")
		G.tCredits = {}
		if G.tWorth ~= nil then
			G.tDue[#G.tDue + 1] = { n = G.nClock + 0.3, fn = function()
				for s, n in pairs(G.tWorth) do
					G.tCredits[s] = G.sReserve ~= nil and n or 0
				end
			end }
		end
	end,
}
-- Contexts are paths here
local ui2 = {
	GetNoCreateDataStoreContext = function(a, b)
		local s = b and (a .. "/" .. b) or a
		if G.bNoHubData then
			return nil
		end
		return s
	end,
	GetDataStoreElement = function(c, sKey)
		note("credits " .. c)
		return sKey == "creditsValue" and G.tCredits[string.match(c, "[^/]+$")] or nil
	end,
	GetDataStoreContextAsTable = function(c)
		if c == "hubAnimalsData/wildAreas" then
			note("areas")
			return G.tAreas
		end
		local s = string.match(c, "^hubAnimalsData/releaseGroupsData/groups/(%w+)/suitability$")
		check(s ~= nil, "only small lists are read whole: " .. c)
		if G.tSuits == nil then
			return nil
		end
		note("suits " .. s)
		return { suitableWildAreas = G.tSuits[s] }
	end,
}
local manager = {
	SetQueuedReleaseGroup = function(_, s) note("queue " .. tostring(s)) G.sQueued = s end,
	GetQueuedReleaseGroup = function() return G.sQueued end,
	GetLoadedZooGuid = function() return "zoo-1" end,
}
api = {
	world = { GetWorldAPIs = function() return { wildterritory = wild } end },
	time = { GetTotalTimeUnscaled = function() return G.nClock end },
	game = { GetEnvironment = function() return { RequireInterface = function(_, s) return s == "Interfaces.IBackgroundWorldDataManager" and manager or nil end } end },
	player = { GetGameOwner = function() return "owner" end },
	save = { IsBusy = function() if G.bNoSaves then error("no saves") end return G.bSaving == true end, RequestAutosave = function(p, s) note("autosave " .. p .. " " .. s) end },
	ui2 = ui2,
	messaging = {
		MsgType_PlanetHubReleaseGroupMessage = 7,
		RegisterGlobalReceiver = function(n, fn) G.tReceivers[#G.tReceivers + 1] = fn note("listen " .. n) end,
		UnregisterGlobalReceiver = function(n, fn)
			for i = #G.tReceivers, 1, -1 do
				if G.tReceivers[i] == fn then table.remove(G.tReceivers, i) end
			end
			note("unlisten " .. n)
		end,
	},
}

local oView = {
	AddEventListener = function(_, sEvent, _, fn, oSelf) tOn[sEvent] = function(...) fn(oSelf, ...) end end,
	TriggerEventAtNextAdvance = function(_, sEvent, t) tSent[#tSent + 1] = { sEvent, t } end,
}

-- A new game with the page open. nPause: BEAST's action pause
local function open(tOptions, nPause)
	RGMState = nil
	package.loaded["RGM.Reserve"] = nil
	assert(loadfile("pack/ReleaseGroupMaster/Main/rgm.game.lua"))("RGM.Game")
	assert(loadfile("pack/ReleaseGroupMaster/Main/rgm.reserve.lua"))("RGM.Reserve")
	Reserve = package.loaded["RGM.Reserve"]
	game(tOptions)
	Reserve.Attach(oView, function() return nPause or 1 end)
end

-- The HUD: it takes the queued group, unless a cutscene plays (then it drops it)
local function hud()
	if G.sQueued ~= nil and not G.bExplorer then
		local s = G.sQueued
		G.sQueued = nil
		if G.nCutsceneEnd ~= nil then
			note("dropped " .. s)
			return
		end
		note("cutscene " .. s)
		G.nCutsceneEnd = G.nClock + (G.nCutscene or 15)
		take(s)
	end
	if G.nCutsceneEnd ~= nil and G.nClock >= G.nCutsceneEnd then
		G.nCutsceneEnd = nil
		note("cutscene over")
		Reserve.OnCutsceneOver()
	end
end

local function run(nSeconds, fn, bNoTick)
	for i = 1, math.floor(nSeconds / STEP + 0.5) do
		G.nClock = G.nClock + STEP
		if fn then
			fn(i * STEP)
		end
		for j = #G.tDue, 1, -1 do
			if G.nClock >= G.tDue[j].n then
				table.remove(G.tDue, j).fn()
			end
		end
		hud()
		if not bNoTick then
			Reserve.Tick()
		end
	end
end

local function logged(sPattern)
	local n = 0
	for _, s in ipairs(G.tLog) do
		if string.find(s, sPattern) then n = n + 1 end
	end
	return n
end

-- What the page got of a kind, as text
local function got(sEvent)
	local t = {}
	for _, e in ipairs(tSent) do
		if e[1] == sEvent then
			local v = e[2]
			if sEvent == "RGM_Group" then
				t[#t + 1] = v.id .. " " .. v.state .. (v.credits and (" " .. v.credits) or "") .. (v.why and (": " .. v.why) or "")
			elseif sEvent == "RGM_Done" then
				t[#t + 1] = v.released .. " " .. v.credits .. (v.why and (" " .. v.why) or "")
			else
				t[#t + 1] = v.why or ("list of " .. #v.groups)
			end
		end
	end
	return table.concat(t, ", ")
end
local function is(sGot, sWant, sWhat)
	check(sGot == sWant, sWhat .. "\n     got  " .. sGot .. "\n     want " .. sWant)
end

-- The list
open({ tCredits = { a = 1067 } })
G.tGroups.b.bCanBeReleased = false
tOn.RGM_List(1)
check(#tSent == 0, "the page's event does no work by itself")
run(0.2)
is(got("RGM_Groups"), "list of 3", "the list comes once")
local t = tSent[1][2].groups
check(t[1].id == "a" and t[1].species == "Oryx" and t[1].speciesName == "[Oryx]" and t[1].type == "[Mixed]" and t[1].animals == 2, "a row's species, type and animals")
check(t[1].ok == true and t[2].ok == false, "a row says whether this reserve takes the group")
check(t[1].credits == 1067 and t[2].credits == nil, "a row's reward, or none when the game hasn't said")
open({ bNoHubData = true })
tOn.RGM_List(1)
run(0.2)
check(tSent[1][2].groups[1].credits == nil, "no reward without the hub's data")

-- The rewards: the game works them out only when asked
local function calls()
	local t = {}
	for _, s in ipairs(G.tLog) do
		if not string.find(s, "^credits") then t[#t + 1] = s end
	end
	return table.concat(t, ", ")
end
open({ tCredits = { a = 0, b = 0, c = 0 }, tWorth = { a = 535, b = 345, c = 46 } })
tOn.RGM_List(1)
run(0.1)
is(got("RGM_Groups"), "list of 3", "the list doesn't wait for the rewards")
check(tSent[1][2].groups[1].credits == nil, "a reward of 0 isn't known yet")
is(calls(), "reserve zoo-1, work out", "the game is told the reserve, then asked")
run(2)
is(got("RGM_Groups"), "list of 3, list of 3", "the list comes again with the rewards, once")
t = tSent[2][2].groups
check(t[1].credits == 535 and t[2].credits == 345 and t[3].credits == 46, "every reward in the second list")
run(10)
is(calls(), "reserve zoo-1, work out", "asked once")
tOn.RGM_List(1)
run(1)
check(got("RGM_Groups") == "list of 3, list of 3, list of 3" and tSent[3][2].groups[1].credits == 535, "known rewards come with the list")
is(calls(), "reserve zoo-1, work out", "and aren't asked for again")
open({ tCredits = { a = 9 }, tWorth = { a = 9 } })
tOn.RGM_List(1)
run(15)
is(got("RGM_Groups"), "list of 3", "a slow game gets its time")
run(10)
check(got("RGM_Groups") == "list of 3, list of 3" and tSent[2][2].groups[1].credits == 9 and tSent[2][2].groups[2].credits == nil, "the rewards there are, if some never come")
is(calls(), "reserve zoo-1, work out", "no second try for those")
open({ tCredits = { a = 0 }, tWorth = { a = 9 } })
G.tGroups.b.bCanBeReleased, G.tGroups.c.bCanBeReleased = false, false
tOn.RGM_List(1)
run(2)
is(got("RGM_Groups"), "list of 3, list of 3", "groups the reserve doesn't take have no reward to wait for")
local fnWork = wild.UpdateAvailableReleaseGroups
wild.UpdateAvailableReleaseGroups = nil
open()
tOn.RGM_List(1)
run(25)
is(got("RGM_Groups"), "list of 3", "a game without the call: the list, without rewards")
wild.UpdateAvailableReleaseGroups = fnWork
open({ tCredits = { a = 0 }, tWorth = { a = 1, b = 2, c = 3 } })
tOn.RGM_List(1)
run(0.1)
Reserve.OnWorld("park-close")
Reserve.Attach(oView)
run(25)
is(got("RGM_Groups"), "list of 3", "no second list once the reserve is left, nor in the next park")
open({ bLoading = true })
tOn.RGM_List(1)
run(5)
is(got("RGM_Groups"), "", "nothing while the game loads its groups")
G.bLoading = false
run(0.2)
is(got("RGM_Groups"), "list of 3", "the list once they are loaded")
open({ bLoading = true })
tOn.RGM_List(1)
run(25)
is(got("RGM_Groups"), "The game hasn't loaded your release groups", "loading that never ends is told once")
open()
G.tGroups = {}
tOn.RGM_List(1)
run(0.2)
is(got("RGM_Groups"), "list of 0", "an empty list")
open()
local fnRelease = wild.RequestReleaseCommittedGroup
wild.RequestReleaseCommittedGroup = nil
tOn.RGM_List(1)
run(0.2)
is(got("RGM_Groups"), "The game has changed: RequestReleaseCommittedGroup is missing", "a call the game no longer has")
wild.RequestReleaseCommittedGroup = fnRelease

-- A run without the cutscene
open()
tOn.RGM_Release("a,b,a", false)
check(#G.tLog == 0, "a release doesn't start in the page's event")
run(4)
is(got("RGM_Group"), "a releasing, a released 500, b releasing, b released 500", "two groups, one after the other, a double one once")
is(got("RGM_Done"), "2 1000", "the run's end with its count and credits")
is(table.concat(G.tLog, ", "), "listen 7, release a, release b, unlisten 7, autosave owner zooauto", "the game's calls in order")
is(got("RGM_Groups"), "list of 1", "a new list after the run")
check(tSent[#tSent][2].groups[1].credits == nil and logged("^credits") == 0, "the hub's list isn't read just after a release")
run(4)
check(logged("^credits") > 0, "it is read again later")
is(calls(), "listen 7, release a, release b, unlisten 7, autosave owner zooauto, reserve zoo-1, work out", "and the game asked for what is missing")

-- The pause between groups, and one group at a time
open(nil, 3)
local nFirst, nSecond
tOn.RGM_Release("a,b", false)
run(8, function(n)
	nFirst = nFirst or (logged("^release a") == 1 and n or nil)
	nSecond = nSecond or (logged("^release b") == 1 and n or nil)
end)
check(nSecond - nFirst >= 3.4 and nSecond - nFirst <= 3.8, "BEAST's pause after the answer: " .. (nSecond - nFirst))
open()
tOn.RGM_Release("a", false)
run(0.2)
check(Reserve.Release("b", false) == false, "a second run is refused while one is in hand")
run(5)
is(got("RGM_Done"), "1 500", "and the first one goes on")
check(Reserve.Release("", false) == false and Reserve.Release(nil, false) == false, "a run of nothing is refused")

-- Rows that can't go
open()
G.tGroups.a.bCanBeReleased = false
tOn.RGM_Release("a,x,b", false)
run(5)
is(got("RGM_Group"), "a failed: Not for this reserve, x failed: No longer in storage, b releasing, b released 500", "a group not taken, one gone, and the run goes on")
check(logged("^release") == 1, "neither was asked of the game")
open()
tOn.RGM_Release("a,b", false)
run(5, function() if G.tGroups.a == nil and G.tGroups.b then G.tGroups.b.bCanBeReleased = false end end)
is(got("RGM_Group"), "a releasing, a released 500, b failed: Not for this reserve", "each group is looked at again just before it goes")

-- The server says no
open({ bRefuse = true })
tOn.RGM_Release("a,b", false)
run(6)
is(got("RGM_Group"), "a releasing, a failed: The server refused it, b releasing, b failed: The server refused it", "refused by its message")
is(got("RGM_Done"), "0 0", "nothing released")
check(logged("autosave") == 0, "no autosave when nothing was released")
open({ sServerError = "NotAllowed" })
tOn.RGM_Release("a", false)
run(3)
is(got("RGM_Group"), "a releasing, a failed: The server refused it (NotAllowed, code 13)", "refused by a server error")
open({ nAnswer = 2 })
tOn.RGM_Release("a", false)
run(1)
Reserve.OnServerError(5, "Other", 12)
run(4)
is(got("RGM_Group"), "a releasing, a released 500", "another request's error isn't this group's")
open({ nAnswer = 2 })
tOn.RGM_Release("a", false)
run(1)
message("other", "CommittedGroupReleased", { bSuccessful = false })
message("other", "CommittedGroupRewardCC", { nRewardCC = 9 })
run(4)
is(got("RGM_Group"), "a releasing, a released 500", "nor is another group's answer")

-- The reward comes late, or never
open({ bLateReward = true })
tOn.RGM_Release("a", false)
run(3)
is(got("RGM_Group"), "a releasing, a released 500", "a reward just after the answer counts")
open({ bNoReward = true })
tOn.RGM_Release("a", false)
run(4)
is(got("RGM_Group"), "a releasing, a released", "a release with no reward told")
is(got("RGM_Done"), "1 0", "counts, with no credits")

-- No answer
open({ bSilent = true })
tOn.RGM_Release("a,b", false)
run(9)
is(got("RGM_Group"), "a releasing", "silence is waited out")
run(3)
is(got("RGM_Group"), "a releasing, a failed: No answer from the game", "then the group, still there, wasn't released")
is(got("RGM_Done"), "0 0 silent", "and the run stops")
check(#G.tReceivers == 0, "no listener left")
open({ bSilent = true })
tOn.RGM_Release("a,b", false)
run(5, function(n) if n > 1 then G.tGroups.a = nil end end)
G.bSilent = false
run(12)
is(got("RGM_Group"), "a releasing, a released, b releasing, b released 500", "a group that is gone was released")
check(logged("autosave") == 1, "and is saved")
open({ bThrow = true })
tOn.RGM_Release("a,b", false)
run(3)
check(string.find(got("RGM_Group"), "^a releasing, a failed: The game's call failed: .*no mode helper") ~= nil, "a call that throws: " .. got("RGM_Group"))
is(got("RGM_Done"), "0 0 silent", "stops the run")
open({ bNoAnswer = true })
tOn.RGM_Release("a,b", false)
run(3)
is(got("RGM_Group") .. "|" .. got("RGM_Done"), "|0 0 silent", "a call that throws before the first group: no row, and the run ends")
check(#G.tReceivers == 0, "with no listener left")
open(nil, 2)
tOn.RGM_Release("a,b", false)
run(6, function(n) G.bNoAnswer = n > 1.5 end)
is(got("RGM_Group") .. "|" .. got("RGM_Done"), "a releasing, a released 500|1 500 silent", "before the second: the first one stays released")
is(got("RGM_Groups"), "The game didn't give your release groups", "and the list says so")
G.bNoAnswer = false
tOn.RGM_List(1)
run(1)
check(string.find(got("RGM_Groups"), "list of 2$") ~= nil, "until the game answers again")
open({ bNoSaves = true })
tOn.RGM_Release("a", false)
run(5)
check(got("RGM_Done") == "1 500" and logged("autosave") == 0, "an autosave that throws ends nothing else")
open({ bSilent = true })
tOn.RGM_Release("a,b", false)
run(29, function(n) G.bLoading = n > 1 end)
is(got("RGM_Done"), "", "silence while the game loads its groups is waited out longer")
run(3)
is(got("RGM_Group") .. "|" .. got("RGM_Done"), "a releasing, a failed: No answer from the game|0 0 silent", "but not for ever")
open({ nAnswer = 62 })
tOn.RGM_Release("a", false)
run(0.2)
G.nClock = G.nClock + 60
run(1)
is(got("RGM_Group"), "a releasing", "one long frame isn't silence")
run(3)
is(got("RGM_Group"), "a releasing, a released 500", "and the answer after it counts")

-- Stop
open()
tOn.RGM_Release("a,b", false)
tOn.RGM_Stop(1)
run(2)
is(got("RGM_Group") .. "|" .. got("RGM_Done"), "|0 0 stopped", "Stop before the first group")
open()
tOn.RGM_Release("a,b,c", false)
run(4, function(n) if n > 0.2 and n < 0.35 then tOn.RGM_Stop(1) end end)
is(got("RGM_Group"), "a releasing, a released 500", "Stop during a release: that group ends first")
is(got("RGM_Done"), "1 500 stopped", "and the run says so")
check(logged("autosave") == 1, "a stopped run is saved too")
open(nil, 5)
tOn.RGM_Release("a,b", false)
run(1.5)
tOn.RGM_Stop(1)
run(0.3)
is(got("RGM_Done"), "1 500 stopped", "Stop in the pause ends at once")
tOn.RGM_Stop(1)
run(1)
check(Reserve.Release("b", false), "Stop with no run leaves the next one alone")
run(3)
is(got("RGM_Done"), "1 500 stopped, 1 500", "it runs")

-- The autosave waits for one in progress
open({ bSaving = true })
tOn.RGM_Release("a", false)
run(5)
check(logged("autosave") == 0, "a save in progress is waited for")
G.bSaving = false
run(1)
check(logged("autosave") == 1, "then one autosave")

-- With the cutscene
open()
tOn.RGM_Release("a,b", true)
run(40)
is(got("RGM_Group"), "a releasing, a released 500, b releasing, b released 500", "two groups with the cutscene")
is((string.gsub(table.concat(G.tLog, ", "), ", credits.*", "")), "listen 7, queue a, cutscene a, cutscene over, queue b, cutscene b, cutscene over, unlisten 7", "each queued after the last cutscene")
check(logged("autosave") == 0, "no autosave of RGM's own: the cutscene saves")
open({ nCutscene = 0.3 })
tOn.RGM_Release("a,b", true)
run(8)
is(got("RGM_Done"), "2 1000", "a cutscene skipped before the server's answer")
open({ bRefuse = true, nCutscene = 1 })
tOn.RGM_Release("a,b", true)
run(8)
is(got("RGM_Done"), "0 0", "a refusal with the cutscene: the run goes on after it")
check(logged("^dropped") == 0, "and drops nothing")
open({ bExplorer = true })
tOn.RGM_Release("a,b", true)
run(12)
is(got("RGM_Group"), "a releasing, a failed: No answer from the game", "a queue the HUD doesn't empty")
check(G.sQueued == nil and logged("^queue nil") == 1, "is emptied again, so nothing goes later")
open({ nCutscene = 1000 })
tOn.RGM_Release("a,b", true)
run(70)
is(got("RGM_Done"), "1 500 silent", "a cutscene that never ends stops the run")

-- Animal Trading & Storage: the tick stands still, the answer still comes
open()
tOn.RGM_Release("a,b", false)
run(0.2)
run(30, nil, true)
run(5)
is(got("RGM_Group"), "a releasing, a released 500, b releasing, b released 500", "the run goes on after a visit to the hub")

-- The reserves that suit each group, by the game's names
local AREAS = { a1 = { wildAreaUID = 0, wildAreaName = "[Highlands]" }, a2 = { wildAreaUID = 1, wildAreaName = "[Rift]" }, a3 = { wildAreaUID = 5, wildAreaName = "[Tanzania]" } }
local function suits(n)
	local t = {}
	for _, g in ipairs(tSent[n or #tSent][2].groups) do
		t[#t + 1] = g.id .. "=" .. (g.reserves and table.concat(g.reserves, "+") or "?")
	end
	return table.concat(t, " ")
end
local ALL = { a = 1, b = 1, c = 1 }
open({ tCredits = ALL, tAreas = AREAS, tSuits = { a = { 1, 5 }, b = {}, c = { 0 } } })
G.tGroups.b.sSpeciesNameId, G.tGroups.c.sSpeciesNameId = "Penguin", "Deer"
G.tGroups.c.bCanBeReleased = false
tOn.RGM_List(1)
run(0.2)
is(suits(), "a=[Rift]+[Tanzania] b= c=[Highlands]", "also for a group this reserve doesn't take, and one no reserve does")
tOn.RGM_List(1)
run(0.2)
check(#tSent == 2 and suits() == suits(1) and logged("^suits") == 3, "each species is read once")
local SAME = { a = { 1 }, b = { 1 }, c = { 1 } }
open({ tCredits = ALL, tAreas = AREAS, tSuits = SAME })
tOn.RGM_List(1)
run(0.2)
is(suits() .. " " .. logged("^suits"), "a=[Rift] b=[Rift] c=[Rift] 1", "groups of one species suit the same reserves")
G.tGroups.b.sSpeciesNameId = "Deer"
tOn.RGM_List(1)
run(0.2)
check(logged("^suits") == 2 and logged("^areas") == 1, "the reserves' names are read once")
open({ tCredits = ALL, tSuits = SAME })
tOn.RGM_List(1)
run(0.2)
is(suits(), "a=? b=? c=?", "without the game's names they aren't known")
G.tAreas = AREAS
tOn.RGM_List(1)
run(0.2)
is(suits(), "a=[Rift] b=[Rift] c=[Rift]", "and are once it has them")
open({ tCredits = ALL, tAreas = AREAS })
tOn.RGM_List(1)
run(0.2)
is(suits(), "a=? b=? c=?", "nor without the group's own")
open({ tCredits = ALL, tAreas = AREAS, tSuits = { a = { 1, 9 }, b = { 9 }, c = { 1 } } })
G.tGroups.b.sSpeciesNameId, G.tGroups.c.sSpeciesNameId = "Penguin", "Deer"
tOn.RGM_List(1)
run(0.2)
is(suits(), "a=? b=? c=[Rift]", "a reserve without a name isn't left out in silence")
-- Not while the game rebuilds its list
open({ tCredits = ALL, tAreas = AREAS, tSuits = SAME }, 0)
tOn.RGM_Release("a", false)
run(1)
check(logged("^release") == 1 and logged("^suits") == 0, "nothing is read just after a release")

-- The reserve closes
open()
tOn.RGM_Release("a,b", false)
run(0.2)
Reserve.OnWorld("park-close")
check(#G.tReceivers == 0, "no listener left when the reserve closes")
local nSent = #tSent
run(3)
check(#tSent == nSent and logged("^release") == 1 and logged("autosave") == 0, "nothing more is asked or told")
Reserve.OnWorld("hub-open")
Reserve.Attach(oView, function() return 1 end)
tOn.RGM_Release("c", false)
run(3)
is(got("RGM_Done"), "1 500", "the next reserve starts clean")
open(nil, 5)
tOn.RGM_Release("a,b", false)
run(1.5)
is(got("RGM_Group"), "a releasing, a released 500", "one group is out")
Reserve.OnWorld("park-close")
Reserve.OnWorld("hub-open")
Reserve.Attach(oView, function() return 1 end)
run(3)
check(logged("autosave") == 0, "the game saved the reserve as it closed: no autosave of the next one")

print(nPassed .. " passed, " .. nFailed .. " failed")
os.exit(nFailed == 0 and 0 or 1)

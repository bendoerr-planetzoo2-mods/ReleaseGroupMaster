-- Making release groups on a stand-in for the game's Release Groups tab: a group made, and every way
-- it can fail, always with one answer and no unfinished group left behind.
-- Run from the repo's root: lua5.3 tests/lua/test_groups.lua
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
	check(sGot == sWant, sWhat .. "\n     got  " .. tostring(sGot) .. "\n     want " .. sWant)
end

function module(sName)
	local t = package.loaded[sName] or {}
	package.loaded[sName] = t
	return t
end

local STEP = 0.05
local G, tSent, fnMake, Groups
local function note(s) G.tLog[#G.tLog + 1] = s end
local function soon(n, fn) G.tDue[#G.tDue + 1] = { n = G.nClock + n, fn = fn } end
local function message(sEvent, sId)
	G.bTelling = true
	for _, fn in ipairs(G.tReceivers) do
		fn({ { sEvent = sEvent, sReleaseGroupGUID = sId } })
	end
	G.bTelling = false
end

-- The tab. The player can select another group at any time
local mode = {
	SelectReleaseGroup = function(_, s)
		note(s == G.sSelected and "WINDOW OPENED" or "select " .. s)
		G.sSelected = s
	end,
}
-- The calls below the tab's functions: each works on the group it is given. A group is complete with two
-- animals
local wild = {
	GetSelectedHUBReleaseGroup = function() return G.sSelected end,
	IsPendingReleaseGroup = function(_, s) return G.tPending[s] ~= nil end,
	CreateNewPendingReleaseGroup = function(_, s, n)
		note("create " .. s .. " " .. n .. " " .. math.type(n))
		if not G.bFull then
			soon(G.nCreate or G.nAnswer, function()
				G.nMade = G.nMade + 1
				G.tPending["G#" .. G.nMade] = {}
				message("PendingGroupCreated", "G#" .. G.nMade)
			end)
		end
	end,
	StartEditingPendingReleaseGroup = function(_, s) note("edit " .. s) G.tEdits[s] = {} end,
	ChangePendingReleaseGroupAnimalSelection = function(_, s, sAnimal)
		note("animal " .. s .. " " .. sAnimal)
		G.tTimes[#G.tTimes + 1] = G.nClock
		if G.sThrow == sAnimal then
			error("no such animal")
		end
		table.insert(G.tEdits[s], sAnimal)
	end,
	SaveChangesToPendingReleaseGroup = function(_, s)
		note("save " .. s)
		soon(G.nAnswer, function() G.tPending[s] = G.tEdits[s] message("PendingGroupUpdated", s) end)
	end,
	UpdatePendingGroupCommitModalContext = function(_, s) note("open " .. s) end,
	CommitPendingReleaseGroup = function(_, s)
		note("finalize " .. s)
		soon(G.nCommit or G.nAnswer, function()
			if G.bSilent then
				return
			end
			if G.nError then
				Groups.OnServerError(G.nError, G.sError, 49)
				return
			end
			G.tPending[s] = nil
			-- As the game does it: with the finished group's new ID, not with s
			message("PendingGroupCommitted", "guid-1")
		end)
	end,
	DeletePendingReleaseGroup = function(_, s)
		note("delete " .. s)
		if not G.bNoDelete then
			soon(G.nAnswer, function() G.tPending[s] = nil message("PendingGroupDeleted", s) end)
		end
	end,
}
api = {
	world = { GetWorldAPIs = function() return { wildterritory = wild } end },
	time = { GetTotalTimeUnscaled = function() return G.nClock end },
	ui2 = {
		GetNoCreateDataStoreContext = function(a, b) return b and (a .. "/" .. b) or a end,
		GetDataStoreElement = function(c, sKey)
			if c == "hubAnimalsData/releaseGroupsData/selectedGroup" and sKey == "disableCommitGroup" then
				return #(G.tPending[G.sSelected] or {}) ~= 2
			end
			return nil
		end,
	},
	messaging = {
		MsgType_PlanetHubReleaseGroupMessage = 7,
		RegisterGlobalReceiver = function(_, fn) G.tReceivers[#G.tReceivers + 1] = fn end,
		UnregisterGlobalReceiver = function(_, fn)
			check(not G.bTelling, "the listener isn't taken off while the game hands out messages")
			for i = #G.tReceivers, 1, -1 do
				if G.tReceivers[i] == fn then table.remove(G.tReceivers, i) end
			end
		end,
	},
}
local oView = {
	AddEventListener = function(_, sEvent, nArgs, fn, oSelf)
		check(sEvent == "RGM_Make" and nArgs == 4, "listens for RGM_Make")
		fnMake = function(...) fn(oSelf, ...) end
	end,
	TriggerEventAtNextAdvance = function(_, sEvent, t) tSent[#tSent + 1] = sEvent .. " " .. tostring(t.key) .. " " .. (t.ok and "ok" or t.unsure and "unsure" or "failed") .. (t.id and (" " .. t.id) or "") .. (t.why and (": " .. t.why) or "") end,
}

local function open(t)
	RGMState = nil
	G = { nClock = 50, nMade = 171, nAnswer = 0.3, tPending = {}, tEdits = {}, tLog = {}, tTimes = {}, tReceivers = {}, tDue = {} }
	for k, v in pairs(t or {}) do G[k] = v end
	tSent = {}
	assert(loadfile("pack/ReleaseGroupMaster/Main/rgm.game.lua"))("RGM.Game")
	assert(loadfile("pack/ReleaseGroupMaster/Main/rgm.groups.lua"))("RGM.Groups")
	Groups = package.loaded["RGM.Groups"]
	Groups.Attach(oView)
end
local function run(nSeconds)
	for _ = 1, math.floor(nSeconds / STEP + 0.5) do
		G.nClock = G.nClock + STEP
		local j = 1
		while G.tDue[j] do
			if G.nClock >= G.tDue[j].n then table.remove(G.tDue, j).fn() else j = j + 1 end
		end
		Groups.Tick(mode)
	end
end
local function left() local n = 0 for _ in pairs(G.tPending) do n = n + 1 end return n end
local function ended(sWant, sWhat, nLeft)
	is(table.concat(tSent, ", "), sWant, sWhat)
	check(#G.tReceivers == 0, sWhat .. ": no listener left")
	check(left() == (nLeft or 0), sWhat .. ": unfinished groups left: " .. left())
	check(string.find(table.concat(G.tLog, ", "), "WINDOW", 1, true) == nil, sWhat .. ": the game's window stays shut")
end

-- A group made
open()
fnMake("k1", "Oryx", 3, "a,b,a")
check(#G.tLog == 0, "the page's event does no work by itself")
run(6)
is(table.concat(G.tLog, ", "), "create Oryx 3 integer, select G#172, edit G#172, animal G#172 a, animal G#172 b, save G#172, open G#172, finalize G#172", "the tab's own steps, in order, all for its own group")
ended("RGM_Made k1 ok guid-1", "a group made")
fnMake("k2", "Oryx", 3.0, "c,d")
run(6)
ended("RGM_Made k1 ok guid-1, RGM_Made k2 ok guid-1", "and the next")
check(select(2, string.gsub(table.concat(G.tLog, ", "), "create Oryx 3 integer", "")) == 2, "the group type is a whole number, as the game wants it")
for i = 2, 4, 2 do
	check(G.tTimes[i] - G.tTimes[i - 1] >= 0.19, "a moment between animals: " .. (G.tTimes[i] - G.tTimes[i - 1]))
end

-- The pace, and a slow game
open({ nAnswer = 3 })
fnMake("k", "Oryx", 3, "a,b")
run(23)
ended("RGM_Made k ok guid-1", "a slow game")

-- What can go wrong
open({ bFull = true })
fnMake("k", "Oryx", 3, "a,b")
run(13)
ended("RGM_Made k failed: The game made no group", "no slot free")
open()
fnMake("k", "Oryx", 3, "a,b,c")
run(15)
ended("RGM_Made k failed: The game says a limit isn't met", "a limit not met")
check(string.find(table.concat(G.tLog, ", "), "finalize", 1, true) == nil, "it is never finalized")
open({ nError = 5 })
fnMake("k", "Oryx", 3, "a,b")
run(6)
ended("RGM_Made k failed: An animal is listed on the Market", "a listed animal")
open({ nError = 13, sError = "NotAllowed" })
fnMake("k", "Oryx", 3, "a,b")
run(6)
ended("RGM_Made k failed: The server refused it (NotAllowed, code 13)", "refused by the server")
open({ sThrow = "b" })
fnMake("k", "Oryx", 3, "a,b")
run(6)
check(string.find(tSent[1], "^RGM_Made k failed: The game's call failed: .*no such animal") ~= nil and #tSent == 1 and left() == 0, "a call that throws: " .. tostring(tSent[1]))
open({ bSilent = true })
fnMake("k", "Oryx", 3, "a,b")
run(20)
ended("RGM_Made k unsure: No answer from the game", "silence after finalizing: it isn't deleted, the server may still make it", 1)
open({ nError = 5, bNoDelete = true })
fnMake("k", "Oryx", 3, "a,b")
run(20)
ended("RGM_Made k failed: An animal is listed on the Market. Its empty group is still on the Release Groups tab", "a group that can't be deleted", 1)
open()
local fnSave = wild.SaveChangesToPendingReleaseGroup
wild.SaveChangesToPendingReleaseGroup = nil
fnMake("k", "Oryx", 3, "a,b")
run(2)
wild.SaveChangesToPendingReleaseGroup = fnSave
ended("RGM_Made k failed: The game has changed: SaveChangesToPendingReleaseGroup is missing", "a function the game no longer has")
check(#G.tLog == 0, "nothing is begun then")

-- An error of the server at another time isn't this group's
open()
fnMake("k", "Oryx", 3, "a,b")
run(0.5)
Groups.OnServerError(5, nil, 49)
run(6)
ended("RGM_Made k ok guid-1", "an earlier error")

-- Asked twice, or for nothing
open()
fnMake("k1", "Oryx", 3, "a,b")
fnMake("k2", "Oryx", 3, "c,d")
fnMake("k3", "Oryx", "x", "c")
is(table.concat(tSent, ", "), "RGM_Made k2 failed: Another group is being made, RGM_Made k3 failed: Another group is being made", "one at a time")
run(6)
is(tSent[3], "RGM_Made k1 ok guid-1", "the first goes on")
fnMake("k4", "Oryx", 3, "")
fnMake("k5", "Oryx", nil, "c")
is(tSent[4] .. ", " .. tSent[5], "RGM_Made k4 failed: Nothing to make, RGM_Made k5 failed: Nothing to make", "nothing to make")

-- The player leaves the tab
open()
fnMake("k", "Oryx", 3, "a,b")
run(0.8)
check(left() == 1, "a group is under way")
Groups.OnLeave(mode)
run(1)
ended("RGM_Made k failed: The Release Groups tab was closed", "left while filling")
open()
fnMake("k", "Oryx", 3, "a,b")
run(0.1)
Groups.OnLeave(mode)
is(tSent[1], "RGM_Made k failed: The Release Groups tab was closed", "left before the group was there")
run(1)
ended("RGM_Made k failed: The Release Groups tab was closed", "the group that came after that")
Groups.OnLeave(mode)
check(#tSent == 1, "leaving with nothing under way says nothing")
open({ bSilent = true })
fnMake("k", "Oryx", 3, "a,b")
run(3)
Groups.OnLeave(mode)
check(string.find(table.concat(G.tLog, ", "), "delete", 1, true) == nil, "one the server is finishing isn't deleted")
ended("RGM_Made k unsure: The Release Groups tab was closed before the game's answer", "left while finalizing", 1)

-- The player's own unfinished group P stays theirs, whatever they click and whenever
local function log() return table.concat(G.tLog, ", ") end
local function theirs(sWhat)
	check(G.tPending.P ~= nil and #G.tPending.P == 1 and string.find(log() .. ",", " P[ ,]") == nil, sWhat .. ": the player's group is untouched: " .. log())
	G.tPending.P = nil
end
local function withTheirs(t)
	open(t)
	G.tPending.P, G.sSelected = { "mine" }, "P"
end
for i = 1, 40 do
	withTheirs({ nCommit = 1 })
	fnMake("k", "Oryx", 3, "a,b")
	run(i * STEP)
	local bFinalizing = string.find(log(), "finalize", 1, true) ~= nil
	G.sSelected = "P"
	run(6)
	theirs("P clicked after " .. i * STEP .. " s")
	if bFinalizing then
		ended("RGM_Made k ok guid-1", "once finalized the click changes nothing")
	elseif tSent[1] ~= "RGM_Made k ok guid-1" then
		ended("RGM_Made k failed: Another group was selected", "a click before that ends it")
	else
		check(left() == 0, "clicked before the group was there: it is selected then, and made")
	end
	withTheirs({ nCommit = 1 })
	fnMake("k", "Oryx", 3, "a,b")
	run(i * STEP)
	G.sSelected = "P"
	Groups.OnLeave(mode)
	run(3)
	theirs("P clicked and the tab closed after " .. i * STEP .. " s")
	check(#tSent == 1 and left() == 0 and #G.tReceivers == 0, "and nothing of RGM's is left: " .. log())
end
withTheirs()
local fnSelect = mode.SelectReleaseGroup
mode.SelectReleaseGroup = function() error("no such group") end
fnMake("k", "Oryx", 3, "a,b")
run(3)
mode.SelectReleaseGroup = fnSelect
theirs("a select that throws")
check(string.find(tSent[1], "no such group", 1, true) ~= nil and left() == 0, "and RGM's group goes: " .. log())

-- A server error while the group is being finalized
open({ nCommit = 1.5 })
fnMake("k", "Oryx", 3, "a,b")
run(1.6)
check(string.find(log(), "finalize", 1, true) ~= nil, "finalizing")
Groups.OnServerError(13, "NotAllowed", 99)
run(5)
ended("RGM_Made k ok guid-1", "another request's error: the group is finished after all")

open({ bSilent = true })
fnMake("k", "Oryx", 3, "a,b")
run(1.6)
Groups.OnServerError(5, nil, 49)
G.tPending["G#172"] = nil
run(5)
ended("RGM_Made k failed: An animal is listed on the Market", "refused, and the group is gone already")
check(string.find(log(), "delete", 1, true) == nil, "nothing to delete then")

-- A group that comes after RGM has given up
open({ nCreate = 11 })
fnMake("k", "Oryx", 3, "a,b")
run(14)
ended("RGM_Made k failed: The game made no group", "a group made too late is deleted")
open({ bFull = true })
fnMake("k", "Oryx", 3, "a,b")
run(13)
G.tPending.P = { "mine" }
message("PendingGroupCreated", "P")
run(1)
theirs("the player makes a group after RGM's never came")
-- The same with the tab closed: only the next message ends the wait
open({ bFull = true })
fnMake("k", "Oryx", 3, "a,b")
run(0.1)
Groups.OnLeave(mode)
G.nClock = G.nClock + 60
G.tPending.P = { "mine" }
message("PendingGroupCreated", "P")
run(1)
theirs("the player makes a group long after the tab was closed")
check(#G.tReceivers == 0, "and nothing listens any more")
open({ bFull = true })
fnMake("k1", "Oryx", 3, "a,b")
run(10.4)
G.bFull = false
fnMake("k2", "Oryx", 3, "a,b")
run(5)
ended("RGM_Made k1 failed: The game made no group, RGM_Made k2 ok guid-1", "the next group isn't taken for the one that never came")

print(nPassed .. " passed, " .. nFailed .. " failed")
os.exit(nFailed == 0 and 0 or 1)

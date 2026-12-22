-- The mod's entry for BEAST: its name, version and the BEAST it needs.
-- Run from the repo's root: lua5.3 tests/lua/test_registration.lua
-- module() below stands in for the game's.

local nFailed = 0
local function check(bOk, sWhat)
	if not bOk then
		nFailed = nFailed + 1
	end
	print((bOk and "ok   " or "FAIL ") .. sWhat)
end

function module(sName)
	local t = package.loaded[sName] or {}
	package.loaded[sName] = t
	return t
end

local NAME = "Database.ReleaseGroupMasterLuaDatabase"
assert(loadfile("pack/ReleaseGroupMaster/Main/database.releasegroupmasterluadatabase.lua"))(NAME)
local Database = package.loaded[NAME]
check(type(Database.AddContentToCall) == "function", "AddContentToCall is defined")

local tContent = {}
Database.AddContentToCall(tContent)
check(#tContent == 1, "one entry added")

local tEntry, tKeys = tContent[1] or {}, {}
for sKey in pairs(tEntry) do
	tKeys[#tKeys + 1] = sKey
end
table.sort(tKeys)
check(table.concat(tKeys, " ") == "AddBEASTHooks AddBEASTMod", "the entry holds only AddBEASTMod and AddBEASTHooks")

local tMods, fnServerError = {}, nil
tEntry.AddBEASTMod(function(t)
	tMods[#tMods + 1] = t
	return { beastSettings = { Get = function(sKey) return sKey == "actionPause" and 4 or nil end },
		AddServerErrorListener = function(fn) fnServerError = fn end }
end)
check(#tMods == 1, "one mod added")
local tMod = tMods[1] or {}
check(tMod.name == "ReleaseGroupMaster", "its name")
check(string.find(tostring(tMod.version), "^%d+%.%d+%.%d+$") ~= nil, "its version is x.y.z")
check(tMod.needsBEAST == "0.1", "it needs BEAST 0.1")

-- What BEAST calls goes on to the engine
check(package.loaded["RGM.Reserve"] == nil, "registering loads no module")
local tCalls, fnPause = {}, nil
package.loaded["RGM.Reserve"] = {
	Tick = function() tCalls[#tCalls + 1] = "tick" end,
	OnWorld = function(s) tCalls[#tCalls + 1] = s end,
	Attach = function(v, fn) tCalls[#tCalls + 1], fnPause = "attach " .. v, fn end,
	OnServerError = function(...) tCalls[#tCalls + 1] = table.concat({ ... }, " ") end,
	OnCutsceneOver = function() tCalls[#tCalls + 1] = "over" end,
}
check(tMod.tick.where == "park", "its tick runs only in a park")
tMod.tick.fn(0.1, "park")
tMod.onWorld("park-close")
tMod.onPage("hub view", "hub")
tMod.onPage("park view", "park")
fnServerError(13, "NotAllowed", 50)
local tHooks = {}
tEntry.AddBEASTHooks(function(t) tHooks[#tHooks + 1] = t end)
check(#tHooks == 1 and tHooks[1].module == "Editors.Animal.ReleaseToWildUIMode" and tHooks[1].func == "TransitionOut", "one hook: the cutscene's end")
tHooks[1].after()
check(table.concat(tCalls, ", ") == "tick, park-close, attach park view, 13 NotAllowed 50, over", "BEAST's calls reach the engine: " .. table.concat(tCalls, ", "))
check(fnPause() == 4, "the pause is BEAST's action pause")

print(nFailed == 0 and "all passed" or (nFailed .. " failed"))
os.exit(nFailed == 0 and 0 or 1)

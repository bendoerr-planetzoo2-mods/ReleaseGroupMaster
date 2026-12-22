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
package.loaded["RGM.Groups"] = {
	Tick = function(m) tCalls[#tCalls + 1] = "tab " .. m end,
	OnLeave = function(m) tCalls[#tCalls + 1] = "leave " .. m end,
	Attach = function(v) tCalls[#tCalls + 1] = "attach " .. v end,
	OnServerError = function(n) tCalls[#tCalls + 1] = "error " .. n end,
	Busy = function() return true end,
}
local fnStoragePause
local bChecking = false
package.loaded["RGM.Storage"] = {
	Checking = function() return bChecking end,
	Tick = function(m, b) tCalls[#tCalls + 1] = "storage " .. m .. " " .. tostring(b) end,
	OnLeave = function(m) tCalls[#tCalls + 1] = "storage left " .. m end,
	Attach = function(v, fn) tCalls[#tCalls + 1], fnStoragePause = "storage " .. v, fn end,
}
local tPages = {}
for i, p in ipairs(tMod.pages) do
	tPages[i] = p.name .. " " .. p.where .. " " .. p.width
end
check(table.concat(tPages, ", ") == "Reserve park 78, Planner hub 98", "a page in the reserve and one in the hub")
check(tMod.hub.scripts[1] == "js/mods/rgm/hub.js" and tMod.hub.css[1] == "css/mods/rgm.css", "the hub's script and style")
tMod.tick.fn(0.1, "park")
tMod.onWorld("park-close")
tMod.onPage("hub view", "hub")
tMod.onPage("park view", "park")
fnServerError(13, "NotAllowed", 50)
local tHooks = {}
tEntry.AddBEASTHooks(function(t) tHooks[#tHooks + 1] = t end)
local tNames = {}
for i, t in ipairs(tHooks) do
	tNames[i] = t.module .. "." .. t.func
end
check(table.concat(tNames, " ") == "Editors.Animal.ReleaseToWildUIMode.TransitionOut StartScreen.Globe.ReleaseGroupsHubMode.Advance StartScreen.Globe.ReleaseGroupsHubMode.TransitionOut", "three hooks: " .. table.concat(tNames, " "))
tHooks[1].after()
tHooks[2].before("mode")
bChecking = true
tHooks[2].before("mode")
tHooks[3].before("mode")
check(table.concat(tCalls, ", ") == "tick, park-close, attach hub view, storage hub view, attach park view, 13 NotAllowed 50, error 13, over, tab mode, storage mode true, storage mode true, leave mode, storage left mode", "BEAST's calls reach the engine: " .. table.concat(tCalls, ", "))
check(fnPause() == 4 and fnStoragePause() == 4, "the pause is BEAST's action pause")

print(nFailed == 0 and "all passed" or (nFailed .. " failed"))
os.exit(nFailed == 0 and 0 or 1)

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
check(#tKeys == 1 and tKeys[1] == "AddBEASTMod", "the entry holds only AddBEASTMod")

local tMods = {}
tEntry.AddBEASTMod(function(t) tMods[#tMods + 1] = t end)
check(#tMods == 1, "one mod added")
local tMod = tMods[1] or {}
check(tMod.name == "ReleaseGroupMaster", "its name")
check(string.find(tostring(tMod.version), "^%d+%.%d+%.%d+$") ~= nil, "its version is x.y.z")
check(tMod.needsBEAST == "0.1", "it needs BEAST 0.1")

print(nFailed == 0 and "all passed" or (nFailed .. " failed"))
os.exit(nFailed == 0 and 0 or 1)

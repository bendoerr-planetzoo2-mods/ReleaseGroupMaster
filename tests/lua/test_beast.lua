-- BEAST's own code accepts the mod. Uses a BEAST checkout, with BEAST's stand-ins for the game's
-- start-up, so the real game can still differ.
-- Run from the repo's root: BEAST=<BEAST checkout> lua5.3 tests/lua/test_beast.lua
-- Without BEAST the test is skipped, and says so, unless CI or BEAST_REQUIRED=1 is set: then it fails
-- (tests/lua/beast.lua).

local sBEAST = dofile("tests/lua/beast.lua")("skipped: 0 of 1 compared (set BEAST to a BEAST checkout)")
if not sBEAST then
	os.exit(0)
end

local G = dofile(sBEAST .. "/tests/standins.lua")
G.DIRS[1] = sBEAST .. "/packs/BEAST/Main/"
table.insert(G.DIRS, "pack/ReleaseGroupMaster/Main/")
local check = G.check

G.reset()
G.start({ "BEAST", "Content0", "ReleaseGroupMaster" })
local Beast = require("BEAST.Core")
local tMod = Beast.Mod("ReleaseGroupMaster")
check(tMod ~= nil, "BEAST lists ReleaseGroupMaster")
check(tMod ~= nil and tMod.sVersion == "0.1.0", "at version 0.1.0")
local tSkipped = Beast.Skipped()
check(#tSkipped == 0, "no mod skipped" .. (tSkipped[1] and (": " .. tostring(tSkipped[1].sName) .. ", " .. tostring(tSkipped[1].sWhy)) or ""))

G.done("test_beast (1 of 1 compared)")

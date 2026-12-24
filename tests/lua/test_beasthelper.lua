-----------------------------------------------------------------------
--  The BEAST helper (tests/lua/beast.lua): whether a test that runs
--  BEAST's own code skips, runs or fails, by BEAST, CI and BEAST_REQUIRED.
--  Run from the repo root with Lua 5.3: lua5.3 tests/lua/test_beasthelper.lua
-----------------------------------------------------------------------

local fnRealGetenv, fnRealExit, fnRealPrint, fnRealOpen = os.getenv, os.exit, print, io.open
local nPassed, nFailed = 0, 0
local SKIP = "skip: the test line"

-- { arm, environment, want, a pattern the first printed line must match }
-- want: "nil" (skipped: returns nil, printed the skip line), "exit" (printed, then os.exit(1)),
-- or the path it must return.
local tArms = {
	{ "1 unset", {}, "nil", "^skip: the test line$" },
	{ "2 empty", { BEAST = "" }, "nil", "^skip: the test line$" },
	{ "3 CI, unset", { CI = "true" }, "exit", "^FAIL BEAST not set" },
	{ "4 CI empty, BEAST_REQUIRED 0", { CI = "", BEAST_REQUIRED = "0" }, "nil", "^skip: the test line$" },
	{ "5 not a checkout", { BEAST = "/nope" }, "exit", "/nope" },
	{ "6 CI=false is still CI", { CI = "false" }, "exit", "^FAIL BEAST not set" },
	{ "7 trailing slash", { BEAST = "/fake/", CI = "true" }, "/fake" },
	{ "8 trailing backslash", { BEAST = "/fake\\", BEAST_REQUIRED = "1" }, "/fake" },
}

local fnHelper = dofile("tests/lua/beast.lua")
for _, a in ipairs(tArms) do
	local sArm, tEnv, sWant, sLine = a[1], a[2], a[3], a[4]
	local tPrinted = {}
	-- Every stub is put back before anything is reported, or the report itself goes to a stub.
	os.getenv = function(k) return tEnv[k] end
	os.exit = function(n) error({ exit = n }) end
	print = function(...) tPrinted[#tPrinted + 1] = table.concat({ ... }, "\t") end
	io.open = function(s)
		if s == "/fake/tests/standins.lua" then return { close = function() end } end
		return nil, s .. ": No such file or directory"
	end
	local bOk, v = pcall(fnHelper, SKIP)
	os.getenv, os.exit, print, io.open = fnRealGetenv, fnRealExit, fnRealPrint, fnRealOpen

	local bGood
	if sWant == "nil" then
		bGood = bOk and v == nil
	elseif sWant == "exit" then
		bGood = not bOk and type(v) == "table" and v.exit == 1
	else
		bGood = bOk and v == sWant
	end
	if sLine ~= nil then
		bGood = bGood and tPrinted[1] ~= nil and string.find(tPrinted[1], sLine) ~= nil
	end
	if bGood then
		nPassed = nPassed + 1
	else
		nFailed = nFailed + 1
		local sGot = type(v) == "table" and ("exit " .. tostring(v.exit)) or tostring(v)
		print("FAIL arm " .. sArm .. ": ok=" .. tostring(bOk) .. " got=" .. sGot .. " printed=" .. tostring(tPrinted[1]))
	end
end

print(nFailed == 0 and ("all passed (" .. nPassed .. ")") or (nFailed .. " failed"))
os.exit(nFailed == 0 and 0 or 1)

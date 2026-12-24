-- BEAST=<a BEAST checkout> for the tests that run BEAST's own code. Unset, they skip, unless CI is set or
-- BEAST_REQUIRED=1: then a missing BEAST fails. A BEAST that isn't a checkout always fails.
-- Usage: local sBeast = dofile("tests/lua/beast.lua")(sSkipLine)  -- nil: skipped, sSkipLine printed
return function(sSkip)
	local sCI = os.getenv("CI")
	local bRequired = (sCI ~= nil and sCI ~= "") or os.getenv("BEAST_REQUIRED") == "1"
	local s = os.getenv("BEAST")
	if s == nil or s == "" then
		if not bRequired then
			print(sSkip)
			return nil
		end
		print("FAIL BEAST not set (CI or BEAST_REQUIRED=1 needs a BEAST checkout)")
		os.exit(1)
	end
	s = string.gsub(s, "[/\\]$", "")
	local f = io.open(s .. "/tests/standins.lua", "r")
	if f == nil then
		print("FAIL BEAST=" .. s .. " is not a BEAST checkout (no tests/standins.lua)")
		os.exit(1)
	end
	f:close()
	return s
end

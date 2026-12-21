-- Release Group Master 0.1.0: plan release groups from the animals in storage, and release the
-- finished ones into a wildlife reserve. Needs BEAST 0.1.
--
-- This file tells BEAST about the mod. The game runs it without catching errors, so it takes every
-- global it needs before module(...), and only builds tables.
--
-- To remove the mod, delete Win64\ovldata\ReleaseGroupMaster while the game is closed.

local global = _G
local pcall  = global.pcall
local table  = global.table

local Database = module(...)

-- The game calls everything it finds in here, so it holds only BEAST's names
local BEASTEntry = {
	AddBEASTMod = function(add)
		add({
			name       = "ReleaseGroupMaster",
			version    = "0.1.0",
			needsBEAST = "0.1",
		})
	end,
}

Database.AddContentToCall = function(content)
	pcall(table.insert, content, BEASTEntry)
end

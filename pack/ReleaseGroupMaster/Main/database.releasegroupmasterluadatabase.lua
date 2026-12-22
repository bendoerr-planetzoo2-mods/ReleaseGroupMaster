-- Release Group Master 0.1.0: plan release groups from the animals in storage, and release the
-- finished ones into a wildlife reserve. Needs BEAST 0.1.
--
-- This file tells BEAST about the mod. The game runs it without catching errors, so it takes every
-- global it needs before module(...), and only builds tables.
--
-- To remove the mod, delete Win64\ovldata\ReleaseGroupMaster while the game is closed.

local global  = _G
local pcall   = global.pcall
local table   = global.table
local type    = global.type
local require = global.require

local Database = module(...)

-- The modules load on first use, never while this file runs
local function reserve()
	return require("RGM.Reserve")
end
local function groups()
	return require("RGM.Groups")
end
local function storage()
	return require("RGM.Storage")
end

-- The game calls everything it finds in here, so it holds only BEAST's names
local BEASTEntry = {
	AddBEASTMod = function(add)
		local handle
		-- BEAST's setting: seconds between actions that reach the game's servers
		local function pause()
			return handle.beastSettings.Get("actionPause")
		end
		handle = add({
			name       = "ReleaseGroupMaster",
			version    = "0.1.0",
			needsBEAST = "0.1",
			overlay    = "ReleaseGroupMaster/UI/ReleaseGroupMasterUI",
			park       = { css = { "css/mods/rgm.css" }, scripts = { "js/mods/rgm/park.js" } },
			hub        = { css = { "css/mods/rgm.css" }, scripts = { "js/mods/rgm/hub.js" } },
			pages      = {
				{ name = "Reserve", title = "RGM Reserve Release", icon = "img/icons/IconReleaseToWild.svg", width = 78, where = "park" },
				{ name = "Planner", title = "RGM Group Planner", icon = "img/icons/IconReleaseToWild.svg", width = 98, where = "hub" },
			},
			settings   = { { key = "cutscene", type = "boolean", default = false, help = "Play release cutscene" } },
			tick       = { where = "park", fn = function() reserve().Tick() end },
			onWorld    = function(event) reserve().OnWorld(event) end,
			onPage     = function(view, where)
				if where == "park" then
					reserve().Attach(view, pause)
				else
					groups().Attach(view)
					storage().Attach(view, pause)
				end
			end,
		})
		if type(handle) == "table" then
			handle.AddServerErrorListener(function(...)
				reserve().OnServerError(...)
				groups().OnServerError(...)
			end)
		end
	end,
	AddBEASTHooks = function(add)
		add({
			module = "Editors.Animal.ReleaseToWildUIMode",
			func   = "TransitionOut",
			after  = function() reserve().OnCutsceneOver() end,
		})
		-- The Release Groups tab: its frames, and the player leaving it
		local TAB = "StartScreen.Globe.ReleaseGroupsHubMode"
		add({ module = TAB, func = "Advance", before = function(mode)
			if not storage().Checking() then
				groups().Tick(mode)
			end
			storage().Tick(mode, groups().Busy())
		end })
		add({ module = TAB, func = "TransitionOut", before = function(mode)
			groups().OnLeave(mode)
			storage().OnLeave(mode)
		end })
	end,
}

Database.AddContentToCall = function(content)
	pcall(table.insert, content, BEASTEntry)
end

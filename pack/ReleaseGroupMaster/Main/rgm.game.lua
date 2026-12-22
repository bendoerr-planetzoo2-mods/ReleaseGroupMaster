-- RGM.Game: what the mod's modules share.

local global = _G
local api    = global.api
local pcall  = global.pcall
local ipairs = global.ipairs
local type   = global.type
local string = global.string

local Game = module(...)

Game.Log = function(sLevel, sText)
	pcall(function() global.require("BEAST.Log").Append(sLevel, "ReleaseGroupMaster", sText) end)
end

-- One value of a screen's data, or nil. tPath: the contexts' names from the top. One value at a time:
-- reading a whole list while the game rebuilds it can crash.
Game.Value = function(tPath, sKey)
	local bOk, v = pcall(function()
		local c = api.ui2.GetNoCreateDataStoreContext(tPath[1])
		for i = 2, #tPath do
			if c == nil then
				return nil
			end
			c = api.ui2.GetNoCreateDataStoreContext(c, tPath[i])
		end
		if c == nil then
			return nil
		end
		return api.ui2.GetDataStoreElement(c, sKey)
	end)
	if bOk then
		return v
	end
	return nil
end

-- "id,id,..." as a list, each once
Game.Ids = function(sIds)
	local tIds, tSeen = {}, {}
	for sId in string.gmatch(type(sIds) == "string" and sIds or "", "[^,]+") do
		if not tSeen[sId] then
			tSeen[sId] = true
			tIds[#tIds + 1] = sId
		end
	end
	return tIds
end

-- The first of the names in tNames that isn't a function of o, or nil. A game update can rename one.
Game.Missing = function(o, tNames)
	for _, sName in ipairs(tNames) do
		if o == nil or type(o[sName]) ~= "function" then
			return sName
		end
	end
	return nil
end

-- Delete a group that isn't finished yet. The game deletes the one that is selected, so make sure of that
Game.DeletePending = function(oMode, sId)
	if api.world.GetWorldAPIs().wildterritory:GetSelectedHUBReleaseGroup() ~= sId then
		oMode:SelectReleaseGroup(sId)
	end
	oMode:_ConfirmDeleteGroup()
end

-- What the server says about release groups goes to fn, until the function this returns is called
Game.ListenToGroups = function(fn)
	local m = api.messaging
	local function each(tMessages)
		for _, t in ipairs(tMessages) do
			fn(t.sEvent, t.sReleaseGroupGUID)
		end
	end
	m.RegisterGlobalReceiver(m.MsgType_PlanetHubReleaseGroupMessage, each)
	return function()
		pcall(m.UnregisterGlobalReceiver, m.MsgType_PlanetHubReleaseGroupMessage, each)
	end
end

-- The page's events. The game calls a listener with the last argument it was added with, then the
-- event's values.
Game.On = function(oView, sEvent, nArgs, fn)
	oView:AddEventListener(sEvent, nArgs, function(_, ...)
		local bOk, sError = pcall(fn, ...)
		if not bOk then
			Game.Log("error", sEvent .. ": " .. global.tostring(sError))
		end
	end, oView)
end

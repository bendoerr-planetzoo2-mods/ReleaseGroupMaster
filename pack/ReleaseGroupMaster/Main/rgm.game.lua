-- RGM.Game: what the mod's modules share.

local global   = _G
local api      = global.api
local pcall    = global.pcall
local ipairs   = global.ipairs
local pairs    = global.pairs
local type     = global.type
local string   = global.string
local table    = global.table
local tonumber = global.tonumber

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

-- One of the hub's small lists as a table, by its path under the hub's data, or nil. Only for lists
-- that stand still while they are read. Never the Storage tab's list: that can crash the game.
Game.Table = function(tPath)
	local bOk, t = pcall(function()
		local c = api.ui2.GetNoCreateDataStoreContext("hubAnimalsData")
		for _, s in ipairs(tPath) do
			if c == nil then
				return nil
			end
			c = api.ui2.GetNoCreateDataStoreContext(c, s)
		end
		return c ~= nil and api.ui2.GetDataStoreContextAsTable(c) or nil
	end)
	return bOk and type(t) == "table" and t or nil
end

-- The wildlife reserves that suit a species, as the game's names in their order. tSuits: the species'
-- "suitability" in the hub. An empty list: no reserve does. nil: not known. The names are in the hub only.
Game.Reserves = function(tSuits)
	local tIds = type(tSuits) == "table" and tSuits.suitableWildAreas
	if type(tIds) ~= "table" then
		return nil
	end
	local tNames = {}
	for _, a in pairs(Game.Table({ "wildAreas" }) or {}) do
		if type(a) == "table" and a.wildAreaUID ~= nil then
			tNames[a.wildAreaUID] = a.wildAreaName
		end
	end
	local tList = {}
	for i, nId in ipairs(tIds) do
		-- Without its name the page would say that no reserve suits the species
		if tNames[nId] == nil then
			return nil
		end
		tList[i] = tNames[nId]
	end
	table.sort(tList)
	return tList
end

-- The game's wildlife reserves, { id, name } each, as its map lists them
local function allReserves()
	local S = global.RGMState
	if S.tReserves == nil then
		local tList, D = {}, global.require("Database.GameDatabase")
		for _, tPack in ipairs(D.GetAllCareerPacks()) do
			for _, sSet in ipairs(tPack.sets) do
				for _, t in ipairs(D.GetScenariosForSet(sSet)) do
					-- "Default" is a zoo's
					if t.sWildAreaName ~= nil and t.sWildAreaName ~= "Default" then
						tList[#tList + 1] = { id = t.sWildAreaName, name = t.label }
					end
				end
			end
		end
		table.sort(tList, function(a, b) return a.name < b.name end)
		S.tReserves = tList
	end
	return S.tReserves
end

-- The wildlife reserves that suit a finished group, as the game's names in their order, by the check its
-- map makes. This works in a park too. nil: not known.
Game.ReservesOfGroup = function(sId)
	local bOk, tList = pcall(function()
		local w, t = api.world.GetWorldAPIs().wildterritory, {}
		for _, r in ipairs(allReserves()) do
			if w:IsReleaseGroupCompatibleWithWildAreaType(sId, r.id) then
				t[#t + 1] = r.name
			end
		end
		return t
	end)
	if not bOk then
		Game.Log("warn", "a group's reserves: " .. global.tostring(tList))
	end
	return bOk and global.RGMState.tReserves[1] ~= nil and tList or nil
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

-- RGM's own unfinished groups.
--
-- The tab's functions work on whichever group is selected, and the player can select one of theirs at
-- any time. The calls below them take a group's ID, so RGM uses those, with its own group's ID only.
--
-- A group is a table { sId, bSaved, sMade, bGone }: sId comes a frame or two after it was asked for, the
-- others when the game says so. sMade is the finished group's ID: the game gives it a new one.

local LATE_S = 2    -- a group RGM has given up on can still come this much later

if type(global.RGMState) ~= "table" then
	global.RGMState = {}
end
local S = global.RGMState
S.tOwn = S.tOwn or {}

local function clock()
	local bOk, n = pcall(api.time.GetTotalTimeUnscaled)
	return bOk and tonumber(n) or 0
end

-- Forgets the groups that are done with
local function prune()
	for i = #S.tOwn, 1, -1 do
		local o = S.tOwn[i]
		if o.bGone or o.bDone or (o.nDropped ~= nil and o.sId == nil and clock() - o.nDropped > LATE_S) then
			table.remove(S.tOwn, i)
		end
	end
end

-- Stops listening after the last one. Never while the game hands out its messages
local function rest()
	prune()
	if #S.tOwn == 0 and S.fnOwn ~= nil then
		local m = api.messaging
		pcall(m.UnregisterGlobalReceiver, m.MsgType_PlanetHubReleaseGroupMessage, S.fnOwn)
		S.fnOwn = nil
	end
end

local function onMessages(tMessages)
	for _, t in ipairs(tMessages) do
		prune()
		for _, o in ipairs(S.tOwn) do
			if t.sEvent == "PendingGroupCreated" and o.sId == nil then
				o.sId = t.sReleaseGroupGUID
				break
			elseif t.sEvent == "PendingGroupCommitted" and o.bFinalizing then
				o.sMade = t.sReleaseGroupGUID
			elseif t.sReleaseGroupGUID == o.sId then
				o.bSaved = o.bSaved or t.sEvent == "PendingGroupUpdated"
				o.bGone = o.bGone or t.sEvent == "PendingGroupDeleted"
			end
		end
	end
end

Game.OWN = { "CreateNewPendingReleaseGroup", "IsPendingReleaseGroup", "DeletePendingReleaseGroup" }

Game.NewGroup = function(sSpecies, nType)
	-- One that never came would be taken for this one
	for _, o in ipairs(S.tOwn) do
		o.bDone = o.bDone or o.sId == nil
	end
	prune()
	local o = {}
	S.tOwn[#S.tOwn + 1] = o
	if S.fnOwn == nil then
		local m = api.messaging
		m.RegisterGlobalReceiver(m.MsgType_PlanetHubReleaseGroupMessage, onMessages)
		S.fnOwn = onMessages
	end
	api.world.GetWorldAPIs().wildterritory:CreateNewPendingReleaseGroup(sSpecies, nType)
	return o
end

-- RGM no longer follows it: it's finished, or the server may still finish it
Game.Forget = function(o)
	o.bDone = true
	rest()
end

-- Has the game delete it, now or once it's there (Tidy)
Game.Drop = function(o)
	o.nDropped = o.nDropped or clock()
	if o.sId == nil or o.bAsked then
		return
	end
	o.bAsked = true
	local w = api.world.GetWorldAPIs().wildterritory
	if w:IsPendingReleaseGroup(o.sId) then
		w:DeletePendingReleaseGroup(o.sId)
	else
		o.bGone = true
	end
end

-- Every frame of the Release Groups tab
Game.Tidy = function()
	for _, o in ipairs(S.tOwn) do
		if o.nDropped ~= nil then
			Game.Drop(o)
		end
	end
	rest()
end

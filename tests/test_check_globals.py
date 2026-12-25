"""The global-name check finds planted globals and passes a clean file.

usage: python tests/test_check_globals.py [LUAC]   (default luac5.3; locally cobra-tools' luac.exe)
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools"))
import check_globals  # noqa: E402

CLEAN = """local global = _G
local pcall = global.pcall
local M = module(...)
M.Go = function() return pcall(function() end) end
"""

PLANTED = """local global = _G
local M = module(...)
print("bare after module")
M.Go = function() return os.time() end
"""

LATE_G = """local M = module(...)
local g = _G
"""

LOCAL_MODULE = """local global = _G
local module = global.module
local M = module(...)
local g = _G
"""

NOT_GLOBALS = """local global = _G
local M = global.module(...)
local e = _ENV
local t = {x = 1}
M.f = function(k) return t.x, t[k], e end
"""

DYNAMIC = """local global = _G
local M = global.module(...)
M.f = function(k) return _ENV[k] end
"""

MANY_CONSTANTS = ("local global = _G\nlocal M = global.module(...)\nlocal t = {\n"
                  + "".join(f'  "k{i}",\n' for i in range(300)) + "}\n")
UNNAMED = ["(unnamed: _ENV[k], or a name past the function's 256th constant)"]


def run(luac, text):
    d = tempfile.mkdtemp()
    p = os.path.join(d, "probe.lua")
    with open(p, "w", encoding="utf-8") as fh:
        fh.write(text)
    return check_globals.check(luac, [p]).get(p, [])


def main():
    luac = sys.argv[1] if len(sys.argv) > 1 else "luac5.3"
    failures = 0

    def expect(ok, what):
        nonlocal failures
        print(("ok   " if ok else "FAIL ") + what)
        failures += 0 if ok else 1

    expect(run(luac, CLEAN) == [], "a clean file passes")
    expect(run(luac, PLANTED) == ["os", "print"], "planted bare globals are caught: " + ", ".join(run(luac, PLANTED)))
    expect(run(luac, LATE_G) == ["_G"], "_G after module(...) is caught")
    expect(run(luac, LOCAL_MODULE) == ["_G"], "_G after module(...) is caught when module came through a local")
    expect(run(luac, NOT_GLOBALS) == [], "_ENV itself and an upvalue table are not globals")
    expect(run(luac, MANY_CONSTANTS + "print(t)\n") == UNNAMED, "a global read past 256 constants is caught")
    expect(run(luac, MANY_CONSTANTS + "x = t\n") == UNNAMED, "a global written past 256 constants is caught")
    expect(run(luac, DYNAMIC) == UNNAMED, "_ENV indexed by a variable is caught")
    print("all passed" if failures == 0 else f"{failures} failed")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())

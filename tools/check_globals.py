"""Find global names in the mod's Lua that are nil in the game.

usage: python tools/check_globals.py [--luac LUAC] FILE.lua [FILE.lua ...]

In the game, after module(...) a file's bare global names resolve in its module table, not _G, so
they are nil there, and an error at a pack's top level crashes the game at start-up. A pack may name
only _G and module bare, and only before its module(...) call; everything else goes through a local
taken before it (local X = global.X). `luac -p` passes a file that reads any global, so this reads
each file's `luac -l` listing. Exits 1, naming the files and globals, when any is unsafe.

unsafe_globals is a copy of BEAST's tools/build_pack.py (bendoerr/BEAST, MIT,
Copyright (c) 2026 Benjamin R. Doerr), so the check runs without a BEAST checkout.
"""
import re
import subprocess
import sys

ALLOWED_GLOBALS = {"_G", "module"}


def unsafe_globals(listing):
    """Bare global names in a `luac -l` listing that are nil in the game.

    After module(...) a file's bare names resolve in the module table, not _G
    (BEAST spec 2.56). So _G and module are safe only in the main chunk before
    the module(...) call; every other bare name, and those two after the call
    or inside any function (functions run after it), is unsafe. A file with no
    module(...) call keeps the plain rule: only _G and module."""
    unsafe = set()
    for section in re.split(r"^(?=(?:main|function) <)", listing, flags=re.M):
        is_main = section.startswith("main <")
        before = is_main
        module_fetched = False
        for line in section.splitlines():
            op = re.match(r"\s*\d+\s+\[\d+\]\s+(\w+)", line)
            if not op:
                continue
            name = re.search(r'; _ENV "([A-Za-z_][A-Za-z0-9_]*)"', line)
            if name:
                if not (before and name.group(1) in ALLOWED_GLOBALS):
                    unsafe.add(name.group(1))
                if is_main and before and name.group(1) == "module":
                    module_fetched = True
            elif op.group(1) == "CALL" and module_fetched:
                before = False
                module_fetched = False
    return unsafe


def check(luac, files):
    """{file: sorted unsafe names} for the files with any; raises on a file luac can't list."""
    bad = {}
    for f in files:
        proc = subprocess.run([luac, "-l", "-p", f], capture_output=True, text=True)
        if proc.returncode != 0:
            raise SystemExit(f"luac -l failed on {f}: {proc.stderr.strip()}")
        names = sorted(unsafe_globals(proc.stdout))
        if names:
            bad[f] = names
    return bad


def main(argv):
    luac = "luac5.3"
    if len(argv) >= 2 and argv[0] == "--luac":
        luac, argv = argv[1], argv[2:]
    if not argv:
        raise SystemExit(__doc__)
    bad = check(luac, argv)
    for f, names in bad.items():
        print(f"{f}: bare globals {', '.join(names)}: nil in the game after module(...); use local X = global.X")
    if bad:
        return 1
    print(f"{len(argv)} Lua file(s): only {', '.join(sorted(ALLOWED_GLOBALS))} used as bare globals, before module(...)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

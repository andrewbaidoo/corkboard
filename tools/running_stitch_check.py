"""Checks Running Stitch puzzles: sixteen different words in four groups of four, and only one way to split them
into the four groups once borderline memberships are allowed. (The order inside each group is given by the puzzle;
either direction is accepted when playing.)
Usage: python3 tools/running_stitch_check.py games/running-stitch.js"""
import itertools
import re
import sys

src = open(sys.argv[1]).read()
block = src.split('const P = [', 1)[1].split('].map(p =>', 1)[0]
PUZ = [p for p in ([(n, w.split()) for n, w in re.findall(r"\['([^']+)', '([A-Z ]+)'\]", l)] for l in block.splitlines()) if p]

# Words that could pass for another group of the same puzzle: puzzle number -> group index -> words.
EXTRAS = {
    1: {1: ['COLD']},                           # cold is a temperature
    2: {0: ['TEN']},                            # ten is a number, so it sounds like one
    3: {1: ['EAR', 'HEART']},                   # both are body parts
    4: {1: ['TIN']},                            # tin is the tenth anniversary
    5: {0: ['STONE']},                          # st-ONE-
    6: {1: ['TREE']},                           # an oak ends up a tree
    7: {1: ['SEA'], 2: ['TEA']},                # a sea is a body of water; tea is a meal
    8: {1: ['RAIN'], 2: ['TRAIN']},             # rain is wet weather; you can get about by train
    9: {1: ['FOOT']},                           # a foot is an imperial length
    10: {0: ['WORST']},                         # wo-RST-
}

problems = []
for n, p in enumerate(PUZ, 1):
    groups = [ws for _, ws in p]
    words = [w for g in groups for w in g]
    shape = len(p) == 4 and all(len(g) == 4 for g in groups) and len(set(words)) == 16
    cands = [sorted(set(g) | set(EXTRAS.get(n, {}).get(i, []))) for i, g in enumerate(groups)]
    sols = 0
    for combo in itertools.product(*[list(itertools.combinations(c, 4)) for c in cands]):
        used = [w for c in combo for w in c]
        if len(set(used)) == 16 and set(used) == set(words):
            sols += 1
    ok = shape and sols == 1
    print(f"puzzle {n:>2}: {' / '.join(name for name, _ in p)} | splits {sols} -> {'ok' if ok else 'CHECK'}")
    if not ok:
        problems.append(n)
print('\nEvery Running Stitch puzzle splits only one way.' if not problems else f'\nCHECK puzzles: {problems}')
sys.exit(1 if problems else 0)

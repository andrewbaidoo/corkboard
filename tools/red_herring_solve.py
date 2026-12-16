"""Checks that every Red Herring case has exactly one way to sort its 16 words, even when the
red herrings listed below (words that plausibly fit a second group) are allowed in that group.

Usage: python3 tools/red_herring_solve.py games/red-herring.js
"""
import itertools
import re
import sys

src = open(sys.argv[1]).read()
block = src.split('const P = [', 1)[1].split('].map(p =>', 1)[0]
CASES = [p for p in ([(n, w.split()) for n, w in re.findall(r"\['([^']+)','([A-Z ]+)'\]", l)] for l in block.splitlines()) if p]

# Red herrings by case number, then group index: words from another group that could pass for this one.
EXTRAS = {
    21: {1: ['SWIFT', 'KITE']},
    22: {0: ['POINTER'], 1: ['BOXER', 'SETTER']},
    23: {0: ['COBALT'], 2: ['TEAL', 'NAVY']},
    24: {1: ['MAP', 'PIANO'], 2: ['PIANO'], 3: ['MAP']},
    25: {1: ['TWEED'], 2: ['SILK'], 3: ['CRYSTAL', 'DIAMOND']},
    26: {0: ['GO', 'RISK']},
    27: {0: ['BOOT'], 1: ['BOWLER'], 2: ['BONNET']},
    28: {0: ['SESAME'], 1: ['PRESTO']},
    29: {0: ['LOAF'], 3: ['LOAF']},
    30: {0: ['SUSPECT', 'WITNESS']},
    31: {0: ['LINER', 'BARGE', 'TUG']},
    32: {0: ['DELTA', 'IOTA', 'GAMMA']},
    33: {0: ['ESCAPE', 'SHIFT', 'CONTROL', 'COMMAND']},
    34: {0: ['MIXER', 'KETTLE'], 1: ['BALL']},
    35: {0: ['GEMINI'], 1: ['APOLLO', 'ARTEMIS']},
    36: {0: ['POACH', 'ROAST', 'GRILL']},
    37: {0: ['TICKET', 'STAMP']},
    38: {0: ['LOVE', 'RALLY', 'ACE']},
    39: {0: ['QUEEN'], 1: ['KNIGHT'], 2: ['KNIFE']},
    40: {1: ['HERRING'], 3: ['ROSE', 'LIGHT']},
}

problems = []
for n, case in enumerate(CASES, 1):
    words = [w for _, ws in case for w in ws]
    cands = [set(ws) | set(EXTRAS.get(n, {}).get(i, [])) for i, (_, ws) in enumerate(case)]
    sols = 0
    for a in itertools.combinations(sorted(cands[0]), 4):
        left = set(words) - set(a)
        for b in itertools.combinations(sorted(cands[1] & left), 4):
            left2 = left - set(b)
            for c in itertools.combinations(sorted(cands[2] & left2), 4):
                d = left2 - set(c)
                if d <= cands[3]:
                    sols += 1
    herrings = sum(len(v) for v in EXTRAS.get(n, {}).values())
    status = 'ok' if sols == 1 else 'CHECK'
    print(f'case {n:>2}: {sols} solution(s) with {herrings} red herrings allowed -> {status}')
    if sols != 1:
        problems.append(n)
print('\nEvery case has exactly one solution.' if not problems else f'\nCHECK cases: {problems}')

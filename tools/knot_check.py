"""Checks Knot puzzles: shape, ring structure, and that only one solution fits once borderline memberships are allowed."""
import itertools
import re
import sys

src = open(sys.argv[1]).read()
block = src.split('const P = [', 1)[1].split('].map(p =>', 1)[0]
PUZ = [p for p in ([(n, w.split()) for n, w in re.findall(r"\['([^']+)','([A-Z ]+)'\]", l)] for l in block.splitlines()) if p]

# Borderline readings a solver might try, by puzzle number and group index.
EXTRAS = {
    1: {3: ['IRON']},                       # iron grey
    2: {3: ['FORK']},                       # pitchfork
    5: {2: ['BISHOP', 'PAWN']},              # bishops in the Lords, a political pawn
    7: {1: ['FACE']},                        # face card
    4: {3: ['STONE']},                       # to stone someone
    9: {3: ['FOOL']},                        # the court fool as a trade
    10: {1: ['TOE']},                        # toe print
    12: {2: ['BLUE']},                       # a blue note
    15: {1: ['CUSTARD']},                    # custard with the pudding
    16: {1: ['FIRE']},                       # firelight
    17: {0: ['BELT'], 3: ['BELT']},          # black belt, red belt
    19: {1: ['PROOF'], 2: ['FRONT'], 3: ['BED']},  # sunproof, fire front, waterbed
}

def ring_ok(gs):
    for i in range(4):
        if len(gs[i] & gs[(i + 1) % 4]) != 1:
            return False
    return not (gs[0] & gs[2]) and not (gs[1] & gs[3])

problems = []
for n, p in enumerate(PUZ, 1):
    groups = [set(ws) for _, ws in p]
    words = set().union(*groups)
    knots = sorted(w for w in words if sum(w in g for g in groups) == 2)
    shape = len(p) == 4 and all(len(ws) == 4 for _, ws in p) and len(words) == 12 and len(knots) == 4 and ring_ok(groups)
    cands = [sorted(g | {w for w in EXTRAS.get(n, {}).get(i, []) if w in words}) for i, g in enumerate(groups)]
    sols_ring = sols_loose = 0
    for combo in itertools.product(*[list(itertools.combinations(c, 4)) for c in cands]):
        gs = [set(c) for c in combo]
        counts = {w: sum(w in g for g in gs) for w in words}
        if any(v == 0 or v > 2 for v in counts.values()):
            continue
        sols_loose += 1
        if ring_ok(gs):
            sols_ring += 1
    ok = shape and sols_ring == 1
    print(f"knot {n:>2}: {' / '.join(name for name, _ in p)} | knots {', '.join(knots)} | "
          f"solutions with loop rule {sols_ring}, without {sols_loose} -> {'ok' if ok else 'CHECK'}")
    if not ok:
        problems.append(n)
print('\nAll Knot puzzles have exactly one solution.' if not problems else f'\nCHECK puzzles: {problems}')

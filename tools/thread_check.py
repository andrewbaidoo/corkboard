"""Checks Thread the Needle puzzles (games/thread-the-needle.js).

The game threads any card that makes one word with the end of the thread, so each puzzle lists, after its nine words in
thread order, every other pair among its cards that makes a word. This checks that:
  - each puzzle has nine different words, and its listed pairs use them and don't repeat the thread's own pairs;
  - only one thread runs through all nine from the first card, even when the near misses below count as words too;
  - no wrong turn runs deep: from any card the game would accept by mistake, at most three more cards (that card
    included) can be threaded before the player is stuck, so backing out never costs more than three of the four pins.
Near misses are pairs some solvers might call a word (backoff, keylock) that the game turns down.
Pass a folder holding compounds.py (and compounds_more.py) to also list pairs from a longer list of compound words that
the puzzle neither accepts nor names as a near miss. If the wordfreq package is installed, pairs it knows as one word
are listed the same way.
Usage: python3 tools/thread_check.py games/thread-the-needle.js [compounds folder]"""
import os
import re
import sys

src = open(sys.argv[1]).read()
block = src.split('const P = [', 1)[1].split('].map((', 1)[0]
PUZ = [(w.split(), [tuple(p.split()) for p in more.split('|') if p]) for w, more in re.findall(r"\['([A-Z ]+)', '([A-Z |]*)'\]", block)]

# Near misses by puzzle number: "A B" means A then B looks like a word to someone, but the game doesn't take it.
NEAR = {
    1: '',
    2: 'DAY MAN|DREAM HOUSE|DREAM WORK|LINE WORK|SHOP HOUSE|WORK BOAT',
    3: '',
    4: 'KICK OUT',
    5: 'HOLE MAN|HORSE HEAD|LAMP MAN|LAMP WORK',
    6: 'BACK OFF|BACK WOOD',
    7: 'DOWN LINE|NIGHT LINE|NIGHT SIDE|OVER LINE|OVER SIDE',
    8: 'BACK OFF|LIFT BACK',
    9: 'MILL HOUSE|MILL WALL|OVER STONE|PAPER MILL|STONE HOUSE|WALL WORK|WORK OVER',
    10: 'LAND OVER|LOOK BACK|MARK LAND',
}
DEEPEST = 3

kb = set()
if len(sys.argv) > 2:
    sys.path.insert(0, sys.argv[2])
    for mod in ('compounds', 'compounds_more'):
        if not os.path.exists(os.path.join(sys.argv[2], mod + '.py')):
            continue
        m = __import__(mod)
        for name in dir(m):
            table = getattr(m, name)
            if not name.isupper() or not isinstance(table, dict):
                continue
            for anchor, rest in table.items():
                for w in rest.split():
                    kb.add((w, anchor.upper()) if name.startswith('SUFFIX') else (anchor.upper(), w))
try:
    from wordfreq import zipf_frequency
except ImportError:
    zipf_frequency = None

def threads(words, ok):
    found = []
    def walk(path, left):
        if len(found) > 3:
            return
        if not left:
            found.append(path)
            return
        for w in sorted(left):
            if (path[-1], w) in ok:
                walk(path + [w], left - {w})
    walk([words[0]], set(words[1:]))
    return found

def longest(x, left, ok):
    best = 1
    for w in left:
        if (x, w) in ok:
            best = max(best, 1 + longest(w, left - {w}, ok))
    return best

problems = []
for n, (words, more) in enumerate(PUZ, 1):
    own = set(zip(words, words[1:]))
    joins = own | set(more)
    near = {tuple(o.split()) for o in NEAR.get(n, '').split('|') if o}
    shape = len(words) == 9 and len(set(words)) == 9
    bad = sorted(p for p in more if p in own or p[0] not in words or p[1] not in words) + sorted(near & joins)
    ts = threads(words, joins | near)
    # Wrong turns: at each step of the real thread, every other card that would go on, and how far it runs.
    turns, deep = [], []
    for k in range(8):
        left = set(words[k + 1:])
        for d in sorted(left):
            if d != words[k + 1] and (words[k], d) in joins:
                run = longest(d, left - {d}, joins)
                turns.append(f'{words[k]}>{d}:{run}')
                if run > DEEPEST:
                    deep.append(turns[-1])
    choices = [sum(1 for w in words[k + 1:] if (words[k], w) in joins) for k in range(8)]
    seen = joins | near
    extra = sorted(f'{a}{b}'.lower() for a in words for b in words if a != b and (a, b) not in seen and (
        (a, b) in kb or (zipf_frequency and zipf_frequency(f'{a}{b}'.lower(), 'en') >= 2.0)))
    good = shape and len(ts) == 1 and ts[0] == words and not bad and not deep
    print(f"thread {n:>2}: {' '.join(words)} | threads {len(ts)} | choices {choices} -> {'ok' if good else 'CHECK'}")
    print(f"   wrong turns: {', '.join(turns) or 'none'}")
    if extra:
        print(f"   not listed either way, worth a look: {', '.join(extra)}")
    if bad:
        print(f"   listed pairs that don't fit: {bad}")
    if deep:
        print(f"   wrong turns deeper than {DEEPEST}: {deep}")
    for t in ts:
        if t != words:
            print('   another thread:', ' '.join(t))
    if not good:
        problems.append(n)
print('\nEvery thread runs only one way, and no wrong turn costs more than three pins.' if not problems else f'\nCHECK threads: {problems}')
sys.exit(1 if problems else 0)

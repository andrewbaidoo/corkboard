"""Sanity checks on Red Herring's puzzle data: python3 tools/red_herring_check.py games/red-herring.js"""
import re
import sys
from collections import Counter

src = open(sys.argv[1]).read()
block = src.split('const P = [', 1)[1].split('].map(p =>', 1)[0]
puzzles = []
for line in block.strip().splitlines():
    groups = re.findall(r"\['([^']+)','([A-Z ]+)'\]", line)
    if groups:
        puzzles.append([(n, w.split()) for n, w in groups])

problems = []
print(f'{len(puzzles)} puzzles')
for i, p in enumerate(puzzles, 1):
    words = [w for _, ws in p for w in ws]
    if len(p) != 4 or any(len(ws) != 4 for _, ws in p) or len(set(words)) != 16:
        problems.append(f'case {i}: shape problem')

dups = [w for w, n in Counter(w for p in puzzles for _, ws in p for w in ws).items() if n > 1]
print('words used in more than one case:', dups or 'none')

COUNTRIES = """afghanistan albania algeria andorra angola antigua argentina armenia australia austria azerbaijan
bahamas bahrain bangladesh barbados belarus belgium belize benin bhutan bolivia bosnia botswana brazil brunei
bulgaria burkina burundi cambodia cameroon canada chad chile china colombia comoros congo croatia cuba cyprus
czechia denmark djibouti dominica ecuador egypt eritrea estonia eswatini ethiopia fiji finland france gabon
gambia georgia germany ghana greece grenada guatemala guinea guyana haiti honduras hungary iceland india
indonesia iran iraq ireland israel italy jamaica japan jordan kazakhstan kenya kiribati kosovo kuwait
kyrgyzstan laos latvia lebanon lesotho liberia libya liechtenstein lithuania luxembourg madagascar malawi
malaysia maldives mali malta mauritania mauritius mexico micronesia moldova monaco mongolia montenegro
morocco mozambique myanmar namibia nauru nepal netherlands nicaragua niger nigeria norway oman pakistan
palau palestine panama paraguay peru philippines poland portugal qatar romania russia rwanda samoa senegal
serbia seychelles singapore slovakia slovenia somalia spain sudan suriname sweden switzerland syria taiwan
tajikistan tanzania thailand togo tonga trinidad tunisia turkey turkmenistan tuvalu uganda ukraine uruguay
uzbekistan vanuatu vatican venezuela vietnam yemen zambia zimbabwe wales scotland england""".split()
NUMBERS = 'one two three four five six seven eight nine ten eleven twelve twenty thirty forty fifty sixty hundred'.split()
FRUITS = ('apple pear plum peach grape lime lemon melon mango date fig kiwi olive cherry berry guava papaya '
          'quince sloe orange banana apricot lychee yuzu nectarine').split()
ANIMALS = ('goat lamb trout snake horse wolf bear deer lion tiger cat dog rat bat ant bee cow pig hen owl eel emu '
           'fox yak ewe ram ape elk gnu mole seal hare swan crow wasp moth toad frog newt mouse camel llama panda '
           'sloth otter zebra rhino hippo koala lemur hyena eagle raven robin shark whale squid crab lobster salmon '
           'cod pike carp perch tuna sheep puma lynx mink stoat weasel badger ferret beaver bison moose gecko viper '
           'cobra adder python mamba boa worm slug snail dove duck goose crane heron stork finch wren mare foal '
           'calf colt boar sow stag doe').split()
VEHICLES = ('car cab van bus tram taxi ship boat jet sub bike cart sled train plane yacht raft ark limo coach '
            'ferry canoe kayak barge tank truck lorry moped scooter skate ski sledge tractor wagon rocket glider '
            'jeep quad trike').split()
GODS = ('thor odin loki pan hera mars ares zeus eros ra isis amun set nike hel tyr frey freya apollo athena '
        'hermes juno venus jupiter neptune pluto hades gaia osiris horus anubis shiva vishnu kali indra agni '
        'baal ishtar thoth ptah aten janus vesta ceres diana bacchus cupid faun flora sol luna aurora iris nyx '
        'eos hebe').split()
BODY = ('hair nail rib lung arm leg hip lip ear eye toe jaw gum shin chin heel palm knee brow neck back chest '
        'head hand foot skin bone vein wrist thumb colon liver heart spine tooth nose mouth cheek ankle elbow '
        'thigh calf waist navel belly gut sole lash lid').split()

FISH = 'sole tuna ling ray cod eel carp pike bass hake dab chub dace bream skate shark perch trout orfe'.split()
INSECTS = 'ant bee fly moth gnat wasp lice louse flea midge tick mite'.split()
TREES = ('ash oak elm fir yew box pine lime teak bay palm beech birch cedar larch maple rowan alder hazel '
         'holly fig').split()
METALS = 'gold tin lead iron zinc copper silver nickel steel brass bronze chrome'.split()

srt = lambda s: ''.join(sorted(s))
tests = {
    'Hidden countries': lambda w: any(c in w for c in COUNTRIES),
    'Hidden numbers': lambda w: any(n in w for n in NUMBERS),
    'Fruit anagrams': lambda w: any(srt(w) == srt(f) and w != f for f in FRUITS),
    'Animal anagrams': lambda w: any(srt(w) == srt(a) and w != a for a in ANIMALS),
    'Starts with a vehicle': lambda w: any(w.startswith(v) for v in VEHICLES),
    'Starts with a god': lambda w: any(w.startswith(gd) for gd in GODS),
    'Body part plus a letter': lambda w: any(w[:k] + w[k + 1:] in BODY for k in range(len(w))),
    'Hidden fish': lambda w: any(f in w for f in FISH),
    'Hidden insects': lambda w: any(i in w for i in INSECTS),
    'Hidden trees': lambda w: any(t in w for t in TREES),
    'Hidden metals': lambda w: any(m in w for m in METALS),
    'Ends with an animal': lambda w: any(w.endswith(a) and w != a for a in ANIMALS),
    'Silent K': lambda w: w.startswith('kn'),
}
for i, p in enumerate(puzzles, 1):
    for name, ws in p:
        if name in tests:
            hits = sorted(w for _, g in p for w in g if tests[name](w.lower()))
            status = 'ok' if hits == sorted(ws) else 'CHECK'
            print(f'case {i:>2} {name:<24} matches {hits} -> {status}')
            if status != 'ok':
                problems.append(f'case {i}: {name} matched {hits}')

print('\nPROBLEMS:' if problems else '\nAll data checks passed.')
for pr in problems:
    print(' -', pr)

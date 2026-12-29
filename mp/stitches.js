/* Stitch-Up: groups of four words with an order. A board is made of six to eight of them that don't get in each other's way: no two of
   the same kind, and none of the pairs in NOT, where a word from one could pass for the other. */
(() => {
'use strict';
const mp = window.mp = window.mp || {};
const S = `
space: Planets, out from the Sun: MERCURY MARS JUPITER URANUS
calendar: Days, from Monday: TUESDAY THURSDAY FRIDAY SUNDAY
calendar: Months, in order: JANUARY MAY JULY NOVEMBER
animal: Animals, smallest first: FLEA HAMSTER GOAT RHINO
animal: Animals, slowest first: SNAIL TORTOISE HORSE CHEETAH
animal: Fewest legs first: WORM PENGUIN ZEBRA SPIDER
animal: Birds, smallest first: ROBIN CROW SWAN EMU
life: Growing up, youngest first: INFANT SCHOOLBOY STUDENT PENSIONER
life: Falling in love, in order: DATE PROPOSAL WEDDING HONEYMOON
shape: Fewest sides first: CIRCLE TRIANGLE SQUARE HEXAGON
medal: How you did in the race, worst first: LAST BRONZE SILVER GOLD
time: Stretches of time, shortest first: SECOND HOUR WEEK DECADE
time: Through the day: SUNRISE NOON SUNSET MIDNIGHT
number: Numbers, lowest first: SEVEN TWELVE TWENTY FIFTY
number: How many times, fewest first: SINGLE DOUBLE TRIPLE QUADRUPLE
colour: The rainbow, from the top: ORANGE YELLOW BLUE INDIGO
body: Your face, top to bottom: FOREHEAD NOSE MOUTH CHIN
body: Fingers, from the thumb: THUMB INDEX MIDDLE PINKIE
clothes: What you’re wearing, top to bottom: HAT SCARF BELT SHOES
house: In a house, bottom to top: CELLAR KITCHEN BEDROOM ATTIC
high: Lowest to highest: SEABED BEACH HILLTOP CLOUD
steps: Making a cup of tea: BOIL POUR STIR SIP
steps: Washing your hair: WET LATHER RINSE BRUSH
steps: Sending a letter: WRITE SEAL STAMP POST
steps: Getting dinner on: SHOP CHOP FRY EAT
steps: Bedtime for the kids: BATH PYJAMAS STORY SLEEP
steps: When a crime goes wrong: ROBBERY ARREST TRIAL PRISON
steps: Writing a book: IDEA DRAFT EDIT PRINT
steps: Taking the train: TICKET PLATFORM JOURNEY ARRIVAL
burn: Making toast, and forgetting about it: BREAD TOAST CHARCOAL ASH
snow: The life of a snowman: SNOWFLAKE SNOWMAN SLUSH PUDDLE
meal: A big dinner: STARTER MAIN PUDDING COFFEE
plant: A flower, from the bottom up: ROOTS STEM LEAF PETAL
weather: How hot it is, coldest first: ICY CHILLY WARM SCORCHING
weather: Wind, gentlest first: PUFF BREEZE GALE TORNADO
voice: Quietest first: MURMUR CHATTER YELL ROAR
wheels: Fewest wheels first: UNICYCLE MOTORBIKE TRICYCLE LORRY
wordplay: One more letter each time: AT EAT HEAT WHEAT
wordplay: Change one letter at a time: CAT COT DOT DOG
wordplay: Rhyme with two, three, four and five: SHOE KNEE DOOR DIVE
wordplay: The vowel moves on, from A to O: TALL TELL TILL TOLL
wordplay: Sound like do, re, mi and fa: DOUGH RAY ME FAR
heavy: Lightest first: FEATHER PENCIL BRICK PIANO
soft: Softest first: BUTTER WOOD STEEL DIAMOND
place: Countries, smallest first: MONACO BELGIUM FRANCE CANADA
place: Countries, A to Z: ALBANIA ICELAND PERU ZAMBIA
place: Cities, north to south: OSLO PARIS ROME CAIRO
place: Cities, where the sun comes up first: TOKYO DELHI LONDON CHICAGO
boat: Boats, smallest first: KAYAK SPEEDBOAT TRAWLER LINER
size: Smallest to biggest: TINY SMALL LARGE ENORMOUS
often: Least often first: NEVER RARELY OFTEN ALWAYS
likely: Least likely first: IMPOSSIBLE UNLIKELY LIKELY CERTAIN
steak: How a steak is done: RAW RARE MEDIUM BURNT
some: Fewest first: NONE SOME MOST ALL
write: Smallest piece of writing first: LETTER WORD SENTENCE CHAPTER
rank: Nobles, lowest first: BARON EARL DUKE PRINCE
history: British history, earliest first: ROMANS VIKINGS TUDORS VICTORIANS
history: Invented earliest first: WHEEL TELESCOPE AEROPLANE INTERNET
history: Music, oldest first: JAZZ ROCK DISCO TECHNO
history: Ways to get in touch, oldest first: TELEGRAM PHONE EMAIL TEXT
made: From the field to your back: SHEEP WOOL YARN JUMPER
made: From the field to the bakery: SEED WHEAT FLOUR LOAF
leak: How bad the leak is: DRIP TRICKLE GUSH FLOOD
road: Narrowest first: PATH LANE ROAD MOTORWAY
money: Least money first: PENNY FIVER TENNER GRAND
sport: By the size of the ball, smallest first: GOLF TENNIS FOOTBALL BASKETBALL
alphabet: Greek letters, first to last: BETA GAMMA KAPPA OMEGA
fruit: Fruit, smallest first: GRAPE PLUM MANGO MELON
fruit: Fruit, from A to D: APPLE BANANA CHERRY DAMSON
name: Girls’ names, A to Z: ALICE HARRIET NANCY ZOE
mood: Saddest first: MISERABLE SAD HAPPY OVERJOYED
clean: Cleanest first: SPOTLESS CLEAN GRUBBY FILTHY
hungry: Least hungry first: STUFFED PECKISH HUNGRY STARVING
hair: Shortest hair first: BALD CREWCUT BOB PONYTAIL
holds: Holds the least first: THIMBLE MUG JUG BUCKET
hole: Holes, smallest first: KEYHOLE BURROW TUNNEL CANYON
exam: Exam results, worst first: FAIL PASS MERIT DISTINCTION
`.trim().split('\n').map((l, n) => { const [, kind, name, words] = l.match(/^(\w+): (.+): ([A-Z ]+)$/); return {n, kind, name, words: words.split(' ')}; });
// Words here could be argued into the other group, so these never share a board.
const NOT = [['TUESDAY', 'SECOND'], ['TUESDAY', 'SUNRISE'], ['SECOND', 'SUNRISE'], ['SEVEN', 'SINGLE'], ['BEACH', 'BURROW'], ['BEACH', 'PATH'], ['BEACH', 'SUNRISE'], ['BEACH', 'SNOWFLAKE'],
  ['CAT', 'FLEA'], ['CAT', 'SNAIL'], ['CAT', 'WORM'], ['CAT', 'ROBIN'], ['SHEEP', 'FLEA'], ['SHEEP', 'SNAIL'], ['SHEEP', 'WORM'], ['SHEEP', 'ROBIN'], ['TALL', 'TINY'], ['TILL', 'SHOP'],
  ['BRONZE', 'STEEL'], ['BRONZE', 'ROMANS'], ['BRONZE', 'FAIL'], ['BRONZE', 'PENNY'], ['WRITE', 'LETTER'], ['WRITE', 'DRAFT'], ['DRAFT', 'LETTER'], ['PRINT', 'EMAIL'], ['STAMP', 'EMAIL'], ['LETTER', 'EMAIL'], ['LETTER', 'BETA'], ['WORD', 'BETA'], ['BOIL', 'WHEAT'], ['BOIL', 'SHOP'], ['BOIL', 'BREAD'], ['BOIL', 'MUG'],
  ['BOIL', 'STARTER'], ['SHOP', 'STARTER'], ['SHOP', 'BREAD'], ['FRY', 'RAW'], ['EAT', 'PECKISH'], ['LOAF', 'BREAD'], ['LOAF', 'DOUGH'], ['BREAD', 'DOUGH'], ['BUTTER', 'BREAD'], ['BUTTER', 'LOAF'], ['BUTTER', 'STARTER'], ['BUTTER', 'GRAPE'], ['STARTER', 'GRAPE'], ['STARTER', 'APPLE'], ['STARTER', 'BREAD'], ['STARTER', 'LOAF'], ['BURNT', 'TOAST'],   ['BURNT', 'SCORCHING'], ['ORANGE', 'GRAPE'], ['ORANGE', 'APPLE'], ['ROBIN', 'ALICE'], ['PENNY', 'ALICE'], ['BOB', 'ALICE'], ['DATE', 'APPLE'], ['DATE', 'GRAPE'], ['DATE', 'TUESDAY'], ['DATE', 'TICKET'], ['FOREHEAD', 'THUMB'], ['FOREHEAD', 'BALD'], ['KNEE', 'FOREHEAD'], ['KNEE', 'THUMB'], ['SHOE', 'HAT'], ['DOOR', 'CELLAR'],
  ['JUMPER', 'HAT'], ['UNICYCLE', 'KAYAK'], ['UNICYCLE', 'WHEEL'], ['KAYAK', 'WHEEL'], ['FEATHER', 'ROBIN'], ['PENCIL', 'WRITE'], ['PENCIL', 'LETTER'], ['PENCIL', 'DRAFT'], ['ICY', 'SNOWFLAKE'], ['PUFF', 'SNOWFLAKE'], ['WET', 'SPOTLESS'], ['WET', 'BATH'], ['WET', 'DRIP'], ['BATH', 'BUCKET'], ['DRIP', 'SNOWFLAKE'], ['DRIP', 'POUR'], ['DRIP', 'BUCKET'],
  ['LAST', 'NEVER'], ['MOST', 'TINY'], ['MOST', 'LAST'], ['PATH', 'BURROW'], ['PATH', 'UNICYCLE'], ['STORY', 'LETTER'], ['STORY', 'DRAFT'], ['SEED', 'STEM'], ['WOOD', 'BRICK'], ['STEEL', 'BRICK'], ['ROCK', 'STEEL'], ['ROCK', 'BRICK'], ['JAZZ', 'PIANO'], ['FAIL', 'SCHOOLBOY'], ['HAPPY', 'HUNGRY'], ['MERCURY', 'BRONZE'], ['MERCURY', 'STEEL'], ['SUNRISE', 'STEM'], ['LATHER', 'YARN'], ['PASS', 'TICKET'], ['PATH', 'TICKET'], ['GOLF', 'BRONZE'], ['TWENTY', 'FIVER'], ['SEVEN', 'PENNY'], ['CLOUD', 'BREEZE'], ['CLOUD', 'SNOWFLAKE'], ['CLOUD', 'ICY']];
const by = w => S.find(g => g.words.includes(w)), bad = new Set(NOT.map(p => p.map(w => by(w).n).sort((a, b) => a - b).join('-')));
const fit = (a, b) => a.kind !== b.kind && !a.words.some(w => b.words.includes(w)) && !bad.has([a.n, b.n].sort((x, y) => x - y).join('-'));
mp.stitches = {all: S, fit,
  // A board of so many groups, leaving out the ones just played where possible
  deal(count, recent = []) {
    for (let t = 0; t < 400; t++) {
      const got = [];
      for (const g of [...mp.shuffle(S.filter(x => !recent.includes(x.n))), ...mp.shuffle(S.filter(x => recent.includes(x.n)))]) { if (got.every(x => fit(x, g))) got.push(g); if (got.length === count) return got.map(x => x.n); }
    }
    return mp.shuffle(S).slice(0, count).map(x => x.n);
  },
  right: (g, picks) => picks.every((w, i) => w === g.words[i]) || picks.every((w, i) => w === g.words[3 - i])};
})();

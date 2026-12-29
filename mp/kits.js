/* Set the Trap: the word kits. Each kit has four groups of eight words, and you choose four from every group.
   also: words that could pass for another group in the same kit, by group number. These are the decoys, and the
         picker says what each one could pass for.
   may:  weaker cases that aren't pointed out, but still count when the page checks that a board has one right answer.
   Everything here was gone through word by word against all four groups of its kit. */
(() => {
'use strict';
const mp = window.mp = window.mp || {};
const K = [
  {g: [['Fruit', 'a fruit', 'ORANGE LIME PEACH PLUM KIWI MANGO PEAR APPLE'],
       ['Colours', 'a colour', 'OLIVE SALMON SAGE TEAL NAVY MAROON BEIGE INDIGO'],
       ['Fish', 'a fish', 'SOLE PERCH TROUT TUNA COD HADDOCK CARP PIKE'],
       ['Herbs', 'a herb', 'MINT BASIL DILL THYME PARSLEY ROSEMARY OREGANO CHIVES']],
   also: {ORANGE: [1], LIME: [1], PEACH: [1], PLUM: [1], OLIVE: [0], SALMON: [2], SAGE: [3], MINT: [1]}},
  {g: [['Gemstones', 'a gemstone', 'RUBY PEARL JADE AMBER EMERALD DIAMOND TOPAZ GARNET'],
       ['Girls’ names', 'a girl’s name', 'ROSE DAISY VIOLET GRACE ALICE EMMA CHLOE SARAH'],
       ['Flowers', 'a flower', 'POPPY LILY IRIS TULIP DAFFODIL ORCHID PEONY SUNFLOWER'],
       ['Colours', 'a colour', 'TURQUOISE LILAC LAVENDER CRIMSON TEAL BEIGE MAGENTA NAVY']],
   also: {RUBY: [1, 3], PEARL: [1], JADE: [1, 3], AMBER: [1, 3], EMERALD: [3], ROSE: [2, 3], DAISY: [2], VIOLET: [2, 3], POPPY: [1], LILY: [1], IRIS: [1],
     TURQUOISE: [0], LILAC: [2], LAVENDER: [2]}, may: {PEARL: [3], EMERALD: [1], GARNET: [1, 3], TOPAZ: [1, 3], DIAMOND: [1], PEONY: [1, 3], ORCHID: [3], POPPY: [3], IRIS: [3], TULIP: [1], LILAC: [1], LAVENDER: [1]}},
  {g: [['Parts of a shoe', 'part of a shoe', 'HEEL TONGUE SOLE TOE LACE BUCKLE EYELET STRAP'],
       ['Parts of the body', 'part of the body', 'PALM CALF KNEE ELBOW CHIN SHOULDER WRIST NECK'],
       ['Trees', 'a tree', 'ASH ELM OAK PINE BEECH MAPLE WILLOW CEDAR'],
       ['Baby animals', 'a baby animal', 'CUB FOAL LAMB PUPPY KITTEN CHICK JOEY PIGLET']],
   also: {HEEL: [1], TONGUE: [1], SOLE: [1], TOE: [1], PALM: [2], CALF: [3]}},
  {g: [['Dances', 'a dance', 'TANGO FOXTROT SALSA WALTZ RUMBA POLKA SAMBA JIVE'],
       ['The NATO alphabet', 'a NATO letter', 'WHISKEY BRAVO DELTA ECHO HOTEL KILO ZULU SIERRA'],
       ['Dips and sauces', 'a dip', 'HUMMUS KETCHUP MAYO PESTO GRAVY MUSTARD AIOLI TZATZIKI'],
       ['Strong drinks', 'a strong drink', 'VODKA GIN RUM BRANDY TEQUILA COGNAC SCHNAPPS ABSINTHE']],
   also: {TANGO: [1], FOXTROT: [1], SALSA: [2], WHISKEY: [3]}},
  {g: [['Birds', 'a bird', 'DUCK CRANE EAGLE ALBATROSS ROBIN PARROT PIGEON FALCON'],
       ['Golf', 'in golf', 'BIRDIE BOGEY CADDIE FAIRWAY PUTTER TEE BUNKER PAR'],
       ['On a building site', 'on a building site', 'DIGGER LADDER CEMENT HAMMER DRILL BRICKS SHOVEL SCAFFOLD'],
       ['Avoid', 'a way to avoid', 'SKIP DODGE EVADE SHUN DITCH ESCAPE SWERVE SIDESTEP']],
   also: {DUCK: [3], CRANE: [2], EAGLE: [1], ALBATROSS: [1], SKIP: [2]}, may: {DITCH: [2], BIRDIE: [0]}},
  {g: [['Trees', 'a tree', 'HAZEL CHERRY OLIVE ASH OAK BIRCH WILLOW MAPLE'],
       ['Nuts', 'a nut', 'CHESTNUT WALNUT ALMOND PECAN CASHEW PEANUT PISTACHIO MACADAMIA'],
       ['Fruit', 'a fruit', 'FIG BANANA GRAPE MELON PAPAYA RAISIN GUAVA LYCHEE'],
       ['Hair colours', 'a hair colour', 'GINGER BLONDE AUBURN BROWN BLACK GREY SILVER BRUNETTE']],
   also: {HAZEL: [1], CHERRY: [2], OLIVE: [2], CHESTNUT: [0, 3], WALNUT: [0], ALMOND: [0], PECAN: [0], FIG: [0]},
   may: {CASHEW: [0], PISTACHIO: [0], MACADAMIA: [0], PAPAYA: [0], GUAVA: [0], LYCHEE: [0], ASH: [3], HAZEL: [1, 3], CHERRY: [2, 3], WALNUT: [0, 3], BANANA: [0]}},
  {g: [['Computers', 'a computer word', 'MOUSE RAM CHIP COOKIE TABLET SCREEN LAPTOP SERVER'],
       ['Animals', 'an animal', 'PYTHON GOAT TIGER HORSE RABBIT BEAR WOLF OTTER'],
       ['Snacks', 'a snack', 'APPLE CRISPS POPCORN PRETZEL BISCUIT CRACKER DOUGHNUT RAISINS'],
       ['In a medicine cabinet', 'a medicine', 'PILL PLASTER SYRUP BANDAGE CREAM DROPS LOTION ASPIRIN']],
   also: {MOUSE: [1], RAM: [1], CHIP: [2], COOKIE: [2], TABLET: [3], PYTHON: [0], APPLE: [0]}},
  {g: [['Slang for money', 'slang for money', 'BREAD DOUGH CHEDDAR CABBAGE LETTUCE BUCKS QUID MOOLAH'],
       ['At the bakery', 'at the bakery', 'BAGEL BUN SCONE MUFFIN CROISSANT TART ROLL PIE'],
       ['Cheeses', 'a cheese', 'BRIE GOUDA FETA EDAM HALLOUMI PARMESAN RICOTTA STILTON'],
       ['Vegetables', 'a vegetable', 'CARROT LEEK ONION TURNIP SPINACH PEAS CELERY BROCCOLI']],
   also: {BREAD: [1], DOUGH: [1], CHEDDAR: [2], CABBAGE: [3], LETTUCE: [3]}, may: {ROLL: [0]}},
  {g: [['Weather', 'weather', 'HAIL LIGHTNING SNOW FOG SLEET THUNDER DRIZZLE GALE'],
       ['Ways to say hello', 'a way to say hello', 'WAVE GREET NOD SALUTE BOW WELCOME HUG HANDSHAKE'],
       ['In the sea', 'in the sea', 'CURRENT TIDE SURF REEF CORAL FOAM BUOY SEAWEED'],
       ['Electricity', 'something electric', 'VOLT SOCKET PLUG FUSE SWITCH WIRE BATTERY CABLE']],
   also: {HAIL: [1], LIGHTNING: [3], WAVE: [2], CURRENT: [3]}},
  {g: [['Keys on a keyboard', 'on a keyboard', 'ESCAPE HOME CONTROL SHIFT DELETE ENTER SPACE TAB'],
       ['Ways to leave', 'a way to leave', 'EXIT FLEE DEPART RUN VANISH SCRAM RETREAT GO'],
       ['Places to live', 'a place to live', 'HOUSE FLAT CABIN COTTAGE VILLA IGLOO STUDIO MANSION'],
       ['Be in charge', 'being in charge', 'COMMAND RULE MANAGE GOVERN LEAD DIRECT REIGN OVERSEE']],
   also: {ESCAPE: [1], HOME: [2], CONTROL: [3], COMMAND: [0], RUN: [3]}, may: {RETREAT: [2], SHIFT: [1]}},
  {g: [['Punctuation', 'punctuation', 'COLON DASH BRACKET COMMA HYPHEN SLASH PERIOD QUOTE'],
       ['Go fast', 'a way to go fast', 'BOLT SPRINT RACE HURRY RUSH GALLOP SPEED ZOOM'],
       ['Inside the body', 'inside the body', 'LIVER KIDNEY HEART LUNG BRAIN STOMACH BLADDER SPLEEN'],
       ['In a toolbox', 'in a toolbox', 'SCREW NAIL HINGE WASHER RIVET HOOK SPANNER PLIERS']],
   also: {COLON: [2], DASH: [1], BRACKET: [3], BOLT: [3]}},
  {g: [['Planets', 'a planet', 'MERCURY VENUS MARS SATURN JUPITER NEPTUNE EARTH URANUS'],
       ['Roman gods', 'a Roman god', 'APOLLO JUNO CUPID VULCAN BACCHUS MINERVA DIANA JANUS'],
       ['Metals', 'a metal', 'GOLD SILVER IRON COPPER TIN ZINC LEAD NICKEL'],
       ['Space missions', 'a space mission', 'VOYAGER SPUTNIK GEMINI CASSINI SOYUZ HUBBLE ROSETTA SKYLAB']],
   also: {MERCURY: [1, 2, 3], VENUS: [1], MARS: [1], SATURN: [1], JUPITER: [1], NEPTUNE: [1], APOLLO: [3], JUNO: [3]}, may: {URANUS: [1]}},
  {g: [['Hit', 'a way to hit', 'PUNCH SOCK BELT SLAP SMACK WHACK THUMP WALLOP'],
       ['Clothes', 'clothing', 'SHIRT SKIRT JACKET SCARF COAT VEST GLOVE TROUSERS'],
       ['Drinks at a party', 'a drink', 'COCKTAIL BEER WINE CIDER LEMONADE COLA CHAMPAGNE JUICE'],
       ['Things that fly', 'a flying thing', 'BAT WASP MOTH BEE OWL KITE ROCKET GLIDER']],
   also: {PUNCH: [2], SOCK: [1], BELT: [1], BAT: [0]}},
  {g: [['___ball', 'before “ball”', 'FOOT HAND EYE SNOW BASKET BASE MEAT CANNON'],
       ['Parts of the body', 'part of the body', 'CHEST ARM LEG NOSE EAR KNEE SHOULDER THUMB'],
       ['Weather', 'weather', 'THUNDER RAIN FOG HAIL WIND STORM SLEET DRIZZLE'],
       ['Things to keep stuff in', 'a container', 'BOX CRATE DRAWER BUCKET SACK BARREL JAR TIN']],
   also: {FOOT: [1], HAND: [1], EYE: [1], SNOW: [2], BASKET: [3], CHEST: [3], THUNDER: [0]}}
];
mp.kits = K.map((k, n) => {
  const groups = k.g.map(([name, as, words]) => ({name, as, words: words.split(' ')})), home = {}, fits = {};
  groups.forEach((g, i) => g.words.forEach(w => { home[w] = i; }));
  Object.keys(home).forEach(w => { fits[w] = [...new Set([home[w], ...((k.also || {})[w] || []), ...((k.may || {})[w] || [])])]; });
  return {n, groups, home, fits, also: k.also || {}};
});
// Two groups can swap words when a chosen word of each could go in the other, or round a longer loop. Such a board has
// more than one right answer. Returns the words of one such loop, or null when the board is fair.
mp.loop = (kit, picks) => {
  const via = [0, 1, 2, 3].map(() => ({}));
  picks.forEach((ws, i) => ws.forEach(w => kit.fits[w].forEach(j => { if (j !== i && !via[i][j]) via[i][j] = w; })));
  const seen = [0, 0, 0, 0], path = [];
  const visit = i => {
    seen[i] = 1;
    path.push(i);
    for (const j of Object.keys(via[i]).map(Number)) {
      if (seen[j] === 1) return path.slice(path.indexOf(j)).map((a, k, c) => via[a][c[(k + 1) % c.length]]);
      if (!seen[j]) { const r = visit(j); if (r) return r; }
    }
    path.pop();
    seen[i] = 2;
    return null;
  };
  for (let i = 0; i < 4; i++) if (!seen[i]) { const r = visit(i); if (r) return r; }
  return null;
};
})();

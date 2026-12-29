/* The Hoodwinker: the boards a team solves together. They're hard on purpose, and most groups have more than four words that
   could go in them.
   also: words that could pass for another group on the same board, by group number. The Hoodwinker's computer players use these,
         and so does the check that every board has one right answer. */
(() => {
'use strict';
const mp = window.mp = window.mp || {};
const B = [
  {g: [['Has a crust', 'EARTH BREAD PIE PIZZA'], ['Planets', 'VENUS SATURN NEPTUNE URANUS'], ['Metals', 'MERCURY TIN LEAD IRON'], ['For walking the dog', 'COLLAR WHISTLE BALL TREAT']],
   also: {EARTH: [1], MERCURY: [1], LEAD: [3]}},
  {g: [['Shades of pink', 'SALMON CORAL ROSE BLUSH'], ['Fish', 'PIKE PERCH BREAM HAKE'], ['Went up', 'CLIMBED SOARED MOUNTED SCALED'], ['Go red', 'FLUSH REDDEN COLOUR GLOW']],
   also: {SALMON: [1], ROSE: [2], BLUSH: [3]}},
  {g: [['Hiding a body part', 'CHIPS FARM MACHINE EARTH'], ['At a casino', 'CARDS DICE ROULETTE SLOTS'], ['Pub food', 'PIE BURGER SCAMPI STEAK'], ['Planets', 'MARS VENUS JUPITER SATURN']],
   also: {CHIPS: [1, 2], MACHINE: [1], EARTH: [3]}},
  {g: [['Sound like letters', 'TEA SEA BEE EYE'], ['Drinks', 'COFFEE MILK SQUASH JUICE'], ['Insects', 'ANT WASP MOTH FLY'], ['On your face', 'NOSE LIPS CHIN CHEEK']],
   also: {TEA: [1], BEE: [2], EYE: [3]}},
  {g: [['___cake', 'CHEESE CUP PAN CARROT'], ['On a kitchen shelf', 'PLATE BOWL GLASS JUG'], ['Vegetables', 'LEEK SWEDE RADISH PARSNIP'], ['In the bathroom', 'SPONGE SOAP TOWEL FLANNEL']],
   also: {CUP: [1], PAN: [1], CARROT: [2], SPONGE: [0]}},
  {g: [['Names', 'DREW GRANT PAT FRANK'], ['Steal', 'ROB NICK PINCH SWIPE'], ['Throw', 'CHUCK TOSS LOB SLING'], ['Honest', 'OPEN DIRECT BLUNT PLAIN']],
   also: {FRANK: [3], ROB: [0], NICK: [0], CHUCK: [0]}},
  {g: [['___fish', 'CLOWN JELLY CAT SWORD'], ['In a circus act', 'ACROBAT JUGGLER TRAPEZE TIGHTROPE'], ['At a birthday party', 'CAKE BALLOONS CANDLES PRESENTS'], ['Pets', 'HAMSTER GERBIL BUDGIE TORTOISE']],
   also: {CLOWN: [1, 2], JELLY: [2], CAT: [3]}},
  {g: [['Has wings', 'PLANE ANGEL THEATRE HOSPITAL'], ['At the airport', 'RUNWAY GATE PILOT LUGGAGE'], ['On a Christmas tree', 'BAUBLE TINSEL LIGHTS STAR'], ['Buildings in town', 'MUSEUM SCHOOL CHURCH STATION']],
   also: {PLANE: [1], ANGEL: [2], THEATRE: [3], HOSPITAL: [3]}},
  {g: [['Make a new word backwards', 'STRESSED DRAW STAR PARTS'], ['Not relaxed', 'TENSE ANXIOUS NERVOUS UPTIGHT'], ['No winner', 'TIE DEADLOCK SQUARE EVEN'], ['In the night sky', 'MOON COMET METEOR PLANET']],
   also: {STRESSED: [1], DRAW: [2], STAR: [3]}},
  {g: [['Card games', 'BRIDGE SNAP POKER WHIST'], ['Ways across water', 'FORD FERRY TUNNEL CAUSEWAY'], ['Car makers', 'SEAT FIAT HONDA JAGUAR'], ['Places to sit', 'STOOL BENCH SOFA PEW']],
   also: {BRIDGE: [1], FORD: [2], SEAT: [3]}},
  {g: [['Units of measurement', 'FOOT YARD STONE POUND'], ['In the garden', 'LAWN PATIO SHED DECKING'], ['Parts of a fruit', 'PIP PEEL CORE FLESH'], ['Hit again and again', 'THUMP HAMMER BATTER BASH']],
   also: {YARD: [1], STONE: [2], POUND: [3]}},
  {g: [['Hats', 'BOWLER COWBOY PANAMA HARD'], ['In cricket', 'WICKET STUMPS UMPIRE INNINGS'], ['In a western', 'SHERIFF SALOON OUTLAW BANDIT'], ['Countries', 'CANADA MEXICO BRAZIL PERU']],
   also: {BOWLER: [1], COWBOY: [2], PANAMA: [3]}},
  {g: [['Nuts', 'ALMOND HAZELNUT PISTACHIO MACADAMIA'], ['Countries', 'BRAZIL TURKEY CHILE NORWAY'], ['On a Christmas dinner', 'SPROUTS GRAVY STUFFING HAM'], ['Horse colours', 'CHESTNUT BAY ROAN DUN']],
   also: {BRAZIL: [0], TURKEY: [2], CHESTNUT: [0, 2]}},
  {g: [['Dogs', 'POODLE PUG SETTER BEAGLE'], ['How you sound with a cold', 'HUSKY HOARSE CROAKY GRUFF'], ['Olympic athletes', 'BOXER SPRINTER ROWER FENCER'], ['On a computer screen', 'POINTER WINDOW ICON CURSOR']],
   also: {HUSKY: [0], BOXER: [0], POINTER: [0]}},
  {g: [['Greens', 'OLIVE LIME FOREST MOSS'], ['Herbs', 'MINT SAGE BASIL DILL'], ['Gemstones', 'EMERALD JADE OPAL RUBY'], ['On a pizza', 'CHEESE TOMATO HAM MUSHROOM']],
   also: {OLIVE: [3], MINT: [0], SAGE: [0], EMERALD: [0], JADE: [0], BASIL: [3]}},
  {g: [['Has keys', 'PIANO MAP COMPUTER CARETAKER'], ['Instruments', 'CELLO TRUMPET HARP DRUM'], ['In a classroom', 'GLOBE DESK CHALK RULER'], ['Works at a school', 'TEACHER HEAD COOK NURSE']],
   also: {PIANO: [1], MAP: [2], COMPUTER: [2], CARETAKER: [3]}},
  {g: [['Has teeth', 'COMB SAW ZIP SHARK'], ['Tools', 'CHISEL DRILL PLIERS WRENCH'], ['On a coat', 'BUTTON POCKET HOOD LINING'], ['In the sea', 'SQUID LOBSTER CORAL KELP']],
   also: {SAW: [1], ZIP: [2], SHARK: [3]}},
  {g: [['Black___', 'BOARD BIRD MAIL BERRY'], ['In the post', 'PARCEL STAMP LETTER POSTCARD'], ['For going surfing', 'WAVE WETSUIT BEACH WAX'], ['In the sky', 'CLOUD KITE PLANE SUN']],
   also: {BOARD: [2], BIRD: [3], MAIL: [1]}}
];
mp.boards = B.map((b, n) => {
  const groups = b.g.map(([name, words]) => ({name, words: words.split(' ')})), home = {}, fits = {};
  groups.forEach((g, i) => g.words.forEach(w => { home[w] = i; fits[w] = [i, ...(b.also[w] || [])]; }));
  return {n, groups, also: b.also, home, fits};
});
})();

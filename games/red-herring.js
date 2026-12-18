/* Red Herring: sort sixteen words into four groups of four.
   Registers itself on window.Corkboard.games; the site calls mount(root, opts) and gets back {go, state, destroy}. */
(() => {
'use strict';
const P = [
  [['Weather','RAIN SNOW SLEET FOG'],['Citrus fruits','ORANGE GRAPEFRUIT TANGERINE KUMQUAT'],['___ bean','BROAD RUNNER BAKED JELLY'],['___stone','HAIL LIME KIDNEY CORNER']],
  [['Freshwater fish','TROUT PIKE CARP PERCH'],['Film genres','THRILLER WESTERN HORROR MYSTERY'],['Look over quickly','SKIM SCAN BROWSE GLANCE'],['Hidden countries','SCUBA PIRANHA PERUSE ROMANCE']],
  [['Dairy products','MILK CHEESE CREAM YOGHURT'],['Mythical creatures','UNICORN GRIFFIN PHOENIX HYDRA'],['Chinese zodiac animals','RAT OX PIG ROOSTER'],['___fly','BUTTER DRAGON HORSE FIRE']],
  [['Question words','WHO WHAT WHERE WHEN'],['Meals','BRUNCH LUNCH SUPPER DINNER'],['Female animals','SOW MARE HEN VIXEN'],['Sound like letters','WHY TEA EWE BEE']],
  [['Spices','CINNAMON NUTMEG CLOVE SAFFRON'],['Leafy greens','KALE LETTUCE SPINACH CHARD'],['Flooring','TILE PARQUET LINOLEUM LAMINATE'],['Starts with a vehicle','CABBAGE VANILLA CARPET TRAMPOLINE']],
  [['Capital cities','OSLO CAIRO ATHENS ROME'],['Dances','WALTZ SALSA RUMBA POLKA'],['Shakespeare title roles','HAMLET OTHELLO MACBETH LEAR'],['NATO alphabet','FOXTROT ROMEO LIMA KILO']],
  [['Shellfish','OYSTER CLAM SCALLOP COCKLE'],['Rubbish','LITTER TRASH GARBAGE REFUSE'],['Conceited','SMUG ARROGANT BOASTFUL COCKY'],['Sound like body parts','MUSSEL WASTE VAIN NAVAL']],
  [['Units of length','INCH YARD FURLONG METRE'],['Kinds of sugar','CASTER ICING DEMERARA BROWN'],['Tacky','GAUDY KITSCH CHEESY TAWDRY'],['Fruit anagrams','MILE LUMP CHEAP LEMON']],
  [['Spirits','RUM VODKA BRANDY TEQUILA'],['Fireside kit','TONGS BELLOWS GRATE SHOVEL'],['Virtues','FAITH HOPE CHARITY PRUDENCE'],['Card games','POKER PATIENCE GIN SNAP']],
  [['Currencies','YEN RAND PESO RUPEE'],['Past tenses','SANG DRANK SWAM RANG'],['In addition','ALSO BESIDES LIKEWISE MOREOVER'],['Sound like numbers','WON TOO FOR ATE']],
  [['Stoppers','BUNG PLUG CAP LID'],['Bowling terms','STRIKE SPARE GUTTER FRAME'],['Take a ___','NAP HINT BOW SEAT'],['European cities','SPLIT CORK BATH NICE']],
  [['Snakes','COBRA VIPER MAMBA ADDER'],['Gemstones','EMERALD SAPPHIRE TOPAZ OPAL'],['SI units','NEWTON JOULE KELVIN HERTZ'],['Programming languages','PYTHON RUBY PASCAL JAVA']],
  [['Drinking vessels','MUG GLASS BEAKER TUMBLER'],['Sea fish','COD HADDOCK PLAICE HALIBUT'],['Punctuation','COMMA COLON HYPHEN APOSTROPHE'],['___board','CUP SKATE DASH KEY']],
  [['Parts of a rose','PETAL STEM BUD HIP'],['Newspaper titles','TIMES POST MIRROR GUARDIAN'],['Bears','GRIZZLY POLAR SLOTH SUN'],['Starts with a god','THORN PANDA HERALD MARSHAL']],
  [['Furniture','DESK SOFA STOOL BENCH'],['Exercises','SQUAT PLANK BURPEE CRUNCH'],['Baby gear','COT PRAM BIB RATTLE'],['Body part plus a letter','CHAIR LUNGE CRIB SNAIL']],
  [['Units of weight','POUND OUNCE GRAM TONNE'],['How often','ALWAYS SELDOM RARELY NEVER'],['Teeth','INCISOR MOLAR FANG TUSK'],['Hidden numbers','CANINE OFTEN STONE FREIGHT']],
  [['Brass instruments','TRUMPET TUBA TROMBONE CORNET'],['Nordic nationalities','DANISH SWEDISH FINNISH NORWEGIAN'],['Breakfast','CEREAL PORRIDGE MUESLI CROISSANT'],['French ___','HORN TOAST POLISH PRESS']],
  [['Fight','SPAR BRAWL WRESTLE SCRAP'],['Yearn','LONG ACHE HANKER ITCH'],['Smarten up','TIDY NEATEN GROOM PREEN'],['Trees','PINE SPRUCE BOX PLANE']],
  [['Garments','TUNIC ROBE SARI KIMONO'],['Soothing rubs','SALVE LOTION OINTMENT GEL'],['Teachers','MENTOR COACH LECTURER PROFESSOR'],['Animal anagrams','TOGA BALM TUTOR SNEAK']],
  [['Crack ___','JOKE WHIP SMILE CODE'],['Set ___','TABLE ALARM SAIL RECORD'],['Keep ___','SECRET DIARY SCORE PROMISE'],['Break ___','NEWS BANK SPELL SWEAT']],
  [['Things you fly','KITE FLAG DRONE GLIDER'],['Birds','ROBIN STARLING CRANE PLOVER'],['Quick','SWIFT RAPID BRISK NIMBLE'],['___craft','AIR SPACE HOVER WITCH']],
  [['Dog breeds','BEAGLE POODLE SETTER BOXER'],['Sportspeople','SKIER JOCKEY ROWER GOLFER'],['Hints','TIP CLUE NUDGE POINTER'],['Hidden fish','SOLEMN FORTUNATE DARLING ARRAY']],
  [['Chemical elements','NICKEL NEON ARGON KRYPTON'],['Ducks','MALLARD EIDER WIGEON TEAL'],['Shades of blue','AZURE CERULEAN COBALT SKY'],['___ seal','WAX ELEPHANT HARP NAVY']],
  [['Grand ___','PIANO CANYON SLAM PRIX'],['Things with keys','LOCK TYPEWRITER LAPTOP FLUTE'],['Things with scales','FISH PANGOLIN CROCODILE MAP'],['Things you draw','CURTAINS BLOOD SWORD BREATH']],
  [['British rivers','THAMES TRENT SEVERN TWEED'],['Fabrics','DENIM VELVET SATIN SILK'],['Wedding anniversaries','PAPER CRYSTAL PEARL DIAMOND'],['Cut ___','DEAL CORNERS TEETH CLASS']],
  [['Board games','CHESS LUDO DRAUGHTS BACKGAMMON'],['Danger','PERIL HAZARD MENACE RISK'],['Leave','EXIT DEPART QUIT GO'],['Hidden insects','PANTRY MOTHER BEETROOT LICENCE']],
  [['Footwear','CLOG SANDAL SLIPPER MOCCASIN'],['Hats','BERET FEDORA TRILBY BONNET'],['Car parts','BUMPER WING EXHAUST BOOT'],['On a cricket field','BATTER FIELDER UMPIRE BOWLER']],
  [['Seeds','POPPY SUNFLOWER PUMPKIN CARAWAY'],['Tempo markings','ADAGIO LARGO ANDANTE ALLEGRO'],['Magic words','ABRACADABRA ALAKAZAM PRESTO SESAME'],['Hidden trees','CLOAK HELMET FIRST SPINE']],
  [['Breads','BAGEL BAGUETTE NAAN BRIOCHE'],['Laze about','LOUNGE IDLE LOLL LOAF'],['___nut','DOUGH COCO PEA HAZEL'],['Head, in slang','NOODLE BEAN NOGGIN NUT']],
  [['Mystery words','ALIBI MOTIVE CULPRIT SLEUTH'],['Catch sight of','SPOT GLIMPSE OBSERVE WITNESS'],['Mistrust','DOUBT QUESTION DISTRUST SUSPECT'],['Sound like vegetables','LEAK BEAT MAZE CARAT']],
  [['Boats','YACHT FERRY CANOE DINGHY'],['Pull','TOW HAUL YANK TUG'],['Push','SHOVE JOSTLE ELBOW BARGE'],['Eye___','SHADOW LINER LASH SIGHT']],
  [['Greek letters','ALPHA SIGMA OMEGA LAMBDA'],['Landforms','FJORD MESA PLATEAU DELTA'],['A tiny amount','JOT SHRED TRACE IOTA'],['___ ray','STING MANTA DEATH GAMMA']],
  [['Keyboard keys','TAB ENTER DELETE INSERT'],['Run away','BOLT SCARPER ABSCOND ESCAPE'],['Work period','STINT TURN SESSION SHIFT'],['Power','COMMAND AUTHORITY SWAY CONTROL']],
  [['Kitchen appliances','OVEN TOASTER FRIDGE BLENDER'],['Parties','GALA SOIREE RAVE MIXER'],['___ gown','NIGHT DRESSING WEDDING BALL'],['___ drum','EAR SNARE BASS KETTLE']],
  [['Zodiac signs','ARIES VIRGO PISCES SCORPIO'],['Greek gods','HERMES ATHENA HADES POSEIDON'],['Space programmes','VOSTOK GEMINI APOLLO ARTEMIS'],['Hidden metals','MARIGOLD DESTINY MISLEAD IRONIC']],
  [['Cooking methods','BAKE BOIL BRAISE SIMMER'],['Steal','PINCH NICK SWIPE POACH'],['Criticise harshly','SLATE KNOCK PAN ROAST'],['Question closely','QUIZ PROBE INTERROGATE GRILL']],
  [['In a wallet','CASH RECEIPT PHOTO COUPON'],['Penalties','FINE FORFEIT SANCTION TICKET'],['Walk heavily','STOMP TRUDGE PLOD STAMP'],['Ends with an animal','DRAPE KITCHEN SCOWL DIAGRAM']],
  [['Tennis terms','DEUCE VOLLEY SERVE LET'],['Fondness','AFFECTION PASSION DEVOTION LOVE'],['Demonstrations','MARCH PROTEST VIGIL RALLY'],['Experts','WHIZZ MAESTRO VIRTUOSO ACE']],
  [['Rulers','TSAR SULTAN EMPEROR PHARAOH'],['Chess pieces','ROOK BISHOP PAWN QUEEN'],['Things with teeth','COMB SAW ZIP COG'],['Silent K','KNIFE KNEE KNACK KNIGHT']],
  [['Flowers','TULIP DAISY ORCHID ROSE'],['Fish','ANCHOVY SPRAT PILCHARD MULLET'],['___house','GREEN WARE FARM LIGHT'],['Red ___','TAPE ALERT HANDED HERRING']]
].map(p => p.map(([n, w]) => [n, w.split(' ')]));

const EMO = ['🟨', '🟦', '🟧', '🟪'];
const KEY = 'red-herring-v1';
// Red Herring was called Common Thread until December 2026: carry over progress saved under the old key.
try { const old = localStorage.getItem('common-thread-v1'); if (old !== null && localStorage.getItem(KEY) === null) localStorage.setItem(KEY, old); } catch (e) {}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ICON = (name, alt = '') => (window.Corkboard && window.Corkboard.icon && window.Corkboard.icon(name)) || alt;
const gOf = (i, w) => P[i].findIndex(gr => gr[1].includes(w));
const rng = seed => { let s = seed % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; };
const shuffle = (a, r = Math.random) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function fresh(i, random) {
  const words = P[i].flatMap(gr => gr[1]);
  let order, n = 0;
  do { order = shuffle(words.slice(), random ? Math.random : rng(7919 * (i + 1) + n)); n++; }
  while (n < 40 && [0, 1, 2, 3].some(r => new Set(order.slice(r * 4, r * 4 + 4).map(w => gOf(i, w))).size === 1));
  return {order, solved: [], mistakes: 0, guesses: [], wrong: [], status: 'play'};
}
function valid(x, i) {
  if (!x || !Array.isArray(x.order) || !Array.isArray(x.solved) || !Array.isArray(x.guesses) || !Array.isArray(x.wrong)) return false;
  if (!Number.isInteger(x.mistakes) || !['play', 'won', 'lost'].includes(x.status)) return false;
  const seen = x.order.concat(...x.solved.map(k => P[i][k] ? P[i][k][1] : ['?']));
  return seen.length === 16 && P[i].flatMap(gr => gr[1]).every(w => seen.includes(w));
}
function readStore(saved) {
  let s = saved && typeof saved === 'object' && saved.games ? saved : null;
  if (!s) { try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; } }
  if (!s || typeof s !== 'object' || !s.games || typeof s.games !== 'object') return {current: 0, games: {}};
  return {current: Number.isInteger(s.current) ? s.current : 0, games: s.games};
}

const TEMPLATE = `
<div class="rh">
  <div class="rh-wrap">
    <header class="rh-top">
      <div class="rh-title"><h1>Red Herring</h1></div>
      <nav class="rh-nav" aria-label="Cases">
        <button class="rh-chip" data-act="prev" type="button" aria-label="Previous case">${ICON('prev', '‹')}</button>
        <button class="rh-chip" data-act="files" type="button">No. 1 ${ICON('down', '▾')}</button>
        <button class="rh-chip" data-act="next" type="button" aria-label="Next case">${ICON('next', '›')}</button>
      </nav>
      <button class="rh-chip rh-help" data-act="help" type="button" aria-label="How to play">${ICON('help', '?')}</button>
    </header>
    <p class="rh-lede" data-ref="lede">Sort the cards into four groups of four.</p>
    <div class="rh-stage">
      <div class="rh-toast" data-ref="toast" role="status" aria-live="polite"></div>
      <div class="rh-board" data-ref="board" role="group" aria-label="Puzzle board"></div>
      <svg class="rh-string" data-ref="string" aria-hidden="true" hidden><path/><path/></svg>
      <div class="rh-stamp" data-ref="stamp" aria-hidden="true" hidden><div><b>Case closed</b><small data-ref="stampNo">No. 1</small></div></div>
      <svg class="rh-defs" aria-hidden="true" focusable="false"><filter id="rh-ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="11" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3.2 2.75" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter></svg>
    </div>
    <div class="rh-mist">Mistakes remaining <span class="rh-sr" data-ref="mleft">4</span><span class="rh-pins" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>
    <div class="rh-ctrl" data-ref="play">
      <button class="rh-btn" data-act="shuffle" type="button">${ICON('shuffle')}Shuffle</button>
      <button class="rh-btn" data-act="deselect" type="button" disabled>Deselect all</button>
      <button class="rh-btn rh-go" data-act="submit" type="button" disabled>Submit</button>
    </div>
    <div class="rh-ctrl" data-ref="after" hidden>
      <button class="rh-btn rh-go" data-act="result" type="button">See result</button>
      <button class="rh-btn" data-act="again" type="button">Play again</button>
      <button class="rh-btn" data-act="next" type="button">Next case</button>
    </div>
  </div>

  <dialog class="rh-dialog" data-ref="how" aria-labelledby="rh-howT">
    <div class="rh-sheet">
      <button class="rh-x" data-act="close" type="button" aria-label="Close">${ICON('close', '×')}</button>
      <h2 id="rh-howT">How to play</h2>
      <p>Sort the sixteen cards into four groups of four. Each group has something in common.</p>
      <ul>
        <li>Tap four cards, then press <b>Submit</b>. A right guess ties that group together with red string.</li>
        <li>You have four pins, and each wrong guess costs one. <b>One away</b> means three of your four belong together.</li>
        <li>Some links are plain, like garden birds. Others are sneakier, like hidden words, sound-alikes, anagrams, or words that go in front of another word. A card might seem to fit two groups, but every puzzle has only one solution.</li>
      </ul>
      <div class="rh-ex rh-l1"><b>Garden birds</b><span>Robin, wren, finch, crow</span></div>
      <div class="rh-ex rh-l4"><b>___cake</b><span>Pan, cheese, fish, sponge</span></div>
      <div class="rh-scale" aria-hidden="true"><i class="rh-l1"></i><i class="rh-l2"></i><i class="rh-l3"></i><i class="rh-l4"></i></div>
      <div class="rh-scale-t"><span>Straightforward</span><span>Devious</span></div>
      <p class="rh-small">There are ${P.length} cases. Your progress is saved in this browser.</p>
    </div>
  </dialog>

  <dialog class="rh-dialog" data-ref="result" aria-labelledby="rh-rT">
    <div class="rh-sheet">
      <button class="rh-x" data-act="close" type="button" aria-label="Close">${ICON('close', '×')}</button>
      <h2 id="rh-rT" data-ref="rTitle">Case closed</h2>
      <p data-ref="rText"></p>
      <div class="rh-rows" data-ref="rows" role="img" aria-label="Your guesses, one row per guess"></div>
      <div class="rh-ctrl">
        <button class="rh-btn rh-go" data-act="copy" type="button">${ICON('copy')}Copy result</button>
        <button class="rh-btn" data-act="next-close" type="button">Next case</button>
      </div>
      <textarea class="rh-copybox" data-ref="copyBox" rows="6" readonly hidden aria-label="Result to copy"></textarea>
      <p class="rh-again"><button class="rh-link" data-act="again-close" type="button">Play this case again</button></p>
    </div>
  </dialog>

  <dialog class="rh-dialog" data-ref="files" aria-labelledby="rh-fT">
    <div class="rh-sheet">
      <button class="rh-x" data-act="close" type="button" aria-label="Close">${ICON('close', '×')}</button>
      <h2 id="rh-fT">Case files</h2>
      <p data-ref="tally"></p>
      <div class="rh-files" data-ref="fileGrid"></div>
      <p class="rh-key"><span>✓ solved</span><span>✗ unsolved</span><span>• in progress</span></p>
    </div>
  </dialog>
</div>`;

function mount(root, opts = {}) {
  // opts.daily, when set, plays a daily case checked on the server: {number, load(), guess(words), lede(state), note(state), boardHref, saveKey}
  const daily = opts.daily || null;
  root.innerHTML = TEMPLATE;
  const ref = n => root.querySelector(`[data-ref="${n}"]`), act = n => root.querySelector(`[data-act="${n}"]`);
  const board = ref('board'), toastEl = ref('toast'), pins = [...root.querySelectorAll('.rh-pins i')];
  const stage = root.querySelector('.rh-stage'), stampEl = ref('stamp'), stringEl = ref('string');
  const howD = ref('how'), resD = ref('result'), filesD = ref('files');
  const ctx = document.createElement('canvas').getContext('2d');
  const wait = ms => new Promise(r => setTimeout(r, reduced() ? 0 : ms));
  let store = daily ? null : readStore(opts.saved), cur = 0, g = null, sel = [], busy = false, alive = true, tt = 0, raf = 0, party = null;
  const F = (window.Corkboard || {}).feel || null;   // springy movements, when Motion loaded
  let armT = 0;
  const cue = (kind, o) => { const c = (window.Corkboard || {}).cue; if (c) c(kind, o); };   // the buzz and the sound for a moment (site/press.js)
  let pinsShown = null;   // pins on show; null after a new case starts, so its pins appear without falling
  let D = null;   // the groups on the board: P[cur] in practice; in a daily case, each group arrives from the server once it is found
  // Today's daily is "Red herring of the day"; an older one keeps its number.
  const dayName = daily ? (daily.today ? 'Red herring of the day' : `Daily No. ${daily.number}`) : '';
  const label = () => daily ? dayName : `No. ${cur + 1}`;
  if (daily) {
    root.querySelector('.rh-nav').outerHTML = `<nav class="rh-nav" aria-label="Daily case"><a class="rh-chip rh-daychip" href="#daily">${dayName}</a></nav>`;
    ref('after').innerHTML = `<button class="rh-btn rh-go" data-act="result" type="button">See result</button><a class="rh-btn" href="${daily.boardHref}">Leaderboard</a><a class="rh-btn" href="#daily">All dailies</a>`;
    act('next-close').outerHTML = `<a class="rh-btn" href="${daily.boardHref}">Leaderboard</a>`;
    root.querySelector('.rh-again').hidden = true;
    ref('lede').hidden = true;   // until the case arrives: an older daily gets a line, today's gets none
    howD.querySelector('.rh-small').textContent = 'There’s a new daily case every day at midnight.';
    ref('rText').insertAdjacentHTML('afterend', '<p class="rh-note" data-ref="rNote" hidden></p>');
  }

  function game(i) {
    let x = store.games[i + 1];
    if (!valid(x, i)) x = store.games[i + 1] = fresh(i);
    if (x.status === 'lost' && x.solved.length < 4) { x.solved.push(...[0, 1, 2, 3].filter(k => !x.solved.includes(k))); x.order = []; }
    return x;
  }
  function dailySaves() { try { const s = JSON.parse(localStorage.getItem('corkboard-daily-v1')); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } }
  function save() {
    if (!daily) {
      try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {}
      if (opts.onSave) opts.onSave(store);
      return;
    }
    if (!g) return;
    const all = dailySaves();
    delete all[daily.saveKey];
    all[daily.saveKey] = {order: g.order};
    const keys = Object.keys(all);
    keys.slice(0, Math.max(0, keys.length - 14)).forEach(k => delete all[k]);
    try { localStorage.setItem('corkboard-daily-v1', JSON.stringify(all)); } catch (e) {}
  }

  function fit() {
    const cards = board.querySelectorAll('.rh-card');
    if (!cards.length) return;
    const cs = getComputedStyle(cards[0]), base = parseFloat(cs.fontSize), room = cards[0].clientWidth - 10;
    if (!(room > 0)) return;
    ctx.font = `700 ${base}px ${cs.fontFamily}`;
    cards.forEach(c => {
      const s = c.firstElementChild, t = s.textContent;
      const w = ctx.measureText(t).width + t.length * base * 0.02;
      s.style.fontSize = w > room ? Math.max(10, Math.floor(base * room / w * 10) / 10) + 'px' : '';
    });
  }
  function bandHTML(k, isNew) {
    const [name, words] = D[k];
    return `<div class="rh-band rh-l${k + 1}${isNew ? ' rh-fresh' : ''}" role="group" aria-label="${name}: ${words.join(', ')}"><svg class="rh-thread" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 3Q50 13 100 3"/></svg><i class="rh-tack" aria-hidden="true"></i><i class="rh-tack rh-r" aria-hidden="true"></i><b>${name}</b><span>${words.join(', ')}</span></div>`;
  }
  function render(newBand = -1) {
    if (!g) return;
    board.innerHTML = g.solved.map(k => bandHTML(k, k === newBand)).join('') +
      g.order.map(w => `<button type="button" class="rh-card" data-w="${w}" aria-pressed="${sel.includes(w)}"><span>${w}</span></button>`).join('');
    if (newBand > -1 && F) F.land(board.querySelector('.rh-fresh'));
    fit();
    meta();
  }
  function meta() {
    const done = !!g && g.status !== 'play', left = 4 - (g ? g.mistakes : 0);
    if (!party && g) {
      stampEl.hidden = g.status !== 'won';
      stampEl.classList.toggle('rh-set', g.status === 'won');
      ref('stampNo').textContent = `${label()}${g.mistakes ? '' : ' · Perfect'}`;
      drawString();
    }
    const was = pinsShown;
    pinsShown = left;
    pins.forEach((p, k) => {
      if (k >= left && was !== null && k < was && F && !p.dataset.falling) {
        p.dataset.falling = '1';
        F.drop(p, () => { delete p.dataset.falling; p.classList.toggle('rh-gone', k >= pinsShown); });
      } else if (!p.dataset.falling) p.classList.toggle('rh-gone', k >= left);
    });
    ref('mleft').textContent = String(left);
    ref('play').hidden = done;
    ref('after').hidden = !done;
    act('submit').disabled = !g || busy || sel.length !== 4;
    act('deselect').disabled = !g || busy || !sel.length;
    act('shuffle').disabled = !g || busy;
    const f = act('files');
    if (!f) return;
    f.innerHTML = `No. ${cur + 1} ${ICON('down', '▾')}`;
    f.setAttribute('aria-label', `Case ${cur + 1} of ${P.length}, choose a case`);
  }
  function flip(change, how) {
    const before = new Map();
    board.querySelectorAll('.rh-card').forEach(el => before.set(el.dataset.w, el.getBoundingClientRect()));
    change();
    if (reduced()) return;
    if (F && F.glide(before, board.querySelectorAll('.rh-card'), el => el.dataset.w, how)) return;
    board.querySelectorAll('.rh-card').forEach(el => {
      const b = before.get(el.dataset.w);
      if (!b) return;
      const a = el.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.style.transition = 'none';
      el.style.transform = `translate(${dx}px,${dy}px)`;
      el.getBoundingClientRect();
      el.style.transition = 'transform .42s cubic-bezier(.25,.8,.25,1),background-color .15s,color .15s';
      el.style.transform = '';
      setTimeout(() => { el.style.transition = ''; }, 460);
    });
  }
  // The red string that ties the four bands together down both sides once a case is won.
  function drawString() {
    const bands = [...board.querySelectorAll('.rh-band')];
    const off = !g || g.status !== 'won' || bands.length < 4;
    stringEl.toggleAttribute('hidden', off); // an <svg> has no .hidden property, so set the attribute
    if (off) return;
    const s = stage.getBoundingClientRect();
    stringEl.setAttribute('viewBox', `0 0 ${s.width} ${s.height}`);
    stringEl.querySelectorAll('path').forEach((path, side) => {
      const pts = bands.map(b => {
        const r = b.querySelectorAll('.rh-tack')[side].getBoundingClientRect();
        return [r.left + r.width / 2 - s.left, r.top + r.height / 2 - s.top];
      });
      const out = side ? 15 : -15;
      path.setAttribute('d', pts.map(([x, y], k) => {
        if (!k) return `M${x} ${y}`;
        const [px, py] = pts[k - 1];
        return `Q${(px + x) / 2 + out} ${(py + y) / 2} ${x} ${y}`;
      }).join(''));
    });
  }
  // Paper scraps and pins thrown out from the stamp; returns the layer so a skip can remove it.
  function confetti(n) {
    const layer = document.createElement('div'), r = stampEl.getBoundingClientRect();
    layer.className = 'rh-bits';
    layer.setAttribute('aria-hidden', 'true');
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, cols = ['var(--l1)', 'var(--l2)', 'var(--l3)', 'var(--l4)', 'var(--paper)'];
    const ring = document.createElement('b');
    ring.className = 'rh-ring';
    ring.style.left = cx + 'px';
    ring.style.top = cy + 'px';
    layer.appendChild(ring);
    ring.animate([{transform: 'translate(-50%,-50%) scale(.55)', opacity: .7}, {transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0}], {duration: 520, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards'});
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i'), pin = i % 8 === 0;
      el.className = pin ? 'rh-bit rh-pin' : 'rh-bit';
      if (!pin) {
        el.style.background = cols[i % cols.length];
        el.style.width = (8 + Math.random() * 6).toFixed(1) + 'px';
        el.style.height = (12 + Math.random() * 9).toFixed(1) + 'px';
      }
      el.style.left = (cx + (Math.random() - .5) * r.width * .7).toFixed(1) + 'px';
      el.style.top = (cy + (Math.random() - .5) * r.height * .5).toFixed(1) + 'px';
      layer.appendChild(el);
      const a = -Math.PI / 2 + (Math.random() - .5) * 2.6, v = 560 + Math.random() * 560, k = 1.9, gr = 2100;
      const T = 1.15 + Math.random() * .6, vx = Math.cos(a) * v, vy = Math.sin(a) * v;
      const spin = (Math.random() < .5 ? -1 : 1) * (300 + Math.random() * 600), flips = 1 + Math.random() * 3, frames = [];
      for (let f = 0; f <= 18; f++) {
        const t = T * f / 18, e = (1 - Math.exp(-k * t)) / k;
        const x = vx * e, y = gr * t / k + (vy - gr / k) * e;
        frames.push({transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(spin * t / T).toFixed(0)}deg) rotateX(${(flips * 360 * t / T).toFixed(0)}deg)`, opacity: t > T * .7 ? Math.max(0, 1 - (t - T * .7) / (T * .3)) : 1});
      }
      el.animate(frames, {duration: T * 1000, easing: 'linear', fill: 'forwards'});
    }
    root.appendChild(layer);
    setTimeout(() => layer.remove(), 2000);
    return layer;
  }
  // The win: bands pulse, string threads down, the CASE CLOSED stamp slams on. A tap or key skips to the end.
  function celebrate() {
    return new Promise(done => {
      const anims = [], timers = [];
      let bits = null;
      const eat = e => { e.stopPropagation(); e.preventDefault(); };
      const finish = skipped => {
        if (party !== finish) return;
        party = null;
        timers.forEach(clearTimeout);
        anims.forEach(a => { try { a.finish(); } catch (e) {} });
        if (skipped === true && bits) bits.remove();
        root.removeEventListener('pointerdown', skip, true);
        removeEventListener('keydown', skip, true);
        stampEl.classList.add('rh-set');
        if (skipped === true) {
          addEventListener('click', eat, {capture: true, once: true});
          setTimeout(() => removeEventListener('click', eat, true), 600);
        }
        done();
      };
      const skip = () => finish(true);
      party = finish;
      stampEl.classList.remove('rh-set');
      ref('stampNo').textContent = `${label()}${g.mistakes ? '' : ' · Perfect'}`;
      stampEl.hidden = false;
      drawString();
      if (reduced()) {
        anims.push(stampEl.animate([{opacity: 0}, {opacity: 1}], {duration: 250, fill: 'backwards'}));
        cue('stamp');
        timers.push(setTimeout(finish, 650));
        return;
      }
      root.addEventListener('pointerdown', skip, true);
      addEventListener('keydown', skip, true);
      board.querySelectorAll('.rh-band').forEach((b, k) => {
        anims.push(b.animate([{transform: 'none'}, {transform: 'scale(1.03)', offset: .4}, {transform: 'none'}], {duration: 360, delay: k * 110, easing: 'ease-out'}));
        b.querySelectorAll('.rh-tack').forEach(t => anims.push(t.animate([{transform: 'none'}, {transform: 'translateY(-7px) scale(1.3)', offset: .45}, {transform: 'none'}], {duration: 380, delay: k * 110, easing: 'ease-out'})));
      });
      stringEl.querySelectorAll('path').forEach(path => {
        const len = Math.ceil(path.getTotalLength()) + 2;
        path.style.strokeDasharray = `${len} ${len}`;
        anims.push(path.animate([{strokeDashoffset: len}, {strokeDashoffset: 0}], {duration: 650, delay: 400, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'backwards'}));
      });
      const at = 1000, land = at + Math.round(380 * .7), base = 'translate(-50%,-50%) rotate(-9deg)';
      anims.push(stampEl.animate([
        {opacity: 0, transform: 'translate(-50%,-50%) rotate(-17deg) scale(2.4)', easing: 'cubic-bezier(.6,0,.95,.55)'},
        {opacity: 1, transform: 'translate(-50%,-50%) rotate(-8deg) scale(.92)', offset: .7, easing: 'ease-out'},
        {transform: 'translate(-50%,-50%) rotate(-9deg) scale(1.03)', offset: .86},
        {opacity: 1, transform: base}], {duration: 380, delay: at, fill: 'backwards'}));
      timers.push(setTimeout(() => {
        anims.push(stage.animate([{transform: 'none'}, {transform: 'translateY(5px) scale(.993)'}, {transform: 'translateY(-1px)'}, {transform: 'none'}], {duration: 260, easing: 'ease-out'}));
        bits = confetti(g.mistakes ? 50 : 72);
        cue('stamp');
      }, land));
      timers.push(setTimeout(finish, land + 950));
    });
  }
  function toast(m, ms = 1500) {
    toastEl.textContent = m;
    toastEl.classList.add('rh-show');
    clearTimeout(tt);
    tt = setTimeout(() => toastEl.classList.remove('rh-show'), ms);
  }

  async function solve(k) {
    const words = D[k][1];
    const front = g.order.filter(w => words.includes(w)), rest = g.order.filter(w => !words.includes(w));
    flip(() => { g.order = front.concat(rest); render(); });
    await wait(460);
    if (!alive) return;
    g.order = rest;
    g.solved.push(k);
    sel = sel.filter(w => !words.includes(w));
    render(k);
    cue(g.status === 'lost' ? 'reveal' : 'solve', {n: g.solved.length});
    save();
  }
  // Daily cases: the server holds the answers, checks each guess and hands back the board afterwards.
  function known(s) {
    s.solved.forEach(x => { D[x.i] = [x.name, x.words]; });
    if (s.groups) s.groups.forEach((x, k) => { D[k] = [x.name, x.words]; });
  }
  function wait4(msg, retry) {
    board.innerHTML = `<div class="rh-wait"><p>${String(msg).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)}</p>${retry ? '<button class="rh-btn" data-act="retry" type="button">Try again</button>' : ''}</div>`;
  }
  async function loadDaily() {
    pinsShown = null;
    g = null;
    sel = [];
    D = [null, null, null, null];
    meta();
    wait4('Fetching the case…');
    let s;
    try { s = await daily.load(); } catch (e) { if (alive) { wait4(e.message, true); } return; }
    if (!alive) return;
    if (!s) { wait4('There’s no daily case for this day.'); return; }
    known(s);
    const mine = (dailySaves()[daily.saveKey] || {}).order;
    const order = Array.isArray(mine) && mine.length === s.board.length && s.board.every(w => mine.includes(w)) ? mine.slice() : s.board.slice();
    g = {order, solved: s.solved.map(x => x.i), mistakes: s.mistakes, guesses: s.grid || [], wrong: s.wrong.slice(), status: s.status};
    if (g.status === 'lost' && D.every(Boolean)) { g.solved.push(...[0, 1, 2, 3].filter(k => !g.solved.includes(k))); g.order = []; }
    const lede = daily.lede(s);
    ref('lede').textContent = lede;
    ref('lede').hidden = !lede;
    render();
  }
  async function submitDaily() {
    if (busy || !g || sel.length !== 4 || g.status !== 'play') return;
    const key = sel.slice().sort().join('|');
    if (g.wrong.includes(key)) { toast('Already guessed!'); return; }
    busy = true;
    meta();
    let settled = false;
    const req = daily.guess(sel.slice()).then(s => ({s}), e => ({e}));
    req.then(() => { settled = true; });
    const els = [...board.querySelectorAll('.rh-card')].filter(el => sel.includes(el.dataset.w));
    els.forEach((el, k) => setTimeout(() => el.classList.add('rh-hop'), reduced() ? 0 : k * 90));
    await wait(els.length * 90 + 300);
    const sub = act('submit');
    if (!settled && alive) { sub.classList.add('rh-checking'); sub.textContent = 'Checking…'; }
    const {s, e} = await req;
    sub.classList.remove('rh-checking');
    sub.textContent = 'Submit';
    if (!alive) return;
    els.forEach(el => el.classList.remove('rh-hop'));
    if (e || !s) { toast(e ? e.message : 'Something went wrong. Try again.', 3200); busy = false; meta(); return; }
    if (s.result === 'already') { g.wrong.push(key); toast('Already guessed!'); busy = false; meta(); return; }
    known(s);
    if (s.result === 'correct') {
      await solve(s.solved[s.solved.length - 1].i);
      if (!alive) return;
      if (s.status === 'won') {
        g.status = 'won';
        g.guesses = s.grid || [];
        save();
        await wait(F && F.live() ? 520 : 250);
        if (!alive) return;
        await celebrate();
        if (!alive) return;
        busy = false;
        meta();
        openResult(s);
        return;
      }
    } else {
      g.wrong = s.wrong.slice();
      g.mistakes = s.mistakes;
      els.forEach(el => el.classList.add('rh-shake'));
      cue('wrong');
      if (s.result === 'one_away') toast('One away…');
      await wait(400);
      if (!alive) return;
      els.forEach(el => el.classList.remove('rh-shake'));
      if (s.status === 'lost') {
        g.status = 'lost';
        g.guesses = s.grid || [];
        sel = [];
        save();
        board.querySelectorAll('.rh-card').forEach(c => c.setAttribute('aria-pressed', 'false'));
        meta();
        await wait(600);
        for (const k of [0, 1, 2, 3].filter(k => !g.solved.includes(k) && D[k])) {
          if (!alive) return;
          await solve(k);
          await wait(300);
        }
        if (!alive) return;
        await wait(400);
        if (!alive) return;
        busy = false;
        meta();
        openResult(s);
        return;
      }
    }
    busy = false;
    save();
    meta();
  }

  async function submit() {
    if (daily) return submitDaily();
    if (busy || sel.length !== 4 || g.status !== 'play') return;
    const key = sel.slice().sort().join('|');
    if (g.wrong.includes(key)) { toast('Already guessed!'); return; }
    busy = true;
    meta();
    const els = [...board.querySelectorAll('.rh-card')].filter(el => sel.includes(el.dataset.w));
    els.forEach((el, k) => setTimeout(() => el.classList.add('rh-hop'), reduced() ? 0 : k * 90));
    await wait(els.length * 90 + 300);
    if (!alive) return;
    els.forEach(el => el.classList.remove('rh-hop'));
    const gs = sel.map(w => gOf(cur, w));
    g.guesses.push(gs);
    const top = Math.max(...[0, 1, 2, 3].map(k => gs.filter(x => x === k).length));
    if (top === 4) {
      await solve(gs[0]);
      if (!alive) return;
      if (g.solved.length === 4) {
        g.status = 'won';
        save();
        await wait(F && F.live() ? 520 : 250);
        if (!alive) return;
        await celebrate();
        if (!alive) return;
        busy = false;
        meta();
        openResult();
        return;
      }
    } else {
      g.wrong.push(key);
      g.mistakes++;
      els.forEach(el => el.classList.add('rh-shake'));
      cue('wrong');
      if (top === 3) toast('One away…');
      await wait(400);
      if (!alive) return;
      els.forEach(el => el.classList.remove('rh-shake'));
      if (g.mistakes >= 4) {
        g.status = 'lost';
        sel = [];
        save();
        board.querySelectorAll('.rh-card').forEach(c => c.setAttribute('aria-pressed', 'false'));
        meta();
        await wait(600);
        for (const k of [0, 1, 2, 3].filter(k => !g.solved.includes(k))) {
          if (!alive) return;
          await solve(k);
          await wait(300);
        }
        if (!alive) return;
        await wait(400);
        if (!alive) return;
        busy = false;
        meta();
        openResult();
        return;
      }
    }
    busy = false;
    save();
    meta();
  }

  function show(d) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
  function openResult(s) {
    const won = g.status === 'won', m = g.mistakes, name = daily ? (daily.today ? 'Red herring of the day' : `Daily case No. ${daily.number}`) : `Case ${cur + 1}`;
    ref('rTitle').textContent = won ? ['Perfect!', 'Nice one!', 'Got there!', 'Phew!'][m] : 'Case unsolved';
    ref('rText').textContent = won
      ? (m ? `${name} solved with ${m} mistake${m > 1 ? 's' : ''}.` : `${name} solved without a single mistake.`)
      : `${name} got away this time. The full solution is on the board.`;
    if (daily) {
      const note = ref('rNote'), html = daily.note(s || null);
      note.innerHTML = html || '';
      note.hidden = !html;
    }
    ref('rows').innerHTML = g.guesses.map(r => `<div>${r.map(x => `<i class="rh-l${x + 1}"></i>`).join('')}</div>`).join('');
    act('copy').innerHTML = `${ICON('copy')}Copy result`;
    ref('copyBox').hidden = true;
    show(resD);
  }
  function openFiles() {
    let solved = 0;
    ref('fileGrid').innerHTML = P.map((p, i) => {
      const x = store.games[i + 1];
      const st = !x ? 'new' : x.status === 'won' ? 'won' : x.status === 'lost' ? 'lost' : Array.isArray(x.guesses) && x.guesses.length ? 'prog' : 'new';
      if (st === 'won') solved++;
      const mark = {won: '✓', lost: '✗', prog: '•', new: ''}[st];
      const label = {won: 'solved', lost: 'unsolved', prog: 'in progress', new: 'not started'}[st];
      return `<button type="button" class="rh-file ${st}${i === cur ? ' cur' : ''}" data-i="${i}" aria-label="Case ${i + 1}, ${label}"><span>${i + 1}</span><small aria-hidden="true">${mark}</small></button>`;
    }).join('');
    ref('tally').textContent = `${solved} of ${P.length} cases solved.`;
    show(filesD);
  }
  function go(i, first) {
    if (busy || daily) return;
    pinsShown = null;
    cur = (i + P.length) % P.length;
    store.current = cur;
    D = P[cur];
    g = game(cur);
    sel = [];
    render();
    save();
    if (opts.onCase) opts.onCase(cur + 1, !!first);
  }
  function replay() {
    if (busy || daily) return;
    pinsShown = null;
    store.games[cur + 1] = fresh(cur, true);
    g = store.games[cur + 1];
    sel = [];
    render();
    save();
  }
  function pick(c) {
    if (busy || !g || g.status !== 'play') return;
    const w = c.dataset.w, k = sel.indexOf(w);
    if (k > -1) sel.splice(k, 1);
    else if (sel.length < 4) sel.push(w);
    else return;
    c.setAttribute('aria-pressed', String(k < 0));
    meta();
    cue(k < 0 ? 'pick' : 'unpick', {n: sel.length});
    if (k < 0 && sel.length === 4) arm();
  }
  function arm() {
    const b = act('submit');
    if (!b || b.disabled) return;
    b.classList.remove('rh-armed');
    void b.offsetWidth;
    b.classList.add('rh-armed');
    clearTimeout(armT);
    armT = setTimeout(() => b.classList.remove('rh-armed'), 800);
  }
  async function copy(btn) {
    const text = `Red Herring · ${daily ? `Daily No. ${daily.number}` : `Case ${cur + 1}`}\n` + g.guesses.map(r => r.map(x => EMO[x]).join('')).join('\n');
    const box = ref('copyBox');
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {}
    if (!ok) {
      box.value = text;
      box.hidden = false;
      box.select();
      try { ok = document.execCommand('copy'); } catch (e) {}
      if (ok) box.hidden = true;
    }
    btn.innerHTML = ok ? `${ICON('check')}Copied` : 'Copy it from the box';
  }

  function onClick(e) {
    const t = e.target, dlg = t.closest('dialog');
    if (dlg && t === dlg) { dlg.close(); return; }
    const card = t.closest('.rh-card');
    if (card) { pick(card); return; }
    const file = t.closest('.rh-file');
    if (file) { filesD.close(); go(+file.dataset.i); return; }
    const a = t.closest('[data-act]');
    if (!a) return;
    switch (a.dataset.act) {
      case 'prev': go(cur - 1); break;
      case 'next': go(cur + 1); break;
      case 'files': openFiles(); break;
      case 'help': show(howD); break;
      case 'submit': submit(); break;
      case 'retry': loadDaily(); break;
      case 'shuffle':
        if (!busy && g && g.status === 'play') { flip(() => { shuffle(g.order); render(); }, {tilt: true, stagger: .014}); save(); cue('shuffle'); }
        break;
      case 'deselect':
        if (!busy && g) { if (sel.length) cue('clear', {n: sel.length}); sel = []; board.querySelectorAll('.rh-card').forEach(c => c.setAttribute('aria-pressed', 'false')); meta(); }
        break;
      case 'result': if (!busy && g) openResult(); break;
      case 'again': replay(); break;
      case 'copy': copy(a); break;
      case 'next-close': resD.close(); go(cur + 1); break;
      case 'again-close': resD.close(); replay(); break;
      case 'close': a.closest('dialog').close(); break;
    }
  }
  root.addEventListener('click', onClick);
  const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { fit(); if (!party) drawString(); }); });
  ro.observe(board);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive) fit(); });

  if (daily) loadDaily();
  else {
    let first = Number.isInteger(opts.caseIndex) ? opts.caseIndex : store.current;
    if (!(first >= 0 && first < P.length)) first = 0;
    go(first, true);
  }

  return {
    go(n) { if (!daily && Number.isInteger(n) && n >= 1 && n <= P.length && n - 1 !== cur) go(n - 1); },
    state: () => store,
    destroy() {
      alive = false;
      if (party) party(true);
      ro.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(tt);
      root.removeEventListener('click', onClick);
      root.querySelectorAll('dialog').forEach(d => { if (d.open) d.close(); });
      root.innerHTML = '';
    }
  };
}

const site = window.Corkboard = window.Corkboard || {};
site.games = site.games || {};
site.games['red-herring'] = {title: 'Red Herring', cases: P.length, key: KEY, mount};
})();

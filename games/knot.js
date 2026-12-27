/* Knot: twelve cards, four groups of four joined in a loop, so four cards belong to two groups.
   Registers itself on window.Corkboard.games; the site calls mount(root, opts) and gets back {go, state, destroy}.
   Each puzzle lists its groups in loop order: group 1 shares a card with group 2, 2 with 3, 3 with 4, 4 with 1. */
(() => {
'use strict';
const P = [
  [['Birds','EAGLE CANARY WREN HERON'],['Golf terms','EAGLE IRON PUTT BOGEY'],['Metals','IRON COPPER ZINC TIN'],['Colours','COPPER CANARY MAUVE CRIMSON']],
  [['Card suits','SPADE CLUB HEART DIAMOND'],['Garden tools','SPADE FORK RAKE HOE'],['Kitchen utensils','FORK CLEAVER LADLE WHISK'],['Weapons','CLEAVER CLUB SWORD SPEAR']],
  [['Trees','PALM CHESTNUT OAK BIRCH'],['Parts of a hand','PALM NAIL KNUCKLE THUMB'],['Fasteners','NAIL BUTTON SCREW RIVET'],['Mushrooms','BUTTON CHESTNUT OYSTER SHIITAKE']],
  [['In a theatre','PIT BOX STALLS WINGS'],['Fruit parts','PIT STONE PEEL CORE'],['Weights','STONE POUND OUNCE GRAM'],['Hit','POUND BOX THUMP WALLOP']],
  [['Chess pieces','BISHOP ROOK PAWN KNIGHT'],['Clergy','BISHOP MINISTER VICAR DEACON'],['Politics','MINISTER HAWK WHIP SPEAKER'],['Birds','HAWK ROOK FINCH STARLING']],
  [['Fish','CARP SOLE MACKEREL SARDINE'],['Complain','CARP BEEF MOAN GRUMBLE'],['Meats','BEEF TONGUE PORK VEAL'],['Shoe parts','TONGUE SOLE LACE EYELET']],
  [['Clock parts','HAND FACE DIAL PENDULUM'],['Card game terms','HAND SUIT TRICK DEAL'],['Formal wear','SUIT TAILS WAISTCOAT CUMMERBUND'],['On a coin','TAILS FACE HEADS EDGE']],
  [['Fish','PIKE SALMON TUNA HADDOCK'],['Weapons','PIKE MACE SABRE DAGGER'],['Spices','MACE SAFFRON CUMIN CARDAMOM'],['Colours','SAFFRON SALMON MAGENTA INDIGO']],
  [['Puddings','FOOL COBBLER TRIFLE MOUSSE'],['Idiots','FOOL GOOSE DUNCE CHUMP'],['Birds','GOOSE WEAVER SPARROW PELICAN'],['Old trades','WEAVER COBBLER COOPER TANNER']],
  [['___ball','SNOW FOOT BASKET MEAT'],['___print','FOOT THUMB NEWS PAW'],['___nail','THUMB TOE HANG HOB'],['___cap','TOE SNOW KNEE NIGHT']],
  [['Parts of a tree','STUMP NEEDLE CONE TWIG'],['Cricket','STUMP BAT PAD CREASE'],['Out at night','BAT BADGER OWL HEDGEHOG'],['Pester','BADGER NEEDLE NAG HARASS']],
  [['Colours','BLUE GREEN SCARLET BEIGE'],['Golf terms','GREEN SWING BUNKER CADDIE'],['Music terms','SWING FLAT TEMPO CHORD'],['Down in the dumps','FLAT BLUE GLUM DOWNCAST']],
  [['Animal noises','QUACK CROAK NEIGH BRAY'],['Fake','QUACK DUMMY SHAM BOGUS'],['Football moves','DUMMY PASS TACKLE HEADER'],['Die','PASS CROAK PERISH EXPIRE']],
  [['Computer kit','MOUSE MONITOR PRINTER WEBCAM'],['Rodents','MOUSE RAT VOLE GERBIL'],['Chinese zodiac','RAT DRAGON TIGER GOAT'],['Lizards','DRAGON MONITOR GECKO IGUANA']],
  [['Flops','TURKEY LEMON DUD WASHOUT'],['Christmas dinner','TURKEY GRAVY SPROUTS STUFFING'],['Savoury sauces','GRAVY MUSTARD KETCHUP PESTO'],['Shades of yellow','MUSTARD LEMON CUSTARD PRIMROSE']],
  [['___fish','STAR CAT SWORD GOLD'],['___light','STAR FOOT FLASH SPOT'],['___work','FOOT FIRE TEAM CLOCK'],['___bird','FIRE CAT SONG LOVE']],
  [['Black ___','BERRY CURRANT SMITH MAIL'],['Blue ___','BERRY BELT PRINT BELL'],['Green ___','BELT WOOD HOUSE FINCH'],['Red ___','WOOD CURRANT BRICK BREAST']],
  [['Hot ___','BLOODED DOG POTATO ROD'],['Cold ___','BLOODED CREAM FEET SHOULDER'],['Ice ___','CREAM SHELF AGE CUBE'],['Top ___','SHELF DOG HAT NOTCH']],
  [['Sea___','BED FRONT HORSE SHELL'],['Sun___','BED LIGHT FLOWER BURN'],['Fire___','LIGHT PROOF ARM PLACE'],['Water___','PROOF FRONT FALL MELON']],
  [['Copy','APE PARROT MIMIC MIRROR'],['Birds','PARROT SWALLOW FINCH THRUSH'],['Gulp down','SWALLOW WOLF DEVOUR GUZZLE'],['Mammals','WOLF APE OTTER HARE']]
].map(p => p.map(([n, w]) => [n, w.split(' ')]));

const EMO = ['🟨', '🟦', '🟧', '🟪'], KNOT = '🪢';
const KEY = 'knot-v1';
// The rule in one line: always above a practice board, and above today's daily until a player has untied a knot.
const RULE = 'Find the four groups. They link up in a loop, so four of the cards belong to two groups.';
const BADGE = '<svg class="kn-badge" viewBox="0 0 28 14" aria-hidden="true"><path d="M2 7c5-8 9-8 12 0s7 8 12 0"/><circle cx="14" cy="7" r="2.6"/></svg>';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ICON = (name, alt = '') => (window.Corkboard && window.Corkboard.icon && window.Corkboard.icon(name)) || alt;
const groupsOf = i => P[i].map(g => g[1]);
const totals = i => { const t = {}; groupsOf(i).forEach(g => g.forEach(w => { t[w] = (t[w] || 0) + 1; })); return t; };
const rng = seed => { let s = seed % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; };
const shuffle = (a, r = Math.random) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function fresh(i, random) {
  const gs = groupsOf(i), words = Object.keys(totals(i));
  let order, n = 0;
  do { order = shuffle(words.slice(), random ? Math.random : rng(104729 * (i + 1) + n)); n++; }
  while (n < 40 && [0, 1, 2].some(r => gs.some(g => g.every(w => order.slice(r * 4, r * 4 + 4).includes(w)))));
  return {order, found: [], mistakes: 0, guesses: [], wrong: [], status: 'play'};
}
function valid(x, i) {
  if (!x || !Array.isArray(x.order) || !Array.isArray(x.found) || !Array.isArray(x.guesses) || !Array.isArray(x.wrong)) return false;
  if (!Number.isInteger(x.mistakes) || !['play', 'won', 'lost'].includes(x.status)) return false;
  if (x.found.some(k => !(k >= 0 && k < 4)) || new Set(x.found).size !== x.found.length) return false;
  const gs = groupsOf(i), t = totals(i);
  const expect = Object.keys(t).filter(w => x.found.filter(k => gs[k].includes(w)).length < t[w]).sort().join('|');
  return x.order.slice().sort().join('|') === expect;
}
function readStore(saved) {
  let s = saved && typeof saved === 'object' && saved.games ? saved : null;
  if (!s) { try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; } }
  if (!s || typeof s !== 'object' || !s.games || typeof s.games !== 'object') return {current: 0, games: {}};
  return {current: Number.isInteger(s.current) ? s.current : 0, games: s.games};
}

const EXAMPLE = (() => {
  const c = (k, name, rest) => `<div class="kn-rc kn-l${k}"><b>${name}</b><span>${rest}</span></div>`;
  const kc = w => `<div class="kn-rk"><i class="kn-tack" aria-hidden="true"></i>${w}</div>`;
  return `<div class="kn-ring kn-small" aria-hidden="true"><svg class="kn-loop" viewBox="0 0 100 100" preserveAspectRatio="none"><rect x="16.7" y="16.7" width="66.6" height="66.6"/></svg>${kc('Foot')}${c(1, '___ball', 'snow, basket')}${kc('Fire')}${c(4, '___fall', 'night, rain')}<div class="kn-rmid"></div>${c(2, 'Elements', 'earth, air')}${kc('Land')}${c(3, '___mark', 'book, bench')}${kc('Water')}</div>`;
})();

const TEMPLATE = `
<div class="kn">
  <div class="kn-wrap">
    <header class="kn-top">
      <div class="kn-title"><h1>Knot</h1></div>
      <nav class="kn-nav" aria-label="Knots">
        <button class="kn-chip" data-act="prev" type="button" aria-label="Previous knot">${ICON('prev', '‹')}</button>
        <button class="kn-chip" data-act="files" type="button">No. 1 ${ICON('down', '▾')}</button>
        <button class="kn-chip" data-act="next" type="button" aria-label="Next knot">${ICON('next', '›')}</button>
      </nav>
      <button class="kn-chip kn-help" data-act="help" type="button" aria-label="How to play">${ICON('help', '?')}</button>
    </header>
    <p class="kn-lede" data-ref="lede">${RULE}</p>
    <div class="kn-stage">
      <div class="kn-toast" data-ref="toast" role="status" aria-live="polite"></div>
      <div class="kn-board" data-ref="board" role="group" aria-label="Puzzle board"></div>
      <div class="kn-stamp" data-ref="stamp" aria-hidden="true" hidden><div><b>Untied</b><small data-ref="stampNo">No. 1</small></div></div>
      <svg class="kn-defs" aria-hidden="true" focusable="false"><filter id="kn-ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="11" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3.2 2.75" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter></svg>
    </div>
    <div class="kn-mist">Mistakes remaining <span class="kn-sr" data-ref="mleft">4</span><span class="kn-pins" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>
    <div class="kn-ctrl" data-ref="play">
      <button class="kn-btn" data-act="shuffle" type="button">${ICON('shuffle')}Shuffle</button>
      <button class="kn-btn" data-act="deselect" type="button" disabled>Deselect all</button>
      <button class="kn-btn kn-go" data-act="submit" type="button" disabled>Submit</button>
    </div>
    <div class="kn-ctrl" data-ref="after" hidden>
      <button class="kn-btn kn-go" data-act="result" type="button">See the loop</button>
      <button class="kn-btn" data-act="again" type="button">Play again</button>
      <button class="kn-btn" data-act="next" type="button">Next knot</button>
    </div>
  </div>

  <dialog class="kn-dialog" data-ref="how" aria-labelledby="kn-howT">
    <div class="kn-sheet">
      <button class="kn-x" data-act="close" type="button" aria-label="Close">${ICON('close', '×')}</button>
      <h2 id="kn-howT">How to play</h2>
      <p>Twelve cards hide four groups of four, linked in a loop. Each group shares one card with the next. Those shared cards are the knots, and each one belongs to two groups.</p>
      <ul>
        <li>Tap four cards, then press <b>Submit</b>.</li>
        <li>When you find a group, its knots stay on the board, marked with a twist of string, until you find their second group.</li>
        <li>You have four pins, and each wrong guess costs one. <b>One away</b> means three of your four belong together.</li>
      </ul>
      <p>In this example, FIRE is a ___ball and an element, WATER is an element and a ___mark, and so on round the loop.</p>
      ${EXAMPLE}
      <p class="kn-small">The colours just tell the groups apart. There are ${P.length} knots. Your progress is saved in this browser${window.Corkboard && window.Corkboard.cloud ? ', and in your account if you sign in' : ''}.</p>
    </div>
  </dialog>

  <dialog class="kn-dialog" data-ref="result" aria-labelledby="kn-rT">
    <div class="kn-sheet">
      <button class="kn-x" data-act="close" type="button" aria-label="Close">${ICON('close', '×')}</button>
      <h2 id="kn-rT" data-ref="rTitle">Untied</h2>
      <p data-ref="rText"></p>
      <div data-ref="ring"></div>
      <div class="kn-rows" data-ref="rows" role="img" aria-label="Your guesses, one row per guess; a twist of string marks a knot card"></div>
      <div class="kn-ctrl">
        <button class="kn-btn kn-go" data-act="copy" type="button">${ICON('copy')}Copy result</button>
        <button class="kn-btn" data-act="next-close" type="button">Next knot</button>
      </div>
      <textarea class="kn-copybox" data-ref="copyBox" rows="6" readonly hidden aria-label="Result to copy"></textarea>
      <p class="kn-again"><button class="kn-link" data-act="again-close" type="button">Play this knot again</button></p>
    </div>
  </dialog>

  <dialog class="kn-dialog" data-ref="files" aria-labelledby="kn-fT">
    <div class="kn-sheet">
      <button class="kn-x" data-act="close" type="button" aria-label="Close">${ICON('close', '×')}</button>
      <h2 id="kn-fT">Knot files</h2>
      <p data-ref="tally"></p>
      <div class="kn-files" data-ref="fileGrid"></div>
      <p class="kn-key"><span>✓ untied</span><span>✗ unsolved</span><span>• in progress</span></p>
    </div>
  </dialog>
</div>`;

function mount(root, opts = {}) {
  // opts.daily, when set, plays a daily knot checked on the server: {number, load(), guess(words), lede(state), note(state), boardHref, saveKey}
  const daily = opts.daily || null;
  root.innerHTML = TEMPLATE;
  const ref = n => root.querySelector(`[data-ref="${n}"]`), act = n => root.querySelector(`[data-act="${n}"]`);
  const board = ref('board'), toastEl = ref('toast'), pins = [...root.querySelectorAll('.kn-pins i')];
  const stage = root.querySelector('.kn-stage'), stampEl = ref('stamp');
  const howD = ref('how'), resD = ref('result'), filesD = ref('files');
  // Whether the player has untied a knot yet, here or in a daily. Until then today's daily shows the rule too.
  const TIP = 'corkboard-knot-tip';
  let knows = false;
  function learnt() {
    if (knows) return true;
    try { if (localStorage.getItem(TIP) === 'done') return (knows = true); } catch (e) {}
    return (knows = Object.values((store || readStore()).games).some(x => x && x.status === 'won'));
  }
  const ctx = document.createElement('canvas').getContext('2d');
  const wait = ms => new Promise(r => setTimeout(r, reduced() ? 0 : ms));
  let store = daily ? null : readStore(opts.saved), cur = 0, g = null, sel = [], busy = false, alive = true, tt = 0, raf = 0, party = null;
  const F = (window.Corkboard || {}).feel || null;   // springy movements, when Motion loaded
  let armT = 0;
  const cue = (kind, o) => { const c = (window.Corkboard || {}).cue; if (c) c(kind, o); };   // the buzz and the sound for a moment (site/press.js)
  let pinsShown = null;   // pins on show; null after a new case starts, so its pins appear without falling
  let D = null;        // the groups: P[cur] in practice; in a daily knot, each group arrives from the server once it is found
  let tiedNow = [];    // daily knot in play: cards the server says are knots waiting for their second group
  // Today's daily is "Knot of the day"; an older one keeps its number.
  const dayName = daily ? (daily.today ? 'Knot of the day' : `Daily No. ${daily.number}`) : '';
  const label = () => daily ? dayName : `No. ${cur + 1}`;
  const complete = () => !!D && D.every(Boolean);
  const tOf = () => { const t = {}; D.forEach(x => { if (x) x[1].forEach(w => { t[w] = (t[w] || 0) + 1; }); }); return t; };
  const isKnot = w => complete() ? tOf()[w] === 2 : tiedNow.includes(w) || D.filter(x => x && x[1].includes(w)).length === 2;
  if (daily) {
    root.querySelector('.kn-nav').outerHTML = `<nav class="kn-nav" aria-label="Daily knot"><a class="kn-chip kn-daychip" href="#daily">${dayName}</a></nav>`;
    ref('after').innerHTML = `<button class="kn-btn kn-go" data-act="result" type="button">See the loop</button><a class="kn-btn" href="${daily.boardHref}">Leaderboard</a><a class="kn-btn" href="#daily">All dailies</a>`;
    act('next-close').outerHTML = `<a class="kn-btn" href="${daily.boardHref}">Leaderboard</a>`;
    root.querySelector('.kn-again').hidden = true;
    ref('lede').hidden = true;   // until the knot arrives: an older daily gets a line, today's gets none
    howD.querySelector('.kn-small').textContent = 'The colours just tell the groups apart. There’s a new daily knot every day at midnight.';
    ref('rText').insertAdjacentHTML('afterend', '<p class="kn-note" data-ref="rNote" hidden></p>');
  }

  function game(i) {
    let x = store.games[i + 1];
    if (!valid(x, i)) x = store.games[i + 1] = fresh(i);
    if (x.status === 'lost' && x.found.length < 4) { x.found.push(...[0, 1, 2, 3].filter(k => !x.found.includes(k))); x.order = []; }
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
  const usedCount = w => g.found.filter(k => D[k] && D[k][1].includes(w)).length;

  function fit() {
    const cards = board.querySelectorAll('.kn-card');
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
    const list = words.map(w => isKnot(w) ? `<em>${w}</em>` : w).join(', ');
    return `<div class="kn-band kn-l${k + 1}${isNew ? ' kn-fresh' : ''}" role="group" aria-label="${name}: ${words.join(', ')}"><svg class="kn-thread" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 3Q50 13 100 3"/></svg><i class="kn-tack" aria-hidden="true"></i><i class="kn-tack kn-r" aria-hidden="true"></i><b>${name}</b><span>${list}</span></div>`;
  }
  function render(newBand = -1, newlyTied = []) {
    if (!g) return;
    const t = complete() ? tOf() : null;
    board.innerHTML = g.found.map(k => bandHTML(k, k === newBand)).join('') +
      g.order.map(w => {
        const tied = t ? t[w] === 2 && usedCount(w) === 1 : tiedNow.includes(w);
        const cls = 'kn-card' + (tied ? ' kn-tied' : '') + (newlyTied.includes(w) ? ' kn-new' : '');
        return `<button type="button" class="${cls}" data-w="${w}" aria-pressed="${sel.includes(w)}" aria-label="${w}${tied ? ', knot, belongs to one more group' : ''}"><span>${w}</span>${tied ? BADGE : ''}</button>`;
      }).join('');
    if (newBand > -1 && F) F.land(board.querySelector('.kn-fresh'), stage);
    fit();
    meta();
  }
  function meta() {
    const done = !!g && g.status !== 'play', left = 4 - (g ? g.mistakes : 0);
    if (g && g.status === 'won' && !knows) { knows = true; try { localStorage.setItem(TIP, 'done'); } catch (e) {} }
    if (daily && done && ref('lede').textContent === RULE) ref('lede').hidden = true;
    if (!party && g) {
      stampEl.hidden = g.status !== 'won';
      stampEl.classList.toggle('kn-set', g.status === 'won');
      ref('stampNo').textContent = `${label()}${g.mistakes ? '' : ' · Perfect'}`;
    }
    const was = pinsShown;
    pinsShown = left;
    pins.forEach((p, k) => {
      if (k >= left && was !== null && k < was && F && !p.dataset.falling) {
        p.dataset.falling = '1';
        F.drop(p, () => { delete p.dataset.falling; p.classList.toggle('kn-gone', k >= pinsShown); });
      } else if (!p.dataset.falling) p.classList.toggle('kn-gone', k >= left);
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
    f.setAttribute('aria-label', `Knot ${cur + 1} of ${P.length}, choose a knot`);
  }
  function flip(change, how) {
    const before = new Map();
    board.querySelectorAll('.kn-card').forEach(el => before.set(el.dataset.w, el.getBoundingClientRect()));
    change();
    if (reduced()) return;
    if (F && F.glide(before, board.querySelectorAll('.kn-card'), el => el.dataset.w, how)) return;
    board.querySelectorAll('.kn-card').forEach(el => {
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
  function toast(m, ms = 1500) {
    toastEl.textContent = m;
    toastEl.classList.add('kn-show');
    clearTimeout(tt);
    tt = setTimeout(() => toastEl.classList.remove('kn-show'), ms);
  }

  async function solve(k, s) {
    const words = D[k][1];
    let leaving, newlyTied;
    if (complete()) {
      const gs = D.map(x => x[1]), t = tOf(), after = g.found.concat(k);
      leaving = words.filter(w => after.filter(j => gs[j].includes(w)).length >= t[w]);
      newlyTied = words.filter(w => t[w] === 2 && !leaving.includes(w));
    } else {   // a daily knot in play: the server's board says which cards stay
      leaving = words.filter(w => !s.board.includes(w));
      newlyTied = s.tied.filter(w => !tiedNow.includes(w));
      tiedNow = s.tied.slice();
    }
    board.querySelectorAll('.kn-card').forEach(el => { if (leaving.includes(el.dataset.w)) el.classList.add('kn-out'); });
    await wait(240);
    if (!alive) return;
    g.found.push(k);
    g.order = g.order.filter(w => !leaving.includes(w));
    sel = sel.filter(w => !words.includes(w));
    flip(() => render(k, newlyTied));
    cue(g.status === 'lost' ? 'reveal' : 'solve', {n: g.found.length});
    save();
  }
  // Daily knots: the server holds the answers, checks each guess and hands back the board afterwards.
  function known(s) {
    s.solved.forEach(x => { D[x.i] = [x.name, x.words]; });
    if (s.groups) s.groups.forEach((x, k) => { D[k] = [x.name, x.words]; });
  }
  function wait4(msg, retry) {
    board.innerHTML = `<div class="kn-wait"><p>${String(msg).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)}</p>${retry ? '<button class="kn-btn" data-act="retry" type="button">Try again</button>' : ''}</div>`;
  }
  async function loadDaily() {
    pinsShown = null;
    g = null;
    sel = [];
    D = [null, null, null, null];
    tiedNow = [];
    meta();
    wait4('Fetching the knot…');
    let s;
    try { s = await daily.load(); } catch (e) { if (alive) wait4(e.message, true); return; }
    if (!alive) return;
    if (!s) { wait4('There’s no daily knot for this day.'); return; }
    known(s);
    tiedNow = s.tied.slice();
    const mine = (dailySaves()[daily.saveKey] || {}).order;
    const order = Array.isArray(mine) && mine.length === s.board.length && s.board.every(w => mine.includes(w)) ? mine.slice() : s.board.slice();
    g = {order, found: s.solved.map(x => x.i), mistakes: s.mistakes, guesses: s.grid || [], wrong: s.wrong.slice(), status: s.status};
    if (g.status === 'lost' && complete()) { g.found.push(...[0, 1, 2, 3].filter(k => !g.found.includes(k))); g.order = []; }
    const lede = daily.lede(s) || (s.status === 'play' && !learnt() ? RULE : '');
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
    const els = [...board.querySelectorAll('.kn-card')].filter(el => sel.includes(el.dataset.w));
    els.forEach((el, k) => setTimeout(() => el.classList.add('kn-hop'), reduced() ? 0 : k * 90));
    await wait(els.length * 90 + 300);
    const sub = act('submit');
    if (!settled && alive) { sub.classList.add('kn-checking'); sub.textContent = 'Checking…'; }
    const {s, e} = await req;
    sub.classList.remove('kn-checking');
    sub.textContent = 'Submit';
    if (!alive) return;
    els.forEach(el => el.classList.remove('kn-hop'));
    if (e || !s) { toast(e ? e.message : 'Something went wrong. Try again.', 3200); busy = false; meta(); return; }
    if (s.result === 'already') { g.wrong.push(key); toast('Already guessed!'); busy = false; meta(); return; }
    known(s);
    if (s.result === 'correct') {
      const first = g.found.length === 0;
      await solve(s.solved[s.solved.length - 1].i, s);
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
        openResult(s, true);
        return;
      }
      if (first) toast('Knots stay for their second group', 2400);
    } else {
      g.wrong = s.wrong.slice();
      g.mistakes = s.mistakes;
      els.forEach(el => el.classList.add('kn-shake'));
      cue('wrong');
      if (s.result === 'one_away') toast('One away…');
      await wait(400);
      if (!alive) return;
      els.forEach(el => el.classList.remove('kn-shake'));
      if (s.status === 'lost') {
        g.status = 'lost';
        g.guesses = s.grid || [];
        sel = [];
        save();
        board.querySelectorAll('.kn-card').forEach(c => c.setAttribute('aria-pressed', 'false'));
        meta();
        await wait(600);
        for (const k of [0, 1, 2, 3].filter(k => !g.found.includes(k) && D[k])) {
          if (!alive) return;
          await solve(k);
          await wait(420);
        }
        if (!alive) return;
        await wait(300);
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
    const els = [...board.querySelectorAll('.kn-card')].filter(el => sel.includes(el.dataset.w));
    els.forEach((el, k) => setTimeout(() => el.classList.add('kn-hop'), reduced() ? 0 : k * 90));
    await wait(els.length * 90 + 300);
    if (!alive) return;
    els.forEach(el => el.classList.remove('kn-hop'));
    g.guesses.push(sel.slice());
    const gs = D.map(x => x[1]), open = [0, 1, 2, 3].filter(k => !g.found.includes(k));
    const hit = open.find(k => gs[k].every(w => sel.includes(w)));
    if (hit !== undefined) {
      const first = g.found.length === 0;
      await solve(hit);
      if (!alive) return;
      if (g.found.length === 4) {
        g.status = 'won';
        save();
        await wait(F && F.live() ? 520 : 250);
        if (!alive) return;
        await celebrate();
        if (!alive) return;
        busy = false;
        meta();
        openResult(undefined, true);
        return;
      }
      if (first) toast('Knots stay for their second group', 2400);
    } else {
      const best = Math.max(...open.map(k => gs[k].filter(w => sel.includes(w)).length));
      g.wrong.push(key);
      g.mistakes++;
      els.forEach(el => el.classList.add('kn-shake'));
      cue('wrong');
      if (best === 3) toast('One away…');
      await wait(400);
      if (!alive) return;
      els.forEach(el => el.classList.remove('kn-shake'));
      if (g.mistakes >= 4) {
        g.status = 'lost';
        sel = [];
        save();
        board.querySelectorAll('.kn-card').forEach(c => c.setAttribute('aria-pressed', 'false'));
        meta();
        await wait(600);
        for (const k of [0, 1, 2, 3].filter(k => !g.found.includes(k))) {
          if (!alive) return;
          await solve(k);
          await wait(420);
        }
        if (!alive) return;
        await wait(300);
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
  function ringHTML() {
    const gs = D.map(x => x[1]), t = tOf(), names = D.map(x => x[0]);
    const knot = (a, b) => gs[a].find(w => gs[b].includes(w));
    const cat = k => `<div class="kn-rc kn-l${k + 1}"><b>${names[k]}</b><span>${gs[k].filter(w => t[w] === 1).join(', ')}</span></div>`;
    const kc = w => `<div class="kn-rk"><i class="kn-tack" aria-hidden="true"></i>${w}</div>`;
    const said = names.map((n, k) => `${n}: ${gs[k].join(', ')}`).join('; ');
    return `<div class="kn-ring" role="img" aria-label="The loop. ${said}"><svg class="kn-loop" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><rect x="16.7" y="16.7" width="66.6" height="66.6"/></svg>${kc(knot(3, 0))}${cat(0)}${kc(knot(0, 1))}${cat(3)}<div class="kn-rmid" aria-hidden="true">${label()}</div>${cat(1)}${kc(knot(2, 3))}${cat(2)}${kc(knot(1, 2))}</div>`;
  }
  function rowCells(words) {
    if (daily) return words;   // a daily knot's guesses come from the server as share-grid cells already
    const t = tOf(), gs = D.map(x => x[1]);
    return words.map(w => t[w] === 2 ? 'k' : String(gs.findIndex(gr => gr.includes(w))));
  }
  // The win: the bands pulse round the loop and their tacks hop, then the UNTIED stamp slams on and paper flies.
  // A tap or a key skips to the end.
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
        stampEl.classList.add('kn-set');
        if (skipped === true) {
          addEventListener('click', eat, {capture: true, once: true});
          setTimeout(() => removeEventListener('click', eat, true), 600);
        }
        done();
      };
      const skip = () => finish(true);
      party = finish;
      stampEl.classList.remove('kn-set');
      ref('stampNo').textContent = `${label()}${g.mistakes ? '' : ' · Perfect'}`;
      stampEl.hidden = false;
      if (reduced()) {
        anims.push(stampEl.animate([{opacity: 0}, {opacity: 1}], {duration: 250, fill: 'backwards'}));
        cue('stamp');
        timers.push(setTimeout(finish, 650));
        return;
      }
      root.addEventListener('pointerdown', skip, true);
      addEventListener('keydown', skip, true);
      cue('roll');
      board.querySelectorAll('.kn-band').forEach((b, k) => {
        anims.push(b.animate([{transform: 'none'}, {transform: 'scale(1.03)', offset: .4}, {transform: 'none'}], {duration: 360, delay: k * 110, easing: 'ease-out'}));
        b.querySelectorAll('.kn-tack').forEach(t => anims.push(t.animate([{transform: 'none'}, {transform: 'translateY(-7px) scale(1.3)', offset: .45}, {transform: 'none'}], {duration: 380, delay: k * 110, easing: 'ease-out'})));
      });
      const at = 560, land = at + Math.round(380 * .7), base = 'translate(-50%,-50%) rotate(-9deg)';
      anims.push(stampEl.animate([
        {opacity: 0, transform: 'translate(-50%,-50%) rotate(-17deg) scale(2.4)', easing: 'cubic-bezier(.6,0,.95,.55)'},
        {opacity: 1, transform: 'translate(-50%,-50%) rotate(-8deg) scale(.92)', offset: .7, easing: 'ease-out'},
        {transform: 'translate(-50%,-50%) rotate(-9deg) scale(1.03)', offset: .86},
        {opacity: 1, transform: base}], {duration: 380, delay: at, fill: 'backwards'}));
      timers.push(setTimeout(() => {
        anims.push(stage.animate([{transform: 'none'}, {transform: 'translateY(5px) scale(.993)'}, {transform: 'translateY(-1px)'}, {transform: 'none'}], {duration: 260, easing: 'ease-out'}));
        if (F && F.burst) {
          const r = stampEl.getBoundingClientRect();
          bits = F.burst(r.left + r.width / 2, r.top + r.height / 2, {n: g.mistakes ? 50 : 72, w: r.width * .7, h: r.height * .5, ring: 240});
        }
        cue('stamp');
      }, land));
      timers.push(setTimeout(finish, land + 950));
    });
  }
  // fresh: straight after a win, so the card fills in with a little ceremony
  function openResult(s, fresh) {
    const won = g.status === 'won', m = g.mistakes, name = daily ? (daily.today ? 'Knot of the day' : `Daily knot No. ${daily.number}`) : `Knot ${cur + 1}`;
    ref('rTitle').textContent = won ? ['Perfect!', 'Nice one!', 'Got there!', 'Phew!'][m] : 'Still tied';
    ref('rText').textContent = won
      ? (m ? `${name} untied with ${m} mistake${m > 1 ? 's' : ''}.` : `${name} untied without a single mistake.`)
      : `${name} held this time. Here’s how the loop fits together.`;
    if (daily) {
      const note = ref('rNote'), html = daily.note(s || null);
      note.innerHTML = html || '';
      note.hidden = !html;
    }
    ref('ring').innerHTML = ringHTML();
    ref('rows').innerHTML = g.guesses.map(r => `<div>${rowCells(r).map(c => c === 'k' ? '<i class="kn-kt"></i>' : `<i class="kn-l${+c + 1}"></i>`).join('')}</div>`).join('');
    act('copy').innerHTML = `${ICON('copy')}Copy result`;
    ref('copyBox').hidden = true;
    show(resD);
    if (fresh && won) {
      cue('tally', {n: g.guesses.length});
      if (F && F.tally) F.tally(ref('rTitle'), [...ref('rows').children]);
    }
  }
  function openFiles() {
    let solved = 0;
    ref('fileGrid').innerHTML = P.map((p, i) => {
      const x = store.games[i + 1];
      const st = !x ? 'new' : x.status === 'won' ? 'won' : x.status === 'lost' ? 'lost' : Array.isArray(x.guesses) && x.guesses.length ? 'prog' : 'new';
      if (st === 'won') solved++;
      const mark = {won: '✓', lost: '✗', prog: '•', new: ''}[st];
      const label = {won: 'untied', lost: 'unsolved', prog: 'in progress', new: 'not started'}[st];
      return `<button type="button" class="kn-file ${st}${i === cur ? ' cur' : ''}" data-i="${i}" aria-label="Knot ${i + 1}, ${label}"><span>${i + 1}</span><small aria-hidden="true">${mark}</small></button>`;
    }).join('');
    ref('tally').textContent = `${solved} of ${P.length} knots untied.`;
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
    b.classList.remove('kn-armed');
    void b.offsetWidth;
    b.classList.add('kn-armed');
    clearTimeout(armT);
    armT = setTimeout(() => b.classList.remove('kn-armed'), 800);
  }
  async function copy(btn) {
    const text = `Knot ${daily ? `Daily No. ${daily.number}` : `No. ${cur + 1}`}\n` + g.guesses.map(r => rowCells(r).map(c => c === 'k' ? KNOT : EMO[+c]).join('')).join('\n');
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
    const card = t.closest('.kn-card');
    if (card) { pick(card); return; }
    const file = t.closest('.kn-file');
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
        if (!busy && g) { if (sel.length) cue('clear', {n: sel.length}); sel = []; board.querySelectorAll('.kn-card').forEach(c => c.setAttribute('aria-pressed', 'false')); meta(); }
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
  const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); });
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
site.games.knot = {title: 'Knot', cases: P.length, key: KEY, mount};
})();

/* Running Stitch: sixteen cards make four groups of four, and each group has an order (planets out from the Sun, a word
   ladder). A group only counts when its four cards are picked in order, first to last or last to first. Built on games/kit.js.
   Each puzzle lists its groups, each with the rule for its order and its words in that order. Every puzzle has one group
   ordered by the words themselves, and at least one card that would fit a second group if that group were a card short.
   tools/running_stitch_check.py checks the sixteen cards split only one way. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {};
const K = site.kit;
const P = [
  [['Change one letter at a time', 'COLD CORD CARD WARD'], ['Temperatures, coldest first', 'FREEZING COOL HOT BOILING'], ['Bridge suits, lowest first', 'CLUBS DIAMONDS HEARTS SPADES'], ['Times of day, from dawn', 'DAWN NOON DUSK MIDNIGHT']],
  [['Sound like numbers, smallest first', 'WON TOO FOR ATE'], ['Playing cards, lowest first', 'TEN JACK QUEEN KING'], ['Musical notes, shortest first', 'QUAVER CROTCHET MINIM SEMIBREVE'], ['Ages of history, earliest first', 'STONE COPPER BRONZE IRON']],
  [['One more letter each time', 'EAR HEAR HEART HEARTH'], ['Body parts, top to bottom', 'HEAD SHOULDER HIP KNEE'], ['Imperial measures, smallest first', 'GILL PINT QUART GALLON'], ['Months, in order', 'JANUARY APRIL JULY OCTOBER']],
  [['The vowel moves on, from A to O', 'TAN TEN TIN TON'], ['Wedding anniversaries, earliest first', 'PAPER COTTON LEATHER WOOD'], ['Chinese zodiac, in order', 'RAT OX TIGER RABBIT'], ['Baseball bases, in running order', 'FIRST SECOND THIRD HOME']],
  [['Hidden numbers, smallest first', 'MONEY NETWORK WEIGHT OFTEN'], ['Imperial weights, lightest first', 'OUNCE POUND STONE TON'], ['Planets, out from the Sun', 'VENUS MARS SATURN URANUS'], ['Seasons, from spring', 'SPRING SUMMER AUTUMN WINTER']],
  [['Rhyme with one, two, three and four', 'SUN SHOE TREE DOOR'], ['An oak’s life, from the start', 'ACORN SEEDLING SAPLING OAK'], ['Army units, smallest first', 'SQUAD PLATOON COMPANY BATTALION'], ['Greek letters, in order', 'ALPHA DELTA SIGMA OMEGA']],
  [['Sound like letters, A to Z', 'SEA EYE TEA WHY'], ['Bodies of water, smallest first', 'PUDDLE POND LAKE OCEAN'], ['Meals, earliest first', 'BREAKFAST BRUNCH LUNCH SUPPER'], ['Snooker balls, lowest value first', 'YELLOW GREEN BROWN PINK']],
  [['One more letter each time', 'RAN RAIN TRAIN STRAIN'], ['Wet weather, lightest first', 'MIST DRIZZLE SHOWER DOWNPOUR'], ['Getting about, slowest first', 'WALK BIKE CAR PLANE'], ['Navy ranks, lowest first', 'ENSIGN LIEUTENANT COMMANDER ADMIRAL']],
  [['Each makes a word with the next', 'FOOT BALL ROOM MATE'], ['Imperial lengths, shortest first', 'INCH YARD FURLONG MILE'], ['American school years, first to last', 'FRESHMAN SOPHOMORE JUNIOR SENIOR'], ['Loudness in music, quietest first', 'PIANISSIMO PIANO FORTE FORTISSIMO']],
  [['Hide a run of three letters, earliest first', 'DEFT HIJACK CANOPY STUDY'], ['Best to worst', 'BEST BETTER WORSE WORST'], ['Waves, longest first', 'RADIO MICROWAVE INFRARED ULTRAVIOLET'], ['NATO alphabet, in order', 'BRAVO ECHO HOTEL LIMA']]
].map(p => p.map(([n, w]) => [n, w.split(' ')]));

const KEY = 'running-stitch-v2';
const groupsOf = i => P[i].map(g => g[1]);
const same = (a, b) => a.length === b.length && a.every((w, n) => w === b[n]);
const inOrder = (pick, g) => same(pick, g) || same(pick, g.slice().reverse());
const keyOf = pick => { const a = pick.join('|'), b = pick.slice().reverse().join('|'); return a < b ? a : b; };

function fresh(i, random) {
  const gs = groupsOf(i), words = gs.flat();
  let order, n = 0;
  do { order = K.shuffle(words.slice(), random ? Math.random : K.rng(92821 * (i + 1) + n)); n++; }
  while (n < 40 && [0, 1, 2, 3].some(r => gs.some(g => g.every(w => order.slice(r * 4, r * 4 + 4).includes(w)))));
  return {order, found: [], mistakes: 0, guesses: [], wrong: [], status: 'play'};
}
function valid(x, i) {
  if (!x || !Array.isArray(x.order) || !Array.isArray(x.found) || !Array.isArray(x.guesses) || !Array.isArray(x.wrong)) return false;
  if (!Number.isInteger(x.mistakes) || !['play', 'won', 'lost'].includes(x.status)) return false;
  if (x.found.some(k => !(k >= 0 && k < 4)) || new Set(x.found).size !== x.found.length) return false;
  const gs = groupsOf(i), left = gs.filter((g, k) => !x.found.includes(k)).flat();
  return x.order.slice().sort().join('|') === left.sort().join('|');
}
function settle(x) {
  if (x.status === 'lost' && x.found.length < 4) { x.found.push(...[0, 1, 2, 3].filter(k => !x.found.includes(k))); x.order = []; }
}

function board(api) {
  let sel = [], fresh = -1;
  // In a daily the server keeps the groups: each one arrives once it's found, and the rest when the daily is over.
  const daily = api.daily;
  let D = null;
  const group = k => (daily ? D[k] : P[api.cur][k]);
  function band(k) {
    const [name, words] = group(k);
    return `<div class="gk-band gk-l${k + 1}${k === fresh ? ' gk-fresh' : ''}" role="group" aria-label="${api.esc(name)}: ${words.join(', ')}"><svg class="gk-thread" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 3Q50 13 100 3"/></svg><i class="gk-tack" aria-hidden="true"></i><i class="gk-tack gk-r" aria-hidden="true"></i><b>${api.esc(name)}</b><span>${words.join(' <i class="rs-dash" aria-hidden="true"></i> ')}</span></div>`;
  }
  function draw() {
    const g = api.g;
    api.board.innerHTML = g.found.map(band).join('') + g.order.map(w => {
      const n = sel.indexOf(w);
      return `<button type="button" class="gk-card rs-card" data-w="${w}" aria-pressed="${n > -1}"${n > -1 ? ` data-n="${n + 1}"` : ''} aria-label="${w}${n > -1 ? `, picked ${n + 1}` : ''}"><span>${w}</span></button>`;
    }).join('');
    if (fresh > -1 && api.F) api.F.land(api.board.querySelector('.gk-fresh'), api.stage);
    fresh = -1;
  }
  // The pins on picked cards show the order they were picked in.
  function number() {
    api.board.querySelectorAll('.rs-card').forEach(c => {
      const n = sel.indexOf(c.dataset.w);
      c.setAttribute('aria-pressed', String(n > -1));
      if (n > -1) { c.dataset.n = n + 1; c.setAttribute('aria-label', `${c.dataset.w}, picked ${n + 1}`); }
      else { delete c.dataset.n; c.setAttribute('aria-label', c.dataset.w); }
    });
  }
  async function solve(k, how = 'solve') {
    const g = api.g, words = group(k)[1];
    api.board.querySelectorAll('.rs-card').forEach(el => { if (words.includes(el.dataset.w)) el.classList.add('gk-out'); });
    await api.wait(240);
    if (!api.alive()) return;
    g.found.push(k);
    g.order = g.order.filter(w => !words.includes(w));
    sel = sel.filter(w => !words.includes(w));
    fresh = k;
    api.flip(() => api.render());
    api.cue(how, {n: g.found.length});
    api.save();
  }
  const learn = s => {
    s.solved.forEach(x => { D[x.i] = [x.name, x.words]; });
    if (s.groups) s.groups.forEach((x, k) => { D[k] = [x.name, x.words]; });
  };
  return {
    fromServer(s, mine) {
      D = [null, null, null, null];
      learn(s);
      const loose = mine && mine.length === s.board.length && s.board.every(w => mine.includes(w)) ? mine.slice() : s.board.slice();
      const g = {order: loose, found: s.solved.map(x => x.i), mistakes: s.mistakes, guesses: s.grid || [], wrong: s.wrong.slice(), status: s.status};
      if (g.status === 'lost' && D.every(Boolean)) { g.found.push(...[0, 1, 2, 3].filter(k => !g.found.includes(k))); g.order = []; }
      return g;
    },
    keep: () => api.g.order.slice(),
    enter() { sel = []; fresh = -1; },
    draw,
    pick(el) {
      const w = el.dataset.w, k = sel.indexOf(w);
      if (k > -1) sel.splice(k, 1);
      else if (sel.length < 4) sel.push(w);
      else return;
      number();
      api.meta();
      api.cue(k < 0 ? 'pick' : 'unpick', {n: sel.length});
      if (k < 0 && sel.length === 4) api.arm();
    },
    act(name) {
      if (name === 'shuffle') { api.flip(() => { api.shuffle(api.g.order); api.render(); }, {tilt: true, stagger: .014}); api.save(); api.cue('shuffle'); }
      if (name === 'deselect' && sel.length) { api.cue('clear', {n: sel.length}); sel = []; number(); api.meta(); }
    },
    canSubmit: () => sel.length === 4,
    selected: () => sel.length,
    async submit() {
      if (daily) return this.submitDaily();
      const g = api.g, key = keyOf(sel), gs = groupsOf(api.cur);
      if (g.wrong.includes(key)) { api.toast('Already guessed!'); return; }
      api.busy = true;
      const els = sel.map(w => api.board.querySelector(`.rs-card[data-w="${w}"]`));
      els.forEach((el, n) => setTimeout(() => el.classList.add('gk-hop'), api.reduced() ? 0 : n * 110));
      await api.wait(els.length * 110 + 300);
      if (!api.alive()) return;
      els.forEach(el => el.classList.remove('gk-hop'));
      g.guesses.push(sel.slice());
      const open = [0, 1, 2, 3].filter(k => !g.found.includes(k));
      const hit = open.find(k => inOrder(sel, gs[k])), four = open.find(k => gs[k].every(w => sel.includes(w)));
      if (hit !== undefined) {
        await solve(hit);
        if (!api.alive()) return;
        if (g.found.length === 4) { await api.win(); return; }
        if (g.found.length === 3) api.toast('The last four still need putting in order', 2200);
      } else {
        g.wrong.push(key);
        const best = Math.max(...open.map(k => gs[k].filter(w => sel.includes(w)).length));
        if (four !== undefined) api.toast('Right four, wrong order', 2200);
        else if (best === 3) api.toast('One away…');
        if (await api.mistake(els)) { sel = []; number(); await api.lose(); return; }
        if (!api.alive()) return;
      }
      api.busy = false;
      api.save();
    },
    // A daily's guess goes to the server, which keys a wrong guess by its four cards, or by their order
    // (either way round) when they are a group picked out of order.
    async submitDaily() {
      const g = api.g, picked = sel.slice(), a = picked.join('|'), b = picked.slice().reverse().join('|');
      if (g.wrong.includes(picked.slice().sort().join('|')) || g.wrong.includes('order:' + (a < b ? a : b))) { api.toast('Already guessed!'); return; }
      api.busy = true;
      const req = api.send(picked);
      const els = picked.map(w => api.board.querySelector(`.rs-card[data-w="${w}"]`));
      els.forEach((el, n) => setTimeout(() => el.classList.add('gk-hop'), api.reduced() ? 0 : n * 110));
      await api.wait(els.length * 110 + 300);
      if (!api.alive()) return;
      const s = await req;
      if (!api.alive()) return;
      els.forEach(el => el.classList.remove('gk-hop'));
      if (!s) { api.busy = false; return; }
      g.wrong = s.wrong.slice();
      learn(s);
      if (s.grid) g.guesses = s.grid;
      if (s.result === 'already') { api.toast('Already guessed!'); api.busy = false; return; }
      if (s.result === 'correct') {
        await solve(s.solved[s.solved.length - 1].i);
        if (!api.alive()) return;
        if (s.status === 'won') { await api.win(s); return; }
        if (g.found.length === 3) api.toast('The last four still need putting in order', 2200);
        api.busy = false;
        return;
      }
      if (s.result === 'order') api.toast('Right four, wrong order', 2200);
      else if (s.result === 'one_away') api.toast('One away…');
      await api.mistakeTo(s.mistakes, els);
      if (!api.alive()) return;
      if (s.status === 'lost') { sel = []; number(); await api.lose(s); return; }
      api.busy = false;
      api.save();
    },
    async reveal() {
      sel = [];
      number();
      for (const k of [0, 1, 2, 3].filter(k => !api.g.found.includes(k))) {
        if (!api.alive()) return;
        await solve(k, 'reveal');
        await api.wait(420);
      }
    },
    picture() {
      return `<div class="rs-sum">${(daily ? D : P[api.cur]).filter(Boolean).map(([name, words], k) => `<div class="gk-band gk-l${k + 1}"><b>${api.esc(name)}</b><span>${words.join(' <i class="rs-dash" aria-hidden="true"></i> ')}</span></div>`).join('')}</div>`;
    },
    rows: () => api.g.guesses,
    // One square per card, in the colour of its group; a guess with the right four in the wrong order gets a mark after it.
    // A daily's rows come from the server already as groups (0 to 3), with s for that mark.
    cells(guess) {
      if (daily) return guess.map(c => (c === 's' ? 'rs-swap' : `gk-l${c + 1}`));
      const gs = groupsOf(api.cur), k = gs.findIndex(g => g.every(w => guess.includes(w)));
      const sq = guess.map(w => `gk-l${gs.findIndex(g => g.includes(w)) + 1}`);
      return k > -1 && !inOrder(guess, gs[k]) ? sq.concat('rs-swap') : sq;
    }
  };
}

site.games = site.games || {};
site.games['running-stitch'] = K.make({
  id: 'running-stitch', title: 'Running Stitch', key: KEY, count: P.length, unit: 'puzzle', units: 'puzzles', cls: 'rs', ofDay: 'Running Stitch of the day',
  lede: 'Find the four groups, and pick each one in order. Either end can go first.',
  how: `<p>Sixteen cards make four groups of four, and each group has its own order, such as smallest to biggest or first to last. In one group the order comes from the words themselves, like a word ladder that changes one letter at a time.</p>
      <ul>
        <li>Tap the four cards of a group in order, then press <b>Submit</b>. The pins show the order you picked.</li>
        <li>Either direction counts, so smallest first and biggest first are both right.</li>
        <li>Some cards look as if they could go in two groups. Each one belongs to just one.</li>
        <li>You have four pins, and each wrong guess costs one. <b>One away</b> means three of your four belong together, and <b>Right four, wrong order</b> means you have the group but not its order.</li>
      </ul>
      <p>For example, SECOND, MINUTE, HOUR and DAY are lengths of time, shortest first.</p>
      <div class="gk-band gk-l2 rs-eg" aria-hidden="true"><b>Lengths of time, shortest first</b><span>Second <i class="rs-dash"></i> Minute <i class="rs-dash"></i> Hour <i class="rs-dash"></i> Day</span></div>`,
  stamp: 'Sewn up', done: 'sewn up', see: 'See the groups', lost: 'Came apart at the seams',
  lostText: name => `${name} came apart this time. Here are the four groups in order.`,
  rowsLabel: 'Your guesses, one row per guess, coloured by group; a guess with the right four in the wrong order is marked',
  emoji: c => ({'gk-l1': '🟨', 'gk-l2': '🟦', 'gk-l3': '🟧', 'gk-l4': '🟪', 'rs-swap': '🔀'}[c] || '⬜'),
  controls: [['shuffle', 'Shuffle', 'shuffle'], ['deselect', 'Deselect all'], ['submit', 'Submit', null, true]],
  fresh, valid, settle, board
});
})();

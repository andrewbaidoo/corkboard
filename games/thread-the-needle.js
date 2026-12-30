/* Thread the Needle: nine cards make one thread, and each pair of neighbours makes one word (flag, pole, star: flagpole,
   polestar). The first card is threaded already; the player adds the rest one at a time. Built on games/kit.js.
   Any card that makes a word with the end of the thread goes on, even when it leads nowhere, and only one order uses all
   nine cards. A card that makes no word is a mistake, and so is each card taken back off with Unpick.
   Each puzzle lists the words in thread order, then every other pair among its nine cards that makes a word: the wrong
   turns the game has to accept. tools/thread_check.py checks there is one thread and no wrong turn runs too deep. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {};
const K = site.kit;
const P = [
  ['FLAG POLE STAR RED HEAD LOCK STEP MOTHER SHIP', 'FLAG SHIP|HEAD SHIP|STAR SHIP'],
  ['DAY DREAM BOAT HOUSE WORK SHOP FRONT LINE MAN', 'BOAT MAN|FRONT MAN|HOUSE BOAT|HOUSE MAN|WORK DAY|WORK HOUSE|WORK MAN'],
  ['HOT KEY NOTE BOOK END EAR RING WORM HOLE', 'BOOK WORM|EAR WORM|END NOTE|KEY HOLE|KEY RING'],
  ['SEA SIDE KICK BACK DROP OUT POST CARD BOARD', 'BACK BOARD|BACK SIDE|DROP KICK|OUT BACK|OUT BOARD|OUT SIDE|SEA BOARD|SIDE BOARD'],
  ['WORK HORSE HAIR PIN HEAD LAMP POST MAN HOLE', 'HEAD MAN|HORSE MAN|PIN HOLE|WORK MAN'],
  ['ROSE WOOD CUT BACK HAND STAND OFF ICE HOUSE', 'BACK HOUSE|CUT OFF|HAND OFF|OFF HAND|WOOD HOUSE'],
  ['SIDE SHOW DOWN TURN OVER NIGHT LIFE TIME LINE', 'DOWN SIDE|DOWN TIME|LIFE LINE|NIGHT TIME|OVER TIME|OVER TURN|SHOW TIME|SIDE LINE|TURN DOWN'],
  ['LIFT OFF HAND GUN PLAY BACK FIRE BALL ROOM', 'BACK HAND|BACK ROOM|GUN FIRE|HAND BALL|HAND OFF|PLAY OFF|PLAY ROOM'],
  ['OVER SAW MILL STONE WALL PAPER WORK HOUSE MATE', 'HOUSE WORK|MILL WORK|OVER WORK|STONE WORK|WORK MATE'],
  ['BACK STOP OVER LOOK OUT BREAK UP LAND MARK', 'BACK UP|BREAK OUT|LOOK UP|MARK UP|OUT BACK|OUT LAND|OUT LOOK|OVER LAND']
].map(([w, more]) => {
  const words = w.split(' '), joins = new Set(words.slice(1).map((b, n) => `${words[n]}>${b}`));
  more.split('|').forEach(p => joins.add(p.replace(' ', '>')));
  return {words, joins};
});

const KEY = 'thread-the-needle-v2';
const said = (a, b) => (a + b).toLowerCase();   // every join is a closed compound, so the word is the two run together

function fresh(i, random) {
  const ws = P[i].words, r = random ? Math.random : K.rng(6151 * (i + 1));
  let rest, n = 0;
  // Never deal the next card straight after the last one in reading order: that would give the first step away.
  do { rest = K.shuffle(ws.slice(1), r); n++; } while (n < 30 && rest[0] === ws[1]);
  return {order: [ws[0], ...rest], k: 1, mistakes: 0, guesses: [], wrong: [], status: 'play'};
}
// Any thread the rules allow is a fair save: it starts on the first card and every neighbour makes a word.
function valid(x, i) {
  const {words: ws, joins} = P[i];
  if (!x || !Array.isArray(x.order) || !Array.isArray(x.guesses) || !Array.isArray(x.wrong)) return false;
  if (!Number.isInteger(x.mistakes) || x.mistakes < 0 || x.mistakes > K.MAX) return false;
  if (!Number.isInteger(x.k) || x.k < 1 || x.k > ws.length || !['play', 'won', 'lost'].includes(x.status)) return false;
  if (x.order.slice().sort().join('|') !== ws.slice().sort().join('|') || x.order[0] !== ws[0]) return false;
  if (!x.guesses.every(q => Array.isArray(q) && typeof q[0] === 'string' && [0, 1, 2].includes(q[1]))) return false;
  if (x.status === 'won' && x.k < ws.length) return false;
  return x.order.slice(1, x.k).every((w, n) => joins.has(`${x.order[n]}>${w}`));
}
function settle(x, i) {
  if (x.status === 'lost') { x.order = P[i].words.slice(); x.k = x.order.length; }
}

function board(api) {
  // In a daily the server holds the thread and its joins: it says after each move whether the thread is stuck,
  // and shows the real thread (known) once the daily is over.
  let sel = null, grow = -1, svg = null, known = null;
  const daily = api.daily;
  const truth = () => (daily ? known : P[api.cur].words);
  const end = () => api.g.order[api.g.k - 1];
  const joins = (a, b) => P[api.cur].joins.has(`${a}>${b}`);
  // Stuck: cards are left, but none of them makes a word with the end of the thread.
  const stuck = () => {
    const g = api.g;
    if (daily) return !!g.stuck && g.k < g.order.length;
    return g.k < g.order.length && !g.order.slice(g.k).some(w => joins(end(), w));
  };
  const stuckSay = () => `Nothing left joins on after ${end()}. Unpick to go back.`;
  function draw() {
    const g = api.g, last = g.k - 1, limp = g.status === 'play' && stuck();
    api.board.classList.toggle('tn-stuck', limp);
    api.board.innerHTML = g.order.map((w, s) => {
      const on = s < g.k, cls = 'gk-card tn-card' + (on ? ' tn-on' : '') + (s === last ? ' tn-end' : '');
      const tell = on ? `, ${s === 0 ? 'start of the thread' : `threaded, number ${s + 1}`}` : '';
      return `<button type="button" class="${cls}" data-w="${w}" aria-pressed="${sel === w}"${on ? ' aria-disabled="true"' : ''} aria-label="${w}${tell}">${on ? `<b class="tn-no" aria-hidden="true">${s + 1}</b>` : ''}<span>${w}</span></button>`;
    }).join('') + '<svg class="tn-line" aria-hidden="true"></svg>';
    svg = api.board.querySelector('.tn-line');
    thread(limp);
  }
  // The thread runs along the top of each threaded card, dips across the gap to the next, and at the end of a row loops
  // round the edge and back along the gap below to start the next row. The needle sits where the next card will go,
  // and droops when nothing left can follow.
  function thread(limp = api.board.classList.contains('tn-stuck')) {
    if (!svg) return;
    const g = api.g, B = api.board.getBoundingClientRect(), cards = [...api.board.querySelectorAll('.tn-card')];
    if (!cards.length || !(B.width > 0)) return;
    const box = cards.map(c => ({l: c.offsetLeft, r: c.offsetLeft + c.offsetWidth, t: c.offsetTop, b: c.offsetTop + c.offsetHeight}));   // where each card belongs, even while it's still on its way there
    svg.setAttribute('viewBox', `0 0 ${B.width} ${B.height}`);
    svg.setAttribute('width', B.width);
    svg.setAttribute('height', B.height);
    const y = s => box[s].t + 15, segs = [];
    for (let s = 0; s < g.k; s++) {
      const a = box[s], first = s === 0;
      segs.push(`M${(a.l + (first ? 12 : 0)).toFixed(1)} ${y(s).toFixed(1)}H${a.r.toFixed(1)}`);   // across the card
      if (s + 1 >= g.k) break;
      const b = box[s + 1];
      if (Math.abs(b.t - a.t) < 4) {
        const mx = (a.r + b.l) / 2;
        segs.push(`M${a.r.toFixed(1)} ${y(s).toFixed(1)}Q${mx.toFixed(1)} ${(y(s) + 6).toFixed(1)} ${b.l.toFixed(1)} ${y(s + 1).toFixed(1)}`);
      } else {
        const gap = (a.b + b.t) / 2, R = B.width + 7, L = -7;
        segs.push(`M${a.r.toFixed(1)} ${y(s).toFixed(1)}C${(R + 3).toFixed(1)} ${y(s).toFixed(1)} ${R.toFixed(1)} ${gap.toFixed(1)} ${(B.width - 12).toFixed(1)} ${gap.toFixed(1)}` +
          `H12C${L.toFixed(1)} ${gap.toFixed(1)} ${(L - 3).toFixed(1)} ${y(s + 1).toFixed(1)} ${b.l.toFixed(1)} ${y(s + 1).toFixed(1)}`);
      }
    }
    const e = box[g.k - 1], more = g.k < cards.length, wrapNext = more && box[g.k] && Math.abs(box[g.k].t - e.t) > 4;
    const nx = e.r + (wrapNext && !limp ? 2 : 3), ny = y(g.k - 1), turn = limp ? 38 : wrapNext ? 90 : 0;
    svg.innerHTML = segs.map((d, n) => `<path class="tn-s${n >= grow && grow > -1 ? ' tn-grow' : ''}" d="${d}"/>`).join('') +
      `<circle class="tn-knot" cx="${(box[0].l + 12).toFixed(1)}" cy="${y(0).toFixed(1)}" r="5"/>` +
      (more ? `<g class="tn-needle" transform="translate(${nx.toFixed(1)} ${ny.toFixed(1)}) rotate(${turn})"><path d="M-3 0C-3-3-1-3.4 3-3.3C18-2.9 33-1.5 46 0 33 1.5 18 2.9 3 3.3-1 3.4-3 3-3 0Z"/><ellipse cx="4.6" cy="0" rx="4" ry="1.2"/></g>` : '');
    if (grow > -1 && !api.reduced()) svg.querySelectorAll('.tn-grow').forEach((p, n) => {
      const len = p.getTotalLength();
      p.animate([{strokeDasharray: `${len} ${len}`, strokeDashoffset: len}, {strokeDasharray: `${len} ${len}`, strokeDashoffset: 0}], {duration: 380, delay: n * 120, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'backwards'});
    });
    grow = -1;
  }
  async function add(w, how = 'solve') {
    const g = api.g, at = g.order.indexOf(w);
    [g.order[g.k], g.order[at]] = [g.order[at], g.order[g.k]];
    g.k++;
    sel = null;
    grow = 2 * g.k - 3;   // the gap into the new card and the line across it
    api.flip(() => api.render(), {bounce: .25});
    api.cue(how, {n: Math.min(4, 1 + Math.floor((g.k - 2) / 2))});
    api.save();
  }
  // The last card comes off: its stretch of thread winds back first. The card stays where it is, first of the loose ones.
  async function drop() {
    const g = api.g, paths = svg ? [...svg.querySelectorAll('.tn-s')].slice(-2).reverse() : [];
    if (!api.reduced()) {
      const runs = paths.map((p, n) => {
        const len = p.getTotalLength();
        return p.animate([{strokeDasharray: `${len} ${len}`, strokeDashoffset: 0}, {strokeDasharray: `${len} ${len}`, strokeDashoffset: -len}], {duration: 200, delay: n * 150, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards'}).finished.catch(() => {});
      });
      await Promise.all(runs);
    }
    if (!api.alive()) return;
    g.k--;
    api.render();
  }
  // A daily's move or unpick that the server has answered: the board follows its state.
  function follow(s) {
    const g = api.g;
    g.wrong = s.wrong.slice();
    g.stuck = s.stuck;
    if (s.groups) known = s.groups.thread;
    if (s.grid) g.guesses = s.grid;
  }
  return {
    fromServer(s, mine) {
      known = s.groups ? s.groups.thread : null;
      const loose = mine && mine.length === s.board.length && s.board.every(w => mine.includes(w)) ? mine.slice() : s.board.slice();
      const g = {order: s.thread.concat(loose), k: s.thread.length, mistakes: s.mistakes, guesses: s.grid || [], wrong: s.wrong.slice(), status: s.status, stuck: s.stuck};
      if (g.status === 'lost' && known) { g.order = known.slice(); g.k = known.length; g.stuck = false; }
      return g;
    },
    keep: () => api.g.order.slice(api.g.k),
    enter() {
      sel = null; grow = -1;
      if (api.g.status === 'play' && stuck()) setTimeout(() => { if (api.alive() && api.g.status === 'play' && stuck()) api.toast(stuckSay(), 2600); }, 50);
    },
    draw,
    resized: () => thread(),
    controls(live) {
      const b = api.act('unpick');
      if (b) b.disabled = !live || api.g.k < 2;
    },
    pick(el) {
      const w = el.dataset.w, g = api.g;
      if (g.order.indexOf(w) < g.k) { api.toast(w === g.order[0] ? 'The thread starts here' : 'That one’s on the thread'); return; }
      if (stuck()) { api.toast(stuckSay(), 2600); api.arm('unpick'); return; }
      const was = sel;
      sel = sel === w ? null : w;
      api.board.querySelectorAll('.tn-card').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.w === sel)));
      api.meta();
      api.cue(sel ? 'pick' : 'unpick', {n: 1});
      if (sel && !was) api.arm();
    },
    async act(name) {
      const g = api.g;
      if (name === 'shuffle') {
        api.flip(() => { g.order = g.order.slice(0, g.k).concat(api.shuffle(g.order.slice(g.k))); api.render(); }, {tilt: true, stagger: .014});
        api.save();
        api.cue('shuffle');
        return;
      }
      if (name !== 'unpick') return;
      if (g.k < 2) { api.toast('The first card stays on'); return; }
      const w = end();
      api.busy = true;
      sel = null;
      if (daily) {
        const s = await api.send(['-'], 'unpick');
        if (!api.alive()) return;
        if (!s) { api.busy = false; return; }
        api.cue('unpick', {n: 1});
        follow(s);
        await drop();
        if (!api.alive()) return;
        await api.mistakeTo(s.mistakes, []);
        if (!api.alive()) return;
        api.save();
        if (s.status === 'lost') { await api.lose(s); return; }
        api.toast(`${w} is off the thread`);
        api.busy = false;
        return;
      }
      for (let n = g.guesses.length - 1; n >= 0; n--) if (g.guesses[n][0] === w && g.guesses[n][1] === 1) { g.guesses[n][1] = 2; break; }
      api.cue('unpick', {n: 1});
      await drop();
      if (!api.alive()) return;
      const out = await api.mistake([]);
      if (!api.alive()) return;
      api.save();
      if (out) { await api.lose(); return; }
      api.toast(`${w} is off the thread`);
      api.busy = false;
    },
    canSubmit: () => !!sel && !stuck(),
    selected: () => (sel ? 1 : 0),
    async submit() {
      const g = api.g, from = end(), key = `${from}>${sel}`;
      if (g.wrong.includes(key)) { api.toast('Already tried'); return; }
      api.busy = true;
      const el = api.board.querySelector(`.tn-card[data-w="${sel}"]`), w = sel;
      const req = daily ? api.send([w]) : null;
      el.classList.add('gk-hop');
      await api.wait(330);
      if (!api.alive()) return;
      if (daily) {
        const s = await req;
        if (!api.alive()) return;
        el.classList.remove('gk-hop');
        if (!s) { api.busy = false; return; }
        follow(s);
        if (s.result === 'already') { api.toast('Already tried'); api.busy = false; return; }
        if (s.result === 'threaded') {
          await add(w);
          if (!api.alive()) return;
          if (s.status === 'won') { api.toast(api.cap(said(from, w)), 1300); await api.win(s); return; }
          if (stuck()) {
            api.toast(`${api.cap(said(from, w))}, but nothing left joins on after ${w}`, 2800);
            api.busy = false;
            api.arm('unpick');
            return;
          }
          api.toast(api.cap(said(from, w)), 1300);
          api.busy = false;
          return;
        }
        api.toast(`${from} and ${w} don’t make one word`, 2200);
        await api.mistakeTo(s.mistakes, [el]);
        sel = null;
        if (!api.alive()) return;
        if (s.status === 'lost') { await api.lose(s); return; }
        el.setAttribute('aria-pressed', 'false');
        api.busy = false;
        return;
      }
      el.classList.remove('gk-hop');
      if (joins(from, sel)) {
        const w = sel;
        g.guesses.push([w, 1]);
        await add(w);
        if (!api.alive()) return;
        if (g.k === g.order.length) { api.toast(api.cap(said(from, w)), 1300); await api.win(); return; }
        if (stuck()) {
          api.toast(`${api.cap(said(from, w))}, but nothing left joins on after ${w}`, 2800);
          api.busy = false;
          api.arm('unpick');
          return;
        }
        api.toast(api.cap(said(from, w)), 1300);
      } else {
        g.guesses.push([sel, 0]);
        g.wrong.push(key);
        api.toast(`${from} and ${sel} don’t make one word`, 2200);
        const out = await api.mistake([el]);
        sel = null;
        if (out) { await api.lose(); return; }
        if (!api.alive()) return;
        el.setAttribute('aria-pressed', 'false');
      }
      api.busy = false;
      api.save();
    },
    // After the fourth mistake: any wrong turn comes off, then the true thread runs out to the end.
    async reveal() {
      const g = api.g, ws = truth();
      if (!ws) return;
      sel = null;
      while (g.k > 1 && g.order.slice(0, g.k).some((w, n) => w !== ws[n]) && api.alive()) { await drop(); await api.wait(120); }
      while (g.k < ws.length && api.alive()) { await add(ws[g.k], 'reveal'); await api.wait(360); }
    },
    parade: () => [...api.board.querySelectorAll('.tn-card')],
    part: () => api.g.k / api.g.order.length,   // how far the needle in the name has got
    picture() {
      const ws = truth() || api.g.order.slice(0, api.g.k);
      return `<ol class="tn-chain" aria-label="The thread">${ws.map((w, n) => `<li><b>${w}</b>${n + 1 < ws.length ? `<small>${said(w, ws[n + 1])}</small>` : ''}</li>`).join('')}</ol>`;
    },
    // Four picks to a row: yellow for a card that stayed on, orange for one that came back off, an outline for a card that made no word.
    rows() { const out = [], gs = api.g.guesses; for (let n = 0; n < gs.length; n += 4) out.push(gs.slice(n, n + 4)); return out; },
    cells: row => row.map(([, s]) => (s === 1 ? 'gk-l1' : s === 2 ? 'gk-l3' : 'gk-miss'))
  };
}

site.games = site.games || {};
site.games['thread-the-needle'] = K.make({
  id: 'thread-the-needle', title: 'Thread the Needle', key: KEY, count: P.length, unit: 'thread', units: 'threads', cls: 'tn', ofDay: 'Thread of the day',
  lede: 'Add the cards one at a time. Each one has to make a word with the card before it.',
  how: `<p>Nine cards make one long thread. Read along it and every pair of neighbours makes one word, so DOG then HOUSE then HOLD gives doghouse and household.</p>
      <ul>
        <li>The first card is threaded already. Tap the card you think comes next, then press <b>Thread</b>.</li>
        <li>If it makes a word with the end of the thread, it goes on, right or wrong. Only one order uses all nine cards, so a wrong turn leaves you with cards that won’t join.</li>
        <li>A card that doesn’t make a word is a mistake. <b>Unpick</b> takes the last card off again, and that counts as a mistake too.</li>
        <li>Four mistakes and the thread snaps.</li>
      </ul>
      <ol class="tn-chain tn-eg" aria-hidden="true"><li><b>Dog</b><small>doghouse</small></li><li><b>House</b><small>household</small></li><li><b>Hold</b></li></ol>`,
  stamp: 'Threaded', done: 'threaded', see: 'See the thread', lost: 'The thread snapped',
  lostText: name => `${name} snapped this time. Here’s how the thread runs.`,
  rowsLabel: 'Your picks in order, four to a row: yellow for a card that stayed on the thread, orange for one you unpicked, an outline for a card that made no word',
  emoji: c => (c === 'gk-l1' ? '🟨' : c === 'gk-l3' ? '🟧' : '⬜'),
  controls: [['shuffle', 'Shuffle'], ['unpick', 'Unpick'], ['submit', 'Thread', true]],
  fresh, valid, settle, board
});
})();

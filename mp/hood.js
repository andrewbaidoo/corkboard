/* The Hoodwinker. A team solves one board, taking turns to guess. One of them can see the answers and wants the rest to run out
   of guesses. If the board is lost, everybody points at somebody, and naming the right person still wins it.
   head: {phase: 'lobby' | 'play' | 'vote' | 'end', n: round, board, order, table: seats in this round, cap: who guesses, k: which guess,
   end and span: the clock, log: [{w, ok, near, cap, by, sw}], st, votes, named, score}
   seat: p {n, k, w, go} the words they back, v {n, for} who they point at, sw: the round in which their switch is ready */
(() => {
'use strict';
const mp = window.mp, {el, wait, cue, list} = mp, T = mp.hood;
const LIVES = 3, LONG = 75000, VOTE = 75000, SEE = 4500, NAMES = ['Dot', 'Moss', 'Rex', 'Juno', 'Otto', 'Fern', 'Pip'];
// Nobody writes down who the Hoodwinker is: every device works it out from the same dice.
const wink = h => h.table[Math.floor(mp.dice(((h.seed || 1) ^ Math.imul(h.n + 1, 0x9E3779B1)) >>> 0)() * h.table.length)];

T.wink = wink;
function mount(root, m, ctx) {
  const me = m.me, H = () => m.head, nap = ms => new Promise(r => setTimeout(r, ms * (window.MP_FAST || 1)));
  let view = '', shownRound = -1, part = null, stop = [], alive = true;
  const nameOf = s => (m.seats[s] ? m.seats[s].name : 'Someone'), isBot = s => !!(m.seats[s] && m.seats[s].bot), At = s => (s === me ? 'You' : nameOf(s));
  const plays = () => (H().table || []).includes(me), board = () => mp.boards[H().board], amWink = () => plays() && wink(H()) === me;
  const people = () => H().table.filter(s => !isBot(s)), timed = () => people().length > 1;
  const btn = (label, fn, go) => el('button', {class: `btn${go ? ' go' : ''}`, type: 'button', onclick: fn}, label);
  const head = el('div', {class: 'mp-head'}), body = el('div', {class: 'mp-body'}), card = el('dialog', {class: 'mp-card', 'aria-label': 'Your card'});
  root.append(head, body, card);
  const picksOf = s => { const p = m.seats[s] && m.seats[s].p, h = H(); return p && p.n === h.n && p.k === h.k ? p.w.filter(w => typeof w === 'string') : []; };
  const found = log => log.filter(g => g.ok).length, missed = log => log.filter(g => !g.ok).length;
  const leftOf = h => { const b = mp.boards[h.board], done = h.log.filter(g => g.ok).map(g => b.home[g.w[0]]); return h.order.filter(w => !done.includes(b.home[w])); };

  function drawHead() {
    const h = H();
    head.replaceChildren(el('a', {class: 'mp-title', href: '#hoodwinker'}, 'The Hoodwinker'), h.phase === 'play' && plays() ? btn('Your card', () => openCard()) : el('span'));
  }
  function go(v) {
    stop.forEach(f => f()); stop = []; part = null; view = v;
    body.replaceChildren();
    ({lobby, play, vote, end})[v]();
    drawHead();
    scrollTo(0, 0);
  }
  function follow() {   // the screen goes with what's happening, but lets the one on show finish first
    const h = H(), ph = h.phase || 'lobby';
    if (view === 'play' && shownRound === h.n && ph !== 'lobby') { part(); return; }
    if (view === 'vote' && shownRound === h.n && ph !== 'lobby') { part(); return; }
    if (ph !== view || shownRound !== h.n) { shownRound = h.n; go(ph); if (ph === 'play' && plays() && !h.log.length) openCard(true); } else if (part) part();
  }

  // ---------- starting ----------
  const next = () => (H().phase ? (H().n || 0) + 1 : 0), begin = seats => { const n = next(); m.once(n, () => { if (next() === n) deal(seats, n); }); };
  function deal(seats, n) {
    const h = H(), all = mp.shuffle(mp.boards.map(b => b.n), mp.dice(h.seed || 1)), b = mp.boards[all[n % all.length]], first = mp.rnd(seats.length), clock = seats.filter(s => !isBot(s)).length > 1;
    m.setHead({phase: 'play', n, board: b.n, order: mp.shuffle(b.groups.flatMap(g => g.words)), table: seats, cap: seats[first], k: 0, log: [], st: '', votes: null, named: null, span: LONG + 20000, end: clock ? Date.now() + LONG + 20000 : 0});
  }
  function lobby() {
    body.append(el('p', {class: 'mp-lede'}, 'Four to eight players, on a call or in the same room. It’s best if you can talk.'));
    const l = mp.lobby(body, m, ctx, {min: 4, max: 8, bots: NAMES, late: 'If you start now, they’re in from the next round.', start: begin});
    part = l.draw;
  }

  // ---------- your card: which side you're on ----------
  function openCard(first) {
    const h = H(), b = board(), used = h.log.some(g => g.sw);
    const close = btn(first ? 'Got it' : 'Close', () => card.close(), true);
    if (amWink()) {
      const flip = btn('', () => { m.put({sw: m.mine.sw === h.n ? -1 : h.n}); cue('pick'); label(); }), said = el('p', null);
      const label = () => { const on = m.mine.sw === h.n; flip.textContent = used ? 'Switch used' : on ? 'Switch is on' : 'Switch a word'; flip.disabled = used; flip.setAttribute('aria-pressed', String(on));
        said.textContent = used ? 'You’ve used your switch for this round.' : on ? 'The next right guess that isn’t yours will have one word swapped for a wrong one.' : 'Once a round you can swap a word in somebody else’s guess, right as it goes in.'; };
      label();
      card.replaceChildren(el('h2', null, 'You’re the Hoodwinker'), el('p', null, 'Make them run out of guesses, and don’t get caught. These are the answers.'),
        el('div', {class: 'mp-answers'}, b.groups.map((g, i) => el('p', {class: `rh-l${i + 1}`}, el('b', null, g.name), el('span', null, g.words.join(', '))))), said, el('div', {class: 'mp-row'}, close, flip));
    } else {
      card.replaceChildren(el('h2', null, 'You’re on the team'), el('p', null, 'One of the others is the Hoodwinker. They can see the answers, and they want you to run out of guesses.'),
        el('p', null, 'Once a round they can swap a word in somebody’s guess, so watch who it happens to. It wasn’t them.'), el('div', {class: 'mp-row'}, close));
    }
    if (!card.open) card.showModal();
    close.focus();
  }

  // ---------- the guesses so far, and who was behind them ----------
  const small = host => mp.fit([...host.querySelectorAll('.mp-four > span')], 6);
  function record(log, told) {
    const b = board();
    return el('ol', {class: 'mp-log'}, log.map(g => {
      const bad = told ? T.astray(b, g.w) : [];
      return el('li', null, el('p', null, mp.face(g.cap, nameOf(g.cap)), el('span', null, `${At(g.cap)}: ${g.ok ? `found “${b.groups[b.home[g.w[0]]].name}”` : g.sw ? `the Hoodwinker swapped ${g.sw.out} for ${g.sw.put}` : g.near ? 'one away' : 'not close'}`)),
        g.ok ? null : el('div', {class: 'mp-four'}, g.w.map(w => el('span', {class: bad.includes(w) ? 'mp-bad' : ''}, el('b', null, w), el('span', {class: 'mp-dots'}, (g.by[w] || []).map(s => mp.face(s, nameOf(s))))))),
        bad.length && !g.sw ? el('small', null, bad.map(w => `${w} belonged in “${b.groups[b.home[w]].name}”.`).join(' ')) : null);
    }));
  }

  // ---------- playing ----------
  function play() {
    const h0 = H(), n = h0.n, b = board(), st = mp.stage(body), line = el('span', {role: 'status', 'aria-live': 'polite'}), clock = el('b', {class: 'mp-clock', hidden: true}), left = mp.clock();
    st.say.append(line, clock);
    let seen = h0.log.length, moving = false, sent = '';
    const s = mp.sorter(st.spot, {groups: b.groups, order: h0.order, lives: LIVES, auto: true, guesses: h0.log.map(g => ({w: g.w})), tap: plays() ? tap : null, say: el('p')});
    const said = el('p', {class: 'mp-callout', role: 'status', 'aria-live': 'polite'}), row = el('div', {class: 'mp-row'}), who = el('ul', {class: 'mp-people'}), past = el('div');
    const submit = btn('Submit', () => { const w = picksOf(me); if (w.length === 4 && !moving) { sent = `${H().n}-${H().k}`; m.put({p: {n: H().n, k: H().k, w, go: Date.now()}}); draw(); } }, true), clear = btn('Clear', () => { put([]); cue('clear'); });
    row.append(submit, clear);
    st.after.append(row, said, who, past);
    stop.push(() => s.destroy());
    const put = w => { m.put({p: {n: H().n, k: H().k, w}}); draw(); };
    function tap(w) {
      const h = H();
      if (moving || h.phase !== 'play' || h.log.length !== seen || sent === `${h.n}-${h.k}`) return;
      const now = picksOf(me);
      if (now.includes(w)) { cue('unpick'); put(now.filter(x => x !== w)); } else if (now.length < 4) { cue('pick', {n: now.length + 1}); put([...now, w]); } else said.textContent = 'Four at a time. Tap one to put it back.';
    }
    function draw() {
      const h = H(), mine = h.cap === me;
      if (moving || h.phase !== 'play') return;
      const marks = {};
      h.table.forEach(x => picksOf(x).forEach(w => { (marks[w] = marks[w] || []).push({seat: x, name: nameOf(x)}); }));
      s.paint({on: picksOf(h.cap), mine: picksOf(me), marks});
      line.textContent = !plays() ? `${nameOf(h.cap)} is guessing. You’re in from the next round.` : mine ? (h.table.length > 1 ? 'Your guess. Pick four.' : 'Pick four.') : `${nameOf(h.cap)} is guessing. Tap the words you’d pick.`;
      submit.hidden = !mine;
      submit.disabled = picksOf(me).length !== 4 || sent === `${h.n}-${h.k}`;
      clear.hidden = !plays();
      clear.disabled = !picksOf(me).length || sent === `${h.n}-${h.k}`;
      who.replaceChildren(...h.table.map(x => el('li', {class: x === h.cap ? 'mp-now' : ''}, mp.face(x, nameOf(x)), el('span', null, At(x)), el('small', null, x === h.cap ? 'guessing' : !isBot(x) && x !== me && !m.here(x) ? 'away' : ''))));
      past.replaceChildren(...(h.log.length ? [el('h2', {class: 'mp-sub'}, 'So far'), record(h.log.slice().reverse())] : []));
      small(past);
    }
    async function step() {
      if (moving) return;
      while (alive && view === 'play' && H().n === n && seen < H().log.length) {
        moving = true;
        if (card.open) card.close();
        const g = H().log[seen], was = g.sw ? g.w.map(w => (w === g.sw.put ? g.sw.out : w)) : g.w;
        row.hidden = true;
        line.textContent = g.late ? 'Time’s up, so the most backed words go in.' : g.cap === me ? 'Your guess goes in.' : `${nameOf(g.cap)}’s guess goes in.`;
        clock.hidden = true;
        s.select(was);
        await wait(g.sw ? 900 : 500);
        if (!alive || view !== 'play') return;
        if (g.sw) { line.textContent = `The Hoodwinker swapped ${g.sw.out} for ${g.sw.put}!`; s.select(was.filter(w => w !== g.sw.out)); cue('unpick'); await wait(700); s.select(g.w); cue('pick', {n: 4}); await wait(900); }
        await s.guess(g.w, true);
        if (!alive || view !== 'play') return;
        seen++;
        said.textContent = g.sw ? `${At(g.cap)} had it right, but the Hoodwinker swapped ${g.sw.out} for ${g.sw.put}.` : g.ok ? `${At(g.cap)} found “${b.groups[b.home[g.w[0]]].name}”.` : g.near ? `${g.cap === me ? 'Your' : nameOf(g.cap) + '’s'} guess was one away.` : `${g.cap === me ? 'Your' : nameOf(g.cap) + '’s'} guess wasn’t close.`;
        await wait(g.ok ? 700 : 1100);
      }
      moving = false;
      row.hidden = false;
      if (!alive || view !== 'play') return;
      const h = H();
      if (h.n !== n || h.phase !== 'play') { await wait(1200); if (alive && view === 'play') { shownRound = h.n; go(H().phase); } return; }
      draw();
    }
    part = step;
    const tick = setInterval(() => { const h = H(), ms = h.phase === 'play' && !moving ? left(`${h.n}-${h.k}-${h.end}`, h.end, h.span) : null; clock.hidden = ms == null; if (ms != null) { clock.textContent = mp.mmss(ms); clock.classList.toggle('mp-hurry', ms < 11000); } }, 250);
    stop.push(() => clearInterval(tick));
    draw();
    step();
  }

  // ---------- pointing at somebody ----------
  function vote() {
    const h = H(), n = h.n, st = mp.stage(body), clock = el('b', {class: 'mp-clock', hidden: true}), left = mp.clock(), line = el('span', {role: 'status', 'aria-live': 'polite'});
    st.say.append(line, clock);
    const grid = el('div', {class: 'mp-suspects'}), said = el('p', {class: 'mp-callout', role: 'status', 'aria-live': 'polite'});
    st.spot.append(grid);
    st.after.append(said, el('h2', {class: 'mp-sub'}, 'What happened'), record(h.log, true));
    small(st.after);
    let going = false;
    const forWho = s => { const v = m.seats[s] && m.seats[s].v; return v && v.n === n ? v.for : null; };
    function draw() {
      if (going) return;
      const to = forWho(me), rest = H().table.filter(s => !forWho(s) && (isBot(s) || s === me || m.here(s)));
      line.textContent = 'You’re out of guesses. Who’s the Hoodwinker?';
      grid.replaceChildren(...H().table.filter(s => s !== me).map(s => el('button', {class: 'rh-card mp-suspect', type: 'button', 'aria-pressed': String(to === s), disabled: !plays(), onclick: () => { cue('pick', {n: 2}); m.put({v: {n, for: s}}); draw(); }}, mp.face(s, nameOf(s), true), el('span', null, nameOf(s)))));
      said.textContent = !plays() ? 'They’re deciding.' : !to ? 'Point at somebody. If most of you pick the right person, you still win.' : rest.length ? `Waiting for ${list(rest.map(nameOf))}. You can still change your mind.` : 'Everybody’s in.';
    }
    part = async () => {
      if (H().phase !== 'end' || going) { draw(); return; }
      going = true;
      clock.hidden = true;
      grid.querySelectorAll('button').forEach(x => { x.disabled = true; });
      line.textContent = H().named ? `Most of you said ${H().named === me ? 'you' : nameOf(H().named)}.` : 'You couldn’t agree on anybody.';
      cue('roll');
      await wait(2100);
      if (alive && view === 'vote') go('end');
    };
    const tick = setInterval(() => { const x = H(), ms = x.phase === 'vote' ? left(`v${x.n}-${x.end}`, x.end, x.span) : null; clock.hidden = ms == null; if (ms != null) clock.textContent = mp.mmss(ms); }, 250);
    stop.push(() => clearInterval(tick));
    draw();
  }

  // ---------- how it ended ----------
  function end() {
    const h = H(), b = board(), wk = wink(h), mine = wk === me, team = h.st === 'won' || h.named === wk, won = plays() && (mine ? !team : team), st = mp.stage(body);
    st.say.classList.add('mp-end');
    st.say.textContent = mine ? (h.st === 'won' ? 'They solved it' : team ? 'They caught you' : 'You got away with it') : h.st === 'won' ? 'You solved it' : team ? 'You caught them' : 'You’ve been hoodwinked!';
    st.spot.append(el('div', {class: 'mp-culprit'}, mp.face(wk, nameOf(wk), true), el('b', null, mine ? 'You were the Hoodwinker' : `${nameOf(wk)} was the Hoodwinker`)),
      el('div', {class: 'rh-board rh'}, b.groups.map((g, i) => el('div', {class: `rh-band rh-l${i + 1}`}, el('b', null, g.name), el('span', null, g.words.join(', '))))));
    const pts = h.table.map(s => ({s, p: (h.score || {})[s] || 0})).sort((x, y) => y.p - x.p), votes = h.votes || {};
    const row = el('div', {class: 'mp-row'});
    mp.add(st.after, el('p', null, team ? 'A point each for the team.' : `Two points for ${mine ? 'you' : nameOf(wk)}.`), row,
      Object.keys(votes).length ? el('ul', {class: 'mp-people mp-votes'}, Object.entries(votes).map(([s, t]) => el('li', null, mp.face(s, nameOf(s)), el('span', null, `${At(s)} said ${t === me ? 'you' : nameOf(t)}`)))) : null,
      el('h2', {class: 'mp-sub'}, 'Points'), el('ul', {class: 'mp-people'}, pts.map(x => el('li', null, mp.face(x.s, nameOf(x.s)), el('span', null, At(x.s)), el('b', null, x.p)))),
      el('h2', {class: 'mp-sub'}, 'What happened'), record(h.log, true));
    small(st.after);
    part = () => {
      const seats = Object.keys(m.seats).sort().filter(s => isBot(s) || s === me || m.here(s));
      row.replaceChildren(btn('Another round', () => { cue('stamp'); begin(seats); }, true), m.local ? '' : btn('Change who’s playing', () => m.setHead({phase: 'lobby'})));
      row.firstChild.disabled = seats.length < 4;
    };
    part();
    if (won) { cue('stamp'); const F = window.Corkboard.feel, q = st.spot.getBoundingClientRect(); if (F) F.burst(q.left + q.width / 2, Math.max(120, Math.min(innerHeight * .5, q.top + 200)), {n: 56, w: q.width * .6, h: 60}); } else cue('reveal');
  }

  // ---------- the shared chores: one device puts guesses in and counts votes; the next in line steps in if it goes quiet ----------
  const mind = {}, clocks = mp.clock();
  let was = '', since = 0;
  const nextCap = (h, from) => { const t = h.table, i = t.indexOf(from); for (let d = 1; d <= t.length; d++) { const s = t[(i + d) % t.length]; if (isBot(s) || s === me || m.here(s)) return s; } return from; };
  function chores() {
    const h = H();
    if (!alive || !h.table || (h.phase !== 'play' && h.phase !== 'vote')) return;
    const now = Date.now(), over = h.end && clocks(`${h.phase}${h.n}-${h.k}-${h.end}`, h.end, h.span) <= 0;
    let need = '';
    if (h.phase === 'play') { const p = m.seats[h.cap] && m.seats[h.cap].p; need = p && p.n === h.n && p.k === h.k && p.go && p.w.length === 4 ? 'go' : over ? 'time' : !isBot(h.cap) && h.cap !== me && !m.here(h.cap) ? 'gone' : ''; }
    else need = h.table.every(s => (m.seats[s] && m.seats[s].v && m.seats[s].v.n === h.n) || !(isBot(s) || s === me || m.here(s))) && h.table.some(s => m.seats[s] && m.seats[s].v && m.seats[s].v.n === h.n) ? 'votes' : over ? 'time' : '';
    const id = need && `${h.phase}${h.n}-${h.k}-${h.end}-${need}`;
    if (id !== was) { was = id; since = now; }
    if (!need || now - since < m.rank() * 2500 + (need === 'gone' ? 8000 : 0)) return;
    if (h.phase === 'vote') count(h); else if (need === 'gone') m.setHead({cap: nextCap(h, h.cap), span: LONG, end: h.end ? now + LONG : 0}); else resolve(h, need);
  }
  function resolve(h, how) {
    const b = mp.boards[h.board], left = leftOf(h), picks = {};
    h.table.forEach(s => { picks[s] = picksOf(s).filter(w => left.includes(w)); });
    let w = how === 'go' ? picks[h.cap] : T.tally(picks, left, h.cap).words, sw = null;
    if (w.length !== 4) { m.setHead({span: 20000, end: Date.now() + 20000}); return; }   // nobody has picked enough yet
    const by = Object.fromEntries(w.map(x => [x, h.table.filter(s => picks[s].includes(x))])), wk = wink(h);
    let r = T.judge(b, w);
    if (r.ok && left.length > 4 && h.cap !== wk && m.seats[wk] && m.seats[wk].sw === h.n && !h.log.some(g => g.sw)) { const t = T.trick(b, w, left); w = t.w; sw = {out: t.out, put: t.put}; r = T.judge(b, w); }
    const log = [...h.log, {w, ok: r.ok, near: r.near, cap: h.cap, by, ...(sw ? {sw} : {}), ...(how === 'time' ? {late: true} : {})}], span = LONG + SEE, end = h.end ? Date.now() + span : 0;
    if (!r.near && !r.ok) Object.values(mind).forEach(x => w.forEach(q => { delete x[q]; }));
    if (found(log) >= 3) m.setHead({log, phase: 'end', st: 'won', score: scored(h, true), k: h.k + 1});
    else if (missed(log) >= LIVES) m.setHead({log, phase: 'vote', st: 'lost', k: h.k + 1, span: VOTE + SEE, end: h.end ? Date.now() + VOTE + SEE : 0});
    else m.setHead({log, k: h.k + 1, cap: nextCap(h, h.cap), span, end});
  }
  function scored(h, team) { const s = {...(h.score || {})}, wk = wink(h); h.table.forEach(x => { s[x] = (s[x] || 0) + (team ? (x === wk ? 0 : 1) : x === wk ? 2 : 0); }); return s; }
  function count(h) {
    const votes = {};
    h.table.forEach(s => { const v = m.seats[s] && m.seats[s].v; if (v && v.n === h.n && h.table.includes(v.for) && v.for !== s) votes[s] = v.for; });
    const who = T.named(votes);
    m.setHead({votes, named: who, phase: 'end', score: scored(h, who === wink(h))});
  }

  // ---------- computer players, run by whichever device does the chores ----------
  let doing = '';
  async function bots() {
    const h = H(), id = `${h.phase}-${h.n}-${h.k}`;
    if (!h.table || !h.table.some(isBot) || m.rank() !== 0 || id === doing) return;
    doing = id;
    const on = () => alive && `${H().phase}-${H().n}-${H().k}` === id && m.rank() === 0, wk = wink(h), b = mp.boards[h.board];
    if (h.phase === 'vote') {
      await nap(SEE);
      mp.shuffle(h.table.filter(isBot)).forEach(async s => { await nap(1500 + mp.rnd(6000)); if (on()) m.putAs(s, {v: {n: h.n, for: T.point(b, h.log, h.table, s, s === wk)}}); });
      return;
    }
    if (h.phase !== 'play') return;
    if (!h.k) Object.keys(mind).forEach(s => delete mind[s]);
    await nap(h.k ? SEE : 1500);
    if (!on()) return;
    const left = leftOf(h), think = (s, cap) => T.pick({b, left, log: h.log, picks: Object.fromEntries(h.table.map(x => [x, picksOf(x)])), me: s, wink: s === wk, mind: mind[s] = mind[s] || {}, cap});
    async function lay(s, words) {
      const had = picksOf(s);
      let w = had.filter(x => words.includes(x));
      if (w.length !== had.length) { m.putAs(s, {p: {n: h.n, k: h.k, w}}); await nap(400); }
      for (const x of words) { if (w.includes(x)) continue; if (!on()) return false; w = [...w, x]; m.putAs(s, {p: {n: h.n, k: h.k, w}}); await nap(450 + mp.rnd(700)); }
      return on();
    }
    if (isBot(wk) && h.cap !== wk && !h.log.some(g => g.sw) && (missed(h.log) === LIVES - 1 || Math.random() < .3)) m.putAs(wk, {sw: h.n});
    h.table.filter(s => isBot(s) && s !== h.cap).forEach(async s => {
      await nap(1200 + mp.rnd(6500));
      if (!on() || !await lay(s, think(s))) return;
      if (Math.random() < .35) { await nap(3500 + mp.rnd(5000)); if (on()) await lay(s, think(s)); }
    });
    if (isBot(h.cap)) {   // it hears the others out first, and gives the people at the table time to say what they think
      const from = Date.now(), wise = () => people().every(s => picksOf(s).length === 4 || (s !== me && !m.here(s)));
      const span = (13000 + mp.rnd(8000)) * (window.MP_FAST || 1), least = 6000 * (window.MP_FAST || 1);
      while (on() && Date.now() - from < span && !(Date.now() - from > least && wise())) await nap(500);
      await nap(900);
      if (!on()) return;
      const w = think(h.cap, true);
      if (!await lay(h.cap, w)) return;
      await nap(1300);
      if (on()) m.putAs(h.cap, {p: {n: h.n, k: h.k, w, go: Date.now()}});
    }
  }

  const off = m.on(() => { if (!alive) return; follow(); chores(); bots(); }), beat = setInterval(chores, 400);
  if (m.local && !H().phase) begin(Object.keys(m.seats).sort());
  follow();
  bots();
  return {destroy() { alive = false; stop.forEach(f => f()); clearInterval(beat); off(); if (card.open) card.close(); }};
}

mp.modes.push({id: 'hoodwinker', game: 'red-herring', name: 'The Hoodwinker', players: '4 to 8 players', max: 8, bots: NAMES.slice(0, 4), solo: 'Try it with computer players', friends: 'Play with friends',
  say: 'Solve a Hoodwink board as a team, while one of you secretly works against it.',
  how: ['You take turns to guess. Everybody can back the words they’d pick, but whoever’s turn it is decides.',
    'One of you is the Hoodwinker. They can see the answers, and they want the team to make three mistakes.',
    'Once a round the Hoodwinker can swap a word in somebody else’s guess.',
    'If the board is lost, you all point at somebody. Pick out the Hoodwinker and the team still wins.'],
  gist(m, live) {
    const h = m.head, who = s => (m.seats[s] ? m.seats[s].name : 'Somebody'), n = h.phase ? (h.n || 0) + (h.phase === 'end' ? 1 : 0) : 0;
    if (!live) return {say: m.others().length ? `With ${list(m.others().map(o => o.name))}${n ? `, ${mp.many(n, 'round')} so far` : ''}` : 'Nobody has joined yet'};
    if (h.phase === 'play' && (h.table || []).includes(m.me)) return h.cap === m.me ? {say: `It’s your guess (${h.k + 1})`, turn: true} : {say: `${who(h.cap)} is guessing`, turn: h.k === 0};
    return h.phase === 'vote' ? {say: 'Who’s the Hoodwinker?', turn: true} : {say: h.phase || 'lobby'};
  },
  joins: host => `${host} wants you on the team.`, mount});
})();

/* Shared pieces of the multiplayer games: building elements, and a board of sixteen words to sort into four groups.
   The board can be played, watched while somebody else plays it, or play back a game that's over. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {}, mp = window.mp = window.mp || {};
// Everything a player typed or another device sent goes in as text, never as HTML.
const el = mp.el = (tag, props, ...kids) => {
  const n = document.createElement(tag);
  Object.entries(props || {}).forEach(([k, v]) => {
    if (v == null || v === false) return;
    if (k.startsWith('--')) n.style.setProperty(k, v);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  });
  n.append(...kids.flat(3).filter(x => x != null && x !== false).map(x => x instanceof Node ? x : String(x)));
  return n;
};
// Add things to the page, leaving out the ones that turned out to be nothing
mp.add = (host, ...kids) => { host.append(...kids.flat(3).filter(x => x != null && x !== false)); return host; };
const F = () => site.feel || null, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Somebody else's move can set these off before you've touched the page, and browsers only allow them after.
const cue = mp.cue = (k, o) => { if (site.cue && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) site.cue(k, o); };
const wait = mp.wait = ms => new Promise(r => setTimeout(r, calm() ? Math.min(ms, 60) : ms));
mp.calm = calm;
mp.many = (n, one, more) => `${n} ${n === 1 ? one : more || one + 's'}`;
mp.list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
// The two eyes from Hoodwink's name mark the bait.
const EYES = '<svg class="mp-eyes" viewBox="0 0 34 18" aria-hidden="true"><ellipse cx="9" cy="9" rx="7.5" ry="8" /><ellipse cx="25" cy="9" rx="7.5" ry="8" /><circle cx="11" cy="10" r="3.6"/><circle cx="27" cy="10" r="3.6"/></svg>';
mp.eyes = () => { const t = document.createElement('template'); t.innerHTML = EYES; return t.content.firstChild; };

const pen = document.createElement('canvas').getContext('2d');
// Long words get smaller letters, so they stay inside their tile.
mp.fit = (cards, gap = 10) => {
  if (!cards.length) return;
  cards[0].firstElementChild.style.fontSize = '';
  const cs = getComputedStyle(cards[0].firstElementChild), base = parseFloat(cs.fontSize), room = cards[0].clientWidth - gap;
  if (!(room > 0)) return;
  pen.font = `400 ${base}px ${cs.fontFamily}`;
  cards.forEach(c => { const s = c.firstElementChild, t = s.textContent, w = pen.measureText(t).width + t.length * base * .01; s.style.fontSize = w > room ? Math.max(10, Math.floor(base * room / w * 10) / 10) + 'px' : ''; });
};
mp.glide = (board, change, how) => {
  const cards = () => board.querySelectorAll('.rh-card'), before = new Map();
  cards().forEach(c => before.set(c.dataset.w, c.getBoundingClientRect()));
  change();
  if (F()) F().glide(before, cards(), c => c.dataset.w, how);
};

// A player's mark: their first letter in their own colour. Two players whose names start the same get a second letter, the first one that differs.
const letters = n => Array.from(String(n || '').trim().toUpperCase());
function mark(seat, name) {
  const n = letters(name), m = mp.current && mp.current(), twins = m ? Object.keys(m.seats).filter(s => s !== seat).map(s => letters(m.seats[s].name)).filter(t => t[0] === n[0]) : [];
  const i = twins.length ? n.findIndex((c, k) => k && c !== ' ' && twins.every(t => t[k] !== c)) : -1;
  return n.length ? n[0] + (i > 0 ? n[i].toLowerCase() : '') : '?';
}
mp.face = (seat, name, big) => { const x = mark(seat, name); return el('i', {class: `mp-face mp-c-${seat}${big ? ' mp-face-big' : ''}${x.length > 1 ? ' mp-face-two' : ''}`}, x); };

/* Getting everybody in: the code to join with, who is here, and a button to start.
   o.min, o.max   how many can play
   o.bots         names for computer players, if the game can use them
   o.auto         starts by itself as soon as enough people are here, all of them on the page
   o.late         what to say about somebody who isn't here when there are enough to start without them
   o.start(seats) called on the device of whoever presses Start */
mp.lobby = (host, m, ctx, o) => {
  const list = el('ul', {class: 'mp-people'}), row = el('div', {class: 'mp-row'}), note = el('p', {class: 'mp-small', role: 'status', 'aria-live': 'polite'});
  host.append(el('div', {class: 'mp-sides'}, el('section', {class: 'mp-side'}, el('h2', null, o.title || 'Get everybody in'), el('p', null, o.say || 'Send them the link, or read out the code.'), ctx.invite()),
    el('section', {class: 'mp-side'}, el('h2', null, 'Who’s in'), list, note, row)));
  if (m.me === 'a') host.append(mp.bell('somebody joins'));   // only whoever began the game hears about that
  let was = '', off = false;
  function draw() {
    const seats = Object.keys(m.seats).sort(), people = seats.filter(s => !m.seats[s].bot), lead = people.filter(s => s === m.me || m.here(s))[0] === m.me, n = seats.length;
    const away = () => people.filter(s => s !== m.me && !m.here(s)), ready = () => seats.filter(s => !away().includes(s)), gone = () => `${mp.list(away().map(s => m.seats[s].name))} ${away().length > 1 ? 'aren’t' : 'isn’t'} on the page right now`;
    const id = JSON.stringify([seats.map(s => [s, m.seats[s].name, m.here(s)]), lead]);
    if (id === was) return;
    was = id;
    list.replaceChildren(...seats.map(s => el('li', null, mp.face(s, m.seats[s].name), el('span', null, m.seats[s].name), el('small', null, s === m.me ? 'you' : m.seats[s].bot ? 'computer' : m.here(s) ? '' : 'away'),
      lead && m.seats[s].bot ? el('button', {class: 'mp-link', type: 'button', onclick: () => m.drop(s)}, 'Remove') : null)));
    const boss = people.filter(s => s === m.me || m.here(s))[0];
    if (o.auto) {
      // Whoever sent the link is often still in the app they sent it with when the other one gets here, so it waits for both
      note.textContent = n < o.min ? 'It starts as soon as they’re in.' : away().length ? `${gone()}. It starts as soon as they’re back.` : '';
      note.hidden = !note.textContent;
      if (lead && n >= o.min && !away().length && !off) { off = true; const go = () => { if (!list.isConnected || m.gone) return; if (!away().length) o.start(seats); setTimeout(go, 5000); }; setTimeout(go, 600); }
      return;
    }
    const few = ready().length < o.min;   // it takes that many who are here
    note.textContent = n < o.min ? `You need at least ${o.min}${o.bots ? '. Computer players can fill in' : ''}.` : !lead ? `${m.seats[boss] ? m.seats[boss].name : 'The host'} can start it.`
      : !away().length ? '' : few ? `${gone()}, and you need at least ${o.min}.` : `${gone()}. ${o.late}`;
    note.hidden = !note.textContent;
    const free = 'abcdefgh'.slice(0, o.max).split('').find(s => !m.seats[s]), names = (o.bots || []).filter(x => !seats.some(s => m.seats[s].name === x));
    row.replaceChildren(...(lead ? [el('button', {class: 'btn go', type: 'button', disabled: few, onclick: () => { if (ready().length < o.min) { draw(); return; } cue('stamp'); o.start(ready()); }}, 'Start'),
      o.bots && free && names.length ? el('button', {class: 'btn', type: 'button', onclick: () => m.putAs(free, {who: 'bot', bot: true, name: names[mp.rnd(names.length)], at: Date.now()})}, 'Add a computer player') : null] : []).filter(Boolean));
  }
  draw();
  return {draw};
};
// Time left on a shared clock, in ms. The device that started it can have its own idea of what time it is, so a turn that begins while
// this page is open gets its whole span from now; only a page that has just loaded goes by the end time.
mp.clock = () => {
  let id = '', from = 0, all = 0;
  return (key, end, span) => {
    if (!end) return null;
    if (key !== id) { from = Date.now(); all = id ? span : Math.min(span, Math.max(4000, end - from)); id = key; }
    return Math.max(0, all - (Date.now() - from));
  };
};
mp.since = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), two = n => String(n).padStart(2, '0'); return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`; };   // counting up
mp.mmss = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// A board with a line about it and whatever comes after: side by side on a computer, one above the other on a phone.
mp.stage = (host, text) => {
  const say = el('p', {class: 'mp-lede'}, text || ''), spot = el('div', {class: 'mp-spot'}), after = el('div', {class: 'mp-after'});
  host.append(el('div', {class: 'mp-play'}, say, spot, after));
  return {say, spot, after};
};

/* o.groups   [{name, words}], the answer
   o.order    the sixteen words as they lie on the board
   o.play     true when this person is playing; otherwise the board is moved from outside with select() and guess()
   o.guesses  guesses already made, [{w: [four words], ok, near}]
   o.peek     show which group each word belongs to (for the one who set the board)
   o.bait     the word to mark with the eyes
   o.say      where to write what was wrong with a guess, when watching
   o.lives    how many mistakes the board allows, 4 unless given
   o.auto     put the last group in by itself once the other three are found
   o.tap(w)   for a board several people work on: called when this person taps a word. What it looks like comes from paint().
   o.onSelect(words), o.onGuess(guess), o.onEnd('won' or 'lost') */
mp.sorter = (host, o) => {
  const lives = o.lives || 4;
  let order = o.order.slice(), solved = [], sel = [], mistakes = 0, look = {}, status = 'play', busy = false, alive = true, tt = 0;
  const tried = new Set(), home = {};
  o.groups.forEach((g, i) => g.words.forEach(w => { home[w] = i; }));
  const board = el('div', {class: 'rh-board'}), toastEl = el('div', {class: 'rh-toast', role: 'status', 'aria-live': 'polite'});
  const stage = el('div', {class: 'rh-stage'}, toastEl, board), pins = el('span', {class: 'rh-pins', 'aria-hidden': 'true'}, Array.from({length: lives}, () => el('i'))), left = el('span', {class: 'sr'});
  const say = o.say || el('p', {class: 'mp-callout', role: 'status', 'aria-live': 'polite'});
  const bShuffle = el('button', {class: 'btn', type: 'button', onclick: () => { if (!busy) { cue('shuffle'); mp.glide(board, () => { order = mp.shuffle(order); draw(); }, {tilt: true}); } }}, 'Shuffle');
  const bClear = el('button', {class: 'btn', type: 'button', onclick: () => { select([]); tell(); }}, 'Clear');
  const bGo = el('button', {class: 'btn go', type: 'button', onclick: () => submit()}, 'Submit');
  const ctrl = o.play ? el('div', {class: 'rh-ctrl'}, bShuffle, bClear, bGo) : null;
  const deck = el('div', {class: 'rh-deck'}, el('div', {class: 'rh-mist'}, el('span', {'aria-hidden': 'true'}, 'Mistakes left'), pins, left), ctrl);
  const root = el('div', {class: 'rh mp-sorter' + (o.tap ? ' mp-shared' : '') + (o.peek ? ' mp-peeking' : '')}, stage, deck, o.play || o.say ? null : say);
  host.append(root);

  const band = (k, fresh) => el('div', {class: `rh-band rh-l${k + 1}${fresh ? ' rh-fresh' : ''}`, role: 'group', 'aria-label': `${o.groups[k].name}: ${o.groups[k].words.join(', ')}`}, el('b', null, o.groups[k].name), el('span', null, o.groups[k].words.join(', ')));
  function draw(fresh = -1) {
    const focus = document.activeElement && board.contains(document.activeElement) ? document.activeElement.dataset.w : null;
    board.replaceChildren(...solved.map(k => band(k, k === fresh)), ...order.map(w => {
      const b = o.play || o.tap, c = el(b ? 'button' : 'div', {type: b && 'button', class: `rh-card${w === o.bait ? ' mp-bait' : ''}${o.peek ? ` rh-l${home[w] + 1} mp-peek` : ''}`, 'data-w': w, 'aria-pressed': o.play ? String(sel.includes(w)) : null, onclick: o.play ? () => tap(w) : o.tap ? () => { if (!busy && status === 'play') o.tap(w); } : null}, el('span', null, w));
      if (!o.play && sel.includes(w)) c.classList.add('mp-on');
      if (w === o.bait) c.append(mp.eyes());
      return c;
    }));
    if (o.tap) paint();
    if (fresh > -1 && F()) F().land(board.querySelector('.rh-fresh'), stage);
    mp.fit([...board.querySelectorAll('.rh-card')]);
    if (focus) { const c = board.querySelector(`[data-w="${focus}"]`); if (c) c.focus({preventScroll: true}); }
    meta();
  }
  // on: the words going in. mine: the words this person backs. marks: {word: [seats backing it]}
  function paint(x) {
    if (x) look = x;
    if (busy) return;
    const {on = [], mine = [], marks = {}} = look;
    board.querySelectorAll('.rh-card').forEach(c => {
      const w = c.dataset.w, m = marks[w] || [], had = c.querySelector('.mp-dots');
      c.classList.toggle('mp-on', on.includes(w));
      c.classList.toggle('mp-mine', mine.includes(w) && !on.includes(w));
      c.setAttribute('aria-pressed', String(mine.includes(w)));
      c.setAttribute('aria-label', w + (m.length ? `, backed by ${mp.list(m.map(x => x.name))}` : ''));
      const id = m.map(x => x.seat).join('');
      if ((had ? had.dataset.id : '') === id) return;
      if (had) had.remove();
      if (m.length) c.append(el('span', {class: 'mp-dots', 'data-id': id, 'aria-hidden': 'true', '--pull': m.length > 4 ? `-${((m.length * 17 - 74) / (m.length - 1)).toFixed(1)}px` : null}, m.map(x => mp.face(x.seat, x.name))));
    });
  }
  function meta() {
    [...pins.children].forEach((p, k) => { if (!p.dataset.falling) p.classList.toggle('rh-gone', k >= lives - mistakes); });
    left.textContent = mp.many(lives - mistakes, 'mistake') + ' left';
    bGo.disabled = busy || status !== 'play' || sel.length !== 4;
    bClear.disabled = busy || !sel.length;
    bShuffle.disabled = busy || status !== 'play';
    if (ctrl) ctrl.hidden = status !== 'play';
  }
  const tell = () => { if (o.onSelect) o.onSelect(sel.slice()); };
  function select(words) {
    sel = words.filter(w => order.includes(w));
    board.querySelectorAll('.rh-card').forEach(c => { const on = sel.includes(c.dataset.w); if (o.play) c.setAttribute('aria-pressed', String(on)); else c.classList.toggle('mp-on', on); });
    meta();
  }
  function tap(w) {
    if (busy || status !== 'play') return;
    if (sel.includes(w)) { cue('unpick'); select(sel.filter(x => x !== w)); }
    else if (sel.length < 4) { cue('pick', {n: sel.length + 1}); select([...sel, w]); }
    else { toast('Four at a time. Tap one to put it back.'); return; }
    tell();
  }
  function toast(m, ms = 1700) { toastEl.textContent = m; toastEl.classList.add('rh-show'); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('rh-show'), ms); }
  const judge = words => { const c = [0, 0, 0, 0]; words.forEach(w => c[home[w]]++); const k = c.indexOf(4); return {ok: k > -1, k, near: c.includes(3)}; };
  // Which words of a wrong guess were in the wrong place, and where they belonged
  const astray = words => { const c = [0, 0, 0, 0]; words.forEach(w => c[home[w]]++); const most = c.indexOf(Math.max(...c)); return {most, words: words.filter(w => home[w] !== most)}; };

  async function land(k) {
    const words = o.groups[k].words;
    mp.glide(board, () => { order = [...order.filter(w => words.includes(w)), ...order.filter(w => !words.includes(w))]; draw(); });
    await wait(430);
    if (!alive) return;
    order = order.filter(w => !words.includes(w));
    sel = sel.filter(w => !words.includes(w));
    solved.push(k);
    draw(k);
    cue(status === 'lost' ? 'reveal' : 'solve', {n: solved.length});
  }
  async function show(words, r) {   // a guess, right or wrong, with everything that moves
    const cards = [...board.querySelectorAll('.rh-card')].filter(c => words.includes(c.dataset.w));
    cards.forEach((c, k) => setTimeout(() => c.classList.add('rh-hop'), calm() ? 0 : k * 90));
    await wait(cards.length * 90 + 300);
    if (!alive) return;
    cards.forEach(c => c.classList.remove('rh-hop'));
    if (r.ok) {
      await land(r.k);
      if (!alive) return;
      if (solved.length === 4) status = 'won';
      else if (o.auto && solved.length === 3) { await wait(500); if (!alive) return; status = 'won'; await land([0, 1, 2, 3].find(k => !solved.includes(k))); if (!alive) return; }
    } else {
      cards.forEach(c => c.classList.add('rh-shake'));
      cue('wrong');
      mistakes++;
      const pin = pins.children[lives - mistakes];
      if (pin && F()) { pin.dataset.falling = '1'; F().drop(pin, () => { delete pin.dataset.falling; meta(); }); }
      if (o.play) toast(r.near ? 'One away' : 'Not quite');
      await wait(420);
      if (!alive) return;
      cards.forEach(c => c.classList.remove('rh-shake'));
      if (mistakes >= lives) status = 'lost';
    }
    meta();
  }
  async function reveal() {
    for (let k = 0; k < 4; k++) if (!solved.includes(k)) { await wait(420); if (!alive) return; await land(k); if (!alive) return; }
  }
  async function submit() {
    if (busy || status !== 'play' || sel.length !== 4) return;
    const words = sel.slice(), key = words.slice().sort().join('|');
    if (tried.has(key)) { toast('Already guessed'); return; }
    tried.add(key);
    busy = true;
    meta();
    const r = judge(words), over = r.ok ? solved.length === 3 : mistakes === lives - 1;
    if (o.onGuess) o.onGuess({w: words, ok: r.ok, near: r.near}, over ? (r.ok ? 'won' : 'lost') : null);
    await show(words, r);
    if (!alive) return;
    if (status === 'lost') { await wait(350); await reveal(); if (!alive) return; }
    busy = false;
    if (r.ok || status !== 'play') { sel = []; draw(); }
    meta();
    if (status !== 'play' && o.onEnd) o.onEnd(status);
  }
  // Somebody else's guess, seen from outside
  async function guess(words, quick) {
    if (status !== 'play') return;
    busy = true;
    if (o.tap) { look = {}; board.querySelectorAll('.mp-dots').forEach(d => d.remove()); board.querySelectorAll('.mp-mine').forEach(c => c.classList.remove('mp-mine')); }
    select(words);
    say.textContent = '';
    await wait(quick ? 260 : 120);
    if (!alive) return;
    const r = judge(words);
    await show(words, r);
    if (!alive) return;
    if (!r.ok) { const a = astray(words); const [x, y] = a.words, to = w => o.groups[home[w]].name; say.textContent = a.words.length > 2 ? 'That one was a long way off.' : !y || home[x] === home[y] ? `${mp.list(a.words)} belonged in “${to(x)}”, not “${o.groups[a.most].name}”.` : `${x} belonged in “${to(x)}” and ${y} in “${to(y)}”, not “${o.groups[a.most].name}”.`; }
    select([]);
    if (status === 'lost') { await wait(500); await reveal(); }
    busy = false;
    if (alive && o.tap) paint();
  }
  (o.guesses || []).forEach(g => { const r = judge(g.w); tried.add(g.w.slice().sort().join('|')); if (r.ok) { solved.push(r.k); order = order.filter(w => home[w] !== r.k); } else mistakes++; });
  if (o.auto && solved.length === 3) { solved.push([0, 1, 2, 3].find(k => !solved.includes(k))); order = []; }
  if (solved.length === 4) status = 'won'; else if (mistakes >= lives) { status = 'lost'; [0, 1, 2, 3].forEach(k => { if (!solved.includes(k)) solved.push(k); }); order = []; }
  draw();
  const re = () => mp.fit([...board.querySelectorAll('.rh-card')]);
  addEventListener('resize', re);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive) re(); });
  return {root, select, guess, astray, paint, get busy() { return busy; }, say: t => { say.textContent = t; }, get status() { return status; }, get mistakes() { return mistakes; }, get solved() { return solved.length; }, get order() { return order.slice(); },
    destroy() { alive = false; clearTimeout(tt); removeEventListener('resize', re); root.remove(); }};
};
})();

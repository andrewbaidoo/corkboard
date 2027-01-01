/* Hanging by a Thread. Take turns: each word has to join on to the one before, as one word (SUN FLOWER) or two (FLOWER BED). The
   thread burns down as you think, a little faster with every word. If it runs out, it snaps, and that's a point to the other player.
   head: {phase: 'lobby' | 'play' | 'end', n: which game, t: which thread, words: [{w, by}], turn, end, span: the clock, full: what the clock started
   with, snap: {by, could}, refused: a word the other player just said no to,
   ask: {w, by} a join we don't know, that the other player is asked about, pts: {a, b}, start: who began this thread, best: [longest thread]} */
(() => {
'use strict';
const mp = window.mp, {el, wait, cue, list} = mp, WIN = 3, FIRST = 26000, LEAST = 11000;
const spanFor = n => Math.max(LEAST, FIRST - (n - 1) * 1200);
const clean = s => s.toLowerCase().replace(/[^a-z]/g, '');
const up = s => s.toUpperCase();

function mount(root, m, ctx) {
  const L = mp.links;
  const me = m.me, H = () => m.head, solo = m.local, them = me === 'a' ? 'b' : 'a';
  let view = '', shown = '', part = null, stop = [], alive = true;
  const name = () => (m.seats[them] ? m.seats[them].name : 'Your friend'), At = s => (s === me ? 'You' : name()), btn = (label, fn, go) => el('button', {class: `btn${go ? ' go' : ''}`, type: 'button', onclick: fn}, label);
  const head = el('div', {class: 'mp-head'}), body = el('div', {class: 'mp-body'});
  root.append(head, body);
  const pts = () => ({a: 0, b: 0, ...(H().pts || {})});
  function drawHead() { const p = pts(); head.replaceChildren(el('a', {class: 'mp-title', href: '#hanging-by-a-thread'}, 'Hanging by a Thread'), el('p', {class: 'mp-score'}, el('span', null, m.mine ? m.mine.name : 'You'), el('b', null, p[me]), el('i', {'aria-hidden': 'true'}, ':'), el('b', null, p[them]), el('span', null, m.seats[them] ? m.seats[them].name : '…'))); }
  function go(v) { stop.forEach(f => f()); stop = []; part = null; view = v; body.replaceChildren(); ({lobby, play, end})[v](); scrollTo(0, 0); }
  function follow() {
    const h = H(), ph = h.phase || 'lobby', id = ph === 'play' ? `play${h.n}` : ph + h.n;
    drawHead();
    if (id !== shown) { if (view === 'play' && ph === 'end' && part) { part(); return; } shown = id; go(ph); } else if (part) part();
  }
  // ---------- the rules ----------
  const used = h => h.words.map(x => x.w), cur = h => h.words[h.words.length - 1].w, open = (w, h, plus) => L.after(w).filter(x => !used(h).includes(x) && x !== plus && x !== w);
  // What to do with a word somebody typed: {w} if it goes on, or {no: why not}, or {ask: word} if we can't tell
  function look(typed, h) {
    const c = cur(h);
    let w = clean(typed);
    if (w.length > c.length + 1 && w.startsWith(c) && !L.ok(c, w)) w = w.slice(c.length);   // typed the whole thing, BEDROOM for ROOM
    if (w.length < 2) return {no: 'Type a word that goes after it.'};
    if (!L.ok(c, w)) { const s = [w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ies$/, 'y')].find(x => x !== w && x.length > 1 && L.ok(c, x)); if (s) w = s; }
    if (used(h).includes(w)) return {no: `${up(w)} is on this thread already.`};
    if (!L.ok(c, w)) return {ask: w};
    if (open(w, h).length < 2) return {no: `${up(c)} ${up(w)} is right, but next to nothing goes after ${up(w)}. Try another.`};
    return {w};
  }
  const could = h => { const c = cur(h), good = (L.known.get(c) || []).filter(w => !used(h).includes(w) && open(w, h).length > 1), more = L.after(c).filter(w => !used(h).includes(w) && open(w, h).length > 1); return mp.shuffle(good.length ? good : more.slice(0, 12)).slice(0, 3); };
  function thread(h, start, extra) {
    const words = mp.shuffle(L.first).filter(w => (L.known.get(w) || []).length > 8), was = h.seenFirst || [], w = words.find(x => !was.includes(x)) || words[0];
    m.setHead({...extra, words: [{w, by: ''}], turn: start, start, snap: null, ask: null, refused: null, span: FIRST + 3000, full: FIRST + 3000, end: Date.now() + FIRST + 3000, seenFirst: [w, ...was].slice(0, 40)});
  }
  function add(w, by) { const h = H(), words = [...h.words, {w, by}], span = spanFor(words.length); m.setHead({words, turn: by === 'a' ? 'b' : 'a', ask: null, refused: null, span, full: span, end: Date.now() + span}); }
  function snap(by) {
    const h = H();
    if (h.snap || h.phase !== 'play') return;
    const p = pts(), to = by === 'a' ? 'b' : 'a', n = h.words.length, best = h.best && h.best.length >= n ? h.best : used(h);
    p[to]++;
    m.setHead({snap: {by, could: could(h)}, ask: null, end: 0, pts: p, best, ...(p[to] >= WIN ? {phase: 'end', won: to} : {})});
  }

  function lobby() {
    body.append(el('p', {class: 'mp-lede'}, 'Two players. You both need to be here, because the clock runs the whole time.'));
    part = mp.lobby(body, m, ctx, {min: 2, max: 2, auto: true, title: 'Get a friend in', start: () => m.once('0-0', () => { if (!H().phase) thread(H(), mp.rnd(2) ? 'a' : 'b', {phase: 'play', n: 0, t: 0, pts: {a: 0, b: 0}, best: []}); })}).draw;
  }

  function play() {
    const st = mp.stage(body), line = el('span', {role: 'status', 'aria-live': 'polite'});
    st.say.append(line);
    const now = el('div', {class: 'mp-word'}, el('span')), field = el('input', {type: 'text', maxlength: 22, autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', 'aria-label': 'The next word'}), over = el('div', {class: 'mp-over'});
    const cord = el('div', {class: 'mp-cord', 'aria-hidden': 'true'}, el('i'), el('i')), said = el('p', {class: 'mp-callout', role: 'status', 'aria-live': 'polite'}), addB = el('button', {class: 'btn go', type: 'submit'}, 'Add it'), row = el('div', {class: 'mp-row'}, addB), past = el('ol', {class: 'mp-chain'});
    const form = el('form', {class: 'mp-link2', onsubmit: e => { e.preventDefault(); send(); }}, el('div', {class: 'mp-pair'}, now, el('div', {class: 'mp-next'}, field, over)), cord, row, said);
    form.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });   // you go on typing after any of its buttons
    st.spot.append(form);
    st.after.append(el('h2', {class: 'mp-sub'}, 'The thread so far'), past);
    let clock = mp.clock(), len = -1, thr = '', moving = false, freeze = 0;
    const mineNow = () => { const h = H(); return h.phase === 'play' && h.turn === me && !h.snap && !h.ask && !moving; };
    function send() {
      if (!mineNow()) return;
      const h = H(), r = look(field.value, h);
      if (r.w) { said.textContent = ''; field.value = ''; m.say({typed: 0}); cue('pick', {n: Math.min(4, h.words.length)}); add(r.w, me); return; }
      field.select();
      cue('unpick');
      now.parentNode.classList.remove('mp-nudge2'); void now.offsetWidth; now.parentNode.classList.add('mp-nudge2');
      if (r.no) { said.textContent = r.no; return; }
      said.replaceChildren(`We don’t know ${up(cur(h))} ${up(r.ask)}. `, el('button', {class: 'mp-link', type: 'button', onclick: () => {
        const x = H();
        if (!mineNow()) return;
        if (solo) { field.value = ''; said.textContent = ''; if (open(r.ask, x).length < 1) { said.textContent = `Fair enough, but we don’t know anything that goes after ${up(r.ask)}. Try another.`; return; } add(r.ask, me); return; }
        freeze = Math.max(4000, clock(`${x.n}-${x.t}-${x.words.length}-${x.end}`, x.end, x.span) || 0);
        m.setHead({ask: {w: r.ask, by: me, left: freeze}, end: 0});
      }}, solo ? 'It’s a thing, let me have it' : `Ask ${name()} if it counts`));
    }
    field.addEventListener('input', () => { if (!mineNow()) { field.value = ''; return; } m.say({typed: Math.min(14, clean(field.value).length)}); });
    const answer = yes => { const h = H(), a = h.ask; if (!a) return; if (yes) add(a.w, a.by); else m.setHead({ask: null, refused: a.w, span: a.left, end: Date.now() + a.left}); };
    function draw() {
      const h = H(), c = cur(h), mine = h.turn === me, l = m.live[them] || {}, t = Math.min(14, l.typed || 0);
      now.firstChild.textContent = up(c);
      now.style.setProperty('--n', Math.max(5, c.length));
      over.hidden = mine && !h.ask && !h.snap;
      field.tabIndex = over.hidden ? 0 : -1;
      if (h.ask) {
        over.replaceChildren(el('span', null, up(h.ask.w)));
        line.textContent = h.ask.by === me ? `Asking ${name()} about ${up(c)} ${up(h.ask.w)}.` : `Is ${up(c)} ${up(h.ask.w)} a thing?`;
        row.replaceChildren(...(h.ask.by === me ? [] : [btn('Yes, it counts', () => answer(true), true), btn('No', () => answer(false))]));
        if (h.ask.by === me) said.textContent = 'The clock has stopped.'; else said.textContent = `${name()} says it is.`;
      } else if (!h.snap) {
        over.replaceChildren(t ? el('span', {class: 'mp-typing'}, '•'.repeat(t)) : el('span', {class: 'mp-wait2'}, `${name()}’s turn`));
        line.textContent = mine ? `What goes after ${up(c)}?` : !m.here(them) ? `${name()} has left. The clock will wait.` : `${name()} needs a word to go after ${up(c)}.`;
        row.replaceChildren(addB);
        addB.disabled = !mine;
        if (mine && h.refused) { said.textContent = `${name()} says ${up(h.refused)} doesn’t count. Try another.`; }
      }
      past.replaceChildren(...h.words.map(x => el('li', null, x.by ? mp.face(x.by, m.seats[x.by] ? m.seats[x.by].name : '') : null, el('span', null, up(x.w)))));
      if (mine && !h.ask && !h.snap && document.activeElement !== field && (matchMedia('(hover:hover)').matches || !document.activeElement || document.activeElement === document.body)) field.focus({preventScroll: true});
    }
    async function joined(h) {   // the two words close up into one, and the second becomes the new end
      moving = true;
      const [x, y] = h.words.slice(-2).map(q => q.w);
      form.classList.add('mp-join');
      now.firstChild.textContent = up(x + (L.one(x, y) ? '' : ' ') + y);
      now.style.setProperty('--n', Math.max(5, (x + y).length));
      if (h.words[h.words.length - 1].by !== me) cue('pick', {n: Math.min(4, h.words.length)});
      await wait(760);
      form.classList.remove('mp-join');
      moving = false;
    }
    async function broke(h) {
      moving = true;
      const s = h.snap, c = up(cur(h));
      over.hidden = false;
      over.replaceChildren(el('span', {class: 'mp-wait2'}, 'Snapped'));
      line.textContent = s.by === me ? 'Your thread snapped.' : `${name()}’s thread snapped.`;
      said.textContent = s.could.length ? `${s.by === me ? 'You' : 'They'} could have had ${list(s.could.map(up)).replace(' and ', ' or ')} after ${c}.` : '';
      row.replaceChildren();
      cord.classList.add('mp-snapped');
      field.value = '';
      cue('wrong');
      const before = h.t, left = Date.now() + 2600;
      await wait(2600);
      moving = false;
      if (!alive || view !== 'play') return;
      if (H().phase === 'end') { shown = 'end' + H().n; go('end'); return; }
      if (H().t !== before) { step(); return; }
      row.replaceChildren(btn('Next thread', next, true));
      if (h.snap.by !== me && !solo) said.textContent += ` ${name()} starts the next one.`;
    }
    const next = () => { const h = H(); if (!h.snap || h.phase !== 'play') return; cue('stamp'); m.once(`${h.n}-${h.t + 1}`, () => { const x = H(); if (x.snap && x.phase === 'play' && x.n === h.n && x.t === h.t) thread(x, x.snap.by, {t: x.t + 1}); }); };
    async function step() {
      if (moving) return;
      const h = H(), id = `${h.n}-${h.t}`;
      if (id !== thr) { thr = id; len = h.words.length; cord.classList.remove('mp-snapped'); said.textContent = ''; }
      else if (h.words.length > len) { len = h.words.length; await joined(h); if (!alive || view !== 'play') return; said.textContent = ''; }
      if (H().snap) { if (!cord.classList.contains('mp-snapped')) await broke(H()); return; }
      if (H().phase !== 'play') return;
      draw();
    }
    part = step;
    stop.push(m.hear(seat => { if (seat === them && !moving && H().phase === 'play' && !H().snap && !H().ask && H().turn === them) { const t = Math.min(14, (m.live[them] || {}).typed || 0); over.replaceChildren(t ? el('span', {class: 'mp-typing'}, '•'.repeat(t)) : el('span', {class: 'mp-wait2'}, `${name()}’s turn`)); } }));
    // The clock. Whoever's turn it is runs out on their own device; the other one only steps in if that didn't happen.
    // If they close the page in the middle of their turn, the other one's page keeps the clock where it was and starts it again when
    // they're back. When both have been away, whoever's turn it is gets a new one.
    let away = null, late = 0, back = 0, ran = '';   // ran: the turn whose clock this page has seen running
    const tick = setInterval(() => {
      const h = H(), full = h.full || h.span;
      if (h.phase !== 'play' || h.snap || !h.end) { away = null; late = 0; if (h.ask) cord.style.setProperty('--left', Math.min(1, h.ask.left / full)); return; }
      if (back) { if (h.end !== back.end) back = 0; else { if (Date.now() - back.at > 2500) { const span = Math.max(LEAST, full); back = 0; m.setHead({span, full: span, end: Date.now() + span}); } return; } }
      const id = `${h.n}-${h.t}-${h.words.length}-${h.end}`;
      if (h.turn !== me && !m.here(them)) { if (!away || away.id !== id) away = {id, left: ran === id || h.end > Date.now() ? Math.max(4000, clock(id, h.end, h.span)) : Math.max(LEAST, full)}; return; }
      if (away) { const was = away; away = null; if (was.id === id && h.turn !== me) { m.setHead({span: was.left, end: Date.now() + was.left}); return; } }
      const ms = clock(id, h.end, h.span);
      ran = id;
      cord.style.setProperty('--left', Math.max(0, Math.min(1, ms / full)).toFixed(3));
      cord.classList.toggle('mp-low', ms < 5000);
      late = ms > 0 ? 0 : late || Date.now();
      if (late && h.turn === me) snap(me);
      else if (late && !solo && Date.now() - late > (m.near(them) ? 4000 : 9000)) snap(h.turn);   // a word from somebody who isn't on the live channel takes longer to get here
    }, 100);
    stop.push(() => { clearInterval(tick); m.say({typed: 0}); });
    { const h = H(); thr = `${h.n}-${h.t}`; len = h.words.length; if (h.turn === me && h.end && Date.now() > h.end && !h.snap) back = {end: h.end, at: solo ? 0 : Date.now()}; }
    draw();
    step();
  }

  function end() {
    const h = H(), won = h.won === me, st = mp.stage(body), best = h.best || [], p = pts();
    st.say.classList.add('mp-end');
    st.say.textContent = won ? `You win, ${p[me]} to ${p[them]}` : `${name()} wins, ${p[them]} to ${p[me]}`;
    st.spot.append(el('h2', {class: 'mp-sub'}, 'Your longest thread together'), el('ol', {class: 'mp-chain mp-chain-big'}, best.map(w => el('li', null, el('span', null, up(w))))));
    mp.add(st.after, h.snap && h.snap.could.length ? el('p', null, `The last one snapped at ${up(cur(h))}. ${list(h.snap.could.map(up)).replace(' and ', ' or ')} would have done.`) : null, el('div', {class: 'mp-row'}, btn('Play again', () => { cue('stamp'); m.once(`${h.n + 1}-0`, () => { if (H().phase === 'end' && H().n === h.n) thread(H(), h.won === 'a' ? 'b' : 'a', {phase: 'play', n: h.n + 1, t: 0, pts: {a: 0, b: 0}, best: [], won: null}); }); }, true)));
    part = () => {};
    if (won) { cue('stamp'); const F = window.Corkboard.feel, q = st.spot.getBoundingClientRect(); if (F) F.burst(q.left + q.width / 2, Math.max(120, Math.min(innerHeight * .5, q.top + 160)), {n: 56, w: q.width * .6, h: 60}); } else cue('reveal');
  }

  // ---------- the computer ----------
  let busy = '';
  async function bot() {
    const h = H(), id = `${h.n}-${h.t}-${h.words ? h.words.length : 0}`, nap = ms => new Promise(r => setTimeout(r, ms * (window.MP_FAST || 1)));
    if (h.phase !== 'play' || h.snap || h.turn !== them || busy === id) return;
    busy = id;
    const on = () => alive && `${H().n}-${H().t}-${H().words.length}` === id && !H().snap && H().phase === 'play', c = cur(h);
    const type = async w => { for (let i = 1; i <= w.length; i++) { if (!on()) return; m.sayAs(them, {typed: i}); await nap(90 + mp.rnd(130)); } };
    const back = async w => { for (let i = w.length; i >= 0; i--) { if (!on()) return; m.sayAs(them, {typed: i}); await nap(60); } };
    // It knows a lot of joins, but doesn't always think of them in time.
    const can = (list, chance) => list.filter(w => !used(h).includes(w) && open(w, h).length > 1 && Math.random() < chance), long = h.words.length;
    const hits = [...can(L.known.get(c) || [], .3).map(w => ({w, k: 1})), ...can(L.more.get(c) || [], .035).map(w => ({w, k: 0}))];
    const next = w => (L.known.get(w) || []).filter(x => !used(h).includes(x)).length;
    // At first it leaves you something easy; the longer the thread, the meaner it gets.
    hits.sort((x, y) => (y.k - x.k) || (long < 6 ? next(y.w) - next(x.w) : next(x.w) - next(y.w)) + (Math.random() - .5) * 8);
    await nap(1500 + mp.rnd(Math.min(6500, h.span * .35)));
    if (!on()) return;
    if (hits.length) { if (Math.random() < .18) { const f = 'x'.repeat(2 + mp.rnd(3)); await type(f); await nap(500); await back(f); await nap(600); } const w = hits[0].w; await type(w); await nap(350); if (on()) { m.sayAs(them, {typed: 0}); add(w, them); } return; }
    for (let t = 0; t < 2 && on(); t++) { const f = 'x'.repeat(2 + mp.rnd(4)); await type(f); await nap(700 + mp.rnd(900)); await back(f); await nap(900 + mp.rnd(1500)); }
    if (on()) { m.sayAs(them, {typed: 0}); snap(them); }
  }

  const off = m.on(() => { if (!alive) return; follow(); if (solo) bot(); });
  if (solo && !H().phase) thread(H(), 'a', {phase: 'play', n: 0, t: 0, pts: {a: 0, b: 0}, best: []});
  follow();
  if (solo) bot();
  return {destroy() { alive = false; stop.forEach(f => f()); off(); }};
}

mp.modes.push({id: 'hanging-by-a-thread', game: 'thread-the-needle', needs: 'mp/links.js', name: 'Hanging by a Thread', players: '2 players', max: 2, bots: ['Corkboard'],
  say: 'Take turns adding a word. Run out of thread and it snaps.',
  how: ['SUN, FLOWER, BED, ROOM. Each word joins on to the one before, as one word or as two.',
    'You take turns, and the thread burns down while you think. It goes a little faster with every word.',
    'If your thread runs out, it snaps, and that’s a point to the other player. First to three wins.',
    'If we don’t know a join you’re sure about, your friend decides whether it counts.'],
  gist(m, live) {
    const h = m.head, o = m.others()[0], p = h.pts || {}, a = p[m.me] || 0, b = o ? p[o.id] || 0 : 0;
    if (!live) return {say: !o ? 'Nobody has joined yet' : h.phase ? (a === b ? `You and ${o.name} are level, ${a} each` : a > b ? `You’re ahead of ${o.name}, ${a} to ${b}` : `${o.name} is ahead, ${b} to ${a}`) : `With ${o.name}`};
    return h.phase === 'play' && h.turn === m.me && !h.snap ? {say: `Your turn, after ${up(h.words[h.words.length - 1].w)}`, turn: true} : {say: `${h.phase || 'lobby'} ${h.turn}`};
  },
  joins: host => `${host} has the other end of the thread.`, mount});
})();

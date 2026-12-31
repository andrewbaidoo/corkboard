/* Stitch-Up. Everybody looks at the same board of ordered groups and races to pick four words in the right order. The first to get a
   group keeps it, and it's gone for the rest.
   head: {phase: 'lobby' | 'play' | 'end', n: which board, set: [groups], order: [words], at: when it starts, hints: [groups named out loud]}
   claims "n-group": {by: seat} */
(() => {
'use strict';
const mp = window.mp, {el, wait, cue, many, list} = mp, T = mp.stitches, G = n => T.all[n], NAMES = ['Dot', 'Moss', 'Rex', 'Juno', 'Otto', 'Fern', 'Pip'];
const READY = 4200, QUIET = 40000, SLIP = 3000, WRONG = 5000;

function mount(root, m, ctx) {
  const me = m.me, H = () => m.head, nap = ms => new Promise(r => setTimeout(r, ms * (window.MP_FAST || 1)));
  let view = '', shown = '', part = null, stop = [], alive = true;
  const nameOf = s => (m.seats[s] ? m.seats[s].name : 'Someone'), At = s => (s === me ? 'You' : nameOf(s)), isBot = s => !!(m.seats[s] && m.seats[s].bot), btn = (label, fn, go) => el('button', {class: `btn${go ? ' go' : ''}`, type: 'button', onclick: fn}, label);
  const head = el('div', {class: 'mp-head'}), body = el('div', {class: 'mp-body'});
  root.append(head, body);
  m.race();
  const id = (k, n = H().n) => `${n}-${k}`, owner = (k, n) => (m.claims[id(k, n)] || {}).by || '', got = (s, n = H().n, set = H().set) => (set || []).filter(k => owner(k, n) === s).length;
  const total = s => Object.entries(m.claims).filter(([i, c]) => c.by === s && +i.split('-')[0] <= H().n && +i.split('-')[0] >= (H().since || 0)).length;
  const words = k => { const w = G(k).words; return w.map((x, i) => [i ? el('i', {class: 'mp-dash', 'aria-hidden': 'true'}) : null, x, i < 3 ? el('span', {class: 'sr'}, ', ') : null]); };
  function drawHead() { head.replaceChildren(el('a', {class: 'mp-title', href: '#stitch-up'}, 'Stitch-Up'), H().phase && H().phase !== 'lobby' ? el('p', {class: 'mp-score'}, el('span', null, `Board ${H().n - (H().since || 0) + 1}`)) : el('span')); }
  function go(v) { stop.forEach(f => f()); stop = []; part = null; view = v; body.replaceChildren(); ({lobby, play, end})[v](); drawHead(); scrollTo(0, 0); }
  function follow() {
    const h = H(), ph = h.phase || 'lobby', i = ph + h.n;
    if (i !== shown) { if (view === 'play' && ph === 'end' && shown === 'play' + h.n) { shown = i; const v = view; wait(1500).then(() => { if (alive && view === v && H().phase === 'end') go('end'); }); if (part) part(); return; } shown = i; go(ph); } else if (part) part();
  }
  const next = () => (H().phase ? (H().n || 0) + 1 : 0), begin = seats => { const n = next(); m.once(n, () => { if (next() === n) deal(seats, n); }); };
  function deal(seats, n) {
    const h = H(), count = seats.length <= 3 ? 6 : seats.length <= 5 ? 7 : 8, set = T.deal(count, h.recent || []), fresh = !h.phase || h.phase === 'lobby';
    let order;
    do order = mp.shuffle(set.flatMap(k => G(k).words)); while (set.some(k => G(k).words.every((w, i) => order.indexOf(w) === order.indexOf(G(k).words[0]) + i)));
    m.setHead({phase: 'play', n, set, order, hints: [], since: fresh ? n : h.since || 0, span: READY, at: Date.now() + READY, recent: [...set, ...(h.recent || [])].slice(0, 40)});
  }
  function lobby() {
    body.append(el('p', {class: 'mp-lede'}, 'Two to eight players, all at the same time.'));
    part = mp.lobby(body, m, ctx, {min: 2, max: 8, bots: NAMES, late: 'You can start, and they can join in when they’re back.', start: begin}).draw;
  }

  function play() {
    const h0 = H(), n = h0.n, st = mp.stage(body), line = el('span', {role: 'status', 'aria-live': 'polite'});
    st.say.parentNode.classList.add('mp-wide');
    st.say.append(line);
    const board = el('div', {class: 'rh-board mp-race', '--cols': h0.order.length / 4}), veil = el('div', {class: 'mp-count', 'aria-hidden': 'true'}), said = el('p', {class: 'mp-callout', role: 'status', 'aria-live': 'polite'}), row = el('div', {class: 'mp-row'}), who = el('ul', {class: 'mp-people mp-racers'}), done = el('div', {class: 'mp-taken'});
    st.spot.append(el('div', {class: 'rh mp-racebox'}, board, veil), said, row);
    st.after.append(who, done);
    const home = {}, ready = mp.clock();
    h0.set.forEach(k => G(k).words.forEach(w => { home[w] = k; }));
    const clear = btn('Clear', () => { set([]); cue('clear'); });
    row.append(clear);
    let picks = [], locked = 0, busy = false, started = false, last = Date.now(), timer = 0, seen = new Set(h0.set.filter(k => owner(k)));
    const tiles = {};
    board.append(...h0.order.map(w => (tiles[w] = el('button', {class: 'rh-card', type: 'button', 'data-w': w, 'aria-pressed': 'false', onclick: () => tap(w)}, el('span', null, w), el('em', {'aria-hidden': 'true'})))));
    const left = () => h0.set.filter(k => !owner(k));
    function set(p) { picks = p; paint(); m.say({picked: p.length}); }
    function paint() {
      const off = !started || locked > Date.now();
      Object.entries(tiles).forEach(([w, c]) => {
        const i = picks.indexOf(w), o = owner(home[w]);
        c.setAttribute('aria-pressed', String(i > -1));
        c.lastElementChild.textContent = i > -1 ? i + 1 : '';
        c.disabled = off || !!o;
        c.setAttribute('aria-label', o ? `${w}, taken` : i > -1 ? `${w}, number ${i + 1}` : w);
      });
      clear.disabled = !picks.length || off;
      board.classList.toggle('mp-locked', started && locked > Date.now());
    }
    function tap(w) {
      if (!started || busy || locked > Date.now() || owner(home[w])) return;
      if (picks.includes(w)) { cue('unpick'); set(picks.filter(x => x !== w)); return; }
      cue('pick', {n: picks.length + 1});
      set([...picks, w]);
      if (picks.length === 4) check();
    }
    function lock(ms, why) {
      locked = Date.now() + ms;
      const beat = () => { const s = Math.ceil((locked - Date.now()) / 1000); if (!alive || view !== 'play') return; if (s > 0) { said.textContent = `${why} You’re tangled up for ${many(s, 'second')}.`; timer = setTimeout(beat, 200); } else { said.textContent = ''; paint(); } };
      beat();
      paint();
    }
    async function check() {
      const p = picks.slice(), c = {};
      p.forEach(w => { c[home[w]] = (c[home[w]] || 0) + 1; });
      const [k, most] = Object.entries(c).sort((x, y) => y[1] - x[1])[0];
      if (most === 4 && T.right(G(+k), p)) {
        busy = true;
        const ok = await m.claim(id(+k, n), me, {});
        if (!alive || view !== 'play') return;
        busy = false;
        set([]);
        if (ok) { cue('solve', {n: Math.min(4, got(me))}); said.textContent = `“${G(+k).name}” is yours.`; }
        else said.textContent = `Too slow. ${nameOf(owner(+k, n)) || 'Somebody'} got there first.`;
        return;
      }
      cue('wrong');
      p.forEach(w => { const t = tiles[w]; t.classList.add('rh-shake'); setTimeout(() => t.classList.remove('rh-shake'), 420); });
      set([]);
      if (most === 4) lock(SLIP, 'The right four, in the wrong order.'); else lock(WRONG, most === 3 ? 'One of those is from another group.' : 'Those four don’t go together.');
    }
    function draw() {
      const h = H();
      if (h.n !== n) return;
      h0.set.forEach(k => {
        const o = owner(k);
        if (!o || seen.has(k)) return;
        seen.add(k);
        last = Date.now();
        const lost = picks.filter(w => home[w] === k).length;
        G(k).words.forEach((w, i) => { const t = tiles[w]; t.classList.add('mp-claimed', `mp-c-${o}`); t.style.setProperty('--i', i); });
        if (o !== me) { if (lost) { set(picks.filter(w => home[w] !== k)); said.textContent = `Stitched up. ${nameOf(o)} took “${G(k).name}”.`; cue('unpick'); } else if (locked < Date.now()) said.textContent = `${nameOf(o)} took “${G(k).name}”.`; }
      });
      h0.set.filter(k => owner(k)).forEach(k => G(k).words.forEach(w => { const t = tiles[w]; if (!t.classList.contains('mp-claimed')) t.classList.add('mp-claimed', 'mp-old', `mp-c-${owner(k)}`); }));
      const rest = left().length, hint = (h.hints || []).filter(k => !owner(k))[0];
      line.textContent = !started ? 'Get ready.' : !rest ? 'That’s all of them.' : hint != null ? `Look for “${G(hint).name}”.` : rest === 1 ? 'One group left. What’s the order?' : `Pick four in order. ${many(rest, 'group')} left.`;
      const seats = Object.keys(m.seats).sort((a, b) => got(b) - got(a) || (a < b ? -1 : 1));
      who.replaceChildren(...seats.map(s => el('li', null, mp.face(s, nameOf(s)), el('span', null, At(s)), el('span', {class: 'mp-pips', 'aria-hidden': 'true'}, [1, 2, 3, 4].map(i => el('i', {class: i <= (s === me ? picks.length : (m.live[s] || {}).picked || 0) ? 'on' : ''}))), el('b', null, got(s)))));
      done.replaceChildren(...h0.set.filter(k => owner(k)).sort((a, b) => (m.claims[id(b)].at || 0) - (m.claims[id(a)].at || 0)).map(k => el('div', {class: 'mp-got'}, mp.face(owner(k), nameOf(owner(k))), el('p', null, el('b', null, G(k).name), el('span', null, words(k))))));
      paint();
    }
    part = draw;
    stop.push(m.hear(() => { if (view === 'play') draw(); }));
    const tick = setInterval(() => {
      const h = H();
      if (!started) {
        const ms = ready(`${n}`, h.at, h.span);
        veil.textContent = ms > 0 ? Math.min(3, Math.ceil(ms / 1000)) : '';
        if (ms <= 0 || h.phase === 'end') { started = true; veil.remove(); board.classList.remove('mp-hide'); mp.fit(Object.values(tiles)); last = Date.now(); cue('stamp'); draw(); }
        return;
      }
      if (h.phase !== 'play' || h.n !== n) return;
      if (locked && locked < Date.now()) { locked = 0; paint(); }
      // The shared chores: name a group if nobody has found one for a while, and finish when they're all gone.
      const late = m.rank() * 2500;
      if (!left().length) { if (Date.now() - last > 300 + late) m.setHead({phase: 'end'}); return; }
      if (Date.now() - last > QUIET + late && left().length > 1) { const k = left().find(x => !(h.hints || []).includes(x)); last = Date.now(); if (k != null) m.setHead({hints: [k, ...(h.hints || [])]}); }
    }, 120);
    const re = () => mp.fit(Object.values(tiles));
    addEventListener('resize', re);
    stop.push(() => { clearInterval(tick); clearTimeout(timer); removeEventListener('resize', re); m.say({picked: 0}); });
    if (Date.now() < h0.at + 400 && !h0.set.some(k => owner(k))) board.classList.add('mp-hide'); else { started = true; veil.remove(); }
    mp.fit(Object.values(tiles));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive && view === 'play') re(); });
    draw();
  }

  function end() {
    const h = H(), seats = Object.keys(m.seats).sort((a, b) => got(b) - got(a) || (a < b ? -1 : 1)), top = got(seats[0]), best = seats.filter(s => got(s) === top), won = best.includes(me), st = mp.stage(body);
    st.say.classList.add('mp-end');
    st.say.textContent = best.length > 1 ? (won ? `You tied with ${list(best.filter(s => s !== me).map(nameOf))}` : `${list(best.map(nameOf))} tied`) : won ? 'You win this one' : `${nameOf(best[0])} wins this one`;
    st.spot.append(el('div', {class: 'mp-taken mp-taken-big'}, h.set.slice().sort((a, b) => ((m.claims[id(a)] || {}).at || 0) - ((m.claims[id(b)] || {}).at || 0)).map(k => el('div', {class: 'mp-got'}, mp.face(owner(k), nameOf(owner(k)), true), el('p', null, el('b', null, G(k).name), el('span', null, words(k)))))));
    const row = el('div', {class: 'mp-row'}), sums = seats.map(s => ({s, now: got(s), all: total(s)})).sort((a, b) => b.all - a.all);
    st.after.append(row, el('h2', {class: 'mp-sub'}, h.n > (h.since || 0) ? 'Groups so far' : 'Groups'), el('ul', {class: 'mp-people mp-racers'}, sums.map(x => el('li', null, mp.face(x.s, nameOf(x.s)), el('span', null, At(x.s)), h.n > (h.since || 0) ? el('small', null, `${x.now} on this board`) : null, el('b', null, x.all)))));
    part = () => { const now = Object.keys(m.seats).sort().filter(s => isBot(s) || s === me || m.here(s)); row.replaceChildren(btn('Another board', () => { cue('stamp'); begin(now); }, true), m.local ? '' : btn('Change who’s playing', () => m.setHead({phase: 'lobby'}))); row.firstChild.disabled = now.length < 2; };
    part();
    if (won) { cue('stamp'); const F = window.Corkboard.feel, q = st.spot.getBoundingClientRect(); if (F) F.burst(q.left + q.width / 2, Math.max(120, Math.min(innerHeight * .5, q.top + 200)), {n: 56, w: q.width * .6, h: 60}); } else cue('reveal');
  }

  // ---------- computer players ----------
  let doing = '';
  const pace = {};
  async function bots() {
    const h = H(), key = `${h.phase}${h.n}`;
    if (h.phase !== 'play' || m.rank() !== 0 || key === doing) return;
    doing = key;
    const on = () => alive && `${H().phase}${H().n}` === key, rest = () => h.set.filter(k => !owner(k, h.n));
    await nap(Math.max(0, h.at - Date.now()) + 300);
    Object.keys(m.seats).filter(isBot).forEach(async s => {
      const base = pace[s] = pace[s] || 21000 + mp.rnd(17000);
      while (on() && rest().length) {
        await nap(base * (.3 + .7 * rest().length / h.set.length) * (.55 + Math.random() * .9));
        if (!on() || !rest().length) break;
        const k = mp.shuffle(rest())[0];
        for (let i = 1; i <= 4; i++) { if (!on() || owner(k, h.n)) break; m.sayAs(s, {picked: i}); if (!m.local) m.putAs(s, {picked: i}); await nap(600 + mp.rnd(700)); }
        if (on() && !owner(k, h.n)) { if (Math.random() < .12) await nap(WRONG); else await m.claim(id(k, h.n), s, {}); }
        m.sayAs(s, {picked: 0});
      }
    });
  }

  const off = m.on(() => { if (!alive) return; follow(); bots(); });
  if (m.local && !H().phase) begin(Object.keys(m.seats).sort());
  follow();
  bots();
  return {destroy() { alive = false; stop.forEach(f => f()); off(); }};
}

mp.modes.push({id: 'stitch-up', game: 'running-stitch', name: 'Stitch-Up', players: '2 to 8 players, live', max: 8, bots: ['Dot', 'Rex'], solo: 'Try it against the computer', friends: 'Play with friends',
  say: 'Everybody races on the same board. First to finish a group keeps it.',
  how: ['Every group is four words with an order, such as TINY, SMALL, LARGE, ENORMOUS.',
    'Tap four in order, from either end. If you’re first, the group is yours and it’s gone for everybody else.',
    'Get one wrong and you’re tangled up for a few seconds while the others carry on.',
    'Most groups at the end wins the board.'],
  gist(m, live) {
    const h = m.head, n = h.phase ? (h.n || 0) + (h.phase === 'end' ? 1 : 0) : 0;
    if (!live) return {say: m.others().length ? `With ${list(m.others().map(o => o.name))}${n ? `, ${many(n, 'board')} so far` : ''}` : 'Nobody has joined yet'};
    return h.phase === 'play' ? {say: `Board ${h.n - (h.since || 0) + 1} is starting`, turn: true} : {say: `${h.phase || 'lobby'} ${h.n || 0}`};
  },
  joins: host => `${host} is about to start a race.`, mount});
})();

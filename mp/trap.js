/* Set the Trap. Two players each build a Hoodwink board for the other out of a kit of words, choosing which decoys go in,
   and name the one word they think will do it. Every mistake the other makes on your board is a point.
   Each seat keeps a list of rounds: {picks, order, bait, set, plan, guesses, st, t0}. picks is that player's own board;
   guesses and st say how they did on the other player's. */
(() => {
'use strict';
const mp = window.mp, {el, wait, many, cue} = mp;
const blank = () => ({picks: [[], [], [], []], order: null, bait: null, set: 0, plan: 0, guesses: [], st: '', t0: 0});
const seatNo = s => 'abcdefgh'.indexOf(s);
// Both players see the same kits in the same order, and nobody gets one twice until they run out.
function kitFor(m, seat, round) { const all = mp.shuffle(mp.kits.map(k => k.n), mp.dice(m.head.seed || 1)); return mp.kits[all[(2 * round + seatNo(seat)) % all.length]]; }
const roundOf = (seat, n) => (seat && seat.rounds && seat.rounds[n]) || null;
const answer = (kit, r) => kit.groups.map((g, i) => ({name: g.name, words: r.picks[i]}));
// What a board earned the person who set it: a point a mistake, one more if it beat the other player, one more for the bait
function score(owner, solver) {
  if (!owner || !owner.set || !solver || !['won', 'lost'].includes(solver.st)) return null;
  const miss = solver.guesses.filter(g => !g.ok), bit = miss.some(g => g.w.includes(owner.bait));
  return {miss: miss.length, lost: solver.st === 'lost', bit, points: miss.length + (solver.st === 'lost' ? 1 : 0) + (bit ? 1 : 0)};
}

/* Making a board: four words from each of a kit's groups, and then the bait. Tourist Trap uses this too.
   pick: o.kit, o.picks [[words] x 4], o.lede, o.save(picks) as they change, o.next(picks), o.more: other buttons. Answers with what to do when it closes.
   bait: o.kit, o.picks, o.order and o.bait from last time, o.lede, o.tell, o.done(order, bait), o.back() */
const push = (label, fn, main) => el('button', {class: `btn${main ? ' go' : ''}`, type: 'button', onclick: fn}, label);
mp.maker = {
  pick(body, o) {
    const k = o.kit, picks = o.picks.map(x => x.slice()), foot = el('div', {class: 'mp-foot'}), said = el('p', {role: 'status', 'aria-live': 'polite'}), next = push('Next', () => { cue('pick'); clearTimeout(timer); open = false; o.next(picks); }, true), count = [], tiles = [];
    let timer = 0, open = true;
    const groups = k.groups.map((g, i) => {
      const c = count[i] = el('span', {class: 'mp-count'});
      return el('section', {class: 'mp-group'}, el('header', null, el('h2', null, g.name), c), el('div', {class: 'rh-board'}, g.words.map(w => {
        const t = el('button', {class: 'rh-card mp-pick', type: 'button', 'data-w': w, 'aria-pressed': 'false', onclick: () => tap(i, w)}, el('span', null, w),
          k.also[w] ? el('small', null, 'or ' + k.also[w].map(j => k.groups[j].as).slice(0, 2).join(', ')) : null);
        tiles.push([t, i, w]);
        return t;
      })));
    });
    function tap(i, w) {
      if (picks[i].includes(w)) { picks[i] = picks[i].filter(x => x !== w); cue('unpick'); }
      else if (picks[i].length < 4) { picks[i].push(w); cue('pick', {n: picks[i].length}); }
      else { said.textContent = `That’s four from ${k.groups[i].name} already. Take one out first.`; foot.classList.remove('mp-nudge'); void foot.offsetWidth; foot.classList.add('mp-nudge'); return; }
      draw();
      clearTimeout(timer);
      timer = setTimeout(() => o.save(picks), 500);
    }
    function draw() {
      const all = picks.flat(), loop = mp.loop(k, picks), decoys = all.filter(w => k.also[w]).length;
      tiles.forEach(([t, i, w]) => { t.setAttribute('aria-pressed', String(picks[i].includes(w))); t.classList.toggle('mp-clash', !!loop && loop.includes(w)); });
      count.forEach((c, i) => { c.textContent = `${picks[i].length} of 4`; c.classList.toggle('mp-full', picks[i].length === 4); });
      said.textContent = loop ? `${mp.list(loop)} could swap places, so there’d be two right answers. Change one of them.` : `${all.length} of 16 words, ${many(decoys, 'decoy')}`;
      next.disabled = all.length !== 16 || !!loop;
    }
    foot.append(said, el('div', {class: 'mp-row'}, o.more || null, push('Pick for me', () => { best(k).forEach((ws, i) => { picks[i] = ws; }); cue('shuffle'); draw(); clearTimeout(timer); o.save(picks); }), next));
    body.append(el('p', {class: 'mp-lede'}, o.lede), el('div', {class: 'mp-groups'}, groups), foot);
    mp.fit(tiles.map(t => t[0]));
    draw();
    return () => { clearTimeout(timer); if (open) o.save(picks); };
  },
  bait(body, o) {
    const k = o.kit, words = o.picks.flat();
    let order = o.order && o.order.length === 16 && words.every(w => o.order.includes(w)) ? o.order : mp.shuffle(words), pick = words.includes(o.bait) ? o.bait : null;
    const board = el('div', {class: 'rh-board rh'}), set = push('Set the trap', () => { cue('stamp'); o.done(order, pick, set); }, true), said = el('p', {class: 'mp-callout', role: 'status', 'aria-live': 'polite'}), st = mp.stage(body, o.lede);
    const draw = () => {
      board.replaceChildren(...order.map(w => { const c = el('button', {class: `rh-card${w === pick ? ' mp-bait' : ''}`, type: 'button', 'data-w': w, 'aria-pressed': String(w === pick), onclick: () => { pick = w; cue('pick'); draw(); }}, el('span', null, w)); if (w === pick) c.append(mp.eyes()); return c; }));
      mp.fit([...board.children]);
      said.textContent = pick ? (k.also[pick] ? `${pick} could pass for ${k.also[pick].map(j => k.groups[j].as).join(' or ')}.` : `${pick} only fits in one place. A decoy might work better.`) : 'Tap one word.';
      set.disabled = !pick;
    };
    st.spot.append(board);
    st.after.append(el('p', null, o.tell), said, el('div', {class: 'mp-row'}, set, push('Shuffle', () => { cue('shuffle'); mp.glide(board, () => { order = mp.shuffle(order); draw(); }, {tilt: true}); }), push('Back', o.back)));
    draw();
  }
};

function mount(root, m, ctx) {
  let at = m.head.round || 0;   // the round on this screen. If the other player starts the next one, you still get to read how this one went.
  const me = m.me, other = () => m.others()[0] || null, round = () => at, ahead = () => (m.head.round || 0) > at;
  let view = '', part = null, stop = [], alive = true, bot = null;
  const name = () => (other() ? other().name : 'your friend'), Name = () => (other() ? other().name : 'Your friend');
  const mine = (n = round()) => roundOf(m.seats[me], n) || blank(), theirs = (n = round()) => (other() ? roundOf(m.seats[other().id], n) || blank() : blank());
  const save = patch => { const rounds = (m.mine.rounds || []).slice(); for (let i = 0; i <= round(); i++) if (!rounds[i]) rounds[i] = blank(); rounds[round()] = {...rounds[round()], ...patch}; m.put({rounds}); };
  const kit = seat => kitFor(m, seat, round());
  const head = el('div', {class: 'mp-head'}), body = el('div', {class: 'mp-body'});
  root.append(head, body);

  function totals() {
    let a = 0, b = 0;
    for (let n = 0; n <= round(); n++) { const x = score(mine(n), theirs(n)), y = score(theirs(n), mine(n)); if (x) a += x.points; if (y) b += y.points; }
    return [a, b];
  }
  function drawHead() {
    const [a, b] = totals(), o = other();
    head.replaceChildren(el('a', {class: 'mp-title', href: '#trap'}, 'Set the Trap'),
      el('p', {class: 'mp-score'}, el('span', null, m.mine.name), el('b', null, a), el('i', {'aria-hidden': 'true'}, ':'), el('b', null, b), el('span', null, o ? o.name : '…')));
  }
  function go(v, ...args) {
    stop.forEach(f => f()); stop = []; part = null;
    view = v;
    body.replaceChildren();
    ({table, build, bait, solve, watch, replay})[v](...args);
    if (v !== 'table' || args[0] !== 'quiet') scrollTo(0, 0);
  }

  // ---------- the table: your board on one side, theirs on the other ----------
  let tableKey = '';
  function table() {
    const a = el('section', {class: 'mp-side'}), b = el('section', {class: 'mp-side'}), top = el('div', {class: 'mp-news'});
    mp.add(body, top, el('div', {class: 'mp-sides'}, a, b), m.local ? null : mp.bell('it’s my turn', 'it’s your turn'));
    const draw = () => {
      const o = other(), y = mine(), t = theirs(), s1 = score(y, t), s2 = score(t, y), l = o && m.live[o.id] || {};
      const key = JSON.stringify([o && o.name, y.set, y.plan, y.st, y.t0, y.guesses.length, t.set, t.plan, t.st, t.t0, t.guesses.length, o && m.here(o.id), at, m.head.round, m.trouble]);
      if (key === tableKey && a.childNodes.length) return;
      tableKey = key;
      top.replaceChildren(...news(o, y, t, s1, s2));
      a.replaceChildren(el('h2', null, 'Your trap'), ...yours(o, y, t, s1).filter(Boolean));
      b.replaceChildren(el('h2', null, o ? `${o.name}’s trap` : 'Their trap'), ...theirSide(o, y, t, s2));
    };
    tableKey = '';
    draw();
    part = draw;
  }
  function news(o, y, t, s1, s2) {
    if (s1 && s2) {
      const won = s1.points > s2.points, tie = s1.points === s2.points;
      return [el('p', {class: 'mp-big'}, tie ? `${s1.points} each. Nobody fooled anybody more.` : won ? `You hoodwinked ${o.name}, ${s1.points} to ${s2.points}` : `${o.name} hoodwinked you, ${s2.points} to ${s1.points}`),
        el('div', {class: 'mp-row'}, b(ahead() ? 'Go to the next round' : 'Another round', () => { if (ahead()) at = m.head.round; else m.setHead({round: ++at}); drawHead(); go('build'); }, true),
          ahead() ? el('span', null, `${o.name} has started one.`) : null)];
    }
    return [];
  }
  const p = (...x) => el('p', null, ...x), b = (label, fn, main) => el('button', {class: `btn${main ? ' go' : ''}`, type: 'button', onclick: fn}, label);
  function yours(o, y, t, s) {
    if (!y.set) return [p(y.plan ? `You’ve picked ${y.plan} of 16 words.` : 'Pick sixteen words and hide some decoys among them.'), b(y.plan ? 'Carry on' : 'Set your trap', () => go('build'), true)];
    if (!o) return [p('It’s ready. Send this to someone and they can start on it straight away.'), ctx.invite()];
    if (s) return [p(...verdict(o, y, s)), el('p', {class: 'mp-points'}, `+${s.points}`), b('Watch the replay', () => go('replay', 'mine'), true)];
    if (t.t0) return [p(`${o.name} is on it now. ${t.guesses.length ? `${many(t.guesses.filter(g => g.ok).length, 'group')} found, ${many(t.guesses.filter(g => !g.ok).length, 'mistake')}.` : 'No guesses yet.'}`), b('Watch', () => go('watch'), true)];
    return [p(m.here(o.id) ? `It’s ready. ${o.name} hasn’t started on it yet.` : `It’s ready. ${o.name} isn’t here right now, but can play it any time.`), m.local ? null : ctx.invite(true)];
  }
  function verdict(o, y, s) {
    const out = [s.lost ? `${o.name} ran out of guesses. ` : s.miss ? `${o.name} made ${many(s.miss, 'mistake')}. ` : `${o.name} didn’t put a foot wrong. `];
    if (s.miss) out.push(s.bit ? `${y.bait} worked.` : `${y.bait} didn’t fool them.`);
    return out;
  }
  function theirSide(o, y, t, s) {
    if (!o) return [p('Whoever joins sets one for you too.')];
    if (!t.set) return [p(t.plan ? `${o.name} is choosing words, ${t.plan} of 16 so far.` : `${o.name} hasn’t set one for you yet.`)];
    if (s) return [p(s.lost ? 'You ran out of guesses. ' : s.miss ? `You made ${many(s.miss, 'mistake')}. ` : 'You saw through all of it. ', s.miss ? (s.bit ? `The bait was ${t.bait}, and you took it.` : `The bait was ${t.bait}, and you left it alone.`) : `The bait was ${t.bait}.`), el('p', {class: 'mp-points'}, `+${s.points}`, el('small', null, `for ${o.name}`)), b('See it again', () => go('replay', 'theirs'))];
    return [p(y.t0 ? 'You’ve started on this one.' : `${o.name} has set a trap for you.`), b(y.t0 ? 'Carry on' : 'Play it', () => go('solve'), true)];
  }

  // ---------- building a board ----------
  // The other player may get here while you're at it, and from then on it's for them by name
  function forThem(say) { const x = el('span', null, say()); part = () => { if (x.textContent !== say()) x.textContent = say(); }; return x; }
  function build() {
    const was = mine();
    stop.push(mp.maker.pick(body, {kit: kit(me), picks: was.picks, save: picks => { if (view === 'build') save({picks, plan: picks.flat().length}); }, next: picks => { save({picks, plan: 16}); go('bait'); },
      lede: [forThem(() => `Pick four words from each group for ${name()} to sort out. Words with a second meaning make the best decoys.`),
        theirs().set && !was.st ? [' ', el('button', {class: 'mp-link', type: 'button', onclick: () => go('table')}, `Play ${name()}’s first`)] : null]}));
  }
  function bait() {
    const r = mine();
    mp.maker.bait(body, {kit: kit(me), picks: r.picks, order: r.order, bait: r.bait, lede: forThem(() => `This is what ${name()} will see. Which word will fool them?`), tell: 'If your bait turns up in one of their wrong guesses, you get an extra point.',
      done: (order, pick) => { save({order, bait: pick, set: Date.now()}); go('table'); }, back: () => go('build')});
  }
  // ---------- playing their board ----------
  function solve() {
    const t = theirs(), k = kit(other().id), y = mine(), st = mp.stage(body, `${Name()} hid some decoys in here. Find the four groups.`);
    if (!y.t0) save({t0: Date.now()});
    const s = mp.sorter(st.spot, {groups: answer(k, t), order: t.order, play: true, guesses: y.guesses,
      onSelect: words => m.say({sel: words}),
      onGuess: (g, over) => { save({guesses: [...mine().guesses, {...g, t: Date.now() - mine().t0}], ...(over ? {st: over} : {})}); m.say({sel: []}); },
      onEnd: end});
    stop.push(() => { m.say({sel: []}); s.destroy(); });
    function end(how) {
      const sc = score(theirs(), mine()), next = mine().set ? null : b('Now set one for ' + name(), () => go('build'), true);
      st.say.textContent = how === 'lost' ? 'You’ve been hoodwinked!' : sc.miss ? 'You got out of it.' : 'You saw through all of it.';
      st.say.classList.add('mp-end');
      st.after.replaceChildren(el('p', null, `The bait was ${t.bait}${sc.bit ? ', and you took it' : sc.miss ? ', and you left it alone' : ''}. ${sc.points ? `That’s ${many(sc.points, 'point')} for ${name()}.` : `No points for ${name()}.`}`),
        el('div', {class: 'mp-row'}, next, b('Back to the table', () => go('table'), !next)));
      if (how === 'won') { cue('stamp'); if (window.Corkboard.feel) { const q = st.spot.getBoundingClientRect(); window.Corkboard.feel.burst(q.left + q.width / 2, Math.max(120, Math.min(innerHeight * .5, q.top + 200)), {n: 56, w: q.width * .6, h: 60}); } }
      if (innerWidth < 1000) st.say.scrollIntoView({block: 'nearest', behavior: mp.calm() ? 'auto' : 'smooth'});
    }
    if (s.status !== 'play') end(s.status);
  }
  // Which colour is which group, for whoever set the board
  const key = k => el('ul', {class: 'mp-key'}, k.groups.map((g, i) => el('li', {class: `rh-l${i + 1}`}, g.name)));
  // ---------- watching them on yours ----------
  function watch() {
    const y = mine(), o = other(), k = kit(me), st = mp.stage(body), said = el('p', {class: 'mp-callout', role: 'status', 'aria-live': 'polite'}), row = el('div', {class: 'mp-row'}, b('Back to the table', () => go('table')));
    let seen = theirs().guesses.length, playing = false, last = '';
    st.after.append(said, key(k), row);
    const s = mp.sorter(st.spot, {groups: answer(k, y), order: y.order, guesses: theirs().guesses, peek: true, bait: y.bait, say: said});
    stop.push(() => s.destroy());
    const sel = () => ((m.live[o.id] || {}).sel || []).filter(w => typeof w === 'string');
    const talk = () => { const l = sel(), t = theirs(); st.say.textContent = t.st ? (t.st === 'lost' ? `${o.name} ran out of guesses.` : t.guesses.some(g => !g.ok) ? `${o.name} got there in the end.` : `${o.name} saw through all of it.`) : !m.here(o.id) ? `${o.name} has left the page for now.` : l.length ? `${o.name} is thinking about ${mp.list(l)}.` : `${o.name} is looking at your board.`; };
    const choose = () => { if (playing) return; const l = sel(), id = l.join(); if (id !== last) { last = id; s.select(l); } };
    const step = async () => {
      if (playing) return;
      playing = true;
      while (alive && view === 'watch' && seen < theirs().guesses.length) { const g = theirs().guesses[seen++]; last = ''; await s.guess(g.w, true); }
      playing = false;
      if (!alive || view !== 'watch') return;
      talk();
      if (s.status !== 'play') { st.say.classList.add('mp-end'); row.replaceChildren(b('Back to the table', () => go('table'), true)); } else choose();
    };
    stop.push(m.hear(seat => { if (seat === o.id) { choose(); if (!playing) talk(); } }));
    part = step;
    talk();
    choose();
    step();
  }
  // ---------- playing a finished board back ----------
  function replay(which) {
    const yours_ = which === 'mine', owner = yours_ ? mine() : theirs(), solver = yours_ ? theirs() : mine(), k = kit(yours_ ? me : other().id);
    const st = mp.stage(body, yours_ ? `This is how ${name()} got on with your board.` : `This is how you got on with ${name()}’s board.`), said = el('p', {class: 'mp-callout', role: 'status', 'aria-live': 'polite'}), row = el('div', {class: 'mp-row'});
    st.after.append(said, key(k), row);
    let s = null, run = 0;
    const play = async () => {
      const r = ++run, on = () => r === run && alive;
      if (s) s.destroy();
      said.textContent = '';
      row.replaceChildren(b('Back to the table', () => go('table')));
      s = mp.sorter(st.spot, {groups: answer(k, owner), order: owner.order, peek: true, bait: owner.bait, say: said});
      await wait(900);
      for (const g of solver.guesses) {
        for (let i = 1; i <= 3; i++) { if (!on()) return; s.select(g.w.slice(0, i)); await wait(300); }
        if (!on()) return;
        await s.guess(g.w);
        await wait(g.ok ? 500 : 1700);
      }
      if (on()) row.replaceChildren(b('Play it again', play), b('Back to the table', () => go('table'), true));
    };
    stop.push(() => { run++; if (s) s.destroy(); });
    play();
  }

  // ---------- Corkboard as the other player ----------
  if (m.local) bot = robot(m, round, kitFor);
  const off = m.on(() => { drawHead(); if (part) part(); });
  drawHead();
  const y = mine(), t = theirs();
  if (!y.set && !(t.set && !y.st)) go('build'); else go('table');
  return {destroy() { alive = false; stop.forEach(f => f()); off(); if (bot) bot(); }};
}

// A fair board with as many decoys as it can hold. While two words could swap places, one of them makes way for another.
function best(k) {
  let top = null, most = -1;
  for (let t = 0; t < 400 || !top; t++) {
    const x = k.groups.map(g => mp.shuffle(g.words).slice(0, 4));
    let l = mp.loop(k, x);
    for (let n = 0; l && n < 40; n++) {
      const w = l[mp.rnd(l.length)], ws = x.find(y => y.includes(w)), rest = k.groups[x.indexOf(ws)].words.filter(y => !ws.includes(y));
      ws[ws.indexOf(w)] = rest[mp.rnd(rest.length)];
      l = mp.loop(k, x);
    }
    if (l) continue;
    const d = x.flat().filter(w => k.also[w]).length + Math.random() * .8;
    if (d > most) { most = d; top = x; }
  }
  return top;
}
/* How Corkboard solves a board, much as a person might. A word that could go in two groups makes it think of one of them first,
   right or wrong. It goes for a group it believes it has four words for, and after "one away" it swaps one of them.
   s: {k, left, found, tried, near, mind} */
function think(s) {
  const key = w => w.slice().sort().join('|'), {k, left} = s, open = [0, 1, 2, 3].filter(i => !s.found.includes(i)), fits = w => k.fits[w].filter(i => open.includes(i)), one = a => a[Math.floor(Math.random() * a.length)];
  const mind = s.mind = s.mind || {}, fresh = g => !s.tried.includes(key(g));
  left.forEach(w => { if (!fits(w).includes(mind[w])) mind[w] = one(fits(w)); });
  if (s.near && Math.random() < .8) {
    const {w, i} = s.near, out = mp.shuffle(w).sort((a, b) => fits(b).length - fits(a).length), pool = mp.shuffle(left.filter(x => !w.includes(x) && fits(x).includes(i))).sort((a, b) => fits(a).length - fits(b).length);
    for (const o of out) for (const n of pool) { const g = [...w.filter(x => x !== o), n]; if (fresh(g)) { const other = fits(o).filter(x => x !== i); if (other.length) mind[o] = one(other); mind[n] = i; return {w: g, i}; } }
  }
  const look = open.map(i => { const c = left.filter(w => mind[w] === i); return {i, c, at: (c.length < 4 ? 3 : c.length - 4) + Math.random() * 2}; }).sort((a, b) => a.at - b.at);
  for (let t = 0; t < 40; t++) for (const x of look) {
    const more = left.filter(w => mind[w] !== x.i && fits(w).includes(x.i)), g = [...mp.shuffle(x.c), ...mp.shuffle(more)].slice(0, 4);
    if (g.length === 4 && fresh(g)) return {w: g, i: x.i};
    if (t > 8) left.forEach(w => { mind[w] = one(fits(w)); });   // stuck, so it looks at everything again
  }
  return {w: mp.shuffle(left).slice(0, 4), i: open[0]};
}
/* Corkboard as the other player. It sets a board with plenty of decoys, then plays yours. */
function robot(m, round, kitFor) {
  let alive = true;
  const seat = 'b', sleep = ms => new Promise(r => setTimeout(r, ms * (window.MP_FAST || 1))), r = n => roundOf(m.seats[seat], n) || blank();
  const save = (n, patch) => { const rounds = (m.seats[seat].rounds || []).slice(); for (let i = 0; i <= n; i++) if (!rounds[i]) rounds[i] = blank(); rounds[n] = {...rounds[n], ...patch}; m.putAs(seat, {rounds}); };
  async function trap(n) {
    const k = kitFor(m, seat, n);
    for (let w = r(n).plan || 0; w < 16; w += 1 + mp.rnd(3)) { save(n, {plan: Math.min(15, w)}); await sleep(700 + mp.rnd(900)); if (!alive) return; }
    const picks = best(k), words = picks.flat(), bait = words.filter(w => k.also[w]).sort((a, b) => k.also[b].length - k.also[a].length || Math.random() - .5)[0] || words[0];
    save(n, {picks, order: mp.shuffle(words), bait, plan: 16, set: Date.now()});
  }
  async function solve(n) {
    const owner = m.seats[m.me].rounds[n], k = kitFor(m, m.me, n), home = {};
    owner.picks.forEach((ws, i) => ws.forEach(w => { home[w] = i; }));
    if (!r(n).t0) { await sleep(2500); if (!alive) return; save(n, {t0: Date.now()}); }
    const done = r(n).guesses, s = {k, left: owner.order.filter(w => !done.some(g => g.ok && g.w.includes(w))), found: done.filter(g => g.ok).map(g => home[g.w[0]]), tried: done.map(g => g.w.slice().sort().join('|')), near: null};
    let miss = done.filter(g => !g.ok).length;
    while (alive && s.found.length < 4 && miss < 4) {
      const g = think(s), sel = [];
      await sleep(1500 + mp.rnd(2200));
      for (const w of g.w) {
        if (!alive) return;
        const x = Math.random() < .16 && s.left.filter(q => !g.w.includes(q))[0];   // changes its mind now and then
        if (x) { m.sayAs(seat, {sel: [...sel, x]}); await sleep(900); if (!alive) return; m.sayAs(seat, {sel: sel.slice()}); await sleep(400); }
        sel.push(w);
        m.sayAs(seat, {sel: sel.slice()});
        await sleep(450 + mp.rnd(700));
      }
      await sleep(900);
      if (!alive) return;
      const c = [0, 0, 0, 0];
      g.w.forEach(w => c[home[w]]++);
      const ok = c.includes(4), near = c.includes(3);
      s.tried.push(g.w.slice().sort().join('|'));
      if (ok) { s.found.push(home[g.w[0]]); s.left = s.left.filter(w => !g.w.includes(w)); s.near = null; } else { miss++; s.near = near ? g : null; if (!near) g.w.forEach(w => { delete s.mind[w]; }); }
      const over = s.found.length === 4 ? 'won' : miss >= 4 ? 'lost' : '';
      save(n, {guesses: [...r(n).guesses, {w: g.w, ok, near, t: Date.now() - r(n).t0}], ...(over ? {st: over} : {})});
      m.sayAs(seat, {sel: []});
      await sleep(ok ? 1200 : 1900);
    }
  }
  let doing = '';
  const tick = () => {
    const n = round(), you = roundOf(m.seats[m.me], n);
    if (!r(n).set) { if (doing !== 'trap' + n) { doing = 'trap' + n; trap(n).then(tick); } return; }
    if (you && you.set && !r(n).st && doing !== 'solve' + n) { doing = 'solve' + n; solve(n); }
  };
  const off = m.on(tick);
  setTimeout(tick, 600);
  return () => { alive = false; off(); };
}

mp.trap = {score, best, kitFor, think};
mp.modes.push({id: 'trap', game: 'red-herring', name: 'Set the Trap', players: '2 players', max: 2, bots: ['Corkboard'],
  say: 'You and a friend each build a Hoodwink board for the other, and choose the decoys.',
  how: ['You get four groups of words and choose four from each. Some words could pass for another group, and those are your decoys.',
    'Then you name your bait, the one word you think will fool them.',
    'You play each other’s boards. Every mistake your friend makes is a point for you. You get one more if they run out of guesses, and one more if your bait was in a wrong guess.',
    'You don’t have to be online at the same time. If you are, you can watch them play.'],
  // Where a game has got to, in a few words, and whether it's this player's move
  gist(m) {
    const o = m.others()[0], n = m.head.round || 0, at = (s, k) => roundOf(s, k) || blank(), y = at(m.mine, n), t = at(o, n);
    if (t.set && !y.st) return {say: `${o.name}’s trap is waiting for you`, turn: true};
    if (!y.set) return {say: o ? `Set a trap for ${o.name}` : 'Your trap isn’t set yet', turn: true};
    if (!o) return {say: 'Your trap is set, and nobody has joined yet'};
    if (!t.set || !t.st) return {say: `Waiting for ${o.name} to ${t.st ? 'set one for you' : t.set ? 'play yours' : 'set one and play yours'}`};
    let a = 0, b = 0;
    for (let k = 0; k <= n; k++) { a += (score(at(m.mine, k), at(o, k)) || {points: 0}).points; b += (score(at(o, k), at(m.mine, k)) || {points: 0}).points; }
    return {say: a === b ? `You and ${o.name} are level, ${a} each` : a > b ? `You’re ahead of ${o.name}, ${a} to ${b}` : `${o.name} is ahead, ${b} to ${a}`, turn: true};
  },
  joins: host => `${host} has set a trap for you.`, mount});
})();

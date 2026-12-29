/* Beat My Daily. You play a puzzle and the page keeps a recording: when each group fell, every mistake, how long it took. Whoever
   you send it to plays the same puzzle with your recording running beside them. Works for all four games, on the site's own boards.
   head: pz {id, game, num, by: who picked it}, used: puzzles this match has had
   seat: run {id, t0, log: [{t, w, f, m, s}], st, took}: t is ms from the start, f how far they are, m mistakes, s status */
(() => {
'use strict';
const mp = window.mp, {el, wait, many, cue, list} = mp, site = window.Corkboard;
const GAMES = ['red-herring', 'knot', 'thread-the-needle', 'running-stitch'], NAME = {'red-herring': 'Hoodwink', knot: 'Knot', 'thread-the-needle': 'Thread the Needle', 'running-stitch': 'Running Stitch'};
const PART = {'red-herring': 'group', knot: 'group', 'thread-the-needle': 'word', 'running-stitch': 'group'};
// Where a recording was, so long after its start
const upTo = (run, t) => run.log.reduce((a, x) => (x.t <= t ? x : a), {t: 0, f: 0, m: 0, s: 'play'});
const over = run => !!run && (run.st === 'won' || run.st === 'lost');
// Solved beats not solved, then fewest mistakes, then the clock, to the second. Not solved: whoever got further.
const end = run => run.log[run.log.length - 1], secs = run => Math.floor(run.took / 1000);
const order = (a, b) => (b.st === 'won') - (a.st === 'won') || (a.st === 'won' ? end(a).m - end(b).m : end(b).f - end(a).f) || secs(a) - secs(b);
const say = run => { const x = end(run) || {m: 0, f: 0}; return run.st === 'won' ? `${x.m ? many(x.m, 'mistake') : 'no mistakes'} in ${mp.since(run.took)}` : `ran out of guesses after ${mp.since(run.took)}`; };
// A made-up run for the computer, about as good as a fair player
function ghost(steps) {
  const log = [], miss = [0, 0, 1, 1, 1, 2, 2, 3][mp.rnd(8)], marks = mp.shuffle([...Array(steps).fill('f'), ...Array(miss).fill('m')]);
  if (marks[marks.length - 1] === 'm') { const i = marks.lastIndexOf('f'); [marks[i], marks[marks.length - 1]] = ['m', 'f']; }
  let t = 6000 + mp.rnd(9000), f = 0, m = 0;
  marks.forEach((k, i) => { t += (steps > 4 ? 5000 : 13000) + mp.rnd(steps > 4 ? 13000 : 32000) * (1 - .5 * f / steps); if (k === 'f') f++; else m++; log.push({t: Math.round(t), f, m, s: i === marks.length - 1 ? 'won' : 'play'}); });
  return {log, st: 'won', took: Math.round(t)};
}

function mount(root, m, ctx) {
  const me = m.me, H = () => m.head, solo = m.local;
  let view = '', at = null, part = null, stop = [], alive = true;   // at: the puzzle on this screen
  const nameOf = s => (m.seats[s] ? m.seats[s].name : 'Somebody'), At = s => (s === me ? 'You' : nameOf(s)), btn = (label, fn, go) => el('button', {class: `btn${go ? ' go' : ''}`, type: 'button', onclick: fn}, label);
  const runOf = s => { const r = m.seats[s] && m.seats[s].run; return at && r && r.id === at.id && Array.isArray(r.log) ? r : null; }, runs = () => Object.keys(m.seats).sort().filter(s => runOf(s));
  const head = el('div', {class: 'mp-head'}), body = el('div', {class: 'mp-body'}), clock = el('b', {class: 'mp-clock'});
  root.append(head, body);
  const drawHead = () => head.replaceChildren(el('a', {class: 'mp-title', href: '#beat-my-daily'}, 'Beat My Daily'), view === 'play' ? clock : el('span'));
  function go(v) { stop.forEach(f => f()); stop = []; part = null; view = v; body.replaceChildren(); ctx.dress(v === 'pick' ? null : at.game); ({pick, ready, play})[v](); drawHead(); scrollTo(0, 0); }
  function follow() {
    if (H().pz && !at) { join(); return; }
    if (!view) { go('pick'); return; }
    if (part) part();
  }
  const ahead = () => H().pz && (!at || H().pz.id !== at.id), join = () => { at = H().pz; go(runOf(me) ? 'play' : 'ready'); };

  // ---------- choosing ----------
  function choose(game) {
    const used = H().used || [], count = mp.puzzles.count[game](), was = used.filter(x => x[0] === game).map(x => x[1]);
    let num = mp.rnd(count);
    for (let t = 0; t < 60 && was.includes(num) && was.length < count; t++) num = mp.rnd(count);
    at = {id: used.length + me + mp.rnd(1e6).toString(36), game, num, by: me};   // two people can pick at the same moment, so the id is their own
    cue('stamp');
    m.setHead({pz: at, used: [[game, num], ...used].slice(0, 60)});
    if (solo) m.putAs('b', {run: {id: at.id, t0: 0, ...ghost(game === 'thread-the-needle' ? 8 : 4)}});
    begin();
  }
  function begin() { m.put({run: {id: at.id, t0: Date.now(), log: [], st: '', took: 0}}); go('play'); }
  function pick() {
    body.append(el('p', {class: 'mp-lede'}, solo ? 'Pick a game. Corkboard has already played it, and you race its recording.' : 'Pick a game and play it. Then send it to somebody and see if they can beat you.'),
      el('div', {class: 'mp-games4'}, GAMES.map(g => { const b = el('button', {class: 'mp-block', type: 'button', 'data-game': g, onclick: () => choose(g)}, el('span', {class: 'sr'}, NAME[g])), t = document.createElement('template'); t.innerHTML = (document.querySelector(`#home [data-game="${g}"] .nm`) || {}).outerHTML || ''; b.append(t.content.firstElementChild ? t.content.firstElementChild : el('b', null, NAME[g])); return b; })));
    const note = el('p', {class: 'mp-note', hidden: true});
    body.append(note);
    part = () => { if (ahead() && !solo) { note.hidden = false; note.replaceChildren(`${nameOf(H().pz.by)} has picked ${NAME[H().pz.game]}. `, el('button', {class: 'mp-link', type: 'button', onclick: join}, 'Go to it')); } };
    part();
  }
  // ---------- about to race somebody's recording ----------
  function ready() {
    const st = mp.stage(body), row = el('div', {class: 'mp-row'}, btn('Start', begin, true)), lanes = el('ul', {class: 'mp-lanes'});
    st.spot.append(el('div', {class: 'mp-behind'}, el('div', {class: 'mp-shade', 'aria-hidden': 'true'}, Array.from({length: at.game === 'knot' ? 12 : at.game === 'thread-the-needle' ? 9 : 16}, () => el('i'))), row));
    st.after.append(lanes, el('p', null, 'The clock starts as soon as you see the words.'));
    part = () => {
      const done = runs().filter(s => over(runOf(s))), on = runs().filter(s => !over(runOf(s)));
      st.say.textContent = done.length ? `${list(done.map(nameOf))} ${done.length > 1 ? 'have' : 'has'} played this ${NAME[at.game]}. Your turn.` : on.length ? `${nameOf(on[0])} has started on this ${NAME[at.game]}. Jump in.` : `Ready for some ${NAME[at.game]}?`;
      lanes.replaceChildren(...done.map(s => el('li', null, mp.face(s, nameOf(s)), el('span', null, `${nameOf(s)}: ${say(runOf(s))}`))));
    };
    part();
  }

  // ---------- playing, with everybody else's progress alongside ----------
  function play() {
    const {id: pid, game, num} = at, r0 = runOf(me), p = mp.puzzles.get(game, num, H().seed || 1), steps = game === 'thread-the-needle' ? 8 : 4, seen = `mp-beat-${pid}`;
    let t0 = r0.t0;
    // The clock stops while the page is closed
    if (!over(r0)) { const away = Date.now() - (mp.keep.get(seen) || Date.now()); if (away > 3000) { t0 += away; m.put({run: {...r0, t0}}); } }
    const st = mp.stage(body), lanes = el('ul', {class: 'mp-lanes'}), board = el('div', {class: 'mp-real'});
    st.say.replaceWith(lanes);
    lanes.classList.add('mp-lede');
    st.spot.append(board);
    st.spot.parentNode.classList.add('mp-beating');
    const mine = () => runOf(me), now = () => (over(mine()) ? mine().took : Date.now() - t0);
    const desk = mp.desk(game, p, {log: r0.log, clock: () => Date.now() - t0, on: x => {
      const r = mine(), done = x.s !== 'play';
      m.put({run: {...r, log: [...r.log, x], ...(done ? {st: x.s, took: x.t} : {})}});
      draw();
    }});
    document.documentElement.classList.add('play');
    const G = site.games[game].mount(board, {daily: {number: 1, today: true, saveKey: `mp:${m.code}:${pid}`, boardHref: '#beat', load: () => desk.load(), guess: w => desk.guess(w), lede: () => '', note: () => note()}});
    board.addEventListener('click', e => { const a = e.target.closest('a[href="#beat"],a[href="#daily"]'); if (a) { e.preventDefault(); e.stopPropagation(); } }, true);
    stop.push(() => { G.destroy(); document.documentElement.classList.remove('play'); });
    const safe = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    // The line on the game's own result card
    function note() {
      const o = runs().filter(s => s !== me && over(runOf(s)));
      return o.length ? o.map(s => safe(`${nameOf(s)}: ${say(runOf(s))}.`)).join('<br>') : '';
    }
    const last = {};
    function lane(s) {
      const b4 = last[s], r = runOf(s), done = over(mine()), t = done ? Infinity : now(), x = s === me ? r.log[r.log.length - 1] || {f: 0, m: 0, s: 'play'} : upTo(r, t), end = x.s !== 'play';
      const what = end ? (x.s === 'won' ? mp.since(r.took) : 'out') : s !== me && !over(r) ? (m.here(s) ? 'playing now' : 'stopped') : '';
      last[s] = x;
      return el('li', {class: s === me ? 'mp-lane-me' : '', 'aria-label': `${At(s)}: ${x.f} of ${steps}, ${many(x.m, 'mistake')}${end ? (x.s === 'won' ? `, finished in ${mp.since(r.took)}` : ', out of guesses') : ''}`}, mp.face(s, nameOf(s)), el('span', null, At(s)), el('small', null, what),
        el('span', {class: 'mp-marks'}, el('span', {class: 'mp-blocks', 'aria-hidden': 'true'}, Array.from({length: steps}, (_, i) => el('i', {class: i < x.f ? (b4 && i >= b4.f ? 'on fresh' : 'on') : ''}))), el('span', {class: 'mp-slips', 'aria-hidden': 'true'}, Array.from({length: 4}, (_, i) => el('i', {class: i < x.m ? (b4 && i >= b4.m ? 'on fresh' : 'on') : ''})))));
    }
    let was = '';
    function draw() {
      if (view !== 'play') return;
      const ss = runs().sort((a, b) => (a === me ? -1 : b === me ? 1 : 0)), t = now(), done = over(mine());
      const id = JSON.stringify([done, ahead(), ss.map(s => { const r = runOf(s), x = s === me ? r.log.length : upTo(r, done ? Infinity : t); return [s, nameOf(s), x, r.st, m.here(s)]; })]);
      clock.textContent = mp.since(Math.max(0, t));
      if (id === was) return;
      was = id;
      lanes.replaceChildren(...ss.map(lane));
      if (done) finish();
    }
    function finish() {
      const ss = runs(), done = ss.filter(s => over(runOf(s))).sort((a, b) => order(runOf(a), runOf(b))), rest = done.filter(s => s !== me), place = done.indexOf(me), my = mine();
      const line = !rest.length ? (my.st === 'won' ? 'Solved. Now see who can beat that.' : 'It got you. See if anybody can do better.') : rest.length === 1 ? (order(my, runOf(rest[0])) === 0 ? `A dead heat with ${nameOf(rest[0])}` : place === 0 ? `You beat ${nameOf(rest[0])}` : `${nameOf(rest[0])} beat you`) : place === 0 ? 'You beat everybody' : `You came ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'][place]} of ${done.length}`;
      const all = ss.map(s => ({s, r: runOf(s)})).filter(x => x.r.log.length), far = Math.max(...all.map(x => (over(x.r) ? x.r.took : x.r.log[x.r.log.length - 1].t)), 1);
      st.after.replaceChildren();
      mp.add(st.after, el('p', {class: 'mp-big mp-verdict'}, line), rest.length ? el('ul', {class: 'mp-says'}, done.map(s => el('li', null, mp.face(s, nameOf(s)), el('span', null, `${At(s)}: ${say(runOf(s))}`)))) : null,
        all.length > 1 ? [el('h2', {class: 'mp-sub'}, 'How it went'), el('div', {class: 'mp-times', role: 'img', 'aria-label': 'When each group was found and each mistake was made'}, all.map(({s, r}) => el('div', null, mp.face(s, nameOf(s)), el('span', {class: 'mp-track'}, r.log.map((x, i) => el('i', {class: x.m > (i ? r.log[i - 1].m : 0) ? 'slip' : 'hit', '--at': `${(96 * x.t / far).toFixed(1)}%`})))))), el('p', {class: 'mp-small mp-legend'}, el('i', {class: 'hit'}), ` a ${PART[game]}`, el('i', {class: 'slip'}), ' a mistake')] : null,
        el('div', {class: 'mp-row'}, ahead() ? btn(`Play ${nameOf(H().pz.by)}’s ${NAME[H().pz.game]}`, join, true) : null, btn('Another puzzle', () => go('pick'), !ahead() && (solo || rest.length > 0))),
        solo ? null : [el('h2', {class: 'mp-sub'}, m.others().length ? 'Anybody else?' : 'Send it to a friend'), ctx.invite(m.others().length > 0)]);
    }
    part = draw;
    const tick = setInterval(() => { draw(); if (over(mine())) mp.keep.drop(seen); else mp.keep.set(seen, Date.now()); }, 250);
    stop.push(() => clearInterval(tick));
    draw();
  }

  const off = m.on(() => { if (alive) follow(); });
  follow();
  return {destroy() { alive = false; stop.forEach(f => f()); off(); }};
}

mp.modes.push({id: 'beat-my-daily', name: 'Beat My Daily', players: '2 to 8 players, any time', max: 8, bots: ['Corkboard'],
  say: 'Play a puzzle, then send it to a friend, who races your recording.',
  how: ['Play today’s puzzle in any of the four games. The page keeps a recording of when you found each group, every mistake and your time.',
    'Send it to a friend. While they play, your recording runs beside them.',
    'Fewest mistakes wins, and the faster one wins a tie. You can be online at the same time or days apart.',
    'These are stand-ins for the dailies, so the real ones stay a surprise.'],
  joins: host => `${host} wants to see if you can beat this one.`, mount});
})();

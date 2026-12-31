/* Beat My Daily. A standing game between friends on the site's own daily puzzles. Everybody plays the day's puzzles when it suits them,
   here or on the daily page, and whoever does best on one takes a point. The points start again every Monday.
   The site records how each daily was played (Corkboard.cloud.runs). Here that recording goes to your friends, and runs beside them
   while they play the same puzzle.
   head: from: the day this game began
   seat: runs {"2026-12-30/knot": {l: [[ms, how far, mistakes]], s: 'play', 'won' or 'lost'}}
   How everybody did comes from the database (match_dailies), so a puzzle played on the daily page counts as well.
   On your own it's one of the practice puzzles in desk.js, against a recording Corkboard has made up. */
(() => {
'use strict';
const mp = window.mp, {el, many, cue, list} = mp, site = window.Corkboard, cloud = site.cloud, D = cloud.dates;
const GAMES = ['red-herring', 'knot', 'thread-the-needle', 'running-stitch'], NAME = {'red-herring': 'Hoodwink', knot: 'Knot', 'thread-the-needle': 'Thread the Needle', 'running-stitch': 'Running Stitch'};
const SHORT = {...NAME, 'thread-the-needle': 'Thread', 'running-stitch': 'Stitch'};
const steps = game => (game === 'thread-the-needle' ? 8 : 4), secs = ms => Math.floor(ms / 1000);
const btn = (label, fn, go) => el('button', {class: `btn${go ? ' go' : ''}`, type: 'button', onclick: fn}, label);
/* How somebody did: {st: 'play', 'won' or 'lost', m: mistakes, f: how far they are, log: [{t, f, m}], took: ms}
   took is null when there's no recording of all of it, because they played it on another device. */
const over = r => !!r && r.st !== 'play';
const upTo = (r, t) => r.log.reduce((a, x) => (x.t <= t ? x : a), {t: 0, f: 0, m: 0});
// Fewest mistakes wins. If that's level the faster one does, to the second, as long as both were recorded.
const cost = r => (r.st === 'won' ? r.m : 9), beats = (a, b) => cost(a) < cost(b) || (cost(a) === cost(b) && cost(a) < 9 && a.took != null && b.took != null && secs(a.took) < secs(b.took));
const say = r => (r.st === 'won' ? `${r.m ? many(r.m, 'mistake') : 'no mistakes'}${r.took == null ? '' : ` in ${mp.since(r.took)}`}` : `ran out of guesses${r.took == null ? '' : ` after ${mp.since(r.took)}`}`);
const names = game => { const t = document.createElement('template'); t.innerHTML = (document.querySelector(`#home [data-game="${game}"] .nm`) || {}).outerHTML || ''; return t.content.firstElementChild || el('b', null, NAME[game]); };
const safe = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/* One puzzle on the site's own board, with everybody else's recording running beside it.
   o.game, o.daily    what the board needs from its server: {number, today, name, saveKey, load, guess, lede}
   o.seats(), o.run(seat), o.clock()   who is on the board, how they're doing, and my own time so far
   o.after(host)      fills the space beside the board once I've finished; called again whenever somebody else gets somewhere */
function race(body, me, o) {
  const st = mp.stage(body), lanes = el('ul', {class: 'mp-lanes mp-lede'}), board = el('div', {class: `mp-real${o.practice ? ' mp-practice' : ''}`}), clock = o.clockFace, last = {}, At = s => (s === me ? 'You' : o.nameOf(s));
  st.say.replaceWith(lanes);
  st.spot.append(board);
  st.spot.parentNode.classList.add('mp-beating');
  document.documentElement.classList.add('play');
  let was = '', alive = true;
  // The line on the game's own result card
  const note = () => o.seats().filter(s => s !== me && over(o.run(s))).map(s => safe(`${o.nameOf(s)}: ${say(o.run(s))}.`)).join('<br>');
  const G = site.games[o.game].mount(board, {daily: {...o.daily, boardHref: '#beat', note}});
  board.addEventListener('click', e => { if (e.target.closest('a[href="#beat"],a[href="#daily"]')) { e.preventDefault(); e.stopPropagation(); } }, true);
  function lane(s, t, done) {
    const r = o.run(s), n = steps(o.game), b4 = last[s], known = s === me || r.log.length > 0 || r.st === 'play', x = s === me ? r : done || !known ? r.log[r.log.length - 1] || r : upTo(r, t);
    const end = over(r) && (s === me || done || x === r.log[r.log.length - 1]), sees = known || done;
    const what = end ? (r.st === 'lost' ? 'out' : r.took != null ? mp.since(r.took) : '') : s === me ? '' : over(r) ? (known ? '' : 'has played it') : o.here(s) ? 'playing now' : 'has started it';
    if (sees) last[s] = {f: x.f, m: x.m};
    return el('li', {class: s === me ? 'mp-lane-me' : '', 'aria-label': `${At(s)}: ${sees ? `${end && r.st === 'won' ? 'solved' : `${x.f} of ${n}`}, ${many(x.m, 'mistake')}` : ''}${what ? ` ${what}` : ''}`}, mp.face(s, o.nameOf(s)), el('span', null, At(s)), el('small', null, what),
      sees ? el('span', {class: 'mp-marks'}, el('span', {class: 'mp-blocks', 'aria-hidden': 'true'}, Array.from({length: n}, (_, i) => { const on = i < (end && r.st === 'won' ? n : x.f); return el('i', {class: on ? (b4 && i >= b4.f ? 'on fresh' : 'on') : ''}); })),
        el('span', {class: 'mp-slips', 'aria-hidden': 'true'}, Array.from({length: 4}, (_, i) => el('i', {class: i < x.m ? (b4 && i >= b4.m ? 'on fresh' : 'on') : ''})))) : null);
  }
  function draw() {
    if (!alive || !o.run(me)) return;
    const mine = o.run(me), done = over(mine), t = o.clock(), ss = o.seats().filter(s => o.run(s)).sort((a, b) => (a === me ? -1 : b === me ? 1 : a < b ? -1 : 1));
    if (clock) { const ms = done ? mine.took : t; clock.textContent = ms == null ? '' : mp.since(Math.max(0, ms)); }
    const id = JSON.stringify([done, o.also ? o.also() : 0, ss.map(s => { const r = o.run(s); return [s, o.nameOf(s), s === me || done ? [r.f, r.m, r.took, r.log.length] : upTo(r, t), r.st, o.here(s)]; })]);
    if (id === was) return;
    was = id;
    lanes.replaceChildren(...ss.map(s => lane(s, t, done)));
    if (done) o.after(st.after);
  }
  const tick = setInterval(draw, 250);
  draw();
  return {draw, destroy() { alive = false; clearInterval(tick); G.destroy(); document.documentElement.classList.remove('play'); }};
}
// Who got where when, one line each
function timeline(all, nameOf) {
  const rec = all.filter(x => x.r.log.length), far = Math.max(...rec.map(x => (x.r.took != null ? x.r.took : x.r.log[x.r.log.length - 1].t)), 1);
  if (rec.length < 2) return null;
  return [el('h2', {class: 'mp-sub'}, 'How it went'), el('div', {class: 'mp-times', role: 'img', 'aria-label': 'When each group was found and each mistake was made'}, rec.map(({s, r}) => el('div', null, mp.face(s, nameOf(s)), el('span', {class: 'mp-track'}, r.log.map((x, i) => el('i', {class: x.m > (i ? r.log[i - 1].m : 0) ? 'slip' : 'hit', '--at': `${(96 * x.t / far).toFixed(1)}%`})))))),
    el('p', {class: 'mp-small mp-legend'}, el('i', {class: 'hit', 'aria-hidden': 'true'}), 'found something', el('i', {class: 'slip', 'aria-hidden': 'true'}), 'a mistake')];
}
// The grey tiles before the words are dealt, with the button to deal them
const covered = (game, start) => el('div', {class: 'mp-behind'}, el('div', {class: 'mp-shade', 'aria-hidden': 'true'}, Array.from({length: game === 'knot' ? 12 : game === 'thread-the-needle' ? 9 : 16}, () => el('i'))), el('div', {class: 'mp-row'}, btn('Start', start, true)));
const blocks = (press, line) => el('div', {class: 'mp-games4'}, GAMES.map(g => el('button', {class: 'mp-block', type: 'button', 'data-game': g, onclick: () => press(g)}, el('span', {class: 'sr'}, NAME[g]), names(g), line ? line(g) : null)));

// ---------- with friends ----------
function friends(root, m, ctx) {
  const me = m.me, clock = el('b', {class: 'mp-clock'}), head = el('div', {class: 'mp-head'}), body = el('div', {class: 'mp-body'});
  root.append(head, body);
  let view = '', at = null, part = null, stop = [], alive = true;
  let told = null, board = null;   // what the database last said about everybody, and what the server said about the puzzle I'm on
  let late = false;   // the table waits a moment for that, so it doesn't say nobody has played and then think again
  const nameOf = s => (m.seats[s] ? m.seats[s].name : 'Somebody'), At = s => (s === me ? 'You' : nameOf(s)), seats = () => Object.keys(m.seats).sort(), id = (day, game) => `${day}/${game}`;
  const today = () => D.today(), first = () => (/^\d{4}-\d\d-\d\d$/.test(m.head.from) && m.head.from <= today() ? m.head.from : today()), out = day => GAMES.filter(g => D.start(g) <= day);
  const weekday = day => new Date(day + 'T12:00:00').toLocaleDateString('en-GB', {weekday: 'long'});
  const its = day => (day === today() ? 'today’s' : day === D.shift(today(), -1) ? 'yesterday’s' : day > D.shift(today(), -7) ? `${weekday(day)}’s` : day === D.shift(today(), -7) ? `last ${weekday(day)}’s` : `the ${D.pretty(day)}`), puzzle = (day, game) => `${its(day)} ${NAME[game]}`;
  const Up = s => s[0].toUpperCase() + s.slice(1);
  const who = ss => (ss.length > 2 ? `${ss.length} people` : list(ss.map(nameOf))), have = ss => `${who(ss)} ${ss.length > 1 ? 'have' : 'has'}`;   // more than two names make a long sentence
  const level = ss => (ss.length > 2 ? `${ss.length} of you are level` : `${list([...ss].sort((a, b) => (b === me) - (a === me)).map(At))} are level`);
  function go(v, x) { stop.forEach(f => f()); stop = []; part = null; board = null; view = v; at = x || null; body.replaceChildren(); ctx.dress(at ? at.game : null); ({table, ready, play})[v](); drawHead(); scrollTo(0, 0); }
  function drawHead() { head.replaceChildren(el('a', {class: 'mp-title', href: '#beat-my-daily'}, 'Beat My Daily'), view === 'play' ? clock : el('p', {class: 'mp-score'}, el('span', {class: 'mp-date'}, D.pretty(today(), true)))); }

  // How somebody did on a daily: what the database says, and the time from their recording if it has all of it
  function result(s, day, game) {
    const k = id(day, game), r = ((m.seats[s] || {}).runs || {})[k], d = ((told || {})[k] || {})[s], log = r && Array.isArray(r.l) ? r.l.filter(Array.isArray).map(([t, f, x]) => ({t: +t || 0, f: +f || 0, m: +x || 0})) : [], end = log[log.length - 1];
    if (s === me && board && at && k === id(at.day, at.game)) {   // the puzzle on the screen
      const run = cloud.runs.get(game, day), l = run ? run.log.map(([t, f, x]) => ({t, f, m: x})) : [];
      return {st: board.status, m: board.mistakes, f: far(board), log: l, took: board.status !== 'play' && l.length && l[l.length - 1].f === far(board) ? run.ms : null};
    }
    if (!d && !r) return null;
    const x = d && !(r && d.st === 'play' && r.s !== 'play') ? d : {st: r.s, m: end ? end.m : 0};   // a recording can get here before the database has been asked again
    return {st: x.st, m: x.m, f: end ? end.f : 0, log, took: x.st !== 'play' && end && r.s === x.st && end.m === x.m ? end.t : null};
  }
  const far = s => (s.game === 'thread-the-needle' ? s.thread.length - 1 : s.solved.length);
  const done = (day, game) => seats().filter(s => over(result(s, day, game)));
  // Who takes the point: anybody who solved it and whom nobody beat. It takes two to make a game of it.
  function best(day, game) { const ss = done(day, game); return ss.length < 2 ? [] : ss.filter(s => result(s, day, game).st === 'won' && !ss.some(o => o !== s && beats(result(o, day, game), result(s, day, game)))); }
  const monday = day => { const n = (new Date(day + 'T12:00:00').getDay() + 6) % 7; return D.shift(day, -n); }, week = mon => [0, 1, 2, 3, 4, 5, 6].map(n => D.shift(mon, n));
  const points = mon => { const p = Object.fromEntries(seats().map(s => [s, 0])); week(mon).filter(d => d >= first() && d <= today()).forEach(d => out(d).forEach(g => best(d, g).forEach(s => { p[s]++; }))); return p; };

  // ---------- what the database knows ----------
  let asking = false, again = false, asked = 0;
  async function ask() {
    if (asking) { again = true; return; }
    asking = true;
    try { do { again = false; asked = Date.now(); const rows = await mp.ask('match_dailies', {p_code: m.code}), t = {}; rows.forEach(([d, g, s, x, n]) => { (t[id(d, g)] = t[id(d, g)] || {})[s] = {st: x, m: n}; }); told = t; } while (again && alive); if (alive && part) part(); } catch (e) { /* it asks again in a while */ } finally { asking = false; }
  }
  // My recordings since this game began, for the others to race
  function hand() {
    const runs = {...((m.mine || {}).runs || {})};
    let more = false;
    for (let d = today(), n = 0; n < 14 && d >= first(); d = D.shift(d, -1), n++) out(d).forEach(g => {
      const r = cloud.runs.get(g, d), k = id(d, g);
      if (!r || !r.log.length || (runs[k] && Array.isArray(runs[k].l) && runs[k].l.length >= r.log.length)) return;
      runs[k] = {l: r.log.map(x => x.slice(0, 3)), s: r.log[r.log.length - 1][3]};
      more = true;
    });
    if (!more) return;
    Object.keys(runs).sort().slice(0, -12).forEach(k => delete runs[k]);
    m.put({runs});
  }

  // ---------- the table: today's puzzles, the week so far and who is ahead ----------
  function table() {
    const st = mp.stage(body), state = {}, grid = blocks(g => open(today(), g), g => (state[g] = el('span', {class: 'mp-state'}))), wk = el('section', {class: 'mp-week'}), more = el('div', {class: 'mp-more'}), inv = el('section');
    st.spot.append(grid, more);
    st.after.append(wk, inv);
    st.spot.parentNode.classList.add('mp-daily');
    let was = '', wasInv = null;
    part = () => {
      if (!told && !late) return;
      const t = today(), all = JSON.stringify([t, seats().map(s => [s, nameOf(s)]), told, seats().map(s => Object.entries((m.seats[s] || {}).runs || {}).map(([k, r]) => [k, r.s, r.l.length]))]);
      if (all === was) return;
      was = all;
      const others = seats().filter(s => s !== me), left = out(t).filter(g => !over(result(me, t, g))), dare = left.find(g => done(t, g).length);
      st.say.textContent = !others.length ? 'Play today’s puzzles, then send this to your friends. They race the recording of how you did.' : dare ? `${have(done(t, dare))} played today’s ${NAME[dare]}. Can you beat ${done(t, dare).length > 1 ? 'them' : 'that'}?`
        : left.length === out(t).length ? 'Nobody’s played today’s puzzles yet. You could go first.' : left.length ? 'Carry on with today’s puzzles.' : 'You’ve played all of today’s. There are new ones at midnight.';
      GAMES.forEach(g => {
        const b = state[g].parentNode, mine = result(me, t, g), ss = done(t, g), top = best(t, g);
        b.hidden = !out(t).includes(g);
        b.classList.toggle('mp-played', over(mine));
        state[g].replaceChildren(el('span', {class: 'mp-faces'}, ss.map(s => mp.face(s, nameOf(s)))), el('span', null, mine && !over(mine) ? 'Carry on' : !mine ? (ss.length ? `${have(ss)} played` : 'Nobody’s played it yet')
          : ss.length < 2 ? `You: ${say(mine)}` : !top.length ? 'Nobody solved it' : top.length > 1 ? level(top) : top[0] === me ? 'You’re ahead' : `${nameOf(top[0])} is ahead`));
      });
      // puzzles from the last days that somebody else has played and I haven't
      const open_ = [];
      for (let d = D.shift(t, -1), n = 0; n < 7 && d >= first(); d = D.shift(d, -1), n++) out(d).forEach(g => { if (!over(result(me, d, g)) && done(d, g).length) open_.push([d, g]); });
      more.replaceChildren(...(open_.length ? [el('h2', {class: 'mp-sub'}, 'You can still play'), el('div', {class: 'mp-row'}, open_.slice(0, 6).map(([d, g]) => btn(Up(puzzle(d, g)), () => open(d, g))))] : []));
      wk.replaceChildren(...chart(monday(t)));
      if (wasInv !== others.length) {
        wasInv = others.length;
        inv.replaceChildren();
        if (seats().length < 8) mp.add(inv, el('h2', {class: 'mp-sub'}, others.length ? 'Anybody else?' : 'Get your friends in'), ctx.invite(others.length > 0));
        inv.append(mp.bell('a friend has played'));
      }
    };
    part();
  }
  // A square for every puzzle of the week, in the colour of whoever did best on it
  function chart(mon) {
    const t = today(), p = points(mon), ranks = seats().slice().sort((a, b) => p[b] - p[a] || (a < b ? -1 : 1)), old = D.shift(mon, -7), q = points(old), won = Math.max(...Object.values(q));
    const cell = (d, g) => {
      const ss = done(d, g), top = best(d, g), live = d >= first() && d <= t && out(d).includes(g), say_ = `${NAME[g]}, ${weekday(d)}: ${!live ? 'nothing yet' : top.length ? list(top.map(s => (s === me ? 'you' : nameOf(s)))) : ss.length ? `${list(ss.map(s => (s === me ? 'you' : nameOf(s))))} played it` : 'nobody has played it'}`;
      const c = `mp-sq${top.length ? ` mp-won mp-n${Math.min(3, top.length)}` : ss.length ? ' mp-one' : ''}${live ? '' : ' mp-off'}`, kids = top.length ? (top.length < 3 ? top.map(s => mp.face(s, nameOf(s))) : [el('b', null, String(top.length))]) : ss.slice(0, 1).map(s => mp.face(s, nameOf(s)));
      return live ? el('button', {class: c, type: 'button', 'aria-label': say_, onclick: () => open(d, g)}, kids) : el('span', {class: c, 'aria-label': say_, role: 'img'});
    };
    const days = week(mon);
    return [el('h2', {class: 'mp-sub'}, 'This week'),
      el('div', {class: 'mp-chart'}, el('i'), days.map(d => el('span', {class: d === t ? 'mp-now' : '', 'aria-hidden': 'true'}, weekday(d)[0])), GAMES.filter(g => D.start(g) <= days[6]).map(g => [el('b', {'data-game': g}, SHORT[g]), days.map(d => cell(d, g))])),
      el('ul', {class: 'mp-people mp-racers'}, ranks.map(s => el('li', null, mp.face(s, nameOf(s)), el('span', null, At(s)), el('b', {'aria-label': many(p[s], 'point')}, p[s])))),
      el('p', {class: 'mp-small'}, won > 0 ? `${list(seats().filter(s => q[s] === won).map(At))} won last week, with ${many(won, 'point')}.` : 'The best result on a puzzle gets a point, once two of you have played it. The points start again on Monday.')];
  }
  function open(day, game) { const mine = result(me, day, game), ss = done(day, game).filter(s => s !== me); cue('pick'); go(mine || !ss.length ? 'play' : 'ready', {day, game}); }

  // ---------- about to race somebody ----------
  function ready() {
    const {day, game} = at, st = mp.stage(body), lanes = el('ul', {class: 'mp-lanes'});
    st.spot.append(covered(game, () => go('play', {day, game})));
    st.after.append(lanes, el('p', null, `The clock starts as soon as you see the words.${day === today() ? ' This is the real daily, so it counts on the leaderboard too.' : ''}`), el('div', {class: 'mp-row'}, btn('Back to the table', () => go('table'))));
    part = () => {
      const ss = done(day, game);
      st.say.textContent = `${have(ss)} played ${puzzle(day, game)}. Your turn.`;
      lanes.replaceChildren(...ss.map(s => el('li', null, mp.face(s, nameOf(s)), el('span', null, `${nameOf(s)}: ${say(result(s, day, game))}`))));
    };
    part();
  }

  // ---------- playing it ----------
  function play() {
    const {day, game} = at, here = at, t0 = Date.now(), seen = s => { if (at !== here) return s; board = s; if (s && s.status !== 'play') ask(); hand(); if (part) part(); return s; };
    const r = race(body, me, {game, clockFace: clock, nameOf, here: s => m.here(s), seats, run: s => result(s, day, game), clock: () => { const run = cloud.runs.get(game, day); return run ? run.ms : Date.now() - t0; }, also: () => out(today()).filter(g => !over(result(me, today(), g))).join(),
      daily: {number: D.number(day, game), today: day === today(), saveKey: id(game, day).replace('/', ':'), load: () => cloud.daily.get(game, day).then(seen), guess: w => cloud.daily.guess(game, day, w).then(seen), lede: () => (day === today() ? '' : `This is ${puzzle(day, game)}.`)},
      after: host => finish(host, day, game)});
    stop.push(() => r.destroy());
    part = r.draw;
  }
  function finish(host, day, game) {
    const ss = done(day, game).sort((a, b) => (beats(result(a, day, game), result(b, day, game)) ? -1 : beats(result(b, day, game), result(a, day, game)) ? 1 : 0)), rest = ss.filter(s => s !== me), mine = result(me, day, game), top = best(day, game), x = rest[0] && result(rest[0], day, game);
    const line = !rest.length ? (mine.st === 'won' ? 'Solved. Now see who can beat that.' : 'It got you. See if anybody can do better.') : !top.length ? `${rest.length > 1 ? 'None of you' : `Neither you nor ${nameOf(rest[0])}`} solved it`
      : rest.length === 1 ? (top.length > 1 ? `You and ${nameOf(rest[0])} are level` : top[0] === me ? `You beat ${nameOf(rest[0])}` : `${nameOf(rest[0])} beat you`) : top.length === 1 ? (top[0] === me ? 'You beat everybody' : `${nameOf(top[0])} is ahead`) : level(top);
    const left = out(today()).filter(g => !over(result(me, today(), g))), next = left.find(g => done(today(), g).length) || left[0];   // one that a friend has played, if there is one
    host.replaceChildren();
    mp.add(host, el('p', {class: 'mp-big mp-verdict'}, line), rest.length ? el('ul', {class: 'mp-says'}, ss.map(s => el('li', null, mp.face(s, nameOf(s)), el('span', null, `${At(s)}: ${say(result(s, day, game))}`)))) : null,
      top.length ? el('p', {class: 'mp-small'}, top.length > 1 ? 'That’s a point each.' : `That’s a point for ${top[0] === me ? 'you' : nameOf(top[0])}.`) : null,
      timeline(ss.map(s => ({s, r: result(s, day, game)})), nameOf),
      el('div', {class: 'mp-row'}, next ? btn(`Play today’s ${NAME[next]}`, () => open(today(), next), true) : null, btn('Back to the table', () => go('table'), !next)),
      m.others().length ? null : [el('h2', {class: 'mp-sub'}, 'Send it to a friend'), ctx.invite()]);
  }

  const off = m.on(() => { if (!alive) return; if (Date.now() - asked > 700) ask(); else { clearTimeout(soon); soon = setTimeout(ask, 800); } if (part) part(); });
  let soon = 0, last = today();
  const beat = setInterval(() => { if (document.visibilityState === 'hidden') return; if (Date.now() - asked > 45000) { hand(); ask(); } if (last !== today()) { last = today(); drawHead(); if (part) part(); } }, 1000);
  const back = () => { if (document.visibilityState !== 'hidden') { hand(); ask(); } };   // perhaps they've been playing one on the daily page
  document.addEventListener('visibilitychange', back);
  hand();
  go('table');
  ask();
  setTimeout(() => { late = true; if (alive && part) part(); }, 2500);
  return {destroy() { alive = false; clearInterval(beat); clearTimeout(soon); document.removeEventListener('visibilitychange', back); stop.forEach(f => f()); off(); }};
}

// ---------- alone ----------
// A made-up run for Corkboard, about as good as a fair player
function ghost(n) {
  const log = [], miss = [0, 0, 1, 1, 1, 2, 2, 3][mp.rnd(8)], marks = mp.shuffle([...Array(n).fill('f'), ...Array(miss).fill('m')]);
  if (marks[marks.length - 1] === 'm') { const i = marks.lastIndexOf('f'); [marks[i], marks[marks.length - 1]] = ['m', 'f']; }
  let t = 6000 + mp.rnd(9000), f = 0, m = 0;
  marks.forEach(k => { t += (n > 4 ? 5000 : 13000) + mp.rnd(n > 4 ? 13000 : 32000) * (1 - .5 * f / n); if (k === 'f') f++; else m++; log.push({t: Math.round(t), f, m}); });
  return {log, st: 'won', took: Math.round(t)};
}
function alone(root, m, ctx) {
  const me = m.me, H = () => m.head, clock = el('b', {class: 'mp-clock'}), head = el('div', {class: 'mp-head'}), body = el('div', {class: 'mp-body'}), nameOf = s => (m.seats[s] ? m.seats[s].name : 'Corkboard');
  root.append(head, body);
  let view = '', stop = [], alive = true;
  const at = () => H().pz, run = s => { const r = m.seats[s] && m.seats[s].run; if (!r || !at() || r.id !== at().id) return null; const e = r.log[r.log.length - 1] || {f: 0, m: 0}; return {st: r.st || 'play', f: e.f, m: e.m, log: r.log, took: r.st ? r.took : null}; };
  function go(v) { stop.forEach(f => f()); stop = []; view = v; body.replaceChildren(); ctx.dress(v === 'pick' ? null : at().game); ({pick, play})[v](); head.replaceChildren(el('a', {class: 'mp-title', href: '#beat-my-daily'}, 'Beat My Daily'), view === 'play' ? clock : el('span')); scrollTo(0, 0); }
  function choose(game) {
    const used = H().used || [], count = mp.puzzles.count[game](), was = used.filter(x => x[0] === game).map(x => x[1]);
    let num = mp.rnd(count);
    for (let t = 0; t < 60 && was.includes(num) && was.length < count; t++) num = mp.rnd(count);
    const id = `${used.length}${mp.rnd(1e6).toString(36)}`;
    cue('stamp');
    m.setHead({pz: {id, game, num}, used: [[game, num], ...used].slice(0, 60)});
    m.putAs('b', {run: {id, t0: 0, ...ghost(steps(game))}});
    m.put({run: {id, t0: Date.now(), log: [], st: '', took: 0}});
    go('play');
  }
  function pick() { body.append(el('p', {class: 'mp-lede'}, 'Pick a game. You race a recording of Corkboard playing it. These are practice puzzles, so the real dailies stay a surprise.'), blocks(choose)); }
  function play() {
    const {id, game, num} = at(), seen = 'mp-beat-solo', p = mp.puzzles.get(game, num, H().seed || 1), r0 = m.mine.run;
    let t0 = r0.t0;
    if (!r0.st) { const was = mp.keep.get(seen), away = was && was.id === id ? Date.now() - was.t : 0; if (away > 3000) { t0 += away; m.put({run: {...r0, t0}}); } }   // the clock stops while the page is closed
    const desk = mp.desk(game, p, {log: r0.log, clock: () => Date.now() - t0, on: x => { const r = m.mine.run; m.put({run: {...r, log: [...r.log, x], ...(x.s !== 'play' ? {st: x.s, took: x.t} : {})}}); }});
    const r = race(body, me, {game, practice: true, clockFace: clock, nameOf, here: () => true, seats: () => [me, 'b'], run, clock: () => Date.now() - t0,
      daily: {number: 1, today: true, name: `Practice ${NAME[game]}`, saveKey: `mp:solo:${id}`, load: () => desk.load(), guess: w => desk.guess(w), lede: () => ''}, after: finish});
    const tick = setInterval(() => { if (m.mine.run.st) mp.keep.drop(seen); else mp.keep.set(seen, {id, t: Date.now()}); }, 500), off = m.on(() => { if (alive) r.draw(); });
    stop.push(() => { clearInterval(tick); off(); r.destroy(); });
  }
  function finish(host) {
    const a = run(me), b = run('b');
    host.replaceChildren();
    mp.add(host, el('p', {class: 'mp-big mp-verdict'}, beats(a, b) ? 'You beat Corkboard' : beats(b, a) ? 'Corkboard beat you' : 'A dead heat with Corkboard'), el('ul', {class: 'mp-says'}, [[me, a, 'You'], ['b', b, 'Corkboard']].sort((x, y) => (beats(y[1], x[1]) ? 1 : -1)).map(([s, r, n]) => el('li', null, mp.face(s, nameOf(s)), el('span', null, `${n}: ${say(r)}`)))),
      timeline([{s: me, r: a}, {s: 'b', r: b}], nameOf), el('div', {class: 'mp-row'}, btn('Another puzzle', () => go('pick'), true)));
  }
  go(at() && run(me) ? 'play' : 'pick');
  return {destroy() { alive = false; stop.forEach(f => f()); }};
}

mp.modes.push({id: 'beat-my-daily', name: 'Beat My Daily', players: '2 to 8 players, every day', max: 8, bots: ['Corkboard'], solo: 'Try it against Corkboard', friends: 'Play with friends', make: () => ({from: D.today()}),
  say: 'You and your friends play the day’s puzzles whenever you like, and race each other’s recordings.',
  how: ['Everybody plays the day’s puzzles when it suits them, here or on the daily page.',
    'The page records when you found each group and when you slipped up. That recording runs beside your friends while they play the same puzzle.',
    'Fewest mistakes takes the point. If it’s level, the faster one does.',
    'It goes on for as long as you keep playing. The points start again every Monday.'],
  gist(m) {
    const t = D.today(), mine = m.mine.runs || {}, did = (runs, g) => (runs || {})[`${t}/${g}`] && runs[`${t}/${g}`].s !== 'play', new_ = [];
    m.others().forEach(o => GAMES.forEach(g => { const r = cloud.runs.get(g, t); if (did(o.runs, g) && !did(mine, g) && !(r && r.log.length && r.log[r.log.length - 1][3] !== 'play')) new_.push(`${o.name} has played today’s ${NAME[g]}`); }));
    return new_.length ? {say: new_[new_.length - 1], turn: true} : {say: m.others().length ? `With ${list(m.others().map(o => o.name))}` : 'Nobody has joined yet'};
  },
  joins: host => `${host} wants to see if you can beat them at the day’s puzzles.`, mount: (root, m, ctx) => (m.local ? alone : friends)(root, m, ctx)});
})();

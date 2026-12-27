/* Corkboard pages: today's puzzles, the leaderboard and the account page.
   Each page registers on window.Corkboard.pages and mounts like a game: mount(root, opts) returns {destroy}. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {};
const pages = site.pages = site.pages || {};
const GAMES = ['red-herring', 'knot', 'thread-the-needle', 'running-stitch'];
const NAME = {'red-herring': 'Hoodwink', knot: 'Knot', 'thread-the-needle': 'Thread the Needle', 'running-stitch': 'Running Stitch'};
const UNIT = {'red-herring': 'case', knot: 'knot', 'thread-the-needle': 'thread', 'running-stitch': 'puzzle'};
const OF_THE_DAY = {'red-herring': 'Hoodwink of the day', knot: 'Knot of the day', 'thread-the-needle': 'Thread of the day', 'running-stitch': 'Running Stitch of the day'};
const LOST = {'red-herring': 'Got away', knot: 'Still tied', 'thread-the-needle': 'Snapped', 'running-stitch': 'Came apart'};
// The games with a daily out by the given day: the newer games' dailies began after the launch.
const dailyGames = day => GAMES.filter(g => cloud().dates.start(g) <= day);
const slug = id => (site.slug ? site.slug(id) : id);   // a game's name in links, from the router in index.html
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const cloud = () => site.cloud;
const mistakes = m => m ? `${m} mistake${m > 1 ? 's' : ''}` : 'Perfect';
const solves = n => `${n} solved`;
const mistakesLower = m => m ? mistakes(m) : 'no mistakes';
const mondayOf = (day, shift) => shift(day, -((new Date(day + 'T12:00:00').getDay() + 6) % 7));
const ordinal = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const signedIn = () => { const c = cloud(); return !!(c && c.state.user && !c.state.user.guest); };

function frame(title, body, extra = '') {
  return `<div class="pg${extra}"><div class="pg-wrap"><h1 class="pg-title">${title}</h1>${body}</div></div>`;
}
function offline(root) {
  root.innerHTML = frame('Daily', `<div class="pg-card"><p>The daily puzzles and leaderboards are on the website.</p><p><a class="btn go" href="https://corkboard.games/#daily">Open Corkboard online</a></p></div>`);
  return {destroy() { root.innerHTML = ''; }};
}

// Status words for a daily puzzle row from daily_days.
function statusText(game, x) {
  if (!x || x.status === 'new') return 'Not played yet';
  if (x.status === 'play') return 'In progress';
  if (x.status === 'won') return x.mistakes ? `Solved with ${mistakes(x.mistakes)}` : 'Solved without a mistake';
  return LOST[game];
}

// The red strings between today's pins, one between each pair of tickets side by side: a short rope that hangs between
// them and swings when the pointer brushes it. Returns a cleanup function. With reduced motion, or on a narrow screen
// where the tickets stack, they just hang still.
let strungBefore = false;
function rope(el) {
  const svg = el.querySelector('.t-string'), paths = svg ? [...svg.querySelectorAll('path')] : [];
  const tacks = [...el.querySelectorAll('.ticket .tack')];
  const firstTime = !strungBefore && !matchMedia('(prefers-reduced-motion: reduce)').matches && !!(site.feel && site.feel.live());
  strungBefore = true;
  const stops = paths.map((path, k) => tacks[2 * k + 1] ? strand(el, svg, path, tacks[2 * k], tacks[2 * k + 1], firstTime) : null).filter(Boolean);
  return () => stops.forEach(stop => stop());
}
function strand(el, svg, path, tackA, tackB, firstTime) {
  const tacks = [tackA, tackB];
  if (!path) return () => {};
  const N = 12, P = [], O = [], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let A = null, B = null, rest = 0, raf = 0, still = 0, alive = true, ptr = null, box = null;
  function anchors() {
    box = el.getBoundingClientRect();
    const c = t => { const r = t.getBoundingClientRect(); return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top]; };
    return [c(tacks[0]), c(tacks[1])];
  }
  function draw() {
    let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
    for (let i = 1; i < N; i++) d += `Q${P[i][0].toFixed(1)} ${P[i][1].toFixed(1)} ${((P[i][0] + P[i + 1][0]) / 2).toFixed(1)} ${((P[i][1] + P[i + 1][1]) / 2).toFixed(1)}`;
    path.setAttribute('d', d + `L${P[N][0].toFixed(1)} ${P[N][1].toFixed(1)}`);
  }
  function step() {
    let moved = 0;
    for (let i = 1; i < N; i++) {
      const vx = (P[i][0] - O[i][0]) * .975, vy = (P[i][1] - O[i][1]) * .975;
      O[i] = P[i].slice();
      P[i][0] += vx;
      P[i][1] += vy + .03;   // gravity
      moved += Math.abs(vx) + Math.abs(vy);
    }
    if (ptr && ptr.fresh) {   // the pointer brushes the string along the way it is moving
      for (let i = 1; i < N; i++) {
        const dx = P[i][0] - ptr.x, dy = P[i][1] - ptr.y, dist = Math.hypot(dx, dy);
        if (dist < 34) { const k = (1 - dist / 34) * .35; P[i][0] += ptr.vx * k; P[i][1] += ptr.vy * k; moved += 1; }
      }
      ptr.fresh = false;
    }
    for (let it = 0; it < 24; it++) {
      P[0] = A.slice(); P[N] = B.slice();
      for (let i = 0; i < N; i++) {
        const a = P[i], b = P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, f = (len - rest) / len / 2;
        if (i > 0) { a[0] += dx * f; a[1] += dy * f; }
        if (i + 1 < N) { b[0] -= dx * f; b[1] -= dy * f; }
      }
    }
    return moved;
  }
  function loop() {
    raf = 0;
    if (!alive) return;
    const moved = step();
    draw();
    still = moved < .03 ? still + 1 : 0;
    if (still < 30) raf = requestAnimationFrame(loop);
  }
  const wake = () => { if (!raf && alive && !calm) { still = 0; raf = requestAnimationFrame(loop); } };
  function setup(settle) {
    [A, B] = anchors();
    const span = Math.hypot(B[0] - A[0], B[1] - A[1]);
    svg.setAttribute('viewBox', `0 0 ${Math.max(1, el.clientWidth)} ${Math.max(1, el.clientHeight)}`);
    if (!(span > 0)) { path.removeAttribute('d'); return; }
    rest = span / N;   // pulled taut; gravity still bows it a little between the pins
    for (let i = 0; i <= N; i++) { const t = i / N; P[i] = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; O[i] = P[i].slice(); }
    if (settle) for (let k = 0; k < 500; k++) step();
    draw();
  }
  setup(!firstTime);
  if (firstTime) {   // on the first visit the string appears once both pins are in, then drops into place
    path.style.opacity = '0';
    setTimeout(() => { if (!alive) return; path.animate([{opacity: 0}, {opacity: 1}], {duration: 200}); path.style.opacity = ''; wake(); }, 700);
  }
  const onMove = e => {
    if (!box || calm) return;
    box = el.getBoundingClientRect();   // measured afresh: the page can shift without a scroll or a resize
    const x = e.clientX - box.left, y = e.clientY - box.top;
    const near = x > Math.min(A[0], B[0]) - 40 && x < Math.max(A[0], B[0]) + 40 && y > Math.min(A[1], B[1]) - 40 && y < Math.max(A[1], B[1]) + 60;
    const last = ptr;
    ptr = {x, y, vx: last ? Math.max(-24, Math.min(24, x - last.x)) : 0, vy: last ? Math.max(-24, Math.min(24, y - last.y)) : 0, fresh: !!last && near};
    if (near) wake();
  };
  const onScroll = () => { box = el.getBoundingClientRect(); };
  const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = 0; setup(true); });
  ro.observe(el);
  addEventListener('pointermove', onMove, {passive: true});
  addEventListener('scroll', onScroll, {passive: true});
  return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('pointermove', onMove); removeEventListener('scroll', onScroll); };
}

// Today's puzzles as tickets, used on the home page and the Daily page. Returns a cleanup function.
// The first time they appear they are pinned up one after the other; later updates only change their words.
let pinnedBefore = false;
pages.tickets = function (el) {
  const c = cloud();
  if (!c) { el.hidden = true; return () => {}; }
  const {today, number, pretty, untilTomorrow, launch} = c.dates;
  let alive = true, timer = 0, unrope = () => {}, roped = false;
  const label = (game, st) => st && (st.status === 'won' || st.status === 'lost') ? 'See your result' : st && st.status === 'play' ? `Finish today’s ${UNIT[game]}` : `Play today’s ${UNIT[game]}`;
  const when = day => `${pretty(day, true)}. New puzzles in ${untilTomorrow()}.`;
  function pinUp() {
    const F = site.feel, M = window.Motion;
    if (pinnedBefore || !F || !F.live() || !M) { pinnedBefore = true; return; }
    pinnedBefore = true;
    el.querySelectorAll('.ticket').forEach((t, k) => {
      M.animate(t, {transform: [`translateY(22px) rotate(${k ? 2 : -2}deg)`, 'none'], opacity: [0, 1]}, {type: M.spring, bounce: .3, duration: .7, delay: .08 + k * .1})
        .then(() => { t.style.removeProperty('transform'); t.style.removeProperty('opacity'); }, () => {});
      const tack = t.querySelector('.tack');
      if (tack) M.animate(tack, {transform: ['translateY(-16px) scale(1.6)', 'none'], opacity: [0, 1]}, {type: M.spring, bounce: .5, duration: .5, delay: .38 + k * .1})
        .then(() => { tack.style.removeProperty('transform'); tack.style.removeProperty('opacity'); }, () => {});
    });
  }
  function draw(status) {
    const day = today(), n = number(day);
    if (n < 1) {
      unrope();
      unrope = () => {};
      roped = false;
      el.innerHTML = `<p class="t-wait">The first daily puzzles come out on ${esc(pretty(launch, true))}.</p>`;
      return;
    }
    if (el.querySelector('.ticket')) {   // already pinned up: just bring the words up to date
      dailyGames(day).forEach(game => {
        const t = el.querySelector(`.t-${game}`), st = status && status[game];
        if (!t) return;
        const line = t.querySelector('.t-st');
        line.className = `t-st ${st ? st.status : 'new'}`;
        line.textContent = statusText(game, st);
        t.querySelector('.t-go').textContent = label(game, st);
      });
      const w = el.querySelector('[data-when]');
      if (w) w.textContent = when(day);
      // Tickets left on the page by an earlier start (coming back to the home page, or the page redrawing)
      // keep their words but lost their string's motion when that start was stopped, so give them it back.
      if (!roped) { unrope = rope(el); roped = true; }
      return;
    }
    const live = dailyGames(day);
    el.innerHTML = live.map(game => {
      const st = status && status[game];
      return `<a class="ticket t-${game}" href="#${slug(game)}-daily">
        <i class="tack" aria-hidden="true"></i>
        <span class="t-info"><span class="t-game">${OF_THE_DAY[game]}</span>
        <span class="t-st ${st ? st.status : 'new'}">${esc(statusText(game, st))}</span></span>
        <span class="t-go">${label(game, st)}</span>
      </a>`;
    }).join('') + `<svg class="t-string" aria-hidden="true">${'<path/>'.repeat(Math.floor(live.length / 2))}</svg>
      <p class="t-when"><span data-when>${esc(when(day))}</span> <a href="#leaderboard">Leaderboard</a></p>`;
    pinUp();
    unrope();
    unrope = rope(el);
    roped = true;
  }
  async function refresh() {
    draw(null);
    if (!(c.state.user || c.hasStoredSession())) return;
    try {
      await c.load();
      if (!c.state.user) return;
      const day = today(), out = {};
      await Promise.all(dailyGames(day).map(async game => { out[game] = (await c.daily.days(game)).find(x => x.day === day) || null; }));
      if (alive) draw(out);
    } catch (e) {}
  }
  refresh();
  let lastDay = today();
  timer = setInterval(() => {
    if (today() !== lastDay) { lastDay = today(); refresh(); return; }
    const w = el.querySelector('[data-when]');
    if (w) w.textContent = when(lastDay);
  }, 30000);
  return () => { alive = false; clearInterval(timer); unrope(); };
};

// The lede over a daily board, and the note in its result.
pages.lede = (game, day, s) => {
  const {today, pretty} = cloud().dates;
  if (!s.ranked) return `This ${UNIT[game]} is from ${pretty(day, true)}. If you play it now, it won’t count on the leaderboard.`;
  // Today's puzzle has no lede: the chip above the board already names it.
  if (day === today()) return '';
  return `This ${UNIT[game]} is from ${pretty(day, true)}.`;
};
let placeAsked = 0;
pages.note = (game, day, s) => {
  const c = cloud(), href = `#leaderboard-${slug(game)}-${day}`;
  if (s && s.flag === 'too_fast') return 'That was quicker than anyone could read the cards, so it isn’t on the leaderboard.';
  if (s && s.flag === 'removed') return 'This result has been taken off the leaderboard.';
  if (s && !s.ranked) return 'You played this after its day, so it isn’t on the leaderboard.';
  if (c.state.user && c.state.user.guest) return `You played as a guest, so your result isn’t on the leaderboard. <a href="#account">Sign in</a> and it will be.`;
  if (!c.state.name) return `<a href="${href}">See the leaderboard</a>`;
  if (s && s.status === 'lost') return `Only people who solve it go on <a href="${href}">the leaderboard</a>.`;
  // Your place and streak come from the server a moment after the card opens, and replace this line.
  const id = `place-${++placeAsked}`;
  Promise.all([c.daily.board(game, day), s && s.status === 'won' ? c.daily.stats().catch(() => null) : null]).then(([d, st]) => {
    const line = document.getElementById(id), run = st && st[game] ? st[game].streak : 0;
    const said = [];
    if (d && d.me) said.push(d.solved > 1 ? `You’re ${ordinal(d.me.place)} of the ${d.solved} people who’ve solved it so far.` : 'You’re the first to solve it.');
    if (run > 1) said.push(`That’s ${run} days in a row.`);
    if (!line || !said.length) return;
    line.innerHTML = `${said.join(' ')} <a href="${href}">See the leaderboard</a>`;
  }).catch(() => {});
  return `<span id="${id}">You’re on <a href="${href}">the leaderboard</a> as ${esc(c.state.name)}.</span>`;
};

// Daily page -----------------------------------------------------------------------------------
pages.daily = {
  mount(root) {
    const c = cloud();
    if (!c) return offline(root);
    const {today, number, dayOf, pretty} = c.dates;
    root.innerHTML = frame('Daily', `
      <p class="pg-lede">Every day at midnight there’s a new puzzle for each game. If you finish one on the day it comes out, your result goes on the leaderboard, ranked by how few mistakes you made.</p>
      <div class="tickets" data-ref="tickets"></div>
      <section class="pg-card" aria-labelledby="pastT">
        <h2 id="pastT">Earlier puzzles</h2>
        <p class="pg-small">You can still play these, but only puzzles finished on their own day count on the leaderboard.</p>
        <div data-ref="past"></div>
      </section>
      <p class="pg-small pg-center" data-ref="who"></p>`);
    const ref = n => root.querySelector(`[data-ref="${n}"]`);
    const stop = pages.tickets(ref('tickets'));
    let alive = true;
    function past(status) {
      const live = dailyGames(today());
      if (!live.length) { ref('past').innerHTML = '<p>None yet.</p>'; return; }
      ref('past').innerHTML = live.map(game => {
        let cells = '';
        for (let k = number(today(), game); k >= 1; k--) {
          const day = dayOf(k, game), x = status && status[game] ? status[game].find(r => r.day === day) : null;
          const st = x ? x.status : 'new', mark = {won: '✓', lost: '✗', play: '•', new: ''}[st] || '';
          cells += `<a class="pd ${st}" href="#${slug(game)}-daily-${day}" aria-label="${NAME[game]} daily No. ${k}, ${esc(pretty(day))}, ${esc(statusText(game, x))}"><span>${k}</span><small aria-hidden="true">${mark}</small></a>`;
        }
        return `<h3>${NAME[game]}</h3><div class="pds">${cells}</div>`;
      }).join('');
    }
    function who() {
      const s = c.state;
      ref('who').innerHTML = !s.user ? 'You can play without an account. <a href="#account">Sign in</a> if you want your name on the leaderboard.'
        : s.user.guest ? 'You’re playing as a guest. <a href="#account">Sign in</a> if you want your name on the leaderboard.'
        : s.name ? `Playing as ${esc(s.name)}. <a href="#account">Your account</a>` : '';
    }
    past(null);
    who();
    const off = c.on(who);
    (async () => {
      if (!(c.state.user || c.hasStoredSession())) return;
      try {
        await c.load();
        if (!c.state.user) return;
        const out = {};
        await Promise.all(dailyGames(today()).map(async game => { out[game] = await c.daily.days(game); }));
        if (alive) past(out);
      } catch (e) {}
    })();
    return {destroy() { alive = false; stop(); off(); root.innerHTML = ''; }};
  }
};

// Leaderboard ----------------------------------------------------------------------------------
pages.leaderboard = {
  mount(root, opts = {}) {
    const c = cloud();
    if (!c) return offline(root);
    const {today, number, shift, pretty} = c.dates;
    const live = dailyGames(today());   // only games whose dailies have started get a tab
    const game = live.includes(opts.game) ? opts.game : 'red-herring';
    const first = c.dates.start(game);   // the game's daily No. 1
    let day = opts.day && opts.day >= first && opts.day <= shift(today(), 1) ? opts.day : today();
    if (day < first) day = first;
    root.innerHTML = frame('Leaderboard', `
      <nav class="lb-tabs" aria-label="Game">${live.map(g => `<a href="#leaderboard-${slug(g)}${opts.day ? '-' + day : ''}" ${g === game ? 'aria-current="page"' : ''}>${NAME[g]}</a>`).join('')}</nav>
      <section class="pg-card" aria-labelledby="lbDayT">
        <div class="lb-day">
          <a class="lb-step" data-ref="prev" aria-label="Day before">‹</a>
          <h2 id="lbDayT" data-ref="dayT"></h2>
          <a class="lb-step" data-ref="next" aria-label="Day after">›</a>
        </div>
        <div data-ref="day"><p class="pg-small">Loading…</p></div>
      </section>
      <section class="pg-card" aria-labelledby="lbWeekT">
        <h2 id="lbWeekT" data-ref="weekT"></h2>
        <div data-ref="week"><p class="pg-small">Loading…</p></div>
      </section>
      <section class="pg-card" aria-labelledby="lbAllT">
        <h2 id="lbAllT">All time</h2>
        <div data-ref="all"><p class="pg-small">Loading…</p></div>
      </section>
      <p class="pg-small pg-center">Each day, the fewer mistakes you make, the higher you rank, and people with the same number share a place. Each week runs from Monday to Sunday and ranks the most dailies solved first, then the fewest mistakes. Only puzzles finished on their own day count. All time puts perfect solves first, then total solves.</p>`);
    const ref = n => root.querySelector(`[data-ref="${n}"]`);
    let alive = true;
    ref('dayT').textContent = `Daily No.\u00a0${number(day, game)}, ${pretty(day).replace(' ', '\u00a0')}`;
    const mon = mondayOf(day, shift), thisWeek = mon === mondayOf(today(), shift);
    ref('weekT').textContent = thisWeek ? 'This week' : `Week of ${pretty(mon).replace(' ', '\u00a0')}`;
    const step = (el, d, ok) => {
      if (ok) el.href = `#leaderboard-${slug(game)}-${d}`;
      else { el.removeAttribute('href'); el.setAttribute('aria-disabled', 'true'); }
    };
    step(ref('prev'), shift(day, -1), day > first);
    step(ref('next'), shift(day, 1), day < today());
    const meName = () => c.state.name;
    function rows(list, cell) {
      return `<ol class="lb-list">${list.map(r => `<li class="${r.name === meName() ? 'me' : ''}"><span class="lb-place">${r.place}</span><span class="lb-name">${esc(r.name)}</span>${cell(r)}</li>`).join('')}</ol>`;
    }
    async function draw() {
      if (c.hasStoredSession()) { try { await c.load(); } catch (e) {} }
      const [d, w, a] = await Promise.all([c.daily.board(game, day).catch(e => ({error: e.message})),
        c.daily.week(game, day).catch(e => ({error: e.message})), c.daily.allTime(game).catch(e => ({error: e.message}))]);
      if (!alive) return;
      if (w.error) ref('week').innerHTML = `<p>${esc(w.error)}</p>`;
      else {
        const me = w.me ? `<p class="lb-me">You’re ${ordinal(w.me.place)} ${thisWeek ? 'this week' : 'that week'}, with ${solves(w.me.solved)} and ${mistakesLower(w.me.mistakes).toLowerCase()}.</p>` : '';
        ref('week').innerHTML = me + (w.top.length ? rows(w.top, r => `<span class="lb-score">${solves(r.solved)}, ${mistakesLower(r.mistakes).toLowerCase()}</span>`)
          : `<p>${thisWeek ? 'No one has solved a daily this week yet.' : 'No one solved a daily that week.'}</p>`);
      }
      if (d.error) ref('day').innerHTML = `<p>${esc(d.error)}</p>`;
      else {
        const playLink = day === today() ? ` <a href="#${slug(game)}-daily">Play today’s ${UNIT[game]}</a>` : '';
        const me = d.me ? `<p class="lb-me">You placed ${ordinal(d.me.place)}${d.me.mistakes ? ` with ${mistakes(d.me.mistakes).toLowerCase()}` : ', without a mistake'}.</p>`
          : c.state.user && c.state.user.guest ? '<p class="lb-me">Guest results aren’t listed. <a href="#account">Sign in</a> to put your name here.</p>' : '';
        ref('day').innerHTML = `<p class="lb-sum">${d.players} finished, ${d.solved} solved</p>${me}` +
          (d.top.length ? rows(d.top, r => `<span class="lb-score">${mistakes(r.mistakes)}</span>`) : `<p>No one has solved this one yet.${playLink}</p>`);
      }
      if (a.error) ref('all').innerHTML = `<p>${esc(a.error)}</p>`;
      else {
        ref('all').innerHTML = (a.me ? `<p class="lb-me">You’re ${ordinal(a.me.place)} of ${a.players}.</p>` : '') +
          (a.top.length ? rows(a.top, r => `<span class="lb-score">${r.solved} solved, ${r.perfect} perfect</span>`) : '<p>No solves yet.</p>');
      }
    }
    draw();
    return {destroy() { alive = false; root.innerHTML = ''; }};
  }
};

// Account --------------------------------------------------------------------------------------
pages.account = {
  mount(root) {
    const c = cloud();
    if (!c) return offline(root);
    root.innerHTML = frame('Account', '<div class="pg-stack" data-ref="body"><div class="pg-card"><p>Loading…</p></div></div>', ' pg-narrow');
    const body = root.querySelector('[data-ref="body"]');
    let alive = true, sent = null, flash = null, busy = false;
    function takeCallback() {   // just back from a sign-in link
      const cb = c.state.callback;
      if (!cb) return;
      c.state.callback = null;
      if (cb.error) flash = {bad: true, text: /expired|invalid/i.test(cb.error + cb.code) ? 'That sign-in link has expired or was already used. Send yourself a new one.' : cb.error};
      else if (c.state.user && !c.state.user.guest) flash = {text: 'You’re signed in.'};
    }
    const signInForm = guest => `
      <form class="pg-form" data-form="email">
        <label for="acEmail">Email</label>
        <div class="pg-row"><input id="acEmail" name="email" type="email" autocomplete="email" required placeholder="you@example.com"><button class="btn go" type="submit">${guest ? 'Add my email' : 'Email me a link'}</button></div>
        <p class="pg-err" data-ref="err" role="alert" hidden></p>
      </form>
      ${c.CONFIG.google ? `<p class="pg-or">or</p><button class="btn pg-google" type="button" data-act="google">Continue with Google</button>` : ''}`;
    const confirmDialog = guest => `
        <dialog class="pg-dialog" data-ref="confirm" aria-labelledby="acDelT">
          <h2 id="acDelT">${guest ? 'Delete your guest data?' : 'Delete your account?'}</h2>
          <p>${guest ? 'Your daily results as a guest will be gone for good, and you’ll start again as a new guest.' : 'Your name, daily results and saved progress will be gone for good.'} This can’t be undone.</p>
          <div class="pg-actions"><button class="btn danger" type="button" data-act="really">Delete it</button><button class="btn" type="button" data-act="keep">${guest ? 'Keep it' : 'Keep my account'}</button></div>
        </dialog>`;
    function draw() {
      if (!alive) return;
      const s = c.state, f = flash ? `<p class="pg-flash${flash.bad ? ' bad' : ''}" role="status">${esc(flash.text)}</p>` : '';
      if (!s.ready) { body.innerHTML = '<div class="pg-card"><p>Loading…</p></div>'; return; }
      if (sent) {
        body.innerHTML = `<div class="pg-card"><h2>Check your email</h2>
          <p>We sent a link to <b>${esc(sent.email)}</b>. Open it to ${sent.kept ? 'confirm your email. Your guest results come with you.' : 'sign in.'}</p>
          <p class="pg-small">It can take a minute to arrive, so check your spam folder too. The link only works once.</p>
          <p><button class="pg-link" type="button" data-act="again">Use a different email</button></p></div>`;
        return;
      }
      if (!s.user) {
        body.innerHTML = `${f}<div class="pg-card"><h2>Sign in</h2>
          <p>Sign in to keep your progress on all your devices and get your name on the leaderboards. We’ll email you a link, so there’s no password to remember.</p>
          ${signInForm(false)}</div>
          <p class="pg-small pg-center">You don’t need an account to play. Without one, you play the dailies as a guest and your progress stays in this browser. <a href="privacy.html">How we use your data</a></p>`;
        return;
      }
      if (s.user.guest) {
        body.innerHTML = `${f}<div class="pg-card"><h2>You’re playing as a guest</h2>
          <p>Your daily results are only saved in this browser, and they don’t go on the leaderboard. Add your email and they’ll move to your account, so you can play on any device and see your name on the leaderboard.</p>
          ${signInForm(true)}</div>
        <p class="pg-small pg-links"><button class="pg-link" type="button" data-act="data">Download guest data</button><button class="pg-link" type="button" data-act="delete">Delete guest data</button><a href="privacy.html">Privacy</a></p>
        ${confirmDialog(true)}`;
        return;
      }
      body.innerHTML = `${f}<div class="pg-card"><h2>Your account</h2>
          <p>Signed in as <b>${esc(s.user.email)}</b>. Your practice progress is saved to your account.</p>
          <form class="pg-form" data-form="name">
            <label for="acName">Your name on the leaderboard</label>
            <div class="pg-row"><input id="acName" name="name" maxlength="24" autocomplete="nickname" value="${esc(s.name || '')}" required><button class="btn" type="submit">Save</button></div>
            <p class="pg-hint">3 to 24 letters or numbers. Spaces, dots, dashes and underscores are fine.</p>
            <p class="pg-err" data-ref="err" role="alert" hidden></p>
          </form>
          <div class="pg-actions"><button class="btn" type="button" data-act="data">Download my data</button><button class="btn" type="button" data-act="out">Sign out</button></div>
          <p class="pg-small" style="margin-top:14px"><a href="privacy.html">How we use your data</a></p>
        </div>
        <div class="pg-card" data-ref="stats"><h2>Your stats</h2><p class="pg-small">Loading…</p></div>
        <div class="pg-card pg-danger"><h2>Delete account</h2>
          <p>This removes your name, your daily results and your saved progress from Corkboard. Progress in this browser stays.</p>
          <button class="btn" type="button" data-act="delete">Delete my account</button>
        </div>
        ${confirmDialog(false)}`;
      fillStats();
    }
    // Stats for a signed-in player, asked for once per visit to the page.
    let stats = null, statsAsked = false;
    function statsCard(s) {
      const game = g => {
        const t = s[g], most = Math.max(1, ...t.by_mistakes, t.lost);
        const bar = (label, n, k) => `<li><span>${label}</span><span class="st-bar st-${k}" style="--w:${(n / most).toFixed(3)}">${n}</span></li>`;
        return `<section class="st-game" aria-label="${NAME[g]}"><h3>${NAME[g]}</h3>
          <dl class="st-nums">
            <div><dt>Played</dt><dd>${t.played}</dd></div>
            <div><dt>Solved</dt><dd>${t.played ? Math.round(100 * t.solved / t.played) : 0}%</dd></div>
            <div><dt>Streak</dt><dd>${t.streak}</dd></div>
            <div><dt>Best streak</dt><dd>${t.best}</dd></div>
          </dl>
          ${t.played ? `<ul class="st-bars">${bar('Perfect', t.by_mistakes[0], 0)}${bar('1 mistake', t.by_mistakes[1], 1)}${bar('2 mistakes', t.by_mistakes[2], 2)}${bar('3 mistakes', t.by_mistakes[3], 3)}${bar('Not solved', t.lost, 'x')}</ul>`
                      : `<p class="pg-small">No ${UNIT[g]}s finished yet.</p>`}
        </section>`;
      };
      const shown = dailyGames(cloud().dates.today()).filter(g => s[g]);
      return '<h2>Your stats</h2>' + (shown.some(g => s[g].played)
        ? `<div class="st-games">${shown.map(game).join('')}</div><p class="pg-small">These count the dailies you finished on their own day. A streak is the days in a row you solved, and it keeps going until you miss one.</p>`
        : '<p>Your stats start with your first daily puzzle.</p>');
    }
    function fillStats() {
      const el = body.querySelector('[data-ref="stats"]');
      if (!el) return;
      if (stats) { el.innerHTML = statsCard(stats); return; }
      if (statsAsked) return;
      statsAsked = true;
      c.daily.stats().then(s => { stats = s; if (alive) fillStats(); })
        .catch(x => { const e = body.querySelector('[data-ref="stats"]'); if (e) e.innerHTML = `<h2>Your stats</h2><p>${esc(x.message)}</p>`; });
    }
    const err = (msg) => { const e = body.querySelector('[data-ref="err"]'); if (e) { e.textContent = msg; e.hidden = !msg; } };
    async function lock(btn, fn) {
      if (busy) return;
      busy = true;
      const old = btn ? btn.textContent : '';
      if (btn) { btn.disabled = true; btn.textContent = 'One moment…'; }
      try { await fn(); } finally { busy = false; if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = old; } }
    }
    async function onSubmit(e) {
      const form = e.target.closest('form[data-form]');
      if (!form) return;
      e.preventDefault();
      const btn = form.querySelector('[type="submit"]');
      if (form.dataset.form === 'email') {
        const email = form.email.value.trim();
        await lock(btn, async () => {
          try { const r = await c.sendLink(email, 'account'); sent = {email, kept: r.kept}; flash = null; draw(); }
          catch (x) { err(x.message); }
        });
      } else if (form.dataset.form === 'name') {
        await lock(btn, async () => {
          try { await c.setName(form.name.value); flash = {text: 'Name saved.'}; draw(); }
          catch (x) { err(x.message); }
        });
      }
    }
    async function onClick(e) {
      const a = e.target.closest('[data-act]');
      if (!a) return;
      const dlg = body.querySelector('[data-ref="confirm"]');
      switch (a.dataset.act) {
        case 'again': sent = null; draw(); break;
        case 'google': await lock(a, async () => { try { await c.google('account'); } catch (x) { flash = {bad: true, text: x.message}; draw(); } }); break;
        case 'out': await lock(a, async () => { await c.signOut(); flash = {text: 'Signed out. Your progress in this browser is still here.'}; draw(); }); break;
        case 'data':
          await lock(a, async () => {
            try {
              const data = await c.myData();
              const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}));
              const link = Object.assign(document.createElement('a'), {href: url, download: 'corkboard-my-data.json'});
              document.body.appendChild(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 4000);
            } catch (x) { flash = {bad: true, text: x.message}; draw(); }
          });
          break;
        case 'delete': try { dlg.showModal(); } catch (x) { dlg.setAttribute('open', ''); } break;
        case 'keep': dlg.close(); break;
        case 'really':
          await lock(a, async () => {
            const wasGuest = c.state.user && c.state.user.guest;
            try { await c.deleteAccount(); flash = {text: wasGuest ? 'Your guest data is deleted.' : 'Your account is deleted.'}; }
            catch (x) { flash = {bad: true, text: x.message}; }
            if (dlg.open) dlg.close();
            draw();
          });
          break;
      }
    }
    root.addEventListener('submit', onSubmit);
    root.addEventListener('click', onClick);
    const off = c.on(() => { if (!busy) draw(); });
    draw();
    c.load().then(() => { takeCallback(); if (c.state.user && !c.state.user.guest && !c.state.name) return c.profile(); }).catch(x => { flash = {bad: true, text: x.message}; }).then(draw);
    return {destroy() {
      alive = false;
      off();
      root.removeEventListener('submit', onSubmit);
      root.removeEventListener('click', onClick);
      const dlg = root.querySelector('dialog');
      if (dlg && dlg.open) dlg.close();
      root.innerHTML = '';
    }};
  }
};
})();

/* Corkboard pages: today's puzzles, the leaderboard and the account page.
   Each page registers on window.Corkboard.pages and mounts like a game: mount(root, opts) returns {destroy}. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {};
const pages = site.pages = site.pages || {};
const GAMES = ['red-herring', 'knot', 'thread-the-needle', 'running-stitch'];
const NAME = {'red-herring': 'Hoodwink', knot: 'Knot', 'thread-the-needle': 'Thread the Needle', 'running-stitch': 'Running Stitch'};
const UNIT = {'red-herring': 'case', knot: 'knot', 'thread-the-needle': 'thread', 'running-stitch': 'puzzle'};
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
const here = () => (site.native ? site.native.here : 'in this browser');   // the app says 'on this phone'
const signedIn = () => { const c = cloud(); return !!(c && c.state.user && !c.state.user.guest); };

function frame(title, body, extra = '') {
  return `<div class="pg${extra}"><h1 class="pg-title">${title}</h1>${body}</div>`;
}
const icon = name => (site.icon ? site.icon(name) : '');
function offline(root) {
  root.innerHTML = frame('Daily', `<p>The daily puzzles and leaderboards are on the website.</p><p><a class="btn go" href="https://corkboard.games/#daily">Open Corkboard online</a></p>`);
  return {destroy() { root.innerHTML = ''; }};
}

// Status words for a daily puzzle row from daily_days.
function statusText(game, x) {
  if (!x || x.status === 'new') return 'Not played yet';
  if (x.status === 'play') return 'In progress';
  if (x.status === 'won') return x.mistakes ? `Solved with ${mistakes(x.mistakes)}` : 'Solved without a mistake';
  return LOST[game];
}

// How today's puzzles are going, kept up to date: calls draw(status by game, or null while it isn't known) now, when the
// player's results arrive and when a new day starts. Returns a cleanup function.
function follow(draw, tick) {
  const c = cloud(), {today} = c.dates;
  let alive = true, day = today();
  async function refresh() {
    draw(null);
    if (!(c.state.user || c.hasStoredSession())) return;
    try {
      await c.load();
      if (!c.state.user) return;
      const out = {};
      await Promise.all(dailyGames(day).map(async game => { out[game] = await c.daily.days(game); }));
      if (alive) draw(out);
    } catch (e) {}
  }
  refresh();
  const timer = setInterval(() => {
    if (today() !== day) { day = today(); refresh(); } else if (tick) tick();
  }, 30000);
  return () => { alive = false; clearInterval(timer); };
}
const of = (status, game, day) => (status && status[game] ? status[game].find(x => x.day === day) || null : null);

// The home page's four blocks: the day's number, and how you did once you've played.
pages.today = home => {
  const {today, number, pretty, untilTomorrow} = cloud().dates;
  const when = home.querySelector('[data-when]');
  const tick = () => { if (when) when.textContent = `${site.native ? '' : pretty(today(), true) + '. '}New puzzles in ${untilTomorrow()}.`; };
  return follow(status => {
    const day = today(), live = dailyGames(day);
    home.querySelectorAll('.block').forEach(b => {
      const game = b.dataset.game, st = of(status, game, day), said = b.querySelector('[data-st]');
      b.hidden = !live.includes(game);
      b.classList.toggle('done', !!st && (st.status === 'won' || st.status === 'lost'));
      said.innerHTML = `<b>No. ${number(day, game)}</b>${st && st.status !== 'new' ? esc(statusText(game, st)) : ''}`;
    });
    tick();
  }, tick);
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
    const {today, number, dayOf, pretty, untilTomorrow} = c.dates;
    root.innerHTML = frame('Daily', `
      <p class="pg-lede">There’s a new puzzle for each game every day at midnight. Finish one on the day it comes out and it counts on the <a href="#leaderboard">leaderboard</a>.</p>
      <div class="d-bands" data-ref="bands"></div>
      <p class="d-end"><span data-ref="when"></span> <span data-ref="who"></span></p>`);
    const ref = n => root.querySelector(`[data-ref="${n}"]`);
    const label = (game, st) => st && (st.status === 'won' || st.status === 'lost') ? 'See your result' : st && st.status === 'play' ? `Finish today’s ${UNIT[game]}` : `Play today’s ${UNIT[game]}`;
    const tick = () => { ref('when').textContent = `The next ones come out in ${untilTomorrow()}.`; };
    function draw(status) {
      const day = today();
      ref('bands').innerHTML = dailyGames(day).map(game => {
        const st = of(status, game, day), n = number(day, game);
        let cells = '';
        for (let k = n - 1; k >= 1; k--) {
          const d = dayOf(k, game), x = of(status, game, d);
          cells += `<a class="pd ${x ? x.status : 'new'}" href="#${slug(game)}-daily-${d}" aria-label="${NAME[game]} daily No. ${k}, ${esc(pretty(d))}, ${esc(statusText(game, x))}">${k}</a>`;
        }
        return `<section class="d-band" data-game="${game}" aria-label="${NAME[game]}">
          <a class="d-now" href="#${slug(game)}-daily"><span class="t-game">${NAME[game]}</span>
            <span class="t-row"><span class="btn go">${label(game, st)}</span><span class="t-st">${st && st.status !== 'new' ? esc(statusText(game, st)) : `No. ${n}`}</span></span></a>
          <div class="d-past">${cells ? `<p>Earlier days</p><div class="pds">${cells}</div>` : '<p>This is the first one.</p>'}</div>
        </section>`;
      }).join('') || `<p>The first daily puzzles come out on ${esc(pretty(c.dates.launch, true))}.</p>`;
      tick();
    }
    function who() {
      const s = c.state;
      ref('who').innerHTML = !s.user ? 'You can play without an account, but you need to <a href="#account">sign in</a> to have your name on the leaderboard.'
        : s.user.guest ? 'You’re playing as a guest. <a href="#account">Sign in</a> if you want your name on the leaderboard.'
        : s.name ? `You’re playing as ${esc(s.name)}.` : '';
    }
    const stop = follow(draw, tick), off = c.on(who);
    who();
    return {destroy() { stop(); off(); root.innerHTML = ''; }};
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
      <div class="lb-cols">
      <section aria-labelledby="lbDayT">
        <div class="lb-head">
          <h2 id="lbDayT" data-ref="dayT"></h2>
          <div class="lb-steps"><a class="lb-step" data-ref="prev" aria-label="Day before">${icon('prev') || '‹'}</a><a class="lb-step" data-ref="next" aria-label="Day after">${icon('next') || '›'}</a></div>
        </div>
        <div data-ref="day"><p>Loading…</p></div>
      </section>
      <section aria-labelledby="lbWeekT">
        <div class="lb-head"><h2 id="lbWeekT" data-ref="weekT"></h2></div>
        <div data-ref="week"><p>Loading…</p></div>
      </section>
      <section aria-labelledby="lbAllT">
        <div class="lb-head"><h2 id="lbAllT">All time</h2></div>
        <div data-ref="all"><p>Loading…</p></div>
      </section>
      </div>
      <p class="lb-end">The day goes to whoever made the fewest mistakes, and ties share a place. A week runs Monday to Sunday and counts how many dailies you solved, then your mistakes. All time counts perfect solves first. A daily only counts on the day it comes out.</p>`);
    const ref = n => root.querySelector(`[data-ref="${n}"]`);
    let alive = true;
    ref('dayT').textContent = day === today() ? 'Today' : pretty(day).replace(' ', '\u00a0');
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
        const no = `No.\u00a0${number(day, game)}`;
        const sum = d.players === 1 ? `1 person has finished ${no}${d.solved ? ' and solved it' : ''}.` : `${d.players} people have finished ${no}, and ${d.solved} solved it.`;
        ref('day').innerHTML = me + (d.top.length ? rows(d.top, r => `<span class="lb-score">${mistakes(r.mistakes)}</span>`) : `<p>No one has solved ${no} yet.${playLink}</p>`) +
          (d.players ? `<p class="lb-sum">${sum}</p>` : '');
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
    root.innerHTML = frame('Account', '<div data-ref="body"><p>Loading…</p></div>', ' pg-narrow');
    const body = root.querySelector('[data-ref="body"]');
    let alive = true, sent = null, flash = null, busy = false;
    const inApp = !!site.native;   // the app signs you in with the code from the email, as the link would open in the browser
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
        <div class="pg-row"><input id="acEmail" name="email" type="email" autocomplete="email" required placeholder="you@example.com"><button class="btn go" type="submit">${guest ? 'Add my email' : inApp ? 'Email me a code' : 'Email me a link'}</button></div>
        <p class="pg-err" data-ref="err" role="alert" hidden></p>
      </form>
      ${c.CONFIG.google ? `<p class="pg-or">or</p><button class="btn pg-google" type="button" data-act="google">Continue with Google</button>` : ''}`;
    const confirmDialog = guest => `
        <dialog class="pg-dialog" data-ref="confirm" aria-labelledby="acDelT">
          <h2 id="acDelT">${guest ? 'Delete your guest data?' : 'Delete your account?'}</h2>
          <p>${guest ? 'Your daily results as a guest will be gone for good, and you’ll start again as a new guest.' : 'Your name, daily results and saved progress will be gone for good.'} This can’t be undone.</p>
          <div class="pg-actions"><button class="btn go" type="button" data-act="really">Delete it</button><button class="btn" type="button" data-act="keep">${guest ? 'Keep it' : 'Keep my account'}</button></div>
        </dialog>`;
    function draw() {
      if (!alive) return;
      const s = c.state;
      if (s.ready && flash && flash.stuck) flash = null;
      const f = flash ? `<p class="pg-flash${flash.bad ? ' bad' : ''}" role="status">${esc(flash.text)}</p>` : '';
      if (!s.ready) { body.innerHTML = f ? `${f}<p><button class="btn go" type="button" data-act="retry">Try again</button></p>` : '<p>Loading…</p>'; return; }
      if (sent) {
        const code = label => `<form class="pg-form" data-form="code">
            <label for="acCode">${label}</label>
            <div class="pg-row pg-code"><input id="acCode" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required placeholder="12345678"><button class="btn${inApp ? ' go' : ''}" type="submit">${sent.kept ? 'Confirm' : 'Sign in'}</button></div>
            <p class="pg-err" data-ref="err" role="alert" hidden></p>
          </form>`;
        body.innerHTML = `<div class="pg-block"><h2>Check your email</h2>${inApp ? `
          <p>We sent a code to <b>${esc(sent.email)}</b>.${sent.kept ? ' Type it here and your guest results come with you.' : ''}</p>
          ${code('Code')}
          <p class="pg-small pg-after">It can take a minute to arrive, so check your spam folder too.</p>` : `
          <p>We sent a link to <b>${esc(sent.email)}</b>. Open it to ${sent.kept ? 'confirm your email. Your guest results come with you.' : 'sign in.'}</p>
          <p class="pg-small">It can take a minute to arrive, so check your spam folder too. The link only works once.</p>
          ${code('Reading it on another device? Type the code from the email.')}`}
          <p><button class="pg-link" type="button" data-act="again">Use a different email</button></p></div>`;
        const box = body.querySelector('#acCode');
        if (inApp && box) box.focus();
        return;
      }
      if (!s.user) {
        body.innerHTML = `${f}<div class="pg-block"><h2>Sign in</h2>
          <p>Sign in to keep your progress on all your devices and get your name on the leaderboards. We’ll email you a ${inApp ? 'code' : 'link'}, so there’s no password to remember.</p>
          ${signInForm(false)}</div>
          <p>You don’t need an account to play. Without one, you play the dailies as a guest and your progress stays ${here()}. <a href="privacy.html">How we use your data</a></p>`;
        return;
      }
      if (s.user.guest) {
        body.innerHTML = `${f}<div class="pg-block"><h2>You’re playing as a guest</h2>
          <p>Your daily results are only saved ${here()}, and they don’t go on the leaderboard. Add your email and they’ll move to your account, so you can play on any device and see your name on the leaderboard.</p>
          ${signInForm(true)}</div>
        <p class="pg-links"><button class="pg-link" type="button" data-act="data">Download guest data</button><button class="pg-link" type="button" data-act="delete">Delete guest data</button><a href="privacy.html">Privacy</a></p>
        ${confirmDialog(true)}`;
        return;
      }
      body.innerHTML = `${f}<div class="pg-block"><h2>Your account</h2>
          <p>Signed in as <b>${esc(s.user.email)}</b>. Your practice progress is saved to your account.</p>
          <form class="pg-form" data-form="name">
            <label for="acName">Your name on the leaderboard</label>
            <div class="pg-row"><input id="acName" name="name" maxlength="24" autocomplete="nickname" value="${esc(s.name || '')}" required><button class="btn" type="submit">Save</button></div>
            <p class="pg-hint">3 to 24 letters or numbers. Spaces, dots, dashes and underscores are fine.</p>
            <p class="pg-err" data-ref="err" role="alert" hidden></p>
          </form>
          <div class="pg-actions">${s.owner ? '<a class="btn" href="traffic.html">See the site’s traffic</a>' : ''}<button class="btn" type="button" data-act="data">Download my data</button><button class="btn" type="button" data-act="out">Sign out</button></div>
          <p class="pg-small"><a href="privacy.html">How we use your data</a></p>
        </div>
        <div class="pg-block" data-ref="stats"><h2>Your stats</h2><p class="pg-small">Loading…</p></div>
        <div class="pg-block"><h2>Delete account</h2>
          <p>This removes your name, your daily results and your saved progress from Corkboard. Progress ${here()} stays.</p>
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
        return `<section class="st-game" data-game="${g}" aria-label="${NAME[g]}"><h3>${NAME[g]}</h3>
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
      } else if (form.dataset.form === 'code') {
        await lock(btn, async () => {
          try {
            await c.useCode(sent.email, form.code.value.replace(/\s+/g, ''), sent.kept);
            flash = {text: sent.kept ? 'You’re signed in, and your guest results came with you.' : 'You’re signed in.'};
            sent = null;
            if (!c.state.name) await c.profile().catch(() => {});
            draw();
          } catch (x) { err(x.message); }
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
        case 'retry': flash = null; start(); break;
        case 'google': await lock(a, async () => { try { await c.google('account'); } catch (x) { flash = {bad: true, text: x.message}; draw(); } }); break;
        case 'out': await lock(a, async () => { await c.signOut(); flash = {text: `Signed out. Your progress ${here()} is still here.`}; draw(); }); break;
        case 'data':
          await lock(a, async () => {
            try {
              const data = await c.myData();
              if (site.native) { await site.native.save('corkboard-my-data.json', JSON.stringify(data, null, 2)); return; }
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
    const start = () => { draw(); c.load().then(() => { takeCallback(); if (c.state.user && !c.state.user.guest && !c.state.name) return c.profile(); }).catch(x => { flash = {bad: true, text: x.message, stuck: !c.state.ready}; }).then(draw); };
    start();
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

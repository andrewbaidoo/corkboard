/* Corkboard pages: today's puzzles, the leaderboard and the account page.
   Each page registers on window.Corkboard.pages and mounts like a game: mount(root, opts) returns {destroy}. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {};
const pages = site.pages = site.pages || {};
const GAMES = ['red-herring', 'knot'];
const NAME = {'red-herring': 'Red Herring', knot: 'Knot'};
const UNIT = {'red-herring': 'case', knot: 'knot'};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const cloud = () => site.cloud;
const mistakes = m => m ? `${m} mistake${m > 1 ? 's' : ''}` : 'Perfect';
const ordinal = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const signedIn = () => { const c = cloud(); return !!(c && c.state.user && !c.state.user.guest); };

function frame(title, body, extra = '') {
  return `<div class="pg${extra}"><div class="pg-wrap"><div class="tape pg-tape"><h1>${title}</h1></div>${body}</div></div>`;
}
function offline(root) {
  root.innerHTML = frame('Daily', `<div class="pg-card"><p>Daily puzzles, accounts and leaderboards live on the website.</p><p><a class="btn go" href="https://corkboard.games/#daily">Open Corkboard online</a></p></div>`);
  return {destroy() { root.innerHTML = ''; }};
}

// Status words for a daily puzzle row from daily_days.
function statusText(game, x) {
  if (!x || x.status === 'new') return 'Not played yet';
  if (x.status === 'play') return 'In progress';
  if (x.status === 'won') return `Solved · ${mistakes(x.mistakes)}`;
  return game === 'knot' ? 'Still tied' : 'Got away';
}

// Today's two puzzles as tickets, used on the home page and the Daily page. Returns a cleanup function.
pages.tickets = function (el) {
  const c = cloud();
  if (!c) { el.hidden = true; return () => {}; }
  const {today, number, pretty, untilTomorrow, launch} = c.dates;
  let alive = true, timer = 0;
  function draw(status) {
    const day = today(), n = number(day);
    if (n < 1) {
      el.innerHTML = `<p class="t-wait">The first daily puzzles come out on ${esc(pretty(launch, true))}.</p>`;
      return;
    }
    el.innerHTML = GAMES.map(game => {
      const st = status && status[game], done = st && (st.status === 'won' || st.status === 'lost');
      // The Red Herring ticket is named for the day; the Knot ticket keeps its number.
      const title = game === 'red-herring' ? 'Red herring of the day' : NAME[game];
      const no = game === 'red-herring' ? '' : `\n        <span class="t-no">Daily No. ${n}</span>`;
      return `<a class="ticket t-${game}" href="#${game}-daily">
        <i class="tack" aria-hidden="true"></i>
        <span class="t-info"><span class="t-game">${title}</span>${no}
        <span class="t-st ${st ? st.status : 'new'}">${esc(statusText(game, st))}</span></span>
        <span class="t-go">${done ? 'See your result' : st && st.status === 'play' ? `Finish today’s ${UNIT[game]}` : `Play today’s ${UNIT[game]}`}</span>
      </a>`;
    }).join('') + `<p class="t-when"><span data-when>${esc(pretty(day, true))} · new puzzles in ${untilTomorrow()}</span> <a href="#leaderboard">Leaderboard</a></p>`;
  }
  async function refresh() {
    draw(null);
    if (!(c.state.user || c.hasStoredSession())) return;
    try {
      await c.load();
      if (!c.state.user) return;
      const day = today(), out = {};
      await Promise.all(GAMES.map(async game => { out[game] = (await c.daily.days(game)).find(x => x.day === day) || null; }));
      if (alive) draw(out);
    } catch (e) {}
  }
  refresh();
  let lastDay = today();
  timer = setInterval(() => {
    if (today() !== lastDay) { lastDay = today(); refresh(); return; }
    const w = el.querySelector('[data-when]');
    if (w) w.textContent = `${pretty(lastDay, true)} · new puzzles in ${untilTomorrow()}`;
  }, 30000);
  return () => { alive = false; clearInterval(timer); };
};

// The lede over a daily board, and the note in its result.
pages.lede = (game, day, s) => {
  const {today, pretty} = cloud().dates;
  if (!s.ranked) return `The daily ${UNIT[game]} from ${pretty(day, true)}. Played now, it won’t count on the leaderboard.`;
  if (day === today()) return game === 'knot' ? 'Today’s knot: the same twelve cards for everyone.' : 'Today’s case: the same sixteen cards for everyone.';
  return `The daily ${UNIT[game]} for ${pretty(day, true)}.`;
};
pages.note = (game, day, s) => {
  const c = cloud(), href = `#leaderboard-${game}-${day}`;
  if (s && !s.ranked) return 'Played after its day, so this one isn’t on the leaderboard.';
  if (c.state.user && c.state.user.guest) return `You played as a guest, so your result isn’t on the leaderboard. <a href="#account">Sign in</a> and it will be.`;
  if (c.state.name) return `You’re on <a href="${href}">the leaderboard</a> as ${esc(c.state.name)}.`;
  return `<a href="${href}">See the leaderboard</a>`;
};

// Daily page -----------------------------------------------------------------------------------
pages.daily = {
  mount(root) {
    const c = cloud();
    if (!c) return offline(root);
    const {today, number, dayOf, pretty} = c.dates;
    root.innerHTML = frame('Daily', `
      <p class="pg-lede">A new Red Herring case and a new Knot every day at midnight, the same for everyone. Finish one on its day and it counts on the leaderboard: fewest mistakes wins.</p>
      <div class="tickets" data-ref="tickets"></div>
      <section class="pg-card" aria-labelledby="pastT">
        <h2 id="pastT">Past dailies</h2>
        <p class="pg-small">Play any you missed. Only puzzles played on their own day count on the leaderboard.</p>
        <div data-ref="past"></div>
      </section>
      <p class="pg-small pg-center" data-ref="who"></p>`);
    const ref = n => root.querySelector(`[data-ref="${n}"]`);
    const stop = pages.tickets(ref('tickets'));
    let alive = true;
    function past(status) {
      const n = number(today());
      if (n < 1) { ref('past').innerHTML = '<p>None yet.</p>'; return; }
      ref('past').innerHTML = GAMES.map(game => {
        let cells = '';
        for (let k = n; k >= 1; k--) {
          const day = dayOf(k), x = status && status[game] ? status[game].find(r => r.day === day) : null;
          const st = x ? x.status : 'new', mark = {won: '✓', lost: '✗', play: '•', new: ''}[st] || '';
          cells += `<a class="pd ${st}" href="#${game}-daily-${day}" aria-label="${NAME[game]} daily No. ${k}, ${esc(pretty(day))}, ${esc(statusText(game, x))}"><span>${k}</span><small aria-hidden="true">${mark}</small></a>`;
        }
        return `<h3>${NAME[game]}</h3><div class="pds">${cells}</div>`;
      }).join('');
    }
    function who() {
      const s = c.state;
      ref('who').innerHTML = !s.user ? 'No account needed: you can play as a guest. <a href="#account">Sign in</a> to put your name on the leaderboard.'
        : s.user.guest ? 'You’re playing as a guest. <a href="#account">Sign in</a> to put your name on the leaderboard.'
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
        await Promise.all(GAMES.map(async game => { out[game] = await c.daily.days(game); }));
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
    const {today, number, shift, pretty, launch} = c.dates;
    const game = GAMES.includes(opts.game) ? opts.game : 'red-herring';
    let day = opts.day && opts.day >= launch && opts.day <= shift(today(), 1) ? opts.day : today();
    if (day < launch) day = launch;
    root.innerHTML = frame('Leaderboard', `
      <nav class="lb-tabs" aria-label="Game">${GAMES.map(g => `<a href="#leaderboard-${g}${opts.day ? '-' + day : ''}" ${g === game ? 'aria-current="page"' : ''}>${NAME[g]}</a>`).join('')}</nav>
      <section class="pg-card" aria-labelledby="lbDayT">
        <div class="lb-day">
          <a class="lb-step" data-ref="prev" aria-label="Day before">‹</a>
          <h2 id="lbDayT" data-ref="dayT"></h2>
          <a class="lb-step" data-ref="next" aria-label="Day after">›</a>
        </div>
        <div data-ref="day"><p class="pg-small">Loading…</p></div>
      </section>
      <section class="pg-card" aria-labelledby="lbAllT">
        <h2 id="lbAllT">All time</h2>
        <div data-ref="all"><p class="pg-small">Loading…</p></div>
      </section>
      <p class="pg-small pg-center">Each day is ranked by fewest mistakes, and players with the same number share a place. Only puzzles finished on their own day count. All time ranks perfect solves first, then solves.</p>`);
    const ref = n => root.querySelector(`[data-ref="${n}"]`);
    let alive = true;
    ref('dayT').textContent = `Daily No.\u00a0${number(day)} · ${pretty(day).replace(' ', '\u00a0')}`;
    const step = (el, d, ok) => {
      if (ok) el.href = `#leaderboard-${game}-${d}`;
      else { el.removeAttribute('href'); el.setAttribute('aria-disabled', 'true'); }
    };
    step(ref('prev'), shift(day, -1), day > launch);
    step(ref('next'), shift(day, 1), day < today());
    const meName = () => c.state.name;
    function rows(list, cell) {
      return `<ol class="lb-list">${list.map(r => `<li class="${r.name === meName() ? 'me' : ''}"><span class="lb-place">${r.place}</span><span class="lb-name">${esc(r.name)}</span>${cell(r)}</li>`).join('')}</ol>`;
    }
    async function draw() {
      if (c.hasStoredSession()) { try { await c.load(); } catch (e) {} }
      const [d, a] = await Promise.all([c.daily.board(game, day).catch(e => ({error: e.message})), c.daily.allTime(game).catch(e => ({error: e.message}))]);
      if (!alive) return;
      if (d.error) ref('day').innerHTML = `<p>${esc(d.error)}</p>`;
      else {
        const playLink = day === today() ? ` <a href="#${game}-daily">Play today’s ${UNIT[game]}</a>` : '';
        const me = d.me ? `<p class="lb-me">You placed ${ordinal(d.me.place)}${d.me.mistakes ? ` with ${mistakes(d.me.mistakes).toLowerCase()}` : ', without a mistake'}.</p>`
          : c.state.user && c.state.user.guest ? '<p class="lb-me">Guest results aren’t listed. <a href="#account">Sign in</a> to put your name here.</p>' : '';
        ref('day').innerHTML = `<p class="lb-sum">${d.players} finished · ${d.solved} solved</p>${me}` +
          (d.top.length ? rows(d.top, r => `<span class="lb-score">${mistakes(r.mistakes)}</span>`) : `<p>No one has solved this one yet.${playLink}</p>`);
      }
      if (a.error) ref('all').innerHTML = `<p>${esc(a.error)}</p>`;
      else {
        ref('all').innerHTML = (a.me ? `<p class="lb-me">You’re ${ordinal(a.me.place)} of ${a.players}.</p>` : '') +
          (a.top.length ? rows(a.top, r => `<span class="lb-score">${r.perfect} perfect · ${r.solved} solved</span>`) : '<p>No solves yet.</p>');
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
          <p class="pg-small">It can take a minute. Check your spam folder too. The link works once.</p>
          <p><button class="pg-link" type="button" data-act="again">Use a different email</button></p></div>`;
        return;
      }
      if (!s.user) {
        body.innerHTML = `${f}<div class="pg-card"><h2>Sign in</h2>
          <p>Keep your progress on every device and put your name on the leaderboards. We’ll email you a link to sign in, so there’s no password.</p>
          ${signInForm(false)}</div>
          <p class="pg-small pg-center">No account needed to play. Daily puzzles work as a guest, and practice progress stays in this browser. <a href="privacy.html">How your data is used</a></p>`;
        return;
      }
      if (s.user.guest) {
        body.innerHTML = `${f}<div class="pg-card"><h2>You’re playing as a guest</h2>
          <p>Your daily results are kept for this browser only and don’t appear on the leaderboard. Add your email to keep them, play on any device and get a name on the leaderboard.</p>
          ${signInForm(true)}</div>
        <p class="pg-small pg-center"><button class="pg-link" type="button" data-act="data">Download guest data</button> · <button class="pg-link" type="button" data-act="delete">Delete guest data</button> · <a href="privacy.html">Privacy</a></p>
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
          <p class="pg-small" style="margin-top:14px"><a href="privacy.html">How your data is used</a></p>
        </div>
        <div class="pg-card pg-danger"><h2>Delete account</h2>
          <p>This removes your name, your daily results and your saved progress from Corkboard. Progress in this browser stays.</p>
          <button class="btn" type="button" data-act="delete">Delete my account</button>
        </div>
        ${confirmDialog(false)}`;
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

/* The pages around the games: the list, each game's front page, joining with a link or a code, invitations, your own games, and what
   you can shout across the table. */
(() => {
'use strict';
const mp = window.mp, {el, cue} = mp, cloud = window.Corkboard.cloud, page = document.documentElement, main = document.querySelector('main');
let open = null, turn = 0;
const mode = id => mp.modes.find(x => x.id === id);
const link = (md, code) => `${window.MP_HOME || location.origin + location.pathname}#${md.id}-${code}`;
// Something a page only sometimes needs, such as a game's own word list, fetched the first time it does
const HERE = document.currentScript.src, loads = {};
const load = src => loads[src] || (loads[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src + (HERE.match(/\?.*/) || [''])[0]; s.onload = ok; s.onerror = () => { delete loads[src]; s.remove(); no(new Error('offline')); }; document.head.append(s); }));
const btn = (label, fn, cls = '') => el('button', {class: 'btn ' + cls, type: 'button', onclick: fn}, label);
const dark = matchMedia('(prefers-color-scheme: dark)');
function dress(md) {
  if (md && md.game) page.dataset.game = md.game; else delete page.dataset.game;
  const meta = document.querySelector('meta[name="theme-color"]'), isDark = page.dataset.theme ? page.dataset.theme === 'dark' : dark.matches;
  if (meta) meta.content = isDark ? '#000000' : md && md.game ? getComputedStyle(page).getPropertyValue(`--${{'red-herring': 'yellow', knot: 'orange', 'thread-the-needle': 'blue', 'running-stitch': 'pink'}[md.game]}`).trim() : '#ffffff';
  title = md ? `${md.name} on Corkboard` : 'Corkboard multiplayer';
  document.title = title;
}
// When it's your move and you're looking at another tab, this one's title says so until you come back.
let title = '';
const call = text => { if (document.visibilityState === 'hidden' && text) document.title = text; };
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden') document.title = title; });
function close() { if (open) { open.ctl && open.ctl.destroy(); open.m && open.m.close(); } open = null; shouting(null); }

async function route() {
  let h = decodeURIComponent(location.hash.slice(1)).toLowerCase();
  // From a message that it's your turn, or from your own games: .me means you're already in this one. An email's link ends in a pass
  // instead, for a browser that doesn't know you yet.
  const t = ++turn, tail = (h.match(/\.(me|[0-9a-f-]{36})$/) || [])[1];
  if (tail) { h = h.slice(0, -tail.length - 1); history.replaceState(null, '', '#' + h); }
  const md = mp.modes.slice().sort((a, b) => b.id.length - a.id.length).find(x => h === x.id || h.startsWith(x.id + '-')), rest = md && h.length > md.id.length ? h.slice(md.id.length + 1) : '';
  if (open && open.hash === h) return;
  close();
  main.replaceChildren();
  main.className = '';
  scrollTo(0, 0);
  dress(md);
  if (window.Corkboard.native) window.Corkboard.native.moved();
  const seen = window.Corkboard && window.Corkboard.count;
  if (seen) seen.page(md ? 'mp-' + md.id : 'multiplayer');
  const answer = h.match(/^(yes|stop)-([0-9a-f-]{36})$/);
  if (answer) return mp.answer(main, answer[1], answer[2]);
  if (!md) return home();
  if (tail && tail !== 'me' && mp.isCode(rest)) {
    main.append(el('p', {class: 'mp-wait'}, 'Finding the game…'));
    await mp.ask('use_pass', {p_code: rest, p_key: tail}).catch(() => {});
    if (t !== turn) return;
    main.replaceChildren();
  }
  if (md.page) { open = {hash: h, ctl: md.page(main, rest, {front, dress: game => dress({...md, game}), call})}; return; }
  if (!rest) return front(md);
  if (rest === 'solo') return start(md, mp.solo(md.id, md.bots), h);
  if (!mp.isCode(rest)) return front(md, 'That link isn’t a game we know. Check the code, or start a new one.');
  main.append(el('p', {class: 'mp-wait'}, 'Finding the game…'));
  let m;
  try { m = await mp.open(rest); } catch (e) {
    if (t !== turn) return;
    lostPage(md, e.message === 'missing' ? rest : '');
    return;
  }
  if (t !== turn) { m.close(); return; }
  if (m.head.game !== md.id && mode(m.head.game)) { m.close(); location.replace(`#${m.head.game}-${rest}`); return; }
  // No need to ask who you are if you've just come from your own games, or if there's no other seat you could mean
  if (!m.me && m.maybe && (tail || Object.keys(m.seats).length >= md.max)) m.settle(m.maybe);
  if (m.me) return start(md, m, h);
  join(md, m, h);
}
// There's no such game, or no way to reach it
function lostPage(md, code) {
  main.replaceChildren(el('div', {class: 'mp-front'}, el('h1', null, md.name), el('p', {class: 'mp-say'}, code ? `There’s no game called ${mp.sayCode(code)}. Check the code with whoever sent it.` : 'We can’t reach the other players right now. Check your connection and try again.'),
    el('div', {class: 'mp-row'}, code ? null : btn('Try again', () => { open = null; route(); }, 'go'), el('a', {class: 'btn', href: '#' + md.id}, 'Back'))));
}

function home() {
  const mine = el('div');
  main.append(el('h1', {class: 'mp-h1'}, 'Multiplayer'), el('p', {class: 'mp-say'}, mp.words.intro), mine, codeBox(),
    el('nav', {class: 'mp-list', 'aria-label': 'Games'}, mp.modes.map(x => el('a', {class: 'mp-block', href: '#' + x.id, 'data-game': x.game}, el('span', null, x.say), el('b', null, x.name), el('small', null, x.players)))));
  yours(mine);
}
function codeBox() {
  const input = el('input', {id: 'code', type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'blue teapot'}), said = el('p', {class: 'mp-note', role: 'status', hidden: true});
  return el('form', {class: 'mp-code', onsubmit: async e => {
    e.preventDefault();
    const c = input.value.trim().toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
    said.hidden = false;
    if (!mp.isCode(c)) { said.textContent = 'A code is two words, such as “blue teapot”.'; return; }
    said.textContent = 'Looking for it…';
    try { const g = await mp.find(c); if (g) location.hash = `${g}-${c}`; else said.textContent = `There’s no game called ${mp.sayCode(c)}.`; } catch (x) { said.textContent = 'Can’t reach the other players right now. Try again in a moment.'; }
  }}, el('label', {for: 'code'}, 'Got a code from someone?'), el('div', {class: 'mp-row'}, input, el('button', {class: 'btn', type: 'submit'}, 'Join')), said);
}
const nameBox = (label = 'Your name') => { const i = el('input', {id: 'name', type: 'text', maxlength: 14, autocomplete: 'nickname', spellcheck: 'false', value: mp.name() || (cloud.state.name || '').slice(0, 14)}); return {i, box: el('div', {class: 'mp-name'}, el('label', {for: 'name'}, label), i), get: fallback => { const n = i.value.replace(/\s+/g, ' ').trim().slice(0, 14); mp.name(n); return n || fallback; }}; };

/* A game's front page. o.press(name): what the main button does, if it isn't starting a match; it can throw an error with something to say. */
function front(md, problem, o = {}) {
  const n = nameBox(), said = el('p', {class: 'mp-note', role: 'status', hidden: !problem}, problem || ''), mine = el('div');
  const friends = md.friends || 'Play with a friend', solo = md.solo || 'Try it against Corkboard';
  const go = btn(friends, async () => {
    go.disabled = true;
    go.textContent = 'Setting it up…';
    try { if (o.press) o.press(n.get('')); else { const m = await mp.create(md.id, n.get('Player 1'), md.make ? md.make() : {}); m.close(); location.hash = `${md.id}-${m.code}`; } }
    catch (e) { if (!['offline', 'locked', 'busy'].includes(e.message)) console.error(e); said.hidden = false; said.textContent = e.say || (e.message === 'locked' ? mp.words.locked : 'We can’t reach the other players right now. You can still try it on your own.'); go.disabled = false; go.textContent = friends; }
  }, 'go');
  main.append(el('div', {class: 'mp-front'},
    el('h1', null, md.name), el('p', {class: 'mp-say'}, md.say),
    n.box,
    el('div', {class: 'mp-row'}, go, md.bots ? btn(mp.hasSolo(md.id) ? md.carry || solo.replace('Try it', 'Carry on') : solo, () => { n.get(''); location.hash = md.id + '-solo'; }) : null,
      md.bots && mp.hasSolo(md.id) ? btn('Start over', () => { n.get(''); mp.endSolo(md.id); location.hash = md.id + '-solo'; }) : null),
    said, codeBox(), mine,
    el('section', {class: 'mp-how'}, el('h2', null, 'How it works'), md.how.map(x => el('p', null, x)))));
  yours(mine, md);
}

// ---------- your games ----------
// Every game this player has a seat in, on any device they've signed in on, and what's going on in it. Nothing is asked for a visitor who
// has never played.
const hidden = () => mp.keep.get('mp-gone') || [];
const names = m => m.others().map(o => o.name);
async function yours(host, md) {
  if (!cloud || !cloud.hasStoredSession()) return;
  let all;
  try { all = await mp.peek('my_games'); } catch (e) { return; }
  if (!all || !host.isConnected) return;
  const rows = [];
  (all.matches || []).forEach(x => {
    const g = mode(x.head && x.head.game);
    if (!g || g.page || hidden().includes(x.code)) return;
    const m = new mp.Match(x.code, false);
    Object.assign(m, {head: x.head, seats: Object.fromEntries(Object.entries(x.seats).filter(([, s]) => s)), me: x.yours[0]});
    let s;
    try { s = g.gist ? g.gist(m, false) : null; } catch (e) { s = null; }
    const who = names(m);
    rows.push({md: g, code: x.code, at: x.touched, turn: !!(s && s.turn), say: s ? s.say : who.length ? `With ${mp.list(who)}` : 'Nobody has joined yet'});
  });
  (all.traps || []).forEach(x => { const g = mp.modes.find(y => y.page); if (g && !hidden().includes(x.code)) rows.push({md: g, code: x.code, at: x.touched, turn: false, say: mp.traps.gist(x)}); });
  const show = rows.filter(r => !md || r.md === md).sort((a, b) => b.turn - a.turn || (a.at < b.at ? 1 : -1)).slice(0, md ? 12 : 8);
  if (!show.length) return;
  host.replaceChildren(el('section', {class: 'mp-yours'}, el('h2', null, 'Your games'), el('ul', {class: 'mp-games'}, show.map(r => el('li', {class: r.turn ? 'mp-turn' : '', 'data-game': r.turn ? r.md.game || '' : null},
    el('a', {href: `#${r.md.id}-${r.code}${r.md.page ? '' : '.me'}`}, md ? null : el('b', null, r.md.name), el('span', null, r.say)),
    el('button', {class: 'mp-link', type: 'button', 'aria-label': `Take ${r.md.name}, ${mp.sayCode(r.code)}, off this list`, onclick: e => { mp.keep.set('mp-gone', [r.code, ...hidden()].slice(0, 60)); mp.forget(r.code); const s = e.target.closest('section'); e.target.closest('li').remove(); if (!s.querySelector('li')) s.remove(); }}, 'Hide')))), mp.bell('it’s my turn', 'it’s your turn')));
}

function join(md, m, h) {
  const host = m.others()[0], full = Object.keys(m.seats).length >= md.max, n = nameBox(), said = el('p', {class: 'mp-note', role: 'status', hidden: true});
  const sit = btn('Join', async () => {
    sit.disabled = true;
    const s = await m.sit(n.get(`Player ${Object.keys(m.seats).length + 1}`), md.max).catch(() => null);
    if (s) return start(md, m, h);
    said.hidden = false;
    said.textContent = Object.keys(m.seats).length >= md.max ? 'Somebody else just took the last seat.' : mp.words.sit;
    sit.disabled = false;
  }, 'go');
  n.i.addEventListener('keydown', e => { if (e.key === 'Enter' && !sit.disabled) sit.click(); });
  const back = m.maybe ? btn(`Carry on as ${m.seats[m.maybe].name}`, () => { m.settle(m.maybe); start(md, m, h); }, 'go') : null;
  open = {hash: h, m};
  main.replaceChildren(el('div', {class: 'mp-front'}, el('h1', null, md.name),
    el('p', {class: 'mp-say'}, m.maybe ? 'You already have a seat in this game.' : full ? 'This game is full. You can start one of your own.' : md.joins(host ? host.name : 'Someone')),
    back ? el('div', {class: 'mp-row'}, back) : null,
    full ? el('div', {class: 'mp-row'}, el('a', {class: 'btn', href: '#' + md.id}, 'Start a new game')) : [m.maybe ? el('p', null, md.max > 2 ? 'Or join as another player, to try it out yourself.' : 'Or join as another player, to try both sides yourself.') : null, n.box, el('div', {class: 'mp-row'}, sit), said],
    el('section', {class: 'mp-how'}, el('h2', null, 'How it works'), md.how.map(x => el('p', null, x)))));
}

// ---------- getting somebody else in ----------
// The code as a square to point a phone's camera at, for whoever is in the same room
function square(url) {
  const box = el('button', {class: 'mp-qr', type: 'button', 'aria-label': 'Show the square to scan, bigger', hidden: true});
  load('mp/qr.js').then(() => {
    const q = mp.qr(url), n = q.length, t = document.createElement('template');
    t.innerHTML = `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" aria-hidden="true" shape-rendering="crispEdges"><path d="${q.map((r, y) => r.map((x, i) => (x ? `M${i} ${y}h1v1h-1z` : '')).join('')).join('')}"/></svg>`;
    box.append(t.content.firstChild);
    box.hidden = false;
    box.addEventListener('click', () => {
      const d = el('dialog', {class: 'mp-card mp-scan', 'aria-label': 'Scan to join'}, box.firstChild.cloneNode(true), el('p', null, 'Point a phone’s camera at this to join.'), btn('Close', () => d.close(), 'go'));
      d.addEventListener('close', () => d.remove());
      d.addEventListener('click', e => { if (e.target === d) d.close(); });
      document.body.append(d);
      d.showModal();
    });
  }).catch(() => {});
  return box;
}
/* The link and the code for someone else to join with. small: just the button. o.text: what a phone sends along with the link; o.note: what to say under it */
function invite(md, code, small, o = {}) {
  const url = link(md, code), b = btn('Copy the link', async () => {
    try { await navigator.clipboard.writeText(url); b.textContent = 'Copied'; } catch (e) { box.hidden = false; box.focus(); box.select(); }
    setTimeout(() => { b.textContent = 'Copy the link'; }, 1800);
  }, small ? '' : 'go');
  // Phones have their own way of sending a link to someone
  const send = mp.words.share && navigator.share && matchMedia('(pointer: coarse)').matches ? btn('Send the link', () => { navigator.share({title: `${md.name} on Corkboard`, text: o.text || `Play ${md.name} with me`, url}).catch(() => {}); }, small ? '' : 'go') : null;
  if (send) b.classList.remove('go');
  const box = el('textarea', {class: 'rh-copybox', rows: 2, readonly: true, hidden: true, 'aria-label': 'Link to this game'}, url);
  return el('div', {class: 'mp-invite'}, small ? null : el('p', {class: 'mp-bigcode'}, mp.sayCode(code)), el('div', {class: 'mp-row'}, send, b), box, small ? null : el('p', {class: 'mp-small'}, o.note || mp.words.invite), small ? null : square(url));
}

// ---------- shouting across the table ----------
// A few things to say to the others while the game goes on. They go over the live channel and nobody keeps them.
const SAY = ['Ha!', 'Ouch', 'Nice one', 'Hurry up', 'No way', 'Oops', 'Again?', 'Well played'];
const menu = document.querySelector('.menu'), heard = el('div', {class: 'mp-heard', role: 'status', 'aria-live': 'polite'});
let mouth = null;
document.body.append(heard);
function shouting(m) {
  if (mouth) { mouth.off(); mouth.b.remove(); mouth.box.remove(); mouth = null; heard.replaceChildren(); }
  if (!m || m.local || !m.hear) return;
  const last = {}, box = el('div', {class: 'mp-shouts', hidden: true}, SAY.map((x, i) => el('button', {class: 'btn', type: 'button', onclick: () => shout(i)}, x)));
  const b = el('button', {class: 'mp-mouth', type: 'button', 'aria-expanded': 'false', hidden: true, onclick: () => fold(!box.hidden)}, 'Shout');
  const fold = shut => { box.hidden = shut; b.setAttribute('aria-expanded', String(!shut)); };
  let quiet = 0, tidy = 0;
  function shout(i) {
    fold(true);
    if (Date.now() < quiet) return;
    quiet = Date.now() + 900;
    m.say({shout: [i, Date.now()]});
    bubble(m.me, i);
    clearTimeout(tidy);
    tidy = setTimeout(() => m.say({shout: null}), 1500);   // so that whoever comes in later doesn't hear it
  }
  function bubble(seat, i) {
    const s = m.seats[seat];
    if (!s || !SAY[i]) return;
    const x = el('p', {class: 'mp-bubble'}, mp.face(seat, s.name), el('span', {class: 'sr'}, `${seat === m.me ? 'You' : s.name}: `), el('b', null, SAY[i]));
    [...heard.children].slice(2).forEach(y => y.remove());
    heard.prepend(x);
    if (seat !== m.me) cue('pick', {n: 3});
    setTimeout(() => x.remove(), 3200);
  }
  const ear = m.hear((seat, live) => { const x = live.shout; if (seat === m.me || !Array.isArray(x) || last[seat] === x[1]) return; last[seat] = x[1]; bubble(seat, x[0]); });
  const look = () => { b.hidden = !m.others().some(o => !o.bot && m.near(o.id)); if (b.hidden) fold(true); }, offs = [m.on(look), ear, m.hear(look)];
  const away = e => { if (!box.hidden && !box.contains(e.target) && e.target !== b) fold(true); }, esc = e => { if (e.key === 'Escape') fold(true); };
  document.addEventListener('pointerdown', away);
  document.addEventListener('keydown', esc);
  menu.prepend(b);
  document.querySelector('.bar').after(box);
  mouth = {b, box, off() { clearTimeout(tidy); offs.forEach(f => f()); document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); }};
  look();
}

async function start(md, m, h) {
  main.replaceChildren();
  open = {hash: h, m};
  if (md.needs) {
    main.append(el('p', {class: 'mp-wait'}, 'Fetching the words…'));
    try { await load(md.needs); } catch (e) {
      if (open && open.m === m) main.replaceChildren(el('div', {class: 'mp-front'}, el('h1', null, md.name), el('p', {class: 'mp-say'}, 'The words didn’t load. Check your connection and try again.'), el('div', {class: 'mp-row'}, btn('Try again', () => start(md, m, h), 'go'))));
      return;
    }
    if (!open || open.m !== m) return;
    main.replaceChildren();
  }
  main.className = 'mp-match';
  open.ctl = md.mount(main, m, {
    leave: () => { location.hash = md.id; },
    dress: game => dress({...md, game}),   // a match can take on another game's colour
    invite: small => invite(md, m.code, small)
  });
  // Moves that aren't getting through, and moves you should know about while you're in another tab
  const lost = el('p', {class: 'mp-lost', role: 'status', hidden: true});
  let was = null;
  const look = () => {
    lost.hidden = !m.trouble;
    lost.textContent = m.trouble ? mp.words[m.trouble] : '';
    if (m.local || !md.gist) return;
    let s;
    try { s = md.gist(m, true); } catch (e) { return; }
    if (s && s.say !== was) { if (was !== null && s.turn) call(s.say); was = s.say; }
  };
  main.append(lost);
  m.on(look);
  look();
  shouting(m);
}
mp.find = async code => { try { const m = await mp.open(code), g = m.head.game; m.close(); return g; } catch (e) { if (e.message !== 'missing') throw e; } return mp.traps && await mp.traps.see(code) ? mp.traps.id : ''; };
Object.assign(mp, {current: () => open && open.m, invite, nameBox, lostPage});
addEventListener('hashchange', route);
route();
})();

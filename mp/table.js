/* The pages around the games: the list, each game's front page, joining with a link or a code, and the way out. */
(() => {
'use strict';
const mp = window.mp, {el} = mp, page = document.documentElement, main = document.querySelector('main');
let open = null, turn = 0;
const mode = id => mp.modes.find(x => x.id === id);
const link = (md, code) => `${window.MP_HOME || location.origin + location.pathname}#${md.id}-${code}`;
// A game's own word list, fetched the first time somebody plays it
const HERE = document.currentScript.src, loads = {};
const load = src => loads[src] || (loads[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src + (HERE.match(/\?.*/) || [''])[0]; s.onload = ok; s.onerror = () => { delete loads[src]; s.remove(); no(new Error('offline')); }; document.head.append(s); }));
const btn = (label, fn, cls = '') => el('button', {class: 'btn ' + cls, type: 'button', onclick: fn}, label);
const dark = matchMedia('(prefers-color-scheme: dark)');
function dress(md) {
  if (md && md.game) page.dataset.game = md.game; else delete page.dataset.game;
  const meta = document.querySelector('meta[name="theme-color"]'), isDark = page.dataset.theme ? page.dataset.theme === 'dark' : dark.matches;
  if (meta) meta.content = isDark ? '#000000' : md && md.game ? getComputedStyle(page).getPropertyValue(`--${{'red-herring': 'yellow', knot: 'orange', 'thread-the-needle': 'blue', 'running-stitch': 'pink'}[md.game]}`).trim() : '#ffffff';
  document.title = md ? `${md.name} on Corkboard` : 'Corkboard multiplayer';
}
function close() { if (open) { open.ctl && open.ctl.destroy(); open.m && open.m.close(); } open = null; }

async function route() {
  const h = decodeURIComponent(location.hash.slice(1)).toLowerCase(), t = ++turn;
  const md = mp.modes.slice().sort((a, b) => b.id.length - a.id.length).find(x => h === x.id || h.startsWith(x.id + '-')), rest = md && h.length > md.id.length ? h.slice(md.id.length + 1) : '';
  if (open && open.hash === h) return;
  close();
  main.replaceChildren();
  main.className = '';
  scrollTo(0, 0);
  dress(md);
  const seen = window.Corkboard && window.Corkboard.count;
  if (seen) seen.page(md ? 'mp-' + md.id : 'multiplayer');
  if (!md) return home();
  if (!rest) return front(md);
  if (rest === 'solo') return start(md, mp.solo(md.id, md.bots), h);
  if (!mp.isCode(rest)) return front(md, 'That link isn’t a game we know. Check the code, or start a new one.');
  main.append(el('p', {class: 'mp-wait'}, 'Finding the game…'));
  let m;
  try { m = await mp.open(rest); } catch (e) {
    if (t !== turn) return;
    main.replaceChildren(el('div', {class: 'mp-front'}, el('h1', null, md.name), el('p', {class: 'mp-say'}, e.message === 'missing' ? `There’s no game called ${mp.sayCode(rest)}. Check the code with whoever sent it.` : 'This page can’t reach the other players right now. Check your connection and try again.'),
      el('div', {class: 'mp-row'}, e.message === 'missing' ? null : btn('Try again', () => { open = null; route(); }, 'go'), el('a', {class: 'btn', href: '#' + md.id}, 'Back'))));
    return;
  }
  if (t !== turn) { m.close(); return; }
  if (m.head.game !== md.id && mode(m.head.game)) { m.close(); location.replace(`#${m.head.game}-${rest}`); return; }
  if (m.me) return start(md, m, h);
  join(md, m, h);
}

function home() {
  main.append(el('h1', {class: 'mp-h1'}, 'Multiplayer'), el('p', {class: 'mp-say'}, mp.words.intro),
    el('nav', {class: 'mp-list', 'aria-label': 'Games'}, mp.modes.map(x => el('a', {class: 'mp-block', href: '#' + x.id, 'data-game': x.game}, el('span', null, x.say), el('b', null, x.name), el('small', null, x.players)))),
    codeBox());
}
function codeBox(md) {
  const input = el('input', {id: 'code', type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'blue teapot'}), said = el('p', {class: 'mp-note', role: 'status', hidden: true});
  return el('form', {class: 'mp-code', onsubmit: async e => {
    e.preventDefault();
    const c = input.value.trim().toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
    said.hidden = false;
    if (!mp.isCode(c)) { said.textContent = 'A code is two words, such as “blue teapot”.'; return; }
    said.textContent = 'Looking for it…';
    try { const m = await mp.open(c), g = m.head.game; m.close(); location.hash = `${g}-${c}`; } catch (x) { said.textContent = x.message === 'missing' ? `There’s no game called ${mp.sayCode(c)}.` : 'Can’t reach the other players right now. Try again in a moment.'; }
  }}, el('label', {for: 'code'}, 'Got a code from someone?'), el('div', {class: 'mp-row'}, input, el('button', {class: 'btn', type: 'submit'}, 'Join')), said);
}
const nameBox = (label = 'Your name') => { const i = el('input', {id: 'name', type: 'text', maxlength: 14, autocomplete: 'nickname', spellcheck: 'false', value: mp.name()}); return {i, box: el('div', {class: 'mp-name'}, el('label', {for: 'name'}, label), i), get: fallback => { const n = i.value.replace(/\s+/g, ' ').trim().slice(0, 14); mp.name(n); return n || fallback; }}; };

function front(md, problem) {
  const n = nameBox(), said = el('p', {class: 'mp-note', role: 'status', hidden: !problem}, problem || ''), games = mp.games().filter(g => g.game === md.id);
  const friends = md.friends || 'Play with a friend', solo = md.solo || 'Try it against Corkboard';
  const go = btn(friends, async () => {
    go.disabled = true;
    go.textContent = 'Setting it up…';
    try { const m = await mp.create(md.id, n.get('Player 1'), md.make ? md.make() : {}); m.close(); location.hash = `${md.id}-${m.code}`; }
    catch (e) { if (!['offline', 'locked', 'busy'].includes(e.message)) console.error(e); said.hidden = false; said.textContent = e.say || (e.message === 'locked' ? mp.words.locked : 'This page can’t reach other devices right now. You can still try it on your own.'); go.disabled = false; go.textContent = friends; }
  }, 'go');
  main.append(el('div', {class: 'mp-front'},
    el('h1', null, md.name), el('p', {class: 'mp-say'}, md.say),
    n.box,
    el('div', {class: 'mp-row'}, go, md.bots ? btn(mp.hasSolo(md.id) ? md.carry || solo.replace('Try it', 'Carry on') : solo, () => { n.get(''); location.hash = md.id + '-solo'; }) : null,
      md.bots && mp.hasSolo(md.id) ? btn('Start over', () => { n.get(''); mp.endSolo(md.id); location.hash = md.id + '-solo'; }) : null),
    said,
    el('section', {class: 'mp-how'}, el('h2', null, 'How it works'), md.how.map(x => el('p', null, x))),
    games.length ? el('section', {class: 'mp-how'}, el('h2', null, 'Your games'), el('ul', {class: 'mp-games'}, games.map(g => el('li', null, el('a', {href: `#${g.game}-${g.code}`}, mp.sayCode(g.code)), el('button', {class: 'mp-link', type: 'button', onclick: e => { mp.forget(g.code); e.target.closest('li').remove(); }}, 'Remove'))))) : null,
    codeBox(md)));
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
  const back = m.maybe ? btn(`Carry on as ${m.seats[m.maybe].name}`, () => { m.settle(m.maybe); start(md, m, h); }, 'go') : null;
  open = {hash: h, m};
  main.replaceChildren(el('div', {class: 'mp-front'}, el('h1', null, md.name),
    el('p', {class: 'mp-say'}, m.maybe ? 'You already have a seat in this game.' : full ? 'This game is full. You can start one of your own.' : md.joins(host ? host.name : 'Someone')),
    back ? el('div', {class: 'mp-row'}, back) : null,
    full ? el('div', {class: 'mp-row'}, el('a', {class: 'btn', href: '#' + md.id}, 'Start a new game')) : [m.maybe ? el('p', null, md.max > 2 ? 'Or join as another player, to try it out yourself.' : 'Or join as another player, to try both sides yourself.') : null, n.box, el('div', {class: 'mp-row'}, sit), said],
    el('section', {class: 'mp-how'}, el('h2', null, 'How it works'), md.how.map(x => el('p', null, x)))));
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
  const ctx = {
    leave: () => { location.hash = md.id; },
    dress: game => dress({...md, game}),   // a match can take on another game's colour
    // The link and the code for someone else to join with. small: just the button.
    invite(small) {
      const url = link(md, m.code), b = btn('Copy the link', async () => {
        try { await navigator.clipboard.writeText(url); b.textContent = 'Copied'; } catch (e) { box.hidden = false; box.focus(); box.select(); }
        setTimeout(() => { b.textContent = 'Copy the link'; }, 1800);
      }, small ? '' : 'go');
      // Phones have their own way of sending a link to someone
      const send = mp.words.share && navigator.share && matchMedia('(pointer: coarse)').matches ? btn('Send the link', () => { navigator.share({title: `${md.name} on Corkboard`, text: `Play ${md.name} with me`, url}).catch(() => {}); }, small ? '' : 'go') : null;
      if (send) b.classList.remove('go');
      const box = el('textarea', {class: 'rh-copybox', rows: 2, readonly: true, hidden: true, 'aria-label': 'Link to this game'}, url);
      return el('div', {class: 'mp-invite'}, small ? null : el('p', {class: 'mp-bigcode'}, mp.sayCode(m.code)), el('div', {class: 'mp-row'}, send, b), box, small ? null : el('p', {class: 'mp-small'}, mp.words.invite));
    }
  };
  open.ctl = md.mount(main, m, ctx);
  // Moves that aren't getting through
  const lost = el('p', {class: 'mp-lost', role: 'status', hidden: true}), look = () => { lost.hidden = !m.trouble; lost.textContent = m.trouble ? mp.words[m.trouble] : ''; };
  main.append(lost);
  m.on(look);
  look();
}
mp.current = () => open && open.m;
addEventListener('hashchange', route);
route();
})();

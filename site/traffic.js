/* The traffic page (traffic.html), for the site's owner: how many people come, from where, and what they play.
   The numbers come from public.site_stats in supabase/schema.sql, which answers only to an owner; site/count.js sends in
   the visits. Names of sites come from visitors' browsers, so everything here goes onto the page as text, never as HTML. */
(() => {
'use strict';
const site = window.Corkboard, cloud = site.cloud, box = document.querySelector('#traffic');
const OWN = 'corkboard-not-counted';   // read by count.js: '1' leaves this browser's visits out
const NAME = {'red-herring': 'Hoodwink', knot: 'Knot', 'thread-the-needle': 'Thread the Needle', 'running-stitch': 'Running Stitch'};
const SLUG = {'red-herring': 'hoodwink', knot: 'knot', 'thread-the-needle': 'thread-the-needle', 'running-stitch': 'running-stitch'};
const GAMES = Object.keys(NAME);
// The part of the address after #, the days it covers (null for all of them), its name, and what the time before it is called.
const RANGES = [['today', 1, 'Today', 'yesterday'], ['7', 7, '7 days', 'the week before'], ['30', 30, '30 days', 'the 30 days before'],
  ['90', 90, '90 days', 'the 90 days before'], ['all', null, 'All', '']];
const FIGURES = [['visitors', 'Visitors'], ['views', 'Page views'], ['players', 'Played a daily'], ['joined', 'New accounts']];
const LISTS = [['source', 'Came from'], ['page', 'Pages'], ['country', 'Countries'], ['device', 'Devices']];
const PAGES = {home: 'Home page', daily: 'Daily', leaderboard: 'Leaderboard', account: 'Account', multiplayer: 'Multiplayer', 'mp-trap': 'Set the Trap',
  'mp-hoodwinker': 'The Hoodwinker', 'mp-tongue-tied': 'Tongue-Tied', 'mp-hanging-by-a-thread': 'Hanging by a Thread', 'mp-stitch-up': 'Stitch-Up',
  'mp-beat-my-daily': 'Beat My Daily', 'mp-tourist-trap': 'Tourist Trap'};
GAMES.forEach(g => { PAGES[SLUG[g]] = `${NAME[g]} archives`; PAGES[`${SLUG[g]}-daily`] = `${NAME[g]} of the day`; });
const SOURCES = {direct: 'Typed, bookmark or app', reddit: 'Reddit', google: 'Google', gmail: 'Gmail', x: 'X', facebook: 'Facebook',
  instagram: 'Instagram', bing: 'Bing', linkedin: 'LinkedIn', pinterest: 'Pinterest', youtube: 'YouTube', whatsapp: 'WhatsApp',
  discord: 'Discord', duckduckgo: 'DuckDuckGo', other: 'Somewhere else'};
const DEVICES = {phone: 'Phone', tablet: 'Tablet', computer: 'Computer'};
let places = null;
try { places = new Intl.DisplayNames(['en'], {type: 'region'}); } catch (e) {}
const country = code => { try { return (places && places.of(code)) || code; } catch (e) { return code; } };
const LABEL = {source: n => SOURCES[n] || n, page: n => PAGES[n] || n, country, device: n => DEVICES[n] || n};
const SHOWN = 7;   // rows of a list before "Show all"

const el = (tag, props, ...kids) => {
  const n = document.createElement(tag);
  Object.entries(props || {}).forEach(([k, v]) => {
    if (v == null || v === false) return;
    if (k.startsWith('--')) n.style.setProperty(k, v);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  });
  n.append(...kids.flat().filter(x => x != null && x !== false).map(x => x instanceof Node ? x : String(x)));
  return n;
};
const num = n => Number(n).toLocaleString('en-GB');
const big = n => n < 1e5 ? num(n) : Number(n).toLocaleString('en-GB', {notation: 'compact', maximumFractionDigits: 1});
const many = (n, one, more) => `${num(n)} ${n === 1 ? one : more || one + 's'}`;
const date = (day, opts) => new Date(day + 'T12:00:00').toLocaleDateString('en-GB', opts);
const short = day => date(day, {day: 'numeric', month: 'short'});
const full = day => date(day, {weekday: 'long', day: 'numeric', month: 'long'});
const range = () => RANGES.find(r => r[0] === location.hash.slice(1)) || RANGES[1];

// What the chart shows: an hour, a day or seven days in each column. "part" isn't over yet, and "off" wasn't counted.
function columns(d, wide) {
  if (range()[0] === 'today') {
    const by = Object.fromEntries((d.lists.hour || []).map(h => [+h.name, h]));
    return {unit: 'hour', cols: Array.from({length: 24}, (_, h) => ({
      tick: `${h}:00`, name: `${h}:00 to ${h + 1}:00`, visitors: by[h] ? by[h].visitors : 0, views: by[h] ? by[h].views : 0, part: h === d.hour, off: h > d.hour}))};
  }
  const off = day => !d.since || day < d.since;
  const days = d.days.map(x => ({...x, tick: x.day === d.today ? 'Today' : short(x.day), name: full(x.day), part: x.day === d.today, off: off(x.day)}));
  if (wide / days.length >= 7) return {unit: 'day', cols: days};
  const cols = [];
  for (let end = days.length; end > 0; end -= 7) {
    const w = days.slice(Math.max(0, end - 7), end), sum = k => w.reduce((t, x) => t + x[k], 0);
    cols.unshift({tick: short(w[0].day), name: w.length > 1 ? `${short(w[0].day)} to ${short(w[w.length - 1].day)}` : w[0].name, visitors: sum('visitors'), views: sum('views'),
      players: sum('players'), joined: sum('joined'), part: false, off: w.every(x => x.off), week: true});
  }
  return {unit: 'week', cols};
}
function scale(max) {   // round steps for the lines behind the columns
  if (max <= 4) return {step: 1, top: Math.max(max, 1)};
  const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, [1, 2, 5, 10].find(m => m * p >= raw) * p);
  return {step, top: Math.ceil(max / step) * step};
}

function chart(d) {
  const room = Math.max(200, box.clientWidth - 34), {unit, cols} = columns(d, room), n = cols.length;
  const {step, top} = scale(Math.max(...cols.map(c => c.visitors))), peak = Math.max(...cols.map(c => c.visitors));
  const every = Math.max(1, Math.ceil(n * (unit === 'hour' ? 46 : 58) / room)), jump = unit === 'hour' ? [3, 6].find(k => k >= every) || 6 : every;
  const labelled = i => unit === 'hour' ? i % jump === 0 : (n - 1 - i) % jump === 0;
  const plot = el('div', {class: 'tf-plot', tabindex: 0, role: 'group', 'aria-label': `Visitors each ${unit}. Use the left and right arrow keys to read the columns.`});
  for (let v = 0; v <= top; v += step) plot.append(el('div', {class: 'tf-line', '--at': `${100 * v / top}%`, 'aria-hidden': 'true'}, el('b', null, num(v))));
  const early = unit === 'hour' ? 0 : cols.filter(c => c.off).length;   // the days before anything was counted
  if (early) plot.append(el('div', {class: 'tf-off', '--w': early / n}, room * early / n > 150 ? 'Not counted yet' : ''));
  let crowned = false;
  const bars = cols.map(c => {
    const best = c.visitors === peak && !crowned && peak > 0;
    if (best) crowned = true;
    const show = c.visitors > 0 && (n <= 8 || best);
    return el('div', {class: `tf-col${c.part ? ' part' : ''}${c.visitors ? ' some' : ''}`}, el('i', {'--h': `${100 * c.visitors / top}%`}, show && el('b', null, num(c.visitors))));
  });
  plot.append(...bars);
  if (!peak && early < n) plot.append(el('p', {class: 'tf-none'}, 'No visitors'));
  const tip = el('div', {class: 'tf-tip', hidden: true}), said = el('p', {class: 'sr', 'aria-live': 'polite'});
  plot.append(tip);
  const lines = c => [c.off && !c.visitors ? 'Not counted yet' : `${many(c.visitors, 'visitor')}${c.part ? ' so far' : ''}`, c.name,
    c.off && !c.visitors ? null : many(c.views, 'page view'), c.players ? `${num(c.players)} played a daily` : null, c.joined ? many(c.joined, 'new account') : null].filter(Boolean);
  let at = -1;
  function point(i, aloud) {
    if (i === at) return;
    if (bars[at]) bars[at].classList.remove('on');
    at = i;
    const c = cols[i];
    tip.hidden = !c || (unit === 'hour' && c.off);
    if (tip.hidden) return;
    bars[i].classList.add('on');
    const [first, ...rest] = lines(c);
    tip.replaceChildren(el('strong', null, first), ...rest.map(t => el('span', null, t)));
    tip.style.setProperty('--x', '0px');
    const w = plot.clientWidth, half = tip.offsetWidth / 2, mid = (i + .5) * w / n;
    tip.style.setProperty('--x', `${Math.min(w - half, Math.max(half, mid))}px`);
    tip.style.setProperty('--y', `calc(${100 * c.visitors / top}% + ${bars[i].querySelector('b') ? 36 : 10}px)`);   // just above its column
    if (aloud) said.textContent = [first, ...rest].join(', ');
  }
  const under = e => { const r = plot.getBoundingClientRect(); return Math.min(n - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * n))); };
  plot.addEventListener('pointermove', e => point(under(e)));
  plot.addEventListener('pointerdown', e => point(under(e)));
  plot.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') point(-1); });
  plot.addEventListener('blur', () => point(-1));
  plot.addEventListener('keydown', e => {
    const last = unit === 'hour' ? cols.filter(c => !c.off).length - 1 : n - 1;
    const to = {ArrowLeft: at < 0 ? last : Math.max(0, at - 1), ArrowRight: at < 0 ? 0 : Math.min(last, at + 1), Home: 0, End: last, Escape: -1}[e.key];
    if (to === undefined) return;
    e.preventDefault();
    point(to, true);
  });
  const x = el('div', {class: 'tf-x', 'aria-hidden': 'true'}, cols.map((c, i) => el('span', null, labelled(i) ? c.tick : '')));
  const fig = el('section', {class: 'tf-chart'}, el('h2', null, `Visitors each ${unit}`), plot, x, said);
  fig.style.setProperty('--gut', `${10 + 8 * num(top).length}px`);
  return fig;
}

function table(d) {
  const today = range()[0] === 'today', {cols} = today ? columns(d, 1e6) : {cols: d.days.map(x => ({...x, name: date(x.day, {weekday: 'short', day: 'numeric', month: 'short', year: x.day.slice(0, 4) === d.today.slice(0, 4) ? undefined : 'numeric'})}))};
  const keys = today ? FIGURES.slice(0, 2) : FIGURES, counted = c => today || (d.since && c.day >= d.since);
  const rows = cols.filter(c => !today || !c.off).reverse().map(c => el('tr', null, el('th', {scope: 'row'}, c.name),
    keys.map(([k]) => el('td', null, (k === 'visitors' || k === 'views') && !counted(c) ? '–' : num(c[k])))));
  return el('details', {class: 'tf-days', 'data-keep': 'days'}, el('summary', null, today ? 'Show the hours as a table' : 'Show the days as a table'),
    el('div', {class: 'tf-scroll'}, el('table', null, el('thead', null, el('tr', null, el('th', {scope: 'col'}, today ? 'Hour' : 'Day'), keys.map(([, name]) => el('th', {scope: 'col'}, name)))), el('tbody', null, rows))));
}

const opened = new Set();   // the lists shown in full
function list(d, what, title) {
  const rows = d.lists[what] || [], most = Math.max(1, ...rows.map(r => r.visitors)), all = opened.has(what);
  return el('section', null, el('h2', null, title), rows.length
    ? el('ol', null, rows.slice(0, all ? rows.length : SHOWN).map(r => el('li', {title: many(r.views, what === 'source' ? 'visit' : 'page view')},
        el('div', {class: 'tf-row'}, el('span', null, LABEL[what](r.name)), el('b', null, num(r.visitors))), el('span', {class: 'tf-bar', '--w': (r.visitors / most).toFixed(4)}))))
    : el('p', null, 'Nothing yet.'),
  rows.length > SHOWN && el('button', {class: 'tf-link', type: 'button', onclick: () => { if (all) opened.delete(what); else opened.add(what); draw(); }}, all ? 'Show fewer' : `Show all ${rows.length}`));
}

function games(d) {
  const did = Object.fromEntries((d.lists.did || []).map(r => [r.name, r.views]));
  const times = (g, what) => did[`${SLUG[g]}:${what}`] || 0;
  return el('div', {class: 'tf-games'}, GAMES.map(g => {
    const t = d.games[g], copied = times(g, 'share') + (did[`${SLUG[g]}-daily:share`] || 0);
    const fig = (name, v) => el('div', null, el('dt', null, name), el('dd', null, v));
    const older = [[times(g, 'start'), 'started'], [times(g, 'solve'), 'solved'], [times(g, 'lose'), 'lost']];
    return el('section', {class: 'tf-game', 'data-game': g}, el('h3', null, NAME[g]),
      el('dl', null, fig('Opened', num(t.opened)), fig('Finished', num(t.finished)), fig('Solved', t.finished ? `${Math.round(100 * t.solved / t.finished)}%` : '–'),
        fig('Mistakes', t.mistakes == null ? '–' : Number(t.mistakes).toLocaleString('en-GB', {minimumFractionDigits: 1}))),
      el('p', null, older.some(([n]) => n) ? `Archives: ${older.map(([n, w]) => `${num(n)} ${w}`).join(', ')}.` : 'Archives: none played.'),
      copied > 0 && el('p', null, copied === 1 ? 'One result copied to share.' : `${num(copied)} results copied to share.`));
  }));
}

const own = () => { try { return localStorage.getItem(OWN) === '1'; } catch (e) { return false; } };
const setOwn = on => { try { localStorage.setItem(OWN, on ? '1' : '0'); } catch (e) {} };
let data = null, asked = 0, timer = 0;

function draw() {
  const d = data, [, , , before] = range(), sum = k => d.days.reduce((t, x) => t + x[k], 0);
  const totals = {visitors: sum('visitors'), views: sum('views'), players: d.players, joined: d.joined};
  const keep = [...box.querySelectorAll('details[data-keep][open]')].map(x => x.dataset.keep);
  const out = el('div', {class: 'tf-out'},
    el('dl', {class: 'tf-figs'}, FIGURES.map(([k, name]) => el('div', null, el('dt', null, name), el('dd', {class: 'tf-fig', title: num(totals[k])}, big(totals[k])),
      before && d.before[k] != null && el('dd', {class: 'tf-was'}, `${num(d.before[k])} ${before}`)))),
    chart(d),
    table(d),
    el('div', {class: 'tf-lists'}, LISTS.map(([what, title]) => list(d, what, title))),
    el('h2', null, 'What they played'),
    el('p', null, !d.players ? (range()[0] === 'today' ? 'Nobody has played a daily yet today.' : 'Nobody played a daily in this time.') : `${many(d.players, 'person', 'people')} played a daily${d.back ? `, and ${num(d.back)} of them came back on another day` : ''}. The big numbers are for the dailies. Mistakes is the average in the ones they solved.`),
    games(d),
    el('div', {class: 'tf-notes'},
      el('p', null, `A visitor counts once a day, so someone who comes back on three days counts three times. The lists count visitors too. Days start at midnight in ${d.zone.split('/').pop().replace(/_/g, ' ')}. Browsers that ask not to be tracked aren’t counted.${d.since ? ` Counting began on ${date(d.since, {day: 'numeric', month: 'long', year: 'numeric'})}. Players and accounts go back to the start of the site.` : ''}`),
      el('p', null, own() ? 'Your own visits from this browser aren’t counted. Open this page on your other devices to leave those out too. ' : 'Your own visits from this browser are counted. ',
        el('button', {class: 'tf-link', type: 'button', onclick: () => { setOwn(!own()); draw(); }}, own() ? 'Count this browser' : 'Don’t count this browser'))));
  const now = d.now ? `${many(d.now, 'person', 'people')} here in the last half hour.` : 'Nobody here in the last half hour.';
  box.replaceChildren(el('p', null, now), picker(), out);
  keep.forEach(k => { const x = box.querySelector(`details[data-keep="${k}"]`); if (x) x.open = true; });
}
const picker = () => el('nav', {class: 'tf-range', 'aria-label': 'Which days'}, RANGES.map(r => el('a', {href: `#${r[0]}`, 'aria-current': r === range() && 'true'}, r[2])));
const say = (...kids) => { data = null; box.replaceChildren(el('p', null, ...kids)); };

async function load(quiet) {
  const mine = ++asked, r = range();
  if (!quiet && data) { const nav = box.querySelector('.tf-range'); if (nav) nav.replaceWith(picker()); const o = box.querySelector('.tf-out'); if (o) o.classList.add('busy'); }
  try {
    await cloud.load();
    const u = cloud.state.user;
    if (!u || u.guest) { say(el('a', {href: './#account'}, 'Sign in'), ' with the account that owns the site, then open this page from there.'); return; }
    const d = await cloud.rpc('site_stats', {p_days: r[1]}, false);
    if (mine !== asked) return;
    try { if (localStorage.getItem(OWN) === null) setOwn(true); } catch (e) {}
    if (quiet && data && JSON.stringify(d) === JSON.stringify(data)) return;
    if (quiet && box.querySelector('.tf-tip:not([hidden])')) return;   // someone is reading a column: leave it for the next round
    data = d;
    draw();
  } catch (x) {
    if (mine !== asked || (quiet && data)) return;
    if (/owner/.test(x.message)) say('Only the site’s owner can see this page. ', el('a', {href: './'}, 'Go to the puzzles'));
    else say(x.message + ' ', el('button', {class: 'tf-link', type: 'button', onclick: () => load()}, 'Try again'));
  }
}
addEventListener('hashchange', () => load());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(true); });
setInterval(() => { if (document.visibilityState === 'visible' && data) load(true); }, 60000);
let wide = innerWidth;   // a phone's address bar sliding away changes only the height, and nothing here depends on that
addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; clearTimeout(timer); timer = setTimeout(() => { if (data) draw(); }, 150); });
load();
})();

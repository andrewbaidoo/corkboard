/* Counts visits, for the site's owner (traffic.html). It sets no cookies and keeps nothing in the browser. Each page view
   sends the page's name, the site the visitor came from (never which page there) and whether this is a phone, a tablet or a
   computer. Starting, solving or losing an older puzzle and copying a result are sent the same way; how the dailies go is
   known from their results. What happens to it is in supabase/schema.sql, under Traffic.
   Not counted: a browser that asks not to be tracked, the owner's own browsers, and anywhere but corkboard.games.
   A link such as corkboard.games/?from=newsletter shows up under its own name. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {}, cloud = site.cloud;
const OWN = 'corkboard-not-counted';   // set by traffic.html
const own = () => { try { return localStorage.getItem(OWN) === '1'; } catch (e) { return false; } };
const asked = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
const counting = !!cloud && !asked && (location.hostname === 'corkboard.games' || !!site.countHere);
const device = !matchMedia('(pointer:coarse)').matches ? 'computer' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';

// Where this visit came from. Reloading, going back, or coming back from signing in doesn't begin a new one.
function arrival() {
  const q = new URLSearchParams(location.search), tag = q.get('from') || q.get('utm_source');
  if (tag) {   // read it, then take it off the address, so it isn't passed on when someone shares the page
    try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) {}
    return tag.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^[-.]+/, '').slice(0, 40);
  }
  const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if ((nav && nav.type !== 'navigate') || (cloud && cloud.isCallback())) return '';
  if (!document.referrer) return 'direct';
  try { const h = new URL(document.referrer).hostname; return h === location.hostname ? '' : h; } catch (e) { return ''; }
}

let from = counting ? arrival() : '', last = null, queue = [];
function post(args) {
  if (own()) return;
  fetch(`${cloud.CONFIG.url}/rest/v1/rpc/hit`, {
    method: 'POST', keepalive: true,
    headers: {apikey: cloud.CONFIG.key, 'Content-Type': 'application/json'},
    body: JSON.stringify(args)
  }).catch(() => {});
}
// A tab opened in the background counts once someone looks at it.
const looking = () => document.visibilityState === 'visible' && !document.prerendering;
function drain() { if (looking()) { const q = queue; queue = []; q.forEach(post); } }
document.addEventListener('visibilitychange', drain);
document.addEventListener('prerenderingchange', drain);
function send(page, did) {
  if (!counting) return;
  queue.push({p_page: page, p_did: did || '', p_from: did ? '' : from, p_device: device});
  if (!did) from = '';
  drain();
}

// How far each older puzzle has got, to notice the first guess and the end.
let stages = {};
const stage = x => !x || typeof x !== 'object' ? '' : x.status === 'won' ? 'solve' : x.status === 'lost' ? 'lose'
  : Array.isArray(x.guesses) && x.guesses.length ? 'start' : '';

site.count = {
  page(name) { if (name !== last) { last = name; send(name); } },
  opened(data) { stages = {}; const g = data && data.games; if (g && typeof g === 'object') Object.keys(g).forEach(n => { stages[n] = stage(g[n]); }); },
  saved(name, data) {
    if (!data || !data.games || !Number.isInteger(data.current)) return;
    const n = data.current + 1, now = stage(data.games[n]);
    if (now && now !== stages[n]) send(name, now);
    stages[n] = now;
  }
};
document.addEventListener('click', e => { if (last && e.target.closest('[data-act="copy"]')) send(last, 'share'); }, true);
})();

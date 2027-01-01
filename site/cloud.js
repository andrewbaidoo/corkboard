/* Corkboard cloud: sign-in, daily puzzles, leaderboards and progress sync, through Supabase.
   The Supabase library loads only when something needs it: a daily puzzle, the leaderboard,
   the account page, or a visitor who is already signed in. Exposes window.Corkboard.cloud. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {};

const CONFIG = {
  url: 'https://jeyvkqwwvushwuhtwcqo.supabase.co',
  // The publishable key is meant to be in the page; row-level security in the database does the guarding.
  key: 'sb_publishable_1ho81wpLf0CipQ_xv74fsA_sm1wvRib',
  lib: 'site/vendor/supabase-2.120.1.js',
  launch: '2026-12-17',   // the day daily puzzle No. 1 went out; keep in step with private.settings in the database
  // Games whose dailies began after the launch, and the day each one's daily No. 1 went out: the first day
  // loaded for it in private.daily_puzzles. Hoodwink and Knot count from the launch.
  starts: {'thread-the-needle': '2026-12-27', 'running-stitch': '2026-12-27'},
  google: !site.native    // Google sign-in: set up in Google Cloud (project corkboard-518015) and Supabase. Google won't show its page inside an app
};
const AUTH_KEY = 'sb-jeyvkqwwvushwuhtwcqo-auth-token';
const NEXT_KEY = 'corkboard-after-sign-in';
const LINK_KEY = 'corkboard-linking-google';   // this tab just sent a guest off to add Google
const GAMES = ['red-herring', 'knot', 'thread-the-needle', 'running-stitch'];   // the games public.saves takes

let client = null, loading = null, pushTimer = 0;
const pending = {};
const listeners = new Set();
const state = {ready: false, user: null, name: null, owner: false, callback: null};   // owner: may see the site's traffic

// Dates ----------------------------------------------------------------------------------------
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const dateOf = day => new Date(day + 'T12:00:00');
const shift = (day, n) => { const d = dateOf(day); d.setDate(d.getDate() + n); return iso(d); };
const start = game => (game && CONFIG.starts[game]) || CONFIG.launch;
const number = (day, game) => Math.round((dateOf(day) - dateOf(start(game))) / 864e5) + 1;
const dayOf = (n, game) => shift(start(game), n - 1);
const pretty = (day, long) => dateOf(day).toLocaleDateString('en-GB', long ? {weekday: 'long', day: 'numeric', month: 'long'} : {day: 'numeric', month: 'short'});
function untilTomorrow() {
  const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const m = Math.max(1, Math.round((next - now) / 6e4));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

// Loading and session --------------------------------------------------------------------------
const hasStoredSession = () => { try { return !!localStorage.getItem(AUTH_KEY); } catch (e) { return false; } };
// A session that has run out is renewed on the spot. Without a connection the library would go on trying for 25 seconds, so look first.
const spent = () => { try { return JSON.parse(localStorage.getItem(AUTH_KEY)).expires_at * 1000 < Date.now() + 9e4; } catch (e) { return false; } };
async function renewable() {
  if (!spent()) return;
  try { await Promise.race([fetch(`${CONFIG.url}/auth/v1/health?apikey=${CONFIG.key}`, {mode: 'no-cors', cache: 'no-store'}), new Promise((ok, no) => setTimeout(no, 8000))]); }
  catch (e) { throw new Error(friendly()); }
}
const isCallback = () => /(^|[#&])(access_token|error_description|error_code)=/.test(location.hash);

function emit() { listeners.forEach(fn => { try { fn(state); } catch (e) { console.error(e); } }); }
function on(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function script(src) {
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = () => fail(new Error(friendly()));
    document.head.appendChild(s);
  });
}

function setUser(session) {
  const u = session && session.user;
  const was = state.user && state.user.id;
  state.user = u ? {id: u.id, email: u.email || u.new_email || '', guest: !!u.is_anonymous} : null;
  if (!u || u.id !== was) { state.name = null; state.owner = false; }
}

// Whoever is signed in here, guests too. A session that couldn't be renewed stays in the browser for when there's a connection again,
// so that's an error and not “nobody”: for nobody the next step is a new guest, who would take its place.
async function whoever() {
  await renewable();
  client.auth.lastRefreshFailure = null;   // the library waits a minute after a failure, but somebody has just asked
  const {data} = await client.auth.getSession();
  if (!data.session && hasStoredSession()) throw new Error(friendly());
  return data.session;
}

function load() {
  if (loading) return loading;
  let linking = false;
  try { linking = sessionStorage.getItem(LINK_KEY) === '1'; sessionStorage.removeItem(LINK_KEY); } catch (e) {}
  if (isCallback()) {
    const p = new URLSearchParams(location.hash.slice(1));
    state.callback = p.get('error_description') ? {error: p.get('error_description').replace(/\+/g, ' '), code: p.get('error_code') || ''} : {ok: true};
  }
  loading = (async () => {
    await renewable();
    if (!window.supabase) await script(CONFIG.lib);
    client = client || window.supabase.createClient(CONFIG.url, CONFIG.key, {
      auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit'}
    });
    // A guest tried to add a Google account that already has a Corkboard account of its own:
    // sign in to that account instead, as the email form does for an email that is taken.
    const cb = state.callback;
    if (linking && cb && cb.error && /already|exist/i.test(cb.code + ' ' + cb.error)) {
      state.callback = null;
      const {error} = await client.auth.signInWithOAuth({provider: 'google', options: {redirectTo: location.origin + location.pathname}});
      if (!error) return new Promise(() => {});   // on the way to Google
      state.callback = {error: friendly(error), code: ''};
    }
    const session = await whoever();
    setUser(session);
    if (state.callback && state.callback.ok && !session) state.callback = {error: 'That sign-in link didn’t work. Send yourself a new one.'};
    state.ready = true;
    client.auth.onAuthStateChange((event, session) => {
      const before = state.user && state.user.id + state.user.guest;
      setUser(session);
      if ((state.user && state.user.id + state.user.guest) !== before) {
        emit();
        if (state.user && !state.user.guest) setTimeout(() => { profile().catch(() => {}); syncPractice(); }, 0);
      }
    });
    if (state.user && !state.user.guest) { await profile().catch(() => {}); await syncPractice(); }
    emit();
    return client;
  })();
  loading.catch(() => { loading = null; });
  return loading;
}
addEventListener('online', () => { if (!state.ready && hasStoredSession()) load().catch(() => {}); });

// Where to go after a sign-in link brings the player back.
function afterSignIn() {
  let h = '';
  try { h = localStorage.getItem(NEXT_KEY) || ''; localStorage.removeItem(NEXT_KEY); } catch (e) {}
  return /^[a-z0-9-]+$/.test(h) ? h : 'account';
}

function friendly(err) {
  const m = (err && (err.message || err.error_description)) || '';
  if (!m || /fetch|network|offline|load failed/i.test(m)) return 'Couldn’t reach Corkboard. Check your connection and try again.';
  if (/rate limit|too many/i.test(m)) return 'Too many tries just now. Wait a few minutes and try again.';
  if (/not authorized|email address not authorized/i.test(m)) return 'Email sign-in isn’t open to everyone yet. You can still play as a guest.';
  return m;
}

async function guest() {
  await load();
  if (state.user) return state.user;
  let session = await whoever();
  if (!session) {
    const {data, error} = await client.auth.signInAnonymously();
    if (error) throw new Error(friendly(error));
    session = data.session;
  }
  setUser(session);
  emit();
  return state.user;
}

// call() needs the client already made; rpc() loads it first (and so must not be used inside load()).
async function call(fn, args = {}) {
  if (state.user) await whoever();   // or the library would ask as nobody
  const {data, error} = await client.rpc(fn, args);
  if (error) throw new Error(friendly(error));
  return data;
}
async function rpc(fn, args = {}, needUser = true) {
  await load();
  if (needUser) await guest();
  return call(fn, args);
}

async function profile() {
  if (!client || !state.user) return null;
  const p = await call('my_profile');
  state.name = p && !p.guest ? p.name : null;
  state.owner = !!(p && p.owner);
  emit();
  return p;
}

async function setName(name) {
  const p = await rpc('set_display_name', {p_name: name});
  state.name = p.name;
  emit();
  return p;
}

// Email link: a guest keeps their results by adding an email; anyone else gets a sign-in link. The email also has a code in it,
// for whoever reads it on another device, or plays in the app.
async function sendLink(email, next) {
  await load();
  try { localStorage.setItem(NEXT_KEY, next || 'account'); } catch (e) {}
  const emailRedirectTo = site.native ? 'https://corkboard.games/' : location.origin + location.pathname;
  if (state.user && state.user.guest) {
    const {error} = await client.auth.updateUser({email}, {emailRedirectTo});
    if (!error) return {kept: true};
    if (error.code !== 'email_exists' && !/already/i.test(error.message || '')) throw new Error(friendly(error));
  }
  const {error} = await client.auth.signInWithOtp({email, options: {emailRedirectTo, shouldCreateUser: true}});
  if (error) throw new Error(friendly(error));
  return {kept: false};
}

// kept: what sendLink answered. A guest's code confirms the new address, and any other signs in.
async function useCode(email, token, kept) {
  await load();
  const {data, error} = await client.auth.verifyOtp({email, token, type: kept ? 'email_change' : 'email'});
  if (error) throw new Error(/expired|invalid/i.test(error.message || '') ? 'That code isn’t right, or it has run out. Check the email, or send yourself a new one.' : friendly(error));
  try { localStorage.removeItem(NEXT_KEY); } catch (e) {}
  setUser(data.session);
  emit();
}

// Google: a guest adds it to their own account, so their results come along; anyone else signs in.
async function google(next) {
  await load();
  try { localStorage.setItem(NEXT_KEY, next || 'account'); } catch (e) {}
  const opts = {redirectTo: location.origin + location.pathname};
  const linking = !!(state.user && state.user.guest);
  if (linking) try { sessionStorage.setItem(LINK_KEY, '1'); } catch (e) {}
  const {error} = linking
    ? await client.auth.linkIdentity({provider: 'google', options: opts})
    : await client.auth.signInWithOAuth({provider: 'google', options: opts});
  if (error) {
    try { sessionStorage.removeItem(LINK_KEY); } catch (e) {}
    throw new Error(friendly(error));
  }
}

function noBell() { try { const b = JSON.parse(localStorage.getItem('mp-bell')); localStorage.removeItem('mp-bell'); return b && b.token; } catch (e) { return ''; } }
async function signOut() {
  await load();
  await flush();
  // This browser's notifications (mp/bell.js) were for the player who is leaving
  const bell = noBell();
  if (bell) await call('drop_device', {p_token: bell}).catch(() => {});
  await client.auth.signOut({scope: 'local'});
  setUser(null);
  emit();
}

async function deleteAccount() {
  await rpc('delete_my_account');
  noBell();
  await client.auth.signOut({scope: 'local'}).catch(() => {});
  setUser(null);
  emit();
}

async function myData() {
  const data = await rpc('my_data');
  return Object.assign({exported: new Date().toISOString(), email: state.user ? state.user.email : ''}, data);
}

// Practice progress follows a signed-in player ----------------------------------------------
const keyOf = id => site.games && site.games[id] && site.games[id].key;
function readLocal(id) { try { const s = JSON.parse(localStorage.getItem(keyOf(id))); return s && typeof s === 'object' ? s : null; } catch (e) { return null; } }
function score(x) {
  if (!x || typeof x !== 'object') return -1;
  if (x.status === 'won') return 1001;
  if (x.status === 'lost') return 1000;
  return Array.isArray(x.guesses) ? x.guesses.length : 0;
}
function merge(local, remote) {
  const a = local && local.games && typeof local.games === 'object' ? local.games : {};
  const b = remote && remote.games && typeof remote.games === 'object' ? remote.games : {};
  const games = {};
  new Set([...Object.keys(a), ...Object.keys(b)]).forEach(n => { games[n] = score(b[n]) > score(a[n]) ? b[n] : a[n]; });
  const current = local && Number.isInteger(local.current) ? local.current : remote && Number.isInteger(remote.current) ? remote.current : 0;
  return {current, games};
}
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

async function syncPractice() {
  if (!client || !state.user || state.user.guest) return [];
  const {data, error} = await client.from('saves').select('game,data');
  if (error) return [];
  const changed = [];
  for (const id of GAMES) {
    if (!keyOf(id)) continue;
    const local = readLocal(id), row = (data || []).find(r => r.game === id), remote = row ? row.data : null;
    if (!local && !remote) continue;
    const merged = merge(local, remote);
    if (!same(merged, local)) {
      try { localStorage.setItem(keyOf(id), JSON.stringify(merged)); changed.push(id); } catch (e) {}
    }
    if (!same(merged, remote)) pending[id] = merged;
  }
  await flush();
  if (changed.length && site.onSynced) site.onSynced(changed);
  return changed;
}

// Called by the site whenever a game saves; uploads a moment later, or straight away when the page is hidden.
// Only games the database takes are sent (public.saves checks the ID), so a game still being tried out never
// spoils the upload of the others.
function queueSave(id, data) {
  if (!state.user || state.user.guest || !data || !GAMES.includes(id)) return;
  pending[id] = data;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(flush, 2500);
}
async function flush() {
  clearTimeout(pushTimer);
  const ids = Object.keys(pending);
  if (!ids.length || !client || !state.user || state.user.guest) return;
  const {data} = await client.auth.getSession();
  const token = data.session && data.session.access_token;
  if (!token) return;
  const rows = ids.map(id => ({user_id: state.user.id, game: id, data: pending[id], updated_at: new Date().toISOString()}));
  ids.forEach(id => delete pending[id]);
  try {
    const r = await fetch(`${CONFIG.url}/rest/v1/saves?on_conflict=user_id,game`, {
      method: 'POST',
      keepalive: JSON.stringify(rows).length < 60000,
      headers: {apikey: CONFIG.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal'},
      body: JSON.stringify(rows)
    });
    if (!r.ok) throw new Error(String(r.status));
  } catch (e) {
    rows.forEach(r => { if (!pending[r.game]) pending[r.game] = r.data; });
  }
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

// How each daily was played -------------------------------------------------------------------
// After every guess: how long it had taken, how far the player had got and how many mistakes they'd made. It's kept in this browser,
// and goes nowhere unless they join a game of Beat My Daily, where their friends race it. The clock stops while the page is closed or
// out of sight. Nothing here can get in the way of the puzzle itself.
const runs = (() => {
  const KEY = 'corkboard-runs-v1', KEEP = 28, safe = fn => (...a) => { try { return fn(...a); } catch (e) { return null; } };
  let on = null;   // the daily whose clock is ticking on this page: {key, from}
  const read = () => { const x = JSON.parse(localStorage.getItem(KEY) || '{}'); return x && typeof x === 'object' ? x : {}; };
  const write = all => { const keys = Object.keys(all).sort(); keys.slice(0, Math.max(0, keys.length - KEEP)).forEach(k => delete all[k]); localStorage.setItem(KEY, JSON.stringify(all)); };
  const mine = (all, key) => (all[key] && state.user && all[key].u === state.user.id ? all[key] : null);
  const far = s => (s.game === 'thread-the-needle' ? s.thread.length - 1 : s.solved.length);
  // The time so far goes into the record, and the clock starts again from now, or stops
  const tick = (all, run, go) => { if (on && on.from) run.ms += Date.now() - on.from; if (on) on.from = go ? Date.now() : 0; };
  const opened = safe((game, day, s) => {
    const key = `${day}/${game}`, all = read();
    if (on && mine(all, on.key)) { tick(all, all[on.key], false); write(all); }
    on = null;
    if (!s || s.status !== 'play') return;
    const last = (mine(all, key) || {log: []}).log.slice(-1)[0] || [0, 0, 0], same = last[1] === far(s) && last[2] === s.mistakes;
    if (!mine(all, key) && same) all[key] = {u: state.user.id, ms: 0, log: []};
    else if (!same) delete all[key];   // some of it was played on another device, so there's no knowing how long that took
    write(all);
    if (all[key]) on = {key, from: document.visibilityState === 'hidden' ? 0 : Date.now()};
  });
  const guessed = safe((game, day, s) => {
    const key = `${day}/${game}`, all = read(), run = mine(all, key);
    if (!on || on.key !== key || !run || s.result === 'already') return;
    tick(all, run, true);
    run.log.push([run.ms, far(s), s.mistakes, s.status]);
    write(all);
    if (s.status !== 'play') on = null;
  });
  const pause = safe(go => { if (!on) return; const all = read(), run = mine(all, on.key); if (!run) return; if (go) { if (!on.from) on.from = Date.now(); } else { tick(all, run, false); write(all); } });
  addEventListener('visibilitychange', () => pause(document.visibilityState !== 'hidden'));
  addEventListener('pagehide', () => pause(false));
  return {
    opened, guessed,
    // {log: [[ms, how far, mistakes, status]], ms: the time so far}, or null if this browser hasn't seen all of it
    get: safe((game, day) => { const key = `${day}/${game}`, run = mine(read(), key); return run ? {log: run.log, ms: run.ms + (on && on.key === key && on.from ? Date.now() - on.from : 0)} : null; })
  };
})();

// Daily puzzles -------------------------------------------------------------------------------
const daily = {
  get: (game, day) => rpc('get_daily', {p_game: game, p_day: day}).then(s => { runs.opened(game, day, s); return s; }),
  guess: (game, day, words) => rpc('submit_guess', {p_game: game, p_day: day, p_words: words}).then(s => { runs.guessed(game, day, s); return s; }),
  days: game => rpc('daily_days', {p_game: game}),
  board: (game, day) => rpc('leaderboard', {p_game: game, p_day: day}, false),
  allTime: game => rpc('leaderboard_all', {p_game: game}, false),
  week: (game, day) => rpc('leaderboard_week', {p_game: game, p_day: day}, false),
  stats: () => rpc('my_stats')
};

site.cloud = {
  CONFIG, state, on, load, whoever, guest, rpc, client: () => client, profile, setName, sendLink, useCode, google, signOut, deleteAccount, myData,
  queueSave, flush, syncPractice, daily, runs, afterSignIn, hasStoredSession, isCallback, friendly,
  dates: {today, shift, number, dayOf, start, pretty, untilTomorrow, launch: CONFIG.launch}
};
})();

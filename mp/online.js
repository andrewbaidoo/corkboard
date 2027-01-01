/* The other players on corkboard.games. Every change to a match is saved with play_match in the database (see "Playing with
   friends" in supabase/schema.sql), which answers with whatever else is new. It then goes out over a live channel, so the
   others have it straight away. A page that missed something, or can't use the channel, asks the database again. */
(() => {
'use strict';
const mp = window.mp, cloud = window.Corkboard.cloud, {Match, LATELY, SEATS, TAB, tab, note, copy} = mp;
// In the app too, a link goes to the website, where anybody can open it
const HOME = location.hostname === 'corkboard.games' || window.Corkboard.native ? 'https://corkboard.games/multiplayer' : location.origin + location.pathname;
window.MP_HOME = HOME;
mp.words = {
  intro: ['Seven games to play with other people. They’re new, so if something breaks or doesn’t seem fair, write to ', mp.el('a', {href: 'mailto:hello@corkboard.games'}, 'hello@corkboard.games'), ' and tell us.'],
  share: true,
  invite: `Anyone with the link can join. They can also go to ${HOME.replace(/^https?:\/\//, '')} and type the two words above.`,
  sit: 'That didn’t work. Try again in a moment.',
  lost: 'Lost the connection. Trying again…'
};
const wait = ms => new Promise(r => setTimeout(r, ms));
// Anybody with the two words can speak on the channel, so look at what they say before believing it.
const obj = x => !!x && typeof x === 'object' && !Array.isArray(x), all = (x, ok) => x === undefined || (obj(x) && Object.values(x).every(ok));
const fair = n => obj(n) && Number.isInteger(n.v) && Number.isInteger(n.since) && (n.head === undefined || obj(n.head)) && all(n.seats, x => x === null || obj(x)) && all(n.claims, obj);
let client = null, pass = {};
async function ready() { await cloud.guest(); client = cloud.client(); }
// Phones lose their connection for a second or two all the time, so getting into a game doesn't give up at the first try.
const keenly = async fn => { for (let t = 0; ; t++) { try { return await fn(); } catch (e) { if (e.no || e.message === 'missing' || t > 3 || navigator.onLine === false) throw e; await wait(300 * 2 ** t); } } };
// The player's token, kept until a minute before it runs out
async function token() {
  if (!(pass.until > Date.now())) { const s = await cloud.whoever().catch(() => { throw new Error('offline'); }); pass = s ? {key: s.access_token, until: s.expires_at * 1000 - 60000} : {}; }
  return pass.key || cloud.CONFIG.key;
}

// One call to the database. It finishes even if the page is being closed. nobody: without an account, for a page that's only looking.
async function ask(fn, args, nobody) {
  const key = nobody ? '' : await token(), body = JSON.stringify(args);
  const r = await fetch(`${cloud.CONFIG.url}/rest/v1/rpc/${fn}`, {method: 'POST', keepalive: body.length < 60000, body,
    headers: {apikey: cloud.CONFIG.key, ...(key ? {Authorization: `Bearer ${key}`} : {}), 'Content-Type': 'application/json'}});
  const out = await r.json().catch(() => null);
  if (r.ok) return out;
  if (r.status === 401) pass = {};
  // The database's own refusals are written for people to read. Asking again won't change them, unless it was only too much at once.
  const says = out && out.code === 'P0001' ? out.message : '';
  throw Object.assign(new Error(says || 'offline'), {no: !!says && !/at once/.test(says)});
}

class Online extends Match {
  constructor(code) {
    super(code, false);
    this.v = 0; this.base = {head: {}, seats: {}, claims: {}}; this.yours = [];
    this.queue = []; this.flying = []; this.tries = 0; this.trouble = null; this.linked = false; this.told = {}; this.seen = {}; this.due = {}; this.asked = this.moved = Date.now();
  }
  // ---------- what the database knows ----------
  // Take in everything that changed between n.since and n.v. False if this page missed something before that.
  take(n) {
    if (n.yours) this.yours = n.yours;
    if (n.v <= this.v) return true;
    if (n.since > this.v) return false;
    const b = this.base;
    if (n.head) b.head = n.head;
    SEATS.forEach(s => {
      if (!n.seats || !(s in n.seats)) return;
      const now = n.seats[s], was = b.seats[s] || {};
      // Nobody else writes in a player's seat, so if it changed, they're here. Once the channel has shown them, it knows better, unless they say they've lost it.
      if (now && this.v && s !== this.me && !now.bot && (!this.seen[s] || now.on !== was.on)) this.sign(s);
      if (now) b.seats[s] = now; else { delete b.seats[s]; this.seen[s] = false; }
    });
    Object.assign(b.claims, n.claims || {});
    this.v = n.v;
    this.moved = Date.now();
    return true;
  }
  // The channel takes a moment to say that somebody has sat down, and on some networks it never does. What they do says it too, for a while.
  sign(s) {
    this.signs[s] = Date.now();
    clearTimeout(this.due[s]);
    this.due[s] = setTimeout(() => { if (this.gone || this.here(s)) return; [...this.ears].forEach(f => f(s, {})); this.tell(); }, LATELY + 50);
  }
  // What this page shows: that, with our own changes that are still on their way laid on top
  lay() {
    const b = this.base, head = {...b.head}, seats = {...b.seats};
    [...this.flying, ...this.queue].forEach(o => { if (o.do === 'head') Object.assign(head, o.data); else if (o.do === 'seat') seats[o.id] = o.data; else if (o.do === 'leave') delete seats[o.id]; });
    this.head = head; this.seats = seats; this.claims = {...b.claims};
    this.tell();
  }
  async play(todo) {
    this.asked = Date.now();
    const since = this.v, n = await ask('play_match', {p_code: this.code, p_since: since, p_do: todo});
    if (n.missing) throw Object.assign(new Error('missing'), {no: true});
    if (n.v < since) {   // this page was told about changes that never happened, so start again from what's really there
      const all = await ask('play_match', {p_code: this.code, p_since: 0, p_do: []});
      if (!all.missing) { this.v = 0; this.base = {head: {}, seats: {}, claims: {}}; this.take(all); }
      return n;
    }
    this.take(n);
    if (todo.length && n.v > since) this.shout('news', {v: n.v, since, head: n.head, seats: n.seats, claims: n.claims});
    return n;
  }
  // Is there anything new?
  async look() {
    if (this.looking) { this.again = true; return; }
    this.looking = true;
    try { do { this.again = false; await this.play([]); } while (this.again); if (!this.gone) this.lay(); } catch (e) { if (e.message === 'missing') this.missing = true; throw e; } finally { this.looking = false; }
  }
  // ---------- our own changes ----------
  write(seat) { this.push({do: 'seat', id: seat, data: this.seats[seat]}); }
  writeHead(patch) { this.push({do: 'head', data: copy(patch)}); }
  erase(seat) { this.push({do: 'leave', id: seat}); }
  // Only the newest version of a seat needs sending, so changes that pile up while one is on its way go together.
  push(o) {
    const i = this.queue.findIndex(q => q.do === 'head' ? o.do === 'head' : q.id === o.id);
    if (i < 0) this.queue.push(o); else this.queue[i] = o.do === 'head' ? {do: 'head', data: {...this.queue[i].data, ...o.data}} : o;
    Promise.resolve().then(() => this.send());
  }
  async send() {
    if (this.busy) return;
    this.busy = true;
    while (this.queue.length) {
      this.flying = this.queue.splice(0, 40);
      try { await this.play(this.flying); this.flying = []; this.tries = 0; this.trouble = null; }
      catch (e) {
        const mine = this.flying;
        this.flying = [];
        if (e.no) { console.error(e.message); this.look().catch(() => {}); }   // refused: go back to what the database has
        else {
          const later = this.queue;
          this.queue = mine;
          later.forEach(o => this.push(o));
          if (++this.tries > 2) this.trouble = 'lost';
          if (this.gone && this.tries > 3) break;
          this.tell();
          await wait(Math.min(8000, 500 * 2 ** this.tries) + Math.random() * 400);
        }
      }
      if (!this.gone) this.lay();
    }
    this.busy = false;
  }
  race() {}   // who has what comes with the rest of the news
  // First come, first served. If the answer got lost on the way, the claim's own mark says whether it was ours.
  async claim(id, by, data) {
    const mark = TAB + mp.rnd(1e6);
    for (let t = 0; t < 4 && !this.gone; t++) {
      if (this.claims[id]) return this.claims[id].mark === mark;
      try { const n = await this.play([{do: 'claim', id, data: {...copy(data || {}), by, at: Date.now(), mark}}]); this.lay(); return n.did[0] || (this.claims[id] || {}).mark === mark; }
      catch (e) { if (e.no) return false; await wait(400 * (t + 1)); }
    }
    return false;
  }
  async sit(name, max) {
    const n = await this.play([{do: 'sit', data: {name, at: Date.now()}, max}]), seat = n.did[0];
    if (seat) { this.lay(); this.settle(seat); }
    return seat;
  }
  settle(seat) {
    this.me = seat;
    tab.set('mp-seat-' + this.code, seat);
    note(this.code, this.head.game, seat);
    if (this.linked) this.ch.track({seat}).catch(() => {});
    this.tell();
  }
  // ---------- the live channel: news as it happens, who has the page open, and what they are tapping ----------
  listen() {
    const ch = this.ch = client.channel('match:' + this.code, {config: {broadcast: {self: false}, presence: {key: TAB}}});
    ch.on('broadcast', {event: 'news'}, ({payload: n}) => { if (!fair(n)) return; if (this.take({v: n.v, since: n.since, head: n.head, seats: n.seats, claims: n.claims})) this.lay(); else this.look().catch(() => {}); });
    ch.on('broadcast', {event: 'tap'}, ({payload: x}) => { if (obj(x) && SEATS.includes(x.seat) && x.seat !== this.me && obj(x.live)) this.tapped(x.seat, {...x.live, here: true}); });
    ch.on('presence', {event: 'sync'}, () => this.who());
    ch.on('presence', {event: 'join'}, () => Object.keys(this.told).forEach(s => this.shout('tap', {seat: s, live: this.live[s]})));   // tell whoever just arrived
    ch.subscribe(status => {
      const was = this.linked;
      this.linked = status === 'SUBSCRIBED';
      if (this.linked) { if (this.me) ch.track({seat: this.me}).catch(() => {}); this.look().catch(() => {}).then(() => this.shout('news', {v: this.v, since: this.v})); }   // whatever was saved before the channel was there, such as taking a seat, the others hear about now
      else if (was) { this.met = false; this.tell(); }
    });
    // The channel can lose a message, so ask now and then, and more often when one of us isn't on it. Less when nothing happens.
    const apart = () => !this.linked || SEATS.some(s => s !== this.me && !this.near(s) && this.here(s));
    const every = () => (apart() ? 2500 : 8000) * (Date.now() - this.moved > 600000 ? 4 : 1);
    let up = Date.now(), said = 0;
    const tick = setInterval(() => {
      if (this.linked) up = Date.now();
      if (document.visibilityState === 'hidden' || this.busy || this.looking) return;
      // Without the channel the others can't see that this page is open, so it leaves a note in its own seat now and then
      if (this.me && Date.now() - up > 5000 && Date.now() - said > 9000) { said = Date.now(); this.put({on: said}); return; }
      if (Date.now() - this.asked < every()) return;
      this.look().then(() => { if (this.trouble && !this.queue.length) { this.trouble = null; this.tell(); } }, () => {});
    }, 500);
    const back = () => { if (document.visibilityState !== 'hidden') this.look().catch(() => {}); };
    document.addEventListener('visibilitychange', back);
    addEventListener('online', back);
    this.off.push(() => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', back);
      removeEventListener('online', back);
      ch.untrack().catch(() => {});
      // Changes that are still on their way get told to the others before the line goes dead
      const end = t => { if (t && (this.busy || this.queue.length)) setTimeout(end, 200, t - 1); else { this.linked = false; client.removeChannel(ch); } };
      end(20);
    });
  }
  shout(event, payload) { if (this.linked && this.ch) this.ch.send({type: 'broadcast', event, payload}).catch(() => {}); }
  tapped(seat, x) { this.live[seat] = x; [...this.ears].forEach(f => f(seat, x)); }
  who() {
    const on = new Set(Object.values(this.ch.presenceState()).flat().map(p => p.seat));
    let news = !this.met;
    this.met = true;
    SEATS.forEach(s => {
      if (on.has(s)) this.seen[s] = true;
      if (s === this.me || !!(this.live[s] && this.live[s].here) === on.has(s)) return;
      news = true;
      if (on.has(s)) this.tapped(s, {...this.live[s], here: true}); else { delete this.live[s]; this.signs[s] = 0; [...this.ears].forEach(f => f(s, {})); }
    });
    if (news) this.tell();
  }
  near(seat) { return this.linked && !!(this.live[seat] && this.live[seat].here); }
  get sighted() { return this.linked && !!this.met; }   // can this page see who else is here?
  // What somebody is tapping changes quickly, so it goes out at most ten times a second.
  sayAs(seat, patch) {
    super.sayAs(seat, patch);
    const t = this.told[seat] = this.told[seat] || {};
    if (t.timer) { t.more = true; return; }
    this.shout('tap', {seat, live: this.live[seat]});
    t.timer = setTimeout(() => { t.timer = 0; if (t.more && !this.gone) { t.more = false; this.sayAs(seat, {}); } }, 100);
  }
}

// For the games that ask the database for more than a match. mp.ask makes a guest account first if there's no account yet; mp.peek doesn't.
mp.ask = async (fn, args = {}) => { await keenly(ready); return keenly(() => ask(fn, args)); };
mp.peek = async (fn, args = {}) => {
  if (cloud.hasStoredSession()) { await keenly(() => cloud.load()); client = cloud.client(); if (cloud.state.user) return keenly(() => ask(fn, args)); }
  return keenly(() => ask(fn, args, true));
};

mp.create = async (game, name, data) => {
  try { await keenly(ready); } catch (e) { throw new Error('offline'); }
  for (let t = 0; t < 12; t++) {
    const code = mp.newCode();
    let n;
    try { n = await keenly(() => ask('start_match', {p_code: code, p_head: {game, seed: mp.rnd(1e9), at: Date.now(), ...(data || {})}, p_seat: {name, at: Date.now()}})); }
    catch (e) { throw Object.assign(new Error('offline'), {say: e.no ? e.message : ''}); }
    if (!n) continue;   // those two words are taken
    const m = new Online(code);
    m.take(n);
    m.lay();
    m.listen();
    m.settle('a');
    return m;
  }
  throw new Error('busy');
};
mp.open = async code => {
  try { await keenly(ready); } catch (e) { throw new Error('offline'); }
  const m = new Online(code);
  try { await keenly(() => m.look()); } catch (e) { m.close(); throw new Error(e.message === 'missing' ? 'missing' : 'offline'); }
  m.listen();
  const here = tab.get('mp-seat-' + code);
  if (here && m.yours.includes(here)) m.settle(here);
  else if (m.yours.length) m.maybe = m.yours[0];   // this player already has a seat; the page asks which one this tab is
  return m;
};
})();

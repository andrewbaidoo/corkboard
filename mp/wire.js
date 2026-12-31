/* One match, shared between devices.
   A match has a head (which game, the round) and a seat for each player. Players write only to their own seat, so nobody can
   overwrite anybody else, and what a game shows is worked out from all the seats together. A match against Corkboard stays
   in this browser. How a match reaches the other players is in another file, which sets mp.create and mp.open. */
(() => {
'use strict';
const mp = window.mp = window.mp || {};
const spare = {};   // when the browser won't keep anything
const keep = mp.keep = {
  get(k) { try { const v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); } catch (e) { return k in spare ? spare[k] : null; } },
  set(k, v) { spare[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  drop(k) { delete spare[k]; try { localStorage.removeItem(k); } catch (e) {} }
};
const tab = {   // this tab only, so two tabs can sit in two seats
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return spare['t:' + k] || null; } },
  set(k, v) { spare['t:' + k] = v; try { sessionStorage.setItem(k, v); } catch (e) {} }
};
const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const copy = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const TAB = Math.random().toString(36).slice(2, 10);   // tells two tabs of one browser apart when both reach for the same thing
const later = (p, ms, other) => Promise.race([p, new Promise(r => setTimeout(r, ms, other))]);
mp.rnd = rnd;
mp.copy = copy;
// The same numbers from the same seed on every device
mp.dice = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
mp.shuffle = (list, roll = Math.random) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// A match is named by two words that are easy to read out.
const FIRST = 'amber bouncy brave bright brisk bumpy busy calm cheeky chilly clever cloudy cosy crisp curly daring dizzy dusty eager early fancy fluffy foggy frosty fuzzy gentle giant glossy golden graceful happy hidden humble icy jazzy jolly keen kind lazy little lively lucky mellow merry mighty minty misty muddy neat nimble noisy orange peachy playful plucky polite proud purple quick quiet rainy rapid rosy rusty salty sandy scarlet shiny silent silver sleepy sly smooth snowy sparkly speedy spicy spotty starry stripy sunny swift tidy tiny velvet warm wavy wild windy witty wobbly yellow zesty zippy'.split(' ');
const SECOND = 'acorn anchor apron badger bagel balloon bamboo banjo basket beacon beaver biscuit blanket bucket button cactus camel candle canoe canyon carrot castle cherry clover cobweb comet compass cookie cricket crumpet cushion daisy dolphin donkey doughnut dragon falcon feather fiddle flamingo garden giraffe goose guitar hammock hamster harbour hedgehog helmet igloo island jacket kettle kitten koala ladder lantern lemon llama lobster magnet mango marble meadow mitten monkey muffin noodle octopus olive otter paddle pancake panda parrot pebble pelican pencil penguin pepper piano pickle pigeon pirate pocket potato pretzel pudding pumpkin puzzle rabbit raccoon radish ribbon robin rocket saddle sailor sandal scarf scooter seagull shadow skittle spanner sparrow squid sunset teapot thimble tiger toffee tomato tractor trumpet tulip turnip turtle umbrella violin waffle walnut walrus whistle willow window yogurt zebra zipper'.split(' ');
mp.newCode = () => FIRST[rnd(FIRST.length)] + '-' + SECOND[rnd(SECOND.length)];
mp.isCode = c => { const [a, b, x] = String(c).split('-'); return !x && FIRST.includes(a) && SECOND.includes(b); };
mp.sayCode = c => String(c).replace('-', ' ');

const LATELY = 25000;   // how long something a player did counts as them being here, when the live channel hasn't said so

class Match {
  constructor(code, local) {
    this.code = code; this.local = local; this.head = {}; this.seats = {}; this.live = {}; this.me = null; this.fns = new Set(); this.ears = new Set(); this.off = []; this.gone = false; this.claims = {}; this.tried = {}; this.signs = {};
  }
  on(fn) { this.fns.add(fn); return () => this.fns.delete(fn); }
  hear(fn) { this.ears.add(fn); return () => this.ears.delete(fn); }
  tell() { if (!this.gone) [...this.fns].forEach(f => f(this)); }
  get mine() { return this.seats[this.me] || null; }
  others() { return Object.keys(this.seats).filter(s => s !== this.me).sort().map(s => ({id: s, ...this.seats[s]})); }
  put(patch) { this.putAs(this.me, patch); }
  drop(seat) { delete this.seats[seat]; this.erase(seat); this.tell(); }
  // Where this page stands among the people here: the first one in line does the shared chores, and the others step in if it doesn't.
  rank() { const s = Object.keys(this.seats).filter(x => !this.seats[x].bot && (x === this.me || this.here(x))).sort(); return Math.max(0, s.indexOf(this.me)); }
  putAs(seat, patch) { this.seats[seat] = {...(this.seats[seat] || {}), ...copy(patch)}; this.write(seat); this.tell(); }
  setHead(patch) { this.head = {...this.head, ...copy(patch)}; this.writeHead(patch); this.tell(); }
  // For what only one player should do, such as dealing the next round. If two of them press at the same moment, the first one's
  // goes ahead. If whoever that was has vanished without doing it, trying again a few seconds later goes ahead too.
  async once(id, fn) {
    if (this.local) { fn(); return; }
    const key = 'do-' + id, before = this.tried[key];
    if (before === true) return;   // already asking
    this.tried[key] = true;
    const mine = await this.claim(key, this.me, {});
    this.tried[key] = before || Date.now();
    if (!this.gone && (mine || (before && Date.now() - before > 4000))) fn();
  }
  say(patch) { this.sayAs(this.me, patch); }
  sayAs(seat, patch) { this.live[seat] = {...(this.live[seat] || {}), ...patch}; [...this.ears].forEach(f => f(seat, this.live[seat])); }
  here(seat) { return this.local || !this.sighted || !!(this.live[seat] && this.live[seat].here) || Date.now() - (this.signs[seat] || 0) < LATELY; }
  near(seat) { return false; }   // on the live channel together, so what they do shows up straight away
  get sighted() { return true; }
  close() { this.gone = true; this.off.forEach(f => { try { f(); } catch (e) {} }); this.off = []; this.fns.clear(); this.ears.clear(); }
}

// A match against Corkboard: everything stays here, and is kept so a reload carries on where it was.
class Solo extends Match {
  constructor(game, state) { super('solo', true); this.key = 'mp-solo-' + game; this.head = state.head; this.seats = state.seats; this.claims = state.claims || {}; this.me = 'a'; }
  write() { keep.set(this.key, {head: this.head, seats: this.seats, claims: this.claims}); }
  writeHead() { this.write(); }
  erase() { this.write(); }
  race() {}
  async claim(id, by, data) { if (this.claims[id]) return false; this.claims = {...this.claims, [id]: {by, at: Date.now(), ...data}}; this.write(); this.tell(); return true; }
}
mp.solo = (game, names, fresh) => {
  const was = keep.get('mp-solo-' + game);
  if (was && was.head && was.seats && !fresh) return new Solo(game, was);
  const seats = {a: {who: me(), name: mp.name() || 'You', at: Date.now()}};
  names.forEach((n, i) => { seats['bcdefgh'[i]] = {who: 'bot' + i, name: n, bot: true, at: Date.now()}; });
  const m = new Solo(game, {head: {game, seed: rnd(1e9), at: Date.now()}, seats});
  m.write();
  return m;
};
mp.hasSolo = game => { const s = keep.get('mp-solo-' + game); return !!(s && s.head); };
mp.endSolo = game => keep.drop('mp-solo-' + game);

function me() { let id = keep.get('mp-me'); if (!id) { id = Array.from({length: 12}, () => 'abcdefghijkmnpqrstuvwxyz23456789'[rnd(32)]).join(''); keep.set('mp-me', id); } return id; }
mp.name = n => { if (n !== undefined) keep.set('mp-name', n); return keep.get('mp-name') || ''; };
mp.games = () => keep.get('mp-games') || [];
const note = (code, game, seat) => keep.set('mp-games', [{code, game, seat, at: Date.now()}, ...mp.games().filter(g => g.code !== code)].slice(0, 12));
mp.forget = code => keep.set('mp-games', mp.games().filter(g => g.code !== code));
Object.assign(mp, {Match, LATELY, SEATS: 'abcdefgh'.split(''), TAB, me, tab, note, later});
})();

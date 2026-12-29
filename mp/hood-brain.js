/* The Hoodwinker: the rules that need no screen (whose words go in, who gets the blame), and how the computer players think. */
(() => {
'use strict';
const mp = window.mp = window.mp || {};
const one = a => a[Math.floor(Math.random() * a.length)], key = w => w.slice().sort().join('|');
/* The team's guess: the four words with the most backers. A tie goes to whoever has the last word this time.
   picks: {seat: [words]} */
function tally(picks, order, cap) {
  const by = {};
  Object.entries(picks).forEach(([s, ws]) => ws.forEach(w => { (by[w] = by[w] || []).push(s); }));
  const rank = w => by[w].length * 100 + (by[w].includes(cap) ? 50 : 0) - order.indexOf(w);
  const words = Object.keys(by).filter(w => order.includes(w)).sort((a, b) => rank(b) - rank(a)).slice(0, 4);
  return {words, by: Object.fromEntries(words.map(w => [w, by[w]]))};
}
function judge(b, words) { const c = [0, 0, 0, 0]; words.forEach(w => c[b.home[w]]++); return {ok: c.includes(4), near: c.includes(3), most: c.indexOf(Math.max(...c))}; }
// Words in a wrong guess that didn't belong with the rest of it
const astray = (b, words) => { const {most, ok} = judge(b, words); return ok ? [] : words.filter(w => b.home[w] !== most); };
// How bad it looks for somebody: making a wrong guess is worst, then backing a word that was wrong. Staying out of one looks good.
// Whoever had a word switched on them can't be the Hoodwinker.
function blame(b, log, seat) {
  return log.reduce((sum, g) => {
    if (g.sw) return sum - (g.cap === seat ? 9 : 0);
    if (g.ok) return sum;
    if (g.cap === seat) return sum + 1.25;
    const bad = astray(b, g.w), on = bad.filter(w => (g.by[w] || []).includes(seat)).length;
    return sum + (on ? .8 * on / bad.length : -.4);
  }, 0);
}
// The Hoodwinker's trick: one word of a right guess is changed for one that isn't
function trick(b, words, left) {
  const i = b.home[words[0]], pool = mp.shuffle(left.filter(w => !words.includes(w))).sort((x, y) => b.fits[y].includes(i) - b.fits[x].includes(i)), out = one(words);
  return {w: words.map(w => w === out ? pool[0] : w), out, put: pool[0]};
}
/* A computer player's four words. s: {b: board, left: words still out, log, picks: what the others have down, me: seat, wink: is this
   the Hoodwinker, mind: its own idea of where each word goes, kept between calls} */
function pick(s) {
  const {b, left, log, mind} = s, open = [0, 1, 2, 3].filter(i => left.some(w => b.home[w] === i)), fits = w => b.fits[w].filter(i => open.includes(i)), tried = log.map(g => key(g.w)), fresh = w => !tried.includes(key(w));
  const pins = w => Object.entries(s.picks).filter(([p, ws]) => p !== s.me && ws.includes(w)).length;
  // A decoy looks like the plain group first, and like its own only on a second look.
  left.forEach(w => { const f = fits(w), other = f.filter(i => i !== b.home[w]); if (!f.includes(mind[w])) mind[w] = other.length && Math.random() < .62 ? one(other) : b.home[w]; });
  // Somebody backing a word next to others makes you look at it again.
  const lean = open.map(i => left.reduce((n, w) => n + (fits(w).includes(i) ? pins(w) : 0), 0));
  left.forEach(w => { if (pins(w) && fits(w).length > 1) { const i = fits(w).slice().sort((x, y) => lean[y] - lean[x])[0]; if (Math.random() < .3 * pins(w)) mind[w] = i; } });
  const last = log[log.length - 1];
  let i, w;
  if (s.wink) {
    i = open.slice().sort((x, y) => (lean[y] - lean[x]) || (left.filter(q => fits(q).includes(y)).length - left.filter(q => fits(q).includes(x)).length) || Math.random() - .5)[0];
    const right = mp.shuffle(left.filter(q => b.home[q] === i)), sure = !s.cap && right.every(q => pins(q) >= 2);
    const bait = mp.shuffle(left.filter(q => b.home[q] !== i && (s.cap || fits(q).includes(i) || pins(q) > 0))).sort((x, y) => fits(y).includes(i) - fits(x).includes(i) || pins(y) - pins(x))[0];
    if (bait && !sure && Math.random() < (s.cap ? .8 : .7)) for (const out of right) { w = [...right.filter(q => q !== out), bait]; if (fresh(w)) return w; }
    return right;
  }
  if (last && !last.ok && last.near && Math.random() < .75) {   // three were right, so somebody has to come out
    const most = judge(b, last.w).most, seem = open.slice().sort((x, y) => last.w.filter(q => fits(q).includes(y)).length - last.w.filter(q => fits(q).includes(x)).length)[0];
    i = open.includes(seem) ? seem : most;
    const pool = left.filter(q => !last.w.includes(q) && fits(q).includes(i)).sort((x, y) => pins(y) - pins(x) || Math.random() - .5), outs = mp.shuffle(last.w).sort((x, y) => fits(y).length - fits(x).length || pins(x) - pins(y));
    for (const o of outs) for (const n of pool) { w = [...last.w.filter(q => q !== o), n]; if (fresh(w)) return w; }
  }
  const rate = open.map(j => { const c = left.filter(q => mind[q] === j); return {j, c, at: lean[j] * .35 + (c.length === 4 ? 1.6 : c.length > 4 ? .9 : -.6) + Math.random() * 1.7}; }).sort((x, y) => y.at - x.at);
  for (const r of rate) {
    const more = left.filter(q => mind[q] !== r.j && fits(q).includes(r.j)), pool = [...r.c.slice().sort((x, y) => pins(y) - pins(x) || Math.random() - .5), ...mp.shuffle(more)];
    for (let t = 0; t < 12 && pool.length >= 4; t++) { w = t ? mp.shuffle(pool).slice(0, 4) : pool.slice(0, 4); if (fresh(w)) return w; }
  }
  return mp.shuffle(left).slice(0, 4);
}
// Who a computer player points at
function point(b, log, table, me, wink) {
  return table.filter(s => s !== me).map(s => ({s, at: blame(b, log, s) + (Math.random() - .5) * (wink ? .3 : 1.3)})).sort((x, y) => y.at - x.at)[0].s;
}
// Whoever most people point at. A tie means they get away with it.
function named(votes) {
  const c = {};
  Object.values(votes).forEach(s => { c[s] = (c[s] || 0) + 1; });
  const r = Object.entries(c).sort((x, y) => y[1] - x[1]);
  return r.length && (r.length < 2 || r[0][1] > r[1][1]) ? r[0][0] : null;
}
mp.hood = {tally, judge, astray, blame, trick, pick, point, named};
})();

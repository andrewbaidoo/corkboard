/* Beat My Daily: the puzzles, and a stand-in for the site's server. On corkboard.games a daily's answers stay on the server, which
   checks every guess. Here the page does that itself and answers in the same way, so the real games run on it unchanged.
   These puzzles are stand-ins, so nothing from the real dailies is given away. */
(() => {
'use strict';
const mp = window.mp = window.mp || {};
const THREADS = [
  ['CHILD BIRTH DAY TIME FRAME WORK HORSE POWER HOUSE', 'WORK DAY|WORK HOUSE|HOUSE WORK'],
  ['SHOW TIME OUT BACK STREET CAR POOL SIDE WAYS', 'OUT SIDE|BACK SIDE|SIDE SHOW|SIDE CAR'],
  ['EAR SHOT GUN FIRE FLY WHEEL BASE LINE MAN', 'GUN SHOT|GUN MAN|FIRE BASE|FIRE MAN|WHEEL MAN|BASE MAN'],
  ['BUTTER CUP BOARD WALK WAY SIDE LINE UP SET', 'WALK UP|SIDE BOARD|SIDE WALK|SIDE WAY|UP SIDE|SET UP'],
  ['BALL PARK LAND FALL OUT POST MASTER CLASS ROOM', 'BALL ROOM|OUT LAND|OUT FALL|OUT CLASS']
];
const spread = (words, groups, roll) => { let o, n = 0; do o = mp.shuffle(words, roll); while (++n < 60 && [0, 1, 2, 3].some(r => groups.some(g => { const row = o.slice(r * 4, r * 4 + 4); return row.length === 4 && row.every(w => g.words.includes(w)); }))); return o; };
// How many different puzzles there are of each kind, and one of them. The same number and seed give the same board everywhere.
mp.puzzles = {
  count: {'red-herring': () => mp.boards.length, knot: () => mp.ties.length, 'thread-the-needle': () => THREADS.length, 'running-stitch': () => 1e6},
  get(game, n, seed) {
    const roll = mp.dice(seed * 31 + n + 7);
    if (game === 'red-herring') { const b = mp.boards[n]; return {groups: b.groups, board: spread(b.groups.flatMap(g => g.words), b.groups, roll)}; }
    if (game === 'knot') { const t = mp.ties[n]; return {groups: t.groups, board: spread(t.words, t.groups, roll)}; }
    if (game === 'thread-the-needle') { const [w, more] = THREADS[n], thread = w.split(' '); return {thread, joins: new Set([...thread.slice(1).map((x, i) => `${thread[i]}>${x}`), ...more.split('|').map(p => p.replace(' ', '>'))]), board: mp.shuffle(thread, roll)}; }
    // Running Stitch: one group whose order is in the words themselves, and three others that keep out of its way
    const S = mp.stitches, all = S.all, tricks = all.filter(g => g.kind === 'wordplay'), got = [tricks[Math.floor(roll() * tricks.length)]];
    for (const g of mp.shuffle(all.filter(x => x.kind !== 'wordplay'), roll)) { if (got.length < 4 && got.every(x => S.fit(x, g))) got.push(g); }
    const groups = got.map(g => ({name: g.name, words: g.words}));
    return {groups, board: spread(groups.flatMap(g => g.words), groups, roll)};
  }
};
/* One player's go at a puzzle. guess() answers the way submit_guess does on the site. log: guesses made before, [{t, w}], played back
   in. on(event) is told about every guess that counted: {t, w, f: groups or words so far, m: mistakes, s: 'play', 'won' or 'lost'} */
mp.desk = (game, p, {log = [], clock, on}) => {
  const tn = game === 'thread-the-needle';
  let solved = [], wrong = [], grid = [], mistakes = 0, status = 'play', thread = tn ? [p.thread[0]] : null;
  const has = (k, w) => p.groups[k].words.includes(w), free = () => [0, 1, 2, 3].filter(k => !solved.includes(k)), loose = () => (tn ? p.board.filter(w => !thread.includes(w)) : p.board.filter(w => free().some(k => has(k, w))));
  function state(result) {
    const board = loose(), out = {game, status, mistakes, board, wrong: wrong.slice(), ...(result ? {result} : {})}, over = status !== 'play';
    if (tn) { const end = thread[thread.length - 1]; return {...out, thread: thread.slice(), stuck: board.length > 0 && !board.some(w => p.joins.has(`${end}>${w}`)), ...(over ? {groups: {thread: p.thread.slice()}, grid: grid.map(x => x.slice())} : {})}; }
    return {...out, tied: board.filter(w => solved.some(k => has(k, w))), solved: solved.map(k => ({i: k, name: p.groups[k].name, words: p.groups[k].words.slice()})), ...(over ? {groups: p.groups.map(g => ({name: g.name, words: g.words.slice()})), grid: grid.map(x => x.slice())} : {})};
  }
  function apply(words) {
    if (status !== 'play') throw new Error('This puzzle is already finished');
    if (tn) {
      let w = words[0];
      if (w === '-') {
        if (thread.length < 2) throw new Error('The first card stays on');
        w = thread.pop();
        for (let i = grid.length - 1; i >= 0; i--) if (grid[i][0] === w && grid[i][1] === 1) { grid[i][1] = 2; break; }
        if (++mistakes > 3) status = 'lost';
        return 'unpicked';
      }
      const key = `${thread[thread.length - 1]}>${w}`;
      if (wrong.includes(key)) return 'already';
      if (p.joins.has(key)) { thread.push(w); grid.push([w, 1]); if (thread.length === p.thread.length) status = 'won'; return 'threaded'; }
      wrong.push(key); grid.push([w, 0]);
      if (++mistakes > 3) status = 'lost';
      return 'wrong';
    }
    const open = free(), hit = open.find(k => words.every(w => has(k, w))), rs = game === 'running-stitch', g = hit === undefined ? null : p.groups[hit].words;
    const swapped = rs && g && !words.every((w, i) => w === g[i]) && !words.every((w, i) => w === g[3 - i]), a = words.join('|'), b = words.slice().reverse().join('|');
    const key = swapped ? 'order:' + (a < b ? a : b) : words.slice().sort().join('|');
    if (wrong.includes(key)) return 'already';
    const cells = words.map(w => { const in_ = [0, 1, 2, 3].filter(k => has(k, w)); return game === 'knot' && in_.length === 2 ? 'k' : in_[0]; });
    grid.push(swapped ? [...cells, 's'] : cells);
    if (g && !swapped) { solved.push(hit); if (solved.length === 4) status = 'won'; return 'correct'; }
    wrong.push(key);
    if (++mistakes > 3) status = 'lost';
    return swapped ? 'order' : Math.max(...open.map(k => words.filter(w => has(k, w)).length)) === 3 ? 'one_away' : 'wrong';
  }
  const far = () => (tn ? thread.length - 1 : solved.length);
  log.forEach(x => { try { apply(x.w); } catch (e) {} });
  return {
    steps: tn ? p.thread.length - 1 : 4,
    async load() { return state(); },
    async guess(words) { await new Promise(r => setTimeout(r, 40)); const r = apply(words); if (r !== 'already' && on) on({t: clock(), w: words.slice(), f: far(), m: mistakes, s: status}); return state(r); },
    get status() { return status; }, get far() { return far(); }, get mistakes() { return mistakes; }
  };
};
})();

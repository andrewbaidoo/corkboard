/* Tourist Trap. One Hoodwink board with a bait in it, for anybody who has the link. Whoever set it sees how many people it caught.
   A trap goes to the database as numbers: which kit (mp/kits.js), which four words from each group, how they lie on the board and which
   one is the bait. So the kits have to stay in the order they're in, and their words too. The database works out how a try went from
   the guesses, and keeps everybody's first (set_trap, see_trap and try_trap in supabase/schema.sql). */
(() => {
'use strict';
const mp = window.mp, {el, many, cue} = mp, ID = 'tourist-trap';
const btn = (label, fn, go) => el('button', {class: `btn${go ? ' go' : ''}`, type: 'button', onclick: fn}, label);
// The board behind the numbers, or nothing if this page doesn't know the kit
function read(b) {
  const k = b && mp.kits[b.kit], words = k ? b.picks.flatMap((g, i) => g.map(j => k.groups[i].words[j])) : [];
  if (words.length !== 16 || words.some(w => !w)) return null;
  return {kit: k, words, groups: k.groups.map((g, i) => ({name: g.name, words: words.slice(i * 4, i * 4 + 4)})), order: b.order.map(n => words[n]), bait: words[b.bait]};
}
const write = (k, picks, order, bait) => { const words = picks.flat(); return {kit: k.n, picks: picks.map((ws, i) => ws.map(w => k.groups[i].words.indexOf(w))), order: order.map(w => words.indexOf(w)), bait: words.indexOf(bait)}; };
const traps = mp.traps = {
  id: ID, read, write,
  see: code => mp.peek('see_trap', {p_code: code}),
  tried: (code, guesses, name) => mp.ask('try_trap', {p_code: code, p_guesses: guesses, p_name: name || null}),
  drop: code => mp.ask('drop_trap', {p_code: code}),
  async set(name, board) {
    for (let t = 0; t < 12; t++) { const code = mp.newCode(); if (await mp.ask('set_trap', {p_code: code, p_name: name, p_board: board})) return code; }
    throw new Error('busy');
  },
  gist: x => (!x.tries ? 'Nobody has tried it yet' : `${many(x.tries, 'person has', 'people have')} tried it and ${x.bit} took the bait`)
};
// This browser's own tries, so a reload carries on, and one that couldn't be sent goes the next time
const tries = code => (mp.keep.get('mp-tries') || {})[code] || {g: [], st: ''};
const note = (code, x) => { const all = mp.keep.get('mp-tries') || {}; delete all[code]; all[code] = x; Object.keys(all).slice(0, -30).forEach(k => delete all[k]); mp.keep.set('mp-tries', all); };
const people = n => (n === 1 ? 'one person' : `${n} people`);
// The words in a wrong guess that don't belong there: the odd one out, or all four when it's two and two. try_trap goes by the same rule.
const astray = q => { const n = q.map(w => q.filter(v => Math.floor(v / 4) === Math.floor(w / 4)).length); return q.filter((w, i) => n[i] === Math.min(...n)); };

function page(main, rest, shell) {
  let alive = true, stop = [];
  const over = {destroy() { alive = false; stop.forEach(f => f()); }}, off = f => stop.push(f);
  const top = right => el('div', {class: 'mp-head'}, el('a', {class: 'mp-title', href: '#' + ID}, 'Tourist Trap'), right || el('span'));

  // ---------- setting one ----------
  function make() {
    main.className = 'mp-match';
    const body = el('div', {class: 'mp-body'}), draft = mp.keep.get('mp-trap-draft') || {}, used = mp.keep.get('mp-kits-used') || [];
    main.replaceChildren(top(), body);
    let k = mp.kits[draft.kit], picks = k && Array.isArray(draft.picks) ? draft.picks : null, order = null, bait = null, end = null;
    const fresh = () => { const free = mp.kits.filter(x => x !== k && !used.slice(0, Math.min(used.length, mp.kits.length - 6)).includes(x.n)); k = free[mp.rnd(free.length)]; picks = [[], [], [], []]; used.unshift(k.n); mp.keep.set('mp-kits-used', used.slice(0, 40)); };
    const save = () => mp.keep.set('mp-trap-draft', {kit: k.n, picks});
    if (!picks) fresh();
    function pick() {
      body.replaceChildren();
      end = mp.maker.pick(body, {kit: k, picks, lede: 'Pick four words from each group. Words with a second meaning make the best decoys.', save: x => { picks = x.map(w => w.slice()); save(); }, next: x => { picks = x; save(); choose(); },
        more: btn('Other words', () => { end(); fresh(); save(); cue('shuffle'); pick(); scrollTo(0, 0); })});
      scrollTo(0, 0);
    }
    function choose() {
      if (end) end();
      end = null;
      body.replaceChildren();
      mp.maker.bait(body, {kit: k, picks, order, bait, lede: 'This is what they’ll see. Which word will fool the most people?', tell: 'That’s your bait. You’ll see how many people put it in the wrong group.', back: pick,
        done: async (o, w, b) => {
          order = o; bait = w;
          b.disabled = true;
          b.textContent = 'Setting it…';
          try { const code = await traps.set(mp.name() || 'Somebody', write(k, picks, order, bait)); mp.keep.drop('mp-trap-draft'); if (alive) location.replace(`#${ID}-${code}`); }
          catch (e) { if (!alive) return; b.disabled = false; b.textContent = 'Set the trap'; body.querySelector('.mp-callout').textContent = e.message && e.no ? e.message : 'That didn’t get through. Check your connection and try again.'; }
        }});
      scrollTo(0, 0);
    }
    off(() => { if (end) end(); });
    pick();
  }

  // ---------- your own trap: who has been caught ----------
  function owner(code, t) {
    main.className = 'mp-match';
    const body = el('div', {class: 'mp-body'});
    main.replaceChildren(top(), body);
    const x = read(t.board), st = mp.stage(body), board = el('div', {class: 'rh-board rh mp-caught'}), sum = el('div'), who = el('div'), inv = mp.invite(mode, code, false, {text: 'I’ve set a trap for you on Corkboard. See if you can get out of it.', note: 'Send it to as many people as you like, or put it somewhere everybody can see. They don’t have to sign in.'});
    st.spot.append(board, el('ul', {class: 'mp-key'}, x.groups.map((g, i) => el('li', {class: `rh-l${i + 1}`}, g.name))));
    let sure = false;
    const down = btn('Take it down', async () => { if (!sure) { sure = true; down.textContent = 'Take it down for good?'; setTimeout(() => { sure = false; down.textContent = 'Take it down'; }, 4000); return; } try { await traps.drop(code); mp.forget(code); location.hash = ID; } catch (e) { down.textContent = 'That didn’t work'; } });
    st.after.append(sum, inv, mp.bell('somebody tries it'), who, el('div', {class: 'mp-row'}, el('a', {class: 'btn', href: `#${ID}-new`}, 'Set another one'), down));
    const home = w => x.groups.findIndex(g => g.words.includes(w));
    let was = '';
    function draw() {
      const id = JSON.stringify([t.tries, t.people]);
      if (id === was) return;
      const more = was && t.tries;
      was = id;
      const hits = x.words.map((w, i) => (t.caught || {})[i] || 0), most = Math.max(...hits), tops = x.words.filter((w, i) => hits[i] === most);
      board.replaceChildren(...x.order.map(w => {
        const n = hits[x.words.indexOf(w)], c = el('div', {class: `rh-card mp-peek rh-l${home(w) + 1}${w === x.bait ? ' mp-bait' : ''}${n && n === most ? ' mp-most' : ''}`, 'data-w': w, 'aria-label': `${w}${w === x.bait ? ', your bait' : ''}${n ? `, put in the wrong group by ${people(n)}` : ''}`}, el('span', null, w), n ? el('em', null, n) : null);
        if (w === x.bait) c.append(mp.eyes());
        return c;
      }));
      mp.fit([...board.children]);
      st.say.classList.add('mp-end');
      st.say.textContent = !t.tries ? 'Your trap is set' : t.bit ? `${t.bit} of ${t.tries} took the bait` : `Nobody has taken the bait yet`;
      sum.replaceChildren(...(!t.tries ? [el('p', null, 'Now send it out. This page keeps count, so come back whenever you like.')]
        : [el('p', null, `${many(t.tries, 'person has', 'people have')} tried it. ${t.lost ? `${t.lost === t.tries ? 'All of them' : t.lost} ran out of guesses. ` : ''}${t.clean ? `${t.clean === t.tries ? 'All of them' : t.clean} saw through all of it. ` : ''}${most > 1 && tops.length === 1 ? `${tops[0]} tripped up the most, ${people(most)}.` : ''}`)]));
      const named = (t.people || []).filter(p => p.name), rest = t.tries - named.length;
      who.replaceChildren(...(named.length ? [el('h2', {class: 'mp-sub'}, 'Who came by'), el('ul', {class: 'mp-says'}, named.map(p => el('li', null, mp.face('abcdefgh'[[...p.name].reduce((a, c) => a + c.charCodeAt(0), 0) % 8], p.name), el('span', null, `${p.name} ${!p.won ? 'ran out of guesses' : p.bit ? 'took the bait' : p.mistakes ? `made ${many(p.mistakes, 'mistake')}` : 'saw through it'}`))), rest ? el('li', null, el('span', {class: 'mp-small'}, `and ${rest === 1 ? 'somebody' : rest} who didn’t say`)) : null)] : []));
      if (more) { cue('stamp'); shell.call('Somebody has walked into your trap'); }
    }
    draw();
    let asked = Date.now();
    const re = () => mp.fit([...board.children]), tick = setInterval(async () => { if (document.visibilityState === 'hidden' && Date.now() - asked < 55000) return; if (Date.now() - asked < 11000) return; asked = Date.now(); try { const n = await traps.see(code); if (alive && n) { t = n; draw(); } } catch (e) { /* next time */ } }, 1000);
    addEventListener('resize', re);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive) re(); });
    off(() => { clearInterval(tick); removeEventListener('resize', re); });
  }

  // ---------- somebody else's trap ----------
  function visit(code, t) {
    main.className = 'mp-match';
    const body = el('div', {class: 'mp-body'});
    main.replaceChildren(top(), body);
    const x = read(t.board), st = mp.stage(body), mine = tries(code), idx = g => g.map(w => x.words.indexOf(w)), back = g => g.map(n => x.words[n]);
    let guesses = t.you ? null : mine.g.filter(g => Array.isArray(g) && g.length === 4);
    const count = () => (!t.tries ? 'Nobody has tried it yet. You’re the first.' : t.tries < 3 ? `${many(t.tries, 'person has', 'people have')} tried it before you.` : `${t.tries} people have tried it, and ${t.bit === t.tries ? 'every one of them' : t.bit || 'none of them'} took the bait.`);
    if (t.you && !mine.g.length) { result(null); return; }   // finished on another device
    st.say.textContent = `${t.name} has set a trap. Can you get out of it?`;
    st.after.append(el('p', null, 'Sort the sixteen words into four groups of four. Some of them look as if they belong somewhere else, and one is the bait.'), el('p', null, 'You can make three mistakes. The fourth one gets you.'), el('p', {class: 'mp-small'}, count()));
    const s = mp.sorter(st.spot, {groups: x.groups, order: x.order, play: true, guesses: (guesses || mine.g).map(g => ({w: back(g)})),
      onGuess: (g, end) => { guesses = [...guesses, idx(g.w)]; note(code, {g: guesses, st: end || ''}); if (guesses.length === 1) mp.ask('see_trap', {p_code: code}).catch(() => {}); },   // the first guess gets the guest account ready
      onEnd: how => { result(how); send(); }});
    off(() => s.destroy());
    let count2 = null, sending = null;
    // If it doesn't get through, it goes the next time this page opens, or with the name
    function send() { return sending = sending || traps.tried(code, guesses || mine.g).then(n => { if (n && alive) { t = n; if (count2) count2(); } }, () => {}).finally(() => { sending = null; }); }
    function result(how) {
      const g = how ? (guesses || mine.g) : [], wrong = g.filter(q => new Set(q.map(n => Math.floor(n / 4))).size > 1), bit = how ? wrong.some(q => astray(q).includes(x.words.indexOf(x.bait))) : t.you.bit, lost = how ? how === 'lost' : !t.you.won, miss = how ? wrong.length : t.you.mistakes, n = mp.nameBox(`Tell ${t.name} it was you`);
      st.say.textContent = lost ? 'You’ve been hoodwinked!' : bit ? 'You took the bait' : miss ? 'You got out of it' : 'You saw through all of it';
      st.say.classList.add('mp-end');
      if (!how) st.spot.append(el('div', {class: 'rh-board rh'}, x.groups.map((q, i) => el('div', {class: `rh-band rh-l${i + 1}`}, el('b', null, q.name), el('span', null, q.words.join(', '))))));
      const line = el('p'), sign = el('form', {class: 'mp-sign', onsubmit: async e => {
        e.preventDefault();
        const v = n.get('');
        if (!v) { n.i.focus(); return; }
        const b = sign.querySelector('button');
        b.disabled = true;
        try { if (!t.you) await send(); if (!t.you) throw new Error('offline'); await traps.tried(code, null, v); sign.replaceChildren(el('p', null, `${t.name} will see that you came by.`)); } catch (x) { b.disabled = false; b.textContent = 'Try again'; }
      }}, n.box, el('button', {class: 'btn', type: 'submit'}, 'Send'));
      st.after.replaceChildren(el('p', null, bit ? `${x.bait} was the bait. It belonged in “${x.groups.find(q => q.words.includes(x.bait)).name}”.` : `The bait was ${x.bait}, and you didn’t fall for it.`), line);
      mp.add(st.after, el('div', {class: 'mp-row'}, el('a', {class: 'btn go', href: `#${ID}`}, 'Set a trap of your own')), t.you && t.you.name ? null : sign, el('h2', {class: 'mp-sub'}, 'Who else would fall for it?'), mp.invite(mode, code, true, {text: `${t.name} has set a trap on Corkboard. See if you can get out of it.`}), el('p', {class: 'mp-small'}, el('a', {href: './#hoodwink-daily'}, 'Play today’s Hoodwink'), ' while you’re here.'));
      count2 = () => {   // how the others got on, now that it doesn't give anything away
        const n_ = t.tries - (t.you ? 1 : 0), c = t.bit - (t.you && t.you.bit ? 1 : 0), one = n_ === 1, All = n_ === 2 ? 'Both' : `All ${n_}`;
        line.textContent = !n_ ? 'You’re the first to try it.'
          : !c ? (bit ? (one ? 'The other person who tried it didn’t fall for it.' : `None of the other ${n_} people who tried it fell for it.`) : one ? 'The other person who tried it didn’t either.' : `None of the other ${n_} people who tried it did either.`)
          : `${c < n_ ? `${c} of the ${n_} other people` : one ? 'The other person' : `${All} of the other people`} who tried it fell for it${bit ? ' too' : ''}.`;
      };
      count2();
      if (how === 'won' && !mine.st) { cue('stamp'); const F = window.Corkboard.feel, q = st.spot.getBoundingClientRect(); if (F) F.burst(q.left + q.width / 2, Math.max(120, Math.min(innerHeight * .5, q.top + 200)), {n: 56, w: q.width * .6, h: 60}); }
      if (how && innerWidth < 1000) st.say.scrollIntoView({block: 'nearest', behavior: mp.calm() ? 'auto' : 'smooth'});
    }
    if (s.status !== 'play') { result(s.status); if (!t.you) send(); }
  }

  async function look(code) {
    main.append(el('p', {class: 'mp-wait'}, 'Finding the trap…'));
    let t;
    try { t = await traps.see(code); } catch (e) { if (alive) mp.lostPage(mode, ''); return; }
    if (!alive) return;
    if (!t || !read(t.board)) { mp.lostPage(mode, code); return; }
    if (t.yours) owner(code, t); else visit(code, t);
  }

  if (rest === 'new') make();
  else if (mp.isCode(rest)) look(rest);
  else shell.front(mode, rest ? 'That link isn’t a trap we know. Check it, or set one of your own.' : '', {press: () => { location.hash = `${ID}-new`; }});
  return over;
}

const mode = {id: ID, game: 'red-herring', name: 'Tourist Trap', players: 'Any number of players', friends: 'Set a trap', page,
  say: 'Set one trap, send it to everybody you know and see who falls for it.',
  how: ['You get four groups of words and choose four from each. Some words could pass for another group, and those are your decoys.',
    'Then you name your bait, the one word you think will fool people.',
    'Anybody with the link can have a go whenever they like, without signing in.',
    'You see how many people took the bait, and which other words caught them out.']};
mp.modes.push(mode);
})();

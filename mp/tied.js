/* Tongue-Tied. A knot of twelve words, six for each player. Nobody sees the other's words, so you describe your own without saying
   them. Every group is two of yours and two of theirs.
   head: {phase: 'lobby' | 'play' | 'end', n: round, knot, flip: which half is whose, order: [mine first or theirs], log: [{w, ok, near, k}],
   st, from: when it started, took: ms, past: [{took, miss, st}]}
   seat: p {n, k, w: [two words]} */
(() => {
'use strict';
const mp = window.mp, {el, wait, many, cue, list} = mp, LIVES = 4, LETTERS = 'ABCDEF';

function mount(root, m, ctx) {
  const me = m.me, H = () => m.head, solo = m.local;
  let view = '', shown = -1, part = null, stop = [], alive = true;
  const other = () => m.others()[0] || null, name = () => (other() ? other().name : 'your friend'), btn = (label, fn, go) => el('button', {class: `btn${go ? ' go' : ''}`, type: 'button', onclick: fn}, label);
  const head = el('div', {class: 'mp-head'}), body = el('div', {class: 'mp-body'}), clock = el('b', {class: 'mp-clock'});
  root.append(head, body);
  const drawHead = () => head.replaceChildren(el('a', {class: 'mp-title', href: '#tongue-tied'}, 'Tongue-Tied'), H().phase === 'play' ? clock : el('span'));
  function go(v) { stop.forEach(f => f()); stop = []; part = null; view = v; body.replaceChildren(); ({lobby, play, end})[v](); drawHead(); scrollTo(0, 0); }
  function follow() {
    const h = H(), ph = h.phase || 'lobby';
    if (view === 'play' && shown === h.n && ph !== 'lobby') { part(); return; }
    if (ph !== view || shown !== h.n) { shown = h.n; go(ph); } else if (part) part();
  }
  const next = () => (H().phase ? (H().n || 0) + 1 : 0), begin = () => { const n = next(); m.once(n, () => { if (next() === n) deal(n); }); };
  function deal(n) {
    const h = H(), all = mp.shuffle(mp.ties.map(t => t.n), mp.dice(h.seed || 1)), k = all[n % all.length];
    m.setHead({phase: 'play', n, knot: k, flip: mp.rnd(2), log: [], st: '', from: Date.now(), took: 0});
  }
  function lobby() {
    body.append(el('p', {class: 'mp-lede'}, 'Two players, on a call or in the same room. Just don’t look at each other’s screen.'));
    part = mp.lobby(body, m, ctx, {min: 2, max: 2, auto: true, title: 'Get a friend in', start: begin}).draw;
  }
  // The six words a seat holds, in the order they lie in front of that player
  const handOf = (h, seat) => { const t = mp.ties[h.knot], i = ((seat === 'a' ? 0 : 1) + h.flip) % 2; return mp.shuffle(t.half[i], mp.dice((h.seed || 1) + h.n * 131 + i + 1)); };
  const foundIn = h => h.log.filter(g => g.ok).map(g => g.k), missed = h => h.log.filter(g => !g.ok).length;

  function play() {
    const h0 = H(), n = h0.n, t = mp.ties[h0.knot], them = me === 'a' ? 'b' : 'a', mineAll = handOf(h0, me), theirAll = handOf(h0, them);
    let seen = h0.log.length, moving = false;
    const st = mp.stage(body), line = el('span', {role: 'status', 'aria-live': 'polite'}), bands = el('div', {class: 'rh-board mp-bands'}), toast = el('p', {class: 'mp-callout', role: 'status', 'aria-live': 'polite'});
    st.say.append(line);
    const mine = el('div', {class: 'rh-board mp-hand'}), theirs = el('div', {class: `rh-board mp-hand mp-hidden${solo ? ' mp-clues' : ''}`});
    const pins = el('span', {class: 'rh-pins', 'aria-hidden': 'true'}, Array.from({length: LIVES}, () => el('i'))), left = el('span', {class: 'sr'});
    const submit = btn('Submit', send, true);
    st.spot.append(el('div', {class: 'rh mp-tied'}, bands, el('h2', {class: 'mp-sub'}, 'Your words'), mine, el('h2', {class: 'mp-sub'}, solo ? 'The other half, as clues' : `${name()}’s words`), theirs,
      el('div', {class: 'rh-deck'}, el('div', {class: 'rh-mist'}, el('span', {'aria-hidden': 'true'}, 'Mistakes left'), pins, left), el('div', {class: 'rh-ctrl'}, submit))));
    mp.add(st.after, toast, solo ? el('p', null, 'Each clue is for one word. Some of them mean two things, and that’s where the knots are.') : el('p', null, `Describe your words to ${name()} without saying them. No rhymes, no spelling them out.`),
      el('p', null, `Every group has two of yours and two of ${solo ? 'theirs' : name() + '’s'}. Four words are in two groups.`), solo ? null : el('p', null, 'Tap one of theirs to write down what you know about it.'));
    const notes = {};   // what this player wrote on the other's cards, kept in this tab
    try { Object.assign(notes, JSON.parse(sessionStorage.getItem(`mp-notes-${m.code}-${n}`) || '{}')); } catch (e) {}
    const picks = seat => { const p = m.seats[seat] && m.seats[seat].p, h = H(); return p && p.n === n && p.k === h.log.length ? p.w : []; };
    const live = (w, h = H()) => t.count[w] > foundIn(h).filter(k => t.groups[k].words.includes(w)).length;   // still needed for a group
    const known = (w, h = H()) => foundIn(h).some(k => t.groups[k].words.includes(w));                        // has been read out by a finished group
    function tap(seat, w) {
      if (moving || H().phase !== 'play') return;
      const now = picks(seat);
      let next;
      if (now.includes(w)) { next = now.filter(x => x !== w); cue('unpick'); }
      else if (now.length < 2) { next = [...now, w]; cue('pick', {n: next.length + (picks(seat === me ? them : me)).length}); }
      else { toast.textContent = seat === me ? 'Two of yours at a time. Tap one to put it back.' : 'Two of theirs at a time. Tap one to put it back.'; return; }
      toast.textContent = '';
      m.putAs(seat, {p: {n, k: H().log.length, w: next}});
      draw();
    }
    function write(c, i) {   // a note on one of their cards
      if (c.querySelector('input')) return;
      const box = el('input', {type: 'text', maxlength: 22, value: notes[i] || '', 'aria-label': `What you know about card ${LETTERS[i]}`, enterkeyhint: 'done', autocomplete: 'off'}), done = () => { notes[i] = box.value.trim(); try { sessionStorage.setItem(`mp-notes-${m.code}-${n}`, JSON.stringify(notes)); } catch (e) {} box.remove(); draw(); };
      c.querySelector('span').replaceChildren(box);
      box.addEventListener('blur', done);
      box.addEventListener('keydown', e => { if (e.key === 'Enter') box.blur(); });
      box.focus();
    }
    function draw() {
      if (moving) return;
      const h = H(), a = picks(me), b = picks(them), f = foundIn(h);
      bands.replaceChildren(...f.map((k, i) => band(k, i)));
      const ring = w => (f.length && known(w, h) ? el('small', {class: 'mp-again'}, 'one more group') : null);
      mine.replaceChildren(...mineAll.map((w, i) => (live(w, h) ? el('button', {class: 'rh-card', type: 'button', 'data-w': w, 'aria-pressed': String(a.includes(w)), onclick: () => tap(me, w)}, el('span', null, w), solo ? null : el('em', null, LETTERS[i]), ring(w)) : null)).filter(Boolean));
      if (theirs.querySelector('input')) { /* leave a note being written alone */ theirs.querySelectorAll('.rh-card').forEach(c => c.classList.toggle('mp-on', b.includes(c.dataset.w))); }
      else theirs.replaceChildren(...theirAll.map((w, i) => {
        if (!live(w, h)) return null;
        const open = known(w, h), on = b.includes(w);
        if (solo) return el('button', {class: `rh-card${open ? '' : ' mp-clue'}`, type: 'button', 'data-w': w, 'aria-pressed': String(on), onclick: () => tap(them, w)}, el('span', null, open ? w : t.clue[w]), ring(w));
        const c = el('button', {class: `rh-card mp-back${on ? ' mp-on' : ''}${open ? ' mp-open' : ''}`, type: 'button', 'data-w': w, 'aria-label': `${name()}’s card ${LETTERS[i]}${open ? ', ' + w : ''}${notes[i] ? ', ' + notes[i] : ''}${on ? ', picked' : ''}`, onclick: () => { if (!open) write(c, i); }}, el('span', null, open ? w : notes[i] || ''), el('em', null, LETTERS[i]), ring(w));
        return c;
      }).filter(Boolean));
      mp.fit([...mine.querySelectorAll('.rh-card')]);
      if (!solo) mp.fit([...theirs.querySelectorAll('.mp-open')]);
      [...pins.children].forEach((p, i) => { if (!p.dataset.falling) p.classList.toggle('rh-gone', i >= LIVES - missed(h)); });
      left.textContent = mp.many(LIVES - missed(h), 'mistake') + ' left';
      line.textContent = a.length === 2 && b.length === 2 ? 'Four words. Do they go together?' : solo ? 'Pick two of your words and two of the clues.' : a.length === 2 ? `Two from you. Waiting for ${name()}.` : b.length ? `${name()} has picked ${b.length === 1 ? 'one' : 'two'}. Pick two of yours to go with ${b.length === 1 ? 'it' : 'them'}.` : h.log.length || a.length ? 'Pick two words that belong together.' : `Tell ${name()} about your words. Every group is two of yours and two of theirs.`;
      submit.disabled = a.length !== 2 || b.length !== 2 || moving;
    }
    const band = (k, i, fresh) => el('div', {class: `rh-band rh-l${k + 1}${fresh ? ' rh-fresh' : ''}`}, el('b', null, t.groups[k].name), el('span', null, t.groups[k].words.join(', ')));
    function send() {
      const h = H(), w = [...picks(me), ...picks(them)];
      if (moving || h.phase !== 'play' || w.length !== 4) return;
      const c = t.groups.map(g => g.words.filter(x => w.includes(x)).length), k = c.indexOf(4), ok = k > -1 && !foundIn(h).includes(k), key = w.slice().sort().join('|');
      if (h.log.some(g => g.w.slice().sort().join('|') === key)) { toast.textContent = 'You’ve tried those four already.'; return; }
      const log = [...h.log, {w, ok, near: !ok && c.some((x, i) => x === 3 && !foundIn(h).includes(i)), k: ok ? k : -1, by: me}], f = log.filter(g => g.ok).length, miss = log.length - f, over = f >= 3 ? 'won' : miss >= LIVES ? 'lost' : '';
      m.setHead(over ? {log, st: over, phase: 'end', took: Date.now() - h.from, past: [...(h.past || []), {took: Date.now() - h.from, miss, st: over}].slice(-20)} : {log});
    }
    async function step() {
      if (moving) return;
      while (alive && view === 'play' && H().n === n && seen < H().log.length) {
        moving = true;
        const g = H().log[seen], cards = [...st.spot.querySelectorAll('.rh-card')].filter(c => g.w.includes(c.dataset.w));
        submit.disabled = true;
        line.textContent = g.by === me ? 'Your four go in.' : solo ? 'Those four go in.' : `${name()} sends those four in.`;
        cards.forEach(c => { if (c.classList.contains('mp-back')) c.classList.add('mp-on'); else c.setAttribute('aria-pressed', 'true'); });
        cards.forEach((c, i) => setTimeout(() => c.classList.add('rh-hop'), mp.calm() ? 0 : i * 90));
        await wait(680);
        if (!alive || view !== 'play') return;
        cards.forEach(c => c.classList.remove('rh-hop'));
        const F = window.Corkboard.feel;
        if (g.ok) {
          const b = band(g.k, 0, true);
          bands.append(b);
          if (F) F.land(b, st.spot.firstChild);
          cue('solve', {n: H().log.slice(0, seen + 1).filter(x => x.ok).length});
          toast.textContent = `“${t.groups[g.k].name}” it is.`;
          await wait(700);
        } else {
          cards.forEach(c => c.classList.add('rh-shake'));
          cue('wrong');
          const gone = H().log.slice(0, seen + 1).filter(x => !x.ok).length, pin = pins.children[LIVES - gone];
          if (pin && F) { pin.dataset.falling = '1'; F.drop(pin, () => { delete pin.dataset.falling; pin.classList.add('rh-gone'); }); }
          toast.textContent = g.near ? 'One away.' : 'Not quite.';
          await wait(500);
          cards.forEach(c => c.classList.remove('rh-shake'));
        }
        seen++;
      }
      moving = false;
      if (!alive || view !== 'play') return;
      if (H().n !== n || H().phase !== 'play') {
        const h = H();
        if (h.n === n && h.phase === 'end') { const f = foundIn(h); for (let k = 0; k < 4; k++) if (!f.includes(k)) { mine.replaceChildren(); theirs.replaceChildren(); await wait(500); if (!alive || view !== 'play') return; const b = band(k, 0, true); bands.append(b); cue(h.st === 'won' ? 'solve' : 'reveal', {n: 4}); } await wait(900); }
        if (alive && view === 'play') { shown = H().n; go(H().phase); }
        return;
      }
      draw();
    }
    part = step;
    const beat = () => { const h = H(); if (h.phase === 'play') clock.textContent = mp.mmss(Math.max(0, Date.now() - h.from)); }, tick = setInterval(beat, 500), re = () => draw();
    addEventListener('resize', re);
    stop.push(() => { clearInterval(tick); removeEventListener('resize', re); });
    beat();
    draw();
    step();
  }

  function end() {
    const h = H(), t = mp.ties[h.knot], st = mp.stage(body), miss = missed(h), won = h.st === 'won', past = h.past || [];
    st.say.classList.add('mp-end');
    st.say.textContent = won ? (miss ? 'Untied' : 'Untied, without a slip') : 'All tied up';
    st.spot.append(el('div', {class: 'rh-board rh'}, t.groups.map((g, i) => el('div', {class: `rh-band rh-l${i + 1}`}, el('b', null, g.name), el('span', null, g.words.map((w, j) => [j ? ', ' : '', t.ties.includes(w) ? el('u', null, w) : w]))))));
    const best = past.filter(p => p.st === 'won').map(p => p.took).sort((a, b) => a - b)[0];
    mp.add(st.after, el('p', null, won ? `It took you ${mp.mmss(h.took)}${miss ? ` and ${many(miss, 'mistake')}` : ''}.` : `You ran out of guesses after ${mp.mmss(h.took)}.`), el('p', null, `The four that tied it together were ${list(t.ties)}.`),
      el('div', {class: 'mp-row'}, btn('Another knot', () => { cue('stamp'); begin(); }, true)),
      past.length > 1 ? [el('h2', {class: 'mp-sub'}, 'So far'), el('p', null, `${past.filter(p => p.st === 'won').length} of ${past.length} untied${best ? `, the fastest in ${mp.mmss(best)}` : ''}.`)] : null);
    part = () => {};
    if (won) { cue('stamp'); const F = window.Corkboard.feel, q = st.spot.getBoundingClientRect(); if (F) F.burst(q.left + q.width / 2, Math.max(120, Math.min(innerHeight * .5, q.top + 200)), {n: 56, w: q.width * .6, h: 60}); }
  }

  const off = m.on(() => { if (alive) follow(); });
  if (solo && !H().phase) begin();
  follow();
  return {destroy() { alive = false; stop.forEach(f => f()); off(); }};
}

mp.modes.push({id: 'tongue-tied', game: 'knot', name: 'Tongue-Tied', players: '2 players, on a call', max: 2, bots: ['The other half'], solo: 'Try it on your own', carry: 'Carry on alone', 
  say: 'You each see half the words of a knot. Describe yours without saying them.',
  how: ['Twelve words make four groups of four. You get six each, and you can’t see your friend’s.',
    'Tell them about your words, but don’t say the words themselves.',
    'Every group has two of yours and two of theirs. When you’ve both picked your two, send them in.',
    'Four of the words belong to two groups each, so they’ll come up twice.',
    'On your own, you get clues in place of the other six words.'],
  gist(m, live) {
    const h = m.head, o = m.others()[0], past = h.past || [];
    if (!live) return {say: !o ? 'Nobody has joined yet' : `With ${o.name}${past.length ? `, ${past.filter(p => p.st === 'won').length} of ${past.length} untied` : ''}`};
    return h.phase === 'play' && o ? {say: h.log.length ? `${o.name} is on the knot with you (${h.log.length})` : `${o.name} is ready. You’ve each got half a knot`, turn: true} : {say: h.phase || 'lobby'};
  },
  joins: host => `${host} has half a knot. You’ve got the other half.`, mount});
})();

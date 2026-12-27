/* The kit the newer games are built on: Thread the Needle and Running Stitch so far.
   It draws what every game has (the title, the puzzle picker, How to play, the mistakes, the buttons, the result card,
   the puzzle list and the win stamp) and runs saving, moving between puzzles, mistakes, the win and the loss.
   Each game brings its own board: Corkboard.kit.make(def) returns the {title, cases, key, mount} the site registers.

   def: {id, title, key, count, unit ('thread'), units ('threads'), cls ('tn'), ofDay ('Thread of the day'), lede, how (HTML),
         stamp ('Threaded'), done ('threaded'), lost ('The thread snapped'), lostText(name), see ('See the thread'),
         controls: [[act, label, icon, go]], fresh(i, random), valid(x, i), settle(x, i), board(api)}
   def.board(api) returns the game's controller:
     {enter(), draw(info), pick(el), act(name, el), canSubmit(), selected(), submit(), reveal(), picture(), rows(), cells(row)}
   and may add parade(), resized(), destroy() and controls(live), which sets the state of the game's own buttons.

   A daily puzzle (opts.daily from the site: {number, today, saveKey, boardHref, load(), guess(words), lede(s), note(s)})
   is checked on the server, which keeps the answers. The controller then also needs fromServer(s, mine), which turns
   the server's state into the game's own (mine is the order the player last left the loose cards in), and keep(),
   the loose cards' order to remember. Its moves go through api.send(words), and the server's mistake count comes back
   through api.mistakeTo(n, els); api.win(s) and api.lose(s) take the server's final state. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ICON = (name, alt = '') => (site.icon && site.icon(name)) || alt;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const rng = seed => { let s = seed % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; };
const shuffle = (a, r = Math.random) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const MAX = 4;   // mistakes before a puzzle is lost
const TITLES = ['Perfect!', 'Nice one!', 'Got there!', 'Phew!'];
const INK = '<svg class="gk-defs" aria-hidden="true" focusable="false"><filter id="gk-ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="11" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3.2 2.75" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter></svg>';

function make(def) {
  const N = def.count, KEY = def.key, unit = def.unit, Unit = cap(def.unit);
  function readStore(saved) {
    let s = saved && typeof saved === 'object' && saved.games ? saved : null;
    if (!s) { try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; } }
    if (!s || typeof s !== 'object' || !s.games || typeof s.games !== 'object') return {current: 0, games: {}};
    return {current: Number.isInteger(s.current) ? s.current : 0, games: s.games};
  }
  const buttons = def.controls.map(([a, label, icon, go]) =>
    `<button class="gk-btn${go ? ' gk-go' : ''}" data-act="${a}" type="button"${a === 'shuffle' ? '' : ' disabled'}>${icon ? ICON(icon) : ''}${label}</button>`).join('');
  const TEMPLATE = `
<div class="gk ${def.cls}">
  <div class="gk-wrap">
    <header class="gk-top">
      <div class="gk-title"><h1>${def.title}</h1></div>
      <nav class="gk-nav" aria-label="${cap(def.units)}">
        <button class="gk-chip" data-act="prev" type="button" aria-label="Previous ${unit}">${ICON('prev', '‹')}</button>
        <button class="gk-chip" data-act="files" type="button">No. 1 ${ICON('down', '▾')}</button>
        <button class="gk-chip" data-act="next" type="button" aria-label="Next ${unit}">${ICON('next', '›')}</button>
      </nav>
      <button class="gk-chip gk-help" data-act="help" type="button" aria-label="How to play">${ICON('help', '?')}</button>
    </header>
    <p class="gk-lede" data-ref="lede">${def.lede}</p>
    <div class="gk-stage">
      <div class="gk-toast" data-ref="toast" role="status" aria-live="polite"></div>
      <div class="gk-board ${def.cls}-board" data-ref="board" role="group" aria-label="Puzzle board"></div>
      <div class="gk-stamp" data-ref="stamp" aria-hidden="true" hidden><div><b>${def.stamp}</b><small data-ref="stampNo">No. 1</small></div></div>
      ${INK}
    </div>
    <div class="gk-mist">Mistakes remaining <span class="gk-sr" data-ref="mleft">${MAX}</span><span class="gk-pins" aria-hidden="true">${'<i></i>'.repeat(MAX)}</span></div>
    <div class="gk-ctrl" data-ref="play">${buttons}</div>
    <div class="gk-ctrl" data-ref="after" hidden>
      <button class="gk-btn gk-go" data-act="result" type="button">${def.see}</button>
      <button class="gk-btn" data-act="again" type="button">Play again</button>
      <button class="gk-btn" data-act="next" type="button">Next ${unit}</button>
    </div>
  </div>

  <dialog class="gk-dialog" data-ref="how" aria-labelledby="gk-howT">
    <div class="gk-sheet">
      <button class="gk-x" data-act="close" type="button" aria-label="Close">${ICON('close', '×')}</button>
      <h2 id="gk-howT">How to play</h2>
      ${def.how}
      <p class="gk-small">There are ${N} ${def.units}. Your progress is saved in this browser${site.cloud ? ', and in your account if you sign in' : ''}.</p>
    </div>
  </dialog>

  <dialog class="gk-dialog" data-ref="result" aria-labelledby="gk-rT">
    <div class="gk-sheet">
      <button class="gk-x" data-act="close" type="button" aria-label="Close">${ICON('close', '×')}</button>
      <h2 id="gk-rT" data-ref="rTitle"></h2>
      <p data-ref="rText"></p>
      <div data-ref="picture"></div>
      <div class="gk-rows" data-ref="rows" role="img"></div>
      <div class="gk-ctrl">
        <button class="gk-btn gk-go" data-act="copy" type="button">${ICON('copy')}Copy result</button>
        <button class="gk-btn" data-act="next-close" type="button">Next ${unit}</button>
      </div>
      <textarea class="gk-copybox" data-ref="copyBox" rows="6" readonly hidden aria-label="Result to copy"></textarea>
      <p class="gk-again"><button class="gk-link" data-act="again-close" type="button">Play this ${unit} again</button></p>
    </div>
  </dialog>

  <dialog class="gk-dialog" data-ref="files" aria-labelledby="gk-fT">
    <div class="gk-sheet">
      <button class="gk-x" data-act="close" type="button" aria-label="Close">${ICON('close', '×')}</button>
      <h2 id="gk-fT">All ${def.units}</h2>
      <p data-ref="tally"></p>
      <div class="gk-files" data-ref="fileGrid"></div>
      <p class="gk-key"><span>✓ ${def.done}</span><span>✗ unsolved</span><span>• in progress</span></p>
    </div>
  </dialog>
</div>`;

  function mount(root, opts = {}) {
    const daily = opts.daily || null;
    root.innerHTML = TEMPLATE;
    const ref = n => root.querySelector(`[data-ref="${n}"]`), act = n => root.querySelector(`[data-act="${n}"]`);
    const board = ref('board'), toastEl = ref('toast'), stage = root.querySelector('.gk-stage'), stampEl = ref('stamp');
    const pins = [...root.querySelectorAll('.gk-pins i')];
    const howD = ref('how'), resD = ref('result'), filesD = ref('files');
    const F = site.feel || null;
    const ctx = document.createElement('canvas').getContext('2d');
    const store = daily ? null : readStore(opts.saved);
    let cur = 0, g = null, busy = false, alive = true, tt = 0, raf = 0, armT = 0, party = null, pinsShown = null, ctl = null, lastS = null;
    const wait = ms => new Promise(r => setTimeout(r, reduced() ? 0 : ms));
    const cue = (kind, o) => { if (site.cue) site.cue(kind, o); };
    // Today's daily goes by the game's "of the day" name; an older one keeps its number.
    const dayName = daily ? (daily.today ? def.ofDay : `Daily No. ${daily.number}`) : '';
    const label = () => daily ? dayName : `No. ${cur + 1}`;
    if (daily) {
      root.querySelector('.gk-nav').outerHTML = `<nav class="gk-nav" aria-label="Daily ${unit}"><a class="gk-chip gk-daychip" href="#daily">${dayName}</a></nav>`;
      ref('after').innerHTML = `<button class="gk-btn gk-go" data-act="result" type="button">See result</button><a class="gk-btn" href="${daily.boardHref}">Leaderboard</a><a class="gk-btn" href="#daily">All dailies</a>`;
      act('next-close').outerHTML = `<a class="gk-btn" href="${daily.boardHref}">Leaderboard</a>`;
      root.querySelector('.gk-again').hidden = true;
      ref('lede').hidden = true;   // until the puzzle arrives: an older daily gets a line, today's gets none
      howD.querySelector('.gk-small').textContent = `There’s a new daily ${unit} every day at midnight.`;
      ref('rText').insertAdjacentHTML('afterend', '<p class="gk-note" data-ref="rNote" hidden></p>');
    }

    function game(i) {
      let x = store.games[i + 1];
      if (!def.valid(x, i)) x = store.games[i + 1] = def.fresh(i);
      if (def.settle) def.settle(x, i);
      return x;
    }
    // A daily remembers only the order the player left the loose cards in; the server keeps the rest.
    // It shares Hoodwink's and Knot's store, which keeps the last 14 dailies.
    function dailySaves() { try { const s = JSON.parse(localStorage.getItem('corkboard-daily-v1')); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } }
    function save() {
      if (daily) {
        if (!g || !ctl.keep) return;
        const all = dailySaves();
        delete all[daily.saveKey];
        all[daily.saveKey] = {order: ctl.keep()};
        const keys = Object.keys(all);
        keys.slice(0, Math.max(0, keys.length - 14)).forEach(k => delete all[k]);
        try { localStorage.setItem('corkboard-daily-v1', JSON.stringify(all)); } catch (e) {}
        return;
      }
      try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {}
      if (opts.onSave) opts.onSave(store);
    }
    function toast(m, ms = 1500) {
      toastEl.textContent = m;
      toastEl.classList.add('gk-show');
      clearTimeout(tt);
      tt = setTimeout(() => toastEl.classList.remove('gk-show'), ms);
    }
    // Long words shrink until they fit their card.
    function fit(cards = board.querySelectorAll('.gk-card')) {
      if (!cards.length) return;
      const cs = getComputedStyle(cards[0]), base = parseFloat(cs.fontSize), room = cards[0].clientWidth - 10;
      if (!(room > 0)) return;
      ctx.font = `700 ${base}px ${cs.fontFamily}`;
      cards.forEach(c => {
        const s = c.querySelector('span');
        if (!s) return;
        const t = s.textContent, w = ctx.measureText(t).width + t.length * base * 0.02;
        s.style.fontSize = w > room ? Math.max(10, Math.floor(base * room / w * 10) / 10) + 'px' : '';
      });
    }
    // Cards slide from where they were to where they are after change(), keyed by data-w.
    function flip(change, how) {
      const before = new Map();
      board.querySelectorAll('.gk-card').forEach(el => before.set(el.dataset.w, el.getBoundingClientRect()));
      change();
      if (reduced()) return;
      if (F && F.glide(before, board.querySelectorAll('.gk-card'), el => el.dataset.w, how)) return;
      board.querySelectorAll('.gk-card').forEach(el => {
        const b = before.get(el.dataset.w);
        if (!b) return;
        const a = el.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        el.animate([{transform: `translate(${dx}px,${dy}px)`}, {transform: 'none'}], {duration: 420, easing: 'cubic-bezier(.25,.8,.25,1)'});
      });
    }
    function meta() {
      const done = !!g && g.status !== 'play', left = MAX - (g ? g.mistakes : 0);
      if (!party && g) {
        stampEl.hidden = g.status !== 'won';
        stampEl.classList.toggle('gk-set', g.status === 'won');
        ref('stampNo').textContent = `${label()}${g.mistakes ? '' : ' · Perfect'}`;
      }
      const was = pinsShown;
      pinsShown = left;
      pins.forEach((p, k) => {
        if (k >= left && was !== null && k < was && F && !p.dataset.falling) {
          p.dataset.falling = '1';
          F.drop(p, () => { delete p.dataset.falling; p.classList.toggle('gk-gone', k >= pinsShown); });
        } else if (!p.dataset.falling) p.classList.toggle('gk-gone', k >= left);
      });
      ref('mleft').textContent = String(left);
      ref('play').hidden = done;
      ref('after').hidden = !done;
      const live = !!g && !busy && !done;
      if (act('submit')) act('submit').disabled = !live || !ctl.canSubmit();
      if (act('deselect')) act('deselect').disabled = !live || !ctl.selected();
      if (act('shuffle')) act('shuffle').disabled = !live;
      if (ctl && ctl.controls) ctl.controls(live);   // the game's own buttons
      const f = act('files');
      if (f) {
        f.innerHTML = `No. ${cur + 1} ${ICON('down', '▾')}`;
        f.setAttribute('aria-label', `${Unit} ${cur + 1} of ${N}, choose a ${unit}`);
      }
    }
    function render(info) {
      if (!g) return;
      ctl.draw(info || {});
      fit();
      meta();
    }
    function show(d) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
    // A button wakes up when it's the one to press (Submit when a guess is ready): it springs up, turns red and sends out a ring.
    function arm(n = 'submit') {
      const b = act(n);
      if (!b || b.disabled) return;
      b.classList.remove('gk-armed');
      void b.offsetWidth;
      b.classList.add('gk-armed');
      clearTimeout(armT);
      armT = setTimeout(() => b.classList.remove('gk-armed'), 800);
    }
    // A wrong guess: the cards shake, a pin falls. True when that was the last pin.
    async function mistake(els = []) {
      g.mistakes++;
      els.forEach(el => el.classList.add('gk-shake'));
      cue('wrong');
      meta();
      await wait(400);
      els.forEach(el => el.classList.remove('gk-shake'));
      return g.mistakes >= MAX;
    }
    // A daily's mistake: the server says how many there are now.
    async function mistakeTo(n, els = []) {
      g.mistakes = n;
      els.forEach(el => el.classList.add('gk-shake'));
      cue('wrong');
      meta();
      await wait(400);
      els.forEach(el => el.classList.remove('gk-shake'));
      return g.mistakes >= MAX;
    }
    // A daily's move goes to the server. If the answer is slow, the button says it's checking.
    // Resolves to the server's state, or null after showing what went wrong.
    async function send(words, button = 'submit') {
      let settled = false;
      const req = daily.guess(words).then(s => ({s}), e => ({e}));
      const b = act(button), was = b ? b.innerHTML : '';
      const slow = setTimeout(() => { if (!settled && alive && b) { b.classList.add('gk-checking'); b.textContent = 'Checking…'; } }, 450);
      const {s, e} = await req;
      settled = true;
      clearTimeout(slow);
      if (b && b.classList.contains('gk-checking')) { b.classList.remove('gk-checking'); b.innerHTML = was; }
      if (!alive) return null;
      if (e || !s) { toast(e ? e.message : 'Something went wrong. Try again.', 3200); return null; }
      lastS = s;
      return s;
    }
    // The win: the game's pieces pulse in turn and their tacks hop, then the stamp slams on and paper flies.
    // A tap or a key skips to the end.
    function celebrate() {
      return new Promise(done => {
        const anims = [], timers = [];
        let bits = null;
        const eat = e => { e.stopPropagation(); e.preventDefault(); };
        const finish = skipped => {
          if (party !== finish) return;
          party = null;
          timers.forEach(clearTimeout);
          anims.forEach(a => { try { a.finish(); } catch (e) {} });
          if (skipped === true && bits) bits.remove();
          root.removeEventListener('pointerdown', skip, true);
          removeEventListener('keydown', skip, true);
          stampEl.classList.add('gk-set');
          if (skipped === true) {
            addEventListener('click', eat, {capture: true, once: true});
            setTimeout(() => removeEventListener('click', eat, true), 600);
          }
          done();
        };
        const skip = () => finish(true);
        party = finish;
        stampEl.classList.remove('gk-set');
        ref('stampNo').textContent = `${label()}${g.mistakes ? '' : ' · Perfect'}`;
        stampEl.hidden = false;
        if (reduced()) {
          anims.push(stampEl.animate([{opacity: 0}, {opacity: 1}], {duration: 250, fill: 'backwards'}));
          cue('stamp');
          timers.push(setTimeout(finish, 650));
          return;
        }
        root.addEventListener('pointerdown', skip, true);
        addEventListener('keydown', skip, true);
        cue('roll');
        const parts = ctl.parade ? ctl.parade() : [...board.querySelectorAll('.gk-band')];
        const step = Math.min(110, 440 / Math.max(1, parts.length));
        parts.forEach((b, k) => {
          anims.push(b.animate([{transform: 'none'}, {transform: 'scale(1.04)', offset: .4}, {transform: 'none'}], {duration: 360, delay: k * step, easing: 'ease-out'}));
          b.querySelectorAll('.gk-tack').forEach(t => anims.push(t.animate([{transform: 'none'}, {transform: 'translateY(-7px) scale(1.3)', offset: .45}, {transform: 'none'}], {duration: 380, delay: k * step, easing: 'ease-out'})));
        });
        const at = Math.max(560, parts.length * step + 120), land = at + Math.round(380 * .7), base = 'translate(-50%,-50%) rotate(-9deg)';
        anims.push(stampEl.animate([
          {opacity: 0, transform: 'translate(-50%,-50%) rotate(-17deg) scale(2.4)', easing: 'cubic-bezier(.6,0,.95,.55)'},
          {opacity: 1, transform: 'translate(-50%,-50%) rotate(-8deg) scale(.92)', offset: .7, easing: 'ease-out'},
          {transform: 'translate(-50%,-50%) rotate(-9deg) scale(1.03)', offset: .86},
          {opacity: 1, transform: base}], {duration: 380, delay: at, fill: 'backwards'}));
        timers.push(setTimeout(() => {
          anims.push(stage.animate([{transform: 'none'}, {transform: 'translateY(5px) scale(.993)'}, {transform: 'translateY(-1px)'}, {transform: 'none'}], {duration: 260, easing: 'ease-out'}));
          if (F && F.burst) {
            const r = stampEl.getBoundingClientRect();
            bits = F.burst(r.left + r.width / 2, r.top + r.height / 2, {n: g.mistakes ? 50 : 72, w: r.width * .7, h: r.height * .5, ring: 240});
          }
          cue('stamp');
        }, land));
        timers.push(setTimeout(finish, land + 950));
      });
    }
    async function win(s) {
      if (s) lastS = s;
      g.status = 'won';
      save();
      await wait(F && F.live() ? 520 : 250);
      if (!alive) return;
      await celebrate();
      if (!alive) return;
      busy = false;
      meta();
      openResult(true);
    }
    async function lose(s) {
      if (s) lastS = s;
      g.status = 'lost';
      save();
      meta();
      await wait(600);
      if (!alive) return;
      await ctl.reveal();
      if (!alive) return;
      save();
      await wait(300);
      if (!alive) return;
      busy = false;
      render();
      openResult();
    }
    function openResult(fresh) {
      const won = g.status === 'won', m = g.mistakes;
      const name = daily ? (daily.today ? def.ofDay : `Daily ${unit} No. ${daily.number}`) : `${Unit} ${cur + 1}`;
      ref('rTitle').textContent = won ? TITLES[m] : def.lost;
      ref('rText').textContent = won
        ? (m ? `${name} ${def.done} with ${m} mistake${m > 1 ? 's' : ''}.` : `${name} ${def.done} without a single mistake.`)
        : def.lostText(name);
      if (daily) {
        const note = ref('rNote'), html = daily.note(lastS);
        note.innerHTML = html || '';
        note.hidden = !html;
      }
      ref('picture').innerHTML = ctl.picture();
      const rows = ctl.rows();
      ref('rows').innerHTML = rows.map(r => `<div>${ctl.cells(r).map(c => `<i class="${c}"></i>`).join('')}</div>`).join('');
      ref('rows').setAttribute('aria-label', def.rowsLabel);
      act('copy').innerHTML = `${ICON('copy')}Copy result`;
      ref('copyBox').hidden = true;
      show(resD);
      if (fresh && won) {
        cue('tally', {n: rows.length});
        if (F && F.tally) F.tally(ref('rTitle'), [...ref('rows').children]);
      }
    }
    async function copy(btn) {
      const text = `${def.title} ${daily ? `· Daily No. ${daily.number}` : `No. ${cur + 1}`}\n` + ctl.rows().map(r => ctl.cells(r).map(def.emoji).join('')).join('\n');
      const box = ref('copyBox');
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {}
      if (!ok) {
        box.value = text;
        box.hidden = false;
        box.select();
        try { ok = document.execCommand('copy'); } catch (e) {}
        if (ok) box.hidden = true;
      }
      btn.innerHTML = ok ? `${ICON('check')}Copied` : 'Copy it from the box';
    }
    function openFiles() {
      if (daily) return;
      let solved = 0;
      ref('fileGrid').innerHTML = Array.from({length: N}, (_, i) => {
        const x = store.games[i + 1];
        const st = !x ? 'new' : x.status === 'won' ? 'won' : x.status === 'lost' ? 'lost' : Array.isArray(x.guesses) && x.guesses.length ? 'prog' : 'new';
        if (st === 'won') solved++;
        const mark = {won: '✓', lost: '✗', prog: '•', new: ''}[st];
        const said = {won: def.done, lost: 'unsolved', prog: 'in progress', new: 'not started'}[st];
        return `<button type="button" class="gk-file ${st}${i === cur ? ' cur' : ''}" data-i="${i}" aria-label="${Unit} ${i + 1}, ${said}"><span>${i + 1}</span><small aria-hidden="true">${mark}</small></button>`;
      }).join('');
      ref('tally').textContent = `${solved} of ${N} ${def.units} ${def.done}.`;
      show(filesD);
    }
    function go(i, first) {
      if (busy || daily) return;
      pinsShown = null;
      cur = (i + N) % N;
      store.current = cur;
      g = game(cur);
      ctl.enter();
      render({fresh: true});
      save();
      if (opts.onCase) opts.onCase(cur + 1, !!first);
    }
    function replay() {
      if (busy || daily) return;
      pinsShown = null;
      store.games[cur + 1] = def.fresh(cur, true);
      g = store.games[cur + 1];
      ctl.enter();
      render({fresh: true});
      save();
    }

    function wait4(msg, retry) {
      board.innerHTML = `<div class="gk-wait"><p>${esc(msg)}</p>${retry ? '<button class="gk-btn" data-act="retry" type="button">Try again</button>' : ''}</div>`;
    }
    async function loadDaily() {
      pinsShown = null;
      g = null;
      meta();
      wait4(`Fetching the ${unit}…`);
      let s;
      try { s = await daily.load(); } catch (e) { if (alive) wait4(e.message, true); return; }
      if (!alive) return;
      if (!s) { wait4(`There’s no daily ${unit} for this day.`); return; }
      lastS = s;
      const mine = (dailySaves()[daily.saveKey] || {}).order;
      g = ctl.fromServer(s, Array.isArray(mine) ? mine : null);
      const lede = daily.lede(s);
      ref('lede').textContent = lede;
      ref('lede').hidden = !lede;
      ctl.enter();
      render({fresh: true});
    }

    const api = {
      root, board, stage, ref, act, F, MAX, cue, wait, toast, flip, fit, save, meta, render, arm, mistake, mistakeTo, send, win, lose, shuffle, esc, cap, daily,
      get g() { return g; }, get cur() { return cur; }, get busy() { return busy; }, set busy(v) { busy = v; meta(); },
      alive: () => alive, reduced
    };
    ctl = def.board(api);

    function onClick(e) {
      const t = e.target, dlg = t.closest('dialog');
      if (dlg && t === dlg) { dlg.close(); return; }
      const card = t.closest('.gk-card');
      if (card && board.contains(card)) { if (!busy && g && g.status === 'play') ctl.pick(card); return; }
      const file = t.closest('.gk-file');
      if (file) { filesD.close(); go(+file.dataset.i); return; }
      const a = t.closest('[data-act]');
      if (!a) return;
      switch (a.dataset.act) {
        case 'prev': go(cur - 1); break;
        case 'next': go(cur + 1); break;
        case 'files': openFiles(); break;
        case 'help': show(howD); break;
        case 'submit': if (!busy && g && g.status === 'play' && ctl.canSubmit()) ctl.submit(); break;
        case 'result': if (!busy && g) openResult(); break;
        case 'again': replay(); break;
        case 'copy': copy(a); break;
        case 'next-close': resD.close(); go(cur + 1); break;
        case 'again-close': resD.close(); replay(); break;
        case 'close': a.closest('dialog').close(); break;
        case 'retry': if (daily) loadDaily(); break;
        default: if (!busy && g && g.status === 'play') ctl.act(a.dataset.act, a);
      }
    }
    root.addEventListener('click', onClick);
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { fit(); if (ctl.resized) ctl.resized(); }); });
    ro.observe(board);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive) { fit(); if (ctl.resized) ctl.resized(); } });

    if (daily) loadDaily();
    else {
      let first = Number.isInteger(opts.caseIndex) ? opts.caseIndex : store.current;
      if (!(first >= 0 && first < N)) first = 0;
      go(first, true);
    }

    return {
      go(n) { if (!daily && Number.isInteger(n) && n >= 1 && n <= N && n - 1 !== cur) go(n - 1); },
      state: () => (daily ? null : store),
      destroy() {
        alive = false;
        if (party) party(true);
        ro.disconnect();
        cancelAnimationFrame(raf);
        clearTimeout(tt);
        clearTimeout(armT);
        if (ctl.destroy) ctl.destroy();
        root.removeEventListener('click', onClick);
        root.querySelectorAll('dialog').forEach(d => { if (d.open) d.close(); });
        root.innerHTML = '';
      }
    };
  }
  return {title: def.title, cases: N, key: KEY, mount};
}

site.kit = {make, rng, shuffle, esc, cap, reduced, ICON, MAX};
})();

/* The names of the games, which are drawings (tools/make_names.py puts them in the home page) and join in.
   Hoodwink's eye follows the pointer or your last tap, and winks when you get one wrong. Knot turns a notch with every
   group and comes undone when you win. A needle pulls thread through Thread the Needle as your own thread grows, and
   Running Stitch gets sewn, a quarter of its letters for each group.
   Corkboard.names.title(id) is the drawing for a game's own page; names.show(box, id, how it's going) moves it. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {};
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const NAME = {'red-herring': 'Hoodwink', knot: 'Knot', 'thread-the-needle': 'Thread the Needle', 'running-stitch': 'Running Stitch'};
const names = site.names = {};

// A copy of the home page's drawing. Its clip paths get ids of their own.
names.title = id => {
  const nm = document.querySelector(`#home [data-game="${id}"] .nm`);
  if (!nm) return NAME[id] || '';
  return `<span class="sr">${NAME[id]}</span><span class="${nm.className.replace(/ (wink|wide|loose|run)\b/g, '')}" aria-hidden="true">${nm.innerHTML.replace(/\bnm(\d)/g, 'pl$1')}</span>`;
};

// Eyes ------------------------------------------------------------------------------------------
let at = null, raf = 0;
function look() {
  raf = 0;
  if (!at) return;
  document.querySelectorAll('.nm .open').forEach(eye => {
    const white = eye.querySelector('.white'), svg = eye.ownerSVGElement, r = svg.getBoundingClientRect();
    if (!r.width || r.bottom < -200 || r.top > innerHeight + 200) return;
    const unit = r.height / svg.viewBox.baseVal.height, cx = r.left + white.cx.baseVal.value * unit, cy = r.top + (white.cy.baseVal.value - svg.viewBox.baseVal.y) * unit;
    const dx = at.x - cx, dy = at.y - cy, d = Math.hypot(dx, dy) || 1, far = Math.min(1, d / (r.height * .9));
    eye.style.setProperty('--px', (dx / d * far * white.rx.baseVal.value * .36).toFixed(2));
    eye.style.setProperty('--py', (dy / d * far * white.ry.baseVal.value * .5).toFixed(2));
  });
}
const see = e => { at = {x: e.clientX, y: e.clientY}; if (!raf && !calm()) raf = requestAnimationFrame(look); };
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') see(e); }, {passive: true});
addEventListener('pointerdown', see, {passive: true});
function wink(nm, ms = 520) {
  if (!nm || calm()) return;
  nm.classList.add('wink');
  setTimeout(() => { if (nm.dataset.end !== 'lost') nm.classList.remove('wink'); }, ms);
}

// Thread ----------------------------------------------------------------------------------------
// f is how much of the thread is through, from 0 to 1. The needle sits at its end.
function pull(nm, f) {
  const runs = [...nm.querySelectorAll('.run')], needles = [...nm.querySelectorAll('.needle')];
  if (!runs.length) return;
  const long = runs.map(p => p.getTotalLength()), all = long[0] + long[1], to = f * all;
  nm.dataset.f = f;
  runs.forEach((p, k) => {
    const d = Math.max(0, Math.min(long[k], to - (k ? long[0] : 0)));
    p.style.strokeDasharray = d > .5 ? `${d} ${long[k] + 20}` : `0 ${long[k] + 20}`;
    p.style.opacity = d > .5 ? '' : '0';
    const here = k ? to > long[0] : to <= long[0], n = needles[k];
    n.classList.toggle('off', !here);
    if (!here) return;
    const b = p.getPointAtLength(d), a = p.getPointAtLength(Math.max(0, d - 4)), turn = d > 1 ? Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI : -8;
    n.setAttribute('transform', `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${turn.toFixed(1)}) translate(-3 0)`);
  });
}
const pulling = new WeakMap();
function pullTo(nm, f, ms = 620, from = +(nm.dataset.f || 0)) {
  cancelAnimationFrame(pulling.get(nm));
  if (calm() || !ms || Math.abs(f - from) < .001) { pull(nm, f); return; }
  const t0 = performance.now();
  const step = t => {
    const q = Math.min(1, Math.max(0, (t - t0) / ms)), e = 1 - Math.pow(1 - q, 3);
    pull(nm, from + (f - from) * e);
    if (q < 1 && nm.isConnected) pulling.set(nm, requestAnimationFrame(step));
  };
  pull(nm, from);
  pulling.set(nm, requestAnimationFrame(step));
}

// How a game is going: {part: 0 to 1, groups found, mistakes, status: 'play', 'won' or 'lost'}. Safe to call as often as
// you like; only a change moves anything. The first call for a drawing just sets it.
names.show = (box, id, {part = 0, found = 0, mistakes = 0, status = 'play'}) => {
  const nm = box && box.querySelector('.nm');
  if (!nm) return;
  const was = nm._was, now = `${part} ${found} ${mistakes} ${status}`;
  if (was && was.now === now) return;
  const slipped = was && status === 'play' && mistakes > was.mistakes;
  nm._was = {now, mistakes};
  nm.dataset.end = status;
  if (id === 'red-herring') {
    nm.classList.toggle('wide', status === 'won');
    nm.classList.toggle('wink', status === 'lost');
    if (slipped) wink(nm, 800);
  } else if (id === 'knot') {
    nm.style.setProperty('--turn', found);
    nm.classList.toggle('loose', status === 'won');
  } else if (id === 'thread-the-needle') pullTo(nm, part, was ? 620 : 0);
  else if (id === 'running-stitch') {
    const sew = [...nm.querySelectorAll('.sew')], n = Math.round(sew.length * found / 4);
    sew.forEach((g, k) => {
      const off = k >= n;
      if (g.classList.contains('off') === off) return;
      g.style.transitionDelay = was && !off ? `${(k % 4) * 90}ms` : '';
      g.classList.toggle('off', off);
    });
  }
};

// The home page: each name does its trick once as you arrive, and again under the mouse.
const TRICK = {
  'red-herring': nm => wink(nm, 260),
  knot: nm => nm.style.setProperty('--turn', (+nm.style.getPropertyValue('--turn') || 0) + 1),
  'thread-the-needle': nm => pullTo(nm, 1, 1100, 0),
  'running-stitch': nm => { nm.classList.add('run'); setTimeout(() => { if (!nm.matches('.block:hover .nm')) nm.classList.remove('run'); }, 1200); }
};
names.home = root => {
  root.querySelectorAll('.block').forEach((b, k) => {
    const nm = b.querySelector('.nm'), trick = () => { if (!calm()) TRICK[b.dataset.game](nm); };
    if (b.dataset.game === 'thread-the-needle') pull(nm, 1);
    setTimeout(() => { if (b.offsetParent) trick(); }, 500 + k * 170);
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') trick(); });
    b.addEventListener('pointerleave', () => nm.classList.remove('run'));
  });
};
})();

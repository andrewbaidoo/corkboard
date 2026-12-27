/* Corkboard's feel: the springy movements the games share, built on Motion (site/vendor/motion.js).
   Each one does nothing when Motion is missing or the visitor asks for reduced motion, so the games work the same without it. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {};
const M = () => window.Motion;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const live = () => !!M() && !calm();
const tidy = (el, ...props) => () => props.forEach(p => el.style.removeProperty(p));
const feel = site.feel = {live};

// Cards slide from where they were (before: key -> rect) to where they are now, on a spring.
// how.tilt twists each card a little in flight, like paper; how.stagger delays each card after the last.
feel.glide = (before, els, key, how = {}) => {
  if (!live()) return false;
  const m = M();
  let n = 0;
  els.forEach(el => {
    const b = before.get(key(el));
    if (!b) return;
    const a = el.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    const tilt = how.tilt ? (n % 2 ? 1 : -1) * (1.5 + Math.random() * 3.5) : 0;
    m.animate(el, {transform: [`translate(${dx}px,${dy}px) rotate(${tilt.toFixed(1)}deg)`, 'none']},
      {type: m.spring, bounce: how.bounce == null ? .2 : how.bounce, duration: how.duration || .55, delay: how.stagger ? n * how.stagger : 0})
      .then(tidy(el, 'transform'), () => {});
    n++;
  });
  return true;
};

// A solved group lands: the bar pops in on a spring and a ring of its colour spreads from it, its name settles,
// its tacks drop in, the thread is drawn across, and the board (stage) takes the weight. Paper only flies at the end.
feel.land = (band, stage) => {
  if (!band || !live()) return;
  const m = M(), col = getComputedStyle(band).backgroundColor;
  band.classList.remove('rh-fresh', 'kn-fresh', 'gk-fresh');
  m.animate(band, {transform: ['scale(.9)', 'none']}, {type: m.spring, bounce: .5, duration: .55}).then(tidy(band, 'transform'), () => {});
  band.animate([{outline: `6px solid ${col}`, outlineOffset: '0px'}, {outline: '1px solid transparent', outlineOffset: '18px'}], {duration: 800, delay: 50, easing: 'cubic-bezier(.2,.7,.3,1)'});
  const name = band.querySelector('b'), list = band.querySelector('span');
  if (name) m.animate(name, {transform: ['scale(1.35)', 'none'], opacity: [0, 1]}, {type: m.spring, bounce: .45, duration: .5, delay: .05}).then(tidy(name, 'transform', 'opacity'), () => {});
  if (list) m.animate(list, {transform: ['translateY(6px)', 'none'], opacity: [0, 1]}, {duration: .3, delay: .16}).then(tidy(list, 'transform', 'opacity'), () => {});
  band.querySelectorAll('.rh-tack,.kn-tack,.gk-tack').forEach((t, k) => {
    m.animate(t, {transform: ['translateY(-12px) scale(1.5)', 'none'], opacity: [0, 1]}, {type: m.spring, bounce: .45, duration: .45, delay: .1 + k * .08})
      .then(tidy(t, 'transform', 'opacity'), () => {});
  });
  const thread = band.querySelector('svg');
  if (thread) thread.animate([{clipPath: 'inset(0 100% 0 0)'}, {clipPath: 'inset(0 0 0 0)'}], {duration: 420, delay: 220, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'backwards'});
  if (stage) stage.animate([{transform: 'none'}, {transform: 'translateY(3px)'}, {transform: 'translateY(-1px)'}, {transform: 'none'}], {duration: 260, delay: 40, easing: 'ease-out'});
};

// A burst of paper scraps and pins flying out from x, y (page coordinates in the viewport) and falling away: the end of a game.
// o.n pieces, spread over o.w by o.h at the start; o.speed [lowest, highest] in px a second; o.size scales them;
// o.fan is how wide they spread, in radians around straight up; o.ring draws a ring of that size first; o.pins: false
// leaves out the pins. Returns the layer, so a skip can take it away early; null when motion is off.
feel.burst = (x, y, o = {}) => {
  if (calm()) return null;
  const n = o.n || 40, [v0, v1] = o.speed || [560, 1120], size = o.size || 1, life = o.life || 1.15, gr = o.gravity || 2100;
  const cols = o.cols || ['var(--l1)', 'var(--l2)', 'var(--l3)', 'var(--l4)', 'var(--paper)'];
  const layer = document.createElement('div');
  layer.className = 'fx-bits';
  layer.setAttribute('aria-hidden', 'true');
  if (o.ring) {
    const ring = document.createElement('b');
    ring.className = 'fx-ring';
    ring.style.cssText = `left:${x}px;top:${y}px;width:${o.ring}px;height:${o.ring}px`;
    layer.appendChild(ring);
    ring.animate([{transform: 'translate(-50%,-50%) scale(.55)', opacity: .7}, {transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0}], {duration: 520, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards'});
  }
  for (let i = 0; i < n; i++) {
    const el = document.createElement('i'), pin = o.pins !== false && i % 8 === 0;
    el.className = pin ? 'fx-bit fx-pin' : 'fx-bit';
    if (pin) el.style.width = el.style.height = (12 * size).toFixed(1) + 'px';
    else {
      el.style.background = cols[i % cols.length];
      el.style.width = ((8 + Math.random() * 6) * size).toFixed(1) + 'px';
      el.style.height = ((12 + Math.random() * 9) * size).toFixed(1) + 'px';
    }
    el.style.left = (x + (Math.random() - .5) * (o.w || 0)).toFixed(1) + 'px';
    el.style.top = (y + (Math.random() - .5) * (o.h || 0)).toFixed(1) + 'px';
    layer.appendChild(el);
    const a = -Math.PI / 2 + (Math.random() - .5) * (o.fan || 2.6), v = v0 + Math.random() * (v1 - v0), k = 1.9;
    const T = life + Math.random() * life * .5, vx = Math.cos(a) * v, vy = Math.sin(a) * v;
    const spin = (Math.random() < .5 ? -1 : 1) * (300 + Math.random() * 600), flips = 1 + Math.random() * 3, frames = [];
    for (let f = 0; f <= 18; f++) {
      const t = T * f / 18, e = (1 - Math.exp(-k * t)) / k;
      const dx = vx * e, dy = gr * t / k + (vy - gr / k) * e;
      frames.push({transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) rotate(${(spin * t / T).toFixed(0)}deg) rotateX(${(flips * 360 * t / T).toFixed(0)}deg)`, opacity: t > T * .7 ? Math.max(0, 1 - (t - T * .7) / (T * .3)) : 1});
    }
    el.animate(frames, {duration: T * 1000, easing: 'linear', fill: 'forwards'});
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), (life * 1.5 + .3) * 1000);
  return layer;
};

// The result card fills in after a win: the title pops and each row of squares springs in, one after another.
feel.tally = (title, rows) => {
  if (!live()) return;
  const m = M();
  if (title) m.animate(title, {transform: ['scale(.6)', 'none'], opacity: [0, 1]}, {type: m.spring, bounce: .5, duration: .5, delay: .08}).then(tidy(title, 'transform', 'opacity'), () => {});
  rows.forEach((row, r) => [...row.children].forEach((sq, c) =>
    m.animate(sq, {transform: ['scale(0)', 'none']}, {type: m.spring, bounce: .5, duration: .4, delay: .2 + r * .07 + c * .02}).then(tidy(sq, 'transform'), () => {})));
};

// A spent pin pops out of the board and falls away; done() runs when it has gone.
feel.drop = (pin, done) => {
  if (!live()) { done(); return; }
  M().animate(pin, {transform: ['none', 'translateY(-12px) scale(1.25)', 'translate(10px,32px) rotate(75deg) scale(.6)'], opacity: [1, 1, 0]}, {duration: .65, ease: [.3, .1, .6, 1]})
    .then(() => { done(); tidy(pin, 'transform', 'opacity')(); }, done);
};
})();

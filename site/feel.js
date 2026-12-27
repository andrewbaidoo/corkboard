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

// A solved group lands: its four black tiles have just come together, so the bar fills the gaps between them, its name and
// words come up into it, and the board (stage) takes the weight. Paper only flies at the end.
feel.land = (band, stage) => {
  if (!band || !live()) return;
  const m = M();
  band.classList.remove('rh-fresh', 'kn-fresh', 'gk-fresh');
  m.animate(band, {transform: ['scale(.965)', 'none']}, {type: m.spring, bounce: .5, duration: .5}).then(tidy(band, 'transform'), () => {});
  [...band.children].forEach((el, k) => {
    m.animate(el, {transform: ['translateY(16px)', 'none'], opacity: [0, 1]}, {type: m.spring, bounce: .3, duration: .45, delay: .04 + k * .07}).then(tidy(el, 'transform', 'opacity'), () => {});
  });
  if (stage) stage.animate([{transform: 'none'}, {transform: 'translateY(4px)'}, {transform: 'translateY(-1px)'}, {transform: 'none'}], {duration: 240, easing: 'ease-out'});
};

// Squares of paper thrown out from x, y (in the viewport) and falling away: the end of a game.
// o.n pieces, spread over o.w by o.h at the start; o.speed [lowest, highest] in px a second; o.size scales them;
// o.fan is how wide they spread, in radians around straight up. Returns the layer, so a skip can take it away early;
// null when motion is off.
feel.burst = (x, y, o = {}) => {
  if (calm()) return null;
  const n = o.n || 40, [v0, v1] = o.speed || [560, 1120], size = o.size || 1, life = o.life || 1.15, gr = o.gravity || 2100;
  const cols = o.cols || ['var(--yellow)', 'var(--orange)', 'var(--blue)', 'var(--pink)'];
  const layer = document.createElement('div');
  layer.className = 'fx-bits';
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < n; i++) {
    const el = document.createElement('i'), side = (12 + Math.random() * 12) * size;
    el.className = 'fx-bit';
    el.style.background = cols[i % cols.length];
    el.style.width = side.toFixed(1) + 'px';
    el.style.height = (side * (i % 3 ? 1 : .36)).toFixed(1) + 'px';
    el.style.left = (x + (Math.random() - .5) * (o.w || 0)).toFixed(1) + 'px';
    el.style.top = (y + (Math.random() - .5) * (o.h || 0)).toFixed(1) + 'px';
    layer.appendChild(el);
    const a = -Math.PI / 2 + (Math.random() - .5) * (o.fan || 2.6), v = v0 + Math.random() * (v1 - v0), k = 1.9;
    const T = life + Math.random() * life * .5, vx = Math.cos(a) * v, vy = Math.sin(a) * v;
    const spin = (Math.random() < .5 ? -1 : 1) * (200 + Math.random() * 500), frames = [];
    for (let f = 0; f <= 18; f++) {
      const t = T * f / 18, e = (1 - Math.exp(-k * t)) / k;
      const dx = vx * e, dy = gr * t / k + (vy - gr / k) * e;
      frames.push({transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) rotate(${(spin * t / T).toFixed(0)}deg)`, opacity: t > T * .8 ? Math.max(0, 1 - (t - T * .8) / (T * .2)) : 1});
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

// A mistake: one of the dots jumps and falls away; done() runs when it has gone.
feel.drop = (dot, done) => {
  if (!live()) { done(); return; }
  M().animate(dot, {transform: ['none', 'translateY(-12px) scale(1.25)', 'translate(10px,32px) scale(.6)'], opacity: [1, 1, 0]}, {duration: .65, ease: [.3, .1, .6, 1]})
    .then(() => { done(); tidy(dot, 'transform', 'opacity')(); }, done);
};
})();

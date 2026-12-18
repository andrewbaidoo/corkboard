/* Corkboard's feel: the springy movements both games share, built on Motion (site/vendor/motion.js).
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

// A solved group lands: the bar settles with a spring, its tacks drop in, and the thread is drawn across.
feel.land = band => {
  if (!band || !live()) return;
  const m = M();
  band.classList.remove('rh-fresh', 'kn-fresh');
  m.animate(band, {transform: ['scale(.94)', 'none']}, {type: m.spring, bounce: .42, duration: .5}).then(tidy(band, 'transform'), () => {});
  band.querySelectorAll('.rh-tack,.kn-tack').forEach((t, k) => {
    m.animate(t, {transform: ['translateY(-12px) scale(1.5)', 'none'], opacity: [0, 1]}, {type: m.spring, bounce: .45, duration: .45, delay: .1 + k * .08})
      .then(tidy(t, 'transform', 'opacity'), () => {});
  });
  const thread = band.querySelector('svg');
  if (thread) thread.animate([{clipPath: 'inset(0 100% 0 0)'}, {clipPath: 'inset(0 0 0 0)'}], {duration: 420, delay: 220, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'backwards'});
};

// A spent pin pops out of the board and falls away; done() runs when it has gone.
feel.drop = (pin, done) => {
  if (!live()) { done(); return; }
  M().animate(pin, {transform: ['none', 'translateY(-12px) scale(1.25)', 'translate(10px,32px) rotate(75deg) scale(.6)'], opacity: [1, 1, 0]}, {duration: .65, ease: [.3, .1, .6, 1]})
    .then(() => { done(); tidy(pin, 'transform', 'opacity')(); }, done);
};
})();

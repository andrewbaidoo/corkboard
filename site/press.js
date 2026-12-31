/* Corkboard's touch: what pressing feels like, a light buzz on Android phones, and sounds.
   Every button, link and card gets the class "down" while it is held, and for at least a moment after a quick tap,
   so the press always shows (the styles say what down looks like). Corkboard.cue('pick') plays the buzz and the sound
   for a moment in a game. Each part does nothing where it is switched off or the device can't do it.
   The switches live in the footer: sound and vibration are on until a visitor turns them off (vibration only where a phone can buzz).
   iPhones can't vibrate for a website at all; the one thing they allow is the tick of a native switch, so there
   every card and button carries an invisible switch that the visitor's own tap flips (see Ticks below).
   In the iPhone app none of that is needed: the app brings site.native.buzz(kind, o), which has the phone do it. */
(() => {
'use strict';
const site = window.Corkboard = window.Corkboard || {};

const KEYS = {sound: ['corkboard-sound', true], buzz: ['corkboard-buzz', true]};
const pref = name => { const [key, def] = KEYS[name]; try { const v = localStorage.getItem(key); return v === null ? def : v === '1'; } catch (e) { return def; } };
// Every choice is kept, so a later change of default never overrides what a visitor picked.
const setPref = (name, on) => { const [key] = KEYS[name]; try { localStorage.setItem(key, on ? '1' : '0'); } catch (e) {} };

// Pressing. iPhones only show :active when the page listens for touches, so listen.
const PRESS = 'button,a[href],[role=button]';
const KEYCAP = '.btn,.rh-btn,.kn-btn,.gk-btn,.rh-chip,.kn-chip,.gk-chip,.menu .pill,.block,.set,.d-now';
const HOLD = 90;   // ms: the shortest a press shows, so a quick tap still reads as one
let down = null, since = 0, pend = null, timer = 0;
const release = el => el.classList.remove('down');
function press(el) {
  if (pend) { clearTimeout(timer); release(pend); pend = null; }
  if (down && down !== el) release(down);
  down = el;
  since = performance.now();
  el.classList.add('down');
}
function up() {
  if (!down) return;
  const el = down, left = HOLD - (performance.now() - since);
  down = null;
  if (left <= 0) { release(el); return; }
  pend = el;
  timer = setTimeout(() => { release(el); if (pend === el) pend = null; }, left);
}
const pressable = el => el && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
document.addEventListener('touchstart', () => {}, {passive: true});
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !e.isPrimary) return;
  const el = e.target.closest && e.target.closest(PRESS);
  if (!pressable(el)) return;
  press(el);
  if (el.matches(KEYCAP)) { if (e.pointerType !== 'mouse') buzz('press'); play('press'); }
}, {capture: true, passive: true});
['pointerup', 'pointercancel', 'dragstart'].forEach(t => document.addEventListener(t, up, {capture: true, passive: true}));
document.addEventListener('pointerout', e => { if (down && !down.contains(e.relatedTarget)) up(); }, {capture: true, passive: true});
document.addEventListener('keydown', e => {
  if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
  const el = document.activeElement;
  if (!el || !el.matches || !el.matches(PRESS) || !pressable(el) || (e.key === ' ' && el.matches('a'))) return;
  press(el);
}, true);
document.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') up(); }, true);
addEventListener('blur', up);

// Vibration, on phones that can do it (Android).
const coarse = matchMedia('(pointer: coarse)');
const vibrates = () => typeof navigator.vibrate === 'function' && coarse.matches;
// Every solved group lands with a thump, a little heavier each time, and two ticks after it. When a puzzle is solved the
// groups tick in turn, the words come down with a heavy thud and a little trill, and the result card ticks once per row
// as it fills.
const BUZZ = {press: 7, pick: 10, unpick: 6, wrong: 80,
  solve: o => [20 + 4 * Math.min(4, Math.max(1, o.n || 1)), 70, 14, 60, 14],
  roll: [10, 100, 10, 100, 10, 100, 10],
  stamp: [55, 90, 14, 60, 14, 60, 30],
  tally: o => [0, 200, ...Array.from({length: Math.min(8, o.n || 4) * 2 - 1}, (_, i) => i % 2 ? 62 : 8)]};   // waits for the rows to start
const native = site.native && site.native.buzz;
function buzz(kind, o = {}) {
  if (native) { if (!document.hidden && pref('buzz')) native(kind, o); return; }
  const p = typeof BUZZ[kind] === 'function' ? BUZZ[kind](o) : BUZZ[kind];
  if (!vibrates() || document.hidden || !pref('buzz') || !p) return;
  try { navigator.vibrate(p); } catch (e) {}
}

// Ticks, on iPhones. Flipping an <input type=checkbox switch> plays the system tick, and since iOS 26.5 only when the
// visitor's own tap flips it, never a click from script. So each card and button gets an invisible label wired to a
// hidden switch, laid over the whole button: the tap lands on the label, the switch flips and the phone ticks, and the
// tap still reaches the button as usual. The switch's own click goes no further, so nothing happens twice.
// One light tick per tap is all an iPhone gives a web page: no double tick for a solved group, no long one for a mistake.
// iPads have no tick to give, and announce themselves as Macs, so they are left alone. Links don't get one either.
const iphone = !native && /iPhone|iPod/.test(navigator.userAgent) && navigator.maxTouchPoints > 0;
const canBuzz = () => !!native || vibrates() || iphone;
// Only type=button: a label inside a submit button would take over the tap, and the form would not send.
const TICK = 'button[type=button]:is(.rh-card,.kn-card,.gk-card,.btn,.rh-btn,.kn-btn,.gk-btn,.rh-chip,.kn-chip,.gk-chip),.theme button[type=button]';
function ticks() {
  if (!iphone) return;
  if (!pref('buzz')) { document.querySelectorAll('.tick').forEach(t => t.remove()); return; }
  document.querySelectorAll(TICK).forEach(el => {
    if (el.querySelector(':scope > .tick')) return;
    const t = document.createElement('label');
    t.className = 'tick';
    t.setAttribute('aria-hidden', 'true');
    t.innerHTML = '<input type="checkbox" switch tabindex="-1">';
    el.append(t);
  });
}
if (iphone) {
  document.addEventListener('click', e => { if (e.target.matches && e.target.matches('.tick > input')) e.stopPropagation(); }, true);
  new MutationObserver(recs => { if (recs.some(r => r.addedNodes.length || r.removedNodes.length)) ticks(); })
    .observe(document.documentElement, {childList: true, subtree: true});
}

// Sound, made on the spot with Web Audio, so there are no sound files to load.
let ac = null, out = null, noise = null;
const strings = new Map();
function engine() {
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac.state === 'closed' ? null : ac; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}   // mix with music, and stay quiet when an iPhone is on silent
  try { ac = new AC({latencyHint: 'interactive'}); } catch (e) { return null; }
  const soft = ac.createWaveShaper(), curve = new Float32Array(1025);   // rounds off the rare moment when sounds pile up, and leaves quiet ones alone
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(i / 512 - 1);
  soft.curve = curve;
  soft.oversample = '2x';
  out = ac.createGain();
  out.gain.value = .7;
  out.connect(soft);
  soft.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
// A gain that swells to peak and dies away, feeding the output.
function env(t, peak, attack, decay, into = out) {
  const g = ac.createGain();
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(.0001, t + attack + decay);
  g.connect(into);
  return g;
}
function tone(t, {type = 'sine', f, to, glide, peak, attack = .002, decay}) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + (glide || decay));
  o.connect(env(t, peak, attack, decay));
  o.start(t);
  o.stop(t + attack + decay + .05);
}
function hiss(t, {f, to, q = 1, kind = 'bandpass', peak, attack = .002, decay}) {
  const s = ac.createBufferSource(), flt = ac.createBiquadFilter();
  s.buffer = noise;
  flt.type = kind;
  flt.Q.value = q;
  flt.frequency.setValueAtTime(f, t);
  if (to) flt.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
  s.connect(flt);
  flt.connect(env(t, peak, attack, decay));
  s.start(t, Math.random() * .6);
  s.stop(t + attack + decay + .05);
}
// A plucked string (Karplus-Strong), kept once made. damp below 1 mutes it.
function string(f, damp = .9985) {
  const key = `${Math.round(f)}/${damp}`;
  if (strings.has(key)) return strings.get(key);
  const sr = ac.sampleRate, b = ac.createBuffer(1, Math.round(sr * 1.4), sr), d = b.getChannelData(0);
  const n = Math.max(2, Math.round(sr / f - .5));
  let last = 0, peak = 0;
  for (let i = 0; i < n; i++) { last = last * .45 + (Math.random() * 2 - 1) * .55; d[i] = last; }
  for (let i = n; i < d.length; i++) d[i] = damp * .5 * (d[i - n] + d[i - n - 1 < 0 ? 0 : i - n - 1]);
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  if (peak) for (let i = 0; i < d.length; i++) d[i] /= peak;
  strings.set(key, b);
  return b;
}
function pluck(t, f, peak = .32, damp) {
  const s = ac.createBufferSource(), soft = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = string(f, damp);
  soft.type = 'lowpass';
  soft.frequency.value = 3200;
  g.gain.setValueAtTime(peak, t);
  g.gain.setTargetAtTime(.0001, t + .5, .25);
  s.connect(soft);
  soft.connect(g);
  g.connect(out);
  s.start(t);
  s.stop(t + 1.4);
}
const G = [392, 493.88, 587.33, 783.99];   // G B D G: each group found rings a little higher
const pin = (t, lift = 1, peak = .34) => {   // a tile going down: a short woody knock with a tick on top
  tone(t, {type: 'triangle', f: 560 * lift, to: 280 * lift, glide: .04, peak, decay: .08});
  tone(t, {f: 300 * lift, to: 150 * lift, glide: .04, peak: peak * .6, decay: .07});
  hiss(t, {f: 3400, q: 1.2, peak: peak * .7, decay: .012});
};
const rustle = (t, span, grains, peak) => {   // paper: short bursts of filtered noise
  for (let i = 0; i < grains; i++) hiss(t + Math.random() * span, {f: 2200 + Math.random() * 3200, q: .7 + Math.random() * .8, peak: peak * (.4 + Math.random() * .6), decay: .02 + Math.random() * .035});
};
const strum = (t, notes, peak) => notes.forEach((f, k) => pluck(t + k * .028, f, peak));
const SOUNDS = {
  press: t => { hiss(t, {f: 3000, q: .8, peak: .22, decay: .01}); tone(t, {type: 'triangle', f: 1400, to: 900, peak: .08, decay: .02}); },
  pick: (t, o) => pin(t, [1, 1.122, 1.26, 1.335][Math.min(3, Math.max(0, (o.n || 1) - 1))] * (.98 + Math.random() * .04)),
  unpick: t => { tone(t, {type: 'triangle', f: 600, to: 900, glide: .03, peak: .2, decay: .045}); hiss(t, {f: 4500, q: 1.4, peak: .14, decay: .008}); },
  clear: (t, o) => { for (let k = 0; k < Math.min(4, o.n || 1); k++) SOUNDS.unpick(t + k * .045); },
  shuffle: t => { hiss(t, {f: 900, to: 3000, q: .6, peak: .2, attack: .06, decay: .22}); rustle(t, .3, 11, .32); },
  solve: (t, o) => {   // a string plucked, a brighter note on top, and two knocks after it
    const f = G[Math.min(3, Math.max(0, (o.n || 1) - 1))];
    pluck(t, f, .4);
    pluck(t + .03, f * 2, .13);
    pin(t + .1, 1.3, .24);
    pin(t + .18, 1.4, .2);
  },
  roll: t => { for (let k = 0; k < 4; k++) pin(t + k * .11, 1.15 + k * .1, .2); },   // each group hops in turn
  tally: (t, o) => { for (let k = 0; k < Math.min(8, o.n || 4); k++) tone(t + .2 + k * .07, {type: 'triangle', f: 1500 + k * 140, to: 1350 + k * 126, peak: .14, decay: .04}); },
  reveal: t => pluck(t, 196, .3, .992),
  wrong: t => {
    [[0, 1, .38], [.12, .86, .3]].forEach(([at, low, peak]) => {   // two wooden knocks, the second lower: no
      tone(t + at, {f: 640 * low, to: 560 * low, peak: peak * .7, decay: .06});
      tone(t + at, {type: 'triangle', f: 300 * low, to: 170 * low, peak, decay: .1});
      hiss(t + at, {f: 1000 * low, q: 1.5, peak: peak * .8, decay: .02});
    });
    tone(t + .56, {type: 'triangle', f: 2600, to: 2350, peak: .08, decay: .05});   // the dot hits the floor
    tone(t + .69, {type: 'triangle', f: 2500, to: 2300, peak: .04, decay: .04});
  },
  stamp: t => {
    hiss(t, {f: 1800, kind: 'lowpass', peak: .7, attack: .001, decay: .08});   // the words come down
    tone(t, {f: 125, to: 46, glide: .18, peak: .9, decay: .3});
    tone(t, {type: 'triangle', f: 220, to: 110, glide: .1, peak: .35, decay: .15});
    strum(t + .07, [196, 293.66, 392, 493.88, 587.33], .2);
    rustle(t + .12, .8, 16, .1);
  }
};
function play(kind, o = {}) {
  if (!SOUNDS[kind] || document.hidden || !pref('sound') || !engine()) return;
  try { SOUNDS[kind](ac.currentTime + .005, o); } catch (e) {}
}

// A moment in a game: pick, unpick, clear, shuffle, solve, reveal, wrong, roll, stamp or tally.
// o.n says which tile or group it was, or how many rows the result card has.
site.cue = (kind, o = {}) => { buzz(kind, o); play(kind, o); };

// The footer switches: sound for everyone, vibration only where a phone can buzz.
const NAMES = {sound: 'Sound', buzz: 'Vibration'};
function paint() {
  const which = (canBuzz() ? ['sound', 'buzz'] : ['sound']).join(' ');
  document.querySelectorAll('[data-senses]').forEach(box => {
    if (box.dataset.has !== which) {
      box.innerHTML = which.split(' ').map(n => `<button type="button" data-sense="${n}"></button>`).join('');
      box.dataset.has = which;
    }
    box.querySelectorAll('[data-sense]').forEach(b => {
      const n = b.dataset.sense, on = pref(n);
      b.setAttribute('aria-pressed', String(on));
      b.textContent = `${NAMES[n]} ${on ? 'on' : 'off'}`;
    });
  });
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-sense]');
  if (!b) return;
  const n = b.dataset.sense, on = !pref(n);
  setPref(n, on);
  paint();
  if (n === 'buzz') ticks();
  if (on && n === 'sound') play('pick', {n: 1});
  if (on && n === 'buzz') buzz('solve');
});
addEventListener('storage', e => { if (e.key === KEYS.sound[0] || e.key === KEYS.buzz[0]) { paint(); ticks(); } });
coarse.addEventListener && coarse.addEventListener('change', paint);
const start = () => { paint(); ticks(); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
site.senses = {paint, on: pref};
})();

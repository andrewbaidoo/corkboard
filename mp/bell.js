/* Telling you it's your turn when you aren't on the page: a notification on this device, an email, or both. The database writes down
   what you're waiting for ("Telling people it's their turn" in supabase/schema.sql), and supabase/functions/notify sends it. Nothing is
   set up, and the browser asks for nothing, until you press a button here. */
(() => {
'use strict';
const mp = window.mp, {el, cue, keep} = mp, cloud = window.Corkboard.cloud, FLAG = 'mp-bell';   // FLAG: this browser gets notifications: {token, uid}
const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
const coarse = matchMedia('(pointer: coarse)').matches, THIS = !coarse ? 'computer' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
const SW = `sw.js?url=${encodeURIComponent(cloud.CONFIG.url)}&key=${encodeURIComponent(cloud.CONFIG.key)}`;
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const bells = new Set(), no = say => Object.assign(new Error(say), {no: true});   // .no: something to tell the player, as when the database refuses
let know = null, asking = null;   // what the database says this player has asked for: {key, mail, device, email: {to, ok}}

const mine = async () => { if (!able) return null; const r = await navigator.serviceWorker.getRegistration(); return r && r.pushManager ? r.pushManager.getSubscription() : null; };
function learn(x) { know = x; bells.forEach(b => (b.isConnected ? paint(b) : bells.delete(b))); return x; }
// Ask once, the first time something on the page needs to know
function find(again) {
  if (!asking || again) asking = mine().catch(() => null).then(s => mp.peek('my_messages', s ? {p_token: s.endpoint} : {})).then(learn);
  asking.catch(() => { asking = null; });
  return asking;
}
const can = () => !!know && ((able && !!know.key) || know.mail), on = () => !!know && (know.device || !!(know.email && know.email.ok));

/* A button for one of the games: "Tell me when it's my turn". ask and said: what it says before and after, such as 'it’s my turn' and
   'it’s your turn'. It stays out of sight in a browser that neither can do this nor gets offered emails. */
mp.bell = (ask, said = ask) => {
  const b = el('p', {class: 'mp-tellrow', hidden: true});
  b.words = [ask, said];
  bells.add(b);
  if (know) paint(b); else find().catch(() => {});
  return b;
};
function paint(b) {
  const was = b.dataset.on, now = !can() ? 'no' : on() ? 'yes' : 'ask';
  if (was === now) return;
  b.dataset.on = now;
  b.hidden = now === 'no';
  b.replaceChildren(...(now === 'yes' ? [`We’ll tell you when ${b.words[1]}. `, el('button', {class: 'mp-link', type: 'button', onclick: open}, 'Change')] : [el('button', {class: 'btn', type: 'button', onclick: open}, `Tell me when ${b.words[0]}`)]));
}

// ---------- on this device ----------
async function add() {
  // Asking has to come first: some browsers only show the question straight after a press
  const said = await Notification.requestPermission();
  if (said === 'denied') return;   // the card says what to do about that
  if (said !== 'granted') throw no('You closed the question your browser asked. Press the button again and choose Allow.');
  const r = await navigator.serviceWorker.register(SW);
  await navigator.serviceWorker.ready;
  let s = await r.pushManager.getSubscription();
  const want = bytes(know.key), has = s && s.options && s.options.applicationServerKey;
  if (s && has && String(new Uint8Array(has)) !== String(want)) { await s.unsubscribe(); s = null; }
  try { s = s || await r.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: want}); }
  catch (e) { throw no('This browser wouldn’t set that up. It may be a private window, or its notifications may be switched off.'); }
  await save(s);
  // One to begin with, so you know what they look like, and that this device lets them through
  await r.showNotification('Corkboard', {body: 'This is how we’ll tell you it’s your turn.', tag: 'corkboard', icon: 'icon-192.png', badge: 'badge.png', data: {url: `multiplayer${location.hash}`}});
}
async function save(s) {
  const j = s.toJSON(), x = await mp.ask('add_device', {p_kind: 'web', p_token: j.endpoint, p_keys: j.keys});
  keep.set(FLAG, {token: j.endpoint, uid: cloud.state.user && cloud.state.user.id});
  learn(x);
}
async function drop() {
  const s = await mine().catch(() => null), was = s ? s.endpoint : (keep.get(FLAG) || {}).token;
  keep.drop(FLAG);
  if (s) await s.unsubscribe().catch(() => {});
  if (was) learn(await mp.ask('drop_device', {p_token: was})); else learn({...know, device: false});
}
// Notifications are on in this browser, but it's another player now, or the browser has a new address: say so to the database
async function mend() {
  const f = keep.get(FLAG);
  if (!f || !able || !cloud.hasStoredSession()) return;
  const x = await find(), s = await mine();
  if (Notification.permission !== 'granted') { keep.drop(FLAG); if (x.device) learn(await mp.ask('drop_device', {p_token: f.token})); return; }
  if (s && !x.device && cloud.state.user) await save(s);
}

// ---------- the card where you choose ----------
function open() {
  const said = el('p', {class: 'mp-callout', role: 'status', 'aria-live': 'polite'}), dev = el('section'), mail = el('section'), done = el('button', {class: 'btn', type: 'button', onclick: () => d.close()});
  const d = el('dialog', {class: 'mp-card mp-tell', 'aria-labelledby': 'tell-t'}, el('h2', {id: 'tell-t'}, 'When it’s your turn'), el('p', null, 'We can tell you when a friend has moved and you’re not on the page.'), dev, mail, said, done);
  let other = false;   // typing in another address
  const say = t => { said.textContent = t; };
  const push = (label, fn, cls) => el('button', {class: cls === undefined ? 'btn' : cls, type: 'button', onclick: async e => {
    const b = e.currentTarget;
    b.disabled = true;
    say('');
    try { await fn(); cue('pick'); } catch (x) { say(x.no ? x.message : 'That didn’t get through. Check your connection and try again.'); }
    if (b.isConnected) b.disabled = false;
    draw();
  }}, label);
  function draw() {
    const blocked = able && Notification.permission === 'denied', to = know.email;
    done.textContent = on() || to ? 'Done' : 'Not now';
    done.classList.toggle('go', on() || !!to);
    dev.replaceChildren(...(!able ? [el('p', null, window.Corkboard.native ? 'The app can’t show notifications yet, but we can email you.' : 'This browser can’t show notifications, but we can email you.')]
      : !know.key ? []
      : know.device ? [el('p', null, `This ${THIS} gets a notification. `, push('Turn it off', drop, 'mp-link'))]
      : blocked ? [el('p', null, 'Your browser is blocking notifications from Corkboard. You can allow them in its settings.')]
      : [push(`Notify me on this ${THIS}`, add, 'btn go')]));
    if (!know.mail && !to) { mail.replaceChildren(); return; }
    if (to && !other) {
      mail.replaceChildren(el('p', null, to.ok ? `Emails go to ${to.to}. ` : `We’ve sent a link to ${to.to}. Press it and you’re set. `, push(to.ok ? 'Stop them' : 'Use another address', to.ok ? async () => { learn(await mp.ask('set_email', {p_email: null})); } : async () => { other = true; }, 'mp-link')));
      return;
    }
    const label = !able || !know.key ? 'Your email address' : know.device ? 'By email too' : 'Or by email';
    if (mail.querySelector('input')) { mail.querySelector('label').textContent = label; return; }   // don't take away what's being typed
    const i = el('input', {id: 'tell-m', type: 'email', autocomplete: 'email', required: true, placeholder: 'you@example.com', value: cloud.state.user && !cloud.state.user.guest ? cloud.state.user.email : ''});
    const send = push('Email me', async () => { if (!i.reportValidity()) return; learn(await mp.ask('set_email', {p_email: i.value.trim()})); other = false; mail.replaceChildren(); });
    mail.replaceChildren(el('form', {onsubmit: e => { e.preventDefault(); send.click(); }}, el('label', {for: 'tell-m'}, label), el('div', {class: 'mp-row'}, i, send)));
  }
  const live = setInterval(() => { if (know.email && !know.email.ok && document.visibilityState !== 'hidden') find(true).then(() => { if (know.email && know.email.ok) draw(); }).catch(() => {}); }, 8000);   // they may be pressing the link in their email right now
  d.addEventListener('close', () => { clearInterval(live); d.remove(); });
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  document.body.append(d);
  draw();
  d.showModal();
}

/* The links in our emails: #yes-key says that emails may come here, #stop-key ends them. Stopping takes a press, because some mail
   programs open every link in an email to look at it. */
mp.answer = (main, what, key) => {
  const h = el('h1'), p = el('p', {class: 'mp-say'}), row = el('div', {class: 'mp-row'}), back = () => el('a', {class: 'btn', href: '#home'}, 'Go to Multiplayer');
  main.append(el('div', {class: 'mp-front'}, h, p, row));
  const show = (title, text, ...x) => { h.textContent = title; p.textContent = text; row.replaceChildren(...x); };
  const go = async yes => {
    show('One moment', '');
    try {
      const r = await mp.peek('answer_email', {p_key: key, p_yes: yes});
      if (yes) show(r.found ? 'You’re set' : 'That link has run out', r.found ? `We’ll email ${r.to} when it’s your turn.` : 'You can ask for a new one from any of your games.', back());
      else show('We’ve stopped the emails', 'And we’ve deleted your address.', back());
    } catch (e) { show('That didn’t get through', 'Check your connection and try again.', el('button', {class: 'btn go', type: 'button', onclick: () => go(yes)}, 'Try again')); }
  };
  if (what === 'yes') go(true); else show('Stop the emails?', 'We won’t email you about your games any more, and we’ll delete your address.', el('button', {class: 'btn go', type: 'button', onclick: () => go(false)}, 'Stop them'));
};
if (able) navigator.serviceWorker.addEventListener('message', e => { if (e.data && typeof e.data.go === 'string') location.hash = e.data.go; });
setTimeout(() => mend().catch(() => {}), 1500);
})();

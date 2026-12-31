/* What this browser does for Corkboard while no page of it is open: show the message that it's your turn, and open the game when it's
   pressed. It's only installed for people who ask for those (mp/bell.js). It keeps no pages or files. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch (x) { /* a message without anything in it still has to show something */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Corkboard', {
    body: m.body || 'It’s your turn.', tag: m.tag || 'corkboard', renotify: true, icon: 'icon-192.png', badge: 'badge.png', data: {url: m.url || 'multiplayer'}}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data || {}).url || 'multiplayer', self.registration.scope), same = u => new URL(u).pathname.replace(/\.html$/, '') === url.pathname.replace(/\.html$/, '');
  if (url.origin !== self.location.origin) return;
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({type: 'window', includeUncontrolled: true})).filter(c => same(c.url));
    const there = open.find(c => new URL(c.url).hash === url.hash.replace(/\.me$/, '')), tab = there || open[0];
    if (!tab) return self.clients.openWindow(url.href);
    if (!there) tab.postMessage({go: url.hash});
    return tab.focus();
  })());
});
// Now and then a browser gets a new address for its messages. Whoever knows the old one may put the new one in its place.
self.addEventListener('pushsubscriptionchange', e => {
  e.waitUntil((async () => {
    const was = e.oldSubscription, now = e.newSubscription || (was && await self.registration.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: was.options.applicationServerKey}));
    if (!was || !now) return;
    const api = new URL(self.location.href).searchParams;
    await fetch(`${api.get('url')}/rest/v1/rpc/renew_device`, {method: 'POST', headers: {apikey: api.get('key'), 'Content-Type': 'application/json'}, body: JSON.stringify({p_old: was.endpoint, p_token: now.endpoint, p_keys: now.toJSON().keys})});
  })());
});

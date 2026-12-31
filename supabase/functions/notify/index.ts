/* Tells players it's their turn, on their devices and by email. The database calls this when a message is due (private.ring in
   supabase/schema.sql), and this asks the database which ones are (take_messages). Nothing in the call matters, so anybody may make
   it, and "Verify JWT" is off for this function.
   Emails go through resend.com, with its key in the secret RESEND_API_KEY. Without one, only devices get messages. */

const env = (k: string) => Deno.env.get(k) ?? '';
const API = env('SUPABASE_URL'), SITE = env('SITE_URL') || 'https://corkboard.games/', RESEND = env('RESEND_API_KEY'), US = 'hello@corkboard.games';
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

type Device = {id: number; kind: string; token: string; keys: {p256dh: string; auth: string}};
type Message = {id: number; kind: string; game: string; code: string; who: string; more: Record<string, never>; devices: Device[]; email: {to: string; key: string; pass: string | null} | null};

// ---------- the database ----------
const SECRET = (() => { try { const all = JSON.parse(env('SUPABASE_SECRET_KEYS')); return all.default ?? Object.values(all)[0]; } catch { return env('SUPABASE_SERVICE_ROLE_KEY'); } })() as string;
async function ask(fn: string, args: Record<string, unknown> = {}) {
  const r = await fetch(`${API}/rest/v1/rpc/${fn}`, {method: 'POST', body: JSON.stringify(args), signal: AbortSignal.timeout(10000),
    headers: {apikey: SECRET, ...(SECRET.startsWith('eyJ') ? {Authorization: `Bearer ${SECRET}`} : {}), 'Content-Type': 'application/json'}});
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? null : r.json();
}

// ---------- what a message says: the sentence, and what the button in an email says ----------
const NAME: Record<string, string> = {trap: 'Set the Trap', hoodwinker: 'The Hoodwinker', 'tongue-tied': 'Tongue-Tied', 'hanging-by-a-thread': 'Hanging by a Thread', 'stitch-up': 'Stitch-Up', 'beat-my-daily': 'Beat My Daily', 'tourist-trap': 'Tourist Trap'};
const DAILY: Record<string, string> = {'red-herring': 'Hoodwink', knot: 'Knot', 'thread-the-needle': 'Thread the Needle', 'running-stitch': 'Running Stitch'};
const COLOUR: Record<string, string> = {'tongue-tied': '#ff5c35', 'hanging-by-a-thread': '#7fb0ff', 'stitch-up': '#ffb0d0'};
export function say({kind, game, who, more}: Pick<Message, 'kind' | 'game' | 'who'> & {more: Record<string, unknown>}): [string, string] {
  const miss = Number(more.miss) || 0, n = Number(more.n) || 1;
  switch (kind) {
    case 'joined': return game === 'trap' ? [`${who} has joined your game. Set a trap for them.`, 'Set your trap'] : game === 'beat-my-daily' ? [`${who} has joined your game.`, 'Go to the game'] : [`${who} is here. Come and play.`, 'Play'];
    case 'trap': return [`${who} has set ${more.round ? 'another' : 'a'} trap for you.`, 'Play it'];
    case 'lost': return [`${who} ran out of guesses on your trap.`, 'See how it went'];
    case 'won': return [miss ? `${who} got out of your trap with ${miss} mistake${miss > 1 ? 's' : ''}.` : `${who} saw through all of your trap.`, 'See how it went'];
    case 'daily': return [`${who} has played today’s ${DAILY[String(more.puzzle)] ?? 'daily'}. Can you beat that?`, 'Have a go'];
    case 'tried': return [n > 1 ? `${n} people have tried your trap so far.` : more.lost ? `${who} ran out of guesses on your trap.` : `${who} got out of your trap.`, 'See how your trap is doing'];
  }
  return ['Something has happened in your game.', 'Go to the game'];
}

// ---------- to a browser ----------
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const utf8 = (s: string) => new TextEncoder().encode(s);
const join = (...xs: Uint8Array[]) => { const out = new Uint8Array(xs.reduce((n, x) => n + x.length, 0)); let at = 0; xs.forEach(x => { out.set(x, at); at += x.length; }); return out; };
const ECDH = {name: 'ECDH', namedCurve: 'P-256'}, ECDSA = {name: 'ECDSA', namedCurve: 'P-256'};
async function hkdf(from: ArrayBuffer | Uint8Array, salt: Uint8Array, info: Uint8Array, n: number) {
  const key = await crypto.subtle.importKey('raw', from as BufferSource, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource}, key, n * 8));
}
// Lock a message so that only the browser it's for can read it, and not the service that carries it (RFC 8291). pair and salt are for testing.
export async function lock(text: string, keys: {p256dh: string; auth: string}, pair?: CryptoKeyPair, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const theirs = bytes(keys.p256dh), mine = pair ?? await crypto.subtle.generateKey(ECDH, true, ['deriveBits']) as CryptoKeyPair;
  const open = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
  const shared = await crypto.subtle.deriveBits({name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs as BufferSource, ECDH, false, [])}, mine.privateKey, 256);
  const from = await hkdf(shared, bytes(keys.auth), join(utf8('WebPush: info\0'), theirs, open), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(from, salt, utf8('Content-Encoding: aes128gcm\0'), 16) as BufferSource, 'AES-GCM', false, ['encrypt']);
  const shut = await crypto.subtle.encrypt({name: 'AES-GCM', iv: await hkdf(from, salt, utf8('Content-Encoding: nonce\0'), 12) as BufferSource}, key, join(utf8(text), new Uint8Array([2])) as BufferSource);
  return join(salt, new Uint8Array([0, 0, 16, 0, 65]), open, new Uint8Array(shut));
}
// The key that proves a message comes from Corkboard. It's made here the first time, and kept in the database.
let kept: Promise<{open: string; key: CryptoKey}> | null = null;
function ours() {
  kept ??= (async () => {
    let k = await ask('push_keys');
    if (!k) {
      const p = await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']) as CryptoKeyPair;
      k = await ask('push_keys', {p_new: {public: b64(await crypto.subtle.exportKey('raw', p.publicKey)), secret: await crypto.subtle.exportKey('jwk', p.privateKey)}});
    }
    return {open: k.public, key: await crypto.subtle.importKey('jwk', k.secret, ECDSA, false, ['sign'])};
  })();
  kept.catch(() => { kept = null; });
  return kept;
}
async function proof(to: string) {
  const {open, key} = await ours(), says = `${b64(utf8('{"typ":"JWT","alg":"ES256"}'))}.${b64(utf8(JSON.stringify({aud: new URL(to).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: `mailto:${US}`})))}`;
  return `vapid t=${says}.${b64(await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key, utf8(says)))}, k=${open}`;
}
// 'sent', 'gone' if that browser no longer takes messages, or what went wrong
async function push(m: Message, d: Device): Promise<string> {
  if (d.kind !== 'web') return 'not a browser';
  const live = m.kind === 'joined' && !['trap', 'beat-my-daily'].includes(m.game);   // somebody's waiting, which is no use to know tomorrow
  const body = await lock(JSON.stringify({title: NAME[m.game] ?? 'Corkboard', body: say(m)[0], url: `multiplayer#${m.game}-${m.code}${m.kind === 'tried' ? '' : '.me'}`, tag: m.code}), d.keys);
  const headers = {Authorization: await proof(d.token), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: live ? '900' : '86400', Urgency: live ? 'high' : 'normal', Topic: m.code};
  for (let t = 0; ; t++) {
    const r = await fetch(d.token, {method: 'POST', headers, body: body as BodyInit, redirect: 'manual', signal: AbortSignal.timeout(10000)});
    await r.body?.cancel();
    if (r.ok) return 'sent';
    if (r.status === 404 || r.status === 410) return 'gone';
    if (t || (r.status !== 429 && r.status < 500)) return `refused ${r.status}`;
    await wait(2000);
  }
}

// ---------- by email ----------
const safe = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export function letter(m: Message) {
  const {key, pass} = m.email!, yes = m.kind === 'confirm', [line, press] = yes ? ['Want an email when it’s your turn?', 'Yes, email me'] : say(m);
  const link = yes ? `${SITE}multiplayer#yes-${key}` : `${SITE}multiplayer#${m.game}-${m.code}${pass ? `.${pass}` : ''}`, stop = `${SITE}multiplayer#stop-${key}`;
  const more = yes ? 'Somebody asked Corkboard to email this address when a friend has moved in one of their games. If that was you, press the button.' : m.kind === 'tried' ? 'This is about the Tourist Trap you set.' : `This is about your game of ${NAME[m.game] ?? 'Corkboard'}.`;
  const foot = yes ? 'If it wasn’t you, ignore this and we won’t write again.' : 'You asked us to email you when it’s your turn.';
  const text = `${line}\n\n${more}\n\n${press}: ${link}\n\n${foot}${yes ? '' : `\nTo stop these emails: ${stop}`}\n\nCorkboard, ${SITE}`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe(line)}</title></head>
<body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#ffffff;">
<tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px;">
    <tr><td style="background:${COLOUR[m.game] ?? '#ffc800'};padding:26px 26px 28px;font:17px/1.5 Arial,Helvetica,sans-serif;color:#000000;">
      <p style="margin:0 0 34px;font:bold 17px/1.2 Arial,Helvetica,sans-serif;color:#000000;">Corkboard</p>
      <h1 style="margin:0 0 12px;font:bold 34px/1.05 Arial,Helvetica,sans-serif;letter-spacing:-1px;color:#000000;">${safe(line)}</h1>
      <p style="margin:0 0 26px;">${safe(more)}</p>
      <p style="margin:0;"><a href="${link}" style="display:inline-block;background:#000000;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:4px;">${safe(press)}</a></p>
    </td></tr>
    <tr><td style="padding:16px 26px 0;font:14px/1.5 Arial,Helvetica,sans-serif;color:#444444;">${safe(foot)} ${yes ? '' : `<a href="${stop}" style="color:#444444;">Stop these emails</a>. `}<a href="${SITE}" style="color:#444444;">corkboard.games</a></td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
  return {subject: line.replace(/\.$/, ''), text, html};
}
// Does Resend take our key? With a wrong one, or one that has been taken back, the site shouldn't offer emails at all
let taken: Promise<boolean> | null = null;
function canMail() {
  taken ??= (async () => {
    if (!RESEND) return false;
    const r = await fetch('https://api.resend.com/domains', {headers: {Authorization: `Bearer ${RESEND}`}, signal: AbortSignal.timeout(10000)}), why = (await r.text()).slice(0, 200);
    // A key that can only send may not look at that list, which is as good as a yes
    const no = (r.status === 401 || r.status === 403) && !why.includes('restricted_api_key');
    if (no) console.error(`no emails, Resend doesn't take the key: ${r.status} ${why}`);
    return !no;
  })().catch(() => { taken = null; return true; });
  return taken;
}
async function mail(m: Message): Promise<string> {
  const {to, key} = m.email!, away = `${API}/functions/v1/notify?stop=${key}`;
  for (let t = 0; ; t++) {
    const r = await fetch('https://api.resend.com/emails', {method: 'POST', signal: AbortSignal.timeout(10000), headers: {Authorization: `Bearer ${RESEND}`, 'Content-Type': 'application/json', 'Idempotency-Key': `corkboard-${m.id}`},
      body: JSON.stringify({from: `Corkboard <${US}>`, to: [to], ...letter(m), ...(m.kind === 'confirm' ? {} : {headers: {'List-Unsubscribe': `<${away}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'}})})});
    if (r.ok) { await r.body?.cancel(); return 'sent'; }
    const why = (await r.text()).slice(0, 200);
    if (r.status === 401 || r.status === 403) taken = null;   // look at the key again next time
    if (t || (r.status !== 429 && r.status < 500)) return `refused ${r.status} ${why}`;
    await wait(2000);
  }
}

// ---------- everything that's due ----------
async function send() {
  await ours();
  const due = await ask('take_messages', {p_mail: await canMail()}) as Message[], gone: number[] = [], count: Record<string, number> = {};
  const note = (how: string, id: number) => (r: string) => { if (r !== 'sent' && r !== 'gone') console.error(`message ${id}, ${how}: ${r}`); count[r] = (count[r] ?? 0) + 1; return r; };
  await Promise.all(due.flatMap(m => [
    ...m.devices.map(d => push(m, d).catch(e => String(e.message)).then(note('device', m.id)).then(r => { if (r === 'gone') gone.push(d.id); })),
    ...(m.email ? [mail(m).catch(e => String(e.message)).then(note('email', m.id))] : [])]));
  if (gone.length) await ask('drop_devices', {p_ids: gone});
  return {due: due.length, sent: count.sent ?? 0, gone: gone.length};
}
Deno.serve(async req => {
  const stop = new URL(req.url).searchParams.get('stop') ?? '', reply = (x: unknown, status = 200) => new Response(JSON.stringify(x), {status, headers: {'Content-Type': 'application/json'}});
  try {
    // The unsubscribe button that some mail programs show
    if (/^[0-9a-f-]{36}$/.test(stop)) {
      if (req.method !== 'POST') return new Response(null, {status: 302, headers: {Location: `${SITE}multiplayer#stop-${stop}`}});
      await ask('answer_email', {p_key: stop, p_yes: false});
      return reply({stopped: true});
    }
    if (req.method !== 'POST') return reply({ok: true});
    return reply(await send());
  } catch (e) { console.error(String((e as Error).message)); return reply({ok: false}, 500); }
});

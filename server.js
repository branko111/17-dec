// S111 — P2P rooms server (static files + email/Google login + SQLite + Stripe $5/week + WebRTC signalling)
// Only dependency: "ws". SQLite comes from Node's built-in node:sqlite (Node >= 22.13).
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const { WebSocketServer } = require('ws');
const { CITIES, CATS, TABS, ROOM_MAX } = require('./public/cities.js');

// ---------- config ----------
const env = process.env;
const PORT = +env.PORT || 3000;
const BASE_URL = (env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const DATA_DIR = env.DATA_DIR || path.join(__dirname, 'data');
const FREE_MODE = env.FREE_MODE === '1';               // skip payment (testing)
const TRIAL_DAYS = +env.TRIAL_DAYS || 0;               // free days after signup
const COOKIE_SECURE = BASE_URL.startsWith('https');
const STRIPE_KEY = env.STRIPE_SECRET_KEY || '';
const STRIPE_PRICE = env.STRIPE_PRICE_ID || '';
const STRIPE_WH = env.STRIPE_WEBHOOK_SECRET || '';
const GOOGLE_CLIENT_ID = env.GOOGLE_CLIENT_ID || '';
const ICE = JSON.parse(env.ICE_SERVERS || '[{"urls":"stun:stun.l.google.com:19302"},{"urls":"stun:stun1.l.google.com:19302"}]');
const DAY = 86400e3;

// ---------- database ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 's111.db'));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, pass TEXT, google_sub TEXT UNIQUE,
  name TEXT NOT NULL DEFAULT '', gender TEXT, phone TEXT DEFAULT '', share_phone INTEGER DEFAULT 0,
  paid_until INTEGER DEFAULT 0, stripe_customer TEXT, created INTEGER, last_login INTEGER, last_room TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, expires INTEGER);
CREATE TABLE IF NOT EXISTS logins(id INTEGER PRIMARY KEY, user_id INTEGER, at INTEGER, ip TEXT, method TEXT);
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, user_id INTEGER, at INTEGER, event TEXT, amount INTEGER, period_end INTEGER);
CREATE INDEX IF NOT EXISTS ix_cust ON users(stripe_customer);
`);
const q = {
  userByEmail: db.prepare('SELECT * FROM users WHERE email=?'),
  userById: db.prepare('SELECT * FROM users WHERE id=?'),
  userByGoogle: db.prepare('SELECT * FROM users WHERE google_sub=?'),
  userByCust: db.prepare('SELECT * FROM users WHERE stripe_customer=?'),
  insUser: db.prepare('INSERT INTO users(email,pass,google_sub,name,gender,phone,paid_until,created) VALUES(?,?,?,?,?,?,?,?)'),
  setGoogle: db.prepare('UPDATE users SET google_sub=? WHERE id=?'),
  setProfile: db.prepare('UPDATE users SET name=?, gender=?, phone=?, share_phone=? WHERE id=?'),
  setPaid: db.prepare('UPDATE users SET paid_until=? WHERE id=?'),
  setCust: db.prepare('UPDATE users SET stripe_customer=? WHERE id=?'),
  setLogin: db.prepare('UPDATE users SET last_login=? WHERE id=?'),
  setRoom: db.prepare('UPDATE users SET last_room=? WHERE id=?'),
  insSess: db.prepare('INSERT INTO sessions VALUES(?,?,?)'),
  getSess: db.prepare('SELECT * FROM sessions WHERE token=? AND expires>?'),
  delSess: db.prepare('DELETE FROM sessions WHERE token=?'),
  gcSess: db.prepare('DELETE FROM sessions WHERE expires<?'),
  insLogin: db.prepare('INSERT INTO logins(user_id,at,ip,method) VALUES(?,?,?,?)'),
  insPay: db.prepare('INSERT INTO payments(user_id,at,event,amount,period_end) VALUES(?,?,?,?,?)'),
};
setInterval(() => q.gcSess.run(Date.now()), 3600e3).unref();

// ---------- helpers ----------
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
function hashPass(p) { const salt = crypto.randomBytes(16); return salt.toString('hex') + ':' + crypto.scryptSync(p, salt, 64).toString('hex'); }
function checkPass(p, stored) {
  if (!stored) return false; const [s, h] = stored.split(':');
  const a = crypto.scryptSync(p, Buffer.from(s, 'hex'), 64), b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=').map(decodeURIComponent)).filter(x => x[0]));
function sessionUser(req) {
  const t = cookies(req).sid; if (!t) return null;
  const s = q.getSess.get(sha(t), Date.now()); return s ? q.userById.get(s.user_id) : null;
}
function startSession(res, user, req, method) {
  const t = crypto.randomBytes(32).toString('hex');
  q.insSess.run(sha(t), user.id, Date.now() + 30 * DAY);
  q.setLogin.run(Date.now(), user.id); q.insLogin.run(user.id, Date.now(), ip(req), method);
  res.setHeader('Set-Cookie', `sid=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}${COOKIE_SECURE ? '; Secure' : ''}`);
}
const ip = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const isActive = u => FREE_MODE || (u && u.paid_until > Date.now());
const pub = u => u && ({ id: u.id, email: u.email, name: u.name, gender: u.gender, phone: u.phone, share_phone: !!u.share_phone,
  active: isActive(u), paid_until: u.paid_until, free_mode: FREE_MODE, last_room: u.last_room });
function json(res, code, obj) { const b = JSON.stringify(obj); res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(b); }
function body(req, limit = 1e5) {
  return new Promise((ok, bad) => { let d = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > limit) { bad(new Error('too big')); req.destroy(); } else d.push(c); });
    req.on('end', () => ok(Buffer.concat(d))); req.on('error', bad); });
}
const hits = new Map(); // tiny rate limiter for auth
function limited(req, max = 20) {
  const k = ip(req), now = Date.now(), h = hits.get(k) || { n: 0, t: now };
  if (now - h.t > 600e3) { h.n = 0; h.t = now; } h.n++; hits.set(k, h); return h.n > max;
}
setInterval(() => hits.clear(), 3600e3).unref();
const clean = (s, n) => String(s || '').replace(/[<>"'`]/g, '').trim().slice(0, n);
const validEmail = e => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);

// ---------- Stripe (REST, no SDK) ----------
async function stripe(pathname, params) {
  const r = await fetch('https://api.stripe.com/v1/' + pathname, { method: 'POST',
    headers: { Authorization: 'Bearer ' + STRIPE_KEY, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || 'stripe error'); return j;
}
function verifyStripe(raw, header) {
  if (!STRIPE_WH || !header) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=')));
  const sigs = header.split(',').filter(p => p.startsWith('v1=')).map(p => p.slice(3));
  if (!parts.t || Math.abs(Date.now() / 1000 - +parts.t) > 300) return false;
  const exp = crypto.createHmac('sha256', STRIPE_WH).update(parts.t + '.' + raw).digest('hex');
  return sigs.some(s => s.length === exp.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(exp)));
}

// ---------- API ----------
const api = {
  'GET /api/config': (req, res) => json(res, 200, { google: GOOGLE_CLIENT_ID, ice: ICE, free: FREE_MODE, price: '$5 per week', stripe: !!(STRIPE_KEY && STRIPE_PRICE) }),
  'GET /api/me': (req, res) => json(res, 200, { user: pub(sessionUser(req)) }),

  'POST /api/signup': async (req, res, b) => {
    if (limited(req)) return json(res, 429, { error: 'Too many attempts, try later.' });
    const email = clean(b.email, 254).toLowerCase(), pass = String(b.password || '');
    const name = clean(b.name, 40), gender = ['m', 'f'].includes(b.gender) ? b.gender : null, phone = clean(b.phone, 25);
    if (!validEmail(email)) return json(res, 400, { error: 'Enter a valid email.' });
    if (pass.length < 8) return json(res, 400, { error: 'Password must be at least 8 characters.' });
    if (!name) return json(res, 400, { error: 'Enter a display name.' });
    if (!gender) return json(res, 400, { error: 'Choose male or female.' });
    if (q.userByEmail.get(email)) return json(res, 409, { error: 'That email is already registered. Sign in instead.' });
    const r = q.insUser.run(email, hashPass(pass), null, name, gender, phone, TRIAL_DAYS ? Date.now() + TRIAL_DAYS * DAY : 0, Date.now());
    const u = q.userById.get(r.lastInsertRowid); startSession(res, u, req, 'email-signup'); json(res, 200, { user: pub(u) });
  },
  'POST /api/signin': async (req, res, b) => {
    if (limited(req)) return json(res, 429, { error: 'Too many attempts, try later.' });
    const u = q.userByEmail.get(clean(b.email, 254).toLowerCase());
    if (!u || !checkPass(String(b.password || ''), u.pass)) return json(res, 401, { error: 'Wrong email or password.' });
    startSession(res, u, req, 'email'); json(res, 200, { user: pub(u) });
  },
  'POST /api/google': async (req, res, b) => {
    if (!GOOGLE_CLIENT_ID) return json(res, 400, { error: 'Google sign-in not configured.' });
    if (limited(req)) return json(res, 429, { error: 'Too many attempts, try later.' });
    const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(b.credential || ''));
    const t = await r.json();
    if (!r.ok || t.aud !== GOOGLE_CLIENT_ID || t.email_verified !== 'true') return json(res, 401, { error: 'Google sign-in failed.' });
    let u = q.userByGoogle.get(t.sub) || q.userByEmail.get(t.email.toLowerCase());
    if (!u) { const x = q.insUser.run(t.email.toLowerCase(), null, t.sub, clean(t.given_name || t.name, 40) || 'User', null, '', TRIAL_DAYS ? Date.now() + TRIAL_DAYS * DAY : 0, Date.now()); u = q.userById.get(x.lastInsertRowid); }
    else if (!u.google_sub) q.setGoogle.run(t.sub, u.id);
    startSession(res, u, req, 'google'); json(res, 200, { user: pub(q.userById.get(u.id)) });
  },
  'POST /api/signout': (req, res) => { const t = cookies(req).sid; if (t) q.delSess.run(sha(t));
    res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0'); json(res, 200, { ok: true }); },
  'POST /api/profile': (req, res, b) => {
    const u = sessionUser(req); if (!u) return json(res, 401, { error: 'Sign in first.' });
    const gender = ['m', 'f'].includes(b.gender) ? b.gender : u.gender;
    q.setProfile.run(clean(b.name, 40) || u.name, gender, clean(b.phone ?? u.phone, 25), b.share_phone ? 1 : 0, u.id);
    const nu = q.userById.get(u.id); refreshPeer(nu); json(res, 200, { user: pub(nu) });
  },
  'POST /api/checkout': async (req, res) => {
    const u = sessionUser(req); if (!u) return json(res, 401, { error: 'Sign in first.' });
    if (!STRIPE_KEY || !STRIPE_PRICE) return json(res, 400, { error: 'Payments are not configured yet.' });
    const p = { mode: 'subscription', 'line_items[0][price]': STRIPE_PRICE, 'line_items[0][quantity]': 1,
      success_url: BASE_URL + '/index.html?paid=1', cancel_url: BASE_URL + '/index.html?paid=0', client_reference_id: String(u.id) };
    if (u.stripe_customer) p.customer = u.stripe_customer; else p.customer_email = u.email;
    const s = await stripe('checkout/sessions', p); json(res, 200, { url: s.url });
  },
  'POST /api/portal': async (req, res) => {
    const u = sessionUser(req); if (!u?.stripe_customer) return json(res, 400, { error: 'No subscription yet.' });
    const s = await stripe('billing_portal/sessions', { customer: u.stripe_customer, return_url: BASE_URL + '/index.html' }); json(res, 200, { url: s.url });
  },
  'POST /api/stripe/webhook': async (req, res, b, raw) => {
    if (!verifyStripe(raw.toString('utf8'), req.headers['stripe-signature'])) return json(res, 400, { error: 'bad signature' });
    const ev = JSON.parse(raw), o = ev.data.object;
    if (ev.type === 'checkout.session.completed') {
      const u = q.userById.get(+o.client_reference_id);
      if (u) { q.setCust.run(o.customer, u.id); q.setPaid.run(Math.max(u.paid_until, Date.now() + 8 * DAY), u.id); q.insPay.run(u.id, Date.now(), ev.type, o.amount_total || 0, 0); }
    } else if (ev.type === 'invoice.paid') {
      const u = q.userByCust.get(o.customer) || (o.customer_email && q.userByEmail.get(o.customer_email.toLowerCase()));
      const end = (o.lines?.data?.[0]?.period?.end || o.period_end) * 1000;
      if (u) { if (!u.stripe_customer) q.setCust.run(o.customer, u.id); q.setPaid.run(end + DAY, u.id); q.insPay.run(u.id, Date.now(), ev.type, o.amount_paid, end); }
    } else if (ev.type === 'customer.subscription.deleted') {
      const u = q.userByCust.get(o.customer); if (u) { q.setPaid.run(Date.now(), u.id); q.insPay.run(u.id, Date.now(), ev.type, 0, 0); }
    }
    json(res, 200, { received: true });
  },
  'GET /api/stats': (req, res) => json(res, 200, { online: wss.clients.size, rooms: rooms.size }),
};

// ---------- static ----------
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const PROTECTED = new Set(CATS.map(c => '/' + c + '.html'));
function serveStatic(req, res, u) {
  let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
  if (PROTECTED.has(p) && !sessionUser(req)) { res.writeHead(302, { Location: '/signin.html?next=' + p.slice(1) }); return res.end(); }
  const f = path.join(PUB, path.normalize(p).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    const ext = path.extname(f), etag = `"${st.size}-${st.mtimeMs}"`;
    if (req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', ETag: etag,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin', 'Permissions-Policy': 'geolocation=(self), microphone=(self)' });
    fs.createReadStream(f).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); const key = req.method + ' ' + u.pathname;
  try {
    if (api[key]) {
      const raw = req.method === 'POST' ? await body(req) : Buffer.alloc(0);
      let b = {}; if (raw.length && !u.pathname.includes('webhook')) { try { b = JSON.parse(raw); } catch { return json(res, 400, { error: 'bad json' }); } }
      if (req.method === 'POST' && !u.pathname.includes('webhook')) { // CSRF: same-origin only
        const o = req.headers.origin; if (o && new URL(o).host !== req.headers.host) return json(res, 403, { error: 'bad origin' });
      }
      return await api[key](req, res, b, raw);
    }
    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, u);
    json(res, 404, { error: 'not found' });
  } catch (e) { console.error(e); if (!res.headersSent) json(res, 500, { error: e.message || 'server error' }); }
});

// ---------- WebRTC signalling: rooms of max 50 ----------
// room key: COUNTRY:CITY:cat:tab  (tab 1..40) -> Map(peerId -> peer)
const rooms = new Map();
const scopes = new Map();             // "COUNTRY:CITY:cat" -> Set(ws) watching tab counts
const peersByUser = new Map();        // userId -> ws (one active room per user)
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
const visible = (cat, a, b) => cat !== 'love' || (a.gender && b.gender && a.gender !== b.gender);
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
const peerInfo = p => ({ id: p.id, name: p.user.name, g: p.user.gender, lat: p.lat, lng: p.lng,
  phone: p.user.share_phone ? p.user.phone : '', since: p.since });
const validScope = (c, city, cat) => CITIES[c]?.some(x => x.code === city) && CATS.includes(cat);

function counts(scope) { const a = []; for (let t = 1; t <= TABS; t++) a.push(rooms.get(scope + ':' + t)?.size || 0); return a; }
const pending = new Set();
function pushCounts(scope) { // throttled 1/s per scope
  if (pending.has(scope)) return; pending.add(scope);
  setTimeout(() => { pending.delete(scope); const c = counts(scope); scopes.get(scope)?.forEach(ws => send(ws, { t: 'counts', counts: c })); }, 1000);
}
function leave(ws) {
  if (!ws.room) return; const r = rooms.get(ws.room);
  if (r) { r.delete(ws.id); for (const o of r.values()) if (visible(ws.cat, ws, o.ws)) send(o.ws, { t: 'gone', id: ws.id });
    if (!r.size) rooms.delete(ws.room); }
  pushCounts(ws.room.split(':').slice(0, 3).join(':')); ws.room = null;
}
function unwatch(ws) { if (ws.scope) { scopes.get(ws.scope)?.delete(ws); if (!scopes.get(ws.scope)?.size) scopes.delete(ws.scope); ws.scope = null; } }
function refreshPeer(user) { // profile changed -> update presence
  const ws = peersByUser.get(user.id); if (!ws) return; ws.user = user; ws.gender = user.gender;
  const r = ws.room && rooms.get(ws.room); if (!r) return;
  for (const o of r.values()) if (o.ws !== ws && visible(ws.cat, ws, o.ws)) send(o.ws, { t: 'peer', p: peerInfo(ws.peer) });
}

server.on('upgrade', (req, sock, head) => {
  if (new URL(req.url, 'http://x').pathname !== '/ws') return sock.destroy();
  const o = req.headers.origin; if (o && new URL(o).host !== req.headers.host) return sock.destroy();
  const user = sessionUser(req); if (!user) { sock.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return sock.destroy(); }
  wss.handleUpgrade(req, sock, head, ws => wss.emit('connection', ws, user));
});

wss.on('connection', (ws, user) => {
  ws.id = crypto.randomBytes(6).toString('hex'); ws.user = user; ws.gender = user.gender; ws.alive = true;
  const old = peersByUser.get(user.id); if (old && old !== ws) { send(old, { t: 'kicked', reason: 'You opened S111 in another tab/device.' }); old.close(); }
  peersByUser.set(user.id, ws);
  send(ws, { t: 'hello', id: ws.id, user: pub(user) });
  let msgs = 0; const rl = setInterval(() => msgs = 0, 1000);
  ws.on('pong', () => ws.alive = true);
  ws.on('message', raw => {
    if (++msgs > 40) return; let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'scope') {
      if (!validScope(m.country, m.city, m.cat)) return;
      unwatch(ws); ws.scope = `${m.country}:${m.city}:${m.cat}`;
      if (!scopes.has(ws.scope)) scopes.set(ws.scope, new Set()); scopes.get(ws.scope).add(ws);
      send(ws, { t: 'counts', counts: counts(ws.scope) });
    } else if (m.t === 'join') {
      const tab = m.tab | 0; if (!ws.scope || tab < 1 || tab > TABS) return;
      ws.user = q.userById.get(user.id); ws.gender = ws.user.gender;
      if (!isActive(ws.user)) return send(ws, { t: 'error', code: 'pay', msg: 'Subscription needed ($5 per week) to join a room.' });
      const cat = ws.scope.split(':')[2];
      if (cat === 'love' && !ws.gender) return send(ws, { t: 'error', code: 'gender', msg: 'Set male / female in your profile first.' });
      const key = ws.scope + ':' + tab; if (ws.room === key) return;
      const r = rooms.get(key) || new Map();
      if (r.size >= ROOM_MAX) return send(ws, { t: 'error', code: 'full', msg: `Room ${tab} is full (${ROOM_MAX}/${ROOM_MAX}). Try another tab.` });
      leave(ws);
      ws.room = key; ws.cat = cat; ws.tab = tab;
      ws.peer = { id: ws.id, ws, user: ws.user, lat: null, lng: null, since: Date.now() };
      if (Number.isFinite(m.lat) && Number.isFinite(m.lng) && Math.abs(m.lat) <= 90 && Math.abs(m.lng) <= 180) { ws.peer.lat = m.lat; ws.peer.lng = m.lng; }
      r.set(ws.id, ws.peer); rooms.set(key, r); q.setRoom.run(key, user.id);
      const list = [...r.values()].filter(o => o.ws !== ws && visible(cat, ws, o.ws)).map(peerInfo);
      send(ws, { t: 'joined', room: key, tab, peers: list, ice: ICE });
      for (const o of r.values()) if (o.ws !== ws && visible(cat, ws, o.ws)) send(o.ws, { t: 'peer', p: peerInfo(ws.peer) });
      pushCounts(ws.scope);
    } else if (m.t === 'leave') { leave(ws); send(ws, { t: 'left' }); }
    else if (m.t === 'pos') {
      if (!ws.room) return; const lat = +m.lat, lng = +m.lng;
      const ok = m.lat === null || (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180);
      if (!ok) return; ws.peer.lat = m.lat === null ? null : lat; ws.peer.lng = m.lat === null ? null : lng;
      const r = rooms.get(ws.room);
      for (const o of r.values()) if (o.ws !== ws && visible(ws.cat, ws, o.ws)) send(o.ws, { t: 'pos', id: ws.id, lat: ws.peer.lat, lng: ws.peer.lng });
    } else if (m.t === 'sig') { // relay WebRTC offer/answer/ice/ring etc. only inside the same room and only between visible peers
      const r = ws.room && rooms.get(ws.room); const to = r?.get(m.to);
      if (to && visible(ws.cat, ws, to.ws)) send(to.ws, { t: 'sig', from: ws.id, name: ws.user.name, data: m.data });
    }
  });
  ws.on('close', () => { clearInterval(rl); leave(ws); unwatch(ws); if (peersByUser.get(user.id) === ws) peersByUser.delete(user.id); });
});
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 30e3).unref();

server.listen(PORT, () => console.log(`S111 on :${PORT}  base=${BASE_URL}  free_mode=${FREE_MODE}  stripe=${!!STRIPE_KEY}`));

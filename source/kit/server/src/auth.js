'use strict';
// Sign-in on the server: passwords are checked against the same SHA-256 hashes the app keeps for each user,
// sessions are HMAC-signed tokens, and repeated failures lock the login for 15 minutes.
const crypto = require('crypto');

const SECRET = process.env.EQMS_SECRET || crypto.randomBytes(32).toString('hex');
const TTL_MIN = Number(process.env.EQMS_SESSION_MINUTES || 480);
const MAX_FAIL = 5;
const LOCK_MS = 15 * 60 * 1000;
const fails = new Map();
const revoked = new Set();

function enc(s) { return String(s).replace(/[^A-Za-z0-9._-]/g, (c) => '_' + c.charCodeAt(0).toString(16) + '_'); }
function pwHash(login, pw) { return crypto.createHash('sha256').update('eqms|' + String(login || '').toLowerCase() + '|' + String(pw || ''), 'utf8').digest('hex'); }
function day(v) { const m = String(v || '').match(/^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})/) || null; if (m) { const i = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(m[2]); if (i >= 0) return new Date(+m[3], i, +m[1]); } const n = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return n ? new Date(+n[1], +n[2] - 1, +n[3]) : null; }
function today() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function b64(s) { return Buffer.from(s).toString('base64url'); }
function sign(payload) { const p = b64(JSON.stringify(payload)); const h = crypto.createHmac('sha256', SECRET).update(p).digest('base64url'); return p + '.' + h; }
function verify(token) {
  if (!token || typeof token !== 'string' || token.indexOf('.') < 0 || revoked.has(token)) return null;
  const [p, h] = token.split('.');
  const want = crypto.createHmac('sha256', SECRET).update(p).digest('base64url');
  if (h.length !== want.length || !crypto.timingSafeEqual(Buffer.from(h), Buffer.from(want))) return null;
  let o; try { o = JSON.parse(Buffer.from(p, 'base64url').toString()); } catch (e) { return null; }
  if (!o || !o.e || Date.now() > o.e) return null;
  return o;
}
function locked(login) { const f = fails.get(login); return !!(f && f.until && f.until > Date.now()); }
function fail(login) { const f = fails.get(login) || { n: 0, until: 0 }; f.n += 1; if (f.n >= MAX_FAIL) { f.until = Date.now() + LOCK_MS; f.n = 0; } fails.set(login, f); }
function clear(login) { fails.delete(login); }

async function signIn(store, login0, password, ip) {
  const login = String(login0 || '').trim().toLowerCase();
  if (!login || !password) return { status: 400, body: { error: 'Enter the login ID and password.' } };
  if (locked(login)) { await store.logSession(login, false, ip, 'Refused, locked after repeated failures'); return { status: 423, body: { error: 'Locked' } }; }
  if (!(await store.hasUsers())) {
    // First run: the database is empty, so only the starting super administrator is accepted.
    if (login === 'superadmin' && password === 'Super@2026') {
      await store.logSession(login, true, ip, 'Bootstrap sign-in on an empty database');
      return { status: 200, body: { token: sign({ l: login, n: 'Super administrator', e: Date.now() + TTL_MIN * 60000, b: 1 }), login, name: 'Super administrator', bootstrap: true } };
    }
    fail(login); await store.logSession(login, false, ip, 'Failed, empty database'); return { status: 401, body: { error: 'Not correct' } };
  }
  const doc = await store.getDoc('R~rmUsers~' + enc(login));
  let u = null; try { u = doc && !doc.del ? JSON.parse(doc.j) : null; } catch (e) { u = null; }
  if (!u || u.pwH !== pwHash(u.login, password)) { fail(login); await store.logSession(login, false, ip, u ? 'Failed, wrong password' : 'Failed, unknown login'); return { status: 401, body: { error: 'Not correct' } }; }
  if (!u.active) { await store.logSession(login, false, ip, 'Refused, account deactivated'); return { status: 401, body: { error: 'Not correct' } }; }
  const lk = await store.getDoc('V~uaLock'); let locks = {}; try { locks = lk ? JSON.parse(lk.j) || {} : {}; } catch (e) { locks = {}; }
  if (locks[u.name]) { await store.logSession(login, false, ip, 'Refused, account locked in eQMS'); return { status: 423, body: { error: 'Locked' } }; }
  const jd = day(u.join); if (jd && jd > today()) { await store.logSession(login, false, ip, 'Refused, account starts on ' + u.join); return { status: 403, body: { error: 'The account ' + u.login + ' starts on ' + u.join + ', the joining date. You can sign in from that day.' } }; }
  const tu = day(u.tmpUntil); if (u.mustChange && tu && tu < today()) { await store.logSession(login, false, ip, 'Refused, temporary password expired'); return { status: 403, body: { error: 'The temporary password of ' + u.login + ' expired on ' + u.tmpUntil + '. Select Forgot your password, or ask the super administrator for a new one.' } }; }
  clear(login); await store.logSession(login, true, ip, 'Signed in');
  return { status: 200, body: { token: sign({ l: login, n: u.name, e: Date.now() + TTL_MIN * 60000 }), login, name: u.name } };
}
function middleware(req, res, next) {
  const h = req.headers.authorization || ''; const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  const o = verify(t); if (!o) { res.status(401).json({ error: 'Sign in first' }); return; }
  req.user = { login: o.l, name: o.n, bootstrap: !!o.b }; req.token = t; next();
}
function revoke(t) { if (t) revoked.add(t); }
module.exports = { signIn, middleware, revoke, pwHash, enc, verify, sign };

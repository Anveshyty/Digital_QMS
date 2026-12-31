'use strict';
// Sign-in, sessions and password checks for electronic signatures, on the server (b80).
// Passwords: the app's SHA-256 of 'eqms|login|password', kept on the server as a bcrypt hash, never sent to the browser.
// Sessions: a random token; the server keeps only its SHA-256, with the account's hash at sign-in (a reset or deactivation ends it),
// the time of the last activity (idle sign-out, EQMS_IDLE_MINUTES) and an end time (EQMS_SESSION_MINUTES).
// Failures: five per login ID, or thirty per address, in fifteen minutes lock the login for fifteen minutes. Counted in the database,
// so every server node sees them.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { bcryptOk, bcryptHash, pwHash, save, doc, PUBLISHED } = require('./policy/save');
const P = require('./policy/php');

const SESSION_MIN = () => Number(process.env.EQMS_SESSION_MINUTES || 480);
const IDLE_MIN = () => Number(process.env.EQMS_IDLE_MINUTES === undefined ? 15 : process.env.EQMS_IDLE_MINUTES);
const MAX_FAILS = 5;
const MAX_FAILS_IP = 30;
const LOCK_MINUTES = 15;
const DUMMY = '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';

class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
const enc = (s) => String(s).replace(/[^A-Za-z0-9._-]/g, (c) => '_' + c.charCodeAt(0).toString(16) + '_');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const J = (row) => { try { return row && !row.deleted ? JSON.parse(row.body) : null; } catch (e) { return null; } };

// one password check at a time per address, so parallel guesses cannot slip past the count (per server node)
const locks = new Map();
async function serialByIp(ip, fn) {
  const key = sha(ip || '').slice(0, 32); const prev = locks.get(key) || Promise.resolve();
  let release; const mine = new Promise((r) => { release = r; }); const chained = prev.then(() => mine);
  locks.set(key, chained);
  await prev; try { return await fn(); } finally { release(); if (locks.get(key) === chained) locks.delete(key); }
}

// Checks a password for signing in or for a signature, counts failures, and returns the account
async function checkPassword(store, login, password, ip, signing) {
  return serialByIp(ip, async () => {
    if ((await store.failsSince(login, LOCK_MINUTES)) >= MAX_FAILS || (await store.countEvents('client_ip', ip, 'failed', LOCK_MINUTES)) >= MAX_FAILS_IP) {
      await store.logSession(login, false, ip, 'Locked after repeated failures', 'refused');
      throw new ApiError(423, 'Locked');
    }
    const u = J(await store.findRow('R~rmUsers~' + enc(login)));
    const stored = (u && typeof u.pwH === 'string' && u.pwH) || DUMMY; // an unknown login ID takes as long as a wrong password
    if (!bcryptOk(pwHash(login, password), stored) || !u) {
      await store.logSession(login, false, ip, (signing ? 'Signature: ' : '') + (u ? 'Wrong password' : 'Unknown login ID'), 'failed');
      throw new ApiError(401, 'Not correct');
    }
    await accountUsable(store, u, login, ip, signing);
    return u;
  });
}

async function accountUsable(store, u, login, ip, signing) {
  if (P.empty(u.active)) { await store.logSession(login, false, ip, 'Account deactivated', 'refused'); throw new ApiError(401, 'Not correct'); }
  for (const id of signing ? ['V~uaLock', 'V~alLock'] : ['V~uaLock']) {
    const l = J(await store.findRow(id)) || {};
    if (P.isArr(l) && !P.empty(l[u.name])) { await store.logSession(login, false, ip, 'Account locked in eQMS', 'refused'); throw new ApiError(423, 'Locked'); }
  }
  const today = P.today();
  const join = P.parseDay(u.join);
  if (join && join.ymd > today.ymd) { await store.logSession(login, false, ip, 'Before the joining date', 'refused'); throw new ApiError(403, 'The account ' + login + ' starts on ' + u.join + ', the joining date. You can sign in from that day.'); }
  const until = P.parseDay(u.tmpUntil);
  if (!P.empty(u.mustChange) && until && until.ymd < today.ymd) { await store.logSession(login, false, ip, 'Temporary password expired', 'refused'); throw new ApiError(403, 'The temporary password of ' + login + ' expired on ' + u.tmpUntil + '. Select Forgot your password, or ask the super administrator for a new one.'); }
}

async function newSession(store, login, u, ip, via) {
  const token = crypto.randomBytes(32).toString('hex');
  await store.sessionPurge();
  await store.sessionCreate({ token_hash: sha(token), user_login: login, password_hash: u.pwH, ip, via, expires: Date.now() + SESSION_MIN() * 60000 });
  let ended = 0;
  if (process.env.EQMS_SINGLE_SESSION === 'true') ended = await store.sessionDeleteOthers(login, sha(token));
  await store.logSession(login, true, ip, (via === 'sso' ? 'Signed in with single sign-on' : 'Signed in') + (ended ? ', ' + ended + ' other session' + (ended > 1 ? 's' : '') + ' ended' : ''), 'in');
  return token;
}

async function signIn(store, body, ip) {
  const login = String(body.login || '').trim().toLowerCase(); const password = typeof body.password === 'string' ? body.password : '';
  if (!login || !password || login.length > 100) throw new ApiError(400, 'Enter the login ID and password.');
  if (process.env.EQMS_OIDC_ONLY === 'true') {
    const u0 = J(await store.findRow('R~rmUsers~' + enc(login)));
    if (!u0 || !/external|system/i.test(String(u0.kind || ''))) { await store.logSession(login, false, ip, 'Password sign-in refused, single sign-on only', 'refused'); throw new ApiError(403, 'Sign in with your company account (Sign in with Microsoft).'); }
  }
  const u = await checkPassword(store, login, password, ip, false);
  return { token: await newSession(store, login, u, ip, 'password'), login, name: u.name };
}

function bearer(req) { const h = String(req.headers.authorization || ''); const m = h.match(/^Bearer ([0-9a-f]{64})$/); return m ? sha(m[1]) : ''; }

// The signed-in user, from the account as it is now: deactivating it or resetting its password ends its sessions
async function currentUser(store, req) {
  const h = bearer(req);
  const s = h ? await store.sessionGet(h) : null;
  const u = s ? J(await store.findRow('R~rmUsers~' + enc(s.user_login))) : null;
  const known = P.isArr(u) ? [u.pwH || ''].concat(Array.isArray(u.pwHist) ? u.pwHist : []) : [];
  const reset = P.isArr(u) && !P.empty(u.mustChange) && (u.pwH || '') !== s.password_hash;
  if (!known.length || P.empty(u.active) || reset || known.indexOf(s.password_hash) < 0) throw new ApiError(401, h === '' ? 'Sign in first' : 'Your session has ended. Sign in again.');
  const idle = IDLE_MIN();
  if (idle > 0 && Date.now() - s.last > idle * 60000) {
    await store.sessionDelete(h); await store.logSession(s.user_login, true, ipOf(req), 'Signed out after ' + idle + ' minutes without activity', 'out');
    throw new ApiError(401, 'Your session ended after ' + idle + ' minutes without activity. Sign in again.');
  }
  // a poll in the background is not activity; the app says when the person used the keyboard or mouse
  const background = req.method === 'GET' && req.headers['x-eqms-active'] !== '1';
  if (!background && Date.now() - s.last > Math.min(20000, idle > 0 ? idle * 15000 : 20000)) await store.sessionTouch(h);
  return { login: s.user_login, name: String(u.name), roles: Array.isArray(u.roles) ? u.roles : [], token: h, via: s.via, kind: u.kind || '', dept: u.dept || '' };
}

// b81: behind EQMS_PROXY_HOPS proxies (Hostinger: 1) the address is the one the last of them added, which a visitor cannot write
function ipOf(req) {
  const hops = Number(process.env.EQMS_PROXY_HOPS || 0);
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  const sock = String((req.socket && req.socket.remoteAddress) || '');
  if (hops > 0) return xff.length >= hops ? xff[xff.length - hops] : sock;
  return xff.length ? xff[0] : sock;
}

// An electronic signature by the signed-in user, or by a second person at the same screen. Saving the log entry uses it up.
async function sign(store, user, body, ip) {
  const name = typeof body.name === 'string' ? body.name : '';
  let login = name === user.name ? user.login : '';
  if (!login) for (const d of await store.coll('rmUsers')) { const v = J({ body: d.j, deleted: d.del }); if (v && v.name === name) login = d.r; }
  const u = await checkPassword(store, login, typeof body.password === 'string' ? body.password : '', ip, true);
  const set = P.parseDay(u.pwSet);
  const days = Number(process.env.EQMS_PASSWORD_DAYS || 90);
  if (!P.empty(u.mustChange) || (set && days > 0 && set.addDays(days).ymd < P.today().ymd)) throw new ApiError(403, 'The password must be changed at the sign-in page first.');
  await store.signatureCreate({ signer_login: login, signer_name: u.name, session_login: user.login, ip, token_hash: user.token, method: 'password' });
  await store.logSession(login, true, ip, login === user.login ? 'Password entered to sign' : 'Password entered to sign, in the session of ' + user.login, 'signed');
  return { ok: true };
}

async function passwordUsed(store, user, body, ip) {
  const login = String(typeof body.login === 'string' ? body.login : '').toLowerCase();
  if (login !== user.login) throw new ApiError(403, 'Only for your own password.');
  if ((await store.countEvents('user_login', login, 'compared', LOCK_MINUTES)) >= 20) throw new ApiError(429, 'Too many attempts. Try again later.');
  await store.logSession(login, true, ip, 'New password compared with the earlier ones', 'compared');
  const u = J(await store.findRow('R~rmUsers~' + enc(login))) || {};
  const h = pwHash(login, typeof body.password === 'string' ? body.password : '');
  return { used: [u.pwH || ''].concat(u.pwHist || []).some((x) => x !== '' && bcryptOk(h, x)) };
}

// ---- the first account, and a new password for it when nobody knows it
function privateDir() { return process.env.EQMS_PRIVATE_DIR || path.dirname(process.env.EQMS_SQLITE_FILE || path.join(__dirname, '..', 'data', 'eqms.sqlite')); }
function temporaryPassword() {
  const password = 'Tmp' + String.fromCharCode(65 + crypto.randomInt(26)) + crypto.randomBytes(6).toString('hex') + '#' + crypto.randomInt(10, 100);
  const file = path.join(privateDir(), 'eqms-first-password.txt');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, 'eQMS first sign-in\n\nLogin ID: superadmin\nTemporary password: ' + password + '\n\nYou set your own password at the first sign-in. Then delete this file.\n', { mode: 0o600 });
  try { fs.chmodSync(file, 0o600); } catch (e) { }
  return password;
}
async function createSuperadmin(store) {
  if (await store.hasUsers()) return false;
  const password = temporaryPassword(); const day = P.dateDMY();
  const user = { name: 'Super administrator', dept: 'IT', roles: ['superadmin'], active: true, login: 'superadmin', pwH: bcryptHash(pwHash('superadmin', password)), pwHist: [], pwSet: day, mustChange: true, lastLogin: '',
    created: day, createdBy: 'System installation', kind: 'System account', hist: [{ when: day, who: 'System', text: 'Installed. The only account. The temporary password must be changed at the first sign-in.' }] };
  await save(store, [doc('R', 'rmUsers', 'superadmin', JSON.stringify(user)), doc('O', 'rmUsers', null, '["superadmin"]')], { login: '(system)', name: 'System' }, null);
  console.log('eQMS: the first account was created. Its temporary password is in ' + path.join(privateDir(), 'eqms-first-password.txt'));
  return true;
}
async function resetSuperadmin(store) {
  const ask = path.join(privateDir(), 'eqms-reset-superadmin.txt');
  if (!fs.existsSync(ask)) return false;
  try { fs.unlinkSync(ask); } catch (e) { return false; } // removed first: a file that cannot be removed would reset the password again and again
  const row = await store.findRow('R~rmUsers~superadmin');
  if (!row) throw new ApiError(503, 'There is no superadmin account to reset.');
  const u = JSON.parse(row.body); const day = P.dateDMY();
  const text = 'Password reset by the owner of the server, and the account unlocked. The temporary password must be changed at the next sign-in.';
  const old = [u.pwH || ''].concat(u.pwHist || []).filter(Boolean).slice(0, 3);
  Object.assign(u, { pwH: bcryptHash(pwHash('superadmin', temporaryPassword())), pwHist: old, pwSet: day, mustChange: true, active: true, hist: (u.hist || []).concat([{ when: day, who: 'System', text }]) });
  delete u.tmpUntil;
  const entry = JSON.stringify({ when: P.dateDMYHM(), login: 'superadmin', name: u.name, event: 'Password reset by the owner of the server', ok: true });
  const docs = [doc('R', 'rmUsers', 'superadmin', JSON.stringify(u), Number(row.version)), doc('L', 'uaLog', sha(entry + Date.now()).slice(0, 16), entry, 0, Date.now() * 1000)];
  for (const k of ['uaLock', 'alLock']) {
    const lock = await store.findRow('V~' + k); const names = lock && !lock.deleted ? (JSON.parse(lock.body) || {}) : {};
    if (P.isArr(names) && names[u.name] !== undefined) { delete names[u.name]; docs.push(doc('V', k, null, Object.keys(names).length ? JSON.stringify(names) : '{}', Number(lock.version))); }
  }
  const done = await save(store, docs, { login: '(system)', name: 'System' }, null);
  if (done.conflicts.length || done.refused.length) throw new ApiError(503, 'The superadmin password could not be reset. Put the file there again.');
  await store.logSession('superadmin', true, '', 'Password reset by the owner of the server', 'unlocked');
  return true;
}
// Earlier servers kept the app's fast SHA-256 hashes: wrap them in bcrypt, in the current rows (and the SQLite history)
async function strengthenPasswords(store) {
  let n = 0;
  for (const d of await store.coll('rmUsers')) {
    if (!/"[0-9a-f]{64}"/.test(d.j)) continue;
    const body = d.j.replace(/"[0-9a-f]{64}"/g, (m) => JSON.stringify(bcryptHash(m.slice(1, -1))));
    await store.rewriteBody(d.id, body); n++;
  }
  if (n) { if (store.rewriteHistoryHashes) await store.rewriteHistoryHashes((m) => JSON.stringify(bcryptHash(m.slice(1, -1)))); await store.sessionPurgeAll(); console.log('eQMS: ' + n + ' password hashes strengthened (bcrypt).'); }
  return n;
}

module.exports = { ApiError, signIn, currentUser, sign, passwordUsed, checkPassword, accountUsable, newSession, createSuperadmin, resetSuperadmin, strengthenPasswords, pwHash, enc, sha, ipOf, privateDir, PUBLISHED };

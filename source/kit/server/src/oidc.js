'use strict';
// Single sign-on with Microsoft Entra ID, or any OpenID Connect provider (b80). Authorization code flow with PKCE.
//   EQMS_OIDC_ISSUER        https://login.microsoftonline.com/<tenant id>/v2.0
//   EQMS_OIDC_CLIENT_ID     the application (client) id of the app registration
//   EQMS_OIDC_CLIENT_SECRET its client secret (kept on the server only)
//   EQMS_OIDC_REDIRECT_URI  https://<host>/api/oidc/callback (registered in Entra ID; default: from the request)
//   EQMS_OIDC_CLAIM         the claim that names the person, matched with the account's sso or email field (default preferred_username)
//   EQMS_OIDC_REQUIRE_MFA   true: the token must say that MFA was used (amr contains mfa); otherwise enforce MFA with Conditional Access
//   EQMS_OIDC_ONLY          true: password sign-in only for accounts of kind External or System
// The browser never sees a token of the provider. After the callback it gets a one-time code (two minutes), which it exchanges
// for an eQMS session. Electronic signatures still need the eQMS password (21 CFR 11.200: login ID and password).
const crypto = require('crypto');
const auth = require('./auth');

const on = () => !!(process.env.EQMS_OIDC_ISSUER && process.env.EQMS_OIDC_CLIENT_ID);
const SECRET = () => process.env.EQMS_SECRET || (on.secret || (on.secret = crypto.randomBytes(32).toString('hex')));
const b64u = (b) => Buffer.from(b).toString('base64url');
let meta = null; let metaAt = 0; let jwks = null; let jwksAt = 0;

async function discovery() {
  if (meta && Date.now() - metaAt < 3600000) return meta;
  const iss = process.env.EQMS_OIDC_ISSUER.replace(/\/$/, '');
  const r = await fetch(iss + '/.well-known/openid-configuration', { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('The identity provider did not answer (' + r.status + ').');
  meta = await r.json(); metaAt = Date.now(); return meta;
}
async function keys(force) {
  if (jwks && !force && Date.now() - jwksAt < 3600000) return jwks;
  const m = await discovery();
  const r = await fetch(m.jwks_uri, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('The keys of the identity provider could not be read.');
  jwks = (await r.json()).keys || []; jwksAt = Date.now(); return jwks;
}
function seal(obj) { const p = b64u(JSON.stringify(obj)); return p + '.' + crypto.createHmac('sha256', SECRET()).update(p).digest('base64url'); }
function unseal(v) {
  const [p, h] = String(v || '').split('.'); if (!p || !h) return null;
  const want = crypto.createHmac('sha256', SECRET()).update(p).digest('base64url');
  if (h.length !== want.length || !crypto.timingSafeEqual(Buffer.from(h), Buffer.from(want))) return null;
  try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return o && o.t && Date.now() - o.t < 600000 ? o : null; } catch (e) { return null; }
}
const cookie = (req, name) => { const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)')); return m ? decodeURIComponent(m[1]) : ''; };
function redirectUri(req) {
  if (process.env.EQMS_OIDC_REDIRECT_URI) return process.env.EQMS_OIDC_REDIRECT_URI;
  const proto = String(req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http')).split(',')[0];
  return proto + '://' + req.headers.host + '/api/oidc/callback';
}

async function verifyIdToken(idToken, nonce) {
  const parts = String(idToken || '').split('.'); if (parts.length !== 3) throw new Error('The identity provider sent no valid token.');
  const head = JSON.parse(Buffer.from(parts[0], 'base64url').toString()); const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  if (head.alg !== 'RS256') throw new Error('The token is not signed with RS256.');
  let jwk = (await keys(false)).find((k) => k.kid === head.kid); if (!jwk) jwk = (await keys(true)).find((k) => k.kid === head.kid);
  if (!jwk) throw new Error('The token is signed with an unknown key.');
  const key = crypto.createPublicKey({ key: { kty: jwk.kty, n: jwk.n, e: jwk.e }, format: 'jwk' });
  if (!crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), key, Buffer.from(parts[2], 'base64url'))) throw new Error('The signature of the token is not valid.');
  const now = Math.floor(Date.now() / 1000);
  const iss = process.env.EQMS_OIDC_ISSUER.replace(/\/$/, '');
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (String(claims.iss || '').replace(/\/$/, '') !== iss) throw new Error('The token comes from another issuer.');
  if (aud.indexOf(process.env.EQMS_OIDC_CLIENT_ID) < 0) throw new Error('The token is for another application.');
  if (!(claims.exp > now - 60) || (claims.nbf && claims.nbf > now + 60)) throw new Error('The token has expired.');
  if (claims.nonce !== nonce) throw new Error('The token does not belong to this sign-in.');
  if (process.env.EQMS_OIDC_REQUIRE_MFA === 'true' && !(Array.isArray(claims.amr) && claims.amr.indexOf('mfa') >= 0)) throw new Error('Multi-factor authentication is required.');
  return claims;
}

async function accountFor(store, value) {
  const v = String(value || '').trim().toLowerCase(); if (!v) return null;
  for (const d of await store.coll('rmUsers')) {
    if (d.del) continue; let u = null; try { u = JSON.parse(d.j); } catch (e) { u = null; }
    if (u && [u.sso, u.email].some((x) => typeof x === 'string' && x.trim().toLowerCase() === v)) return { login: d.r, u };
  }
  return null;
}

function routes(a, store) {
  a.get('/api/oidc/login', async (req, res) => {
    if (!on()) { res.status(503).json({ error: 'Single sign-on is not set up on this server (EQMS_OIDC_ISSUER).' }); return; }
    try {
      const m = await discovery();
      const st = { s: b64u(crypto.randomBytes(18)), n: b64u(crypto.randomBytes(18)), v: b64u(crypto.randomBytes(32)), t: Date.now() };
      const challenge = b64u(crypto.createHash('sha256').update(st.v).digest());
      const q = new URLSearchParams({ client_id: process.env.EQMS_OIDC_CLIENT_ID, response_type: 'code', redirect_uri: redirectUri(req), scope: process.env.EQMS_OIDC_SCOPE || 'openid profile email', state: st.s, nonce: st.n, code_challenge: challenge, code_challenge_method: 'S256', response_mode: 'query', prompt: 'select_account' });
      const secure = /^https/.test(redirectUri(req));
      res.set('Set-Cookie', 'eqms_oidc=' + encodeURIComponent(seal(st)) + '; Path=/api/oidc; HttpOnly; SameSite=Lax; Max-Age=600' + (secure ? '; Secure' : ''));
      res.redirect(302, m.authorization_endpoint + '?' + q.toString());
    } catch (e) { res.redirect(302, '/#sso_error=' + encodeURIComponent(String(e.message || e))); }
  });
  a.get('/api/oidc/callback', async (req, res) => {
    const ip = auth.ipOf(req);
    const fail = async (msg, who) => { await store.logSession(who || '(single sign-on)', false, ip, 'Single sign-on: ' + msg.slice(0, 300), 'failed'); res.set('Set-Cookie', 'eqms_oidc=; Path=/api/oidc; Max-Age=0'); res.redirect(302, '/#sso_error=' + encodeURIComponent(msg)); };
    try {
      if (!on()) { await fail('Single sign-on is not set up on this server.'); return; }
      const st = unseal(cookie(req, 'eqms_oidc'));
      if (req.query.error) { await fail(String(req.query.error_description || req.query.error).slice(0, 300)); return; }
      if (!st || !req.query.state || req.query.state !== st.s || !req.query.code) { await fail('The sign-in took too long or was started in another window. Try again.'); return; }
      const m = await discovery();
      const body = new URLSearchParams({ grant_type: 'authorization_code', code: String(req.query.code), redirect_uri: redirectUri(req), client_id: process.env.EQMS_OIDC_CLIENT_ID, code_verifier: st.v });
      if (process.env.EQMS_OIDC_CLIENT_SECRET) body.set('client_secret', process.env.EQMS_OIDC_CLIENT_SECRET);
      const r = await fetch(m.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString(), signal: AbortSignal.timeout(15000) });
      let j = null; try { j = await r.json(); } catch (e) { j = null; }
      if (!r.ok || !j || !j.id_token) { await fail('The identity provider did not give a token' + (j && j.error_description ? ': ' + j.error_description : '.')); return; }
      const claims = await verifyIdToken(j.id_token, st.n);
      const who = claims[process.env.EQMS_OIDC_CLAIM || 'preferred_username'] || claims.email || claims.upn;
      const acc = await accountFor(store, who);
      if (!acc) { await fail('No active eQMS account has the company account ' + String(who || '(none)') + '. Ask the administrator to enter it in the account.', String(who || '')); return; }
      try { await auth.accountUsable(store, acc.u, acc.login, ip, false); } catch (e) { await fail(e.status === 401 ? 'The eQMS account ' + acc.login + ' is deactivated.' : (e.status === 423 ? 'The eQMS account ' + acc.login + ' is locked.' : String(e.message)), acc.login); return; }
      const code = b64u(crypto.randomBytes(24));
      await store.ssoCodeCreate(auth.sha(code), acc.login, ip);
      res.set('Set-Cookie', 'eqms_oidc=; Path=/api/oidc; Max-Age=0');
      res.redirect(302, '/#sso=' + encodeURIComponent(code));
    } catch (e) { await fail(String(e.message || e)); }
  });
  a.post('/api/oidc/session', async (req, res) => {
    const ip = auth.ipOf(req);
    try {
      const code = String((req.body || {}).code || '');
      const login = code ? await store.ssoCodeTake(auth.sha(code)) : null;
      if (!login) { res.status(401).json({ error: 'The single sign-on code is not valid or has expired. Sign in again.' }); return; }
      const row = await store.findRow('R~rmUsers~' + auth.enc(login)); const u = row && !row.deleted ? JSON.parse(row.body) : null;
      if (!u) { res.status(401).json({ error: 'Not correct' }); return; }
      await auth.accountUsable(store, u, login, ip, false);
      res.json({ token: await auth.newSession(store, login, u, ip, 'sso'), login, name: u.name, sso: true });
    } catch (e) { res.status(e.status || 500).json({ error: String(e.message || e) }); }
  });
}

module.exports = { routes, on, verifyIdToken, seal, unseal };

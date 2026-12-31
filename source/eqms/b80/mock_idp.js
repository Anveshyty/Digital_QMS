'use strict';
// TEST ONLY: a stand-in for Microsoft Entra ID. /authorize signs in at once as the user set with /set?user=..., and sends the
// browser back with a code; /token checks the PKCE verifier and the client secret and returns an RS256 ID token.
const http = require('http'); const crypto = require('crypto');
const port = Number(process.env.MOCK_IDP_PORT || 8091);
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = Object.assign(publicKey.export({ format: 'jwk' }), { kid: 'mock1', use: 'sig', alg: 'RS256' });
const iss = 'http://localhost:' + port; const codes = {}; let user = 'headqa@corp.example'; let mfa = true;
http.createServer((q, r) => {
  const u = new URL(q.url, iss); const J = (o) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(o)); };
  if (u.pathname === '/.well-known/openid-configuration') return J({ issuer: iss, authorization_endpoint: iss + '/authorize', token_endpoint: iss + '/token', jwks_uri: iss + '/jwks' });
  if (u.pathname === '/jwks') return J({ keys: [jwk] });
  if (u.pathname === '/set') { user = u.searchParams.get('user') || user; mfa = u.searchParams.get('mfa') !== '0'; return J({ ok: true, user }); }
  if (u.pathname === '/authorize') {
    const code = crypto.randomBytes(12).toString('hex');
    codes[code] = { nonce: u.searchParams.get('nonce'), challenge: u.searchParams.get('code_challenge'), aud: u.searchParams.get('client_id'), user, mfa };
    r.statusCode = 302; r.setHeader('location', u.searchParams.get('redirect_uri') + '?code=' + code + '&state=' + encodeURIComponent(u.searchParams.get('state'))); r.end(); return;
  }
  if (u.pathname === '/token') {
    let d = ''; q.on('data', (c) => { d += c; }); q.on('end', () => {
      const f = new URLSearchParams(d); const c = codes[f.get('code')]; delete codes[f.get('code')];
      if (!c || crypto.createHash('sha256').update(f.get('code_verifier') || '').digest('base64url') !== c.challenge || f.get('client_secret') !== (process.env.MOCK_IDP_SECRET || 'shh')) { r.statusCode = 400; return J({ error: 'invalid_grant', error_description: 'The code or the verifier is not valid.' }); }
      const now = Math.floor(Date.now() / 1000);
      const claims = { iss, aud: c.aud, exp: now + 300, iat: now, nonce: c.nonce, preferred_username: c.user, name: c.user, amr: c.mfa ? ['pwd', 'mfa'] : ['pwd'] };
      const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'mock1', typ: 'JWT' })).toString('base64url'); const p = Buffer.from(JSON.stringify(claims)).toString('base64url');
      J({ token_type: 'Bearer', id_token: h + '.' + p + '.' + crypto.sign('RSA-SHA256', Buffer.from(h + '.' + p), privateKey).toString('base64url') });
    }); return;
  }
  r.statusCode = 404; r.end();
}).listen(port, () => console.log('mock IdP on ' + port));

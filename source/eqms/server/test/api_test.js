'use strict';
// npm test: starts the server on a temporary SQLite file and checks sign-in, sessions, record writes, version checks, the rules,
// server-checked electronic signatures, the server audit trail, single sign-on with a stand-in identity provider, the views,
// document visibility (b74), the ERP interface, the AI brain and the PDF conversion. Needs no SQL Server.
// The rules themselves are also checked by the website's suite: python3 server/test/api_test.py <url> <first-password file>.
const fs = require('fs'); const os = require('os'); const path = require('path'); const http = require('http'); const crypto = require('crypto');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eqms_test_'));
process.env.EQMS_SQLITE_FILE = path.join(tmp, 'eqms.sqlite');
process.env.EQMS_PRIVATE_DIR = tmp;
process.env.EQMS_SECRET = 'test';
process.env.EQMS_IDLE_MINUTES = '0';
const { app, makeStore } = require('../src/server');
const auth = require('../src/auth');
const { save, pwHash } = require('../src/policy/save');
const common = require('../src/store/common');
let pass = 0; let fail = 0;
const ok = (c, label, extra) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + label + (c || extra === undefined ? '' : ' ' + JSON.stringify(extra).slice(0, 400))); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = (o) => JSON.stringify(o);
const D = (kind, coll, record, value, base = 0, more) => Object.assign({ id: kind + '~' + coll + (record ? '~' + common.encodeId(record) : ''), k: coll, t: kind, r: kind === 'R' ? record : null, j: typeof value === 'string' ? value : J(value), n: 0, del: false, base }, more || {});
const SEED = { login: '(seed)', name: 'Seed' };

(async () => {
  const store = makeStore(); await store.init(); await auth.createSuperadmin(store);
  const srv = app(store).listen(0); const base = 'http://localhost:' + srv.address().port;
  const call = async (m, p, body, tok, hdr) => { const r = await fetch(base + p, { method: m, redirect: 'manual', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}, hdr || {}), body: body ? J(body) : undefined }); let j = null; try { j = await r.json(); } catch (e) { } return { s: r.status, j, h: r.headers }; };
  const put = (tok, docs, hdr) => call('PUT', '/api/docs', { docs }, tok, hdr);
  const signIn = (login, pw) => call('POST', '/api/session', { login, password: pw });
  const db = store.db;
  try {
    // ---- the first account
    ok((await call('GET', '/api/docs?since=0')).s === 401, 'records need a session');
    ok((await signIn('superadmin', 'Super@2026')).s === 401, 'the published starting password is refused');
    const first = fs.readFileSync(path.join(tmp, 'eqms-first-password.txt'), 'utf8').match(/Temporary password: (\S+)/)[1];
    ok((fs.statSync(path.join(tmp, 'eqms-first-password.txt')).mode & 0o077) === 0, 'the first password file is readable by its owner only');
    const s0 = await signIn('superadmin', first); ok(s0.s === 200 && /^[0-9a-f]{64}$/.test(s0.j.token), 'the generated first password works and gives a random session token');
    const rows0 = (await call('GET', '/api/docs?since=0', null, s0.j.token)).j.docs;
    const acc = JSON.parse(rows0.find((d) => d.id === 'R~rmUsers~superadmin').j);
    ok(acc.mustChange === true && acc.pwH === 'server', 'the first password must be changed, and its hash is not sent');
    const stored0 = JSON.parse((await store.findRow('R~rmUsers~superadmin')).body).pwH;
    ok(/^\$2y\$10\$/.test(stored0), 'the server keeps a bcrypt hash');
    const w0 = await put(s0.j.token, [D('R', 'rmUsers', 'superadmin', Object.assign({}, acc, { pwH: pwHash('superadmin', 'Admin#Test2026'), mustChange: false }), 1)]);
    ok(w0.s === 200 && w0.j.docs.length === 1 && !w0.j.refused.length, 'own password changed in the first minutes of the session');
    const s = await signIn('superadmin', 'Admin#Test2026'); ok(s.s === 200, 'sign-in with the new password');
    const T = s.j.token;
    // ---- people and roles, as an administrator would set them up
    const U = (login, name, roles, extra) => Object.assign({ login, name, active: true, roles, dept: 'Quality Assurance', pwH: pwHash(login, 'Pass#Word1'), pwHist: [] }, extra || {});
    const setup = await put(T, [
      D('R', 'rmRoles', 'qa', { id: 'qa', perms: { view: true, raise: true, edit: true, review: true, approveQa: true } }),
      D('R', 'rmRoles', 'initiator', { id: 'initiator', perms: { view: true, raise: true, edit: true } }),
      D('R', 'rmRoles', 'viewer', { id: 'viewer', perms: { view: true, export: true } }),
      D('R', 'rmUsers', 'quinn', U('quinn', 'Quinn', ['qa'], { email: 'quinn@corp.example' })),
      D('R', 'rmUsers', 'ann', U('ann', 'Ann', ['initiator'], { sso: 'ann@corp.example', dept: 'Production' })),
      D('R', 'rmUsers', 'vic', U('vic', 'Vic', ['viewer'], { kind: 'External account', dept: 'External', sso: 'vic@vendor.example' }))
    ]);
    ok(setup.s === 200 && setup.j.docs.length === 6 && !setup.j.refused.length, 'roles and accounts created', setup.j);
    const tq = (await signIn('quinn', 'Pass#Word1')).j.token; const ta = (await signIn('ann', 'Pass#Word1')).j.token;
    ok(tq && ta, 'the new people sign in');
    const all = J((await call('GET', '/api/docs?since=0', null, ta)).j);
    ok(!/[0-9a-f]{64}"|\$2y\$/.test(all.replace(/"token[^"]*":"[0-9a-f]{64}"/g, '')), 'no password hash is sent to anyone');
    // ---- records, versions and the rules
    const dev = { id: 'DEV-1', status: 'Draft', by: 'Ann', text: 'Temperature 9 °C', hist: [{ when: '30 Dec 2026', who: 'Ann', text: 'Raised' }] };
    const w1 = await put(ta, [D('R', 'dvRecs', 'DEV-1', dev)]); ok(w1.s === 200 && w1.j.docs[0].v === 1 && w1.j.docs[0].by === 'Ann', 'a record is saved with version 1 and the writer');
    const w2 = await put(ta, [D('R', 'dvRecs', 'DEV-1', Object.assign({}, dev, { status: 'Actions' }), 1)]);
    ok(w2.j.refused.length === 1 && /cannot go from Draft to Actions/.test(w2.j.refused[0].reason), 'the server refuses a step that skips the workflow', w2.j);
    const w3 = await put(ta, [D('R', 'dvRecs', 'DEV-1', Object.assign({}, dev, { status: 'Initial approval' }), 1)]);
    ok(w3.j.docs[0].v === 2, 'the next step is saved');
    const w4 = await put(tq, [D('R', 'dvRecs', 'DEV-1', Object.assign({}, dev, { status: 'Initial approval', text: 'x' }), 1)]);
    ok(w4.j.conflicts.length === 1 && !w4.j.docs.length && JSON.parse(w4.j.conflicts[0].j).status === 'Initial approval', 'a change based on an old version is a conflict');
    const tv = (await signIn('vic', 'Pass#Word1')).j.token;
    const w5 = await put(tv, [D('R', 'dvRecs', 'V-1', { id: 'V-1', status: 'Draft' })]);
    ok(w5.j.refused.length === 1 && /read records/.test(w5.j.refused[0].reason), 'a viewer cannot save a record');
    // ---- electronic signatures, checked on the server and bound to what was signed
    ok((await call('POST', '/api/sign', { name: 'Quinn', password: 'wrong' }, tq)).s === 401, 'a wrong signature password is refused by the server');
    const prot = { id: 'LB-1', status: 'Draft', by: 'Ann', hist: [{ who: 'Ann' }] };
    for (const [st, b] of [['Draft', 0], ['Review', 1], ['QA approval', 2]]) { const r = await put(ta, [D('R', 'cbProt', 'LB-1', Object.assign({}, prot, { status: st }), b)]); if (r.j.refused.length) ok(false, 'protocol step ' + st, r.j); }
    const appr = Object.assign({}, prot, { status: 'Effective', qa: 'Quinn', hist: [{ who: 'Ann' }, { who: 'Quinn' }] });
    const nosig = await put(tq, [D('R', 'cbProt', 'LB-1', appr, 3)]);
    ok(nosig.j.refused.length === 1 && /electronic signature/.test(nosig.j.refused[0].reason), 'an approval without a signature is refused');
    const sigLog = { when: '30 Dec 2026 10:00', who: 'Quinn', mod: 'Cleaning protocols', kind: 'Signed', text: 'LB-1 approved: I approve this protocol' };
    const forged = await put(tq, [D('L', 'alSigLog', 'x1', sigLog)]);
    ok(forged.j.refused.length === 1 && /no password check/.test(forged.j.refused[0].reason), 'a signature log entry without a password check on the server is refused');
    ok((await call('POST', '/api/sign', { name: 'Quinn', password: 'Pass#Word1' }, tq)).s === 200, 'the signature password is checked on the server');
    const signed = await put(tq, [D('R', 'cbProt', 'LB-1', appr, 3), D('L', 'alSigLog', 'x2', sigLog)]);
    ok(signed.j.docs.length === 2 && !signed.j.refused.length, 'the approval and its signature are saved together', signed.j);
    const again = await put(tq, [D('L', 'alSigLog', 'x3', Object.assign({}, sigLog, { text: 'second' }))]);
    ok(again.j.refused.length === 1, 'one password check gives one signature');
    const reg = await call('GET', '/api/signatures', null, tq); const used = reg.j.rows.find((r) => r.doc_id === 'L~alSigLog~x2');
    const body = (await store.findRow('R~cbProt~LB-1')).body;
    ok(used && used.signer_name === 'Quinn' && /LB-1 approved/.test(used.meaning) && used.entry_sha256 === common.sha256(J(sigLog)) && used.signed_docs.some((d) => d.id === 'R~cbProt~LB-1' && d.v === 4 && d.sha256 === common.sha256(body)), 'the signature register binds the signature to its meaning and the SHA-256 of the record signed', used);
    ok(!('token_hash' in used), 'the register does not show session tokens');
    // ---- the server audit trail
    const au = (await call('GET', '/api/audit?doc=' + encodeURIComponent('R~cbProt~LB-1'), null, tq)).j.rows;
    ok(au.length === 4 && au.map((r) => r.version).join() === '1,2,3,4' && au[3].action === 'update' && au[3].user_login === 'quinn', 'every change of the record is in the server audit trail', au.map((r) => [r.version, r.action]));
    const ch = au[3].changes;
    ok(ch.some((c) => c.f === 'status' && c.o === 'QA approval' && c.n === 'Effective') && ch.some((c) => c.f === 'qa' && c.n === 'Quinn'), 'the audit row lists the old and new value of each field', ch);
    ok(au[3].signature_ids === String(used.signature_id), 'the audit row names the signature used in the same save');
    ok(Math.abs(Date.parse(au[3].at) - Date.now()) < 60000, 'the audit time is the server\'s time');
    ok((await call('GET', '/api/audit', null, ta)).s === 403, 'an initiator cannot read the server audit trail');
    const pwc = await put(T, [D('R', 'rmUsers', 'ann', Object.assign(U('ann', 'Ann', ['initiator'], { sso: 'ann@corp.example', dept: 'Production' }), { pwH: pwHash('ann', 'New#Word22') }), 1)]);
    const pa = (await call('GET', '/api/audit?doc=R~rmUsers~ann', null, T)).j.rows.pop();
    ok(pwc.j.docs.length === 1 && pa.changes.some((c) => c.f === 'pwH' && c.n === '(hidden)') && !J(pa.changes).match(/[0-9a-f]{64}|\$2y/), 'a password change is in the audit trail without the password or its hash', pa.changes);
    let blocked = false; try { db.exec("UPDATE api_audit SET user_name = 'x' WHERE audit_id = 1"); } catch (e) { blocked = true; } ok(blocked, 'the server audit trail cannot be changed in the database');
    const v1 = (await call('GET', '/api/audit/verify', null, T)).j; ok(v1.ok && v1.rows >= 10, 'the hash chain of the audit trail verifies', v1);
    // ---- sessions: idle sign-out, background polls, single session, deactivation
    process.env.EQMS_IDLE_MINUTES = '0.05';
    const si = (await signIn('quinn', 'Pass#Word1')).j.token;
    await sleep(1600); ok((await call('GET', '/api/docs?since=0', null, si)).s === 200, 'idle: a poll in the background still answers');
    await sleep(1800); const idle = await call('GET', '/api/docs?since=0', null, si);
    ok(idle.s === 401 && /without activity/.test(idle.j.error), 'idle: polls in the background do not keep the session open', idle.j);
    const sk = (await signIn('quinn', 'Pass#Word1')).j.token;
    for (let i = 0; i < 4; i++) { await sleep(1000); await call('GET', '/api/docs?since=0', null, sk, { 'X-EQMS-Active': '1' }); }
    ok((await call('GET', '/api/docs?since=0', null, sk)).s === 200, 'idle: activity in the app keeps the session open');
    process.env.EQMS_IDLE_MINUTES = '0';
    process.env.EQMS_SINGLE_SESSION = 'true';
    const a1 = (await signIn('ann', 'New#Word22')).j.token; const a2 = (await signIn('ann', 'New#Word22')).j.token;
    ok((await call('GET', '/api/docs?since=0', null, a1)).s === 401 && (await call('GET', '/api/docs?since=0', null, a2)).s === 200, 'single session: a new sign-in ends the earlier session');
    delete process.env.EQMS_SINGLE_SESSION;
    ok((await call('GET', '/api/docs?since=0', null, ta)).s === 401, 'a password reset by the administrator ends the sessions of that account');
    // ---- the clock of the computer
    const late = await put(a2, [D('R', 'dvRecs', 'DEV-2', { id: 'DEV-2', status: 'Draft' })], { 'X-EQMS-Clock': String(Date.now() + 15 * 60000) });
    ok(late.s === 422 && late.j.code === 'clock' && /15 minutes ahead/.test(late.j.error), 'a computer whose clock is 15 minutes off cannot save', late.j);
    ok((await put(a2, [D('R', 'dvRecs', 'DEV-2', { id: 'DEV-2', status: 'Draft' })], { 'X-EQMS-Clock': String(Date.now()) })).j.docs.length === 1, 'with the right time it saves');
    ok((await call('POST', '/api/sign', { name: 'Ann', password: 'New#Word22' }, a2, { 'X-EQMS-Clock': String(Date.now() - 20 * 60000) })).s === 422, 'nor can it sign');
    // ---- single sign-on with a stand-in identity provider
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const jwk = Object.assign(publicKey.export({ format: 'jwk' }), { kid: 'k1', use: 'sig', alg: 'RS256' });
    const codes = {}; let idpClaims = null; let badSig = false;
    const idp = http.createServer((q, r) => {
      const u = new URL(q.url, 'http://x'); const ib = 'http://localhost:' + idp.address().port;
      r.setHeader('content-type', 'application/json');
      if (u.pathname === '/.well-known/openid-configuration') { r.end(J({ issuer: ib, authorization_endpoint: ib + '/authorize', token_endpoint: ib + '/token', jwks_uri: ib + '/jwks' })); return; }
      if (u.pathname === '/jwks') { r.end(J({ keys: [jwk] })); return; }
      if (u.pathname === '/token') { let d = ''; q.on('data', (c) => { d += c; }); q.on('end', () => {
        const f = new URLSearchParams(d); const c = codes[f.get('code')];
        if (!c || crypto.createHash('sha256').update(f.get('code_verifier')).digest('base64url') !== c.challenge || f.get('client_secret') !== 'shh') { r.statusCode = 400; r.end(J({ error: 'invalid_grant', error_description: 'bad code or verifier' })); return; }
        const now = Math.floor(Date.now() / 1000);
        const claims = Object.assign({ iss: ib, aud: 'eqms-app', exp: now + 300, iat: now, nonce: c.nonce, preferred_username: 'ann@corp.example', amr: ['pwd', 'mfa'] }, idpClaims || {});
        const h = Buffer.from(J({ alg: 'RS256', kid: 'k1', typ: 'JWT' })).toString('base64url'); const p = Buffer.from(J(claims)).toString('base64url');
        let sig = crypto.sign('RSA-SHA256', Buffer.from(h + '.' + p), privateKey).toString('base64url'); if (badSig) sig = sig.slice(0, -4) + 'AAAA';
        r.end(J({ id_token: h + '.' + p + '.' + sig, token_type: 'Bearer' }));
      }); return; }
      r.statusCode = 404; r.end('{}');
    }).listen(0);
    ok((await call('GET', '/api/health')).j.sso === false && (await call('GET', '/api/oidc/login')).s === 503, 'single sign-on is off until it is set up');
    process.env.EQMS_OIDC_ISSUER = 'http://localhost:' + idp.address().port; process.env.EQMS_OIDC_CLIENT_ID = 'eqms-app'; process.env.EQMS_OIDC_CLIENT_SECRET = 'shh';
    const sso = async (claims, opts) => {
      idpClaims = claims; const o = opts || {};
      const l = await call('GET', '/api/oidc/login'); const loc = new URL(l.h.get('location')); const ck = (l.h.get('set-cookie') || '').split(';')[0];
      const code = 'c' + crypto.randomBytes(4).toString('hex'); codes[code] = { nonce: loc.searchParams.get('nonce'), challenge: loc.searchParams.get('code_challenge') };
      const st = o.state || loc.searchParams.get('state');
      const cb = await fetch(base + '/api/oidc/callback?code=' + code + '&state=' + st, { redirect: 'manual', headers: { cookie: o.noCookie ? '' : ck } });
      return { login: l, loc, back: cb.headers.get('location') || '' };
    };
    const g1 = await sso(null);
    ok(g1.login.s === 302 && g1.loc.searchParams.get('code_challenge_method') === 'S256' && /HttpOnly/.test(g1.login.h.get('set-cookie')), 'Sign in with Microsoft: redirect with PKCE and a protected cookie');
    const code1 = decodeURIComponent((g1.back.match(/#sso=([^&]+)/) || [])[1] || '');
    ok(!!code1 && !/token|id_token/.test(g1.back), 'the browser gets a one-time code, never a token of the provider', g1.back);
    const x1 = await call('POST', '/api/oidc/session', { code: code1 });
    ok(x1.s === 200 && x1.j.login === 'ann' && x1.j.sso === true, 'the code gives an eQMS session for the account with that company account', x1.j);
    ok((await call('GET', '/api/docs?since=0', null, x1.j.token)).s === 200, 'the single sign-on session reads records');
    ok((await call('POST', '/api/oidc/session', { code: code1 })).s === 401, 'a code works once');
    ok(db.prepare("SELECT COUNT(*) AS n FROM api_session_log WHERE user_login = 'ann' AND note = 'Signed in with single sign-on'").get().n === 1, 'the sign-in log says single sign-on');
    ok(/sso_error=.*No%20active%20eQMS%20account/.test((await sso({ preferred_username: 'eve@corp.example' })).back), 'an unknown company account is refused');
    ok(/sso_error=/.test((await sso(null, { state: 'forged' })).back) && /sso_error=/.test((await sso(null, { noCookie: true })).back), 'a forged state or a missing cookie is refused');
    badSig = true; ok(/sso_error=.*signature/.test((await sso(null)).back), 'a token with a bad signature is refused'); badSig = false;
    ok(/sso_error=.*another%20application/.test((await sso({ aud: 'other-app' })).back), 'a token for another application is refused');
    ok(/sso_error=.*expired/.test((await sso({ exp: Math.floor(Date.now() / 1000) - 600 })).back), 'an expired token is refused');
    process.env.EQMS_OIDC_REQUIRE_MFA = 'true';
    ok(/sso_error=.*Multi-factor/.test((await sso({ amr: ['pwd'] })).back) && /#sso=/.test((await sso(null)).back), 'with EQMS_OIDC_REQUIRE_MFA a token without MFA is refused');
    delete process.env.EQMS_OIDC_REQUIRE_MFA;
    process.env.EQMS_OIDC_ONLY = 'true';
    ok((await signIn('ann', 'New#Word22')).s === 403 && (await signIn('vic', 'Pass#Word1')).s === 200, 'single sign-on only: password sign-in stays for external accounts');
    delete process.env.EQMS_OIDC_ONLY;
    ok((await call('GET', '/api/health')).j.sso === true, 'health shows single sign-on');
    idp.close(); delete process.env.EQMS_OIDC_ISSUER;
    // ---- password reset requests and the ERP interface (saved by the server itself)
    const r1 = await call('POST', '/api/reset-request', { login: 'quinn', note: 'Extension 2214' }); ok(r1.s === 200 && /^PRR-\d\d-001$/.test(r1.j.id), 'reset request saved without a session', r1.j);
    ok((await call('POST', '/api/reset-request', { login: 'nobody' })).s === 200, 'the same answer for an unknown login ID');
    await call('POST', '/api/reset-request', { login: 'quinn' }); await call('POST', '/api/reset-request', { login: 'quinn' });
    ok((await call('POST', '/api/reset-request', { login: 'quinn' })).s === 429, 'at most three reset requests per login ID a day');
    const erp = async (b, key) => { const r = await fetch(base + '/api/erp/process-orders', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, key ? { 'x-eqms-erp-key': key } : {}), body: J(b) }); return { s: r.status, j: await r.json() }; };
    process.env.EQMS_ERP_KEY = 'erp-test-key';
    ok((await erp({ processOrder: '1000045821' }, 'wrong')).s === 401, 'ERP call with a wrong key refused');
    const e1 = await erp({ orders: [{ processOrder: '1000045821', productCode: 'APS', line: 'L2P', batch: 'APS-L2P-004-26', quantity: 25000, startDate: '2026-12-12' }, { processOrder: '1000045822', productCode: 'APS', batch: '', quantity: 1 }] }, 'erp-test-key');
    ok(e1.s === 201 && e1.j.created.length === 1 && e1.j.rejected.length === 1, 'ERP process order received, a bad one rejected', e1.j);
    ok(db.prepare("SELECT batch_no FROM process_orders WHERE process_order = '1000045821'").get().batch_no === 'APS-L2P-004-26', 'process_orders relational view');
    delete process.env.EQMS_ERP_KEY;
    // ---- views and protections in the database
    ok(db.prepare("SELECT status FROM deviations WHERE id = 'DEV-1'").get().status === 'Initial approval', 'relational view shows the current version');
    ok(db.prepare('SELECT COUNT(*) AS n FROM record_store_history').get().n >= 5, 'earlier versions kept in the history table');
    blocked = false; try { db.exec('DELETE FROM record_store'); } catch (e) { blocked = true; } ok(blocked, 'rows cannot be deleted');
    blocked = false; try { db.exec('DELETE FROM api_signature'); } catch (e) { blocked = true; } ok(blocked, 'signatures cannot be deleted');
    // ---- b74: document visibility, seeded as a restored backup would be
    const sop = { id: 'sop', name: 'SOP', stages: ['Draft', 'In review', 'In approval', 'Approved', 'Effective', 'Superseded or Obsolete'].map((name) => ({ name })) };
    const D9 = (ver, stage, extra) => Object.assign({ num: 'SOP-9', ver, typeId: 'sop', title: 'Cleaning', stage, obsolete: false }, extra || {});
    await save(store, [D('R', 'lcTypes', 'sop', sop), D('R', 'dcDocs', 'SOP-9|1.0', D9('1.0', 4)), D('R', 'dcDocs', 'SOP-9|2.0', D9('2.0', 1)), D('R', 'dcDocs', 'SOP-9|0.9', D9('0.9', 5, { obsolete: true })), D('O', 'dcDocs', null, ['SOP-9|0.9', 'SOP-9|1.0', 'SOP-9|2.0'])], SEED, null);
    const ad = await call('GET', '/api/docs?since=0', null, tv); const adoc = ad.j.docs.filter((d) => d.k === 'dcDocs' && d.t === 'R').map((d) => d.r).sort();
    ok(J(adoc) === J(['SOP-9|1.0']) && ad.j.hidden === 2, 'b74: an external account receives only the effective version', adoc);
    ok(JSON.parse(ad.j.docs.find((d) => d.id === 'O~dcDocs').j).join() === 'SOP-9|1.0', 'b74: the register order lists only what it may see');
    ok((await put(tv, [D('R', 'dcDocs', 'SOP-9|2.0', D9('2.0', 4), 1)])).s === 403, 'b74: an external account cannot write a document version');
    ok((await call('GET', '/api/docs?since=0', null, tq)).j.docs.filter((d) => d.k === 'dcDocs' && d.t === 'R').length === 3, 'b74: QA receives every version');
    ok(db.prepare("SELECT COUNT(*) AS n FROM documents_effective WHERE num = 'SOP-9'").get().n === 1, 'b74: view documents_effective');
    // ---- tampering is found
    db.exec('DROP TRIGGER tr_api_audit_ro_u'); db.exec("UPDATE api_audit SET user_name = 'Someone else' WHERE audit_id = 3");
    const v2 = (await call('GET', '/api/audit/verify', null, T)).j; ok(!v2.ok && v2.broken.audit_id === 3, 'a changed audit row breaks the hash chain, and verify names it', v2);
    // ---- lockout and sign-out
    for (let i = 0; i < 5; i++) await signIn('quinn', 'wrong');
    ok((await signIn('quinn', 'Pass#Word1')).s === 423, 'five failures lock the login');
    await call('DELETE', '/api/session', null, T); ok((await call('GET', '/api/docs?since=0', null, T)).s === 401, 'sign-out ends the session');
    // ---- an earlier database with the app's fast hashes
    const f2 = path.join(tmp, 'old.sqlite'); const old = require('../src/store/sqlite').create(f2);
    await save(old, [D('R', 'rmUsers', 'olga', U('olga', 'Olga', ['superadmin'], { pwH: pwHash('olga', 'Old#Pass2025') }))], SEED, null);
    await save(old, [D('R', 'rmUsers', 'olga', U('olga', 'Olga', ['superadmin'], { pwH: pwHash('olga', 'Old#Pass2026'), pwHist: [pwHash('olga', 'Old#Pass2025')] }), 1)], SEED, null);
    ok(/"[0-9a-f]{64}"/.test((await old.findRow('R~rmUsers~olga')).body), 'an earlier database holds fast hashes');
    ok((await auth.strengthenPasswords(old)) === 1, 'they are wrapped in bcrypt at start-up');
    const after = old.db.prepare("SELECT body FROM record_store WHERE coll = 'rmUsers' UNION ALL SELECT body FROM record_store_history WHERE coll = 'rmUsers'").all().map((r) => r.body).join('');
    ok(!/"[0-9a-f]{64}"/.test(after) && /\$2y\$/.test(after), 'in the current row and the history');
    const app2 = app(old).listen(0); const r2 = await fetch('http://localhost:' + app2.address().port + '/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J({ login: 'olga', password: 'Old#Pass2026' }) });
    ok(r2.status === 200, 'and the same password still signs in'); app2.close();
  } catch (e) { ok(false, 'unexpected error: ' + (e.stack || e)); } finally { srv.close(); }
  console.log('TOTAL ' + (pass + fail) + ' FAIL ' + fail); process.exit(fail ? 1 : 0);
})();

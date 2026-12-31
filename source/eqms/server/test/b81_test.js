'use strict';
// b81 checks: the client address behind a proxy, the PHP config reader, the website routes and (when
// EQMS_TEST_MYSQL_CONFIG names a PHP store's eqms-config.php) the one-time import from MySQL.
//   node test/b81_test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
let pass = 0; let fail = 0;
const ok = (c, name, extra) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (c || extra === undefined ? '' : ' :: ' + String(extra).slice(0, 300))); };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eqms81-'));
  process.env.EQMS_SQLITE_FILE = path.join(tmp, 'data', 'eqms.sqlite');
  process.env.EQMS_PRIVATE_DIR = path.join(tmp, 'data');
  const auth = require('../src/auth');
  const req = (xff, sock) => ({ headers: xff === null ? {} : { 'x-forwarded-for': xff }, socket: { remoteAddress: sock } });
  delete process.env.EQMS_PROXY_HOPS;
  ok(auth.ipOf(req('1.1.1.1, 2.2.2.2', '9.9.9.9')) === '1.1.1.1', 'without EQMS_PROXY_HOPS the first forwarded address is taken, as before');
  process.env.EQMS_PROXY_HOPS = '1';
  ok(auth.ipOf(req('6.6.6.6, 2.2.2.2', '9.9.9.9')) === '2.2.2.2', 'behind one proxy the address it added is taken, not the one the visitor wrote');
  ok(auth.ipOf(req(null, '9.9.9.9')) === '9.9.9.9', 'with no forwarded address the connection address is taken');
  delete process.env.EQMS_PROXY_HOPS;

  const { phpConfig, iso } = require('../src/import_mysql');
  const cf = path.join(tmp, 'eqms-config.php');
  fs.writeFileSync(cf, "<?php\n// settings\nreturn [\n    'host' => '127.0.0.1',\n    'port' => 3307,\n    'database' => 'u1_db',\n    'user' => 'u1_user',\n    'password' => 'a\\'b\"c$d',\n    'timezone' => 'Asia/Kolkata',\n];\n");
  const c = phpConfig(cf);
  ok(c.host === '127.0.0.1' && c.port === 3307 && c.database === 'u1_db' && c.user === 'u1_user' && c.password === 'a\'b"c$d', 'the PHP config file is read, quotes in the password included');
  ok(iso('2026-12-30 18:45:00.123') === '2026-12-30T18:45:00.123Z' && iso('2026-12-30 18:45:00') === '2026-12-30T18:45:00.000Z' && iso(null) === null, 'MySQL times become the ISO times the SQLite store keeps');

  // the website around the app
  const site = path.join(tmp, 'site'); fs.mkdirSync(path.join(site, 'assets'), { recursive: true }); fs.mkdirSync(path.join(site, '.well-known', 'mcp'), { recursive: true });
  fs.writeFileSync(path.join(site, 'index.html'), '<html><title>eQMS</title><script src="/assets/loader.js" data-api="/api"></script></html>');
  fs.writeFileSync(path.join(site, 'index.md'), '# eQMS');
  fs.writeFileSync(path.join(site, 'modules.json'), JSON.stringify([{ name: 'Deviations', summary: 'Deviation records' }, { name: 'CAPA', summary: 'Corrective actions' }]));
  fs.writeFileSync(path.join(site, 'assets', 'loader.js'), '//');
  fs.writeFileSync(path.join(site, '.well-known', 'mcp', 'server-card.json'), '{}');
  fs.writeFileSync(path.join(site, '.secret'), 'x');
  process.env.EQMS_SITE_DIR = site;
  const { app, makeStore } = require('../src/server');
  const store = makeStore(); await store.init();
  const srv = app(store).listen(0); const port = srv.address().port;
  const get = (p, h, method, body) => new Promise((res) => { const r = http.request({ port, path: p, method: method || 'GET', headers: Object.assign({ 'Content-Type': 'application/json' }, h || {}) }, (x) => { let d = ''; x.on('data', (c2) => { d += c2; }); x.on('end', () => res({ s: x.statusCode, h: x.headers, b: d })); }); if (body) r.write(JSON.stringify(body)); r.end(); });
  let r = await get('/');
  ok(r.s === 200 && /window\.EQMS_SSO=false;<\/script><script src="\/assets\/loader\.js/.test(r.b) && r.h.vary === 'Accept', 'the home page is the site loader, told whether Microsoft sign-in is on');
  r = await get('/', { Accept: 'text/markdown' });
  ok(r.s === 200 && r.b === '# eQMS' && /markdown/.test(r.h['content-type']), 'agents that ask for Markdown get the Markdown home page');
  r = await get('/eQMS.html'); const r2 = await get('/eQMS%20(1).html');
  ok(r.s === 302 && r.h.location === '/' && r2.s === 302, 'the addresses of the single-file copies open the real sign-in page');
  r = await get('/assets/loader.js?v=abc');
  ok(r.s === 200 && /immutable/.test(r.h['cache-control']), 'versioned assets may be cached');
  r = await get('/.well-known/mcp/server-card.json'); const r3 = await get('/.secret'); const r4 = await get('/server/api.php'); const r5 = await get('/package.json');
  ok(r.s === 200 && r3.s === 404 && r4.s === 403 && r5.s === 404, 'only the website folder is served: .well-known yes, other dot-files, server/ and the code no');
  r = await get('/mcp', {}, 'POST', { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'search_modules', arguments: { query: 'capa' } } });
  ok(r.s === 200 && JSON.parse(JSON.parse(r.b).result.content[0].text).length === 1, 'the read-only MCP endpoint searches the module list');
  r = await get('/api/health');
  ok(r.s === 200 && JSON.parse(r.b).ok === true, 'the API is served beside the website');
  srv.close();

  if (process.env.EQMS_TEST_MYSQL_CONFIG) {
    const { importMysql } = require('../src/import_mysql');
    const out = await importMysql(store, { config: process.env.EQMS_TEST_MYSQL_CONFIG, privateDir: process.env.EQMS_PRIVATE_DIR });
    ok(out.imported && out.records > 0, 'the records of the MySQL store are imported into an empty SQLite store', JSON.stringify(out));
    const again = await importMysql(store, { config: process.env.EQMS_TEST_MYSQL_CONFIG, privateDir: process.env.EQMS_PRIVATE_DIR });
    ok(again.skipped, 'a second start does not import again');
    const common = require('../src/store/common');
    let prev = common.GENESIS; let bad = 0;
    for (const a of store.db.prepare('SELECT * FROM api_audit ORDER BY audit_id').all()) { if (a.prev_hash !== prev || common.auditHash(a, prev) !== a.row_hash) bad++; prev = a.row_hash; }
    ok(bad === 0 && Number(store.db.prepare("SELECT COUNT(*) AS n FROM api_audit WHERE action = 'imported'").get().n) === out.records, 'the server audit trail starts with one unbroken imported row per record');
    ok(/records match, earlier versions match/.test(fs.readFileSync(path.join(process.env.EQMS_PRIVATE_DIR, 'eqms-import.log'), 'utf8')), 'the import log in the private folder says the records read back match');
  }
  console.log('TOTAL ' + (pass + fail) + ' FAIL ' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

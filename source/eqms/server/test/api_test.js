'use strict';
// npm test: starts the server on a temporary SQLite file and checks sign-in, record writes, version checks,
// the append-only rules and the relational views. Needs no SQL Server.
const fs = require('fs'); const os = require('os'); const path = require('path');
process.env.EQMS_SQLITE_FILE = path.join(os.tmpdir(), 'eqms_test_' + Date.now() + '.sqlite');
process.env.EQMS_SECRET = 'test';
const { app, makeStore } = require('../src/server');
const auth = require('../src/auth');
let pass = 0; let fail = 0;
const ok = (c, label) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + label); };
(async () => {
  const store = makeStore(); await store.init();
  const srv = app(store).listen(0); const base = 'http://localhost:' + srv.address().port;
  const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (e) { } return { s: r.status, j }; };
  try {
    ok((await call('GET', '/api/docs?since=0')).s === 401, 'records need a session');
    const b = await call('POST', '/api/session', { login: 'superadmin', password: 'Super@2026' });
    ok(b.s === 200 && b.j.bootstrap, 'starting super administrator accepted on an empty database');
    const user = { login: 'superadmin', name: 'Super administrator', active: true, pwH: auth.pwHash('superadmin', 'Admin#Test2026'), roles: ['superadmin'] };
    const w = await call('PUT', '/api/docs', { docs: [
      { id: 'R~rmUsers~superadmin', k: 'rmUsers', t: 'R', r: 'superadmin', j: JSON.stringify(user), base: 0 },
      { id: 'O~rmUsers', k: 'rmUsers', t: 'O', r: null, j: '["superadmin"]', base: 0 },
      { id: 'R~dvRecs~DEV-1', k: 'dvRecs', t: 'R', r: 'DEV-1', j: JSON.stringify({ id: 'DEV-1', status: 'Draft', on: '2026-11-18' }), base: 0 },
      { id: 'L~_audit~a1', k: '_audit', t: 'L', r: null, j: JSON.stringify({ when: '18 Nov 2026 10:00', who: 'Super administrator', mod: 'Deviations', record: 'DEV-1', action: 'Created', change: 'New deviation' }), n: 1, base: 0 }
    ] }, b.j.token);
    ok(w.s === 200 && w.j.docs.length === 4 && w.j.docs.every((d) => d.v === 1 && d.by === 'Super administrator'), 'rows written with version 1 and the signed-in user');
    ok((await call('POST', '/api/session', { login: 'superadmin', password: 'Super@2026' })).s === 401, 'starting password refused once accounts exist');
    const s = await call('POST', '/api/session', { login: 'superadmin', password: 'Admin#Test2026' }); ok(s.s === 200, 'sign-in with the stored password hash');
    const u1 = await call('PUT', '/api/docs', { docs: [{ id: 'R~dvRecs~DEV-1', k: 'dvRecs', t: 'R', r: 'DEV-1', j: JSON.stringify({ id: 'DEV-1', status: 'QA review', on: '2026-11-18' }), base: 1 }] }, s.j.token);
    ok(u1.j.docs[0].v === 2, 'update raises the version');
    const u2 = await call('PUT', '/api/docs', { docs: [{ id: 'R~dvRecs~DEV-1', k: 'dvRecs', t: 'R', r: 'DEV-1', j: JSON.stringify({ id: 'DEV-1', status: 'Closed' }), base: 1 }] }, s.j.token);
    ok(u2.j.conflicts.length === 1 && !u2.j.docs.length, 'a stale version is refused as a conflict');
    const u3 = await call('PUT', '/api/docs', { docs: [{ id: 'L~_audit~a1', k: '_audit', t: 'L', r: null, j: '{"change":"edited"}', base: 1 }] }, s.j.token);
    ok(u3.j.conflicts.length === 1, 'audit trail entries cannot be changed');
    const since = await call('GET', '/api/docs?since=0', null, s.j.token); ok(since.j.docs.length === 4 && since.j.seq >= 5, 'changes read back in order');
    const db = store.db;
    ok(db.prepare('SELECT COUNT(*) AS n FROM record_store_history').get().n === 1, 'earlier version kept in the history table');
    ok(db.prepare("SELECT status FROM deviations WHERE id = 'DEV-1'").get().status === 'QA review', 'relational view shows the current version');
    ok(db.prepare('SELECT COUNT(*) AS n FROM audit_trail').get().n === 1, 'audit trail view');
    const dcw = await call('PUT', '/api/docs', { docs: [{ id: 'R~dcDocs~SOP-1_7c_2.0', k: 'dcDocs', t: 'R', r: 'SOP-1|2.0', j: JSON.stringify({ num: 'SOP-1', ver: '2.0', comments: [{ id: 'CMT-2026-0001', kind: 'Must fix', status: 'Resolved', page: 2, x: 0.3, y: 0.4, quote: 'Step 4', text: 'Add the hold time.', who: 'Head of QA', when: '26 Dec 2026 09:00', res: { who: 'S. Menon', when: '26 Dec 2026 09:10', text: 'Hold time added.' }, rep: [] }, { who: 'A. Rao', text: 'Older comment', kind: 'Suggestion', done: false }] }), base: 0 }] }, s.j.token);
    const dcv = db.prepare("SELECT comment_id, status, page_no, resolved_by FROM document_comments WHERE document_number = 'SOP-1' ORDER BY comment_id DESC").all();
    ok(dcw.s === 200 && dcv.length === 2 && dcv[0].comment_id === 'CMT-2026-0001' && dcv[0].status === 'Resolved' && dcv[0].page_no === 2 && dcv[0].resolved_by === 'S. Menon' && dcv[1].status === 'Open', 'document_comments view: one row per review comment, older comments get their status');
    let blocked = false; try { db.exec('DELETE FROM record_store'); } catch (e) { blocked = true; } ok(blocked, 'rows cannot be deleted');
    const r1 = await call('POST', '/api/reset-request', { login: 'superadmin', note: 'Extension 2214' });
    ok(r1.s === 200 && /^PRR-\d\d-001$/.test(r1.j.id), 'reset request from the sign-in page saved without a session');
    const r0 = await call('POST', '/api/reset-request', { login: 'nobody', note: '' });
    ok(r0.s === 200 && r0.j.id !== r1.j.id, 'the same answer for an unknown login ID');
    await call('POST', '/api/reset-request', { login: 'superadmin' }); await call('POST', '/api/reset-request', { login: 'superadmin' });
    ok((await call('POST', '/api/reset-request', { login: 'superadmin' })).s === 429, 'at most three reset requests per login ID a day');
    const rd = (await call('GET', '/api/docs?since=0', null, s.j.token)).j.docs;
    const rq = rd.filter((d) => d.k === 'uaReq' && d.t === 'R'); const lg = rd.filter((d) => d.k === 'uaLog');
    ok(rq.length === 4 && rq.every((d) => JSON.parse(d.j).status === 'Open') && rd.some((d) => d.id === 'O~uaReq') && JSON.parse(rd.find((d) => d.id === 'V~uaReqNext').j) === 5 && lg.length === 4, 'requests, numbering and the sign-in log are in the record store');
    ok(db.prepare("SELECT COUNT(*) AS n FROM api_write_log WHERE user_login = '(sign-in page)'").get().n >= 12, 'request writes are logged as from the sign-in page');
    const erp = async (body, key) => { const r = await fetch(base + '/api/erp/process-orders', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, key ? { 'x-eqms-erp-key': key } : {}), body: JSON.stringify(body) }); return { s: r.status, j: await r.json() }; };
    ok((await erp({ processOrder: '1000045821' }, 'k')).s === 503, 'ERP interface off without EQMS_ERP_KEY');
    process.env.EQMS_ERP_KEY = 'erp-test-key';
    ok((await erp({ processOrder: '1000045821' }, 'wrong')).s === 401, 'ERP call with a wrong key refused');
    const e1 = await erp({ orders: [{ processOrder: '1000045821', productCode: 'APS', line: 'L2P', batch: 'APS-L2P-004-26', quantity: 25000, unit: 'syringes', startDate: '2026-12-12', source: 'SAP S/4HANA' }, { processOrder: '1000045822', productCode: 'APS', batch: '', quantity: 1 }] }, 'erp-test-key');
    ok(e1.s === 201 && e1.j.created.length === 1 && e1.j.rejected.length === 1 && /batch/.test(e1.j.rejected[0].error), 'ERP process order received, a bad one rejected');
    const e2 = await erp({ processOrder: '1000045821', productCode: 'APS', batch: 'X', quantity: 1 }, 'erp-test-key');
    ok(e2.s === 200 && e2.j.rejected[0].error === 'already in eQMS', 'duplicate process order refused');
    const pd = (await call('GET', '/api/docs?since=0', null, s.j.token)).j.docs.filter((d) => d.k === 'bpPo');
    ok(pd.some((d) => d.id === 'R~bpPo~PO-1000045821' && JSON.parse(d.j).status === 'Received' && JSON.parse(d.j).start === '12 Dec 2026') && pd.some((d) => d.id === 'O~bpPo') && db.prepare("SELECT COUNT(*) AS n FROM api_write_log WHERE user_login = '(erp)'").get().n === 2, 'process order in the record store, waiting for QA release, writes logged as the ERP');
    ok(db.prepare("SELECT status, batch_no FROM process_orders WHERE process_order = '1000045821'").get().batch_no === 'APS-L2P-004-26', 'process_orders relational view');
    // AI assistant brain through the server (mock of the Messages API)
    const http = require('http'); const seen = [];
    const mock = http.createServer((q, r) => { let d = ''; q.on('data', (c) => { d += c; }); q.on('end', () => { const j = JSON.parse(d); seen.push({ key: q.headers['x-api-key'], ver: q.headers['anthropic-version'], body: j });
      const last = j.messages[j.messages.length - 1]; const tr = Array.isArray(last.content) && last.content.some((c) => c.type === 'tool_result');
      r.setHeader('content-type', 'application/json');
      if (/FAIL/.test(JSON.stringify(last))) { r.statusCode = 500; r.end(JSON.stringify({ error: { message: 'overloaded' } })); return; }
      r.end(JSON.stringify(tr ? { content: [{ type: 'text', text: 'There is 1 deviation [DEV-1].' }], stop_reason: 'end_turn', model: 'mock-model', usage: { input_tokens: 10, output_tokens: 5 } } : { content: [{ type: 'tool_use', id: 'tu1', name: 'count_records', input: { module: 'deviations' } }], stop_reason: 'tool_use', model: 'mock-model' })); }); }).listen(0);
    const msgs = [{ role: 'user', content: 'How many deviations?' }]; const tools = [{ name: 'count_records', description: 'Counts', input_schema: { type: 'object', properties: { module: { type: 'string' } } } }];
    ok((await call('POST', '/api/agent/llm', { messages: msgs, tools })).s === 401, 'AI brain needs a session');
    ok((await call('POST', '/api/agent/llm', { messages: msgs, tools }, s.j.token)).s === 503, 'AI brain off without ANTHROPIC_API_KEY (app falls back to its planner)');
    process.env.ANTHROPIC_API_KEY = 'sk-test-key'; process.env.EQMS_AI_URL = 'http://localhost:' + mock.address().port + '/v1/messages';
    ok((await call('POST', '/api/agent/llm', { messages: [] }, s.j.token)).s === 400 && (await call('POST', '/api/agent/llm', { messages: [{ role: 'system', content: 'x' }] }, s.j.token)).s === 400, 'AI brain: request validation');
    const l1 = await call('POST', '/api/agent/llm', { messages: msgs, tools }, s.j.token);
    ok(l1.s === 200 && l1.j.stop_reason === 'tool_use' && l1.j.content[0].name === 'count_records' && !JSON.stringify(l1.j).includes('sk-test-key'), 'AI brain: tool use returned to the app, the key is not');
    ok(seen[0].key === 'sk-test-key' && seen[0].ver === '2023-06-01' && seen[0].body.model === 'claude-sonnet-5-5' && seen[0].body.tools[0].name === 'count_records', 'AI brain: key, version, model and tools sent to the AI service');
    const l2 = await call('POST', '/api/agent/llm', { messages: msgs.concat([{ role: 'assistant', content: l1.j.content }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tu1', content: '{"total":1}' }] }]), tools }, s.j.token);
    ok(l2.s === 200 && l2.j.content[0].text.includes('[DEV-1]') && l2.j.model === 'mock-model', 'AI brain: answer after the tool result');
    ok((await call('POST', '/api/agent/llm', { messages: [{ role: 'user', content: 'FAIL' }] }, s.j.token)).s === 502, 'AI brain: service error reported as 502');
    process.env.EQMS_AI_RATE = '3'; ok((await call('POST', '/api/agent/llm', { messages: msgs }, s.j.token)).s === 429, 'AI brain: rate limit per account');
    ok((await call('POST', '/api/agent/notify', { to: 'superadmin', subject: 's', text: 't' }, s.j.token)).s === 503, 'reminder email off without mail set up');
    mock.close(); delete process.env.ANTHROPIC_API_KEY; delete process.env.EQMS_AI_RATE;
    // PDF conversion with LibreOffice (a stand-in program here)
    const docx = Buffer.from('PK fake docx').toString('base64');
    ok((await call('POST', '/api/convert', { name: 'SOP.docx', b64: docx })).s === 401, 'conversion needs a session');
    ok((await call('POST', '/api/convert', { name: 'SOP.docx', b64: docx }, s.j.token)).s === 503 && (await call('GET', '/api/health')).j.convert === false, 'conversion off without EQMS_SOFFICE (the app converts in the browser)');
    process.env.EQMS_SOFFICE = path.join(__dirname, 'fake_soffice.js');
    const c1 = await call('POST', '/api/convert', { name: 'SOP QA-014 v3.docx', b64: docx }, s.j.token);
    ok(c1.s === 200 && Buffer.from(c1.j.pdf, 'base64').toString('latin1').startsWith('%PDF') && c1.j.pages === 2 && /^LibreOffice 7\.6/.test(c1.j.engine), 'Word file converted to PDF on the server, with the page count and engine');
    ok((await call('GET', '/api/health')).j.convert === true, 'health shows that conversion is set up');
    ok((await call('POST', '/api/convert', { name: 'tool.exe', b64: docx }, s.j.token)).s === 400 && (await call('POST', '/api/convert', { name: 'a.docx', b64: '' }, s.j.token)).s === 400, 'conversion: only office files, and not empty');
    ok((await call('POST', '/api/convert', { name: 'old.doc', b64: Buffer.from('BROKEN').toString('base64') }, s.j.token)).s === 422, 'a file LibreOffice cannot convert is reported');
    ok(fs.readdirSync(os.tmpdir()).filter((f) => f.indexOf('eqms-cv-') === 0).length === 0, 'temporary files removed after conversion');
    delete process.env.EQMS_SOFFICE;
    // b74: document visibility on the server and in the database views
    const U = (login, name, roles, extra) => Object.assign({ login, name, active: true, roles, pwH: auth.pwHash(login, 'View#Test2026'), pwHist: ['old'] }, extra || {});
    const sop = { id: 'sop', name: 'SOP', stages: ['Draft', 'In review', 'In approval', 'Approved', 'Effective', 'Superseded or Obsolete'].map((name) => ({ name })) };
    const D9 = (ver, stage, extra) => Object.assign({ num: 'SOP-9', ver, typeId: 'sop', title: 'Cleaning', stage, obsolete: false, comments: [{ id: 'CMT-2026-0' + ver[0] + '1', kind: 'Must fix', status: 'Open', page: 1, x: 0.5, y: 0.3, text: 'Check step 4', who: 'K. Reddy', when: '26 Dec 2026 10:00', via: ver === '2.0' ? 'keyboard' : 'pointer' }], file: { name: 'SOP-9.docx', fid: 'FS-9-' + ver } }, extra || {});
    const pdf = (fid, eng, dpi, fit) => ({ id: fid + '-PDF~000', f: fid + '-PDF', i: 0, n: 1, h: 'ab'.repeat(32), z: 120000, s: 'JVBERg==', src: fid, cv: 'Converted from Word (DOCX) as it is laid out', pg: 6, eng, dpi, fit, ms: 1400, by: 'S. Menon', at: '26 Dec 2026 10:01' });
    const wv = await call('PUT', '/api/docs', { docs: [
      { id: 'R~rmUsers~auditor', k: 'rmUsers', t: 'R', r: 'auditor', j: JSON.stringify(U('auditor', 'External auditor', ['viewer'], { dept: 'External', kind: 'External account' })), base: 0 },
      { id: 'R~rmUsers~view1', k: 'rmUsers', t: 'R', r: 'view1', j: JSON.stringify(U('view1', 'V. Iyer', ['viewer'], { dept: 'Production' })), base: 0 },
      { id: 'R~rmUsers~qa1', k: 'rmUsers', t: 'R', r: 'qa1', j: JSON.stringify(U('qa1', 'Q. Head', ['qa'], { dept: 'Quality Assurance' })), base: 0 },
      { id: 'R~lcTypes~sop', k: 'lcTypes', t: 'R', r: 'sop', j: JSON.stringify(sop), base: 0 },
      { id: 'R~dcDocs~SOP-9_7c_1.0', k: 'dcDocs', t: 'R', r: 'SOP-9|1.0', j: JSON.stringify(D9('1.0', 4)), base: 0 },
      { id: 'R~dcDocs~SOP-9_7c_2.0', k: 'dcDocs', t: 'R', r: 'SOP-9|2.0', j: JSON.stringify(D9('2.0', 1)), base: 0 },
      { id: 'R~dcDocs~SOP-9_7c_0.9', k: 'dcDocs', t: 'R', r: 'SOP-9|0.9', j: JSON.stringify(D9('0.9', 5, { obsolete: true })), base: 0 },
      { id: 'O~dcDocs', k: 'dcDocs', t: 'O', r: null, j: JSON.stringify(['SOP-1|2.0', 'SOP-9|0.9', 'SOP-9|1.0', 'SOP-9|2.0']), base: 0 },
      { id: 'R~fsBin~FS-9-1.0-PDF_7e_000', k: 'fsBin', t: 'R', r: 'FS-9-1.0-PDF~000', j: JSON.stringify(pdf('FS-9-1.0', 'browser', 120, 1)), base: 0 },
      { id: 'R~fsBin~FS-9-2.0-PDF_7e_000', k: 'fsBin', t: 'R', r: 'FS-9-2.0-PDF~000', j: JSON.stringify(pdf('FS-9-2.0', 'server', 0, 0)), base: 0 }
    ] }, s.j.token);
    ok(wv.s === 200 && wv.j.docs.length === 10, 'b74: users, a document type, three versions of SOP-9 and their renditions written');
    const sa = await call('POST', '/api/session', { login: 'auditor', password: 'View#Test2026' }); ok(sa.s === 200, 'b74: the external auditor signs in');
    const ad = await call('GET', '/api/docs?since=0', null, sa.j.token); const adoc = ad.j.docs.filter((d) => d.k === 'dcDocs' && d.t === 'R').map((d) => d.r).sort();
    ok(ad.s === 200 && JSON.stringify(adoc) === JSON.stringify(['SOP-9|1.0']) && ad.j.hidden === 3, 'b74: the external auditor receives only the effective version (draft, obsolete and SOP-1 left out)', adoc);
    ok(JSON.parse(ad.j.docs.find((d) => d.id === 'O~dcDocs').j).join() === 'SOP-9|1.0', 'b74: the order of the register lists only what the auditor may see');
    const others = ad.j.docs.filter((d) => d.k === 'rmUsers' && d.t === 'R').map((d) => JSON.parse(d.j));
    ok(others.find((u) => u.login === 'qa1') && !('pwH' in others.find((u) => u.login === 'qa1')) && !('pwH' in others.find((u) => u.login === 'superadmin')) && !!others.find((u) => u.login === 'auditor').pwH, 'b74: other people\'s password hashes are not sent to the auditor; the auditor\'s own is');
    ok(ad.j.seq === since.j.seq || ad.j.seq >= wv.j.seq, 'b74: the sequence number is the server\'s, so later changes still arrive');
    const aw = await call('PUT', '/api/docs', { docs: [{ id: 'R~dcDocs~SOP-9_7c_2.0', k: 'dcDocs', t: 'R', r: 'SOP-9|2.0', j: JSON.stringify(D9('2.0', 4)), base: 1 }] }, sa.j.token);
    ok(aw.s === 403 && /controlled documents/.test(aw.j.error), 'b74: the auditor cannot write a document version');
    ok((await call('PUT', '/api/docs', { docs: [{ id: 'R~rmUsers~qa1', k: 'rmUsers', t: 'R', r: 'qa1', j: JSON.stringify(U('qa1', 'Q. Head', ['viewer'])), base: 1 }] }, sa.j.token)).s === 403, 'b74: the auditor cannot change another account');
    const ao = await call('PUT', '/api/docs', { docs: [{ id: 'O~dcDocs', k: 'dcDocs', t: 'O', r: null, j: '["SOP-9|1.0"]', base: 1 }, { id: 'L~pvLog~v1', k: 'pvLog', t: 'L', r: null, j: JSON.stringify({ when: '26 Dec 2026 11:00', who: 'External auditor', act: 'Viewed', what: 'SOP-9 v1.0' }), n: 5, base: 0 }] }, sa.j.token);
    const oNow = await store.getDoc('O~dcDocs');
    ok(ao.s === 200 && ao.j.docs.length === 2 && JSON.parse(oNow.j).length === 4 && oNow.v === 1, 'b74: the auditor\'s copy of the register order is answered but not stored; the access log is saved');
    ok(db.prepare("SELECT COUNT(*) AS n FROM api_session_log WHERE user_login = 'auditor' AND ok = 0 AND note LIKE 'Write refused%'").get().n === 2, 'b74: refused writes are in the sign-in log');
    const sq = await call('POST', '/api/session', { login: 'qa1', password: 'View#Test2026' }); const qd = (await call('GET', '/api/docs?since=0', null, sq.j.token)).j;
    ok(qd.docs.filter((d) => d.k === 'dcDocs' && d.t === 'R').length === 4 && !qd.hidden && JSON.parse(qd.docs.find((d) => d.k === 'rmUsers' && d.r === 'auditor').j).pwH, 'b74: QA receives every version and the accounts as stored');
    await call('PUT', '/api/docs', { docs: [{ id: 'R~trRecs~TR-9', k: 'trRecs', t: 'R', r: 'TR-9', j: JSON.stringify({ id: 'TR-9', person: 'V. Iyer', kind: 'Document reading', mod: 'SOP-9 v2.0' }), base: 0 }] }, s.j.token);
    const sv = await call('POST', '/api/session', { login: 'view1', password: 'View#Test2026' }); const vd = (await call('GET', '/api/docs?since=0', null, sv.j.token)).j;
    ok(JSON.stringify(vd.docs.filter((d) => d.k === 'dcDocs' && d.t === 'R').map((d) => d.r).sort()) === JSON.stringify(['SOP-9|1.0', 'SOP-9|2.0']), 'b74: a viewer assigned the training of a version also receives that version');
    const ev = db.prepare("SELECT version, is_effective, visible_to_auditors FROM document_visibility WHERE document_number = 'SOP-9' ORDER BY version").all();
    ok(ev.length === 3 && ev.map((r) => r.is_effective).join() === '0,1,0' && ev.map((r) => r.visible_to_auditors).join() === '0,1,0', 'b74: view document_visibility marks the effective version', ev);
    ok(db.prepare("SELECT COUNT(*) AS n FROM documents_effective WHERE num = 'SOP-9'").get().n === 1 && db.prepare("SELECT COUNT(*) AS n FROM document_comments_effective WHERE document_number = 'SOP-9'").get().n === 1, 'b74: views documents_effective and document_comments_effective hold the effective version only');
    const pw2 = db.prepare("SELECT placed_with FROM document_comments WHERE document_number = 'SOP-9' ORDER BY version").all().map((r) => r.placed_with).join();
    ok(pw2 === 'pointer,pointer,keyboard', 'b74: document_comments says how each comment was placed', pw2);
    const rr = db.prepare("SELECT rendition_file_id, source_file_id, engine, dpi, pages, tables_fitted, document_number, version FROM document_renditions ORDER BY rendition_file_id").all();
    ok(rr.length === 2 && rr[0].engine === 'browser' && rr[0].dpi === 120 && rr[0].tables_fitted === 1 && rr[0].pages === 6 && rr[0].document_number === 'SOP-9' && rr[0].version === '1.0' && rr[1].engine === 'server', 'b74: view document_renditions: engine, resolution, pages, fitted tables and the document', rr);
    const fsv = db.prepare("SELECT rendition_engine, rendition_dpi FROM file_store WHERE part_id = 'FS-9-1.0-PDF~000'").get();
    ok(fsv && fsv.rendition_engine === 'browser' && Number(fsv.rendition_dpi) === 120, 'b74: file_store carries the rendition details');
    for (let i = 0; i < 5; i++) await call('POST', '/api/session', { login: 'superadmin', password: 'wrong' });
    ok((await call('POST', '/api/session', { login: 'superadmin', password: 'Admin#Test2026' })).s === 423, 'five failures lock the login');
    await call('DELETE', '/api/session', null, s.j.token); ok((await call('GET', '/api/docs?since=0', null, s.j.token)).s === 401, 'sign-out ends the session');
  } finally { srv.close(); try { fs.unlinkSync(process.env.EQMS_SQLITE_FILE); } catch (e) { } }
  console.log('TOTAL ' + (pass + fail) + ' FAIL ' + fail); process.exit(fail ? 1 : 0);
})();

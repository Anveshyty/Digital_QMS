'use strict';
// eQMS server: serves the app and the REST API over the record store.
//   EQMS_DB=mssql  -> Microsoft SQL Server (production). Settings: MSSQL_SERVER, MSSQL_PORT, MSSQL_DATABASE, MSSQL_USER, MSSQL_PASSWORD, MSSQL_ENCRYPT, MSSQL_TRUST_CERT
//   EQMS_DB=sqlite -> SQLite file for evaluation (EQMS_SQLITE_FILE, default ./data/eqms.sqlite)
// Always set EQMS_SECRET (a long random value) so sessions survive a restart, and put HTTPS in front (IIS, nginx).
const fs = require('fs');
const path = require('path');
const express = require('express');
const auth = require('./auth');
const vis = require('./visibility');

function makeStore() {
  const kind = (process.env.EQMS_DB || 'sqlite').toLowerCase();
  if (kind === 'mssql') {
    return require('./store/mssql').create({
      server: process.env.MSSQL_SERVER || 'localhost', port: Number(process.env.MSSQL_PORT || 1433),
      database: process.env.MSSQL_DATABASE || 'eqms', user: process.env.MSSQL_USER, password: process.env.MSSQL_PASSWORD,
      options: { encrypt: process.env.MSSQL_ENCRYPT !== 'false', trustServerCertificate: process.env.MSSQL_TRUST_CERT === 'true' },
      pool: { max: 10, min: 0, idleTimeoutMillis: 30000 }
    });
  }
  const file = process.env.EQMS_SQLITE_FILE || path.join(__dirname, '..', 'data', 'eqms.sqlite');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return require('./store/sqlite').create(file);
}

// same document ids as the app (b51 record store), so the app and the server write one row per request
const enc = (s) => String(s).replace(/[^A-Za-z0-9._-]/g, (c) => '_' + c.charCodeAt(0).toString(16) + '_');
function rsHash(s) { let a = 0x811c9dc5; let b = 0x01000193 ^ 0x5bd1e995; const t = String(s); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ c, 2246822519) >>> 0; } return ('0000000' + a.toString(16)).slice(-8) + ('0000000' + b.toString(16)).slice(-8); }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n) => ('0' + n).slice(-2);
const dayOf = (t) => two(t.getDate()) + ' ' + MON[t.getMonth()] + ' ' + t.getFullYear();
const stamp = (t) => dayOf(t) + ' ' + two(t.getHours()) + ':' + two(t.getMinutes());

function mailer() {
  if (!process.env.EQMS_SMTP_HOST) return null;
  const nm = require('nodemailer');
  return nm.createTransport({ host: process.env.EQMS_SMTP_HOST, port: Number(process.env.EQMS_SMTP_PORT || 587), secure: process.env.EQMS_SMTP_SECURE === 'true',
    auth: process.env.EQMS_SMTP_USER ? { user: process.env.EQMS_SMTP_USER, pass: process.env.EQMS_SMTP_PASSWORD } : undefined,
    tls: process.env.EQMS_SMTP_TLS_REJECT === 'false' ? { rejectUnauthorized: false } : undefined });
}

function app(store) {
  const a = express(); const mail = mailer();
  a.disable('x-powered-by');
  a.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' }); next(); });
  const jsonStd = express.json({ limit: '25mb' }); const jsonBig = express.json({ limit: '32mb' });
  a.use((req, res, next) => (req.path === '/api/convert' ? jsonBig : jsonStd)(req, res, next));
  const ip = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const html = () => {
    const f = process.env.EQMS_APP_FILE || path.join(__dirname, '..', 'public', 'eqms.html');
    const s = fs.readFileSync(f, 'utf8');
    return s.replace('<title>eQMS</title>', "<title>eQMS</title><script>window.EQMS_API='/api';</script>");
  };
  a.get('/', (req, res) => { res.type('html').send(html()); });
  a.get('/api/health', async (req, res) => { try { res.json({ ok: true, store: store.name, rows: await store.count(), mail: !!mail, convert: !!process.env.EQMS_SOFFICE, time: new Date().toISOString() }); } catch (e) { res.status(503).json({ ok: false, error: String(e.message || e) }); } });
  a.post('/api/session', async (req, res) => { try { const r = await auth.signIn(store, (req.body || {}).login, (req.body || {}).password, ip(req)); res.status(r.status).json(r.status === 200 ? Object.assign({}, r.body, { mail: !!mail }) : r.body); } catch (e) { res.status(500).json({ error: 'Sign-in failed on the server' }); } });
  a.delete('/api/session', auth.middleware, async (req, res) => { auth.revoke(req.token); await store.logSession(req.user.login, true, ip(req), 'Signed out'); res.json({ ok: true }); });
  a.post('/api/mail', auth.middleware, async (req, res) => {
    if (!mail) { res.status(503).json({ error: 'Email is not set up on this server (EQMS_SMTP_HOST).' }); return; }
    let sa = !!req.user.bootstrap;
    if (!sa) { const d = await store.getDoc('R~rmUsers~' + auth.enc(req.user.login)); try { sa = !!d && !d.del && (JSON.parse(d.j).roles || []).indexOf('superadmin') >= 0; } catch (e) { sa = false; } }
    if (!sa) { res.status(403).json({ error: 'Only the super administrator sends sign-in details.' }); return; }
    const b = req.body || {}; const to = String(b.to || '').trim(); const subject = String(b.subject || '').slice(0, 200); const text = String(b.text || '');
    if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(to) || !subject || !text || text.length > 5000) { res.status(400).json({ error: 'Give one valid address, a subject and a message of at most 5000 characters.' }); return; }
    try { await mail.sendMail({ from: process.env.EQMS_SMTP_FROM || 'eqms@localhost', to, subject, text }); await store.logMail(req.user.login, to, subject, true, null, ip(req)); res.json({ ok: true }); }
    catch (e) { await store.logMail(req.user.login, to, subject, false, String(e.message || e).slice(0, 400), ip(req)); res.status(502).json({ error: String(e.message || e) }); }
  });
  // password reset request from the sign-in page (no session): the same neutral answer for every login ID
  const rq = {};
  a.post('/api/reset-request', async (req, res) => {
    const b = req.body || {}; const login = String(b.login || '').trim().toLowerCase(); const note = String(b.note || '').trim().slice(0, 200);
    if (!/^[a-z][a-z0-9._-]{2,19}$/.test(login)) { res.status(400).json({ error: 'Enter your login ID.' }); return; }
    const who = ip(req); const hr = Date.now() - 3600000; rq[who] = (rq[who] || []).filter((t) => t > hr);
    if (rq[who].length >= 10) { res.status(429).json({ error: 'Too many requests from this computer. Try again in an hour or contact the super administrator.' }); return; }
    rq[who].push(Date.now());
    try {
      const t = new Date(); const day = dayOf(t);
      const reqs = (await store.coll('uaReq')).filter((d) => !d.del).map((d) => { try { return JSON.parse(d.j); } catch (e) { return null; } }).filter(Boolean);
      if (reqs.filter((r) => r.login === login && String(r.when).indexOf(day) === 0).length >= 3) { res.status(429).json({ error: 'Three requests were already sent today for this login ID. The super administrator has them.' }); return; }
      const nx = await store.getDoc('V~uaReqNext'); let n = 1; try { n = nx && !nx.del ? Number(JSON.parse(nx.j)) || 1 : 1; } catch (e) { n = 1; }
      const used = {}; reqs.forEach((r) => { used[r.id] = 1; });
      const yy = String(t.getFullYear()).slice(2); let id = 'PRR-' + yy + '-' + ('00' + n).slice(-3); while (used[id]) { n += 1; id = 'PRR-' + yy + '-' + ('00' + n).slice(-3); }
      const u = await store.getDoc('R~rmUsers~' + enc(login)); let name = ''; try { name = u && !u.del ? (JSON.parse(u.j).name || '') : ''; } catch (e) { name = ''; }
      const when = stamp(t);
      const rec = JSON.stringify({ id, login, note, when, status: 'Open' });
      const lg = JSON.stringify({ when, login, name, event: 'Password reset requested on the sign-in page (' + id + ')' + (name ? '' : ', login ID not found'), ok: !!name });
      const docs = [{ id: 'R~uaReq~' + enc(id), k: 'uaReq', t: 'R', r: id, j: rec, n: 0, base: 0 },
        { id: 'V~uaReqNext', k: 'uaReqNext', t: 'V', r: null, j: JSON.stringify(n + 1), n: 0, base: nx ? nx.v : 0 },
        { id: 'L~uaLog~' + rsHash(lg), k: 'uaLog', t: 'L', r: null, j: lg, n: Date.now(), base: 0 }];
      const o = await store.getDoc('O~uaReq'); if (!o || o.del) docs.push({ id: 'O~uaReq', k: 'uaReq', t: 'O', r: null, j: JSON.stringify(reqs.map((r) => r.id).concat([id])), n: 0, base: o ? o.v : 0 });
      const r = await store.put(docs, { login: '(sign-in page)', name: 'Sign-in page' }, who);
      if (r.conflicts.length) { res.status(409).json({ error: 'Another request was saved at the same moment. Send it again.' }); return; }
      res.json({ ok: true, id });
    } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
  });
  // ERP interface (SAP S/4HANA or another ERP): process orders released for production arrive here and wait for QA release in eQMS.
  // The ERP sends the key in the header x-eqms-erp-key (EQMS_ERP_KEY). No batch record is created until QA releases the order in eQMS.
  a.post('/api/erp/process-orders', async (req, res) => {
    const key = process.env.EQMS_ERP_KEY || '';
    if (!key) { res.status(503).json({ error: 'The ERP interface is not set up on this server (EQMS_ERP_KEY).' }); return; }
    const got = String(req.headers['x-eqms-erp-key'] || '');
    const crypto = require('crypto'); const h = (x) => crypto.createHash('sha256').update(x).digest();
    if (!got || !crypto.timingSafeEqual(h(got), h(key))) { res.status(401).json({ error: 'The ERP key is not valid.' }); return; }
    const b = req.body || {}; const list = Array.isArray(b.orders) ? b.orders : (b.processOrder ? [b] : null);
    if (!list || !list.length || list.length > 200) { res.status(400).json({ error: 'Send orders: a list of 1 to 200 process orders.' }); return; }
    try {
      const t = new Date(); const day = dayOf(t);
      const have = (await store.coll('bpPo')).filter((d) => !d.del).map((d) => { try { return JSON.parse(d.j); } catch (e) { return null; } }).filter(Boolean);
      const seen = {}; have.forEach((p) => { seen[p.po] = 1; });
      const created = []; const rejected = []; const docs = []; const ids = [];
      list.forEach((o0) => {
        const o = o0 || {}; const po = String(o.processOrder || '').trim();
        const err = !/^[A-Za-z0-9-]{4,20}$/.test(po) ? 'processOrder is missing or not valid' : (seen[po] ? 'already in eQMS' : (!String(o.productCode || '').trim() ? 'productCode is missing' : (!String(o.batch || '').trim() ? 'batch is missing' : (!(parseFloat(o.quantity) > 0) ? 'quantity must be a number above zero' : ''))));
        if (err) { rejected.push({ processOrder: po, error: err }); return; }
        seen[po] = 1;
        let st = String(o.startDate || '').trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(st)) { const p = st.split('-'); st = dayOf(new Date(+p[0], +p[1] - 1, +p[2])); }
        const src = String(o.source || 'ERP interface').slice(0, 40);
        const rec = { id: 'PO-' + po, po, pcode: String(o.productCode).trim().slice(0, 10), line: String(o.line || '').trim().slice(0, 10), batchNo: String(o.batch).trim().slice(0, 20), size: parseFloat(o.quantity), unit: String(o.unit || 'vials').trim().slice(0, 12), start: st || 'Not given', src, status: 'Received', rel: null, bid: '', by: 'ERP interface', when: day, hist: [{ when: day, who: 'ERP interface', text: 'Process order received from ' + src + ' through the ERP interface.' }] };
        docs.push({ id: 'R~bpPo~' + enc(rec.id), k: 'bpPo', t: 'R', r: rec.id, j: JSON.stringify(rec), n: 0, base: 0 }); ids.push(rec.id); created.push(po);
      });
      if (docs.length) {
        const o = await store.getDoc('O~bpPo'); let order = []; try { order = o && !o.del ? JSON.parse(o.j) : have.map((p) => p.id); } catch (e) { order = have.map((p) => p.id); }
        docs.push({ id: 'O~bpPo', k: 'bpPo', t: 'O', r: null, j: JSON.stringify(order.concat(ids)), n: 0, base: o ? o.v : 0 });
        const r = await store.put(docs, { login: '(erp)', name: 'ERP interface' }, ip(req));
        if (r.conflicts.length) { res.status(409).json({ error: 'Another change was saved at the same moment. Send the orders again.' }); return; }
      }
      res.status(created.length ? 201 : 200).json({ created, rejected });
    } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
  });
  // AI assistant brain: Claude through the server. The key stays on the server (ANTHROPIC_API_KEY); the app runs the tools itself
  // with the signed-in person's permissions and sends the results back. EQMS_AI_URL points to another gateway if needed.
  const aiq = {};
  const aiLimit = (login, n) => { const hr = Date.now() - 3600000; aiq[login] = (aiq[login] || []).filter((t) => t > hr); if (aiq[login].length >= n) return false; aiq[login].push(Date.now()); return true; };
  a.post('/api/agent/llm', auth.middleware, async (req, res) => {
    const key = process.env.ANTHROPIC_API_KEY || '';
    if (!key) { res.status(503).json({ error: 'The AI brain is not set up on this server (ANTHROPIC_API_KEY). The app uses its built-in planner.' }); return; }
    const b = req.body || {};
    const msgs = Array.isArray(b.messages) ? b.messages : null; const tools = Array.isArray(b.tools) ? b.tools : [];
    const size = JSON.stringify(b).length;
    if (!msgs || !msgs.length || msgs.length > 60 || size > 400000 || tools.length > 40) { res.status(400).json({ error: 'Send 1 to 60 messages and at most 40 tools, under 400 kB.' }); return; }
    if (!msgs.every((m) => m && (m.role === 'user' || m.role === 'assistant') && (typeof m.content === 'string' || Array.isArray(m.content)))) { res.status(400).json({ error: 'Each message needs a role (user or assistant) and content.' }); return; }
    if (!aiLimit(req.user.login, Number(process.env.EQMS_AI_RATE || 120))) { res.status(429).json({ error: 'Too many AI requests in the last hour for this account.' }); return; }
    const body = { model: process.env.EQMS_AI_MODEL || 'claude-sonnet-5-5', max_tokens: Number(process.env.EQMS_AI_MAX_TOKENS || 2048), messages: msgs,
      tools: tools.map((x) => ({ name: String(x.name || '').slice(0, 64), description: String(x.description || '').slice(0, 1200), input_schema: x.input_schema || { type: 'object', properties: {} } })) };
    if (!body.tools.length) delete body.tools;
    const t0 = Date.now();
    try {
      const r = await fetch(process.env.EQMS_AI_URL || 'https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(body), signal: AbortSignal.timeout(Number(process.env.EQMS_AI_TIMEOUT_MS || 60000)) });
      let j = null; try { j = await r.json(); } catch (e) { j = null; }
      console.log('[ai] ' + new Date().toISOString() + ' ' + req.user.login + ' ' + r.status + ' ' + (Date.now() - t0) + ' ms' + (j && j.usage ? ' in ' + j.usage.input_tokens + ' out ' + j.usage.output_tokens : ''));
      if (!r.ok || !j) { res.status(502).json({ error: 'The AI service answered ' + r.status + (j && j.error ? ': ' + (j.error.message || j.error) : '') }); return; }
      res.json({ content: Array.isArray(j.content) ? j.content : [], stop_reason: j.stop_reason || '', model: j.model || body.model, usage: j.usage || null });
    } catch (e) { res.status(502).json({ error: 'The AI service could not be reached: ' + String(e.message || e) }); }
  });

  // PDF rendition with LibreOffice (set EQMS_SOFFICE to the soffice program); the app falls back to its in-browser renderer when this is not set up
  let cvBusy = 0; let cvVer = null;
  const cvExt = ['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'rtf', 'odt', 'ods', 'odp', 'csv', 'txt'];
  const soffice = (args, ms) => new Promise((resolve) => { const { spawn } = require('child_process'); let out = ''; let done = false; const p = spawn(process.env.EQMS_SOFFICE, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const t = setTimeout(() => { if (!done) { done = true; try { p.kill('SIGKILL'); } catch (e) { } resolve({ code: -1, out: out + ' (timed out)' }); } }, ms);
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('error', (e) => { if (!done) { done = true; clearTimeout(t); resolve({ code: -2, out: String(e.message || e) }); } });
    p.on('close', (code) => { if (!done) { done = true; clearTimeout(t); resolve({ code, out }); } }); });
  a.post('/api/convert', auth.middleware, async (req, res) => {
    if (!process.env.EQMS_SOFFICE) { res.status(503).json({ error: 'PDF conversion is not set up on this server (EQMS_SOFFICE). The app converts in the browser.' }); return; }
    const b = req.body || {}; const name = String(b.name || 'file').replace(/[^\w .()\-]/g, '_').slice(0, 120); const ext = (name.split('.').pop() || '').toLowerCase();
    if (cvExt.indexOf(ext) < 0) { res.status(400).json({ error: 'Only Word, Excel, PowerPoint, OpenDocument, RTF, CSV and text files are converted.' }); return; }
    let buf; try { buf = Buffer.from(String(b.b64 || ''), 'base64'); } catch (e) { buf = null; }
    if (!buf || !buf.length || buf.length > 20 * 1024 * 1024) { res.status(400).json({ error: 'Send the file (at most 20 MB) as base64.' }); return; }
    if (cvBusy >= Number(process.env.EQMS_CONVERT_MAX || 2)) { res.status(429).json({ error: 'The server is converting other files. Try again in a moment.' }); return; }
    const os = require('os'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eqms-cv-')); const t0 = Date.now(); cvBusy += 1;
    try {
      const src = path.join(dir, 'in.' + ext); fs.writeFileSync(src, buf);
      if (!cvVer) { const v = await soffice(['--version'], 20000); cvVer = (String(v.out).match(/LibreOffice\s+[\d.]+/) || ['LibreOffice'])[0]; }
      const r = await soffice(['--headless', '--norestore', '--nolockcheck', '-env:UserInstallation=file://' + path.join(dir, 'profile').replace(/\\/g, '/'), '--convert-to', 'pdf', '--outdir', dir, src], Number(process.env.EQMS_CONVERT_TIMEOUT || 90000));
      const out = path.join(dir, 'in.pdf');
      if (!fs.existsSync(out)) { res.status(422).json({ error: 'LibreOffice could not convert the file' + (r.code === -1 ? ' in time' : '') + '.' }); return; }
      const pdf = fs.readFileSync(out); const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
      console.log('[convert] ' + new Date().toISOString() + ' ' + req.user.login + ' ' + name + ' ' + buf.length + ' bytes, ' + pages + ' pages, ' + (Date.now() - t0) + ' ms');
      res.json({ pdf: pdf.toString('base64'), pages, engine: cvVer, ms: Date.now() - t0 });
    } catch (e) { res.status(500).json({ error: 'The conversion failed: ' + String(e.message || e) }); }
    finally { cvBusy -= 1; try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
  });
  // reminders from the AI assistant: also emailed when the person's account has an email address and mail is set up
  a.post('/api/agent/notify', auth.middleware, async (req, res) => {
    if (!mail) { res.status(503).json({ error: 'Email is not set up on this server (EQMS_SMTP_HOST).' }); return; }
    const b = req.body || {}; const to = String(b.to || '').trim().toLowerCase(); const subject = String(b.subject || '').slice(0, 200); const text = String(b.text || '');
    if (!/^[a-z][a-z0-9._-]{2,19}$/.test(to) || !subject || !text || text.length > 2000) { res.status(400).json({ error: 'Give a login ID, a subject and a message of at most 2000 characters.' }); return; }
    if (!aiLimit('notify:' + req.user.login, 60)) { res.status(429).json({ error: 'Too many reminders in the last hour.' }); return; }
    const d = await store.getDoc('R~rmUsers~' + auth.enc(to)); let addr = ''; try { addr = d && !d.del ? String(JSON.parse(d.j).email || '') : ''; } catch (e) { addr = ''; }
    if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(addr)) { res.status(404).json({ error: 'No email address is recorded for ' + to + '. The reminder stays in eQMS.' }); return; }
    try { await mail.sendMail({ from: process.env.EQMS_SMTP_FROM || 'eqms@localhost', to: addr, subject, text }); await store.logMail(req.user.login, addr, subject, true, null, ip(req)); res.json({ ok: true }); }
    catch (e) { await store.logMail(req.user.login, addr, subject, false, String(e.message || e).slice(0, 400), ip(req)); res.status(502).json({ error: String(e.message || e) }); }
  });
  // b74: the document visibility rule is applied here too: viewer-only and external sessions get effective document versions only, and no other person's password hash
  a.get('/api/docs', auth.middleware, async (req, res) => { try { const since = Number(req.query.since || 0); const all = await store.since(since); const seq = all.length ? all[all.length - 1].seq : Math.max(since, 0); const f = await vis.filterDocs(store, req.user, all); if (f.hidden) res.set('X-EQMS-Hidden', String(f.hidden)); res.json({ seq, docs: f.docs, hidden: f.hidden }); } catch (e) { res.status(500).json({ error: String(e.message || e) }); } });
  a.put('/api/docs', auth.middleware, async (req, res) => {
    const docs = (req.body && Array.isArray(req.body.docs)) ? req.body.docs : null;
    if (!docs || docs.length > 5000) { res.status(400).json({ error: 'Send between 1 and 5000 documents.' }); return; }
    for (const d of docs) {
      if (!d || typeof d.id !== 'string' || !/^[RVLO]~[A-Za-z0-9_]+(~|$)/.test(d.id) || d.id.length > 450 || typeof d.j !== 'string' || ['R', 'V', 'L', 'O'].indexOf(d.t) < 0 || d.id[0] !== d.t) { res.status(400).json({ error: 'A document is not in the eQMS record format: ' + String(d && d.id).slice(0, 80) }); return; }
      try { JSON.parse(d.j); } catch (e) { res.status(400).json({ error: 'Document ' + d.id + ' is not valid JSON.' }); return; }
    }
    const pw = await vis.planWrite(store, req.user, docs); if (pw.err) { await store.logSession(req.user.login, false, ip(req), 'Write refused: ' + pw.err.slice(0, 300)); res.status(403).json({ error: pw.err }); return; }
    try { const r = pw.keep.length ? await store.put(pw.keep, req.user, ip(req)) : { docs: [], conflicts: [] }; res.status(200).json({ seq: await store.maxSeq(), docs: r.docs.concat(pw.echo), conflicts: r.conflicts }); }
    catch (e) { res.status(500).json({ error: String(e.message || e) }); }
  });
  return a;
}

if (require.main === module) {
  const store = makeStore();
  store.init().then(() => {
    const port = Number(process.env.PORT || 8080);
    app(store).listen(port, () => console.log('eQMS server on port ' + port + ' with ' + store.name + (process.env.EQMS_SECRET ? '' : ' (EQMS_SECRET not set: sessions end when the server restarts)')));
  }).catch((e) => { console.error('Cannot start: ' + (e.message || e)); process.exit(1); });
}
module.exports = { app, makeStore };

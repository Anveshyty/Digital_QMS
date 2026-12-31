'use strict';
// Production store on Microsoft SQL Server 2016 SP1 or later / Azure SQL Database.
// Tables come from sql/01_schema.sql (and 03_upgrade_b80.sql); eqms.record_store is system-versioned, so every earlier version is kept.
// b80: writers take turns through an application lock, so the rules see what the writer before them saved; sessions and single
// sign-on codes are in schema eqms_rt; signatures and the server audit trail in eqms.api_signature and eqms.api_audit.
const sql = require('mssql');
const common = require('./common');

const COLS = 'doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq';
const row2doc = (r) => ({ id: r.doc_id, k: r.coll, t: r.kind, r: r.record_id, j: r.body, n: Number(r.sort_key) || 0, del: !!r.deleted, v: r.version, at: new Date(r.changed_at).getTime(), by: r.changed_by, seq: Number(r.seq) });
const fix = (r) => (r ? Object.assign({}, r, { deleted: !!r.deleted, seq: Number(r.seq) }) : null);
const D = (ms) => new Date(ms === undefined ? Date.now() : ms);

function create(cfg) {
  let pool = null;
  const P = async () => { if (!pool) pool = await new sql.ConnectionPool(cfg).connect(); return pool; };
  const rq = async () => (await P()).request();

  function txApi(tx) {
    const r = () => new sql.Request(tx);
    return {
      encodeId: common.encodeId,
      async find(id) { return fix((await r().input('id', sql.NVarChar(450), id).query('SELECT ' + COLS + ' FROM eqms.record_store WHERE doc_id = @id')).recordset[0]); },
      async saved(coll) { return common.records((await r().input('k', sql.NVarChar(100), String(coll)).query("SELECT kind, body FROM eqms.record_store WHERE coll = @k AND kind IN ('R', 'V') AND deleted = 0 ORDER BY seq")).recordset); },
      async rawColl(colls) { const q = r(); colls.forEach((c, i) => q.input('c' + i, sql.NVarChar(100), c)); return (await q.query("SELECT coll, body FROM eqms.record_store WHERE coll IN (" + colls.map((c, i) => '@c' + i).join(',') + ") AND kind = 'R' AND deleted = 0")).recordset; },
      async existsKind(coll, kind) { return (await r().input('k', sql.NVarChar(100), coll).input('t', sql.Char(1), kind).query('SELECT TOP 1 1 AS x FROM eqms.record_store WHERE coll = @k AND kind = @t AND deleted = 0')).recordset.length > 0; },
      async maxSeq() { return Number((await r().query('SELECT COALESCE(MAX(seq), 0) AS s FROM eqms.record_store')).recordset[0].s); },
      async nextSeq() { return Number((await r().query('SELECT NEXT VALUE FOR eqms.change_seq AS s')).recordset[0].s); },
      async write(d, cur, json, version, seq, at, by) {
        const q = r().input('id', sql.NVarChar(450), d.id).input('k', sql.NVarChar(100), d.k).input('t', sql.Char(1), d.t).input('r', sql.NVarChar(400), d.r === undefined ? null : d.r)
          .input('v', sql.Int, version).input('del', sql.Bit, d.del ? 1 : 0).input('j', sql.NVarChar(sql.MAX), json).input('n', sql.Float, Number(d.n) || 0).input('at', sql.DateTime2(3), at).input('by', sql.NVarChar(200), by).input('seq', sql.BigInt, seq);
        if (cur) await q.query('UPDATE eqms.record_store SET record_id = @r, version = @v, deleted = @del, body = @j, sort_key = @n, changed_at = @at, changed_by = @by, seq = @seq WHERE doc_id = @id');
        else await q.query('INSERT INTO eqms.record_store (doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq) VALUES (@id, @k, @t, @r, @v, @del, @j, @n, @at, @by, @seq)');
      },
      async writeLog(at, user, docId, version, action, ip) {
        await r().input('at', sql.DateTime2(3), at).input('l', sql.NVarChar(100), user.login).input('nm', sql.NVarChar(200), user.name).input('id', sql.NVarChar(450), docId).input('v', sql.Int, version).input('a', sql.NVarChar(20), action).input('ip', sql.NVarChar(64), ip || null)
          .query('INSERT INTO eqms.api_write_log (at, user_login, user_name, doc_id, version, action, client_ip) VALUES (@at, @l, @nm, @id, @v, @a, @ip)');
      },
      async signedRecently(token, name) {
        if (!token) return false;
        const x = await r().input('t', sql.Char(64), token).input('n', sql.NVarChar(200), name === null ? null : name).input('s', sql.DateTime2(3), D(Date.now() - 120000))
          .query('SELECT TOP 1 1 AS x FROM eqms.api_signature WHERE token_hash = @t AND signer_name = COALESCE(@n, signer_name) AND (CASE WHEN used_at > at THEN used_at ELSE at END) > @s');
        return x.recordset.length > 0;
      },
      async useSignature(docId, token, who, info) {
        const x = await r().input('t', sql.Char(64), token || '').input('n', sql.NVarChar(200), who).input('s', sql.DateTime2(3), D(Date.now() - 600000))
          .query('SELECT TOP 1 signature_id FROM eqms.api_signature WITH (UPDLOCK) WHERE token_hash = @t AND signer_name = @n AND used_at IS NULL AND at > @s ORDER BY signature_id DESC');
        if (!x.recordset.length) return null;
        const id = Number(x.recordset[0].signature_id);
        await r().input('id', sql.BigInt, id).input('u', sql.DateTime2(3), D()).input('d', sql.NVarChar(450), docId).input('m', sql.NVarChar(400), info.meaning || null).input('h', sql.Char(64), common.sha256(info.body || ''))
          .query('UPDATE eqms.api_signature SET used_at = @u, doc_id = @d, meaning = @m, entry_sha256 = @h WHERE signature_id = @id');
        return id;
      },
      async confirmed(user) {
        const x = await r().input('t', sql.Char(64), user.token).input('l', sql.NVarChar(100), user.login).input('s', sql.DateTime2(3), D(Date.now() - 300000))
          .query('SELECT TOP 1 signature_id FROM eqms.api_signature WITH (UPDLOCK) WHERE token_hash = @t AND signer_login = @l AND used_at IS NULL AND at > @s ORDER BY signature_id DESC');
        if (x.recordset.length) { await r().input('id', sql.BigInt, Number(x.recordset[0].signature_id)).input('u', sql.DateTime2(3), D()).query("UPDATE eqms.api_signature SET used_at = @u, meaning = N'Password change', signed_docs = N'[]' WHERE signature_id = @id"); return true; }
        return (await r().input('t', sql.Char(64), user.token).input('s', sql.DateTime2(3), D(Date.now() - 900000)).query('SELECT TOP 1 1 AS x FROM eqms_rt.api_session WHERE token_hash = @t AND created_at > @s')).recordset.length > 0;
      },
      async bindSignatures(ids, docs) { for (const id of ids) await r().input('id', sql.BigInt, id).input('d', sql.NVarChar(sql.MAX), JSON.stringify(docs)).query('UPDATE eqms.api_signature SET signed_docs = @d WHERE signature_id = @id AND signed_docs IS NULL'); },
      async lastAuditHash() { const x = await r().query('SELECT TOP 1 row_hash FROM eqms.api_audit ORDER BY audit_id DESC'); return x.recordset.length ? x.recordset[0].row_hash : common.GENESIS; },
      async audit(e) {
        await r().input('at', sql.DateTime2(3), new Date(e.at)).input('l', sql.NVarChar(100), e.user_login).input('nm', sql.NVarChar(200), e.user_name).input('id', sql.NVarChar(450), e.doc_id).input('k', sql.NVarChar(100), e.coll)
          .input('r', sql.NVarChar(400), e.record_id).input('v', sql.Int, e.version).input('a', sql.NVarChar(20), e.action).input('c', sql.NVarChar(sql.MAX), e.changes).input('s', sql.NVarChar(400), e.signature_ids)
          .input('ip', sql.NVarChar(64), e.client_ip).input('p', sql.Char(64), e.prev_hash).input('h', sql.Char(64), e.row_hash)
          .query('INSERT INTO eqms.api_audit (at, user_login, user_name, doc_id, coll, record_id, version, action, changes, signature_ids, client_ip, prev_hash, row_hash) VALUES (@at, @l, @nm, @id, @k, @r, @v, @a, @c, @s, @ip, @p, @h)');
      }
    };
  }

  return {
    name: 'mssql',
    async init() {
      const x = await rq();
      const r = await x.query("SELECT (SELECT COUNT(*) FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id WHERE s.name = N'eqms' AND t.name = N'record_store') AS rs, (SELECT COUNT(*) FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id WHERE s.name = N'eqms' AND t.name = N'api_audit') AS au");
      if (!r.recordset[0].rs) throw new Error('Table eqms.record_store is missing. Run sql/01_schema.sql and sql/02_views.sql on the database first.');
      if (!r.recordset[0].au) throw new Error('The b80 security tables are missing. Run sql/03_upgrade_b80.sql on the database first.');
      return true;
    },
    async since(seq) { const r = await (await rq()).input('s', sql.BigInt, Number(seq) || 0).query('SELECT ' + COLS + ' FROM eqms.record_store WHERE seq > @s ORDER BY seq'); return r.recordset.map(row2doc); },
    async maxSeq() { const r = await (await rq()).query('SELECT COALESCE(MAX(seq), 0) AS s FROM eqms.record_store'); return Number(r.recordset[0].s); },
    async coll(k) { const r = await (await rq()).input('k', sql.NVarChar(100), String(k)).query('SELECT ' + COLS + " FROM eqms.record_store WHERE coll = @k AND kind = 'R'"); return r.recordset.map(row2doc); },
    async getDoc(id) { const r = await (await rq()).input('id', sql.NVarChar(450), id).query('SELECT ' + COLS + ' FROM eqms.record_store WHERE doc_id = @id'); return r.recordset[0] ? row2doc(r.recordset[0]) : null; },
    async findRow(id) { const r = await (await rq()).input('id', sql.NVarChar(450), id).query('SELECT ' + COLS + ' FROM eqms.record_store WHERE doc_id = @id'); return fix(r.recordset[0]); },
    async hasUsers() { const r = await (await rq()).query("SELECT COUNT(*) AS n FROM eqms.record_store WHERE coll = N'rmUsers' AND kind = 'R' AND deleted = 0"); return r.recordset[0].n > 0; },
    async logSession(login, ok, ip, note, event) { await (await rq()).input('l', sql.NVarChar(100), String(login).slice(0, 100)).input('ok', sql.Bit, ok ? 1 : 0).input('ip', sql.NVarChar(64), ip || null).input('n', sql.NVarChar(400), note ? String(note).slice(0, 400) : null).input('e', sql.NVarChar(10), event || (ok ? 'ok' : 'failed')).query('INSERT INTO eqms.api_session_log (at, user_login, ok, client_ip, note, event) VALUES (SYSUTCDATETIME(), @l, @ok, @ip, @n, @e)'); },
    async logMail(login, to, subject, ok, err, ip) { await (await rq()).input('l', sql.NVarChar(100), String(login)).input('t', sql.NVarChar(320), to).input('s', sql.NVarChar(200), subject).input('ok', sql.Bit, ok ? 1 : 0).input('e', sql.NVarChar(400), err || null).input('ip', sql.NVarChar(64), ip || null).query('INSERT INTO eqms.api_mail_log (at, user_login, to_addr, subject, ok, error, client_ip) VALUES (SYSUTCDATETIME(), @l, @t, @s, @ok, @e, @ip)'); },
    async failsSince(login, minutes) {
      const r = await (await rq()).input('l', sql.NVarChar(100), login).input('s', sql.DateTime2(3), D(Date.now() - minutes * 60000))
        .query("SELECT COUNT(*) AS n FROM eqms.api_session_log WHERE user_login = @l AND event = N'failed' AND at > @s AND log_id > COALESCE((SELECT MAX(log_id) FROM eqms.api_session_log WHERE user_login = @l AND event IN (N'in', N'signed', N'unlocked')), 0)");
      return Number(r.recordset[0].n);
    },
    async countEvents(column, value, event, minutes) { const col = column === 'client_ip' ? 'client_ip' : 'user_login'; const r = await (await rq()).input('v', sql.NVarChar(100), value || '').input('e', sql.NVarChar(10), event).input('s', sql.DateTime2(3), D(Date.now() - minutes * 60000)).query('SELECT COUNT(*) AS n FROM eqms.api_session_log WHERE ' + col + ' = @v AND event = @e AND at > @s'); return Number(r.recordset[0].n); },
    async tx(fn) {
      const p = await P(); const tx = new sql.Transaction(p);
      await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
      try {
        // writers take turns: the next one waits, then sees what this one saved
        await new sql.Request(tx).query("DECLARE @r INT; EXEC @r = sp_getapplock @Resource = N'eqms_write', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 30000; IF @r < 0 THROW 51010, N'The record store is busy. Try again.', 1;");
        const out = await fn(txApi(tx));
        await tx.commit(); return out;
      } catch (e) { try { await tx.rollback(); } catch (e2) { } throw e; }
    },
    async sessionCreate(s) { await (await rq()).input('h', sql.Char(64), s.token_hash).input('l', sql.NVarChar(100), s.user_login).input('p', sql.NVarChar(100), s.password_hash).input('x', sql.DateTime2(3), D(s.expires)).input('ip', sql.NVarChar(64), s.ip || null).input('v', sql.NVarChar(10), s.via || 'password').query('INSERT INTO eqms_rt.api_session (token_hash, user_login, password_hash, created_at, last_seen, expires_at, client_ip, via) VALUES (@h, @l, @p, SYSUTCDATETIME(), SYSUTCDATETIME(), @x, @ip, @v)'); },
    async sessionGet(h) { const r = await (await rq()).input('h', sql.Char(64), h).query('SELECT * FROM eqms_rt.api_session WHERE token_hash = @h AND expires_at > SYSUTCDATETIME()'); const x = r.recordset[0]; return x ? Object.assign({}, x, { token_hash: String(x.token_hash).trim(), created: new Date(x.created_at).getTime(), last: new Date(x.last_seen).getTime() }) : null; },
    async sessionTouch(h) { await (await rq()).input('h', sql.Char(64), h).query('UPDATE eqms_rt.api_session SET last_seen = SYSUTCDATETIME() WHERE token_hash = @h'); },
    async sessionDelete(h) { await (await rq()).input('h', sql.Char(64), h).query('DELETE FROM eqms_rt.api_session WHERE token_hash = @h'); },
    async sessionDeleteOthers(login, keep) { const r = await (await rq()).input('l', sql.NVarChar(100), login).input('h', sql.Char(64), keep).query('DELETE FROM eqms_rt.api_session WHERE user_login = @l AND token_hash <> @h'); return r.rowsAffected[0] || 0; },
    async sessionPurge() { await (await rq()).query('DELETE FROM eqms_rt.api_session WHERE expires_at < SYSUTCDATETIME(); DELETE FROM eqms_rt.api_sso_code WHERE expires_at < SYSUTCDATETIME();'); },
    async sessionPurgeAll() { await (await rq()).query('DELETE FROM eqms_rt.api_session'); },
    async sessionsOf(login) { const r = await (await rq()).input('l', sql.NVarChar(100), login).query('SELECT COUNT(*) AS n FROM eqms_rt.api_session WHERE user_login = @l AND expires_at > SYSUTCDATETIME()'); return r.recordset[0].n; },
    async signatureCreate(s) { const r = await (await rq()).input('l', sql.NVarChar(100), s.signer_login).input('n', sql.NVarChar(200), s.signer_name).input('sl', sql.NVarChar(100), s.session_login).input('ip', sql.NVarChar(64), s.ip || null).input('t', sql.Char(64), s.token_hash).input('m', sql.NVarChar(10), s.method || 'password').query('INSERT INTO eqms.api_signature (at, signer_login, signer_name, session_login, client_ip, token_hash, method) OUTPUT INSERTED.signature_id VALUES (SYSUTCDATETIME(), @l, @n, @sl, @ip, @t, @m)'); return Number(r.recordset[0].signature_id); },
    async ssoCodeCreate(h, login, ip) { await (await rq()).input('h', sql.Char(64), h).input('l', sql.NVarChar(100), login).input('x', sql.DateTime2(3), D(Date.now() + 120000)).input('ip', sql.NVarChar(64), ip || null).query('INSERT INTO eqms_rt.api_sso_code (code_hash, user_login, expires_at, client_ip) VALUES (@h, @l, @x, @ip)'); },
    async ssoCodeTake(h) { const r = await (await rq()).input('h', sql.Char(64), h).query('DELETE FROM eqms_rt.api_sso_code OUTPUT DELETED.user_login, DELETED.expires_at WHERE code_hash = @h'); const x = r.recordset[0]; return x && new Date(x.expires_at).getTime() > Date.now() ? x.user_login : null; },
    // Earlier servers kept the app's fast hashes; the current row is rewritten in place (its earlier versions stay in the history table)
    async rewriteBody(id, body) { await (await rq()).input('id', sql.NVarChar(450), id).input('j', sql.NVarChar(sql.MAX), body).query('UPDATE eqms.record_store SET body = @j WHERE doc_id = @id'); },
    async auditRows(where) {
      const q = await rq(); const w = [];
      if (where.doc) { w.push('doc_id = @d'); q.input('d', sql.NVarChar(450), String(where.doc)); }
      if (where.record) { w.push('record_id = @r'); q.input('r', sql.NVarChar(400), String(where.record)); }
      if (where.coll) { w.push('coll = @k'); q.input('k', sql.NVarChar(100), String(where.coll)); }
      if (where.after) { w.push('audit_id > @a'); q.input('a', sql.BigInt, Number(where.after)); }
      q.input('n', sql.Int, Math.min(Number(where.limit) || 500, 5000));
      return (await q.query('SELECT TOP (@n) * FROM eqms.api_audit' + (w.length ? ' WHERE ' + w.join(' AND ') : '') + ' ORDER BY audit_id' + (where.latest ? ' DESC' : ''))).recordset.map((r) => Object.assign({}, r, { audit_id: Number(r.audit_id) }));
    },
    async auditAll(after, limit) { return (await (await rq()).input('a', sql.BigInt, Number(after) || 0).input('n', sql.Int, limit).query('SELECT TOP (@n) * FROM eqms.api_audit WHERE audit_id > @a ORDER BY audit_id')).recordset.map((r) => Object.assign({}, r, { audit_id: Number(r.audit_id) })); },
    async signatures(where) { const q = await rq(); let w = ''; if (where.doc) { w = ' WHERE doc_id = @d'; q.input('d', sql.NVarChar(450), String(where.doc)); } return (await q.query('SELECT TOP 500 signature_id, at, signer_login, signer_name, session_login, method, used_at, doc_id, meaning, entry_sha256, signed_docs FROM eqms.api_signature' + w + ' ORDER BY signature_id DESC')).recordset; },
    async count() { const r = await (await rq()).query('SELECT COUNT(*) AS n FROM eqms.record_store'); return r.recordset[0].n; }
  };
}
module.exports = { create };

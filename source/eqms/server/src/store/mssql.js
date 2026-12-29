'use strict';
// Production store on Microsoft SQL Server 2016 SP1 or later / Azure SQL Database.
// Tables come from sql/01_schema.sql; eqms.record_store is system-versioned, so every earlier version is kept.
const sql = require('mssql');

const row2doc = (r) => ({ id: r.doc_id, k: r.coll, t: r.kind, r: r.record_id, j: r.body, n: Number(r.sort_key) || 0, del: !!r.deleted, v: r.version, at: new Date(r.changed_at).getTime(), by: r.changed_by, seq: Number(r.seq) });

function create(cfg) {
  let pool = null;
  const P = async () => { if (!pool) pool = await new sql.ConnectionPool(cfg).connect(); return pool; };
  return {
    name: 'mssql',
    async init() {
      const p = await P();
      const r = await p.request().query("SELECT COUNT(*) AS n FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id WHERE s.name = N'eqms' AND t.name = N'record_store'");
      if (!r.recordset[0].n) throw new Error('Table eqms.record_store is missing. Run sql/01_schema.sql and sql/02_views.sql on the database first.');
      return true;
    },
    async since(seq) { const p = await P(); const r = await p.request().input('s', sql.BigInt, Number(seq) || 0).query('SELECT doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq FROM eqms.record_store WHERE seq > @s ORDER BY seq'); return r.recordset.map(row2doc); },
    async maxSeq() { const p = await P(); const r = await p.request().query('SELECT COALESCE(MAX(seq), 0) AS s FROM eqms.record_store'); return Number(r.recordset[0].s); },
    async coll(k) { const p = await P(); const r = await p.request().input('k', sql.NVarChar(100), String(k)).query("SELECT doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq FROM eqms.record_store WHERE coll = @k AND kind = 'R'"); return r.recordset.map(row2doc); },
    async getDoc(id) { const p = await P(); const r = await p.request().input('id', sql.NVarChar(450), id).query('SELECT doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq FROM eqms.record_store WHERE doc_id = @id'); return r.recordset[0] ? row2doc(r.recordset[0]) : null; },
    async hasUsers() { const p = await P(); const r = await p.request().query("SELECT COUNT(*) AS n FROM eqms.record_store WHERE coll = N'rmUsers' AND kind = 'R' AND deleted = 0"); return r.recordset[0].n > 0; },
    async logSession(login, ok, ip, note) { const p = await P(); await p.request().input('l', sql.NVarChar(100), String(login)).input('ok', sql.Bit, ok ? 1 : 0).input('ip', sql.NVarChar(64), ip || null).input('n', sql.NVarChar(400), note || null).query('INSERT INTO eqms.api_session_log (at, user_login, ok, client_ip, note) VALUES (SYSUTCDATETIME(), @l, @ok, @ip, @n)'); },
    async logMail(login, to, subject, ok, err, ip) { const p = await P(); await p.request().input('l', sql.NVarChar(100), String(login)).input('t', sql.NVarChar(320), to).input('s', sql.NVarChar(200), subject).input('ok', sql.Bit, ok ? 1 : 0).input('e', sql.NVarChar(400), err || null).input('ip', sql.NVarChar(64), ip || null).query('INSERT INTO eqms.api_mail_log (at, user_login, to_addr, subject, ok, error, client_ip) VALUES (SYSUTCDATETIME(), @l, @t, @s, @ok, @e, @ip)'); },
    async put(docs, user, ip) {
      const p = await P(); const tx = new sql.Transaction(p); const out = []; const conflicts = [];
      await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
      try {
        for (const d of docs) {
          const rq = () => new sql.Request(tx);
          const cur = (await rq().input('id', sql.NVarChar(450), d.id).query('SELECT doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq FROM eqms.record_store WITH (UPDLOCK, HOLDLOCK) WHERE doc_id = @id')).recordset[0];
          if (cur && (Number(cur.version) !== Number(d.base) || (cur.kind === 'L' && cur.body !== d.j))) { conflicts.push(row2doc(cur)); continue; }
          const base = rq().input('id', sql.NVarChar(450), d.id).input('k', sql.NVarChar(100), d.k).input('t', sql.Char(1), d.t).input('r', sql.NVarChar(400), d.r)
            .input('del', sql.Bit, d.del ? 1 : 0).input('j', sql.NVarChar(sql.MAX), d.j).input('n', sql.Float, d.n || 0).input('by', sql.NVarChar(200), user.name).input('v', sql.Int, Number(d.base)).input('seq', sql.BigInt, Number((await rq().query('SELECT NEXT VALUE FOR eqms.change_seq AS s')).recordset[0].s));
          if (cur) await base.query('UPDATE eqms.record_store SET coll = @k, kind = @t, record_id = @r, version = version + 1, deleted = @del, body = @j, sort_key = @n, changed_at = SYSUTCDATETIME(), changed_by = @by, seq = @seq WHERE doc_id = @id AND version = @v');
          else await base.query('INSERT INTO eqms.record_store (doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq) VALUES (@id, @k, @t, @r, 1, @del, @j, @n, SYSUTCDATETIME(), @by, @seq)');
          const nr = (await rq().input('id', sql.NVarChar(450), d.id).query('SELECT doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq FROM eqms.record_store WHERE doc_id = @id')).recordset[0];
          await rq().input('l', sql.NVarChar(100), user.login).input('nm', sql.NVarChar(200), user.name).input('id', sql.NVarChar(450), d.id).input('v', sql.Int, nr.version).input('a', sql.NVarChar(20), cur ? (d.del ? 'mark deleted' : 'update') : 'insert').input('ip', sql.NVarChar(64), ip || null)
            .query('INSERT INTO eqms.api_write_log (at, user_login, user_name, doc_id, version, action, client_ip) VALUES (SYSUTCDATETIME(), @l, @nm, @id, @v, @a, @ip)');
          out.push(row2doc(nr));
        }
        await tx.commit();
      } catch (e) { try { await tx.rollback(); } catch (e2) { } throw e; }
      return { docs: out, conflicts };
    },
    async count() { const p = await P(); const r = await p.request().query('SELECT COUNT(*) AS n FROM eqms.record_store'); return r.recordset[0].n; }
  };
}
module.exports = { create };

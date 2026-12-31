'use strict';
// Evaluation store on SQLite (built into Node 22.5+). Same tables and rules as the SQL Server store:
// one row per record with a version, every earlier version in record_store_history, append-only logs.
// b80: server sessions, password checks for electronic signatures, the server audit trail (hash-chained) and SSO codes.
const { DatabaseSync } = require('node:sqlite');
const common = require('./common');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS record_store (
  doc_id TEXT PRIMARY KEY, coll TEXT NOT NULL, kind TEXT NOT NULL, record_id TEXT, version INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, sort_key REAL NOT NULL DEFAULT 0,
  changed_at TEXT NOT NULL, changed_by TEXT NOT NULL, seq INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_record_store_seq ON record_store (seq);
CREATE INDEX IF NOT EXISTS ix_record_store_coll ON record_store (coll, kind);
CREATE TABLE IF NOT EXISTS record_store_history (
  hist_id INTEGER PRIMARY KEY AUTOINCREMENT, doc_id TEXT NOT NULL, coll TEXT NOT NULL, kind TEXT NOT NULL, record_id TEXT,
  version INTEGER NOT NULL, deleted INTEGER NOT NULL, body TEXT NOT NULL, changed_at TEXT NOT NULL, changed_by TEXT NOT NULL,
  valid_to TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS tr_record_store_history BEFORE UPDATE ON record_store BEGIN
  INSERT INTO record_store_history (doc_id, coll, kind, record_id, version, deleted, body, changed_at, changed_by, valid_to)
  VALUES (OLD.doc_id, OLD.coll, OLD.kind, OLD.record_id, OLD.version, OLD.deleted, OLD.body, OLD.changed_at, OLD.changed_by, strftime('%Y-%m-%dT%H:%M:%fZ','now'));
END;
CREATE TRIGGER IF NOT EXISTS tr_record_store_no_delete BEFORE DELETE ON record_store BEGIN SELECT RAISE(ABORT, 'Records are never deleted; they are marked deleted with a new version.'); END;
CREATE TABLE IF NOT EXISTS api_write_log (
  log_id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_login TEXT NOT NULL, user_name TEXT NOT NULL,
  doc_id TEXT NOT NULL, version INTEGER NOT NULL, action TEXT NOT NULL, client_ip TEXT);
CREATE TRIGGER IF NOT EXISTS tr_api_write_log_ro_u BEFORE UPDATE ON api_write_log BEGIN SELECT RAISE(ABORT, 'The write log is append-only.'); END;
CREATE TRIGGER IF NOT EXISTS tr_api_write_log_ro_d BEFORE DELETE ON api_write_log BEGIN SELECT RAISE(ABORT, 'The write log is append-only.'); END;
CREATE TABLE IF NOT EXISTS api_mail_log (
  log_id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_login TEXT NOT NULL, to_addr TEXT NOT NULL, subject TEXT NOT NULL, ok INTEGER NOT NULL, error TEXT, client_ip TEXT);
CREATE TRIGGER IF NOT EXISTS tr_api_mail_log_ro_u BEFORE UPDATE ON api_mail_log BEGIN SELECT RAISE(ABORT, 'The mail log is append-only.'); END;
CREATE TRIGGER IF NOT EXISTS tr_api_mail_log_ro_d BEFORE DELETE ON api_mail_log BEGIN SELECT RAISE(ABORT, 'The mail log is append-only.'); END;
CREATE TABLE IF NOT EXISTS api_session_log (
  log_id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_login TEXT NOT NULL, ok INTEGER NOT NULL, client_ip TEXT, note TEXT);
CREATE TRIGGER IF NOT EXISTS tr_api_session_log_ro_u BEFORE UPDATE ON api_session_log BEGIN SELECT RAISE(ABORT, 'The sign-in log is append-only.'); END;
CREATE TRIGGER IF NOT EXISTS tr_api_session_log_ro_d BEFORE DELETE ON api_session_log BEGIN SELECT RAISE(ABORT, 'The sign-in log is append-only.'); END;
CREATE TABLE IF NOT EXISTS api_session (
  token_hash TEXT PRIMARY KEY, user_login TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL, last_seen TEXT NOT NULL,
  expires_at TEXT NOT NULL, client_ip TEXT, via TEXT NOT NULL DEFAULT 'password');
CREATE INDEX IF NOT EXISTS ix_api_session_login ON api_session (user_login);
CREATE TABLE IF NOT EXISTS api_signature (
  signature_id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, signer_login TEXT NOT NULL, signer_name TEXT NOT NULL,
  session_login TEXT NOT NULL, client_ip TEXT, token_hash TEXT NOT NULL, method TEXT NOT NULL DEFAULT 'password',
  used_at TEXT, doc_id TEXT, meaning TEXT, entry_sha256 TEXT, signed_docs TEXT);
CREATE INDEX IF NOT EXISTS ix_api_signature_token ON api_signature (token_hash, signer_name, used_at);
CREATE TRIGGER IF NOT EXISTS tr_api_signature_no_delete BEFORE DELETE ON api_signature BEGIN SELECT RAISE(ABORT, 'Signatures are never deleted.'); END;
CREATE TRIGGER IF NOT EXISTS tr_api_signature_final BEFORE UPDATE ON api_signature WHEN OLD.signed_docs IS NOT NULL BEGIN SELECT RAISE(ABORT, 'A used signature cannot be changed.'); END;
CREATE TABLE IF NOT EXISTS api_audit (
  audit_id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_login TEXT NOT NULL, user_name TEXT NOT NULL,
  doc_id TEXT NOT NULL, coll TEXT NOT NULL, record_id TEXT, version INTEGER NOT NULL, action TEXT NOT NULL,
  changes TEXT NOT NULL, signature_ids TEXT, client_ip TEXT, prev_hash TEXT NOT NULL, row_hash TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_api_audit_doc ON api_audit (doc_id, version);
CREATE TRIGGER IF NOT EXISTS tr_api_audit_ro_u BEFORE UPDATE ON api_audit BEGIN SELECT RAISE(ABORT, 'The server audit trail is append-only.'); END;
CREATE TRIGGER IF NOT EXISTS tr_api_audit_ro_d BEFORE DELETE ON api_audit BEGIN SELECT RAISE(ABORT, 'The server audit trail is append-only.'); END;
CREATE TABLE IF NOT EXISTS api_sso_code (code_hash TEXT PRIMARY KEY, user_login TEXT NOT NULL, expires_at TEXT NOT NULL, client_ip TEXT);
`;
const iso = (t) => new Date(t === undefined ? Date.now() : t).toISOString();
const row2doc = (r) => ({ id: r.doc_id, k: r.coll, t: r.kind, r: r.record_id, j: r.body, n: r.sort_key, del: !!r.deleted, v: r.version, at: Date.parse(r.changed_at), by: r.changed_by, seq: r.seq });
const fix = (r) => (r ? Object.assign({}, r, { deleted: !!r.deleted }) : null);

function create(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  // b80: the event of a sign-in log line (in, failed, refused, signed, out, reset, compared, unlocked)
  if (!db.prepare('PRAGMA table_info(api_session_log)').all().some((c) => c.name === 'event')) db.exec('ALTER TABLE api_session_log ADD COLUMN event TEXT');
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'view'").all().forEach((v) => db.exec('DROP VIEW IF EXISTS "' + v.name.replace(/"/g, '""') + '"'));
  db.exec(require('fs').readFileSync(require('path').join(__dirname, 'sqlite_views.sql'), 'utf8'));
  const q = (sql) => db.prepare(sql);
  let chain = Promise.resolve();
  // one write transaction at a time (BEGIN IMMEDIATE also keeps other processes out)
  const serial = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

  const t = {
    encodeId: common.encodeId,
    async find(id) { return fix(q('SELECT * FROM record_store WHERE doc_id = ?').get(id)); },
    async saved(coll) { return common.records(q("SELECT kind, body FROM record_store WHERE coll = ? AND kind IN ('R', 'V') AND deleted = 0 ORDER BY seq").all(String(coll))); },
    async rawColl(colls) { return q("SELECT coll, body FROM record_store WHERE coll IN (" + colls.map(() => '?').join(',') + ") AND kind = 'R' AND deleted = 0").all(...colls); },
    async existsKind(coll, kind) { return !!q('SELECT 1 AS x FROM record_store WHERE coll = ? AND kind = ? AND deleted = 0 LIMIT 1').get(coll, kind); },
    async maxSeq() { return Number(q('SELECT COALESCE(MAX(seq), 0) AS s FROM record_store').get().s); },
    async nextSeq() { this._seq = (this._seq === undefined ? await this.maxSeq() : this._seq) + 1; return this._seq; },
    async write(d, cur, json, version, seq, at, by) {
      if (cur) q('UPDATE record_store SET record_id = ?, version = ?, deleted = ?, body = ?, sort_key = ?, changed_at = ?, changed_by = ?, seq = ? WHERE doc_id = ?').run(d.r, version, d.del ? 1 : 0, json, Number(d.n) || 0, iso(at), by, seq, d.id);
      else q('INSERT INTO record_store (doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(d.id, d.k, d.t, d.r, version, d.del ? 1 : 0, json, Number(d.n) || 0, iso(at), by, seq);
    },
    async writeLog(at, user, docId, version, action, ip) { q('INSERT INTO api_write_log (at, user_login, user_name, doc_id, version, action, client_ip) VALUES (?, ?, ?, ?, ?, ?, ?)').run(iso(at), user.login, user.name, docId, version, action, ip || null); },
    async signedRecently(token, name) {
      if (!token) return false;
      const since = iso(Date.now() - 120000);
      return !!q('SELECT 1 AS x FROM api_signature WHERE token_hash = ? AND signer_name = COALESCE(?, signer_name) AND MAX(at, COALESCE(used_at, at)) > ? LIMIT 1').get(token, name === null ? null : name, since);
    },
    async useSignature(docId, token, who, info) {
      const r = q('SELECT signature_id FROM api_signature WHERE token_hash = ? AND signer_name = ? AND used_at IS NULL AND at > ? ORDER BY signature_id DESC LIMIT 1').get(token || '', who, iso(Date.now() - 600000));
      if (!r) return null;
      q('UPDATE api_signature SET used_at = ?, doc_id = ?, meaning = ?, entry_sha256 = ? WHERE signature_id = ?').run(iso(), docId, info.meaning || null, common.sha256(info.body || ''), r.signature_id);
      return Number(r.signature_id);
    },
    async confirmed(user) {
      const r = q('SELECT signature_id FROM api_signature WHERE token_hash = ? AND signer_login = ? AND used_at IS NULL AND at > ? ORDER BY signature_id DESC LIMIT 1').get(user.token, user.login, iso(Date.now() - 300000));
      if (r) { q("UPDATE api_signature SET used_at = ?, meaning = 'Password change', signed_docs = '[]' WHERE signature_id = ?").run(iso(), r.signature_id); return true; }
      return !!q('SELECT 1 AS x FROM api_session WHERE token_hash = ? AND created_at > ?').get(user.token, iso(Date.now() - 900000));
    },
    async bindSignatures(ids, docs) { for (const id of ids) q('UPDATE api_signature SET signed_docs = ? WHERE signature_id = ? AND signed_docs IS NULL').run(JSON.stringify(docs), id); },
    async lastAuditHash() { const r = q('SELECT row_hash FROM api_audit ORDER BY audit_id DESC LIMIT 1').get(); return r ? r.row_hash : common.GENESIS; },
    async audit(e) {
      q('INSERT INTO api_audit (at, user_login, user_name, doc_id, coll, record_id, version, action, changes, signature_ids, client_ip, prev_hash, row_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(e.at, e.user_login, e.user_name, e.doc_id, e.coll, e.record_id, e.version, e.action, e.changes, e.signature_ids, e.client_ip, e.prev_hash, e.row_hash);
    }
  };

  return {
    name: 'sqlite',
    db,
    file,
    async init() { return true; },
    async since(seq) { return q('SELECT * FROM record_store WHERE seq > ? ORDER BY seq').all(Number(seq) || 0).map(row2doc); },
    async maxSeq() { return t.maxSeq(); },
    async coll(k) { return q("SELECT * FROM record_store WHERE coll = ? AND kind = 'R'").all(String(k)).map(row2doc); },
    async getDoc(id) { const r = q('SELECT * FROM record_store WHERE doc_id = ?').get(id); return r ? row2doc(r) : null; },
    async findRow(id) { return t.find(id); },
    async hasUsers() { const r = q("SELECT COUNT(*) AS n FROM record_store WHERE coll = 'rmUsers' AND kind = 'R' AND deleted = 0").get(); return Number(r.n) > 0; },
    async logSession(login, ok, ip, note, event) { q('INSERT INTO api_session_log (at, user_login, ok, client_ip, note, event) VALUES (?, ?, ?, ?, ?, ?)').run(iso(), String(login).slice(0, 100), ok ? 1 : 0, ip || null, note || null, event || (ok ? 'ok' : 'failed')); },
    async logMail(login, to, subject, ok, err, ip) { q('INSERT INTO api_mail_log (at, user_login, to_addr, subject, ok, error, client_ip) VALUES (?, ?, ?, ?, ?, ?, ?)').run(iso(), String(login), to, subject, ok ? 1 : 0, err || null, ip || null); },
    // failed attempts of a login ID since its last good sign-in, signature or unlock, in the last minutes
    async failsSince(login, minutes) {
      const last = q("SELECT COALESCE(MAX(log_id), 0) AS m FROM api_session_log WHERE user_login = ? AND event IN ('in', 'signed', 'unlocked')").get(login).m;
      return Number(q("SELECT COUNT(*) AS n FROM api_session_log WHERE user_login = ? AND event = 'failed' AND at > ? AND log_id > ?").get(login, iso(Date.now() - minutes * 60000), last).n);
    },
    async countEvents(column, value, event, minutes) { const col = column === 'client_ip' ? 'client_ip' : 'user_login'; return Number(q('SELECT COUNT(*) AS n FROM api_session_log WHERE ' + col + ' = ? AND event = ? AND at > ?').get(value, event, iso(Date.now() - minutes * 60000)).n); },
    async tx(fn) {
      return serial(async () => {
        db.exec('BEGIN IMMEDIATE');
        const tt = Object.create(t);
        try { const r = await fn(tt); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch (e2) { } throw e; }
      });
    },
    // sessions
    async sessionCreate(s) { q('INSERT INTO api_session (token_hash, user_login, password_hash, created_at, last_seen, expires_at, client_ip, via) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(s.token_hash, s.user_login, s.password_hash, iso(), iso(), iso(s.expires), s.ip || null, s.via || 'password'); },
    async sessionGet(h) { const r = q('SELECT * FROM api_session WHERE token_hash = ? AND expires_at > ?').get(h, iso()); return r ? Object.assign({}, r, { created: Date.parse(r.created_at), last: Date.parse(r.last_seen) }) : null; },
    async sessionTouch(h) { q('UPDATE api_session SET last_seen = ? WHERE token_hash = ?').run(iso(), h); },
    async sessionDelete(h) { q('DELETE FROM api_session WHERE token_hash = ?').run(h); },
    async sessionDeleteOthers(login, keep) { return Number(q('DELETE FROM api_session WHERE user_login = ? AND token_hash <> ?').run(login, keep).changes); },
    async sessionPurgeAll() { q('DELETE FROM api_session').run(); },
    async rewriteBody(id, body) { db.exec('DROP TRIGGER IF EXISTS tr_record_store_history'); try { q('UPDATE record_store SET body = ? WHERE doc_id = ?').run(body, id); } finally { db.exec(SCHEMA); } },
    async rewriteHistoryHashes(fn) { for (const r of q("SELECT hist_id, body FROM record_store_history WHERE coll = 'rmUsers' AND kind = 'R'").all()) { if (/"[0-9a-f]{64}"/.test(r.body)) q('UPDATE record_store_history SET body = ? WHERE hist_id = ?').run(r.body.replace(/"[0-9a-f]{64}"/g, fn), r.hist_id); } },
    async sessionPurge() { q('DELETE FROM api_session WHERE expires_at < ?').run(iso()); q('DELETE FROM api_sso_code WHERE expires_at < ?').run(iso()); },
    async sessionsOf(login) { return Number(q('SELECT COUNT(*) AS n FROM api_session WHERE user_login = ? AND expires_at > ?').get(login, iso()).n); },
    async signatureCreate(s) { return Number(q("INSERT INTO api_signature (at, signer_login, signer_name, session_login, client_ip, token_hash, method) VALUES (?, ?, ?, ?, ?, ?, ?)").run(iso(), s.signer_login, s.signer_name, s.session_login, s.ip || null, s.token_hash, s.method || 'password').lastInsertRowid); },
    async ssoCodeCreate(h, login, ip) { q('INSERT INTO api_sso_code (code_hash, user_login, expires_at, client_ip) VALUES (?, ?, ?, ?)').run(h, login, iso(Date.now() + 120000), ip || null); },
    async ssoCodeTake(h) { const r = q('SELECT * FROM api_sso_code WHERE code_hash = ? AND expires_at > ?').get(h, iso()); if (!r) return null; q('DELETE FROM api_sso_code WHERE code_hash = ?').run(h); return r.user_login; },
    // the server audit trail
    async auditRows(where) {
      const w = []; const a = [];
      if (where.doc) { w.push('doc_id = ?'); a.push(where.doc); }
      if (where.record) { w.push('record_id = ?'); a.push(where.record); }
      if (where.coll) { w.push('coll = ?'); a.push(where.coll); }
      if (where.after) { w.push('audit_id > ?'); a.push(Number(where.after)); }
      return q('SELECT * FROM api_audit' + (w.length ? ' WHERE ' + w.join(' AND ') : '') + ' ORDER BY audit_id' + (where.latest ? ' DESC' : '') + ' LIMIT ?').all(...a, Math.min(Number(where.limit) || 500, 5000));
    },
    async auditAll(after, limit) { return q('SELECT * FROM api_audit WHERE audit_id > ? ORDER BY audit_id LIMIT ?').all(Number(after) || 0, limit); },
    async signatures(where) { const w = []; const a = []; if (where.doc) { w.push('doc_id = ?'); a.push(where.doc); } return q('SELECT signature_id, at, signer_login, signer_name, session_login, method, used_at, doc_id, meaning, entry_sha256, signed_docs FROM api_signature' + (w.length ? ' WHERE ' + w.join(' AND ') : '') + ' ORDER BY signature_id DESC LIMIT 500').all(...a); },
    async count() { return Number(q('SELECT COUNT(*) AS n FROM record_store').get().n); }
  };
}
module.exports = { create };

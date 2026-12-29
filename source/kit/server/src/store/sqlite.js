'use strict';
// Evaluation store on SQLite (built into Node 22.5+). Same tables and rules as the SQL Server store:
// one row per record with a version, every earlier version in record_store_history, append-only logs.
const { DatabaseSync } = require('node:sqlite');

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
`;
const now = () => new Date().toISOString();
const row2doc = (r) => ({ id: r.doc_id, k: r.coll, t: r.kind, r: r.record_id, j: r.body, n: r.sort_key, del: !!r.deleted, v: r.version, at: Date.parse(r.changed_at), by: r.changed_by, seq: r.seq });

function create(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  // views are derived from record_store: drop and recreate them on start, so an existing evaluation database gets the current views (b74)
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'view'").all().forEach((v) => db.exec('DROP VIEW IF EXISTS "' + v.name.replace(/"/g, '""') + '"'));
  db.exec(require('fs').readFileSync(require('path').join(__dirname, 'sqlite_views.sql'), 'utf8'));
  const q = (sql) => db.prepare(sql);
  return {
    name: 'sqlite',
    db,
    async init() { return true; },
    async since(seq) { return q('SELECT * FROM record_store WHERE seq > ? ORDER BY seq').all(Number(seq) || 0).map(row2doc); },
    async maxSeq() { const r = q('SELECT COALESCE(MAX(seq), 0) AS s FROM record_store').get(); return Number(r.s); },
    async coll(k) { return q("SELECT * FROM record_store WHERE coll = ? AND kind = 'R'").all(String(k)).map(row2doc); },
    async getDoc(id) { const r = q('SELECT * FROM record_store WHERE doc_id = ?').get(id); return r ? row2doc(r) : null; },
    async hasUsers() { const r = q("SELECT COUNT(*) AS n FROM record_store WHERE coll = 'rmUsers' AND kind = 'R' AND deleted = 0").get(); return Number(r.n) > 0; },
    async logSession(login, ok, ip, note) { q('INSERT INTO api_session_log (at, user_login, ok, client_ip, note) VALUES (?, ?, ?, ?, ?)').run(now(), String(login), ok ? 1 : 0, ip || null, note || null); },
    async logMail(login, to, subject, ok, err, ip) { q('INSERT INTO api_mail_log (at, user_login, to_addr, subject, ok, error, client_ip) VALUES (?, ?, ?, ?, ?, ?, ?)').run(now(), String(login), to, subject, ok ? 1 : 0, err || null, ip || null); },
    async put(docs, user, ip) {
      const out = []; const conflicts = [];
      db.exec('BEGIN IMMEDIATE');
      try {
        let seq = Number(q('SELECT COALESCE(MAX(seq), 0) AS s FROM record_store').get().s);
        for (const d of docs) {
          const cur = q('SELECT * FROM record_store WHERE doc_id = ?').get(d.id);
          if (cur && (Number(cur.version) !== Number(d.base) || (cur.kind === 'L' && cur.body !== d.j))) { conflicts.push(row2doc(cur)); continue; }
          seq += 1; const at = now();
          if (cur) q('UPDATE record_store SET coll = ?, kind = ?, record_id = ?, version = version + 1, deleted = ?, body = ?, sort_key = ?, changed_at = ?, changed_by = ?, seq = ? WHERE doc_id = ? AND version = ?').run(d.k, d.t, d.r, d.del ? 1 : 0, d.j, d.n || 0, at, user.name, seq, d.id, Number(d.base));
          else q('INSERT INTO record_store (doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)').run(d.id, d.k, d.t, d.r, d.del ? 1 : 0, d.j, d.n || 0, at, user.name, seq);
          const nr = q('SELECT * FROM record_store WHERE doc_id = ?').get(d.id);
          q('INSERT INTO api_write_log (at, user_login, user_name, doc_id, version, action, client_ip) VALUES (?, ?, ?, ?, ?, ?, ?)').run(at, user.login, user.name, d.id, nr.version, cur ? (d.del ? 'mark deleted' : 'update') : 'insert', ip || null);
          out.push(row2doc(nr));
        }
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return { docs: out, conflicts };
    },
    async count() { return Number(q('SELECT COUNT(*) AS n FROM record_store').get().n); }
  };
}
module.exports = { create };

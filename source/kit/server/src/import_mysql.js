'use strict';
// b81: one-time move of the records of the website's PHP record store (MySQL or MariaDB) into an empty SQLite store.
// Set EQMS_IMPORT_MYSQL_CONFIG to the PHP store's eqms-config.php (it is read here, never copied or shown).
// The import runs at start-up only while the SQLite store has no records, in one transaction, and writes
// eqms-import.log in the private folder. Every record, every earlier version, the write log, the sign-in log and the
// signatures are copied as they are; passwords keep working (both servers use bcrypt). Sessions are not copied:
// everyone signs in again. Each current record gets one 'imported' row in the server audit trail, which starts here.
const fs = require('fs');
const path = require('path');
const common = require('./store/common');

// the settings of a PHP config file of the form  return ['host' => '…', 'port' => 3306, …];
function phpConfig(file) {
  const s = fs.readFileSync(file, 'utf8');
  const c = {};
  const re = /'([A-Za-z_]+)'\s*=>\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|(-?\d+))/g;
  let m;
  while ((m = re.exec(s))) c[m[1]] = m[4] !== undefined ? Number(m[4]) : (m[2] !== undefined ? m[2] : m[3]).replace(/\\(.)/g, '$1');
  if (!c.database || !c.user) throw new Error(file + ' has no database or user setting.');
  return c;
}

// MySQL DATETIME(3), kept in UTC by the PHP store  ->  the ISO text the SQLite store keeps
const iso = (v) => (v === null || v === undefined ? null : String(v).replace(' ', 'T').replace(/(\.\d+)?$/, (f) => (f || '.000').padEnd(4, '0').slice(0, 4)) + 'Z');
const OK_EVENTS = new Set(['in', 'signed', 'compared', 'out', 'reset', 'unlocked']);

async function importMysql(store, opts) {
  const file = opts.config;
  const log = [];
  const say = (s) => { log.push(new Date().toISOString() + ' ' + s); };
  const db = store.db;
  const writeLog = () => { try { fs.writeFileSync(path.join(opts.privateDir, 'eqms-import.log'), log.join('\n') + '\n', { mode: 0o600 }); } catch (e) { console.error('[eqms] import log: ' + e.message); } };
  if (store.name !== 'sqlite') throw new Error('The import from MySQL is for the SQLite store only.');
  const have = Number(db.prepare('SELECT COUNT(*) AS n FROM record_store').get().n);
  if (have > 0) return { skipped: true, rows: have };
  const c = phpConfig(file);
  const mysql = require('mysql2/promise');
  const my = await mysql.createConnection({ host: c.host || '127.0.0.1', port: c.port || 3306, user: c.user, password: c.password, database: c.database, dateStrings: true, timezone: 'Z', supportBigNumbers: true, bigNumberStrings: false, charset: 'utf8mb4' });
  try {
    await my.query("SET SESSION time_zone = '+00:00'");
    await my.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await my.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    const [meta] = await my.query("SELECT value FROM store_meta WHERE name = 'schema'");
    const schema = meta.length ? Number(meta[0].value) : 0;
    if (schema < 3) throw new Error('The MySQL store is at schema ' + schema + '; open the website once so it upgrades to schema 3, then start again.');
    const tables = new Set((await my.query('SHOW TABLES'))[0].map((r) => String(Object.values(r)[0])));
    const all = async (sql) => (await my.query(sql))[0];
    const recs = await all('SELECT doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq FROM record_store ORDER BY seq');
    const hist = await all('SELECT hist_id, doc_id, coll, kind, record_id, version, deleted, body, changed_at, changed_by, valid_to FROM record_store_history ORDER BY hist_id');
    const wlog = await all('SELECT log_id, at, user_login, user_name, doc_id, version, action, client_ip FROM api_write_log ORDER BY log_id');
    const slog = await all('SELECT log_id, at, user_login, event, client_ip, note FROM api_session_log ORDER BY log_id');
    const sigs = tables.has('api_signature') ? await all('SELECT signature_id, at, signer_login, signer_name, session_login, client_ip, token_hash, used_at, doc_id FROM api_signature ORDER BY signature_id') : [];
    const mlog = tables.has('api_mail_log') ? await all('SELECT * FROM api_mail_log ORDER BY log_id') : [];
    await my.query('COMMIT');
    say('Read ' + c.database + ' on ' + (c.host || '127.0.0.1') + ' (schema ' + schema + '): ' + recs.length + ' records, ' + hist.length + ' earlier versions, ' + wlog.length + ' write-log rows, ' + slog.length + ' sign-in log rows, ' + sigs.length + ' signatures, ' + mlog.length + ' mail-log rows.');

    const sum = (rows, keys) => common.sha256(rows.map((r) => keys.map((k) => (r[k] === null || r[k] === undefined ? '' : String(r[k]))).join('\u0001')).join('\u0002'));
    const recSum = sum(recs, ['doc_id', 'version', 'deleted', 'body', 'seq']);
    const histSum = sum(hist, ['doc_id', 'version', 'deleted', 'body']);
    const who = { login: '(import)', name: 'Move from the website record store' };
    const at = new Date().toISOString();
    await store.tx(async (t) => {
      if (Number(db.prepare('SELECT COUNT(*) AS n FROM record_store').get().n) > 0) throw new Error('Records were saved while the import ran; nothing was imported.');
      const insR = db.prepare('INSERT INTO record_store (doc_id, coll, kind, record_id, version, deleted, body, sort_key, changed_at, changed_by, seq) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      for (const r of recs) insR.run(r.doc_id, r.coll, r.kind, r.record_id, Number(r.version), Number(r.deleted) ? 1 : 0, r.body, Number(r.sort_key) || 0, iso(r.changed_at), r.changed_by, Number(r.seq));
      const insH = db.prepare('INSERT INTO record_store_history (doc_id, coll, kind, record_id, version, deleted, body, changed_at, changed_by, valid_to) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      for (const r of hist) insH.run(r.doc_id, r.coll, r.kind, r.record_id, Number(r.version), Number(r.deleted) ? 1 : 0, r.body, iso(r.changed_at), r.changed_by, iso(r.valid_to));
      const insW = db.prepare('INSERT INTO api_write_log (at, user_login, user_name, doc_id, version, action, client_ip) VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (const r of wlog) insW.run(iso(r.at), r.user_login, r.user_name, r.doc_id, Number(r.version), r.action, r.client_ip);
      const insS = db.prepare('INSERT INTO api_session_log (at, user_login, ok, client_ip, note, event) VALUES (?, ?, ?, ?, ?, ?)');
      for (const r of slog) insS.run(iso(r.at), r.user_login, OK_EVENTS.has(r.event) ? 1 : 0, r.client_ip, r.note, r.event);
      insS.run(at, '(import)', 1, null, 'Records moved from the website record store (' + c.database + '); every session there ended', 'imported');
      const insG = db.prepare("INSERT INTO api_signature (at, signer_login, signer_name, session_login, client_ip, token_hash, method, used_at, doc_id, meaning, entry_sha256, signed_docs) VALUES (?, ?, ?, ?, ?, ?, 'password', ?, ?, ?, NULL, ?)");
      for (const r of sigs) insG.run(iso(r.at), r.signer_login, r.signer_name, r.session_login, r.client_ip, r.token_hash, iso(r.used_at), r.doc_id, r.used_at ? '(before b80)' : null, r.used_at ? JSON.stringify(r.doc_id ? [{ id: r.doc_id }] : []) : null);
      if (mlog.length) {
        const insM = db.prepare('INSERT INTO api_mail_log (at, user_login, to_addr, subject, ok, error, client_ip) VALUES (?, ?, ?, ?, ?, ?, ?)');
        for (const r of mlog) insM.run(iso(r.at), r.user_login, r.to_addr || r.to || '', r.subject || '', Number(r.ok) ? 1 : 0, r.error || null, r.client_ip || null);
      }
      // the server audit trail starts with what each record was when it was moved
      let prev = await t.lastAuditHash();
      for (const r of recs) {
        const e = { at, user_login: who.login, user_name: who.name, doc_id: r.doc_id, coll: r.coll, record_id: r.record_id, version: Number(r.version), action: 'imported',
          changes: JSON.stringify([{ f: '(record)', o: null, n: 'version ' + r.version + (Number(r.deleted) ? ' (deleted)' : '') + ', last saved ' + iso(r.changed_at) + ' by ' + r.changed_by + ', sha256 ' + common.sha256(r.body).slice(0, 16) }]),
          signature_ids: null, client_ip: null };
        e.prev_hash = prev; e.row_hash = common.auditHash(e, prev); prev = e.row_hash;
        await t.audit(e);
      }
      // read it all back and compare before the transaction ends: a difference undoes the whole import
      const back = db.prepare('SELECT doc_id, version, deleted, body, seq FROM record_store ORDER BY seq').all();
      const backH = db.prepare('SELECT doc_id, version, deleted, body FROM record_store_history ORDER BY hist_id').all();
      const same = sum(back, ['doc_id', 'version', 'deleted', 'body', 'seq']) === recSum && back.length === recs.length;
      const sameH = sum(backH, ['doc_id', 'version', 'deleted', 'body']) === histSum && backH.length === hist.length;
      say('Wrote ' + back.length + ' records and ' + backH.length + ' earlier versions; records ' + (same ? 'match' : 'DO NOT MATCH') + ', earlier versions ' + (sameH ? 'match' : 'DO NOT MATCH') + ' (sha256 ' + recSum.slice(0, 16) + ').');
      say('The server audit trail starts with ' + recs.length + " 'imported' rows. The MySQL database was only read; it is unchanged.");
      if (!same || !sameH) throw new Error('The records read back do not match the MySQL store.');
    });
    writeLog();
    return { imported: true, records: recs.length, history: hist.length, writeLog: wlog.length, sessionLog: slog.length, signatures: sigs.length, sha256: recSum };
  } catch (e) {
    say('Import failed: ' + (e.message || e));
    writeLog();
    throw e;
  } finally {
    try { await my.end(); } catch (e) { }
  }
}

module.exports = { importMysql, phpConfig, iso };

'use strict';
// Shared by both stores (b80): record ids, the records of a collection however they are stored, and the server audit trail.
const crypto = require('crypto');

const encodeId = (s) => String(s).replace(/[^A-Za-z0-9._-]/g, (c) => '_' + c.charCodeAt(0).toString(16) + '_');
const sha256 = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
const GENESIS = '0'.repeat(64);
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
const isArr = (v) => v !== null && typeof v === 'object';

// savedRecords(): the records of a collection, one row per record (R) or all in one row (V)
function records(rows) {
  let out = [];
  for (const r of rows) {
    const v = parse(r.body);
    if (r.kind === 'R') out.push(v);
    else if (Array.isArray(v)) out = out.concat(v.filter(isArr));
  }
  return out;
}

// What changed in a record, field by field, for the server audit trail. Passwords never appear.
const SECRET = /^(pwH|pwHist|password|pw|tmpPw|secret|token)$/i;
function changes(oldJ, newJ, max = 60) {
  const a = oldJ === null || oldJ === undefined ? undefined : parse(oldJ);
  const b = newJ === null || newJ === undefined ? undefined : parse(newJ);
  const out = []; let more = 0;
  const show = (v) => { if (v === undefined) return null; const s = typeof v === 'string' ? v : JSON.stringify(v); return s.length > 300 ? s.slice(0, 297) + '...' : s; };
  const walk = (x, y, path, depth) => {
    if (out.length >= max) { more++; return; }
    const key = path.length ? path[path.length - 1] : '';
    if (SECRET.test(String(key))) { if (JSON.stringify(x) !== JSON.stringify(y)) out.push({ f: path.join('.'), o: x === undefined ? null : '(hidden)', n: y === undefined ? null : '(hidden)' }); return; }
    if (isArr(x) && isArr(y) && depth < 4 && Array.isArray(x) === Array.isArray(y)) {
      if (Array.isArray(x) && Array.isArray(y) && x.length !== y.length && JSON.stringify(x.slice(0, Math.min(x.length, y.length))) === JSON.stringify(y.slice(0, Math.min(x.length, y.length)))) {
        if (y.length > x.length) y.slice(x.length).forEach((v, i) => { if (out.length < max) out.push({ f: path.concat([String(x.length + i)]).join('.'), o: null, n: show(v) }); else more++; });
        else out.push({ f: path.join('.'), o: x.length + ' items', n: y.length + ' items' });
        return;
      }
      const ks = Array.from(new Set(Object.keys(x).concat(Object.keys(y))));
      for (const k of ks) { if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) walk(x[k], y[k], path.concat([k]), depth + 1); }
      return;
    }
    if (JSON.stringify(x) !== JSON.stringify(y)) out.push({ f: path.join('.') || '(value)', o: show(x), n: show(y) });
  };
  if (a === undefined && b !== undefined) out.push({ f: '(record)', o: null, n: 'created' });
  else if (b === undefined) out.push({ f: '(record)', o: 'existed', n: null });
  else walk(a, b, [], 0);
  if (more) out.push({ f: '(more)', o: null, n: more + ' more changes' });
  return out;
}

// One link of the hash chain: each row's hash covers its content and the hash of the row before it.
const AUDIT_FIELDS = ['at', 'user_login', 'user_name', 'doc_id', 'coll', 'record_id', 'version', 'action', 'changes', 'signature_ids', 'client_ip'];
function auditHash(e, prev) { return sha256(prev + '|' + AUDIT_FIELDS.map((k) => (e[k] === null || e[k] === undefined ? '' : String(e[k]))).join('|')); }

module.exports = { encodeId, sha256, GENESIS, records, changes, auditHash, AUDIT_FIELDS };
